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
  if (App.prefs.cols) UI.cols = App.prefs.cols;
  if (App.prefs.ribbonCollapsed) $('#ribbon').classList.add('collapsed');
  Doc.on((what) => { View.invalidate(); if (what === 'load') { UI.sel.clear(); UI.active = { id: null, col: 'name' }; UI.collapsed.clear(); } renderAll(); });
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
  View.invalidate();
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
      { label: 'Columns', items: [big('columns', 'columns', 'Columns', { title: 'Choose and order the columns of this table' }), { t: 'col', items: [sm('fitCols', 'entire', 'Fit Columns', { title: 'Make every column as wide as its longest text' }), sm('resetCols', 'versions', 'Reset Columns', { title: 'Go back to the standard columns and widths' })] }] },
      { label: 'Zoom', items: [{ t: 'col', items: [{ t: 'sel', id: 'scaleSel', label: 'Timescale', value: UI.ppd >= 14 ? 'days' : UI.ppd >= 5 ? 'weeks' : 'months', options: [['days', 'Days'], ['weeks', 'Weeks'], ['months', 'Months']] }, sm('entire', 'entire', 'Entire Project'), sm('today', 'today', 'Go to Today')] }] },
      { label: 'Split View', items: [big('timeline', 'timeline', 'Timeline', { on: UI.timeline }), { t: 'col', items: [sm('critical', 'critical', 'Critical Tasks', { on: UI.critical })] }] },
    ],
    project: [
      { label: 'Properties', items: [big('projectInfo', 'project', 'Project Information'), big('workingTime', 'calendar', 'Change Working Time')] },
      { label: 'Schedule', items: [big('baseline', 'baseline', 'Set Baseline', { off: ro }), big('versions', 'versions', 'Versions')] },
      { label: 'Status', items: [{ t: 'note', text: statusNote() }] },
    ],
    links: [
      { label: 'Linked Items', items: [big('linkItems', 'link', 'Link to Items', { off: !plat || ro || !one, title: plat ? 'Link the task to deliverables, payments, requirements or risks' : 'Only for Project OS projects' })] },
      { label: 'Project OS items', items: plat ? [{ t: 'note', text: `${(Doc.d.items || []).filter((i) => i.kind === 'deliverable').length} deliverables, ${(Doc.d.items || []).filter((i) => i.kind === 'milestone').length} payments, ${(Doc.d.items || []).filter((i) => i.kind === 'risk').length} risks, ${(Doc.d.items || []).filter((i) => i.kind === 'requirement').length} requirements` }] : [{ t: 'note', text: 'Links to deliverables, payments, requirements and risks are part of Project OS projects. Open one from File, Open.' }] },
    ],
    ai: [
      { label: 'Check', items: [big('check', 'check', 'Schedule Check', { title: 'Score the schedule and list logic, link and overall problems. Works offline.' })] },
      { label: 'Assistant', items: [big('assistant', 'ai', 'Schedule Assistant', { off: !plat || ro || !App.online, title: !plat ? 'Only for Project OS projects' : !App.online ? 'Needs an internet connection' : 'Let the AI fix missing links and logic' })] },
      { label: '', items: [{ t: 'note', text: !plat ? 'The check works on every schedule. The AI assistant works on Project OS projects.' : !App.online ? 'The check works offline. The AI assistant needs internet.' : 'The assistant syncs your changes first, then fixes what it is sure about and suggests the rest. You can undo it.' }] },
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
  const collapsed = $('#ribbon').classList.contains('collapsed'), peek = $('#ribbon').classList.contains('peek');
  $('#ribbonTabs').innerHTML = `<button type="button" class="file" data-cmd="file">File</button>${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${App.tab === k}" class="${peek && App.tab === k ? 'peeking' : ''}" data-tab="${k}" title="${collapsed ? 'Click to show the commands. Double click to keep the ribbon open.' : 'Double click to collapse the ribbon'}">${l}</button>`).join('')}<span class="grow"></span>
    <span class="net ${App.online ? '' : 'off'}"><i></i>${App.online ? 'Online' : 'Working offline'}</span>
    <button type="button" class="rpin" data-cmd="ribbonToggle" title="${collapsed ? 'Always show the ribbon (Ctrl+F1)' : 'Collapse the ribbon (Ctrl+F1)'}">${icon(collapsed ? 'chevd' : 'chevu', 14)}</button>`;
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
  ribbonToggle: () => toggleRibbon(),
  // views
  view: (v) => { UI.view = v; if (v === 'tracking') UI.table = 'tracking'; else if (UI.table === 'tracking') UI.table = 'entry'; renderAll(); },
  timeline: () => { UI.timeline = !UI.timeline; renderAll(); }, critical: () => { UI.critical = !UI.critical; renderAll(); },
  zoomIn: () => setZoom(Math.min(40, Math.round(UI.ppd * 1.4))), zoomOut: () => setZoom(Math.max(2, Math.round(UI.ppd / 1.4))),
  entire: () => { const R = View.range(); setZoom(Math.max(2, Math.min(40, Math.floor(($('#chartBody').clientWidth - 30) / R.days)))); $('#chartBody').scrollLeft = 0; },
  today: () => View.scrollToDate(todayStr()), outlineAll: () => { UI.collapsed.clear(); renderAll(); },
  find: () => findBar(),
  columns: () => columnsDialog(), fitCols: () => fitColumns(), resetCols: () => resetColumns(),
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
  projectInfo: () => projectInfo(), workingTime: () => workingTime(), baseline: () => setBaseline(), versions: () => versions(),
  linkItems: () => linkItems(firstSel()),
  // AI tab: the check works on every schedule; the assistant runs inside it on Project OS projects
  check: () => scheduleCheck(), assistant: () => scheduleCheck({ runAi: true }),
};
function setZoom(p) { UI.ppd = p; App.prefs.ppd = p; DESK.saveSettings({ ppd: p }); const keep = View.R ? $('#chartBody').scrollLeft / (View.R.days * 1) : 0; renderAll(); if (keep) $('#chartBody').scrollLeft = keep * (View.R.days); }
const firstSel = () => selOrdered()[0] ?? null;
const selOrdered = () => Doc.computed.filter((c) => UI.sel.has(c.id)).map((c) => c.id);
// Selecting only repaints the selection marks and the ribbon. The rows stay the same elements, so a double click
// always reaches the row it started on.
function select(id, { add = false, range = false } = {}) {
  if (range && UI.anchor != null) {
    const rows = View.rows().map((c) => c.id); const a = rows.indexOf(UI.anchor), b = rows.indexOf(id);
    if (a >= 0 && b >= 0) { if (!add) UI.sel.clear(); rows.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => UI.sel.add(x)); }
  } else if (add) { if (UI.sel.has(id)) UI.sel.delete(id); else UI.sel.add(id); UI.anchor = id; } else { UI.sel = new Set([id]); UI.anchor = id; }
  UI.active.id = id;
  View.paintSelection(); if (Doc.d) renderRibbon();
  const row = $(`#gridBody .grow-row[data-id="${CSS.escape(String(id))}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
}
function toggleRibbon(force) {
  const r = $('#ribbon'); const on = force ?? !r.classList.contains('collapsed');
  r.classList.toggle('collapsed', on); r.classList.remove('peek');
  App.prefs.ribbonCollapsed = on; DESK.saveSettings({ ribbonCollapsed: on });
  renderRibbon();
}
const unpeek = () => { const r = $('#ribbon'); if (r.classList.contains('peek')) { r.classList.remove('peek'); renderRibbon(); } };

