'use strict';
/* File (backstage), opening and saving, the unsaved work questions, sign in, platform projects and sync. */

// ======================================================================
// unsaved work. Every way of leaving a schedule (close the window, open another, switch project, new, sign out)
// comes through here first.
// ======================================================================
async function guard(reason) {
  const d = Doc.d; if (!d) return true;
  if (Doc.dirty && !d.readOnly) {
    const plat = d.kind === 'platform';
    const r = await ask(`Do you want to save the changes to "${Doc.title}"?`, {
      detail: plat ? `They are saved on this computer${App.online && signedIn() ? ' and sent to Project OS' : ' and sent to Project OS the next time you are online'}. If you don't save, your changes since the last save are lost.` : 'If you don\'t save, your changes are lost.',
      buttons: ['Save', 'Don\'t Save', 'Cancel'], type: 'warning', defaultId: 0, cancelId: 2,
    });
    if (r === 2) return false;
    if (r === 0) { const ok = await save({ fromGuard: true }); if (!ok) return false; }
    if (r === 1) Doc.setDirty(false);
  }
  // saved on this computer but not on the platform yet
  if (d.kind === 'platform' && d.link.pending && !d.readOnly) {
    const n = Doc.pendingChanges().length;
    if (App.online && signedIn()) {
      const r = await ask(`${n || 'Some'} change${n === 1 ? ' is' : 's are'} not on Project OS yet.`, {
        detail: `"${d.project.name}" has changes saved on this computer only. Sync now so your team sees them, or keep them here and sync later. They stay safe in the offline copy either way.`,
        buttons: ['Sync now', 'Sync later', 'Cancel'], defaultId: 0, cancelId: 2,
      });
      if (r === 2) return false;
      if (r === 0) { const ok = await syncNow(); if (!ok) return false; }
    } else if (reason === 'close' || reason === 'signout') {
      const r = await ask(`${n || 'Some'} change${n === 1 ? ' is' : 's are'} not on Project OS yet.`, {
        detail: reason === 'signout' ? 'They stay in the offline copy on this computer. Sign in again with the same account to sync them.' : 'They are saved on this computer and sync the next time you open this project while online.',
        buttons: ['OK', 'Cancel'], defaultId: 0, cancelId: 1, type: 'info',
      });
      if (r === 1) return false;
    }
  }
  return true;
}

// ======================================================================
// new, open, save
// ======================================================================
async function newProject() {
  if (!(await guard('new'))) return;
  closeBackstage();
  const r = await dialog({ title: 'New Project', width: 420, buttons: [{ id: 'ok', label: 'Create', primary: true }, { id: 'cancel', label: 'Cancel' }],
    body: `<label class="fld"><span>Project name</span><input id="npName" value="Project1" maxlength="200"></label>
      <label class="fld"><span>Start date</span><input id="npStart" type="date" value="${todayStr()}"></label>
      <label class="fld"><span>Working week</span><select id="npDays"><option value="0,1,2,3,4">Sunday to Thursday</option><option value="1,2,3,4,5">Monday to Friday</option><option value="0,1,2,3,4,5,6">Every day</option></select></label>
      <p class="muted small">Saved as a file on this computer. No sign in needed.</p>`,
    onOpen: (api) => { $('#npDays', api.el).value = (App.prefs.defaultDays || [0, 1, 2, 3, 4]).join(','); },
    onButton: (b, api) => b === 'ok' ? { name: $('#npName', api.el).value.trim() || 'Project1', start: $('#npStart', api.el).value || todayStr(), workDays: $('#npDays', api.el).value.split(',').map(Number) } : undefined });
  if (!r) return;
  const d = Doc.blank(r); Doc.load(d); App.tab = 'task'; Doc.setDirty(false); renderAll();
  toast('Type a task name in the first row to start');
  setTimeout(() => { UI.active = { id: 'new', col: 'name' }; startEdit('new', 'name'); }, 50);
}
async function openFileResult(f) {
  if (!f) return;
  if (f.missing) { toast('That file was moved or deleted', 'bad'); renderAll(); return; }
  try {
    if (f.kind === 'xml') {
      const { doc, summary } = Doc.fromXml(f.content, f.name);
      closeBackstage(); Doc.load(doc); Doc.setDirty(true);
      toast(`Imported ${summary.tasks} tasks and ${summary.links} links from Microsoft Project. Save it to keep it.`, 'ok');
      if (summary.warnings && summary.warnings.length) ask('Some parts of the file were not imported.', { detail: summary.warnings.slice(0, 8).join('\n'), buttons: ['OK'], type: 'info' });
    } else {
      closeBackstage(); Doc.load(Doc.fromFile(f.content, f)); Doc.setDirty(false);
    }
    App.tab = 'task'; renderAll(); CMD.entire();
  } catch (e) { ask(`"${f.name}" could not be opened.`, { detail: e.message, buttons: ['OK'], type: 'error' }); }
}
async function openFile(kind) { if (!(await guard('open'))) return; try { openFileResult(await DESK.openFile(kind)); } catch (e) { ask('The file could not be opened.', { detail: e.message, buttons: ['OK'], type: 'error' }); } }
async function openRecent(p) { if (!(await guard('open'))) return; try { openFileResult(await DESK.openRecent(p)); } catch (e) { toast(e.message, 'bad'); } }

// Save: a local file goes to its file (asking where the first time); a platform project goes to its offline copy and,
// when online, to Project OS.
async function save({ fromGuard = false } = {}) {
  const d = Doc.d; if (!d || d.readOnly) return false;
  if (d.kind === 'platform') {
    await saveCopy();
    if (App.online && signedIn() && !fromGuard) await syncNow();
    else if (!fromGuard) toast(App.online ? 'Saved on this computer. Sign in to sync it to Project OS.' : 'Saved on this computer. It syncs to Project OS when you are back online.');
    return true;
  }
  if (!d.path) return saveAs('posx');
  try { await DESK.save(d.path, Doc.toFile()); Doc.setDirty(false); renderChrome(); toast(`Saved ${d.fileName}`); return true; } catch (e) { await ask('The file could not be saved.', { detail: e.message, buttons: ['OK'], type: 'error' }); return false; }
}
async function saveAs(kind) {
  const d = Doc.d; if (!d) return false;
  try {
    if (kind === 'posx') {
      const r = await DESK.saveAs({ kind: 'posx', name: d.project.name, content: Doc.toFile(), title: d.kind === 'platform' ? 'Save a Copy' : 'Save As' });
      if (!r) return false;
      if (d.kind === 'local') { d.path = r.path; d.fileName = r.name; Doc.setDirty(false); }
      toast(d.kind === 'platform' ? `Saved a copy as ${r.name}. The Project OS project stays open.` : `Saved ${r.name}`, 'ok');
      closeBackstage(); renderAll(); return true;
    }
    if (kind === 'xml') return exported(await DESK.saveAs({ kind: 'xml', name: d.project.name, content: Doc.toXml(), title: 'Save for Microsoft Project' }));
    if (kind === 'csv') return exported(await DESK.saveAs({ kind: 'csv', name: d.project.name, content: csvText(), title: 'Export to CSV' }));
    if (kind === 'xlsx') return exported(await DESK.saveAs({ kind: 'xlsx', name: d.project.name, sheets: excelSheets(), title: 'Export to Excel' }));
    if (kind === 'pdf') { View.buildPrint({}); return exported(await DESK.saveAs({ kind: 'pdf', name: d.project.name, pdf: { pageSize: App.pdfSize || 'A3', landscape: true }, title: 'Export to PDF' })); }
  } catch (e) { await ask('The file could not be saved.', { detail: e.message, buttons: ['OK'], type: 'error' }); }
  return false;
}
function exported(r) { if (!r) return false; toast(`Saved ${r.name}`, 'ok'); App.lastExport = r.path; renderBackstage(); return true; }
function sheetRows() {
  const head = ['ID', 'WBS', 'Task Name', 'Duration (days)', 'Start', 'Finish', 'Predecessors', '% Complete', 'Resource Names', 'Jira Key', 'Mode', 'Milestone', 'Critical', 'Baseline Start', 'Baseline Finish', 'Notes'];
  return [head, ...Doc.computed.map((c) => [c.row, c.wbs, `${'   '.repeat(c.level)}${c.name}`, c.duration || 0, c.start, c.finish, Doc.predText(c.raw), (c.progress || 0) / 100, c.assignee || '', c.jira_key || '', c.mode === 'manual' ? 'Manual' : 'Auto', c.is_milestone ? 'Yes' : 'No', c.critical ? 'Yes' : 'No', c.raw.b_start || '', c.raw.b_end || '', c.notes || ''])];
}
function excelSheets() {
  const rows = sheetRows(); rows.slice(1).forEach((r) => { r[7] = Math.round(r[7] * 100); }); rows[0][7] = '% Complete';
  const p = Doc.d.project;
  return [{ name: 'Schedule', rows, cols: [5, 8, 46, 10, 12, 12, 14, 10, 20, 12, 8, 9, 8, 13, 13, 40] },
    { name: 'Project', rows: [['Project', p.name], ['Start', p.start_date || ''], ['Working days', (p.work_days || []).map((x) => WD[x]).join(', ')], ['Holidays', (p.holidays || []).join(', ')], ['Exported', new Date().toISOString().slice(0, 16).replace('T', ' ')]], cols: [16, 60] }];
}
function csvText() { const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; const rows = sheetRows(); rows.slice(1).forEach((r) => { r[7] = Math.round(r[7] * 100); }); return '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n'); }

