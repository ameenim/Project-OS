'use strict';
// Project OS desktop: the main process. It owns the window, the files on disk, the sign in and every call to the
// platform. The screen (renderer) has no Node access and asks for these through the small bridge in preload.js.
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const store = require('./lib/store');
const platform = require('./lib/platform');
const exporter = require('./lib/export');

const DEV_URL = process.env.PROJECTOS_RENDERER_URL || ''; // only for development
let win = null;
let allowClose = false;
let pendingOpen = null; // a .posx file given on the command line or by double click
const allowed = new Set(); // files the person picked in a dialog or from the recent list; only these can be read or written

// tests run with their own settings folder so they never touch a real installation
if (process.env.PROJECTOS_USERDATA) app.setPath('userData', process.env.PROJECTOS_USERDATA);
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', (e, argv) => {
  const f = fileFromArgs(argv);
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); if (f) openPath(f); }
});
function fileFromArgs(argv) { return (argv || []).slice(1).find((a) => /\.(posx|xml)$/i.test(a) && fs.existsSync(a)) || null; }
app.on('open-file', (e, f) => { e.preventDefault(); if (win) openPath(f); else pendingOpen = f; });

function openPath(f) {
  try {
    const content = fs.readFileSync(f, 'utf8');
    allowed.add(path.resolve(f));
    store.addRecent({ path: path.resolve(f), name: path.basename(f) });
    win.webContents.send('file:opened', { path: path.resolve(f), name: path.basename(f), kind: /\.xml$/i.test(f) ? 'xml' : 'posx', content });
  } catch (e) { dialog.showErrorBox('Project OS', `This file could not be opened.\n\n${e.message}`); }
}

