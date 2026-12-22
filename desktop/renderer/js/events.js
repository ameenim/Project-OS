'use strict';
/* Mouse and keyboard: clicks on commands, the sheet, the chart, the board, the splitter and Project's shortcuts. */
function bindGlobal() {
  document.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-cmd]');
    if (c && !c.disabled) {
      const id = c.dataset.cmd;
      if (id === 'open-browse') return openFile();
      if (id === 'file') return openBackstage(Doc.d ? 'info' : 'open');
      if (id === 'open') return Doc.d || App.bs ? openBackstage('open', 'pc') : openFile();
      if (CMD[id]) { if (App.bs && !['sync', 'account', 'switcher', 'undo', 'redo', 'save', 'projectInfo', 'workingTime'].includes(id)) closeBackstage(); return CMD[id](c.dataset.arg); }
    }
    const t = e.target.closest('[data-tab]'); if (t && t.closest('#ribbonTabs')) { App.tab = t.dataset.tab; renderRibbon(); return; }
    // File (backstage)
    const bs = e.target.closest('[data-bs]');
    if (bs) { const k = bs.dataset.bs; if (k === 'back') { closeBackstage(); return renderAll(); } if (k === 'save') { await save(); return; } if (k === 'close') return closeDoc(); App.bs = k; return renderBackstage(); }
    const pl = e.target.closest('[data-place]'); if (pl) { App.bsPlace = pl.dataset.place; if (pl.dataset.place === 'platform' && signedIn() && !App.projects) App.projectsError = null; return renderBackstage(); }
    const rec = e.target.closest('[data-recent]'); if (rec) return openRecent(rec.dataset.recent);
    const cp = e.target.closest('[data-copy]'); if (cp) return openCopyKey(cp.dataset.copy);
    const pj = e.target.closest('[data-proj]'); if (pj) { const p = App.projects.find((x) => String(x.id) === pj.dataset.proj); if (p) return openPlatformProject(p); }
    const sa = e.target.closest('[data-saveas]'); if (sa) return saveAs(sa.dataset.saveas);
    const dc = e.target.closest('[data-delcopy]');
    if (dc) {
      const c2 = (await DESK.copies()).find((x) => x.key === dc.dataset.delcopy); if (!c2) return;
      if (Doc.d && Doc.d.link && Doc.d.link.key === c2.key) return ask('Close the project before removing its offline copy.', { buttons: ['OK'], type: 'info' });
      if (await ask(`Remove the offline copy of "${c2.name}"?`, { detail: c2.pending ? 'It has changes that are NOT on Project OS. They will be lost.' : 'You can download it again from Project OS at any time.', buttons: ['Remove', 'Cancel'], type: 'warning' }) === 0) { await DESK.deleteCopy(c2.key); renderBackstage(); }
      return;
    }
    const act = e.target.closest('[data-bsact]');
    if (act) {
      const a = act.dataset.bsact;
      if (a === 'signin') { if (await signInDialog()) { App.bsPlace = 'platform'; renderBackstage(); } return; }
      if (a === 'signout') return signOut();
      if (a === 'reload') { App.projects = null; App.projectsError = null; return renderBackstage(); }
      if (a === 'importXml') return openFile('xml');
      if (a === 'print') { View.buildPrint({}); return DESK.print(); }
      if (a === 'showFile') return DESK.showFile(App.lastExport);
      if (a === 'discard') {
        if (await ask('Discard the changes that are not synced?', { detail: 'The project goes back to how it was at the last sync. This cannot be undone.', buttons: ['Discard', 'Cancel'], type: 'warning' }) !== 0) return;
        const d = Doc.d; const base = d.link.base.filter((t) => typeof t.id === 'number');
        d.tasks = base.map((t) => cleanTask({ ...t, b_start: (Doc.task(t.id) || {}).b_start, b_end: (Doc.task(t.id) || {}).b_end }));
        d.project.work_days = d.link.base_calendar.work_days; d.project.holidays = d.link.base_calendar.holidays; d.link.pending = false;
        Doc.load(d); await DESK.writeCopy(d.link.key, Doc.toCopy()); toast('Changes discarded'); return renderBackstage();
      }
    }
    // sheet: twisty
    const tw = e.target.closest('[data-tw]');
    if (tw) { const id = Number(tw.dataset.tw); if (UI.collapsed.has(id)) UI.collapsed.delete(id); else UI.collapsed.add(id); return renderAll(); }
  });
  document.addEventListener('change', (e) => {
    const id = e.target.id;
    if (id === 'tableSel') { UI.table = e.target.value; renderAll(); }
    if (id === 'filterSel') { UI.filter = e.target.value; renderAll(); }
    if (id === 'scaleSel') setZoom({ days: 24, weeks: 12, months: 3 }[e.target.value]);
    if (id === 'pdfSize') { App.pdfSize = e.target.value; renderBackstage(); }
    if (id === 'workOffline') setWorkOffline(e.target.checked);
    if (id === 'optImpact') { App.prefs.impactCheck = e.target.checked; DESK.saveSettings({ impactCheck: e.target.checked }); }
    if (id === 'optDays') { App.prefs.defaultDays = e.target.value.split(',').map(Number); DESK.saveSettings({ defaultDays: App.prefs.defaultDays }); }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'zoomRange') setZoom(Number(e.target.value));
    if (e.target.id === 'projFind') { App.projFind = e.target.value; const pos = e.target.selectionStart; renderBackstage().then(() => { const i = $('#projFind'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }); }
  });
  // sheet: select, edit, context menu
  const gb = $('#gridBody');
  gb.addEventListener('mousedown', (e) => {
    if (e.target.closest('.edit') || e.target.closest('[data-tw]')) return;
    const row = e.target.closest('.grow-row'); if (!row) return;
    const col = (e.target.closest('[data-col]') || {}).dataset?.col || 'name';
    if (row.dataset.new) { UI.sel.clear(); UI.active = { id: 'new', col: 'name' }; renderAll(); return; }
    const id = Number(row.dataset.id);
    if (e.button === 2 && UI.sel.has(id)) return;
    UI.active.col = col === 'id' || col === 'ind' ? 'name' : col;
    select(id, { add: e.ctrlKey, range: e.shiftKey });
    $('#grid').focus();
  });
  gb.addEventListener('dblclick', (e) => {
    const row = e.target.closest('.grow-row'); if (!row) return;
    const col = (e.target.closest('[data-col]') || {}).dataset?.col;
    if (row.dataset.new) return startEdit('new', 'name');
    const id = Number(row.dataset.id);
    if (col === 'id' || col === 'ind' || !COLS[col] || !COLS[col].edit || !canEdit()) return taskInfo(id);
    startEdit(id, col);
  });
  gb.addEventListener('contextmenu', (e) => { e.preventDefault(); const row = e.target.closest('.grow-row[data-id]'); if (row) taskMenu(Number(row.dataset.id)); });
  // keep the sheet and the chart scrolled together
  let lock = false;
  gb.addEventListener('scroll', () => { $('#gridHead').scrollLeft = gb.scrollLeft; if (lock) return; lock = true; $('#chartBody').scrollTop = gb.scrollTop; requestAnimationFrame(() => { lock = false; }); });
  $('#chartBody').addEventListener('scroll', () => { $('#chartHead').scrollLeft = $('#chartBody').scrollLeft; if (lock) return; lock = true; gb.scrollTop = $('#chartBody').scrollTop; requestAnimationFrame(() => { lock = false; }); });
  // splitter and column widths
  $('#splitter').addEventListener('pointerdown', (e) => {
    const x0 = e.clientX, w0 = UI.gridWidth; e.target.setPointerCapture(e.pointerId);
    const mv = (ev) => { UI.gridWidth = Math.max(200, Math.min(window.innerWidth - 300, w0 + ev.clientX - x0)); $('#grid').style.width = `${UI.gridWidth}px`; };
    const up = () => { e.target.removeEventListener('pointermove', mv); e.target.removeEventListener('pointerup', up); DESK.saveSettings({ gridWidth: UI.gridWidth }); };
    e.target.addEventListener('pointermove', mv); e.target.addEventListener('pointerup', up);
  });
  $('#gridHead').addEventListener('pointerdown', (e) => {
    const rs = e.target.closest('[data-rs]'); if (!rs) return;
    const k = rs.dataset.rs, x0 = e.clientX, w0 = colW(k); rs.setPointerCapture(e.pointerId);
    const mv = (ev) => { UI.widths[k] = Math.max(24, w0 + ev.clientX - x0); View.renderGrid(); };
    const up = () => { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', up); DESK.saveSettings({ widths: UI.widths }); };
    rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', up);
  });
  bindChart(); bindBoard(); bindKeys();
}
async function setWorkOffline(on) {
  App.info.settings = await DESK.setWorkOffline(on);
  await checkOnline(); if (App.bs) renderBackstage();
  toast(on ? "Working offline. Nothing is sent to Project OS until you turn this off." : "Work Offline is off");
}