async function closeDoc() { if (!(await guard('closeDoc'))) return; closeBackstage(); Doc.close(); renderAll(); }

// ======================================================================
// platform projects
// ======================================================================
async function ensureSignIn(why) {
  if (signedIn()) return true;
  if (!App.online) { await ask('You are offline.', { detail: 'Connect to the internet to sign in to Project OS. Files on this computer and offline copies still open without signing in.', buttons: ['OK'], type: 'info' }); return false; }
  return signInDialog(why);
}
async function signInDialog(why) {
  const server = (App.auth && App.auth.server) || 'https://project-os.io';
  const r = await dialog({ title: 'Sign in to Project OS', width: 400, buttons: [{ id: 'ok', label: 'Sign in', primary: true }, { id: 'cancel', label: 'Cancel' }],
    body: `${why ? `<p class="muted">${esc(why)}</p>` : ''}<label class="fld"><span>Email</span><input id="siEmail" type="email" autocomplete="username" value="${esc((App.auth && App.auth.user && App.auth.user.email) || '')}"></label>
      <label class="fld"><span>Password</span><input id="siPass" type="password" autocomplete="current-password"></label>
      <details><summary class="muted small">Server</summary><label class="fld" style="margin-top:6px"><span>Project OS address</span><input id="siServer" value="${esc(server)}"></label></details>
      <div class="err" id="siErr"></div><p class="muted small">Your password is sent to Project OS only and is never kept on this computer.</p>`,
    onButton: async (b, api) => {
      if (b !== 'ok') return undefined;
      const btn = $('[data-b=ok]', api.el); btn.disabled = true; $('#siErr', api.el).textContent = '';
      const res = await DESK.signIn({ server: $('#siServer', api.el).value, email: $('#siEmail', api.el).value, password: $('#siPass', api.el).value });
      btn.disabled = false;
      if (!res.ok) { $('#siErr', api.el).textContent = res.error; return false; }
      return res;
    } });
  if (!r) return false;
  App.auth = { server: r.server, user: r.user, expired: false }; App.projects = null;
  toast(`Signed in as ${r.user.name}`, 'ok'); renderAll(); return true;
}
async function signOut() {
  if (!(await guard('signout'))) return;
  await DESK.signOut(); App.auth = { server: App.auth.server, user: null }; App.projects = null; toast('Signed out'); renderAll();
}
async function loadProjects() {
  App.projectsError = null;
  const r = await DESK.api('GET', '/api/projects');
  if (r.status === 401) { App.auth = await DESK.auth(); App.projects = null; App.projectsError = 'Your sign in has expired. Sign in again.'; return; }
  if (r.status !== 200) { App.projectsError = (r.data && r.data.error) || 'Could not load your projects'; return; }
  App.projects = (r.data.projects || []).filter((p) => p.status !== 'archived');
}
const copyKey = (server, id) => `${new URL(server).host.toLowerCase().replace(/[^a-z0-9.-]/g, '-')}_${id}`;
async function openPlatformProject(p) {
  if (!(await guard('switch'))) return;
  const key = copyKey(App.auth.server, p.id);
  const existing = await DESK.readCopy(key);
  // an offline copy with changes that are not synced yet is opened as it is; the next sync merges it
  if (existing && existing.link && existing.link.pending) { openCopy(existing); toast('Opened your offline copy. It has changes that are not synced yet.'); return; }
  App.syncing = true; renderStatus();
  const r = await DESK.api('GET', `/api/projects/${p.id}/schedule`);
  App.syncing = false;
  if (r.status !== 200) { if (existing) { openCopy(existing); toast('Could not reach Project OS. Opened your offline copy.', 'bad'); return; } await ask(`"${p.name}" could not be opened.`, { detail: (r.data && r.data.error) || 'Try again in a moment.', buttons: ['OK'], type: 'error' }); return; }
  const d = Doc.fromPlatform(App.auth.server, p, r.data, key);
  await DESK.writeCopy(key, { ...d, saved_at: new Date().toISOString() });
  closeBackstage(); Doc.load(d); App.tab = 'task'; renderAll(); CMD.entire();
  toast(`Opened ${p.name}. An offline copy is kept on this computer.`, 'ok');
}
function openCopy(o) { closeBackstage(); Doc.load(Doc.fromCopy(o)); App.tab = 'task'; renderAll(); CMD.entire(); }
async function openCopyKey(k) { if (!(await guard('switch'))) return; const o = await DESK.readCopy(k); if (!o) return toast('That offline copy is gone', 'bad'); openCopy(o); }
async function saveCopy() {
  const d = Doc.d; if (!d || d.kind !== 'platform') return;
  d.link.pending = d.link.pending || Doc.pendingChanges().length > 0;
  await DESK.writeCopy(d.link.key, { ...Doc.toCopy() });
  Doc.setDirty(false); View._pend = null; renderAll();
}
async function switcher() {
  const copies = await DESK.copies();
  const items = copies.slice(0, 12).map((c) => ({ id: `copy:${c.key}`, label: `${c.name}${c.pending ? '   (not synced)' : ''}`, checked: !!(Doc.d && Doc.d.link && Doc.d.link.key === c.key) }));
  const pick = await DESK.contextMenu([...(items.length ? items : [{ id: 'none', label: 'No offline copies yet', enabled: false }]), { type: 'separator' }, { id: 'open', label: 'Open from Project OS…' }]);
  if (!pick) return;
  if (pick === 'open') return CMD.openPlatform();
  if (pick.startsWith('copy:')) { const k = pick.slice(5); if (Doc.d && Doc.d.link && Doc.d.link.key === k) return; openCopyKey(k); }
}

