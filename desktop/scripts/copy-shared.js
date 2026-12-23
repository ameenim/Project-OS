'use strict';
// The desktop app shares its engine and its look with the platform, so both always agree:
// - the scheduling engine (public/engine.js) works out the dates,
// - the design tokens (public/tokens.css) give the colors, type, radii and shadows,
// - the Tajawal font and the Project OS mark.
// They are copied here before every start, test and build, never edited in this folder.
const fs = require('fs');
const path = require('path');
const pub = path.join(__dirname, '..', '..', 'public');
const out = path.join(__dirname, '..', 'renderer', 'vendor');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
fs.copyFileSync(path.join(pub, 'engine.js'), path.join(out, 'engine.js'));
// the web app serves the fonts from /fonts; the desktop page loads them next to the tokens
const tokens = fs.readFileSync(path.join(pub, 'tokens.css'), 'utf8').replace(/url\("\/fonts\//g, 'url("fonts/');
fs.writeFileSync(path.join(out, 'tokens.css'), tokens);
for (const f of fs.readdirSync(path.join(pub, 'fonts'))) if (/^tajawal-(latin|arabic)-(500|700|800)-normal\.woff2$/.test(f)) fs.copyFileSync(path.join(pub, 'fonts', f), path.join(out, 'fonts', f));
fs.copyFileSync(path.join(pub, 'brand', 'mark.svg'), path.join(out, 'mark.svg'));
console.log('Copied the scheduling engine, design tokens, fonts and mark');