async function taskMenu(id) {
  const c = Doc.byId.get(id); if (!c) return;
  const ro = !canEdit(), multi = UI.sel.size > 1;
  const pick = await DESK.contextMenu([
    { id: 'info', label: 'Task Information…', accelerator: 'Shift+F2', enabled: !multi },
    { id: 'notes', label: 'Notes…', enabled: !multi }, { type: 'separator' },
    { id: 'insertTask', label: 'Insert Task', accelerator: 'Insert', enabled: !ro }, { id: 'insertMilestone', label: 'Insert Milestone', enabled: !ro },
    { id: 'delete', label: multi ? 'Delete Tasks' : 'Delete Task', accelerator: 'Delete', enabled: !ro }, { type: 'separator' },
    { id: 'indent', label: 'Indent', accelerator: 'Alt+Shift+Right', enabled: !ro }, { id: 'outdent', label: 'Outdent', accelerator: 'Alt+Shift+Left', enabled: !ro },
    { id: 'link', label: 'Link Tasks', accelerator: 'Ctrl+F2', enabled: !ro && multi }, { id: 'unlink', label: 'Unlink Tasks', accelerator: 'Ctrl+Shift+F2', enabled: !ro }, { type: 'separator' },
    { id: 'pct', label: '% Complete', enabled: !ro && !c.summary, submenu: [0, 25, 50, 75, 100].map((p) => ({ id: `pct:${p}`, label: `${p}%`, checked: !multi && (c.progress || 0) === p })) },
    { id: 'onTrack', label: 'Mark on Track', enabled: !ro }, { id: 'flag', label: c.flag ? 'Unflag' : 'Flag', enabled: !ro },
    { id: 'mode', label: 'Task Mode', enabled: !ro, submenu: [{ id: 'modeAuto', label: 'Auto Schedule', checked: c.mode !== 'manual' }, { id: 'modeManual', label: 'Manually Schedule', checked: c.mode === 'manual' }] },
    ...(isPlatform() ? [{ id: 'linkItems', label: 'Link to Items…', enabled: !ro && !multi }] : []), { type: 'separator' },
    { id: 'scrollTo', label: 'Scroll to Task', accelerator: 'Ctrl+Shift+F5' },
  ]);
  if (!pick) return;
  if (pick.startsWith('pct:')) return CMD.pct(pick.slice(4));
  if (CMD[pick]) CMD[pick]();
}

