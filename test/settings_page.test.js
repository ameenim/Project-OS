'use strict';
// The Settings page (You and Organization) and the sections of the project settings. The menu is run here with a small stand in
// for the browser, the rights behind it are checked against the server.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { start } = require('./helpers');
let s; before(async () => { s = await start({ noScheduler: true }); }); after(() => s.close());
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

function page(roles) {
  const moved = [], shown = [];
  const PM = { I18N: { en: {}, ar: {} }, views: {}, state: { user: { id: 1, name: 'A' }, status: { org: roles.length > 0, org_id: roles.length ? 5 : null, org_name: 'Acme', org_roles: roles } },
    esc: String, t: (k) => k, icon: () => '', $: () => null, $$: () => [], billing: { info: () => ({ paid: false }) },
    shell: (key, html) => { shown.push(html); throw new Error('drawn'); } };
  vm.runInNewContext(read('app_settings.js'), { window: { PM, addEventListener() {} }, location: { replace: (h) => moved.push(h) }, history: {}, document: {}, URL, console });
  return { PM, async open(...parts) { moved.length = 0; shown.length = 0; await PM.views.settings(parts).catch((e) => { if (e.message !== 'drawn') throw e; }); return { to: moved[0], menu: [...(shown[0] || '').matchAll(/data-set="([^"]+)"/g)].map((m) => m[1]) }; } };
}

test('each role gets its own sections', async () => {
  const you = ['profile', 'preferences', 'desktop', 'notifications', 'security', 'connections', 'agent-rules', 'data'];
  const want = {
    '': [...you, 'billing'],
    project_manager: you,
    admin: [...you, 'org-general', 'org-people', 'org-integrations', 'org-ai', 'org-plan', 'org-security'],
    pmo_director: [...you, 'org-people', 'org-integrations', 'org-ai', 'org-plan'],
    program_manager: [...you, 'org-people', 'org-integrations', 'org-ai'],
    viewer: [...you.filter((k) => k !== 'agent-rules'), 'org-people'],
    auditor: ['profile', 'preferences', 'notifications', 'security', 'org-plan', 'org-security'],
  };
  for (const [r, list] of Object.entries(want)) {
    const { menu } = await page(r ? [r] : []).open('profile');
    // a Project Manager has no organization the screens open on, which the server reports as no organization
    assert.deepEqual(r === 'project_manager' ? menu.filter((k) => !k.startsWith('org-')) : menu, list, r || 'no organization');
    assert.ok(!menu.some((k) => /project/.test(k)), 'project settings stay in the project');
  }
});

test('an unknown or closed section opens the first one the person has', async () => {
  assert.equal((await page([]).open('nope')).to, '#/settings/profile');
  assert.equal((await page([]).open('org', '5', 'people')).to, '#/settings/profile');
  assert.equal((await page(['viewer']).open('org', '5', 'plan')).to, '#/settings/org/5/people');
  assert.equal((await page(['auditor']).open('org')).to, '#/settings/org/5/plan');
  assert.equal((await page(['pmo_director']).open('billing')).to, '#/settings/profile');
});

test('the old addresses lead to the new places', () => {
  const app = read('app.js'), a = app.indexOf('  function movedTo('), src = app.slice(a, app.indexOf('\n  }\n', a) + 4);
  const to = (h) => vm.runInNewContext(`${src};movedTo(${JSON.stringify(h.split('/'))})`);
  for (const [from, where] of Object.entries({
    account: '#/settings/profile', billing: '#/settings/billing', 'agents/setup': '#/settings/agent-rules', 'organization/5/people': '#/settings/org/5/people',
    'organization/5/people/handover': '#/settings/org/5/people/handover', 'organization/5/integrations': '#/settings/org/5/integrations', 'organization/5/plan': '#/settings/org/5/plan', 'organization/5/plan/security': '#/settings/org/5/security',
  })) assert.equal(to(from), where, from);
  for (const stay of ['organization', 'organization/5/structure', 'organization/5/program/7', 'agents', 'agents/market', 'p/1/settings']) assert.equal(to(stay), null, stay);
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'public')).filter((x) => /^app.*\.js$/.test(x))) assert.doesNotMatch(read(f), /["'`]#\/(account|billing|agents\/setup)["'`]/, f + ' links to the new place');
});

test('the menu has one Settings entry and the page loads before the screens that use it', () => {
  const html = read('app.html'), app = read('app.js');
  assert.match(app, /href="#\/settings" id="navSettings"/);
  assert.doesNotMatch(app, /nav_billing|nav_org_people|nav_org_plan/);
  assert.ok(html.indexOf('"app.js"') < html.indexOf('"app_settings.js"') && html.indexOf('"app_settings.js"') < html.indexOf('"app_other.js"'));
  assert.match(html, /href="settings\.css"/);
});

test('settings texts exist in English and Arabic, and the styles use tokens only', () => {
  const { PM } = page([]), en = Object.keys(PM.I18N.en), used = new Set();
  assert.deepEqual(en.slice().sort(), Object.keys(PM.I18N.ar).sort());
  for (const k of en) { assert.doesNotMatch(PM.I18N.en[k], /[;–—]/, k); assert.deepEqual((PM.I18N.en[k].match(/\{\w+\}/g) || []).sort(), (PM.I18N.ar[k].match(/\{\w+\}/g) || []).sort(), k); }
  for (const f of ['app_settings.js', 'app_other.js', 'app_org_ui.js', 'app_agents.js', 'app_org_integrations.js', 'app_onboard.js', 'app.js']) for (const m of read(f).matchAll(/'(st_[a-z_]+)'/g)) used.add(m[1]);
  assert.deepEqual([...used].filter((k) => !en.includes(k)), []);
  const css = read('settings.css');
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|\b(?:rgb|hsl)a?\s*\(/i); assert.doesNotMatch(css, /font-(size|weight):\s*\d/);
});

test('only an Admin renames the organization, and the change is in the audit trail', async () => {
  const J = (m, p, b, t) => s.call(m, p, b, t);
  await s.app.ops.setConfig({ org_features: true }, null); await s.app.ops.config(true);
  const A = await s.user('Admin'), V = await s.user('Pmo'), out = await s.user('Other');
  const id = (await J('POST', '/api/orgs', { name: 'Acme' }, A.token)).data.id;
  await J('PUT', `/api/orgs/${id}/seats`, { seats: 3 }, A.token);
  assert.equal((await J('POST', `/api/orgs/${id}/invites`, { email: V.email, role: 'pmo_director' }, A.token)).status, 200);
  await J('POST', `/api/orgs/invites/${(await J('GET', '/api/orgs', null, V.token)).data.invites[0].id}/accept`, {}, V.token);
  for (const u of [V, out]) assert.ok((await J('PUT', `/api/orgs/${id}`, { name: 'Mine' }, u.token)).status >= 403);
  const r = await J('PUT', `/api/orgs/${id}`, { name: 'Acme Two' }, A.token);
  assert.equal(r.status, 200); assert.equal(r.data.name, 'Acme Two');
  assert.equal((await J('GET', '/api/me', null, A.token)).data.status.org_name, 'Acme Two');
  const log = await s.app.db.query("SELECT actor_id FROM org_audit WHERE workspace_id = $1 AND action = 'organization.renamed'", [id]);
  assert.deepEqual(log.rows.map((x) => Number(x.actor_id)), [Number(A.id)]);
});

test('archiving is one change that can be undone, and a viewer cannot archive or change the sync', async () => {
  const u = await s.user(), vw = await s.user(), p = await s.project(u.token, 'Archive me');
  await s.call('POST', `/api/projects/${p.id}/members`, { email: vw.email, role: 'viewer' }, u.token);
  assert.equal((await s.call('PUT', `/api/projects/${p.id}`, { status: 'archived' }, vw.token)).status, 403);
  assert.equal((await s.call('PUT', `/api/projects/${p.id}/sync-schedule`, { mode: 'daily', time: '08:00' }, vw.token)).status, 403);
  const before = (await s.call('GET', `/api/projects/${p.id}`, null, u.token)).data.project;
  for (const status of ['archived', 'active']) {
    const r = (await s.call('PUT', `/api/projects/${p.id}`, { status }, u.token)).data.project;
    assert.equal(r.status, status); assert.equal(r.name, before.name); assert.deepEqual(r.work_days, before.work_days);
  }
});