// ---------- sync ----------
async function syncNow({ quiet = false, resolve = {} } = {}) {
  const d = Doc.d; if (!d || d.kind !== 'platform' || App.syncing) return false;
  if (!App.online) { if (!quiet) toast('You are offline. Your changes are kept on this computer.'); return false; }
  if (!signedIn()) { if (quiet) return false; if (!(await signInDialog('Sign in to sync your changes with Project OS.'))) return false; }
  if (App.auth.server !== d.link.server) { await ask('This offline copy belongs to another Project OS address.', { detail: `Sign in to ${d.link.server} to sync it.`, buttons: ['OK'], type: 'warning' }); return false; }
  if (Doc.dirty) await saveCopy();
  App.syncing = true; renderStatus();
  const body = { base: d.link.base, mine: d.readOnly ? d.link.base : wireTasks(d.tasks), base_calendar: d.link.base_calendar, calendar: { work_days: d.project.work_days, holidays: d.project.holidays }, resolve };
  const r = d.readOnly ? await DESK.api('GET', `/api/projects/${d.link.project_id}/schedule`) : await DESK.api('POST', `/api/projects/${d.link.project_id}/desktop/sync`, body);
  App.syncing = false; renderStatus();
  if (r.status === 401) { App.auth = await DESK.auth(); renderChrome(); if (!quiet && await signInDialog('Your sign in has expired. Sign in again to sync.')) return syncNow({ resolve }); return false; }
  if (r.status === 0) { if (!quiet) toast(r.data.error, 'bad'); return false; }
  if (r.status === 403 || r.status === 404 || r.status === 409) { await ask('Project OS did not accept the changes.', { detail: `${(r.data && r.data.error) || 'You may no longer have edit access to this project.'}\n\nYour changes stay in the offline copy on this computer.`, buttons: ['OK'], type: 'warning' }); return false; }
  if (r.status !== 200) { await ask('The sync did not finish.', { detail: `${(r.data && r.data.error) || 'Something went wrong on the platform.'}\n\nYour changes stay in the offline copy. Fix the problem and sync again.`, buttons: ['OK'], type: 'error' }); return false; }
  if (r.data.applied === false) { const choice = await conflictDialog(r.data.conflicts); if (!choice) return false; return syncNow({ resolve: choice }); }
  // adopt the platform's merged schedule as the new base; keep the selection on the same tasks
  const idmap = r.data.idmap || {}; const sel = [...UI.sel].map((id) => (id < 0 ? idmap[`n${-id}`] : id)).filter(Boolean);
  const p = { id: d.link.project_id, name: d.project.name, start_date: d.project.start_date, client: d.project.client, role: d.link.role, can_edit: !d.readOnly };
  const fresh = Doc.fromPlatform(d.link.server, p, r.data, d.link.key);
  fresh.readOnly = d.readOnly;
  const scroll = [$('#gridBody').scrollTop, $('#chartBody').scrollLeft];
  Doc.load(fresh); UI.sel = new Set(sel); UI.active.id = sel[0] ?? null;
  await DESK.writeCopy(fresh.link.key, Doc.toCopy());
  renderAll(); $('#gridBody').scrollTop = scroll[0]; $('#chartBody').scrollTop = scroll[0]; $('#chartBody').scrollLeft = scroll[1];
  toast(r.data.unchanged ? 'Up to date with Project OS' : 'Synced with Project OS', 'ok');
  return true;
}
const showVal = (field, v) => {
  if (v == null || v === '') return '<span class="muted">empty</span>';
  if (field === 'deps') return esc((v || []).map((x) => `${(Doc.byId.get(typeof x.id === 'string' ? -Number(x.id.slice(1)) : x.id) || {}).row || '?'}${x.type !== 'FS' ? x.type : ''}${x.lag ? (x.lag > 0 ? '+' : '') + x.lag + 'd' : ''}`).join(', ') || 'none');
  if (field === 'calendar') return esc(`${(v.work_days || []).map((x) => WD[x]).join(' ')}; ${(v.holidays || []).length} holidays`);
  if (field === 'start') return esc(fdate(v));
  if (field === 'progress') return `${v}%`;
  if (field === 'duration') return `${v} days`;
  if (field === 'parent_id') return esc((Doc.task(v) || {}).name || `task ${v}`);
  if (field === 'is_milestone' || field === 'flag') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return esc(v.join(', '));
  return esc(String(v));
};
function conflictDialog(conflicts) {
  const what = { both_changed: 'Changed here and on Project OS', deleted_here: 'You deleted it, someone changed it on Project OS', deleted_there: 'You changed it, someone deleted it on Project OS', calendar: 'Working time changed here and on Project OS' };
  return dialog({ title: 'Resolve sync conflicts', width: 680,
    buttons: [{ id: 'ok', label: 'Sync', primary: true }, { id: 'cancel', label: 'Cancel' }],
    left: '<button type="button" class="btn" data-all="mine">Keep all mine</button> <button type="button" class="btn" data-all="theirs">Use all Project OS</button>',
    body: `<p>While you were offline, ${conflicts.length === 1 ? 'one task was' : `${conflicts.length} tasks were`} also changed on Project OS. Choose which version to keep. Nothing is sent until you press Sync.</p>
      ${conflicts.map((c) => `<div class="conf"><b>${esc(c.name)}</b> <span class="muted small">${esc(what[c.kind] || '')}</span>
        ${c.kind === 'both_changed' || c.kind === 'calendar' ? `<table class="tb"><tr><th>Field</th><th>Mine</th><th>Project OS</th></tr>${c.fields.map((f) => `<tr><td>${esc(fieldLabel(f.field).replace(/^./, (ch) => ch.toUpperCase()))}</td><td>${showVal(f.field, f.mine)}</td><td>${showVal(f.field, f.theirs)}</td></tr>`).join('')}</table>` : ''}
        <label class="chk"><input type="radio" name="c_${esc(c.id)}" value="mine" checked> ${c.kind === 'deleted_here' ? 'Delete it' : c.kind === 'deleted_there' ? 'Keep my task' : 'Keep mine'}</label>
        <label class="chk"><input type="radio" name="c_${esc(c.id)}" value="theirs"> ${c.kind === 'deleted_there' ? 'Let it go' : 'Use the Project OS version'}</label></div>`).join('')}`,
    onOpen: (api) => api.el.addEventListener('click', (e) => { const a = e.target.closest('[data-all]'); if (a) api.$$(`input[value="${a.dataset.all}"]`).forEach((i) => { i.checked = true; }); }),
    onButton: (b, api) => { if (b !== 'ok') return undefined; const out = {}; for (const c of conflicts) out[c.id] = api.$(`input[name="c_${CSS.escape(String(c.id))}"]:checked`).value; return out; },
  });
}

