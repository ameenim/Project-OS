'use strict';
// Settings that used to do nothing, or something else than they said (docs: settings audit, step 1).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start } = require('./helpers');
let s; before(async () => { s = await start({ noScheduler: true }); }); after(() => s.close());
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

test('the mobile number is saved with the account and only its owner gets it', async () => {
  const u = await s.user(), other = await s.user();
  const me = async (tok) => (await s.call('GET', '/api/me', null, tok)).data.user;
  assert.equal((await me(u.token)).phone, null);
  const r = await s.call('PUT', '/api/me', { phone: '+971 50 123-4567' }, u.token);
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.user.phone, '+971501234567');
  for (const bad of ['0501234567', '+12', 'abc', '+9715012345678901']) assert.equal((await s.call('PUT', '/api/me', { phone: bad }, u.token)).status, 400, bad);
  await s.call('PUT', '/api/me', { theme: 'dark' }, u.token);
  assert.equal((await me(u.token)).phone, '+971501234567', 'another change keeps the number');
  const again = await s.call('POST', '/api/auth/login', { email: u.email, password: 'Pm-Test-4821' });
  assert.equal((await me(again.data.token)).phone, '+971501234567', 'it follows the person to a new sign in');
  assert.equal((await me(other.token)).phone, null);
  assert.equal((await s.call('PUT', '/api/me', { phone: '' }, u.token)).data.user.phone, null, 'it can be removed');
});

test('switching the impact pop up off counts for one person in one project', async () => {
  const mgr = await s.user(), ed = await s.user(), vw = await s.user(), out = await s.user();
  const p = await s.project(mgr.token, 'Impact'), p2 = await s.project(mgr.token, 'Impact two');
  for (const [x, role] of [[ed, 'editor'], [vw, 'viewer']]) await s.call('POST', `/api/projects/${p.id}/members`, { email: x.email, role }, mgr.token);
  const on = async (x, id = p.id) => (await s.call('GET', `/api/projects/${id}/schedule`, null, x.token)).data.impact_check;
  const put = (x, b, id = p.id) => s.call('PUT', `/api/projects/${id}/impact-check`, b, x.token);
  assert.equal(await on(mgr), true);
  const r = await put(ed, { on: false });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.impact_check, false);
  assert.equal(await on(ed), false); assert.equal(await on(mgr), true, 'the manager still sees it');
  assert.equal((await put(mgr, { on: false }, p2.id)).status, 200);
  assert.equal(await on(mgr, p2.id), false); assert.equal(await on(mgr), true, 'the other project is not affected');
  assert.equal((await put(vw, { on: false })).status, 200, 'a personal choice needs no edit access');
  assert.equal((await put(out, { on: false })).status, 404, 'a person outside the project is refused');
  assert.equal((await put(ed, { on: 'no' })).status, 400);
  await put(ed, { on: true }); assert.equal(await on(ed), true);
  await s.call('PUT', `/api/projects/${p.id}`, { impact_check: false }, mgr.token);
  assert.equal(await on(ed), true, 'the old project wide switch has no effect');
});

test('weekday sync follows the working days of the project', async () => {
  const u = await s.user(), p = await s.project(u.token, 'Gulf week');
  await s.call('PUT', `/api/projects/${p.id}/sync-schedule`, { mode: 'weekdays', time: '08:00', tzo: 0 }, u.token);
  const next = async () => new Date((await s.call('GET', `/api/projects/${p.id}/sync-history`, null, u.token)).data.next);
  // one working day at a time, so the answer does not depend on the day the test runs
  for (const day of [0, 1, 2, 3, 4, 5, 6]) {
    assert.equal((await s.call('PUT', `/api/projects/${p.id}`, { work_days: [day] }, u.token)).status, 200);
    const d = await next();
    assert.equal(d.getUTCDay(), day); assert.ok(d.getTime() > Date.now());
  }
  // the background job reads the same working days
  const tomorrow = (new Date().getUTCDay() + 1) % 7;
  await s.call('PUT', `/api/projects/${p.id}`, { work_days: [tomorrow] }, u.token);
  const due = (await next()).getTime();
  assert.equal(await s.app.api.runDueSyncs(due - 60e3), 0, 'not before the working day');
  assert.equal(await s.app.api.runDueSyncs(due + 60e3), 1, 'on the working day');
});

test('the unused Teams channel and Jira key are not stored any more', async () => {
  const u = await s.user(), p = await s.project(u.token, 'Fields');
  const r = await s.call('PUT', `/api/projects/${p.id}`, { name: 'Fields two', jira_key: 'ABC', teams_channel: 'a/b' }, u.token);
  assert.equal(r.status, 200); assert.equal(r.data.project.name, 'Fields two');
  assert.ok(!r.data.project.jira_key); assert.ok(!r.data.project.teams_channel);
  const src = read('app_other.js');
  for (const id of ['s_jira"', 's_teams"']) assert.ok(!src.includes('id="' + id), id);
});

test('view only people cannot save settings, and the screen offers them no Save button', async () => {
  const mgr = await s.user(), vw = await s.user(), p = await s.project(mgr.token, 'Read only');
  await s.call('POST', `/api/projects/${p.id}/members`, { email: vw.email, role: 'viewer' }, mgr.token);
  assert.equal((await s.call('PUT', `/api/projects/${p.id}`, { name: 'X' }, vw.token)).status, 403);
  const src = read('app_other.js');
  for (const id of ['saveGen', 'saveHours', 'saveLinks']) assert.ok(src.includes(`\${ro ? '' : bar('${id}')}`), id);
});

test('holidays and the logo are saved without drawing the whole settings page again', () => {
  const src = read('app_other.js'), cal = src.slice(src.indexOf('      calendar() {'), src.indexOf('      async team() {'));
  assert.ok(cal.length > 500);
  assert.ok(!/\bframe\(\)|PM\.refresh|projectView/.test(cal));
  assert.match(src, /S\.project = proj; toast\(t\('saved'\), 'ok'\); drawLogo\(\);/);
});

test('only a super admin is offered the shared connection setup', () => {
  const src = read('app_connect.js');
  assert.match(src, /isOwner = \(\) => !!\(S\.user && S\.user\.is_super\)/);
  assert.match(src, /isOwner\(\) \? `<button class="btn primary" id="cxOwner">/);
  assert.match(src, /info\.configured \|\| !isOwner\(\) \? '' : `<p class="small"><a href="#" id="cxOwnerLink">/);
});

test('the new texts exist in English and Arabic', () => {
  const src = read('i18n.js');
  for (const k of ['auto_card', 'hol_remove']) assert.equal((src.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 2, k);
});