// ---------- chart: select, open, drag to move or stretch ----------
function bindChart() {
  const cv = $('#chartCanvas');
  cv.addEventListener('pointerdown', (e) => {
    const bar = e.target.closest('[data-bar]'); const rowEl = e.target.closest('.cb-row');
    const id = bar ? Number(bar.dataset.bar) : rowEl ? Number(rowEl.dataset.id) : null;
    if (id == null) return;
    if (!UI.sel.has(id) || e.ctrlKey || e.shiftKey) select(id, { add: e.ctrlKey, range: e.shiftKey });
    const c = Doc.byId.get(id);
    if (!bar || e.button !== 0 || !canEdit() || !c || c.summary) return;
    const resize = !!e.target.closest('[data-h]'); const x0 = e.clientX; let dd = 0;
    const el = cv.querySelector(`[data-bar="${id}"]`); if (!el) return;
    const left0 = parseFloat(el.style.left), w0 = parseFloat(el.style.width) || 0;
    el.setPointerCapture(e.pointerId);
    const mv = (ev) => { dd = Math.round((ev.clientX - x0) / UI.ppd); if (resize) el.style.width = `${Math.max(UI.ppd, w0 + dd * UI.ppd)}px`; else el.style.left = `${left0 + dd * UI.ppd}px`; };
    const up = async () => {
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up);
      if (!dd) return;
      if (resize) { const end = dstr(dnum(c.finish) + dd); const n = Math.max(1, S.countWork(c.start, end < c.start ? c.start : end, S.calendar(Doc.proj()))); if (!(await applyWithImpact(id, { duration: n, is_milestone: 0 }, 'Change duration'))) renderAll(); return; }
      const s = S.nextWork(dstr(dnum(c.start) + dd), S.calendar(Doc.proj()));
      const fields = { start: s };
      if (c.raw.mode !== 'manual' && (c.raw.deps || []).length) { if (await ask('This task is linked, so its start comes from its predecessors.', { detail: 'Make it Manually Scheduled so it stays where you dropped it?', buttons: ['Make manual', 'Cancel'] }) !== 0) return renderAll(); fields.mode = 'manual'; }
      if (!(await applyWithImpact(id, fields, 'Move task'))) renderAll();
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
  cv.addEventListener('dblclick', (e) => { const bar = e.target.closest('[data-bar]'); if (bar) taskInfo(Number(bar.dataset.bar)); });
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); const bar = e.target.closest('[data-bar]') || e.target.closest('.cb-row'); if (bar) taskMenu(Number(bar.dataset.bar || bar.dataset.id)); });
}

