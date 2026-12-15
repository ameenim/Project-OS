'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const keysOf = (src, lang) => {
  // every key written inside the Object.assign(PM.I18N.<lang>, { ... }) blocks of a file
  const out = new Set();
  const re = new RegExp(`Object\\.assign\\(PM\\.I18N\\.${lang}, \\{([\\s\\S]*?)\\n  \\}\\);`, 'g');
  for (const m of src.matchAll(re)) for (const k of m[1].matchAll(/(?:^|[\s,{])([a-z][a-z0-9_]*):\s*'/g)) out.add(k[1]);
  return out;
};

test('the organization screens have every text in English and Arabic', () => {
  for (const f of ['app_org_ui.js', 'app_org_integrations.js', 'app_dash.js']) {
    const src = read(f), en = keysOf(src, 'en'), ar = keysOf(src, 'ar');
    assert.ok(en.size > 20, f + ' defines its texts');
    assert.deepEqual([...en].filter((k) => !ar.has(k)), [], f + ' is missing Arabic texts');
    assert.deepEqual([...ar].filter((k) => !en.has(k)), [], f + ' is missing English texts');
  }
});

test('Structure stays a screen, the rest of the organization is in Settings, and the screens load with the organization group', () => {
  const html = read('app.html'), app = read('app.js'), org = read('app_org.js');
  assert.match(html, /data-group="org" src="app_org_ui\.js"/);
  assert.ok(html.indexOf('app_org_ui.js') < html.indexOf('app_org_integrations.js') && html.includes('data-group="org" src="app_org_integrations.js"'), 'the Integrations screen loads after the screens it joins');
  assert.ok(html.indexOf('app_org.js') < html.indexOf('app_org_ui.js'), 'the route loads before the screens');
  assert.ok(app.includes('nav_org_structure'));
  assert.match(read('app_org_ui.js'), /PM\.orgUi = \{ structure, people, plan, ai, security \}/);
  // the older addresses forward and the separate overview page is gone
  assert.match(org, /kind === 'overview'\) \{ location\.replace\('#\/'\)/);
  assert.ok(!/async function overviewPage/.test(org));
  assert.match(org, /PM\.orgUi\.structure\(wid\)/);
});

test('the Dashboard offers the organization overview to the roles that run or read the organization', () => {
  const dash = read('app_dash.js');
  assert.match(dash, /org: \{\s*size: 'l', title: 'ow_title', only: \(\) => orgLevel\(\['admin', 'pmo_director', 'program_manager', 'viewer'\]\)/);
  assert.match(dash, /DEFAULT_ORDER = \['org', 'pmo'/);
  assert.match(read('app_widgets.js'), /org: 'overview'/);
});

test('role changes go through Edit then Save and never change on a dropdown alone', () => {
  const ui = read('app_org_ui.js');
  assert.match(ui, /data-edit=/);
  assert.match(ui, /data-save=/);
  // the dropdown only exists in the editing row, and it never sends a change by itself
  assert.ok(!/rs\.onchange = .*api\('PUT'/.test(ui));
});

test('the new organization styles use tokens only', () => {
  const css = read('org.css'), mine = css.slice(css.indexOf('/* Structure:')).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(mine.length > 1000);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(mine), 'no hex colors');
  assert.ok(!/font-weight:\s*\d/.test(mine), 'no raw font weights');
  assert.ok(!/font-size:\s*\d+px/.test(mine), 'no raw font sizes');
});