function createWindow() {
  nativeTheme.themeSource = 'light';
  const bounds = store.getSettings().window || {};
  win = new BrowserWindow({
    width: bounds.width || 1440, height: bounds.height || 900, x: bounds.x, y: bounds.y, minWidth: 1000, minHeight: 640,
    title: 'Project OS', show: false, backgroundColor: '#f3f3f3',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#1f2f55', symbolColor: '#ffffff', height: 36 },
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  if (bounds.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  if (DEV_URL) win.loadURL(DEV_URL); else win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // the screen never navigates away and never opens other windows; web links open in the normal browser
  win.webContents.on('will-navigate', (e, url) => { if (!DEV_URL || !url.startsWith(DEV_URL)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.on('close', (e) => {
    const b = win.getNormalBounds();
    store.saveSettings({ window: { ...b, maximized: win.isMaximized() } });
    if (allowClose) return;
    e.preventDefault();
    win.webContents.send('app:close-request'); // the screen checks for unsaved work and answers with win:close
  });
  win.on('closed', () => { win = null; });
  win.webContents.on('did-finish-load', () => {
    const f = pendingOpen || fileFromArgs(process.argv); pendingOpen = null;
    if (f) openPath(f);
  });
  if (process.env.PROJECTOS_SMOKE) {
    win.webContents.on('did-finish-load', async () => {
      const r = await win.webContents.executeJavaScript('window.__smoke ? window.__smoke() : "no smoke hook"').catch((e) => 'error ' + e.message);
      fs.writeFileSync(process.env.PROJECTOS_SMOKE, typeof r === 'string' ? r : JSON.stringify(r, null, 2));
      allowClose = true; app.quit();
    });
  }
}

Menu.setApplicationMenu(null);
app.whenReady().then(() => { store.init(app.getPath('userData')); createWindow(); });
app.on('window-all-closed', () => app.quit());

const on = (ch, fn) => ipcMain.handle(ch, async (e, ...a) => {
  if (!win || e.sender !== win.webContents) throw new Error('Not allowed');
  return fn(...a);
});

// ---------- window ----------
on('win:close', () => { allowClose = true; win.close(); });
on('win:title', (t) => { win.setTitle(String(t || 'Project OS').slice(0, 200)); });
on('win:dirty', (d) => { win.setDocumentEdited(!!d); });
on('app:info', () => ({ version: app.getVersion(), platform: process.platform, online: platform.isOnline(), user: store.getAuthPublic(), settings: store.getSettings() }));
on('app:settings', (s) => store.saveSettings(s && typeof s === 'object' ? { prefs: s } : {}));
on('app:workOffline', (v) => store.saveSettings({ workOffline: !!v }));
on('app:external', (url) => { if (/^https:\/\/[^\s]+$/.test(String(url))) shell.openExternal(String(url)); });

// a real Windows message box for questions like "Save changes?"
on('dialog:message', async (o) => {
  const r = await dialog.showMessageBox(win, {
    type: ['none', 'info', 'error', 'question', 'warning'].includes(o.type) ? o.type : 'question',
    title: String(o.title || 'Project OS'), message: String(o.message || ''), detail: o.detail ? String(o.detail) : undefined,
    buttons: (o.buttons || ['OK']).map(String), defaultId: o.defaultId || 0, cancelId: o.cancelId ?? -1, noLink: true,
    checkboxLabel: o.checkboxLabel ? String(o.checkboxLabel) : undefined,
  });
  return { response: r.response, checked: r.checkboxChecked };
});

// a real right click menu; resolves with the id of the chosen item, or null
on('menu:context', (items) => new Promise((resolve) => {
  let picked = null;
  const build = (list) => list.map((i) => (i.type === 'separator' ? { type: 'separator' } : {
    label: String(i.label), enabled: i.enabled !== false, accelerator: i.accelerator, registerAccelerator: false,
    type: i.checked != null ? 'checkbox' : 'normal', checked: !!i.checked,
    submenu: i.submenu ? build(i.submenu) : undefined, click: i.submenu ? undefined : () => { picked = i.id; },
  }));
  Menu.buildFromTemplate(build(items || [])).popup({ window: win, callback: () => setTimeout(() => resolve(picked), 0) });
}));

// ---------- files ----------
const FILTERS = {
  posx: [{ name: 'Project OS schedule', extensions: ['posx'] }],
  xml: [{ name: 'Microsoft Project XML', extensions: ['xml'] }],
  open: [{ name: 'Schedules', extensions: ['posx', 'xml'] }, { name: 'Project OS schedule', extensions: ['posx'] }, { name: 'Microsoft Project XML', extensions: ['xml'] }],
  xlsx: [{ name: 'Excel workbook', extensions: ['xlsx'] }],
  csv: [{ name: 'CSV', extensions: ['csv'] }],
  pdf: [{ name: 'PDF', extensions: ['pdf'] }],
};
const docs = () => path.join(app.getPath('documents'), 'Project OS');
on('file:open', async (kind) => {
  fs.mkdirSync(docs(), { recursive: true });
  const r = await dialog.showOpenDialog(win, { title: 'Open', defaultPath: docs(), properties: ['openFile'], filters: FILTERS[kind] || FILTERS.open });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = path.resolve(r.filePaths[0]);
  const st = fs.statSync(f); if (st.size > 64 * 1024 * 1024) throw new Error('This file is larger than 64 MB');
  allowed.add(f);
  store.addRecent({ path: f, name: path.basename(f) });
  return { path: f, name: path.basename(f), kind: /\.xml$/i.test(f) ? 'xml' : 'posx', content: fs.readFileSync(f, 'utf8') };
});
on('file:openRecent', (p) => {
  const f = path.resolve(String(p));
  if (!store.getRecent().some((r) => r.path === f)) throw new Error('Not in the recent list');
  if (!fs.existsSync(f)) { store.removeRecent(f); return { missing: true }; }
  allowed.add(f); store.addRecent({ path: f, name: path.basename(f) });
  return { path: f, name: path.basename(f), kind: /\.xml$/i.test(f) ? 'xml' : 'posx', content: fs.readFileSync(f, 'utf8') };
});
on('file:recent', () => store.getRecent().map((r) => ({ ...r, exists: fs.existsSync(r.path) })));
on('file:forget', (p) => store.removeRecent(path.resolve(String(p))));
on('file:save', (p, content) => {
  const f = path.resolve(String(p));
  if (!allowed.has(f)) throw new Error('Choose where to save first');
  writeSafe(f, String(content));
  store.addRecent({ path: f, name: path.basename(f) });
  return { path: f, name: path.basename(f) };
});
// Save As and every export. Text comes as a string, binary (xlsx, pdf) is built here.
on('file:saveAs', async (o) => {
  const kind = String(o.kind || 'posx');
  fs.mkdirSync(docs(), { recursive: true });
  const ext = { posx: 'posx', xml: 'xml', xlsx: 'xlsx', csv: 'csv', pdf: 'pdf' }[kind];
  if (!ext) throw new Error('Unknown file type');
  const name = `${String(o.name || 'Schedule').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120)}.${ext}`;
  // the automated smoke run has no one to answer the Save dialog, so it saves straight into its own folder
  const r = process.env.PROJECTOS_SMOKE_DIR ? { filePath: path.join(process.env.PROJECTOS_SMOKE_DIR, name) } : await dialog.showSaveDialog(win, { title: o.title || 'Save As', defaultPath: path.join(docs(), name), filters: FILTERS[kind] });
  if (r.canceled || !r.filePath) return null;
  const f = path.resolve(r.filePath);
  let data;
  if (kind === 'xlsx') data = exporter.xlsx(o.sheets || []);
  else if (kind === 'pdf') data = await exporter.pdf(win, o.pdf || {});
  else data = String(o.content || '');
  writeSafe(f, data);
  if (kind === 'posx') { allowed.add(f); store.addRecent({ path: f, name: path.basename(f) }); }
  return { path: f, name: path.basename(f) };
});
on('file:show', (p) => { const f = path.resolve(String(p)); if (fs.existsSync(f)) shell.showItemInFolder(f); });
on('print', () => new Promise((resolve) => win.webContents.print({ landscape: true, printBackground: true }, (ok) => resolve(ok))));

function writeSafe(f, data) {
  // write next to the file first, then swap, so a crash never leaves half a schedule
  const tmp = `${f}.saving`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, f);
}

// ---------- offline copies of platform projects ----------
on('cache:list', () => store.listCopies());
on('cache:read', (k) => store.readCopy(k));
on('cache:write', (k, data) => store.writeCopy(k, data));
on('cache:delete', (k) => store.deleteCopy(k));

// ---------- the platform ----------
on('auth:get', () => store.getAuthPublic());
on('auth:signIn', (o) => platform.signIn(o));
on('auth:signOut', () => platform.signOut());
on('net:online', () => platform.isOnline());
on('api', (method, p, body) => platform.call(method, p, body));