// ---------- board: drag a card to another lane ----------
function bindBoard() {
  const b = $('#board');
  b.addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) select(Number(c.dataset.id), { add: e.ctrlKey }); });
  b.addEventListener('dblclick', (e) => { const c = e.target.closest('.card'); if (c) taskInfo(Number(c.dataset.id)); });
  b.addEventListener('dragstart', (e) => { const c = e.target.closest('.card'); if (c) e.dataTransfer.setData('text/plain', c.dataset.id); });
  b.addEventListener('dragover', (e) => { const l = e.target.closest('.bcol'); if (l) { e.preventDefault(); $$('.bcol', b).forEach((x) => x.classList.toggle('drop', x === l)); } });
  b.addEventListener('dragleave', (e) => { if (!b.contains(e.relatedTarget)) $$('.bcol', b).forEach((x) => x.classList.remove('drop')); });
  b.addEventListener('drop', (e) => {
    e.preventDefault(); $$('.bcol', b).forEach((x) => x.classList.remove('drop'));
    const l = e.target.closest('.bcol'); const id = Number(e.dataTransfer.getData('text/plain')); const t = Doc.task(id); if (!l || !t) return;
    const lane = l.dataset.lane; const p = lane === 'todo' ? 0 : lane === 'done' ? 100 : t.progress > 0 && t.progress < 100 ? t.progress : 50;
    if (p !== t.progress) setProgress([id], p);
  });
}

