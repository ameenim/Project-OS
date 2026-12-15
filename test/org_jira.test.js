'use strict';
// The Jira connection of an organization: who may manage it, what each role sees, which links are refused, and that two
// organizations never share anything. Jira itself is a stand in, so no request leaves the test.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');
const { parseLink } = require('../server/orgjira');

const SITES = { NOVA: [{ id: 'nova1', name: 'Nova', url: 'https://nova.atlassian.net' }], ATLAS: [{ id: 'atlas1', name: 'Atlas', url: 'https://atlas.atlassian.net' }] };
const PROJECTS = { nova1: { FAL: 'Falcon rollout', PORT: 'Customer portal', HR: 'HR cases' }, atlas1: { TWR: 'Tower build' } };
const seen = [];
let expiresIn = 3600, refused = false, renewals = 0, refreshNow = { NOVA: 'NOVA_SECRET_R0', ATLAS: 'ATLAS_SECRET_R0' };
const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
async function fakeFetch(url, init = {}) {
  url = String(url); seen.push(url);
  const who = ((init.headers || {}).authorization || '').replace(/^Bearer (\w+?)_SECRET_A.*$/, '$1');
  if (url === 'https://auth.atlassian.com/oauth/token') {
    const b = JSON.parse(init.body);
    if (b.grant_type === 'authorization_code') return reply(200, { access_token: `${b.code}_SECRET_A0`, refresh_token: refreshNow[b.code] = `${b.code}_SECRET_R0`, expires_in: expiresIn });
    const acc = b.refresh_token.split('_')[0];
    await new Promise((ok) => setTimeout(ok, 30));
    if (b.refresh_token !== refreshNow[acc]) return reply(403, { error_description: 'Unknown or invalid refresh token' }); // each one works once
    renewals++; refreshNow[acc] = `${acc}_SECRET_R${renewals}`;
    return reply(200, { access_token: `${acc}_SECRET_A${renewals}`, refresh_token: refreshNow[acc], expires_in: 3600 });
  }
  if (refused) return reply(401, {});
  if (url.endsWith('/oauth/token/accessible-resources')) return reply(200, SITES[who] || []);
  const m = /^https:\/\/api\.atlassian\.com\/ex\/jira\/(\w+)\/rest\/api\/3\/(.*)$/.exec(url);
  if (!m || !(SITES[who] || []).some((x) => x.id === m[1])) return reply(404, {});
  const all = PROJECTS[m[1]], rest = m[2];
  if (rest === 'myself') return reply(200, { displayName: `${who} integration` });
  if (rest.startsWith('project/search')) return reply(200, { isLast: true, values: Object.entries(all).map(([key, name]) => ({ key, name })) });
  if (rest.startsWith('project/')) { const k = rest.slice(8); return all[k] ? reply(200, { key: k, name: all[k] }) : reply(404, {}); }
  if (rest.startsWith('search/jql')) { const k = /project = "(\w+)"/.exec(new URL(url).searchParams.get('jql'))[1]; return reply(200, { issues: [{ key: `${k}-7`, fields: { summary: 'Design sign off', status: { name: 'Done' }, updated: '2026-12-01T09:00:00Z' } }] }); }
  return reply(404, {});
}

const ENV = { ATLASSIAN_CLIENT_ID: 'aid', ATLASSIAN_CLIENT_SECRET: 'asecret' };
let s, nova, atlas, T = {}, id = {}, falcon, tower, prog;
const q = (t, p) => s.app.db.query(t, p);
const call = (k, m, p, b) => s.call(m, p, b, T[k]);
const audits = async (wid) => (await q("SELECT action, actor_id, meta FROM org_audit WHERE workspace_id = $1 AND action LIKE 'jira.%' ORDER BY id", [wid])).rows;
const back = (code, state, cookie) => fetch(`${s.base}/oauth/callback/jira?${new URLSearchParams({ code, state })}`, { redirect: 'manual', headers: cookie ? { cookie: `pm_oauth=${cookie}` } : {} }).then((r) => r.headers.get('location') || '');
async function connect(k, wid, code) {
  const r = await call(k, 'POST', `/api/orgs/${wid}/jira/start`, {});
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return back(code, r.data.state, r.data.state);
}
const jiraOf = async (k, wid) => (await call(k, 'GET', `/api/orgs/${wid}/jira`)).data.jira;
const link = (k, p, url) => call(k, 'PUT', `/api/projects/${p}`, { jira_url: url });