// ======================================================================
// File (backstage)
// ======================================================================
function openBackstage(section, place) { App.bs = section; if (place) App.bsPlace = place; if (section === 'open' && !App.bsPlace) App.bsPlace = signedIn() ? 'platform' : 'pc'; renderAll(); }
function closeBackstage() { App.bs = null; $('#backstage').hidden = true; }
async function renderBackstage() {
  const el = $('#backstage'); el.hidden = false;
  const d = Doc.d; const s = App.bs;
  const nav = [['info', 'Info', !d], ['new', 'New'], ['open', 'Open'], ['save', 'Save', !d || !canEdit()], ['saveas', d && d.kind === 'platform' ? 'Save a Copy' : 'Save As', !d], ['export', 'Export', !d], ['print', 'Print', !d], ['close', 'Close', !d], ['-'], ['account', 'Account'], ['options', 'Options']];
  const main = await bsMain(s);
  el.innerHTML = `<nav class="bs-nav"><button type="button" class="back" data-bs="back" title="Back (Esc)" ${d ? '' : 'hidden'}>${icon('back', 20)}</button>${nav.map(([k, l, off]) => k === '-' ? '<hr>' : `<button type="button" data-bs="${k}" class="${s === k ? 'on' : ''}" ${off ? 'disabled' : ''}>${l}</button>`).join('')}</nav><div class="bs-main">${main}</div>`;
}
async function bsMain(s) {
  const d = Doc.d;
  if (s === 'info' && d) {
    const leaves = Doc.computed.filter((c) => !c.summary); const ends = leaves.map((c) => c.finish).filter(Boolean).sort(); const starts = leaves.map((c) => c.start).filter(Boolean).sort();
    const pend = d.kind === 'platform' ? Doc.pendingChanges() : [];
    return `<h1>Info</h1><div class="bs-info"><div>
      <h3>${esc(d.project.name)}</h3><dl class="kv"><dt>Saved in</dt><dd>${d.kind === 'platform' ? `Project OS (${esc(new URL(d.link.server).host)}), offline copy on this computer` : d.path ? esc(d.path) : 'Not saved yet'}</dd>
        <dt>Start</dt><dd>${esc(flong(starts[0]))}</dd><dt>Finish</dt><dd>${esc(flong(ends[ends.length - 1]))}</dd><dt>Tasks</dt><dd>${leaves.length}</dd>
        <dt>Working week</dt><dd>${(d.project.work_days || []).map((x) => WD[x]).join(', ')}</dd>${d.kind === 'platform' ? `<dt>Your access</dt><dd>${d.readOnly ? 'View only' : 'Can edit'}</dd><dt>Last sync</dt><dd>${esc(ftime(d.link.synced_at))}</dd>` : ''}</dl>
      ${d.kind === 'platform' && !d.readOnly ? `<div class="pend${pend.length ? '' : ' ok'}"><b>${pend.length ? `${pend.length} change${pend.length === 1 ? '' : 's'} not synced yet` : 'Everything is synced'}</b>${pend.length ? `<ul>${pend.slice(0, 12).map((x) => `<li>${esc(x)}</li>`).join('')}${pend.length > 12 ? `<li>and ${pend.length - 12} more</li>` : ''}</ul>` : ''}
        <div style="margin-top:8px;display:flex;gap:8px"><button type="button" class="btn pri" data-cmd="sync" ${App.online ? '' : 'disabled'}>${App.online ? 'Sync now' : 'Offline'}</button>${pend.length ? '<button type="button" class="btn" data-bsact="discard">Discard my changes</button>' : ''}</div></div>` : ''}
    </div><div><h3>Properties</h3><button type="button" class="bs-big" data-cmd="projectInfo">${icon('project', 28)}<div><b>Project Information</b><small>Name, start date and status</small></div></button>
      <button type="button" class="bs-big" data-cmd="workingTime">${icon('calendar', 28)}<div><b>Working Time</b><small>Working days and holidays</small></div></button></div></div>`;
  }
  if (s === 'new') return `<h1>New</h1><div class="tiles"><button type="button" class="tile" data-cmd="newBlank"><div class="pic"><div class="mini"><i style="width:40%"></i><i style="width:55%;margin-left:30%"></i><i style="width:30%;margin-left:60%"></i></div></div><b>Blank Project</b><small>Saved on this computer</small></button>
    <button type="button" class="tile" data-bsact="importXml"><div class="pic">${icon('msp', 56)}</div><b>From Microsoft Project</b><small>Open a Project XML file</small></button></div>`;
  if (s === 'open') {
    const pl = App.bsPlace || 'pc';
    let list = '';
    if (pl === 'pc') {
      const rec = await DESK.recent();
      list = `<h3>Recent files</h3>${rec.length ? rec.map((r) => `<button type="button" class="bs-row" data-recent="${esc(r.path)}" ${r.exists ? '' : 'style="opacity:.5"'}>${icon(/\.xml$/i.test(r.name) ? 'msp' : 'gantt', 24)}<div class="grow"><b>${esc(r.name)}</b><small>${esc(r.path)}</small></div><small>${esc(ftime(r.at))}</small></button>`).join('') : '<p class="muted">No recent files.</p>'}
        <div style="margin-top:14px"><button type="button" class="btn pri" data-cmd="open-browse">Browse…</button></div>`;
    } else if (pl === 'copies') {
      const copies = await DESK.copies();
      list = `<h3>Offline copies on this computer</h3><p class="muted">These open without internet and without signing in. Changes sync the next time you are online and signed in.</p>${copies.length ? copies.map((c) => `<div class="bs-row"><span>${icon('offline', 24)}</span><button type="button" class="grow" style="border:0;background:none;text-align:left;cursor:default" data-copy="${esc(c.key)}"><b>${esc(c.name)}</b><small>${esc(new URL(c.server).host)} · ${c.tasks} tasks · saved ${esc(ftime(c.saved_at))}</small></button>${c.pending ? '<span class="chip warn">Not synced</span>' : '<span class="chip ok">Synced</span>'}<button type="button" class="btn" data-delcopy="${esc(c.key)}" title="Remove this offline copy">Remove</button></div>`).join('') : '<p class="muted">Projects you open from Project OS are kept here.</p>'}`;
    } else {
      if (!signedIn()) list = `<h3>Project OS</h3><p>Sign in to see the projects you manage. You choose a project after you sign in.</p><button type="button" class="btn pri" data-bsact="signin" ${App.online ? '' : 'disabled'}>${App.online ? 'Sign in' : 'Offline: connect to sign in'}</button>${App.projectsError ? `<p class="err">${esc(App.projectsError)}</p>` : ''}`;
      else {
        if (!App.projects && App.online && !App.projectsError) { list = '<p class="muted">Loading your projects…</p>'; loadProjects().then(() => App.bs === 'open' && renderBackstage()); }
        else if (!App.online) list = '<p class="muted">You are offline. Open an offline copy instead.</p>';
        else if (App.projectsError) list = `<p class="err">${esc(App.projectsError)}</p><button type="button" class="btn" data-bsact="reload">Try again</button>`;
        else {
          const q = (App.projFind || '').toLowerCase(); const ps = App.projects.filter((p) => !q || `${p.name} ${p.client || ''}`.toLowerCase().includes(q));
          list = `<h3>Projects on Project OS <span class="muted small">(${esc(App.auth.user.email)})</span></h3><input class="in" id="projFind" placeholder="Search projects" value="${esc(App.projFind || '')}" style="width:280px;margin-bottom:8px">
            ${ps.length ? ps.map((p) => `<button type="button" class="bs-row" data-proj="${p.id}">${icon('cloud', 24)}<div class="grow"><b>${esc(p.name)}</b><small>${esc([p.client, p.code, p.status === 'closed' ? 'Closed' : null].filter(Boolean).join(' · ') || 'Project')}</small></div>${p.can_edit ? '' : '<span class="chip">View only</span>'}</button>`).join('') : '<p class="muted">No projects found.</p>'}
            <div style="margin-top:10px"><button type="button" class="btn" data-bsact="reload">Refresh</button></div>`;
        }
      }
    }
    return `<h1>Open</h1><div class="bs-cols"><div class="bs-places">
      <button type="button" class="bs-place ${pl === 'platform' ? 'on' : ''}" data-place="platform">${icon('cloud', 28)}<div><b>Project OS</b><small>${signedIn() ? esc(App.auth.user.email) : 'Sign in to pick a project'}</small></div></button>
      <button type="button" class="bs-place ${pl === 'copies' ? 'on' : ''}" data-place="copies">${icon('offline', 28)}<div><b>Offline copies</b><small>No internet needed</small></div></button>
      <button type="button" class="bs-place ${pl === 'pc' ? 'on' : ''}" data-place="pc">${icon('pc', 28)}<div><b>This PC</b><small>.posx and Project XML files</small></div></button>
    </div><div class="bs-list">${list}</div></div>`;
  }
  if (s === 'saveas' && d) return `<h1>${d.kind === 'platform' ? 'Save a Copy' : 'Save As'}</h1>
    <button type="button" class="bs-big" data-saveas="posx">${icon('gantt', 32)}<div><b>Project OS schedule (.posx)</b><small>${d.kind === 'platform' ? 'A separate copy on this computer. It does not sync with Project OS.' : 'Opens in this app on any computer, with or without internet.'}</small></div></button>
    <button type="button" class="bs-big" data-saveas="xml">${icon('msp', 32)}<div><b>Microsoft Project (.xml)</b><small>Opens in Microsoft Project. To get an .mpp file, open it in Project and save it there as .mpp.</small></div></button>`;
  if (s === 'export' && d) return `<h1>Export</h1>
    <button type="button" class="bs-big" data-saveas="pdf">${icon('pdf', 32)}<div><b>PDF</b><small>The task list with a Gantt bar for each task, ${esc(App.pdfSize || 'A3')} landscape, for sharing and printing</small></div></button>
    <div style="margin:-2px 0 10px 56px"><label class="small">Paper <select class="rsel" id="pdfSize">${['A3', 'A4', 'Letter', 'Legal'].map((x) => `<option ${x === (App.pdfSize || 'A3') ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <button type="button" class="bs-big" data-saveas="xlsx">${icon('excel', 32)}<div><b>Excel workbook (.xlsx)</b><small>Every task with WBS, dates, predecessors, owners and baseline</small></div></button>
    <button type="button" class="bs-big" data-saveas="xml">${icon('msp', 32)}<div><b>Microsoft Project XML (.xml)</b><small>Tasks, outline, links, calendar and baseline. In Project use File, Open, then Save As .mpp</small></div></button>
    <button type="button" class="bs-big" data-saveas="csv">${icon('csv', 32)}<div><b>CSV</b><small>Plain table for other tools</small></div></button>
    ${App.lastExport ? `<p class="muted">Last export: ${esc(App.lastExport)} <button type="button" class="btn" data-bsact="showFile">Show in folder</button></p>` : ''}`;
  if (s === 'print' && d) { View.buildPrint({}); return `<h1>Print</h1><button type="button" class="bs-big" data-bsact="print">${icon('print', 32)}<div><b>Print</b><small>Choose the printer and paper in the Windows print window. Prints the current view and filter (${esc(FILTERS[UI.filter])}).</small></div></button><button type="button" class="bs-big" data-saveas="pdf">${icon('pdf', 32)}<div><b>Save as PDF</b><small>Same layout as a file</small></div></button>`; }
  if (s === 'account') {
    const u = App.auth && App.auth.user;
    return `<h1>Account</h1><h3>Project OS</h3>${u ? `<dl class="kv"><dt>Signed in as</dt><dd>${esc(u.name)} (${esc(u.email)})</dd><dt>Server</dt><dd>${esc(App.auth.server)}</dd>${App.auth.expired ? '<dt>Status</dt><dd><span class="chip warn">Sign in expired</span></dd>' : ''}</dl><div style="margin-top:10px;display:flex;gap:8px">${App.auth.expired ? '<button type="button" class="btn pri" data-bsact="signin">Sign in again</button>' : ''}<button type="button" class="btn" data-bsact="signout">Sign out</button></div>`
      : `<p>You are not signed in. Files on this computer and offline copies work without signing in.</p><button type="button" class="btn pri" data-bsact="signin" ${App.online ? '' : 'disabled'}>Sign in</button>`}
      <h3>Connection</h3><label class="chk"><input type="checkbox" id="workOffline" ${App.info.settings.workOffline ? 'checked' : ''}> Work offline</label><p class="muted small">When this is on, the app does not contact Project OS, even with internet. Your changes are kept and sync when you turn it off.</p>
      <h3>About</h3><p>Project OS desktop ${esc(App.info.version)}</p>`;
  }
  if (s === 'options') return `<h1>Options</h1><h3>Scheduling</h3>
    <label class="chk"><input type="checkbox" id="optImpact" ${App.prefs.impactCheck !== false ? 'checked' : ''}> Show the impact check before a change moves other tasks</label>
    <label class="fld" style="max-width:300px;margin-top:10px"><span>Working week for new projects</span><select id="optDays"><option value="0,1,2,3,4">Sunday to Thursday</option><option value="1,2,3,4,5">Monday to Friday</option><option value="0,1,2,3,4,5,6">Every day</option></select></label>`;
  return '';
}

// ======================================================================
// dialogs: task information, project, working time, check, versions, links, assistant, find
// ======================================================================
async function taskInfo(id, tab = 'general') {
  const c = Doc.byId.get(id); if (!c) return;
  const t = c.raw; const ro = !canEdit(); const sum = c.summary;
  const items = Doc.d.items || []; const kind = { deliverable: 'Deliverable', milestone: 'Payment', requirement: 'Requirement', risk: 'Risk' };
  const predRows = (deps) => deps.map((x, i) => `<tr><td><input class="pr-id" value="${Doc.rowOf(x.id) || ''}" style="width:50px"></td><td>${esc((Doc.task(x.id) || {}).name || '')}</td><td><select class="pr-type">${S.DEP_TYPES.map((ty) => `<option ${ty === (x.type || 'FS') ? 'selected' : ''}>${ty}</option>`).join('')}</select></td><td><input class="pr-lag" value="${x.lag || 0}" style="width:60px"></td><td><button type="button" class="btn" data-delpred="${i}" style="min-width:0">Remove</button></td></tr>`).join('');
  const r = await dialog({ title: 'Task Information', width: 600, tabs: [{ id: 'general', label: 'General' }, { id: 'pred', label: 'Predecessors' }, { id: 'adv', label: 'Advanced' }, { id: 'notes', label: 'Notes' }, ...(Doc.d.kind === 'platform' ? [{ id: 'links', label: 'Linked Items' }] : [])],
    buttons: ro ? [{ id: 'cancel', label: 'Close' }] : [{ id: 'ok', label: 'OK', primary: true }, { id: 'cancel', label: 'Cancel' }],
    body: `<div data-pane="general"><label class="fld"><span>Name</span><input id="tiName" value="${esc(t.name)}" maxlength="300" ${ro ? 'disabled' : ''}></label>
        <div class="row3"><label class="fld"><span>Duration (working days)</span><input id="tiDur" value="${t.is_milestone ? 0 : t.duration}" ${ro || sum ? 'disabled' : ''}></label><label class="fld"><span>% Complete</span><input id="tiPct" type="number" min="0" max="100" value="${t.progress || 0}" ${ro || sum ? 'disabled' : ''}></label><label class="fld"><span>Resource</span><input id="tiRes" value="${esc(t.assignee || '')}" ${ro ? 'disabled' : ''}></label></div>
        <div class="row3"><label class="fld"><span>Start</span><input id="tiStart" type="date" value="${esc(c.start || '')}" ${ro || sum ? 'disabled' : ''}></label><label class="fld"><span>Finish</span><input type="date" value="${esc(c.finish || '')}" disabled></label><label class="fld"><span>Schedule mode</span><select id="tiMode" ${ro || sum ? 'disabled' : ''}><option value="auto">Auto Scheduled</option><option value="manual" ${t.mode === 'manual' ? 'selected' : ''}>Manually Scheduled</option></select></label></div>
        <label class="chk"><input type="checkbox" id="tiMs" ${t.is_milestone ? 'checked' : ''} ${ro || sum ? 'disabled' : ''}> Mark as milestone</label><label class="chk"><input type="checkbox" id="tiFlag" ${t.flag ? 'checked' : ''} ${ro ? 'disabled' : ''}> Flag for follow up</label>
        ${c.critical ? '<p><span class="chip bad">On the critical path</span></p>' : ''}${c.late ? '<p><span class="chip warn">Late</span></p>' : ''}</div>
      <div data-pane="pred" hidden><table class="tb"><thead><tr><th>ID</th><th>Task Name</th><th>Type</th><th>Lag (days)</th><th></th></tr></thead><tbody id="tiPreds">${predRows(t.deps || [])}</tbody></table>${ro ? '' : '<button type="button" class="btn" id="tiAddPred" style="margin-top:8px">Add predecessor</button>'}<p class="muted small">FS finish to start, SS start to start, FF finish to finish, SF start to finish. Use a negative lag for lead time.</p></div>
      <div data-pane="adv" hidden><dl class="kv"><dt>WBS</dt><dd>${esc(c.wbs)}</dd><dt>Baseline</dt><dd>${t.b_start ? `${esc(fdate(t.b_start))} to ${esc(fdate(t.b_end))}` : 'None'}</dd></dl><label class="fld" style="margin-top:10px"><span>Jira key</span><input id="tiJira" value="${esc(t.jira_key || '')}" ${ro ? 'disabled' : ''}></label></div>
      <div data-pane="notes" hidden><label class="fld"><span>Notes</span><textarea id="tiNotes" ${ro ? 'disabled' : ''}>${esc(t.notes || '')}</textarea></label></div>
      ${Doc.d.kind === 'platform' ? `<div data-pane="links" hidden>${items.length ? `<p class="muted">Deliverables, payments, requirements and risks this task delivers or affects.</p><div style="max-height:280px;overflow:auto">${items.map((i) => `<label class="chk"><input type="checkbox" class="tiItem" value="${i.id}" data-kind="${i.kind}" ${t.deliverable_id === i.id || (t.links || []).includes(i.id) ? 'checked' : ''} ${ro ? 'disabled' : ''}> <span class="chip">${kind[i.kind]}</span> ${esc(i.title)}</label>`).join('')}</div>` : '<p class="muted">This project has no deliverables, payments, requirements or risks yet.</p>'}</div>` : ''}`,
    onOpen: (api) => {
      api.tab(tab);
      api.el.addEventListener('click', (e) => {
        if (e.target.id === 'tiAddPred') $('#tiPreds', api.el).insertAdjacentHTML('beforeend', predRows([{ id: null, type: 'FS', lag: 0 }]));
        const del = e.target.closest('[data-delpred]'); if (del) del.closest('tr').remove();
      });
    },
    onButton: (b, api) => {
      if (b !== 'ok') return undefined;
      try {
        const v = (s) => api.$(s).value;
        const f = { name: v('#tiName').trim() || t.name, assignee: v('#tiRes').trim() || null, notes: v('#tiNotes').trim() || null, flag: api.$('#tiFlag').checked ? 1 : 0, jira_key: v('#tiJira').trim().toUpperCase() || null };
        if (!sum) {
          const ms = api.$('#tiMs').checked; const dur = parseDuration(v('#tiDur')); if (dur == null) throw new Error('Enter a duration like 5, 2w or 1mo');
          const pct = Math.round(Number(v('#tiPct'))); if (!(pct >= 0 && pct <= 100)) throw new Error('% Complete is a number from 0 to 100');
          Object.assign(f, { is_milestone: ms || dur === 0 ? 1 : 0, duration: ms ? 0 : dur, progress: pct, mode: v('#tiMode') });
          if (v('#tiStart') && v('#tiStart') !== c.start) f.start = v('#tiStart');
        }
        const deps = api.$$('#tiPreds tr').map((tr) => { const n = $('.pr-id', tr).value.trim(); if (!n) return null; const pid = Doc.idOfRow(Number(n)); if (!pid) throw new Error(`There is no task with ID ${n}`); return { id: pid, type: $('.pr-type', tr).value, lag: Math.round(Number($('.pr-lag', tr).value) || 0) }; }).filter(Boolean);
        const errs = S.validateLinks(Doc.d.tasks, id, deps); if (errs.length) throw new Error(errs[0]);
        f.deps = deps;
        if (Doc.d.kind === 'platform') {
          const picked = api.$$('.tiItem:checked'); const del = picked.find((x) => x.dataset.kind === 'deliverable');
          f.deliverable_id = del ? Number(del.value) : null; f.links = picked.filter((x) => x !== del).map((x) => Number(x.value));
        }
        return f;
      } catch (e) { ask(e.message, { buttons: ['OK'], type: 'warning' }); return false; }
    } });
  if (!r) return;
  if (r.start && t.mode !== 'manual' && r.mode !== 'manual' && (r.deps || []).length) r.mode = 'manual';
  const moving = ['duration', 'start', 'deps', 'is_milestone', 'mode'].some((k) => JSON.stringify(r[k] ?? null) !== JSON.stringify(t[k] ?? null) && k in r);
  if (moving) { const rest = { ...r }; await applyWithImpact(id, rest, 'Task information'); }
  else Doc.update(id, r, 'Task information');
  if (r.progress === 100 && (t.progress || 0) < 100 && isPlatform()) completionNotice([id]);
}
async function projectInfo() {
  const d = Doc.d; const ro = !canEdit() || d.kind === 'platform';
  const leaves = Doc.computed.filter((c) => !c.summary); const ends = leaves.map((c) => c.finish).filter(Boolean).sort();
  const r = await dialog({ title: `Project Information for "${d.project.name}"`, width: 480,
    buttons: ro ? [{ id: 'cancel', label: 'Close' }] : [{ id: 'ok', label: 'OK', primary: true }, { id: 'cancel', label: 'Cancel' }],
    body: `<label class="fld"><span>Name</span><input id="piName" value="${esc(d.project.name)}" ${ro ? 'disabled' : ''}></label>
      <div class="row2"><label class="fld"><span>Start date</span><input id="piStart" type="date" value="${esc(d.project.start_date || '')}" ${ro ? 'disabled' : ''}></label><label class="fld"><span>Finish date</span><input type="date" value="${esc(ends[ends.length - 1] || '')}" disabled></label></div>
      <dl class="kv"><dt>Tasks</dt><dd>${leaves.length}</dd><dt>Complete</dt><dd>${leaves.filter((c) => c.progress >= 100).length}</dd><dt>Late</dt><dd>${leaves.filter((c) => c.late).length}</dd><dt>Critical</dt><dd>${leaves.filter((c) => c.critical).length}</dd></dl>
      ${d.kind === 'platform' ? '<p class="muted small">The name and start date of a Project OS project are changed on the platform.</p>' : ''}`,
    onButton: (b, api) => (b === 'ok' ? { name: api.$('#piName').value.trim() || d.project.name, start: api.$('#piStart').value || d.project.start_date } : undefined) });
  if (r) Doc.change('Project information', () => { d.project.name = r.name; d.project.start_date = r.start; });
}
async function workingTime() {
  const d = Doc.d; const ro = !canEdit();
  let hol = [...(d.project.holidays || [])].sort();
  const list = () => hol.map((h) => `<tr><td>${esc(fdate(h))}</td>${ro ? '' : `<td style="width:90px"><button type="button" class="btn" data-delhol="${h}" style="min-width:0">Remove</button></td>`}</tr>`).join('') || '<tr><td class="muted">No holidays</td></tr>';
  const r = await dialog({ title: 'Change Working Time', width: 520, buttons: ro ? [{ id: 'cancel', label: 'Close' }] : [{ id: 'ok', label: 'OK', primary: true }, { id: 'cancel', label: 'Cancel' }],
    body: `<h3 style="margin:0 0 6px">Working days</h3><div style="display:flex;gap:10px;flex-wrap:wrap">${WD.map((w, i) => `<label class="chk"><input type="checkbox" class="wtDay" value="${i}" ${(d.project.work_days || []).includes(i) ? 'checked' : ''} ${ro ? 'disabled' : ''}> ${w}</label>`).join('')}</div>
      <h3 style="margin:14px 0 6px">Holidays and exceptions</h3>${ro ? '' : '<div style="display:flex;gap:6px;margin-bottom:6px"><input type="date" class="in" id="wtNew"><button type="button" class="btn" id="wtAdd">Add</button></div>'}
      <div style="max-height:220px;overflow:auto"><table class="tb" id="wtList">${list()}</table></div>`,
    onOpen: (api) => api.el.addEventListener('click', (e) => {
      if (e.target.id === 'wtAdd') { const v = api.$('#wtNew').value; if (v && !hol.includes(v)) { hol.push(v); hol.sort(); api.$('#wtList').innerHTML = list(); } }
      const del = e.target.closest('[data-delhol]'); if (del) { hol = hol.filter((h) => h !== del.dataset.delhol); api.$('#wtList').innerHTML = list(); }
    }),
    onButton: (b, api) => { if (b !== 'ok') return undefined; const days = api.$$('.wtDay:checked').map((x) => Number(x.value)); if (!days.length) { ask('Choose at least one working day.', { buttons: ['OK'], type: 'warning' }); return false; } return { days, hol }; } });
  if (r) Doc.change('Change working time', () => { d.project.work_days = r.days; d.project.holidays = r.hol; });
}
async function setBaseline() {
  const d = Doc.d;
  if (d.kind === 'platform') {
    if (!App.online || !signedIn()) return ask('Setting a baseline needs a connection.', { detail: 'Project OS keeps the baselines of its projects, so the baseline is set on the platform. Connect, then try again.', buttons: ['OK'], type: 'info' });
    if (await ask('Set a baseline for the whole project?', { detail: 'Your changes sync first. The baseline saves today\'s start and finish of every task, so you can track slips later.', buttons: ['Set Baseline', 'Cancel'] }) !== 0) return;
    if (!(await syncNow())) return;
    const r = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/baseline`, {});
    if (r.status !== 200) return ask('The baseline was not set.', { detail: (r.data && r.data.error) || '', buttons: ['OK'], type: 'error' });
    await syncNow({ quiet: true }); toast('Baseline set', 'ok'); return;
  }
  if (await ask('Set a baseline for the whole project?', { detail: d.baselines && d.baselines.length ? `This adds baseline ${d.baselines.length + 1}. The Tracking Gantt compares against the newest one.` : 'The baseline saves today\'s start and finish of every task, so you can track slips later.', buttons: ['Set Baseline', 'Cancel'] }) !== 0) return;
  Doc.setBaseline(); toast('Baseline set', 'ok');
}
async function scheduleCheck() {
  const d = Doc.d;
  let r; try { r = S.checkSchedule(d.tasks, Doc.proj(), { items: d.items || [], today: todayStr(), hasBaseline: d.tasks.some((t) => t.b_start) }); } catch (e) { return ask('The check could not run.', { detail: e.message, buttons: ['OK'], type: 'error' }); }
  const sc = r.stats.score; const label = sc >= 85 ? ['ok', 'Healthy'] : sc >= 60 ? ['warn', 'Needs attention'] : ['bad', 'At risk'];
  const text = (i) => esc(i.message || i.code.replace(/_/g, ' '));
  await dialog({ title: 'Schedule Check', width: 640, buttons: [{ id: 'cancel', label: 'Close' }],
    body: `<div style="display:flex;gap:18px;align-items:center;margin-bottom:10px"><div class="score">${sc}</div><div><span class="chip ${label[0]}">${label[1]}</span><div class="muted small" style="margin-top:4px">${r.errors} errors · ${r.warnings} warnings · ${r.infos} notes</div></div></div>
      <div style="max-height:380px;overflow:auto">${r.issues.length ? r.issues.map((i) => `<div class="issue" data-goto="${i.task_id ?? ''}"><span class="sev ${i.severity}"></span><div><b>${esc(i.task || 'Project')}</b><div>${text(i)}</div></div></div>`).join('') : '<p>No problems found.</p>'}</div><p class="muted small">Double click a line to go to the task.</p>`,
    onOpen: (api) => api.el.addEventListener('dblclick', (e) => { const g = e.target.closest('[data-goto]'); if (g && g.dataset.goto) { const id = Number(g.dataset.goto); api.close(null); if (Doc.byId.has(id)) select(id); } }) });
}
async function versions() {
  const d = Doc.d;
  if (d.kind === 'platform') {
    if (!App.online || !signedIn()) return ask('Versions are kept on Project OS.', { detail: 'Connect to see, save and restore versions of this project.', buttons: ['OK'], type: 'info' });
    const r = await DESK.api('GET', `/api/projects/${d.link.project_id}/schedule/versions`);
    if (r.status !== 200) return ask('Versions could not be loaded.', { detail: (r.data && r.data.error) || '', buttons: ['OK'], type: 'error' });
    const vs = (r.data.versions || []).slice().reverse();
    const pick = await dialog({ title: 'Versions', width: 640, buttons: [{ id: 'save', label: 'Save Version', disabled: d.readOnly }, { id: 'cancel', label: 'Close' }],
      body: `<div style="max-height:380px;overflow:auto"><table class="tb"><tr><th>Version</th><th>When</th><th>By</th><th>Changes</th><th></th></tr>${vs.map((v) => `<tr><td><b>${esc(v.version)}</b> ${esc(v.label || '')}</td><td>${esc(v.created_at || '')}</td><td>${esc(v.author || '')}</td><td class="small">${esc(v.meta ? `${v.meta.added || 0} added, ${v.meta.changed || 0} changed, ${v.meta.removed || 0} removed` : '')}</td><td>${d.readOnly ? '' : `<button type="button" class="btn" data-restore="${v.id}" style="min-width:0">Restore</button>`}</td></tr>`).join('')}</table></div>`,
      onOpen: (api) => api.el.addEventListener('click', (e) => { const b = e.target.closest('[data-restore]'); if (b) api.close({ restore: Number(b.dataset.restore) }); }),
      onButton: (b) => (b === 'save' ? { save: true } : undefined) });
    if (!pick) return;
    if (pick.save) {
      const name = await dialog({ title: 'Save Version', width: 380, body: '<label class="fld"><span>Name this version</span><input id="vName" maxlength="80" placeholder="For example: Approved plan"></label>', onButton: (b, api) => (b === 'ok' ? api.$('#vName').value.trim() || false : undefined) });
      if (!name || !(await syncNow())) return;
      const s = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/versions`, { label: name });
      return s.status === 200 ? toast(`Saved version "${name}"`, 'ok') : ask('The version was not saved.', { detail: (s.data && s.data.error) || '', buttons: ['OK'], type: 'error' });
    }
    if (pick.restore) {
      if (await ask('Restore this version?', { detail: 'Your changes sync first. The current schedule is kept as a version too, so you can go back.', buttons: ['Restore', 'Cancel'], type: 'warning' }) !== 0) return;
      if (!(await syncNow())) return;
      const s = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/versions/${pick.restore}/restore`, {});
      if (s.status !== 200) return ask('The version was not restored.', { detail: (s.data && s.data.error) || '', buttons: ['OK'], type: 'error' });
      await syncNow({ quiet: true }); toast('Version restored', 'ok');
    }
    return;
  }
  // a local file keeps its own versions inside the file
  const vs = (d.versions || []).slice().reverse();
  const pick = await dialog({ title: 'Versions', width: 600, buttons: [{ id: 'save', label: 'Save Version' }, { id: 'cancel', label: 'Close' }],
    body: vs.length ? `<div style="max-height:360px;overflow:auto"><table class="tb"><tr><th>Name</th><th>Saved</th><th>Tasks</th><th>Finish</th><th></th></tr>${vs.map((v) => `<tr><td><b>${esc(v.label)}</b></td><td>${esc(ftime(v.at))}</td><td>${v.tasks.length}</td><td>${esc(fdate(v.finish))}</td><td><button type="button" class="btn" data-restore="${esc(v.id)}" style="min-width:0">Restore</button></td></tr>`).join('')}</table></div>` : '<p class="muted">No versions yet. A version is a named snapshot kept inside this file.</p>',
    onOpen: (api) => api.el.addEventListener('click', (e) => { const b = e.target.closest('[data-restore]'); if (b) api.close({ restore: b.dataset.restore }); }),
    onButton: (b) => (b === 'save' ? { save: true } : undefined) });
  if (!pick) return;
  if (pick.save) {
    const name = await dialog({ title: 'Save Version', width: 380, body: '<label class="fld"><span>Name this version</span><input id="vName" maxlength="80" placeholder="For example: Approved plan"></label>', onButton: (b, api) => (b === 'ok' ? api.$('#vName').value.trim() || false : undefined) });
    if (!name) return;
    const ends = Doc.computed.map((c) => c.finish).filter(Boolean).sort();
    d.versions = [...(d.versions || []), { id: String(Date.now()), label: name, at: new Date().toISOString(), finish: ends[ends.length - 1] || null, tasks: JSON.parse(JSON.stringify(d.tasks)), project: JSON.parse(JSON.stringify(d.project)) }].slice(-30);
    Doc.setDirty(true); toast(`Saved version "${name}". Save the file to keep it.`, 'ok'); return;
  }
  const v = (d.versions || []).find((x) => x.id === pick.restore); if (!v) return;
  if (await ask(`Restore "${v.label}"?`, { detail: 'The current schedule is replaced. You can undo this with Ctrl+Z.', buttons: ['Restore', 'Cancel'], type: 'warning' }) !== 0) return;
  Doc.change(`Restore ${v.label}`, (dd) => { dd.tasks = JSON.parse(JSON.stringify(v.tasks)); dd.project = { ...dd.project, work_days: v.project.work_days, holidays: v.project.holidays }; });
}
function linkItems(id) { taskInfo(id, 'links'); }
// one line per assistant action, from the names the platform sends with it
function assistTitle(x) {
  const q = (v) => `"${v || "?"}"`;
  if (x.type === "dep") return `Link ${q(x.pred_name)} before ${q(x.task_name)}`;
  if (x.type === "link") return `Link ${x.kind || "item"} ${q(x.item_title)} to ${(x.task_names || []).map(q).join(", ")}`;
  if (x.type === "duration") return `Set milestone ${q(x.task_name)} to 0 days`;
  if (x.type === "unlink") return `Remove the broken link on ${q(x.task_name)}`;
  if (x.type === "close") return `Close ${x.kind || "item"} ${q(x.item_title)}`;
  return "Schedule fix";
}
async function assistant() {
  const d = Doc.d;
  if (!(await syncNow())) return;
  App.syncing = true; renderStatus(); toast('The assistant is reading the schedule…');
  const r = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/assist`, {});
  App.syncing = false; renderStatus();
  if (r.status !== 200) return ask('The assistant could not run.', { detail: (r.data && r.data.error) || '', buttons: ['OK'], type: 'error' });
  await syncNow({ quiet: true });
  const a = r.data;
  const pick = await dialog({ title: 'Schedule Assistant', width: 640,
    buttons: [{ id: 'apply', label: 'Apply selected', primary: true, disabled: !(a.suggestions || []).length }, ...(a.token ? [{ id: 'undo', label: 'Undo what was applied' }] : []), { id: 'cancel', label: 'Close' }],
    body: `${(a.applied || []).length ? `<p><span class="chip ai">${icon('ai', 12)} Applied ${a.applied.length}</span> fixes the assistant was sure about:</p>${a.applied.map((x) => `<div class="ai-s"><div class="grow"><b>${esc(assistTitle(x))}</b><div class="small muted">${esc(x.reason || '')}</div></div></div>`).join('')}` : ''}
      ${(a.suggestions || []).length ? `<p>Suggestions to review:</p>${a.suggestions.map((x) => `<label class="ai-s"><input type="checkbox" class="aiPick" value="${esc(x.key)}" checked><div class="grow"><b>${esc(assistTitle(x))}</b><div class="small muted">${esc(x.reason || '')}</div></div><span class="chip">${Math.round((x.confidence || 0) * 100)}%</span></label>`).join('')}` : ''}
      ${!(a.applied || []).length && !(a.suggestions || []).length ? '<p>The assistant found nothing to fix.</p>' : ''}<p class="muted small">${esc(({ unavailable: 'The AI was not available, so these come from the schedule rules only.', budget: 'Your organization has used its AI allowance, so these come from the schedule rules only.', bad_key: 'The AI is not set up for your organization, so these come from the schedule rules only.' })[a.note] || '')}</p>`,
    onButton: (b, api) => (b === 'apply' ? { apply: api.$$('.aiPick:checked').map((x) => x.value) } : b === 'undo' ? { undo: true } : undefined) });
  if (!pick) return;
  if (pick.undo) { const u = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/assist/undo`, { token: a.token }); if (u.status === 200) { await syncNow({ quiet: true }); toast('Undid the assistant fixes', 'ok'); } return; }
  const actions = (a.suggestions || []).filter((x) => pick.apply.includes(x.key)).map(({ key, ...x }) => x);
  if (!actions.length) return;
  const ap = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/assist/apply`, { actions });
  if (ap.status !== 200) return ask('The suggestions were not applied.', { detail: (ap.data && ap.data.error) || '', buttons: ['OK'], type: 'error' });
  await syncNow({ quiet: true }); toast(`Applied ${ap.data.applied} suggestion${ap.data.applied === 1 ? '' : 's'}`, 'ok');
}
function findBar() {
  let bar = $('.findbar');
  if (!bar) { bar = document.createElement('div'); bar.className = 'findbar'; bar.innerHTML = `${icon('find', 14)}<input class="in" id="findIn" placeholder="Find task" style="width:200px"><span class="muted small" id="findN"></span><button type="button" class="btn" id="findX" style="min-width:0">Close</button>`; $('#work').appendChild(bar); }
  const inp = $('#findIn'); inp.value = UI.find; inp.focus(); inp.select();
  const upd = () => { UI.find = inp.value; renderAll(); $('#findN').textContent = UI.find ? `${View.rows().filter((c) => !c.summary).length} found` : ''; };
  inp.oninput = upd;
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter') { const r = View.rows().find((c) => !c.summary); if (r) select(r.id); } };
  $('#findX').onclick = close;
  function close() { UI.find = ''; bar.remove(); renderAll(); $('#grid').focus(); }
}