// ---------- keyboard: the Project shortcuts ----------
function bindKeys() {
  document.addEventListener('keydown', (e) => {
    if ($('#layer').children.length) return; // a dialog is open
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (App.bs && k === 'Escape' && Doc.d) { closeBackstage(); renderAll(); return; }
    const inField = e.target.matches('input, textarea, select');
    if (ctrl && !e.shiftKey && k.toLowerCase() === 's') { e.preventDefault(); return save(); }
    if (k === 'F12') { e.preventDefault(); return Doc.d && openBackstage('saveas'); }
    if (ctrl && k.toLowerCase() === 'n') { e.preventDefault(); return newProject(); }
    if (ctrl && k.toLowerCase() === 'o') { e.preventDefault(); return openBackstage('open'); }
    if (ctrl && k.toLowerCase() === 'p') { e.preventDefault(); return Doc.d && openBackstage('print'); }
    if (ctrl && k === 'F1') { e.preventDefault(); $('#ribbon').classList.toggle('collapsed'); return; }
    if (!Doc.d || App.bs || inField) return;
    if (ctrl && k.toLowerCase() === 'z') { e.preventDefault(); return CMD.undo(); }
    if (ctrl && k.toLowerCase() === 'y') { e.preventDefault(); return CMD.redo(); }
    if (ctrl && k.toLowerCase() === 'f') { e.preventDefault(); return findBar(); }
    if (ctrl && k === 'F2') { e.preventDefault(); return e.shiftKey ? CMD.unlink() : CMD.link(); }
    if (e.shiftKey && k === 'F2') { e.preventDefault(); return CMD.info(); }
    if (ctrl && e.shiftKey && k === 'F5') { e.preventDefault(); return CMD.scrollTo(); }
    if (e.altKey && e.shiftKey && k === 'ArrowRight') { e.preventDefault(); return CMD.indent(); }
    if (e.altKey && e.shiftKey && k === 'ArrowLeft') { e.preventDefault(); return CMD.outdent(); }
    if (e.altKey && e.shiftKey && k === 'ArrowUp') { e.preventDefault(); return CMD.moveUp(); }
    if (e.altKey && e.shiftKey && k === 'ArrowDown') { e.preventDefault(); return CMD.moveDown(); }
    if (UI.view === 'board') return;
    if (k === 'Insert') { e.preventDefault(); return canEdit() && CMD.insertTask(); }
    if (k === 'Delete' && UI.sel.size) { e.preventDefault(); return deleteSel(); }
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); if (e.shiftKey && UI.active.id != null && UI.active.id !== 'new') { const rows = View.rows().map((c) => c.id); const i = rows.indexOf(UI.active.id) + (k === 'ArrowDown' ? 1 : -1); if (rows[i] != null) select(rows[i], { range: true }); return; } return moveActive(k === 'ArrowDown' ? 'down' : 'up'); }
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Tab') { e.preventDefault(); return moveActive(k === 'ArrowLeft' || (k === 'Tab' && e.shiftKey) ? 'left' : 'right'); }
    if (k === 'F2' || k === 'Enter') { e.preventDefault(); if (UI.active.id === 'new') return startEdit('new', 'name'); if (UI.active.id != null) return k === 'F2' ? startEdit(UI.active.id, UI.active.col) : moveActive('down'); return; }
    if (k === 'Home' && ctrl) { e.preventDefault(); const f = View.rows()[0]; if (f) select(f.id); return; }
    if (k.length === 1 && !ctrl && !e.altKey && UI.active.id != null && canEdit()) {
      const col = UI.active.id === 'new' ? 'name' : UI.active.col;
      if (COLS[col] && COLS[col].edit === 'text' || COLS[col] && COLS[col].edit === 'res') { e.preventDefault(); return startEdit(UI.active.id, col, k); }
    }
  });
}

// used by the automatic start up check in development (PROJECTOS_SMOKE)
window.__smoke = async () => {
  const out = { engine: !!S, msp: !!MSP };
  const d = Doc.blank({ name: 'Smoke', start: '2027-01-03' }); Doc.load(d);
  const a = Doc.insert(null, { name: 'Design', duration: 5 }); const b = Doc.insert(null, { name: 'Build', duration: 10 });
  Doc.link([a, b]);
  out.tasks = Doc.computed.length; out.buildStart = Doc.byId.get(b).start; out.critical = Doc.computed.filter((c) => c.critical).length;
  out.xml = Doc.toXml().length > 500; out.file = JSON.parse(Doc.toFile()).tasks.length;
  out.rows = $$('#gridBody .grow-row[data-id]').length; out.bars = $$('#chartCanvas [data-bar]').length; out.links = $$('#chartCanvas svg.links path').length;
  out.ribbon = $$('#ribbonBody .rb').length;
  Doc.undo(); out.afterUndo = Doc.computed[1].raw.deps.length;
  out.saved = {};
  for (const kind of ['posx', 'xml', 'csv', 'xlsx', 'pdf']) { await saveAs(kind); out.saved[kind] = true; }
  return out;
};

boot();