before(async () => {
  Object.assign(process.env, ENV);
  s = await start({ opsJobs: false, noScheduler: true, testbed: false, connectorOptions: { fetch: fakeFetch } });
  await s.app.ops.setConfig({ org_features: true }, null); await s.app.ops.config(true);
  for (const k of ['ADMIN', 'ATLASADMIN', 'PM', 'PMO', 'PROG', 'VIEWER', 'AUDITOR', 'ATLASPM', 'OUT']) { const u = await s.user(k); T[k] = u.token; id[k] = u.id; }
  nova = (await call('ADMIN', 'POST', '/api/orgs', { name: 'Nova Digital' })).data.id;
  atlas = (await call('ATLASADMIN', 'POST', '/api/orgs', { name: 'Atlas Construction' })).data.id;
  assert.ok(nova && atlas && nova !== atlas);
  prog = (await call('ADMIN', 'POST', `/api/orgs/${nova}/programs`, { name: 'Digital' })).data.id;
  await q("UPDATE billing_accounts SET plan_code = 'enterprise' WHERE workspace_id = $1", [nova]); // the Auditor role is part of Enterprise
  const place = async (k, wid, role, pg) => s.app.orgs.setMemberRole(id.ADMIN, wid, id[k], role, pg);
  await place('PM', nova, 'project_manager'); await place('PMO', nova, 'pmo_director'); await place('PROG', nova, 'program_manager', prog);
  await place('VIEWER', nova, 'viewer'); await place('AUDITOR', nova, 'auditor'); await place('ATLASPM', atlas, 'project_manager');
  falcon = (await s.project(T.PM, 'Falcon rollout')).id; tower = (await s.project(T.ATLASPM, 'Harbor tower')).id;
  await q('UPDATE projects SET workspace_id = $2, parent_id = $3 WHERE id = $1', [falcon, nova, prog]);
  await q('UPDATE projects SET workspace_id = $2 WHERE id = $1', [tower, atlas]);
  for (const p of [falcon, tower]) s.app.store.cache.delete(Number(p));
});
after(() => { for (const k of Object.keys(ENV)) delete process.env[k]; return s.close(); });

test('a Jira link is read strictly', () => {
  assert.deepEqual(parseLink('https://nova.atlassian.net/browse/FAL-12'), { host: 'nova.atlassian.net', key: 'FAL' });
  assert.deepEqual(parseLink(' https://nova.atlassian.net/jira/software/c/projects/fal/boards/3 '), { host: 'nova.atlassian.net', key: 'FAL' });
  assert.deepEqual(parseLink('https://nova.atlassian.net/secure/x.jspa?projectKey=FAL'), { host: 'nova.atlassian.net', key: 'FAL' });
  for (const bad of ['', null, 'FAL', 'http://nova.atlassian.net/browse/FAL', 'https://nova.atlassian.net/wiki', 'https://nova.atlassian.net@evil.example/browse/FAL', { a: 1 }]) assert.equal(parseLink(bad), null, String(bad));
});

test('before an Admin connects, nothing changes for a project', async () => {
  assert.deepEqual((await call('PM', 'GET', `/api/projects/${falcon}/jira`)).data.jira, { managed: false });
  const v = await jiraOf('ADMIN', nova);
  assert.equal(v.connected, false); assert.equal(v.available, true); assert.equal(v.can_manage, true);
});

