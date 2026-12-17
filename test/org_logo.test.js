'use strict';
// The organization logo: who may read and change it, the rules the server enforces, the AI fix plan, the super admin routes,
// the side menu status and the audit trail.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { start } = require('./helpers');
const { check, cleanPlan, svgSafe, RULES } = require('../server/orglogo');

process.env.SUPER_ADMIN_EMAILS = 'logoboss@test.co';

// A PNG header is all the server reads, so a header with the size is enough to test the rules.
function png(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; b[25] = 6;
  return 'data:image/png;base64,' + b.toString('base64');
}
const svg = (body, vb = '0 0 400 100') => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`).toString('base64');

let s, boss, admin, pmo, pm, viewer, auditor, outsider, other, wid, wid2, calls = 0;
const A = (m, p, b) => s.call(m, '/api/admin' + p, b, boss.token);

before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  s = await start({ opsJobs: false, logoAi: async (payload) => { calls++; assert.equal(payload.content[0].type, 'image'); return { text: '{"crop":{"x":0.1,"y":0.2,"w":0.8,"h":0.5},"background":"remove","background_color":"#ffffff","trim":true,"padding":0.05,"notes":"I removed the white box."}', usage: { input_tokens: 900, output_tokens: 60 } }; } });
  await s.app.ops.setConfig({ org_features: true }, null); await s.app.ops.config(true);
  process.env.SUPER_ADMIN_ALLOW_REGISTER = '1';
  const r = await s.call('POST', '/api/auth/register', { name: 'Logo Boss', email: 'logoboss@test.co', password: 'Pm-Test-4821' });
  delete process.env.SUPER_ADMIN_ALLOW_REGISTER;
  boss = { token: r.data.token, id: r.data.user.id };
  admin = await s.user('Admin'); pmo = await s.user('Pmo'); pm = await s.user('Pm'); viewer = await s.user('Viewer'); auditor = await s.user('Auditor'); outsider = await s.user('Outsider'); other = await s.user('Other');
  await s.project(admin.token, 'Tower');
  wid = (await s.call('POST', '/api/orgs/convert', { name: 'Acme' }, admin.token)).data.id;
  await s.project(other.token, 'Other tower');
  wid2 = (await s.call('POST', '/api/orgs/convert', { name: 'Globex' }, other.token)).data.id;
  await s.app.db.query("UPDATE billing_accounts SET plan_code = 'enterprise' WHERE workspace_id = $1", [wid]); // the Auditor role and the audit trail are part of Enterprise
  for (const [u, type] of [[pmo, 'pmo_director'], [pm, 'project_manager'], [viewer, 'viewer'], [auditor, 'auditor']]) {
    const x = await A('POST', `/orgs/${wid}/members`, { user_id: u.id, type });
    assert.equal(x.status, 200, JSON.stringify(x.data));
  }
});
after(() => s.close());

test('the rules: format, shape, size and safe SVG', () => {
  assert.equal(check(png(640, 160)).width, 640);
  assert.equal(check(png(160, 160)).height, 160);
  assert.throws(() => check(png(160, 320)), /square or wider/);
  assert.throws(() => check(png(1200, 100)), /square or wider/);
  assert.throws(() => check(png(200, 40)), /at least 64 pixels tall/);
  assert.throws(() => check(png(3000, 2500)), /at most 2000/);
  assert.throws(() => check('data:image/gif;base64,R0lGODlhAQABAAAAACw='), /PNG, SVG, WebP or JPEG/);
  assert.throws(() => check('data:image/png;base64,' + Buffer.from('not a png at all, really not').toString('base64')), /not really an image/);
  assert.throws(() => check('data:image/png;base64,' + Buffer.alloc(RULES.max_bytes + 10).toString('base64')), /too large/);
  assert.equal(check(svg('<rect width="400" height="100" fill="#123456"/>')).mime, 'image/svg+xml');
  assert.throws(() => check(svg('<script>alert(1)</script>')), /active parts/);
  assert.throws(() => check(svg('<image href="https://evil.example/x.png"/>')), /active parts/);
  assert.throws(() => check(svg('<rect onload="x()"/>')), /active parts/);
  assert.ok(svgSafe(Buffer.from('<svg><use href="#a"/></svg>')));
});

test('the AI plan is cleaned before the browser uses it', () => {
  const p = cleanPlan({ crop: { x: -1, y: 0.1, w: 5, h: 0.5 }, background: 'paint it', background_color: 'zz', padding: 3, notes: 'a\nb' });
  assert.equal(p.background, 'keep'); assert.equal(p.padding, 0.2); assert.equal(p.notes, 'a b'); assert.ok(!p.background_color);
  assert.deepEqual(p.crop, { x: 0, y: 0.1, w: 1, h: 0.5 });
  assert.equal(cleanPlan({ crop: { x: 0, y: 0, w: 1, h: 1 } }).crop, undefined, 'a crop of the whole image is no crop');
  assert.equal(cleanPlan(null), null);
});

test('no logo means Project OS: the status carries the organization but no logo', async () => {
  const me = (await s.call('GET', '/api/me', null, pm.token)).data.status;
  assert.equal(me.org_brand.id, wid); assert.equal(me.org_brand.name, 'Acme'); assert.equal(me.org_brand.logo, null);
  assert.equal((await s.call('GET', '/api/me', null, outsider.token)).data.status.org_brand, null);
  const g = await s.call('GET', `/api/orgs/${wid}/logo`, null, admin.token);
  assert.equal(g.status, 200); assert.equal(g.data.logo, null); assert.equal(g.data.can_edit, true); assert.equal(g.data.rules.min_height, 64);
});

test('only an organization Admin changes the logo, every member reads it, nobody outside does', async () => {
  const body = { data_url: png(640, 160) };
  for (const u of [pmo, pm, viewer, auditor]) {
    assert.equal((await s.call('PUT', `/api/orgs/${wid}/logo`, body, u.token)).status, 403);
    assert.equal((await s.call('DELETE', `/api/orgs/${wid}/logo`, null, u.token)).status, 403);
    assert.equal((await s.call('POST', `/api/orgs/${wid}/logo/fix`, { preview: png(640, 160) }, u.token)).status, 403);
  }
  for (const u of [outsider, other]) {
    assert.equal((await s.call('GET', `/api/orgs/${wid}/logo`, null, u.token)).status, 403);
    assert.equal((await s.call('PUT', `/api/orgs/${wid}/logo`, body, u.token)).status, 403);
  }
  // the Admin of another organization cannot reach this one either
  assert.equal((await s.call('PUT', `/api/orgs/${wid}/logo`, body, other.token)).status, 403);
  assert.equal((await s.call('GET', `/api/orgs/${wid}/logo`, null, admin.token)).data.logo, null, 'nothing was saved by a refused call');

  const put = await s.call('PUT', `/api/orgs/${wid}/logo`, { ...body, ai_fixed: true }, admin.token);
  assert.equal(put.status, 200); assert.equal(put.data.logo.width, 640); assert.equal(put.data.logo.ai_fixed, true);
  for (const u of [pmo, pm, viewer, auditor]) {
    const g = await s.call('GET', `/api/orgs/${wid}/logo`, null, u.token);
    assert.equal(g.status, 200); assert.equal(g.data.logo.data_url, body.data_url); assert.equal(g.data.can_edit, false);
    assert.equal((await s.call('GET', '/api/me', null, u.token)).data.status.org_brand.logo, body.data_url, 'the side menu shows it for every member');
  }
  // the other organization keeps Project OS
  assert.equal((await s.call('GET', '/api/me', null, other.token)).data.status.org_brand.logo, null);
  // a logo that breaks the rules is refused even when the screen is skipped
  assert.equal((await s.call('PUT', `/api/orgs/${wid}/logo`, { data_url: png(100, 300) }, admin.token)).status, 400);
  assert.equal((await s.call('PUT', `/api/orgs/${wid}/logo`, { data_url: svg('<script>1</script>') }, admin.token)).status, 400);
  assert.equal((await s.call('GET', `/api/orgs/${wid}/logo`, null, pm.token)).data.logo.data_url, body.data_url);
  // every change is in the organization audit trail with the real actor
  const rows = (await s.app.db.query("SELECT actor_id, action, meta FROM org_audit WHERE workspace_id = $1 AND action LIKE 'logo.%' ORDER BY id", [wid])).rows;
  assert.equal(rows.length, 1); assert.equal(Number(rows[0].actor_id), admin.id); assert.equal(rows[0].meta.ai_fixed, true);
  assert.ok(!JSON.stringify(rows[0].meta).includes('base64'), 'the image is not copied into the audit trail');
});

test('the AI fix plan: Claude answers a clean plan and the use is recorded, AI off falls back to rules', async () => {
  const preview = png(640, 160);
  const r = await s.call('POST', `/api/orgs/${wid}/logo/fix`, { preview, analysis: { width: 640, height: 160 } }, admin.token);
  assert.equal(r.status, 200); assert.equal(r.data.engine, 'rules'); assert.equal(r.data.reason, 'no_key', 'without a key the browser fixes it with rules');
  process.env.ANTHROPIC_API_KEY = 'test-key';
  try {
    const before = calls;
    const a = await s.call('POST', `/api/orgs/${wid}/logo/fix`, { preview, analysis: { width: 640, height: 160, failed: ['Background: Solid #FFFFFF'] } }, admin.token);
    assert.equal(a.status, 200); assert.equal(a.data.engine, 'ai'); assert.equal(calls, before + 1);
    assert.deepEqual(a.data.plan.crop, { x: 0.1, y: 0.2, w: 0.8, h: 0.5 }); assert.equal(a.data.plan.background, 'remove'); assert.equal(a.data.plan.background_color, '#FFFFFF');
    const used = (await s.app.db.query("SELECT count(*) AS n FROM ai_usage WHERE user_id = $1 AND source = 'organization logo'", [admin.id])).rows[0];
    assert.equal(Number(used.n), 1);
    assert.equal((await s.call('POST', `/api/orgs/${wid}/logo/fix`, { preview: 'data:text/html;base64,PGI+' }, admin.token)).status, 400);
    // the organization's AI policy applies here too
    await s.app.db.query("UPDATE workspaces SET settings = settings || $2::jsonb WHERE id = $1", [wid, JSON.stringify({ ai: { enabled: false } })]);
    const off = await s.call('POST', `/api/orgs/${wid}/logo/fix`, { preview }, admin.token);
    assert.equal(off.data.engine, 'rules'); assert.equal(off.data.reason, 'ai_off'); assert.equal(calls, before + 1, 'Claude was not called');
    await s.app.db.query("UPDATE workspaces SET settings = settings || $2::jsonb WHERE id = $1", [wid, JSON.stringify({ ai: { enabled: true } })]);
  } finally { delete process.env.ANTHROPIC_API_KEY; }
});

test('the super admin sees, replaces and removes the logo of any organization', async () => {
  const list = (await A('GET', '/orgs')).data.organizations;
  assert.ok(list.find((o) => o.id === wid).logo_v > 0); assert.equal(list.find((o) => o.id === wid2).logo_v, null);
  assert.ok(!JSON.stringify(list).includes('base64'), 'the list carries no images');
  const img = await s.call('GET', `/api/admin/orgs/${wid}/logo.img`, null, boss.token);
  assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png'); assert.match(img.headers.get('content-security-policy'), /sandbox/);
  assert.equal((await s.call('GET', `/api/admin/orgs/${wid}/logo.img`, null, admin.token)).status, 403, 'only super admins use the platform routes');
  assert.equal((await s.call('PUT', `/api/admin/orgs/${wid2}/logo`, { data_url: png(400, 100) }, admin.token)).status, 403);
  const d = (await A('GET', '/orgs/' + wid)).data;
  assert.equal(d.logo.width, 640); assert.equal(d.logo_rules.ratio_max, 5);
  const set = await A('PUT', `/orgs/${wid2}/logo`, { data_url: svg('<rect width="400" height="100"/>') });
  assert.equal(set.status, 200); assert.equal(set.data.logo.mime, 'image/svg+xml');
  assert.equal((await s.call('GET', '/api/me', null, other.token)).data.status.org_brand.logo, set.data.logo.data_url);
  assert.equal((await A('PUT', `/orgs/${wid2}/logo`, { data_url: png(50, 50) })).status, 400, 'the same rules apply to the platform owner');
  const fix = await A('POST', `/orgs/${wid2}/logo/fix`, { preview: png(400, 100) });
  assert.equal(fix.status, 200); assert.equal(fix.data.engine, 'rules');
  assert.equal((await A('DELETE', `/orgs/${wid2}/logo`)).status, 200);
  assert.equal((await s.call('GET', '/api/me', null, other.token)).data.status.org_brand.logo, null, 'back to Project OS');
  const trail = (await s.app.db.query("SELECT actor_id, action, meta FROM org_audit WHERE workspace_id = $1 ORDER BY id", [wid2])).rows.filter((r) => /logo/.test(r.action));
  assert.deepEqual(trail.map((r) => r.action), ['platform.logo.changed', 'platform.logo.removed']);
  assert.ok(trail.every((r) => Number(r.actor_id) === boss.id && r.meta.via === 'platform owner'));
  const adm = (await s.app.db.query("SELECT action FROM admin_audit WHERE action LIKE 'org.logo%' ORDER BY id")).rows.map((r) => r.action);
  assert.deepEqual(adm, ['org.logo', 'org.logo_remove']);
  assert.equal((await A('GET', '/orgs/999999/logo')).status, 404);
});

test('an Admin removes the logo and everyone is back on Project OS', async () => {
  assert.equal((await s.call('DELETE', `/api/orgs/${wid}/logo`, null, admin.token)).status, 200);
  assert.equal((await s.call('GET', '/api/me', null, pm.token)).data.status.org_brand.logo, null);
  const rows = (await s.app.db.query("SELECT action FROM org_audit WHERE workspace_id = $1 AND action LIKE 'logo.%' ORDER BY id", [wid])).rows.map((r) => r.action);
  assert.deepEqual(rows, ['logo.changed', 'logo.removed']);
});

test('without the new table the app still runs and shows Project OS', async () => {
  await s.app.db.query('DROP TABLE org_logos');
  const me = await s.call('GET', '/api/me', null, pm.token);
  assert.equal(me.status, 200); assert.equal(me.data.status.org_brand.logo, null);
  assert.equal((await s.call('GET', `/api/orgs/${wid}/logo`, null, admin.token)).data.logo, null);
  const put = await s.call('PUT', `/api/orgs/${wid}/logo`, { data_url: png(640, 160) }, admin.token);
  assert.equal(put.status, 503); assert.match(put.data.error, /Publish/);
  assert.equal((await A('GET', '/orgs')).status, 200);
});

test('the pages load the logo editor and the side menu falls back to Project OS', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
  for (const f of ['app.html', 'admin.html']) { const h = read(f); assert.ok(h.includes('"orglogo.js"') && h.includes('"orglogo.css"'), f); }
  const app = read('app.js');
  assert.match(app, /const brandInner = \(\) => \{ const b = orgBrand\(\); return b \? /);
  assert.match(app, /\$\{PM\.logo\.mark\(\)\}<\/div><span class="grow">\$\{t\('app_name'\)\}/, 'Project OS stays the default');
  const ol = read('orglogo.js');
  for (const lang of ['en', 'ar']) assert.ok(/fix_ai:/.test(ol) && ol.includes(lang + ': {'), lang);
  assert.ok(!/window\.(confirm|alert|prompt)\(/.test(ol), 'no native dialogs');
});
