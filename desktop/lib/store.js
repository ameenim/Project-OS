'use strict';
// What the desktop app keeps on this computer: settings, the recent files list, the sign in, and the offline copies
// of platform projects. The sign in token is encrypted with the Windows account (safeStorage). Passwords are never kept.
const fs = require('fs');
const path = require('path');
const { safeStorage } = require('electron');

let dir = null;
const file = (n) => path.join(dir, n);
const readJson = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch (e) { return d; } };
const writeJson = (n, v) => { const f = file(n); fs.writeFileSync(`${f}.saving`, JSON.stringify(v)); fs.renameSync(`${f}.saving`, f); };
let auth = null; // { server, token, user }

function init(userData) {
  dir = userData;
  fs.mkdirSync(path.join(dir, 'offline'), { recursive: true });
  try {
    const raw = fs.readFileSync(file('signin.bin'));
    if (safeStorage.isEncryptionAvailable()) auth = JSON.parse(safeStorage.decryptString(raw));
  } catch (e) { auth = null; }
}

const getSettings = () => readJson('settings.json', {});
const saveSettings = (s) => { const cur = getSettings(); writeJson('settings.json', { ...cur, ...s, prefs: { ...(cur.prefs || {}), ...((s && s.prefs) || {}) } }); return getSettings(); };

const getRecent = () => readJson('recent.json', []);
const addRecent = (r) => writeJson('recent.json', [{ ...r, at: new Date().toISOString() }, ...getRecent().filter((x) => x.path !== r.path)].slice(0, 15));
const removeRecent = (p) => writeJson('recent.json', getRecent().filter((x) => x.path !== p));

function setAuth(a) {
  auth = a;
  try {
    if (!a) { fs.rmSync(file('signin.bin'), { force: true }); return; }
    // without encryption the sign in lasts until the app closes and is never written to disk
    if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(file('signin.bin'), safeStorage.encryptString(JSON.stringify(a)));
  } catch (e) { /* keep it in memory */ }
}
const getAuth = () => auth;
const getAuthPublic = () => (auth ? { server: auth.server, user: auth.user, expired: !auth.token } : { server: getSettings().server || null, user: null, expired: false });

// offline copies: one file per platform project, named after the server and the project id
const KEY = /^[a-z0-9.-]{1,100}_\d{1,15}$/;
const copyFile = (k) => { if (!KEY.test(String(k))) throw new Error('Invalid offline copy'); return path.join(dir, 'offline', `${k}.json`); };
function listCopies() {
  return fs.readdirSync(path.join(dir, 'offline')).filter((f) => f.endsWith('.json')).map((f) => {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(dir, 'offline', f), 'utf8'));
      return { key: f.slice(0, -5), name: d.project && d.project.name, server: d.link && d.link.server, project_id: d.link && d.link.project_id, synced_at: d.link && d.link.synced_at, pending: !!(d.link && d.link.pending), tasks: (d.tasks || []).length, saved_at: d.saved_at };
    } catch (e) { return null; }
  }).filter(Boolean).sort((a, b) => String(b.saved_at || '').localeCompare(String(a.saved_at || '')));
}
const readCopy = (k) => { try { return JSON.parse(fs.readFileSync(copyFile(k), 'utf8')); } catch (e) { return null; } };
const writeCopy = (k, d) => { const f = copyFile(k); fs.writeFileSync(`${f}.saving`, JSON.stringify(d)); fs.renameSync(`${f}.saving`, f); return true; };
const deleteCopy = (k) => { fs.rmSync(copyFile(k), { force: true }); return true; };

module.exports = { init, getSettings, saveSettings, getRecent, addRecent, removeRecent, setAuth, getAuth, getAuthPublic, listCopies, readCopy, writeCopy, deleteCopy };