test('only an Admin of the organization can manage its Jira', async () => {
  const before = (await audits(nova)).length;
  const actions = [['POST', 'start', {}], ['POST', 'test', {}], ['POST', 'site', { site_id: 'nova1' }], ['GET', 'projects'], ['PUT', 'projects', { key: 'HR', allowed: false }], ['DELETE', 'requests/1'], ['DELETE', '']];
  for (const k of ['PM', 'PMO', 'PROG', 'VIEWER', 'AUDITOR', 'ATLASADMIN', 'ATLASPM', 'OUT']) for (const [m, p, b] of actions) assert.equal((await call(k, m, `/api/orgs/${nova}/jira${p ? '/' + p : ''}`, b)).status, 403, `${k} ${m} ${p}`);
  assert.equal((await s.call('GET', `/api/orgs/${nova}/jira`)).status, 401);
  assert.equal((await audits(nova)).length, before, 'a refused change leaves no trace');
});

test('a super admin who is not a member has no access to the organization Jira or its projects', async () => {
  await q('INSERT INTO user_flags(user_id, is_super) VALUES ($1, true) ON CONFLICT (user_id) DO UPDATE SET is_super = true', [id.OUT]);
  assert.equal((await call('OUT', 'GET', `/api/orgs/${nova}/jira`)).status, 403);
  assert.equal((await call('OUT', 'GET', `/api/projects/${falcon}/jira`)).status, 404);
  await q('UPDATE user_flags SET is_super = false WHERE user_id = $1', [id.OUT]);
});

test('only the browser that started the sign in can finish it, and only once', async () => {
  const a = (await call('ADMIN', 'POST', `/api/orgs/${nova}/jira/start`, {})).data;
  assert.match(await back('ATLAS', a.state, null), /ok=0/, 'a person who was sent the address cannot connect their Jira here');
  assert.match(await back('NOVA', a.state, a.state), /ok=0/, 'and the address is used up');
  assert.equal((await jiraOf('ADMIN', nova)).connected, false);
});

test('a person who stops being an Admin during the sign in cannot finish it', async () => {
  await s.app.orgs.setMemberRole(id.ADMIN, nova, id.VIEWER, 'admin');
  const a = (await call('VIEWER', 'POST', `/api/orgs/${nova}/jira/start`, {})).data;
  await s.app.orgs.setMemberRole(id.ADMIN, nova, id.VIEWER, 'viewer');
  assert.match(await back('NOVA', a.state, a.state), /ok=0/);
  assert.equal((await jiraOf('ADMIN', nova)).connected, false);
});

test('an Admin connects once for the organization and every Jira project is allowed', async () => {
  assert.match(await connect('ADMIN', nova, 'NOVA'), /ok=1/);
  const v = await jiraOf('ADMIN', nova);
  assert.equal(v.connected, true); assert.equal(v.site, 'nova.atlassian.net'); assert.deepEqual(v.blocked, []);
  const l = (await call('ADMIN', 'GET', `/api/orgs/${nova}/jira/projects`)).data.projects;
  assert.deepEqual(l.map((p) => [p.key, p.allowed]), [['FAL', true], ['PORT', true], ['HR', true]]);
  assert.equal((await jiraOf('ATLASADMIN', atlas)).connected, false, 'the other organization is not touched');
  const rows = await audits(nova);
  assert.equal(rows.length, 1); assert.equal(rows[0].action, 'jira.connected'); assert.equal(Number(rows[0].actor_id), Number(id.ADMIN));
});

test('tokens are encrypted and never leave the server', async () => {
  const row = (await q('SELECT * FROM org_connections WHERE workspace_id = $1', [nova])).rows[0];
  assert.ok(row.secret && !JSON.stringify(row).includes('NOVA_SECRET'));
  for (const k of ['ADMIN', 'PM', 'PMO']) for (const p of [`/api/orgs/${nova}/jira`, `/api/projects/${falcon}/jira`, '/api/connections', '/api/me']) assert.doesNotMatch((await call(k, 'GET', p)).buf.toString(), /NOVA_SECRET|"secret"/, `${k} ${p}`);
});