// ---------- delete, with a warning when links or linked items go too ----------
async function deleteSel() {
  const ids = selOrdered(); if (!ids.length || !canEdit()) return;
  const d = Doc.d; const kill = new Set();
  const addK = (id) => { kill.add(id); for (const t of d.tasks) if (t.parent_id === id) addK(t.id); };
  ids.forEach(addK);
  const name = (id) => { const c = Doc.byId.get(id); return c ? `${c.row}  ${c.name}` : '?'; };
  const preds = [], succs = [];
  for (const t of d.tasks) {
    if (kill.has(t.id)) { for (const x of t.deps || []) if (!kill.has(x.id)) preds.push({ pred: x.id, task: t.id, type: x.type || 'FS' }); }
    else for (const x of t.deps || []) if (kill.has(x.id)) succs.push({ succ: t.id, task: x.id, type: x.type || 'FS' });
  }
  const kids = kill.size - ids.length;
  const items = isPlatform() ? [...kill].reduce((n, id) => { const t = Doc.task(id); return n + (t.deliverable_id ? 1 : 0) + (t.links || []).length; }, 0) : 0;
  const one = ids.length === 1 ? Doc.task(ids[0]).name : null;
  // a single plain task goes at once, like Project; Ctrl+Z brings it back
  if (!preds.length && !succs.length && !kids && !items && ids.length === 1) { await removeAndSelect(ids, false); toast(`Deleted "${one}". Press Ctrl+Z to bring it back.`); return; }
  // what the finish would be without them, with and without keeping the chain
  const finishOf = (tasks) => { try { return S.schedule(tasks, Doc.proj()).filter((c) => !c.summary).reduce((m, c) => (c.finish && (!m || c.finish > m) ? c.finish : m), null); } catch (e) { return null; } };
  const before = finishOf(d.tasks);
  const afterNo = finishOf(Doc.withoutTasks(kill, false)), afterKeep = finishOf(Doc.withoutTasks(kill, true));
  const canBridge = preds.length > 0 && succs.length > 0;
  const lists = `${preds.length ? `<div class="small muted">Waits for</div><div class="linklist">${preds.map((x) => `<div>${icon('link', 13)}<span>${esc(name(x.pred))}</span><span class="chip">${x.type}</span></div>`).join('')}</div>` : ''}
    ${succs.length ? `<div class="small muted">These tasks wait for it and lose that link</div><div class="linklist">${succs.map((x) => `<div>${icon('link', 13)}<span>${esc(name(x.succ))}</span><span class="chip">${x.type}</span></div>`).join('')}</div>` : ''}`;
  const finishNote = (after) => (before && after && after !== before ? `The project finish moves from <b>${esc(fdate(before))}</b> to <b>${esc(fdate(after))}</b>.` : 'The project finish does not change.');
  const r = await dialog({ title: one ? 'Delete task' : `Delete ${ids.length} tasks`, width: 560,
    buttons: [{ id: 'ok', label: 'Delete', danger: true }, { id: 'cancel', label: 'Cancel', primary: true }],
    body: `<p style="margin-top:0">${one ? `Delete <b>${esc(one)}</b>?` : `Delete the <b>${ids.length}</b> selected tasks?`}</p>
      ${preds.length || succs.length ? `<div class="note">${icon('risk', 18)}<div>${one ? 'This task is' : 'These tasks are'} linked to <b>${preds.length + succs.length}</b> other task${preds.length + succs.length === 1 ? '' : 's'}. Deleting removes ${preds.length + succs.length === 1 ? 'that link' : 'those links'}${succs.length ? ', so the tasks that follow no longer wait for it and can move earlier' : ''}.</div></div>${lists}` : ''}
      ${kids ? `<div class="note info">${icon('summary', 18)}<div>${kids} subtask${kids === 1 ? ' is' : 's are'} deleted with ${one ? 'it' : 'them'}.</div></div>` : ''}
      ${items ? `<div class="note info">${icon('deliver', 18)}<div>${items} link${items === 1 ? '' : 's'} to deliverables, payments, requirements or risks ${items === 1 ? 'is' : 'are'} removed. The items stay on Project OS.</div></div>` : ''}
      ${canBridge ? `<label class="chk" style="margin-top:10px"><input type="checkbox" id="delBridge" checked> Keep the chain: link the tasks it waits for to the tasks that wait for it</label>` : ''}
      <p class="small muted" id="delFinish">${finishNote(canBridge ? afterKeep : afterNo)}</p><p class="small muted">You can undo this with Ctrl+Z.</p>`,
    onOpen: (api) => { const b = api.$('#delBridge'); if (b) b.onchange = () => { api.$('#delFinish').innerHTML = finishNote(b.checked ? afterKeep : afterNo); }; },
    onButton: (b, api) => (b === 'ok' ? { bridge: !!(api.$('#delBridge') && api.$('#delBridge').checked) } : undefined) });
  if (!r) return;
  await removeAndSelect(ids, r.bridge);
}
async function removeAndSelect(ids, bridge) {
  const rows = View.rows().map((c) => c.id); const nextIdx = rows.indexOf(ids[ids.length - 1]) + 1;
  Doc.remove(ids, { bridge });
  const next = rows.slice(nextIdx).find((x) => Doc.byId.has(x));
  UI.sel = new Set(next != null ? [next] : []); UI.active.id = next ?? null; View.paintSelection(); renderRibbon();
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

// ---------- insert a task between two rows (the + on the row line, like the web schedule) ----------
function insertBetween(prevId, nextId) {
  if (!canEdit()) return;
  const prev = prevId != null ? Doc.task(prevId) : null;
  const id = nextId != null ? Doc.insert(nextId) : Doc.insert(null, { parent_id: prev ? prev.parent_id : null });
  if (id == null) return;
  UI.sel = new Set([id]); UI.anchor = id; UI.active = { id, col: 'name' }; View.paintSelection(); renderRibbon();
  startEdit(id, 'name');
}

// ======================================================================
// editing in the sheet: text, numbers with arrows, dates with a calendar
// ======================================================================
function startEdit(id, col, initial, { calendar = false } = {}) {
  if (!canEdit()) return;
  const isNew = id === 'new';
  const c = isNew ? null : Doc.byId.get(id); if (!isNew && !c) return;
  const def = COLS[col]; if (!def || !def.edit) return;
  if (!isNew && c.summary && ['dur', 'start', 'finish', 'pct'].includes(col)) return toast('A summary task takes its dates and progress from its subtasks');
  if (isNew && col !== 'name') col = 'name';
  if (def.edit === 'mode') { if (!isNew) Doc.update(id, { mode: c.mode === 'manual' ? 'auto' : 'manual' }, 'Change task mode'); return; }
  const rowEl = isNew ? $('#gridBody .grow-row[data-new]') : $(`#gridBody .grow-row[data-id="${CSS.escape(String(id))}"]`);
  const cell = rowEl && $(`[data-col="${col}"]`, rowEl); if (!cell) return;
  cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (isNew) rowEl.classList.add('typing');
  const val = isNew ? '' : { name: c.name, dur: String(c.is_milestone ? 0 : c.duration || 0), start: fdate(c.start), finish: fdate(c.finish), pred: Doc.predText(c.raw), pct: String(c.progress || 0), res: c.assignee || '', jira: c.jira_key || '', notes: c.notes || '' }[col] ?? '';
  const kind = COLS[col].edit;
  let box = null, inp;
  if (kind === 'number' || kind === 'date') {
    box = document.createElement('div'); box.className = 'editbox';
    box.innerHTML = `<input type="text" spellcheck="false">${kind === 'number' ? `<div class="spin"><button type="button" data-step="1" tabindex="-1" title="Up">${icon('chevu', 10)}</button><button type="button" data-step="-1" tabindex="-1" title="Down">${icon('chevd', 10)}</button></div>` : `<button type="button" class="cal" tabindex="-1" title="Pick a date (Alt+Down)">${icon('cal', 13)}</button>`}`;
    inp = box.querySelector('input'); cell.appendChild(box);
    box.addEventListener('mousedown', (e) => { if (e.target !== inp) e.preventDefault(); });
  } else {
    inp = document.createElement('input'); inp.className = 'edit'; inp.type = 'text'; inp.spellcheck = col === 'name' || col === 'notes'; cell.appendChild(inp);
  }
  inp.value = initial != null ? initial : val;
  if (col === 'res') { inp.setAttribute('list', 'resList'); let dl = $('#resList'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'resList'; document.body.appendChild(dl); } dl.innerHTML = [...new Set([...(Doc.d.resources || []), ...Doc.d.tasks.map((t) => t.assignee).filter(Boolean)])].map((r) => `<option value="${esc(r)}">`).join(''); }
  inp.focus(); if (initial == null) inp.select(); else inp.setSelectionRange(inp.value.length, inp.value.length);
  let done = false;
  const finish = async (commit, move) => {
    if (done) return; done = true; Pop.close();
    const v = inp.value; (box || inp).remove(); if (isNew && rowEl) rowEl.classList.remove('typing');
    if (commit && v !== val) await commitCell(id, col, v);
    if (move) moveActive(move);
    $('#grid').focus();
  };
  // numbers: arrows, the mouse wheel and the small up and down buttons change them by one (by 5 for % complete)
  const step = (dir) => {
    if (col === 'dur') { const n = parseDuration(inp.value); inp.value = String(Math.max(0, (n == null ? 0 : n) + dir)); }
    else { const n = Number(String(inp.value).replace('%', '')) || 0; inp.value = String(Math.max(0, Math.min(100, Math.round((n + dir * 5) / 5) * 5))); }
    inp.select();
  };
  const cal = () => openCalendar(box, inp.value, (v) => { inp.value = fdate(v); finish(true); });
  if (box) box.addEventListener('click', (e) => { const s = e.target.closest('[data-step]'); if (s) step(Number(s.dataset.step)); if (e.target.closest('.cal')) { if (Pop.el) Pop.close(); else cal(); } });
  if (kind === 'number') inp.addEventListener('wheel', (e) => { e.preventDefault(); step(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (kind === 'number' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); return step(e.key === 'ArrowUp' ? 1 : -1); }
    if (kind === 'date' && e.altKey && e.key === 'ArrowDown') { e.preventDefault(); return Pop.el ? Pop.close() : cal(); }
    if (e.key === 'Enter') { e.preventDefault(); finish(true, 'down'); }
    else if (e.key === 'Tab') { e.preventDefault(); finish(true, e.shiftKey ? 'left' : 'right'); }
    else if (e.key === 'Escape') { e.preventDefault(); if (Pop.el) return Pop.close(); finish(false); }
  });
  inp.addEventListener('blur', () => { setTimeout(() => { if (!done && document.activeElement !== inp) finish(true); }, 0); });
  if (kind === 'date' && calendar) cal();
}
async function commitCell(id, col, v) {
  try {
    if (id === 'new') {
      if (col !== 'name' || !v.trim()) return;
      const nid = Doc.insert(null, { name: v.trim() }); UI.sel = new Set([nid]); UI.active = { id: nid, col: 'name' }; View.paintSelection(); renderRibbon(); return;
    }
    const c = Doc.byId.get(id); const t = c.raw;
    switch (col) {
      case 'name': if (!v.trim()) throw new Error('A task needs a name'); return Doc.update(id, { name: v.trim().slice(0, 300) }, 'Rename task');
      case 'res': return Doc.update(id, { assignee: v.trim() || null }, 'Assign resource');
      case 'jira': return Doc.update(id, { jira_key: v.trim().toUpperCase() || null }, 'Jira key');
      case 'notes': return Doc.update(id, { notes: v.trim() || null }, 'Notes');
      case 'pct': { const p = Number(String(v).replace('%', '')); if (!Number.isFinite(p) || p < 0 || p > 100) throw new Error('% Complete is a number from 0 to 100'); return setProgress([id], Math.round(p)); }
      case 'dur': {
        const n = parseDuration(v); if (n == null) throw new Error('Enter a duration like 5, 5d, 2w or 1mo');
        if (n === (c.is_milestone ? 0 : c.duration)) return;
        return applyWithImpact(id, n === 0 ? { duration: 0, is_milestone: 1 } : { duration: n, is_milestone: 0 }, 'Change duration');
      }
      case 'start': {
        const s = parseDate(v); if (!s) throw new Error('Enter a date, for example 12 Oct 2026, or pick one from the calendar');
        if (s === c.start) return;
        const fields = { start: s };
        if (t.mode !== 'manual' && (t.deps || []).length) { const r = await ask('This task is linked to its predecessors, so its start comes from them.', { detail: 'Switch it to Manually Scheduled to keep the date you picked?', buttons: ['Make manual and keep the date', 'Cancel'] }); if (r !== 0) return; fields.mode = 'manual'; }
        return applyWithImpact(id, fields, 'Change start');
      }
      case 'finish': {
        const f = parseDate(v); if (!f) throw new Error('Enter a date, for example 12 Oct 2026, or pick one from the calendar'); if (f < c.start) throw new Error('The finish cannot be before the start');
        if (f === c.finish) return;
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
      const r = await dialog({ title: 'Impact check', width: 600, buttons: [{ id: 'ok', label: 'Apply change', primary: true }, { id: 'cancel', label: 'Cancel' }],
        left: '<label class="chk"><input type="checkbox" id="noImpact"> Don\'t show this again</label>',
        body: `<p style="margin-top:0">This change moves <b>${others.length}</b> other task${others.length === 1 ? '' : 's'}${endMoved ? ` and the project finish from <b>${esc(fdate(p.projectEnd.before))}</b> to <b>${esc(fdate(p.projectEnd.after))}</b>` : ''}.</p>
          <div style="max-height:300px;overflow:auto"><table class="tb"><tr><th>Task</th><th>Finish now</th><th>Finish after</th></tr>${others.slice(0, 200).map((i) => `<tr><td>${esc(i.name)}</td><td class="tnum">${esc(fdate(i.before && i.before.finish))}</td><td class="tnum">${esc(fdate(i.after.finish))}</td></tr>`).join('')}</table></div>`,
        onButton: (b, api) => { if ($('#noImpact', api.el).checked) { App.prefs.impactCheck = false; DESK.saveSettings({ impactCheck: false }); } },
      });
      if (r !== 'ok') return false;
    }
  }
  return Doc.update(id, fields, label);
}
function moveActive(dir) {
  const rows = View.rows().map((c) => c.id); const cols = tableCols().filter((k) => k !== 'id' && k !== 'ind');
  let i = rows.indexOf(UI.active.id), j = cols.indexOf(UI.active.col); if (j < 0) j = cols.indexOf('name');
  if (UI.active.id === 'new') i = rows.length;
  if (dir === 'down') i = Math.min(rows.length, i + 1); else if (dir === 'up') i = Math.max(0, i - 1);
  else if (dir === 'right') j = Math.min(cols.length - 1, j + 1); else if (dir === 'left') j = Math.max(0, j - 1);
  UI.active.col = cols[j];
  if (i >= rows.length) { if (!canEdit()) i = rows.length - 1; else { UI.active.id = 'new'; UI.sel.clear(); View.paintSelection(); renderRibbon(); const g = $('#gridBody .grow-row[data-new]'); if (g) g.scrollIntoView({ block: 'nearest' }); return; } }
  if (i < 0) i = 0;
  if (rows[i] == null) return;
  select(rows[i]);
  const cell = $(`#gridBody .grow-row[data-id="${CSS.escape(String(rows[i]))}"] [data-col="${UI.active.col}"]`); if (cell) cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ======================================================================
// columns: choose, order, fit and reset, per table (saved on this computer)
// ======================================================================
function saveCols() { App.prefs.cols = UI.cols; DESK.saveSettings({ cols: UI.cols, widths: UI.widths }); }
function setCols(list) { UI.cols[UI.table] = ['id', ...list.filter((k) => k !== 'id' && COLS[k])]; saveCols(); renderAll(); }
function moveColumn(k, beforeK) {
  const cols = tableCols().filter((x) => x !== k); const at = beforeK ? cols.indexOf(beforeK) : cols.length;
  cols.splice(at < 1 ? 1 : at, 0, k); setCols(cols);
}
async function columnsDialog() {
  let cur = tableCols().filter((k) => k !== 'id');
  const all = Object.keys(COLS).filter((k) => k !== 'id');
  const list = () => [...cur, ...all.filter((k) => !cur.includes(k))].map((k) => `<div class="chk-row" data-k="${k}" style="padding:4px 8px"><label class="chk grow" style="margin:0"><input type="checkbox" ${cur.includes(k) ? 'checked' : ''} ${k === 'name' ? 'disabled' : ''}> ${esc(COLS[k].label)}</label>${cur.includes(k) ? `<button type="button" class="btn sm ghost" data-up="${k}" title="Move up">${icon('chevu', 12)}</button><button type="button" class="btn sm ghost" data-dn="${k}" title="Move down">${icon('chevd', 12)}</button>` : ''}</div>`).join('');
  const r = await dialog({ title: `Columns: ${({ entry: 'Entry', tracking: 'Tracking', wbs: 'WBS' })[UI.table]} table`, width: 420,
    left: '<button type="button" class="btn" id="colReset">Reset</button>',
    body: `<p class="small muted" style="margin-top:0">Tick the columns to show and put them in order. You can also drag a column heading to move it.</p><div class="chk-grp" id="colList" style="max-height:360px;overflow:auto">${list()}</div>`,
    onOpen: (api) => api.el.addEventListener('click', (e) => {
      const up = e.target.closest('[data-up]'), dn = e.target.closest('[data-dn]');
      if (up || dn) { const k = (up || dn).dataset[up ? 'up' : 'dn']; const i = cur.indexOf(k), j = i + (up ? -1 : 1); if (j >= 0 && j < cur.length) { [cur[i], cur[j]] = [cur[j], cur[i]]; api.$('#colList').innerHTML = list(); } return; }
      if (e.target.id === 'colReset') { cur = (TABLES[UI.table] || TABLES.entry).filter((k) => k !== 'id'); api.$('#colList').innerHTML = list(); return; }
      const cb = e.target.closest('input[type=checkbox]'); if (cb) { const k = cb.closest('[data-k]').dataset.k; cur = cb.checked ? [...cur, k] : cur.filter((x) => x !== k); api.$('#colList').innerHTML = list(); }
    }),
    onButton: (b) => (b === 'ok' ? { cols: cur } : undefined) });
  if (r) setCols(r.cols);
}
function fitColumns(only) {
  const ctx = document.createElement('canvas').getContext('2d'); ctx.font = `500 12px ${getComputedStyle(document.body).fontFamily}`;
  const w = (s) => ctx.measureText(String(s || '')).width;
  const rows = View.rows().slice(0, 3000);
  for (const k of only ? [only] : tableCols()) {
    if (COLS[k].icon || k === 'id') continue;
    let m = w(COLS[k].label) + 18;
    for (const c of rows) {
      const text = { name: c.name, wbs: c.wbs, dur: fdur(c), start: fdate(c.start), finish: fdate(c.finish), pred: Doc.predText(c.raw), succ: View.succText(c.id), pct: `${c.progress || 0}%`, res: c.assignee, jira: c.jira_key, bstart: fdate(c.raw.b_start), bfinish: fdate(c.raw.b_end), fvar: '-000 days', crit: 'Yes', notes: (c.notes || '').slice(0, 60) }[k];
      m = Math.max(m, w(text) + (k === 'name' ? c.level * 16 + 36 : ['start', 'finish'].includes(k) ? 34 : 16));
    }
    UI.widths[k] = Math.round(Math.max(40, Math.min(k === 'name' ? 520 : 320, m)));
  }
  saveCols(); renderAll();
}
function resetColumns() { delete UI.cols[UI.table]; UI.widths = {}; saveCols(); renderAll(); toast('Columns are back to the standard layout'); }
