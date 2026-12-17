#!/usr/bin/env node
/* Rebuilds every file in public/brand from public/logo.js, so the files never drift from the logo source.
   The SVG files need nothing extra. The PNG files need rsvg-convert on the path (package librsvg). Run: node scripts/build-brand.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const PUB = path.join(__dirname, '..', 'public');
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(PUB, 'logo.js'), 'utf8'), { window: win });
const L = win.PM.logo;
for (const f of L.files) fs.writeFileSync(path.join(PUB, f.path), L.source(f.kind, f.lang, f.theme));
console.log('wrote ' + L.files.length + ' svg files');
const png = [['brand/mark.svg', 'brand/mark-512.png', 512], ['brand/full-light.svg', 'brand/full-light.png', 2040], ['brand/full-dark.svg', 'brand/full-dark.png', 2040]];
for (const [src, out, w] of png) {
  const r = cp.spawnSync('rsvg-convert', ['-w', String(w), '-o', path.join(PUB, out), path.join(PUB, src)]);
  if (r.error || r.status !== 0) { console.error('png skipped, rsvg-convert is missing or failed: ' + out); process.exitCode = 1; } else console.log('wrote ' + out);
}