test('other roles see the status, and only an Admin gets the lists', async () => {
  await call('ADMIN', 'PUT', `/api/orgs/${nova}/jira/projects`, { key: 'HR', allowed: false });
  for (const k of ['PMO', 'PROG', 'AUDITOR']) {
    const r = await call(k, 'GET', `/api/orgs/${nova}/jira`);
    assert.equal(r.status, 200, k); assert.equal(r.data.jira.can_manage, false);
    assert.deepEqual(Object.keys(r.data.jira).sort(), ['available', 'can_manage', 'checked_at', 'connected', 'site', 'status'], k);
  }
  for (const k of ['PM', 'VIEWER', 'ATLASADMIN', 'ATLASPM', 'OUT']) assert.equal((await call(k, 'GET', `/api/orgs/${nova}/jira`)).status, 403, k);
});

test('a project manager can link an allowed project of the own company and nothing else', async () => {
  const no = async (url, re) => { const r = await link('PM', falcon, url); assert.equal(r.status, 400, url); assert.match(r.data.error, re); return r.data.error; };
  await no('https://atlas.atlassian.net/browse/TWR-1', /another Jira site/);
  await no('https://nova.atlassian.net.evil.example/browse/FAL-1', /another Jira site/);
  await no('https://nova.atlassian.net/wiki/home', /full link/);
  const off = await no('https://nova.atlassian.net/browse/HR-1', /not available/), missing = await no('https://nova.atlassian.net/browse/ZZZ-1', /not available/);
  assert.equal(off, missing, 'a private project and one that does not exist give the same answer');
  assert.equal((await call('PM', 'GET', `/api/projects/${falcon}`)).data.project.jira_url || null, null, 'a refused link is not saved');
  const c = async (url) => (await call('PM', 'POST', `/api/projects/${falcon}/jira/check`, { url })).data.check;
  const hidden = await c('https://nova.atlassian.net/browse/HR-1');
  assert.equal(hidden.ok, false); assert.equal(hidden.name, null, 'the name of a turned off project is not sent');
  assert.deepEqual({ ...(await c('https://nova.atlassian.net/browse/ZZZ-1')), key: 'HR' }, hidden);
  assert.equal((await c('https://nova.atlassian.net/browse/FAL-1')).name, 'Falcon rollout');
  assert.equal((await link('PM', falcon, 'https://nova.atlassian.net/browse/FAL-1')).status, 200);
  assert.equal((await call('PM', 'GET', `/api/projects/${falcon}/jira`)).data.jira.linked, 'FAL');
});

test('roles without control of the project cannot link, check or ask', async () => {
  const want = { PMO: 403, PROG: 403, VIEWER: 403, ADMIN: 404, AUDITOR: 404, ATLASADMIN: 404, ATLASPM: 404, OUT: 404 }, url = 'https://nova.atlassian.net/browse/PORT-1';
  for (const [k, v] of Object.entries(want)) {
    assert.equal((await link(k, falcon, url)).status, v, 'link ' + k);
    for (const a of ['check', 'request']) assert.equal((await call(k, 'POST', `/api/projects/${falcon}/jira/${a}`, { url })).status, v, `${a} ${k}`);
  }
});

