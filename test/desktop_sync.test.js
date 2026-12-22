'use strict';
// The desktop app sends offline schedule edits back through one endpoint. These tests cover the merge rules,
// the conflict round trip, and who may use it.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');
const { merge } = require('../server/desktop_merge');

process.env.SUPER_ADMIN_EMAILS = 'deskboss@test.co';
let s, boss;
before(async () => {
  s = await start({ noScheduler: true });
  process.env.SUPER_ADMIN_ALLOW_REGISTER = '1';
  const r = await s.call('POST', '/api/auth/register', { name: 'Desk Boss', email: 'deskboss@test.co', password: 'Pm-Test-4821' });
  delete process.env.SUPER_ADMIN_ALLOW_REGISTER;
  boss = { token: r.data.token };
});
after(() => s.close());

const T = (id, o = {}) => ({ id, name: 'Task ' + id, start: '2027-01-03', duration: 5, progress: 0, assignee: null, notes: null, is_milestone: 0, jira_key: null, color: null, deliverable_id: null, parent_id: null, position: id, mode: 'auto', flag: 0, links: [], deps: [], ...o });

test('merge: a field changed on one side is taken from that side', () => {
  const base = [T(1), T(2)];
  const mine = [T(1, { duration: 8 }), T(2)];
  const theirs = [T(1, { assignee: 'Sara' }), T(2, { name: 'Renamed' })];
  const r = merge(base, mine, theirs);
  assert.equal(r.conflicts.length, 0);
  const one = r.tasks.find((t) => t.id === 1);
  assert.equal(one.duration, 8); assert.equal(one.assignee, 'Sara');
  assert.equal(r.tasks.find((t) => t.id === 2).name, 'Renamed');
});

test('merge: the same field changed both ways is a conflict until the project manager picks', () => {
  const base = [T(1)], mine = [T(1, { progress: 50 })], theirs = [T(1, { progress: 25 })];
  const r = merge(base, mine, theirs);
  assert.equal(r.conflicts.length, 1); assert.equal(r.conflicts[0].kind, 'both_changed');
  assert.deepEqual(r.conflicts[0].fields.map((f) => [f.field, f.mine, f.theirs]), [['progress', 50, 25]]);
  assert.equal(merge(base, mine, theirs, { 1: 'mine' }).tasks[0].progress, 50);
  assert.equal(merge(base, mine, theirs, { 1: 'theirs' }).tasks[0].progress, 25);
  assert.equal(merge(base, [T(1, { progress: 25 })], theirs).conflicts.length, 0, 'the same new value is no conflict');
});

test('merge: dates the engine works out are never conflicts', () => {
  const base = [T(1), T(2, { deps: [{ id: 1, type: 'FS', lag: 0 }] }), T(3, { parent_id: null }), T(4, { parent_id: 3 })];
  const mine = [T(1, { duration: 9 }), T(2, { deps: [{ id: 1, type: 'FS', lag: 0 }], start: '2027-01-20' }), T(3, { duration: 7 }), T(4, { parent_id: 3 })];
  const theirs = [T(1), T(2, { deps: [{ id: 1, type: 'FS', lag: 0 }], start: '2027-01-14' }), T(3, { duration: 4 }), T(4, { parent_id: 3 })];
  const r = merge(base, mine, theirs);
  assert.equal(r.conflicts.length, 0, JSON.stringify(r.conflicts));
});

test('merge: new tasks, deletions on either side, and a deleted task that the other side changed', () => {
  const base = [T(1), T(2), T(3)];
  const mine = [T(1), T(3, { name: 'Kept here' }), T('n1', { name: 'Brand new' })];
  const theirs = [T(1), T(2), T(4, { name: 'Added on the web' })];
  const r = merge(base, mine, theirs);
  assert.deepEqual(r.added, ['n1']);
  assert.equal(r.deleted, 1, 'task 2 deleted on the desktop, untouched on the web');
  assert.equal(r.conflicts.length, 1); assert.equal(r.conflicts[0].kind, 'deleted_there');
  assert.ok(r.tasks.some((t) => t.id === 4));
  assert.ok(merge(base, mine, theirs, { 3: 'mine' }).tasks.some((t) => t.id === 3 && t.name === 'Kept here'));
  assert.ok(!merge(base, mine, theirs, { 3: 'theirs' }).tasks.some((t) => t.id === 3));
  const r2 = merge([T(5)], [], [T(5, { progress: 40 })]);
  assert.equal(r2.conflicts[0].kind, 'deleted_here');
});

async function setup() {
  const pm = await s.user('PM'); const p = await s.project(pm.token, 'Desk');
  const add = async (name, extra = {}) => (await s.call('POST', `/api/projects/${p.id}/tasks`, { name, duration: 3, ...extra }, pm.token)).data.created;
  const a = await add('Design'); const b2 = await add('Build');
  const sched = (tok = pm.token) => s.call('GET', `/api/projects/${p.id}/schedule`, null, tok);
  return { pm, p, a, b: b2, sched };
}
const raw = (tasks) => tasks.map((t) => ({ id: t.id, name: t.name, start: t.start, duration: t.duration, progress: t.progress, assignee: t.assignee, notes: t.notes, is_milestone: t.is_milestone, jira_key: t.jira_key, color: t.color, deliverable_id: t.deliverable_id, parent_id: t.parent_id, position: t.position, mode: t.mode, flag: t.flag, links: t.links, deps: t.deps }));

