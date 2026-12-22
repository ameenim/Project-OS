'use strict';
/* The window: title bar, ribbon, File (backstage), start screen, commands, editing, dialogs, saving and sync. */
const App = {
  info: null, auth: { user: null, server: null }, online: false, tab: 'task', bs: null, bsPlace: null, prefs: {},
  projects: null, projectsError: null, syncing: false,
};

// ======================================================================
// boot
// ======================================================================
async function boot() {
  App.info = await DESK.info();
  App.auth = App.info.user || { user: null };
  App.online = App.info.online;
  App.prefs = { impactCheck: true, defaultDays: [0, 1, 2, 3, 4], ...(App.info.settings.prefs || {}) };
  if (App.prefs.widths) UI.widths = App.prefs.widths;
  if (App.prefs.gridWidth) UI.gridWidth = App.prefs.gridWidth;
  if (App.prefs.ppd) UI.ppd = App.prefs.ppd;
  Doc.on((what) => { View._pend = null; if (what === 'load') { UI.sel.clear(); UI.active = { id: null, col: 'name' }; UI.collapsed.clear(); } renderAll(); });
  DESK.onCloseRequest(async () => { if (await guard('close')) DESK.closeWindow(); });
  DESK.onFileOpened(async (f) => { if (await guard('open')) openFileResult(f); });
  bindGlobal();
  setInterval(checkOnline, 8000);
  window.addEventListener('online', checkOnline); window.addEventListener('offline', checkOnline);
  renderAll();
}
async function checkOnline() {
  const was = App.online; App.online = await DESK.online();
  if (was !== App.online) {
    renderChrome();
    if (App.online) { toast('You are back online'); if (Doc.d && Doc.d.link && Doc.d.link.pending && App.auth.user && !App.auth.expired) syncNow({ quiet: true }); }
    else toast('You are offline. Keep working, your changes are saved on this computer.');
  }
}
const signedIn = () => !!(App.auth && App.auth.user && !App.auth.expired);
const isPlatform = () => Doc.d && Doc.d.kind === 'platform';
const canEdit = () => Doc.d && !Doc.d.readOnly;

