// Starts the real app with a throwaway profile, lets it build a small schedule, save it in every format and quit,
// then checks the result. Used by `npm test` here and by the installer workflow before it builds.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const electron = require('electron'); // the path of the Electron program when required from Node
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectos-smoke-'));
const out = path.join(dir, 'result.json'), files = path.join(dir, 'files');
fs.mkdirSync(files);
const env = { ...process.env, PROJECTOS_SMOKE: out, PROJECTOS_SMOKE_DIR: files, PROJECTOS_USERDATA: path.join(dir, 'profile') };
delete env.ELECTRON_RUN_AS_NODE; // set by some shells and editors; it would start Electron as plain Node
const r = spawnSync(electron, [path.join(__dirname, '..')], {
  env,
  timeout: 120000, stdio: 'inherit',
});
const fail = (m) => { console.error(`Smoke test failed: ${m}`); process.exit(1); };
if (r.error) fail(r.error.message);
if (!fs.existsSync(out)) fail('the app did not report back');
const raw = fs.readFileSync(out, 'utf8');
let s; try { s = JSON.parse(raw); } catch (e) { fail(raw); }
const want = { engine: true, msp: true, tasks: 2, buildStart: '2027-01-10', critical: 2, xml: true, file: 2, rows: 2, bars: 2, links: 1, afterUndo: 0 };
for (const [k, v] of Object.entries(want)) if (s[k] !== v) fail(`${k} is ${JSON.stringify(s[k])}, expected ${JSON.stringify(v)}`);
for (const ext of ['posx', 'xml', 'csv', 'xlsx', 'pdf']) {
  const f = path.join(files, `Smoke.${ext}`);
  if (!fs.existsSync(f) || fs.statSync(f).size < 100) fail(`Smoke.${ext} was not written`);
}
if (!fs.readFileSync(path.join(files, 'Smoke.pdf')).subarray(0, 5).equals(Buffer.from('%PDF-'))) fail('the PDF is not a PDF');
if (fs.readFileSync(path.join(files, 'Smoke.xlsx')).subarray(0, 2).toString() !== 'PK') fail('the Excel file is not a workbook');
if (!/<Project[\s>]/.test(fs.readFileSync(path.join(files, 'Smoke.xml'), 'utf8'))) fail('the XML is not a Microsoft Project file');
console.log('Smoke test passed:', JSON.stringify(s));
fs.rmSync(dir, { recursive: true, force: true });