test('sync: offline edits, a new linked task and a new calendar reach the platform', async () => {
  const { pm, p, a, b, sched } = await setup();
  const down = (await sched()).data; const base = raw(down.tasks);
  const mine = base.map((t) => (t.id === a ? { ...t, progress: 100 } : t));
  mine.push({ ...mine[0], id: 'n1', name: 'Handover', progress: 0, position: 99, deps: [{ id: b, type: 'FS', lag: 0 }] });
  const cal = { work_days: [0, 1, 2, 3, 4], holidays: ['2027-02-22'] };
  const r = await s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine, base_calendar: down.calendar, calendar: cal }, pm.token);
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.applied, true);
  const newId = r.data.idmap.n1; assert.ok(Number.isInteger(newId));
  const after = (await sched()).data;
  assert.equal(after.tasks.find((t) => t.id === a).progress, 100);
  const h = after.tasks.find((t) => t.id === newId); assert.equal(h.name, 'Handover'); assert.deepEqual(h.deps.map((d) => d.id), [b]);
  assert.deepEqual(after.calendar.work_days, [0, 1, 2, 3, 4]); assert.deepEqual(after.calendar.holidays, ['2027-02-22']);
  const audit = await s.call('GET', `/api/projects/${p.id}/audit`, null, pm.token);
  if (audit.status === 200) assert.ok(JSON.stringify(audit.data).includes('Synced from the desktop app'), 'an audit row names the sync');
});

test('sync: a conflict saves nothing until it is settled, then the choice is applied', async () => {
  const { pm, p, a, sched } = await setup();
  const base = raw((await sched()).data.tasks);
  await s.call('POST', `/api/projects/${p.id}/schedule/apply`, { changes: { [a]: { name: 'Design (web)' } } }, pm.token);
  const mine = base.map((t) => (t.id === a ? { ...t, name: 'Design (desktop)', progress: 50 } : t));
  let r = await s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine }, pm.token);
  assert.equal(r.status, 200); assert.equal(r.data.applied, false); assert.equal(r.data.conflicts.length, 1);
  assert.equal(r.data.conflicts[0].fields[0].field, 'name');
  assert.equal((await sched()).data.tasks.find((t) => t.id === a).progress, 0, 'nothing was saved');
  r = await s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine, resolve: { [a]: 'mine' } }, pm.token);
  assert.equal(r.data.applied, true);
  const t = (await sched()).data.tasks.find((x) => x.id === a);
  assert.equal(t.name, 'Design (desktop)'); assert.equal(t.progress, 50);
});

test('sync: a link loop and bad values are refused', async () => {
  const { pm, p, a, b, sched } = await setup();
  const base = raw((await sched()).data.tasks);
  const loop = base.map((t) => (t.id === a ? { ...t, deps: [{ id: b, type: 'FS', lag: 0 }] } : t.id === b ? { ...t, deps: [{ id: a, type: 'FS', lag: 0 }] } : t));
  assert.equal((await s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine: loop }, pm.token)).status, 400);
  assert.equal((await s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine: [{ ...base[0], id: 'x; drop' }] }, pm.token)).status, 400);
  assert.equal((await s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine: base.map((t) => ({ ...t, start: 'soon' })) }, pm.token)).status, 400);
  assert.equal((await s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine: base, base_calendar: { work_days: [1] }, calendar: { work_days: [9] } }, pm.token)).status, 400);
  assert.equal((await s.call('POST', `/api/projects/${p.id}/desktop/sync`, {}, pm.token)).status, 400);
});

test('sync: only editors of the project may send edits (viewer, outsider, super admin, no sign in)', async () => {
  const { pm, p, a, sched } = await setup();
  const viewer = await s.user('Viewer'), editor = await s.user('Editor'), outsider = await s.user('Outsider');
  await s.call('POST', `/api/projects/${p.id}/members`, { email: viewer.email, role: 'viewer' }, pm.token);
  await s.call('POST', `/api/projects/${p.id}/members`, { email: editor.email, role: 'editor' }, pm.token);
  const base = raw((await sched()).data.tasks);
  const mine = base.map((t) => (t.id === a ? { ...t, progress: 75 } : t));
  const send = (tok) => s.call('POST', `/api/projects/${p.id}/desktop/sync`, { base, mine }, tok);
  assert.equal((await send(viewer.token)).status, 403);
  assert.equal((await send(outsider.token)).status, 404);
  assert.equal((await send(boss.token)).status, 404, 'a super admin never reaches project content');
  assert.equal((await send(undefined)).status, 401);
  assert.equal((await sched()).data.tasks.find((t) => t.id === a).progress, 0, 'no refused call changed anything');
  assert.equal((await send(editor.token)).status, 200);
  assert.equal((await sched()).data.tasks.find((t) => t.id === a).progress, 75);
});

test('the installer link sends people to the newest Windows build', async () => {
  const r = await fetch(s.base + '/download/desktop/windows', { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.match(r.headers.get('location'), /^https:\/\/.+ProjectOS-Desktop-Setup\.exe$/);
});