test('asking for a project reaches the Admin, who can decline or allow it', async () => {
  const ask = () => call('PM', 'POST', `/api/projects/${falcon}/jira/request`, { url: 'https://nova.atlassian.net/browse/HR-1' });
  assert.equal((await ask()).status, 200); assert.equal((await ask()).status, 200);
  let r = (await jiraOf('ADMIN', nova)).requests;
  assert.equal(r.length, 1, 'asking twice is one request'); assert.equal(r[0].key, 'HR'); assert.equal(r[0].project, 'Falcon rollout');
  assert.equal((await call('ATLASADMIN', 'DELETE', `/api/orgs/${atlas}/jira/requests/${r[0].id}`)).status, 404, 'another organization cannot reach it');
  assert.equal((await call('ADMIN', 'DELETE', `/api/orgs/${nova}/jira/requests/${r[0].id}`)).status, 200);
  await ask();
  assert.equal((await call('ADMIN', 'PUT', `/api/orgs/${nova}/jira/projects`, { key: 'HR', allowed: true })).status, 200);
  assert.deepEqual((await jiraOf('ADMIN', nova)).requests, []);
  assert.equal((await call('ADMIN', 'PUT', `/api/orgs/${nova}/jira/projects`, { key: 'HR', allowed: 'yes' })).status, 400);
  await call('ADMIN', 'PUT', `/api/orgs/${nova}/jira/projects`, { key: 'HR', allowed: false });
  const a = await audits(nova);
  assert.ok(a.some((x) => x.action === 'jira.project_requested' && Number(x.actor_id) === Number(id.PM)), 'the request names the person who asked');
  assert.ok(a.some((x) => x.action === 'jira.project_off' && Number(x.actor_id) === Number(id.ADMIN) && x.meta.key === 'HR'));
});

test('a project manager syncs through the organization, with no Jira connection of their own', async () => {
  const me = (await call('PM', 'GET', '/api/connections')).data.connections.jira;
  assert.equal(me.managed, true); assert.equal(me.connected, true);
  const r = (await call('PM', 'POST', `/api/projects/${falcon}/sync`, {})).data;
  assert.deepEqual(r.errors, {}); assert.ok(r.report.jira >= 1);
  const n = (await q('SELECT data FROM projects WHERE id = $1', [falcon])).rows.length; assert.equal(n, 1);
  assert.equal((await call('PM', 'POST', `/api/projects/${falcon}/sync`, {})).data.report.jira, 0, 'the same issue is not added twice');
});

test('turning a project off pauses its sync, and turning it on resumes it', async () => {
  await call('ADMIN', 'PUT', `/api/orgs/${nova}/jira/projects`, { key: 'FAL', allowed: false });
  seen.length = 0;
  const r = (await call('PM', 'POST', `/api/projects/${falcon}/sync`, {})).data;
  assert.match(r.errors.jira, /turned off/); assert.ok(!seen.some((u) => u.includes('search/jql')), 'Jira is not asked for the issues');
  assert.equal((await call('PM', 'GET', `/api/projects/${falcon}/jira`)).data.jira.reason, 'off');
  await call('ADMIN', 'PUT', `/api/orgs/${nova}/jira/projects`, { key: 'FAL', allowed: true });
  assert.deepEqual((await call('PM', 'POST', `/api/projects/${falcon}/sync`, {})).data.errors, {});
});

test('two organizations never share a connection or a list', async () => {
  assert.match(await connect('ATLASADMIN', atlas, 'ATLAS'), /ok=1/);
  assert.equal((await jiraOf('ATLASADMIN', atlas)).site, 'atlas.atlassian.net');
  assert.deepEqual((await jiraOf('ATLASADMIN', atlas)).blocked, [], 'the turned off projects of the other organization do not apply here');
  assert.equal((await link('ATLASPM', tower, 'https://nova.atlassian.net/browse/FAL-1')).status, 400);
  assert.equal((await link('ATLASPM', tower, 'https://atlas.atlassian.net/browse/TWR-1')).status, 200);
  assert.equal((await call('ATLASPM', 'PUT', `/api/projects/${falcon}`, { jira_url: 'https://atlas.atlassian.net/browse/TWR-1' })).status, 404);
  // a project that changes organization keeps its old link, and the sync refuses it instead of reading the other company
  await q('UPDATE projects SET workspace_id = $2 WHERE id = $1', [tower, nova]); seen.length = 0;
  assert.match((await call('ATLASPM', 'POST', `/api/projects/${tower}/sync`, {})).data.errors.jira, /does not belong/);
  assert.ok(!seen.some((u) => u.includes('/ex/jira/')), 'nothing was read');
  await q('UPDATE projects SET workspace_id = $2 WHERE id = $1', [tower, atlas]);
});