// ======================================================================
// rendering
// ======================================================================
function renderAll() {
  const open = Doc.isOpen;
  $('#start').hidden = open || !!App.bs;
  $('#ribbon').hidden = !open;
  $('#work').hidden = !open;
  if (App.bs) renderBackstage(); else $('#backstage').hidden = true;
  if (!open && !App.bs) renderStart();
  renderChrome();
  if (!open) return;
  const board = UI.view === 'board';
  $('#split').hidden = board; $('#board').hidden = !board;
  $('#viewbarLabel').textContent = board ? 'Task Board' : UI.view === 'tracking' ? 'Tracking Gantt' : 'Gantt Chart';
  $('#grid').style.width = `${UI.gridWidth}px`;
  if (board) View.renderBoard(); else { View.renderGrid(); View.renderChart(); }
  View.renderTimeline();
}
function renderChrome() {
  // title bar
  const d = Doc.d;
  let state = '';
  if (d && d.kind === 'platform') state = d.readOnly ? 'Read only' : d.link.pending || Doc.dirty ? 'Offline copy, not synced' : 'Synced with Project OS';
  $('#tbTitle').innerHTML = d ? `${esc(Doc.title)}${Doc.dirty ? ' *' : ''} <span class="st">· ${esc(state || (d.path ? 'On this computer' : 'Not saved yet'))}</span> - Project OS` : 'Project OS';
  DESK.setTitle(d ? `${Doc.title}${Doc.dirty ? ' *' : ''} - Project OS` : 'Project OS');
  $('#qat').innerHTML = `<button type="button" data-cmd="save" title="Save (Ctrl+S)" ${d && canEdit() ? '' : 'disabled'}>${icon('save', 16).replace(/#2f55e4/g, '#fff').replace(/#e8eefc/g, 'none')}</button>
    <button type="button" data-cmd="undo" title="Undo (Ctrl+Z)" ${Doc.undoStack.length && d ? '' : 'disabled'}>${icon('undo', 16)}</button>
    <button type="button" data-cmd="redo" title="Redo (Ctrl+Y)" ${Doc.redoStack.length && d ? '' : 'disabled'}>${icon('redo', 16)}</button>
    ${isPlatform() ? `<span class="sep"></span><button type="button" data-cmd="sync" title="Sync with Project OS" ${App.online ? '' : 'disabled'}>${icon('sync', 16).replace(/#2f55e4/g, '#fff')}</button>` : ''}`;
  const u = App.auth && App.auth.user;
  $('#tbRight').innerHTML = `${signedIn() || isPlatform() ? `<button type="button" class="tb-btn" data-cmd="switcher" title="Switch project">${icon('cloud', 14)}<span>${esc(isPlatform() ? d.project.name : 'Open a Project OS project')}</span>${icon('chevd', 12)}</button>` : ''}
    <button type="button" class="tb-btn" data-cmd="account" title="${u ? esc(`${u.name} (${u.email})`) : 'Sign in to Project OS'}">${u ? `<span class="avatar">${esc(initials(u.name))}</span><span>${esc(u.name.split(' ')[0])}</span>` : `${icon('user', 14).replace(/#555/g, '#fff')}<span>Sign in</span>`}</button>`;
  if (d) renderRibbon();
  renderStatus();
}
const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');

function renderStatus() {
  const d = Doc.d;
  if (!d) { $('#status').innerHTML = `<span>Ready</span><span class="grow"></span><span class="st ${App.online ? 'ok' : 'warn'}">${icon('wifi', 12)} ${App.online ? 'Online' : 'Offline'}</span>`; return; }
  const n = Doc.computed.filter((c) => !c.summary).length;
  let sync = '';
  if (d.kind === 'platform') {
    const p = d.link.pending || Doc.dirty;
    const cnt = p ? Doc.pendingChanges().length : 0;
    sync = d.readOnly ? `<span class="st">${icon('cloud', 12)} Read only copy · updated ${esc(ftime(d.link.synced_at))}</span>`
      : p ? `<span class="st warn">${icon('offline', 12)} ${cnt ? `${cnt} change${cnt === 1 ? '' : 's'} not synced` : 'Not synced'}${Doc.dirty ? ' · unsaved' : ''}</span>${App.online ? '<button type="button" data-cmd="sync">Sync now</button>' : ''}`
        : `<span class="st ok">${icon('cloud', 12)} Synced ${esc(ftime(d.link.synced_at))}</span>`;
  } else sync = `<span class="st">${icon('pc', 12)} ${d.path ? esc(d.path) : 'Not saved yet'}</span>`;
  const late = Doc.computed.filter((c) => c.late).length;
  $('#status').innerHTML = `<span>${App.syncing ? 'Syncing…' : 'Ready'}</span><span>New Tasks: Auto Scheduled</span><span>${n} tasks${late ? ` · <b style="color:var(--bad)">${late} late</b>` : ''}</span>${UI.filter !== 'all' ? `<span>Filter: ${esc(FILTERS[UI.filter])}</span>` : ''}${sync}
    <span class="grow"></span><span class="st ${App.online ? 'ok' : 'warn'}" title="${App.online ? 'Connected to the internet' : 'No connection. Everything you do is kept on this computer.'}">${icon('wifi', 12)} ${App.online ? 'Online' : 'Offline'}</span>
    <button type="button" data-cmd="view" data-arg="gantt" class="${UI.view === 'gantt' ? 'on' : ''}" title="Gantt Chart">${icon('gantt', 14)}</button>
    <button type="button" data-cmd="view" data-arg="tracking" class="${UI.view === 'tracking' ? 'on' : ''}" title="Tracking Gantt">${icon('track', 14)}</button>
    <button type="button" data-cmd="view" data-arg="board" class="${UI.view === 'board' ? 'on' : ''}" title="Task Board">${icon('board', 14)}</button>
    <button type="button" data-cmd="zoomOut" title="Zoom out">${icon('zoomout', 13)}</button><input type="range" id="zoomRange" min="2" max="40" value="${UI.ppd}" title="Zoom"><button type="button" data-cmd="zoomIn" title="Zoom in">${icon('zoomin', 13)}</button>`;
}

// ---------- ribbon ----------
const big = (cmd, ic, label, o = {}) => ({ t: 'big', cmd, ic, label, ...o });
const sm = (cmd, ic, label, o = {}) => ({ t: 'sm', cmd, ic, label, ...o });
function ribbonTabs() {
  const sel = UI.sel.size > 0, ro = !canEdit(), one = UI.sel.size === 1, plat = isPlatform();
  const t1 = one ? Doc.task([...UI.sel][0]) : null;
  return {
    task: [
      { label: 'View', items: [big('view', 'gantt', 'Gantt Chart', { arg: 'gantt', on: UI.view === 'gantt' })] },
      { label: 'Clipboard', items: [{ t: 'col', items: [sm('undo', 'undo', 'Undo', { off: !Doc.undoStack.length }), sm('redo', 'redo', 'Redo', { off: !Doc.redoStack.length })] }] },
      { label: 'Schedule', items: [{ t: 'col', items: [{ t: 'row', items: [0, 25, 50, 75, 100].map((p) => ({ t: 'ic', cmd: 'pct', arg: p, ic: `pct${p}`, title: `${p}% Complete`, off: ro || !sel })) }, { t: 'row', items: [{ t: 'ic', cmd: 'indent', ic: 'indent', title: 'Indent Task (Alt+Shift+Right)', off: ro || !sel }, { t: 'ic', cmd: 'outdent', ic: 'outdent', title: 'Outdent Task (Alt+Shift+Left)', off: ro || !sel }, { t: 'ic', cmd: 'link', ic: 'link', title: 'Link the Selected Tasks (Ctrl+F2)', off: ro || UI.sel.size < 2 }, { t: 'ic', cmd: 'unlink', ic: 'unlink', title: 'Unlink Tasks (Ctrl+Shift+F2)', off: ro || !sel }, { t: 'ic', cmd: 'moveUp', ic: 'up', title: 'Move Up (Alt+Shift+Up)', off: ro || !one }, { t: 'ic', cmd: 'moveDown', ic: 'down', title: 'Move Down (Alt+Shift+Down)', off: ro || !one }] }] },
        { t: 'col', items: [sm('onTrack', 'ontrack', 'Mark on Track', { off: ro || !sel, title: 'Set % complete to where the baseline says it should be today' }), sm('flag', 'flag', t1 && t1.flag ? 'Unflag' : 'Flag', { off: ro || !sel })] }] },
      { label: 'Tasks', items: [big('modeManual', 'manual', 'Manually Schedule', { off: ro || !sel, on: !!t1 && t1.mode === 'manual' }), big('modeAuto', 'auto', 'Auto Schedule', { off: ro || !sel, on: !!t1 && t1.mode !== 'manual' })] },
      { label: 'Insert', items: [big('insertTask', 'task', 'Task', { off: ro, title: 'Insert Task (Insert)' }), { t: 'col', items: [sm('insertSummary', 'summary', 'Summary', { off: ro || !sel }), sm('insertMilestone', 'milestone', 'Milestone', { off: ro }), sm('delete', 'del', 'Delete', { off: ro || !sel })] }] },
      { label: 'Properties', items: [big('info', 'info', 'Information', { off: !one, title: 'Task Information (Shift+F2)' }), { t: 'col', items: [sm('notes', 'notes', 'Notes', { off: !one }), sm('scrollTo', 'scroll', 'Scroll to Task', { off: !one })] }] },
      { label: 'Editing', items: [{ t: 'col', items: [sm('find', 'find', 'Find (Ctrl+F)')] }] },
    ],
    view: [
      { label: 'Task Views', items: [big('view', 'gantt', 'Gantt Chart', { arg: 'gantt', on: UI.view === 'gantt' }), big('view', 'track', 'Tracking Gantt', { arg: 'tracking', on: UI.view === 'tracking' }), big('view', 'board', 'Task Board', { arg: 'board', on: UI.view === 'board' })] },
      { label: 'Data', items: [{ t: 'col', items: [{ t: 'sel', id: 'tableSel', label: 'Tables', value: UI.table, options: [['entry', 'Entry'], ['tracking', 'Tracking'], ['wbs', 'WBS']] }, { t: 'sel', id: 'filterSel', label: 'Filter', value: UI.filter, options: Object.entries(FILTERS) }, sm('outlineAll', 'summary', 'Show All Subtasks')] }] },
      { label: 'Zoom', items: [{ t: 'col', items: [{ t: 'sel', id: 'scaleSel', label: 'Timescale', value: UI.ppd >= 14 ? 'days' : UI.ppd >= 5 ? 'weeks' : 'months', options: [['days', 'Days'], ['weeks', 'Weeks'], ['months', 'Months']] }, sm('entire', 'entire', 'Entire Project'), sm('today', 'today', 'Go to Today')] }] },
      { label: 'Split View', items: [big('timeline', 'timeline', 'Timeline', { on: UI.timeline }), { t: 'col', items: [sm('critical', 'critical', 'Critical Tasks', { on: UI.critical })] }] },
    ],
    project: [
      { label: 'Properties', items: [big('projectInfo', 'project', 'Project Information'), big('workingTime', 'calendar', 'Change Working Time')] },
      { label: 'Schedule', items: [big('baseline', 'baseline', 'Set Baseline', { off: ro }), big('check', 'check', 'Schedule Check'), big('versions', 'versions', 'Versions')] },
      { label: 'Status', items: [{ t: 'note', text: statusNote() }] },
    ],
    links: [
      { label: 'Linked Items', items: [big('linkItems', 'link', 'Link to Items', { off: !plat || ro || !one, title: plat ? 'Link the task to deliverables, payments, requirements or risks' : 'Only for Project OS projects' })] },
      { label: 'Project OS items', items: plat ? [{ t: 'note', text: `${(Doc.d.items || []).filter((i) => i.kind === 'deliverable').length} deliverables, ${(Doc.d.items || []).filter((i) => i.kind === 'milestone').length} payments, ${(Doc.d.items || []).filter((i) => i.kind === 'risk').length} risks, ${(Doc.d.items || []).filter((i) => i.kind === 'requirement').length} requirements` }] : [{ t: 'note', text: 'Links to deliverables, payments, requirements and risks are part of Project OS projects. Open one from File, Open.' }] },
    ],
    ai: [
      { label: 'Assistant', items: [big('assistant', 'ai', 'Schedule Assistant', { off: !plat || ro || !App.online, title: !plat ? 'Only for Project OS projects' : !App.online ? 'Needs an internet connection' : 'Let AI fix missing links and logic' })] },
      { label: 'Check', items: [big('check', 'check', 'Schedule Check')] },
      { label: '', items: [{ t: 'note', text: !plat ? 'The AI assistant works on Project OS projects.' : !App.online ? 'The AI assistant needs internet. Everything else works offline.' : 'The assistant syncs your changes first, then suggests fixes you can apply or undo.' }] },
    ],
  };
}
function statusNote() {
  if (!Doc.d) return '';
  const leaves = Doc.computed.filter((c) => !c.summary); const ends = leaves.map((c) => c.finish).filter(Boolean).sort();
  return `Finish ${fdate(ends[ends.length - 1]) || '-'} · ${leaves.filter((c) => c.late).length} late · ${leaves.filter((c) => c.critical).length} critical`;
}
function renderRibbon() {
  const tabs = [['task', 'Task'], ['view', 'View'], ['project', 'Project'], ['links', 'Links'], ['ai', 'AI']];
  $('#ribbonTabs').innerHTML = `<button type="button" class="file" data-cmd="file">File</button>${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${App.tab === k}" data-tab="${k}">${l}</button>`).join('')}<span class="grow"></span>
    <span class="net ${App.online ? '' : 'off'}"><i></i>${App.online ? 'Online' : 'Working offline'}</span>`;
  const groups = ribbonTabs()[App.tab] || [];
  const item = (i) => {
    if (i.t === 'col') return `<div class="rcol">${i.items.map(item).join('')}</div>`;
    if (i.t === 'row') return `<div class="rrow">${i.items.map(item).join('')}</div>`;
    if (i.t === 'note') return `<div class="rnote">${esc(i.text)}</div>`;
    if (i.t === 'sel') return `<label class="rb sm" style="gap:6px">${esc(i.label)} <select class="rsel" id="${i.id}">${i.options.map(([v, l]) => `<option value="${v}" ${v === i.value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    const a = `data-cmd="${i.cmd}" ${i.arg != null ? `data-arg="${i.arg}"` : ''} ${i.off ? 'disabled' : ''} title="${esc(i.title || i.label || '')}"`;
    if (i.t === 'ic') return `<button type="button" class="rb ic ${i.on ? 'on' : ''}" ${a}>${icon(i.ic, 16)}</button>`;
    if (i.t === 'sm') return `<button type="button" class="rb sm ${i.on ? 'on' : ''}" ${a}>${icon(i.ic, 16)}<span>${esc(i.label)}</span></button>`;
    return `<button type="button" class="rb big ${i.on ? 'on' : ''}" ${a}>${icon(i.ic, 32)}<span>${esc(i.label)}</span></button>`;
  };
  $('#ribbonBody').innerHTML = groups.map((g) => `<div class="rgroup"><div class="rbody">${g.items.map(item).join('')}</div><div class="rlabel">${esc(g.label)}</div></div>`).join('');
}

// ---------- start screen (no schedule open). Works without signing in. ----------
async function renderStart() {
  const rec = await DESK.recent();
  const copies = await DESK.copies();
  const hour = new Date().getHours();
  $('#start').innerHTML = `<aside class="st-side"><h1>Project OS</h1><h2>Recent</h2><div class="rec">${rec.length ? rec.map((r) => `<button type="button" class="st-item ${r.exists ? '' : 'missing'}" data-recent="${esc(r.path)}" title="${esc(r.path)}"><b>${esc(r.name)}</b><small>${esc(r.path)}</small></button>`).join('') : '<p class="st-item"><small>Files you open appear here.</small></p>'}
      ${copies.length ? `<h2>Offline copies</h2>${copies.map((c) => `<button type="button" class="st-item" data-copy="${esc(c.key)}"><b>${esc(c.name)}</b><small>${c.pending ? 'Changes not synced · ' : ''}${esc(new URL(c.server).host)}</small></button>`).join('')}` : ''}</div>
      <button type="button" class="st-item" data-cmd="open"><b>${icon('open', 14)} Open Other Schedules</b></button></aside>
    <div class="st-main"><h2>${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}</h2>
      <div class="tiles">
        <button type="button" class="tile" data-cmd="newBlank"><div class="pic"><div class="mini"><i style="width:40%"></i><i style="width:55%;margin-left:30%"></i><i style="width:30%;margin-left:60%"></i></div></div><b>Blank Project</b><small>Works offline, no sign in</small></button>
        <button type="button" class="tile" data-cmd="openPlatform"><div class="pic">${icon('cloud', 56)}</div><b>Open from Project OS</b><small>${signedIn() ? esc(App.auth.user.email) : 'Sign in to pick a project'}</small></button>
        <button type="button" class="tile" data-cmd="open"><div class="pic">${icon('open', 56)}</div><b>Open a File</b><small>.posx or Microsoft Project XML</small></button>
      </div>
      <p class="st-note">Work on schedules saved on this computer at any time, with or without internet. To plan a Project OS project, sign in and pick it: the app keeps an offline copy and syncs your changes when you are online.</p>
    </div>`;
}

// ======================================================================
// commands
// ======================================================================
const CMD = {
  // file
  file: () => openBackstage('info'), open: () => openBackstage('open', 'pc'), openPlatform: () => openBackstage('open', 'platform'), newBlank: () => newProject(),
  save: () => save(), saveAs: () => openBackstage('saveas'), close: () => closeDoc(), account: () => openBackstage('account'), switcher: () => switcher(),
  undo: () => { const l = Doc.undo(); if (l) toast(`Undid: ${l}`); }, redo: () => { const l = Doc.redo(); if (l) toast(`Redid: ${l}`); },
  sync: () => syncNow(),
  // views
  view: (v) => { UI.view = v; if (v === 'tracking') UI.table = 'tracking'; else if (UI.table === 'tracking') UI.table = 'entry'; renderAll(); },
  timeline: () => { UI.timeline = !UI.timeline; renderAll(); }, critical: () => { UI.critical = !UI.critical; renderAll(); },
  zoomIn: () => setZoom(Math.min(40, Math.round(UI.ppd * 1.4))), zoomOut: () => setZoom(Math.max(2, Math.round(UI.ppd / 1.4))),
  entire: () => { const R = View.range(); setZoom(Math.max(2, Math.min(40, Math.floor(($('#chartBody').clientWidth - 30) / R.days)))); $('#chartBody').scrollLeft = 0; },
  today: () => View.scrollToDate(todayStr()), outlineAll: () => { UI.collapsed.clear(); renderAll(); },
  find: () => findBar(),
  // task
  insertTask: () => { const id = Doc.insert(firstSel()); if (id != null) { select(id); startEdit(id, 'name'); } },
  insertMilestone: () => { const id = Doc.insert(firstSel(), { is_milestone: 1, name: 'New milestone' }); if (id != null) { select(id); startEdit(id, 'name'); } },
  insertSummary: () => { const ids = selOrdered(); if (!ids.length) return; let sid; Doc.change('Insert summary task', (d) => { const first = Doc.task(ids[0]); const t = Doc.blankTask({ name: 'New summary task', parent_id: first.parent_id }); const at = first.position; for (const x of d.tasks) if (x.position >= at) x.position++; t.position = at; d.tasks.push(t); sid = t.id; for (const id of ids) { const x = Doc.task(id); if ((x.parent_id ?? null) === (first.parent_id ?? null)) x.parent_id = t.id; } }); if (sid != null) { select(sid); startEdit(sid, 'name'); } },
  delete: () => deleteSel(),
  indent: () => Doc.indent(selOrdered()), outdent: () => Doc.outdent(selOrdered().reverse()),
  moveUp: () => Doc.move(firstSel(), -1), moveDown: () => Doc.move(firstSel(), 1),
  link: () => Doc.link(selOrdered()), unlink: () => Doc.unlink(selOrdered()),
  pct: (p) => setProgress(selOrdered(), Number(p)),
  onTrack: () => markOnTrack(), flag: () => { const ids = selOrdered(); const on = !Doc.task(ids[0]).flag; Doc.change(on ? 'Flag' : 'Unflag', () => ids.forEach((id) => { Doc.task(id).flag = on ? 1 : 0; })); },
  modeManual: () => Doc.change('Manually schedule', () => selOrdered().forEach((id) => { Doc.task(id).mode = 'manual'; })),
  modeAuto: () => Doc.change('Auto schedule', () => selOrdered().forEach((id) => { Doc.task(id).mode = 'auto'; })),
  info: () => taskInfo(firstSel()), notes: () => taskInfo(firstSel(), 'notes'),
  scrollTo: () => { const c = Doc.byId.get(firstSel()); if (c) View.scrollToDate(c.start); },
  // project
  projectInfo: () => projectInfo(), workingTime: () => workingTime(), baseline: () => setBaseline(), check: () => scheduleCheck(), versions: () => versions(),
  linkItems: () => linkItems(firstSel()), assistant: () => assistant(),
};
function setZoom(p) { UI.ppd = p; App.prefs.ppd = p; DESK.saveSettings({ ppd: p }); const keep = View.R ? $('#chartBody').scrollLeft / (View.R.days * 1) : 0; renderAll(); if (keep) $('#chartBody').scrollLeft = keep * (View.R.days); }
const firstSel = () => selOrdered()[0] ?? null;
const selOrdered = () => Doc.computed.filter((c) => UI.sel.has(c.id)).map((c) => c.id);
function select(id, { add = false, range = false } = {}) {
  if (range && UI.anchor != null) {
    const rows = View.rows().map((c) => c.id); const a = rows.indexOf(UI.anchor), b = rows.indexOf(id);
    if (a >= 0 && b >= 0) { if (!add) UI.sel.clear(); rows.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => UI.sel.add(x)); }
  } else if (add) { if (UI.sel.has(id)) UI.sel.delete(id); else UI.sel.add(id); UI.anchor = id; } else { UI.sel = new Set([id]); UI.anchor = id; }
  UI.active.id = id;
  renderAll();
  const row = $(`#gridBody .grow-row[data-id="${CSS.escape(String(id))}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
}
async function deleteSel() {
  const ids = selOrdered(); if (!ids.length || !canEdit()) return;
  const kids = ids.reduce((n, id) => n + Doc.computed.filter((c) => c.parent_id === id).length, 0);
  if (ids.length > 1 || kids) {
    const r = await ask(ids.length > 1 ? `Delete ${ids.length} tasks?` : `Delete "${Doc.task(ids[0]).name}"?`, { detail: kids ? 'Summary tasks are deleted with all their subtasks. You can undo this with Ctrl+Z.' : 'You can undo this with Ctrl+Z.', buttons: ['Delete', 'Cancel'], type: 'warning' });
    if (r !== 0) return;
  }
  const rows = View.rows().map((c) => c.id); const nextIdx = rows.indexOf(ids[ids.length - 1]) + 1;
  Doc.remove(ids);
  const next = rows.slice(nextIdx).find((x) => Doc.byId.has(x));
  UI.sel = new Set(next != null ? [next] : []); UI.active.id = next ?? null; renderAll();
}
async function setProgress(ids, p) {
  const leaves = ids.filter((id) => !(Doc.byId.get(id) || {}).summary); if (!leaves.length) return;
  if (!Doc.change(`${p}% complete`, () => leaves.forEach((id) => { Doc.task(id).progress = p; }))) return;
  if (p === 100 && isPlatform()) completionNotice(leaves);
}
function markOnTrack() {
  const ids = selOrdered().filter((id) => !(Doc.byId.get(id) || {}).summary);
  const noBase = ids.filter((id) => Doc.plannedPercent(id) == null);
  if (noBase.length === ids.length) return ask('Mark on Track needs a baseline.', { detail: 'Set a baseline first (Project, Set Baseline). Mark on Track then sets % complete to where the baseline says the task should be today.', buttons: ['OK'], type: 'info' });
  Doc.change('Mark on track', () => ids.forEach((id) => { const p = Doc.plannedPercent(id); if (p != null) Doc.task(id).progress = p; }));
}
// When a task with linked items reaches 100%, say what that means on the platform
function completionNotice(ids) {
  const items = Doc.d.items || []; const out = [];
  for (const id of ids) { const t = Doc.task(id); const linked = items.filter((i) => i.id === t.deliverable_id || (t.links || []).includes(i.id)); if (linked.length) out.push({ t, linked }); }
  if (!out.length) return;
  const kind = { deliverable: 'Deliverable', milestone: 'Payment', requirement: 'Requirement', risk: 'Risk' };
  dialog({ title: 'Task complete', width: 520, buttons: [{ id: 'ok', label: 'OK', primary: true }],
    body: `<p>${out.length === 1 ? `<b>${esc(out[0].t.name)}</b> is complete.` : `${out.length} tasks are complete.`} These Project OS items are linked to ${out.length === 1 ? 'it' : 'them'}:</p>
    <table class="tb"><tr><th>Type</th><th>Item</th><th>Due</th></tr>${out.flatMap((o) => o.linked.map((i) => `<tr><td>${kind[i.kind] || i.kind}</td><td>${esc(i.title)}</td><td>${esc(fdate(i.data && i.data.due_date))}</td></tr>`)).join('')}</table>
    <p class="muted">The progress reaches Project OS when you sync. To close the deliverable or raise the invoice, open the project in Project OS.</p>` });
}

// ======================================================================
// editing in the sheet
// ======================================================================
function startEdit(id, col, initial) {
  if (!canEdit()) return;
  const isNew = id === 'new';
  const c = isNew ? null : Doc.byId.get(id); if (!isNew && !c) return;
  const def = COLS[col]; if (!def || !def.edit) return;
  if (!isNew && c.summary && ['dur', 'start', 'finish', 'pct'].includes(col)) return toast('A summary task takes its dates and progress from its subtasks');
  if (def.edit === 'mode') { if (!isNew) Doc.update(id, { mode: c.mode === 'manual' ? 'auto' : 'manual' }, 'Change task mode'); return; }
  const rowEl = isNew ? $('#gridBody .grow-row[data-new]') : $(`#gridBody .grow-row[data-id="${CSS.escape(String(id))}"]`);
  const cell = rowEl && $(`[data-col="${col}"]`, rowEl); if (!cell) return;
  const val = isNew ? '' : { name: c.name, dur: fdur(c), start: c.start, finish: c.finish, pred: Doc.predText(c.raw), pct: String(c.progress || 0), res: c.assignee || '', jira: c.jira_key || '' }[col] ?? '';
  const inp = document.createElement('input');
  inp.className = 'edit';
  if (def.edit === 'date') { inp.type = 'date'; inp.value = val; } else { inp.type = 'text'; inp.value = initial != null ? initial : val; }
  if (col === 'res') { inp.setAttribute('list', 'resList'); let dl = $('#resList'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'resList'; document.body.appendChild(dl); } dl.innerHTML = [...new Set([...(Doc.d.resources || []), ...Doc.d.tasks.map((t) => t.assignee).filter(Boolean)])].map((r) => `<option value="${esc(r)}">`).join(''); }
  cell.appendChild(inp); inp.focus(); if (initial == null && inp.type === 'text') inp.select(); else if (inp.type === 'text') inp.setSelectionRange(inp.value.length, inp.value.length);
  let done = false;
  const finish = async (commit, move) => {
    if (done) return; done = true;
    const v = inp.value; inp.remove();
    if (commit && v !== val) await commitCell(id, col, v);
    if (move) moveActive(move);
    $('#grid').focus();
  };
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true, 'down'); }
    else if (e.key === 'Tab') { e.preventDefault(); finish(true, e.shiftKey ? 'left' : 'right'); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', () => finish(true));
}
async function commitCell(id, col, v) {
  try {
    if (id === 'new') {
      if (col !== 'name' || !v.trim()) return;
      const nid = Doc.insert(null, { name: v.trim() }); UI.sel = new Set([nid]); UI.active = { id: nid, col: 'name' }; renderAll(); return;
    }
    const c = Doc.byId.get(id); const t = c.raw;
    switch (col) {
      case 'name': if (!v.trim()) throw new Error('A task needs a name'); return Doc.update(id, { name: v.trim().slice(0, 300) }, 'Rename task');
      case 'res': return Doc.update(id, { assignee: v.trim() || null }, 'Assign resource');
      case 'jira': return Doc.update(id, { jira_key: v.trim().toUpperCase() || null }, 'Jira key');
      case 'pct': { const p = Number(String(v).replace('%', '')); if (!Number.isFinite(p) || p < 0 || p > 100) throw new Error('% Complete is a number from 0 to 100'); return setProgress([id], Math.round(p)); }
      case 'dur': {
        const n = parseDuration(v); if (n == null) throw new Error('Enter a duration like 5, 5d, 2w or 1mo');
        return applyWithImpact(id, n === 0 ? { duration: 0, is_milestone: 1 } : { duration: n, is_milestone: 0 }, 'Change duration');
      }
      case 'start': {
        const s = parseDate(v); if (!s) throw new Error('Enter a date');
        const fields = { start: s };
        if (t.mode !== 'manual' && (t.deps || []).length) { const r = await ask('This task is linked to its predecessors, so its start comes from them.', { detail: 'Switch it to Manually Scheduled to keep the date you typed?', buttons: ['Make manual and keep the date', 'Cancel'] }); if (r !== 0) return; fields.mode = 'manual'; }
        return applyWithImpact(id, fields, 'Change start');
      }
      case 'finish': {
        const f = parseDate(v); if (!f) throw new Error('Enter a date'); if (f < c.start) throw new Error('The finish cannot be before the start');
        const n = Math.max(1, S.countWork(c.start, f, S.calendar(Doc.proj())));
        return applyWithImpact(id, { duration: n, is_milestone: 0 }, 'Change finish');
      }
      case 'pred': {
        const deps = Doc.parsePred(v); const errs = S.validateLinks(Doc.d.tasks, id, deps); if (errs.length) throw new Error(errs[0]);
        return applyWithImpact(id, { deps }, 'Change predecessors');
      }
      default: return;
    }
  } catch (e) { await ask(e.message, { buttons: ['OK'], type: 'warning' }); }
}
// Before a change moves other tasks, show which ones, like the platform's impact check. It can be switched off.
async function applyWithImpact(id, fields, label) {
  if (App.prefs.impactCheck !== false) {
    let p = null; try { p = S.preview(Doc.d.tasks, Doc.proj(), { [id]: fields }); } catch (e) { p = null; }
    const others = p ? p.impacts.filter((i) => !i.direct) : [];
    if (others.length) {
      const endMoved = p.projectEnd.before !== p.projectEnd.after;
      const r = await dialog({ title: 'Impact check', width: 580, buttons: [{ id: 'ok', label: 'Apply change', primary: true }, { id: 'cancel', label: 'Cancel' }],
        left: '<label class="chk"><input type="checkbox" id="noImpact"> Don\'t show this again</label>',
        body: `<p>This change moves <b>${others.length}</b> other task${others.length === 1 ? '' : 's'}${endMoved ? ` and the project finish from <b>${esc(fdate(p.projectEnd.before))}</b> to <b>${esc(fdate(p.projectEnd.after))}</b>` : ''}.</p>
          <div style="max-height:300px;overflow:auto"><table class="tb"><tr><th>Task</th><th>Finish now</th><th>Finish after</th></tr>${others.slice(0, 200).map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(fdate(i.before && i.before.finish))}</td><td>${esc(fdate(i.after.finish))}</td></tr>`).join('')}</table></div>`,
        onButton: (b, api) => { if ($('#noImpact', api.el).checked) { App.prefs.impactCheck = false; DESK.saveSettings({ impactCheck: false }); } },
      });
      if (r !== 'ok') return false;
    }
  }
  return Doc.update(id, fields, label);
}
function moveActive(dir) {
  const rows = View.rows().map((c) => c.id); const cols = TABLES[UI.table].filter((k) => k !== 'id' && k !== 'ind');
  let i = rows.indexOf(UI.active.id), j = cols.indexOf(UI.active.col); if (j < 0) j = cols.indexOf('name');
  if (dir === 'down') i = Math.min(rows.length, i + 1); else if (dir === 'up') i = Math.max(0, i - 1);
  else if (dir === 'right') j = Math.min(cols.length - 1, j + 1); else if (dir === 'left') j = Math.max(0, j - 1);
  UI.active.col = cols[j];
  if (i >= rows.length) { UI.active.id = 'new'; UI.sel.clear(); renderAll(); return; }
  if (i < 0) i = 0;
  UI.sel = new Set([rows[i]]); UI.anchor = rows[i]; UI.active.id = rows[i]; renderAll();
  const row = $(`#gridBody .grow-row[data-id="${CSS.escape(String(rows[i]))}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
}
