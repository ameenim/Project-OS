'use strict';
// The desktop app works out dates with the same scheduling engine as the platform, so both always agree.
// The engine lives in the web app (public/engine.js) and is copied here before every start, test and build.
const fs = require('fs');
const path = require('path');
const from = path.join(__dirname, '..', '..', 'public', 'engine.js');
const to = path.join(__dirname, '..', 'renderer', 'vendor', 'engine.js');
fs.mkdirSync(path.dirname(to), { recursive: true });
fs.copyFileSync(from, to);
console.log('Copied the scheduling engine');