test('an expired token is renewed once, also when several requests need it together', async () => {
  expiresIn = 1; assert.match(await connect('ADMIN', nova, 'NOVA'), /ok=1/); expiresIn = 3600; renewals = 0;
  assert.deepEqual((await jiraOf('ADMIN', nova)).blocked, ['HR'], 'connecting again keeps the projects that were turned off');
  const all = await Promise.all([1, 2, 3].map(() => call('ADMIN', 'GET', `/api/orgs/${nova}/jira/projects`)));
  assert.deepEqual(all.map((r) => r.status), [200, 200, 200]); assert.equal(renewals, 1);
  assert.equal((await jiraOf('ADMIN', nova)).status, 'ok');
});

test('when Jira refuses the connection the Admin sees it, and it recovers', async () => {
  refused = true;
  const r = (await call('PM', 'POST', `/api/projects/${falcon}/sync`, {})).data;
  assert.match(r.errors.jira, /organization admin/);
  assert.equal((await jiraOf('ADMIN', nova)).status, 'error');
  refused = false;
  assert.equal((await call('ADMIN', 'POST', `/api/orgs/${nova}/jira/test`, {})).data.jira.status, 'ok');
});

test('disconnecting removes the token, keeps the turned off projects and leaves the other organization alone', async () => {
  assert.equal((await call('ADMIN', 'DELETE', `/api/orgs/${nova}/jira`)).status, 200);
  const row = (await q('SELECT secret, blocked FROM org_connections WHERE workspace_id = $1', [nova])).rows[0];
  assert.equal(row.secret, null); assert.deepEqual(row.blocked, ['HR']);
  assert.equal((await jiraOf('ATLASADMIN', atlas)).connected, true);
  assert.equal((await link('PM', falcon, 'https://nova.atlassian.net/browse/PORT-1')).status, 400);
  assert.equal((await call('PM', 'GET', `/api/projects/${falcon}/jira`)).data.jira.reason, 'disconnected');
  assert.equal((await call('ADMIN', 'DELETE', `/api/orgs/${nova}/jira`)).status, 404);
  assert.equal((await audits(nova)).filter((x) => x.action === 'jira.disconnected').length, 1);
});

test('the app works before Publish has added the new tables', async () => {
  await q('DROP TABLE org_connection_requests'); await q('DROP TABLE org_connections'); await q('ALTER TABLE oauth_states DROP COLUMN workspace_id');
  assert.equal((await call('PM', 'GET', '/api/me')).status, 200);
  assert.equal((await call('PM', 'GET', '/api/connections')).status, 200);
  assert.deepEqual((await call('PM', 'GET', `/api/projects/${falcon}/jira`)).data.jira, { managed: false });
  assert.equal((await call('PM', 'POST', `/api/projects/${falcon}/sync`, {})).data.needs_connection, true);
  assert.equal((await link('PM', falcon, 'https://nova.atlassian.net/browse/PORT-1')).status, 200);
  assert.equal((await jiraOf('ADMIN', nova)).connected, false);
  const r = await call('ADMIN', 'POST', `/api/orgs/${nova}/jira/start`, {});
  assert.equal(r.status, 503); assert.match(r.data.error, /Publish/);
  // a personal sign in still works
  const st = await call('PM', 'POST', '/api/connections/jira/start', {});
  assert.match(await back('NOVA', new URL(st.data.url).searchParams.get('state')), /ok=1/);
});
