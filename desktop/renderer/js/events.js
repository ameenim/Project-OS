'use strict';
/* Mouse and keyboard: commands, the ribbon, the sheet (select, edit, insert, drag rows and columns), the chart, the
   board, the splitter and Project's shortcuts. */
function bindGlobal() {
  document.addEventListener('mousedown', (e) => {
    // a collapsed ribbon that was opened from a tab closes when you work somewhere else
    if (!e.target.closest('#ribbon')) unpeek();
  }, true);
  document.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-cmd]');
    if (c && !c.disabled) {
      const id = c.dataset.cmd;
      if (c.closest('#ribbonBody')) unpeek();
      if (id === 'open-browse') return openFile();
      if (id === 'file') return openBackstage(Doc.d ? 'info' : 'open');
      if (id === 'open') return Doc.d || App.bs ? openBackstage('open', 'pc') : openFile();
      if (CMD[id]) { if (App.bs && !['sync', 'account', 'switcher', 'undo', 'redo', 'save', 'projectInfo', 'workingTime'].includes(id)) closeBackstage(); return CMD[id](c.dataset.arg); }
    }
    const t = e.target.closest('[data-tab]');
    if (t && t.closest('#ribbonTabs')) {
      const r = $('#ribbon');
      if (r.classList.contains('collapsed')) { const same = App.tab === t.dataset.tab && r.classList.contains('peek'); App.tab = t.dataset.tab; r.classList.toggle('peek', !same); }
      else App.tab = t.dataset.tab;
      renderRibbon(); return;
    }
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
        const d = Doc.d; const base = d.link.base.filter((t2) => typeof t2.id === 'number');
        d.tasks = base.map((t2) => cleanTask({ ...t2, b_start: (Doc.task(t2.id) || {}).b_start, b_end: (Doc.task(t2.id) || {}).b_end }));
        d.project.work_days = d.link.base_calendar.work_days; d.project.holidays = d.link.base_calendar.holidays; d.link.pending = false;
        Doc.load(d); await DESK.writeCopy(d.link.key, Doc.toCopy()); toast('Changes discarded'); return renderBackstage();
      }
    }
    // sheet: twisty
    const tw = e.target.closest('[data-tw]');
    if (tw) { const id = Number(tw.dataset.tw); if (UI.collapsed.has(id)) UI.collapsed.delete(id); else UI.collapsed.add(id); return renderAll(); }
    // sheet header: Add New Column
    const ac = e.target.closest('[data-addcol]'); if (ac) return addColumnMenu(null);
  });
  // a double click on a ribbon tab keeps the ribbon open or collapses it, like Office
  $('#ribbonTabs').addEventListener('dblclick', (e) => { if (e.target.closest('[data-tab]')) toggleRibbon(); });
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
  bindSheet(); bindHeader(); bindChart(); bindBoard(); bindKeys();
  // splitter
  $('#splitter').addEventListener('pointerdown', (e) => {
    const x0 = e.clientX, w0 = UI.gridWidth; e.target.setPointerCapture(e.pointerId);
    const mv = (ev) => { UI.gridWidth = Math.max(200, Math.min(window.innerWidth - 300, w0 + ev.clientX - x0)); $('#grid').style.width = `${UI.gridWidth}px`; };
    const up = () => { e.target.removeEventListener('pointermove', mv); e.target.removeEventListener('pointerup', up); DESK.saveSettings({ gridWidth: UI.gridWidth }); renderAll(); };
    e.target.addEventListener('pointermove', mv); e.target.addEventListener('pointerup', up);
  });
}
async function setWorkOffline(on) {
  App.info.settings = await DESK.setWorkOffline(on);
  await checkOnline(); if (App.bs) renderBackstage();
  toast(on ? 'Working offline. Nothing is sent to Project OS until you turn this off.' : 'Work Offline is off');
}

// ======================================================================
// the sheet
// ======================================================================
// what a double click on a cell does: open Task Information, or edit the value in place
const DBL_EDIT = { dur: 1, pct: 1, start: 1, finish: 1, pred: 1, res: 1, jira: 1, notes: 1, mode: 1 };
function bindSheet() {
  const gb = $('#gridBody');
  let slow = null; // a second, slow click on the active name cell starts editing it, like Excel and Project
  gb.addEventListener('mousedown', (e) => {
    if (e.target.closest('.edit, .editbox') || e.target.closest('[data-tw]')) return;
    const row = e.target.closest('.grow-row'); if (!row) return;
    const col = (e.target.closest('[data-col]') || {}).dataset?.col || 'name';
    clearTimeout(slow);
    if (row.dataset.new) {
      UI.sel.clear(); UI.active = { id: 'new', col: 'name' }; View.paintSelection(); renderRibbon();
      if (e.detail >= 2 || e.button === 0) setTimeout(() => startEdit('new', 'name'), 0);
      e.preventDefault(); return;
    }
    const id = Number(row.dataset.id);
    if (e.button === 2) { if (!UI.sel.has(id)) select(id); return; }
    if (e.button !== 0) return;
    // the calendar button in a date cell
    if (e.target.closest('[data-calcell]')) { e.preventDefault(); UI.active.col = col; select(id); return startEdit(id, col, null, { calendar: true }); }
    if (e.detail >= 2) { e.preventDefault(); return cellDouble(id, col); }
    const wasActive = UI.active.id === id && UI.active.col === col && UI.sel.size === 1;
    UI.active.col = col === 'id' || col === 'ind' ? 'name' : col;
    if (col === 'id' && !e.ctrlKey && !e.shiftKey && canEdit()) rowDrag(e, id);
    select(id, { add: e.ctrlKey, range: e.shiftKey });
    $('#grid').focus({ preventScroll: true });
    e.preventDefault();
    if (wasActive && !e.ctrlKey && !e.shiftKey && COLS[col] && COLS[col].edit && COLS[col].edit !== 'mode') slow = setTimeout(() => startEdit(id, col), 520);
  });
  gb.addEventListener('contextmenu', (e) => { e.preventDefault(); const row = e.target.closest('.grow-row[data-id]'); if (row) taskMenu(Number(row.dataset.id)); });
  // keep the sheet, its header and the chart scrolled together
  let lock = false;
  gb.addEventListener('scroll', () => { View.syncHeads(); hideIns(); if (lock) return; lock = true; $('#chartBody').scrollTop = gb.scrollTop; requestAnimationFrame(() => { lock = false; }); });
  $('#chartBody').addEventListener('scroll', () => { View.syncHeads(); if (lock) return; lock = true; gb.scrollTop = $('#chartBody').scrollTop; requestAnimationFrame(() => { lock = false; }); });
  // the + on the line between two rows inserts a task there, like the web schedule
  const ins = $('#insLine'); let at = -1;
  ins.querySelector('button').innerHTML = icon('plus', 12);
  gb.addEventListener('pointermove', (e) => {
    if (!canEdit() || UI.dragging || e.buttons) return hideIns();
    const r = gb.getBoundingClientRect(); const y = e.clientY - r.top + gb.scrollTop; const x = e.clientX - r.left;
    const n = View.rows().length; const idx = Math.round(y / ROW);
    if (x > 260 || idx < 1 || idx > n || Math.abs(y - idx * ROW) > 6) { if (!e.target.closest('.ins')) hideIns(); return; }
    at = idx; ins.hidden = false; ins.style.top = `${$('#gridHead').offsetHeight + idx * ROW - gb.scrollTop}px`;
  });
  gb.addEventListener('pointerleave', (e) => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.ins')) hideIns(); });
  ins.addEventListener('pointerleave', hideIns);
  ins.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); const rows = View.rows(); hideIns(); insertBetween((rows[at - 1] || {}).id ?? null, (rows[at] || {}).id ?? null); });
}
function hideIns() { const i = $('#insLine'); if (i) i.hidden = true; }
function cellDouble(id, col) {
  const c = Doc.byId.get(id); if (!c) return;
  if (canEdit() && DBL_EDIT[col] && COLS[col] && COLS[col].edit && !(c.summary && ['dur', 'start', 'finish', 'pct'].includes(col))) { UI.active.col = col; View.paintSelection(); return startEdit(id, col, null, { calendar: col === 'start' || col === 'finish' }); }
  taskInfo(id);
}
// drag a task by its ID cell to another place in the outline
function rowDrag(e, id) {
  const gb = $('#gridBody'); const y0 = e.clientY; let on = false, mark = null, target = null;
  const rows = () => View.rows();
  const mv = (ev) => {
    if (!on && Math.abs(ev.clientY - y0) < 5) return;
    if (!on) { on = true; UI.dragging = true; hideIns(); const el = $(`#gridBody .grow-row[data-id="${id}"]`); if (el) el.classList.add('dragging'); mark = document.createElement('div'); mark.className = 'droprow'; gb.firstElementChild.appendChild(mark); }
    const r = gb.getBoundingClientRect(); const y = ev.clientY - r.top + gb.scrollTop;
    const list = rows(); const i = Math.max(0, Math.min(list.length, Math.round(y / ROW)));
    target = i; mark.style.top = `${i * ROW - 1}px`;
    if (ev.clientY < r.top + 20) gb.scrollTop -= 12; else if (ev.clientY > r.bottom - 20) gb.scrollTop += 12;
  };
  const up = () => {
    document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
    UI.dragging = false; if (mark) mark.remove(); $$('.grow-row.dragging').forEach((x) => x.classList.remove('dragging'));
    if (!on || target == null) return;
    const list = rows(); const before = list[target] ? list[target].id : null;
    if (before === id) return;
    const r = Doc.moveBefore(id, before);
    if (r && r.error) toast(r.error, 'bad'); else if (r) select(id);
  };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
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

// ======================================================================
// the sheet header: drag to move a column, right click for the column menu, double click an edge to fit
// ======================================================================
function bindHeader() {
  const gh = $('#gridHead');
  gh.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const rs = e.target.closest('[data-rs]');
    if (rs) {
      if (e.detail >= 2) { fitColumns(rs.dataset.rs); return; }
      const k = rs.dataset.rs, x0 = e.clientX, w0 = colW(k); rs.setPointerCapture(e.pointerId);
      const mv = (ev) => { UI.widths[k] = Math.max(24, w0 + ev.clientX - x0); View.renderGrid(); };
      const up = () => { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', up); saveCols(); renderAll(); };
      rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', up);
      return;
    }
    const h = e.target.closest('[data-hcol]'); if (!h || COLS[h.dataset.hcol].fixed) return;
    const k = h.dataset.hcol, x0 = e.clientX; let on = false, ghost = null, mark = null, before;
    const heads = () => $$('#gh [data-hcol]').filter((x) => x.dataset.hcol !== 'id');
    const mv = (ev) => {
      if (!on && Math.abs(ev.clientX - x0) < 6) return;
      if (!on) { on = true; h.classList.add('dragging'); ghost = document.createElement('div'); ghost.className = 'colghost'; ghost.textContent = COLS[k].label; document.body.appendChild(ghost); mark = document.createElement('div'); mark.className = 'colmark'; gh.appendChild(mark); }
      ghost.style.left = `${ev.clientX + 10}px`; ghost.style.top = `${ev.clientY + 12}px`;
      const ghr = gh.getBoundingClientRect(); let x = null; before = undefined;
      for (const el of heads()) { const r = el.getBoundingClientRect(); if (ev.clientX < r.left + r.width / 2) { x = r.left; before = el.dataset.hcol; break; } }
      if (before === undefined) { const last = heads().pop(); x = last ? last.getBoundingClientRect().right : ghr.left; before = null; }
      mark.style.left = `${x - ghr.left}px`;
    };
    const up = () => {
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
      if (ghost) ghost.remove(); if (mark) mark.remove(); h.classList.remove('dragging');
      if (on && before !== k) moveColumn(k, before);
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
  });
  gh.addEventListener('contextmenu', async (e) => {
    e.preventDefault();
    const h = e.target.closest('[data-hcol]'); const k = h ? h.dataset.hcol : null;
    const hidden = Object.keys(COLS).filter((x) => !tableCols().includes(x));
    const pick = await DESK.contextMenu([
      { id: 'insert', label: 'Insert Column', enabled: hidden.length > 0, submenu: hidden.map((x) => ({ id: `ins:${x}`, label: COLS[x].label })) },
      { id: 'hide', label: 'Hide Column', enabled: !!k && k !== 'id' && k !== 'name' },
      { type: 'separator' },
      { id: 'fit', label: 'Fit Column', enabled: !!k && !COLS[k].icon && k !== 'id' }, { id: 'fitAll', label: 'Fit All Columns' },
      { id: 'columns', label: 'Columns…' }, { id: 'reset', label: 'Reset Columns' },
    ]);
    if (!pick) return;
    if (pick.startsWith('ins:')) { const cols = tableCols(); const at = k && k !== 'id' ? cols.indexOf(k) : cols.length; cols.splice(at, 0, pick.slice(4)); return setCols(cols); }
    if (pick === 'hide') return setCols(tableCols().filter((x) => x !== k));
    if (pick === 'fit') return fitColumns(k);
    if (pick === 'fitAll') return fitColumns();
    if (pick === 'columns') return columnsDialog();
    if (pick === 'reset') return resetColumns();
  });
}
async function addColumnMenu() {
  const hidden = Object.keys(COLS).filter((x) => !tableCols().includes(x));
  if (!hidden.length) return toast('Every column is already shown');
  const pick = await DESK.contextMenu(hidden.map((x) => ({ id: x, label: COLS[x].label })));
  if (pick) setCols([...tableCols(), pick]);
}

// ======================================================================
// chart: select, open, drag to move or stretch, drag from the round handle to link, double click a link to change it
// ======================================================================
function bindChart() {
  const cv = $('#chartCanvas');
  cv.addEventListener('pointerdown', (e) => {
    const bar = e.target.closest('[data-bar]'); const rowEl = e.target.closest('.cb-row');
    const id = bar ? Number(bar.dataset.bar) : rowEl ? Number(rowEl.dataset.id) : null;
    if (id == null) return;
    if (e.button === 0 && e.detail >= 2 && bar) return taskInfo(id);
    if (!UI.sel.has(id) || e.ctrlKey || e.shiftKey) select(id, { add: e.ctrlKey, range: e.shiftKey });
    const c = Doc.byId.get(id);
    if (!bar || e.button !== 0 || !canEdit() || !c || c.summary) return;
    if (e.target.closest('[data-lk]')) return linkDrag(e, id);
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
  cv.addEventListener('dblclick', (e) => { const l = e.target.closest('[data-link]'); if (l) { const [s, p] = l.dataset.link.split(':').map(Number); linkDialog(s, p); } });
  // the link lines take double clicks only; everything else passes through to the bars
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); const bar = e.target.closest('[data-bar]') || e.target.closest('.cb-row'); if (bar) taskMenu(Number(bar.dataset.bar || bar.dataset.id)); });
  // Ctrl and the mouse wheel zoom the timescale, like Project
  $('#chartBody').addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); if (e.deltaY < 0) CMD.zoomIn(); else CMD.zoomOut(); }, { passive: false });
}
// drag from a bar's round handle to another bar: the first finishes before the second starts
function linkDrag(e, fromId) {
  e.preventDefault(); e.stopPropagation();
  const cv = $('#chartCanvas'); const svg = $('svg.links', cv); const p0 = View.pos.get(fromId); if (!p0) return;
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); line.setAttribute('class', 'drawing'); svg.appendChild(line);
  let target = null;
  const mv = (ev) => {
    const r = cv.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top;
    line.setAttribute('d', `M${p0.f} ${p0.y}L${x} ${y}`);
    const el = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n.dataset && n.dataset.bar);
    const id = el ? Number(el.dataset.bar) : null;
    $$('.linktarget', cv).forEach((n) => n.classList.remove('linktarget'));
    target = id != null && id !== fromId && !(Doc.byId.get(id) || {}).summary ? id : null;
    if (target != null) el.classList.add('linktarget');
  };
  const up = () => {
    document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
    line.remove(); $$('.linktarget', cv).forEach((n) => n.classList.remove('linktarget'));
    if (target == null) return;
    const t = Doc.task(target); if ((t.deps || []).some((x) => x.id === fromId)) return toast('These tasks are already linked');
    const next = [...(t.deps || []), { id: fromId, type: 'FS', lag: 0 }];
    const errs = S.validateLinks(Doc.d.tasks, target, next); if (errs.length) return toast(errs[0], 'bad');
    applyWithImpact(target, { deps: next }, 'Link tasks');
  };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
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
    if (k === 'Escape' && $('#ribbon').classList.contains('peek')) { unpeek(); return; }
    const inField = e.target.matches('input, textarea, select');
    if (ctrl && !e.shiftKey && k.toLowerCase() === 's') { e.preventDefault(); return save(); }
    if (k === 'F12') { e.preventDefault(); return Doc.d && openBackstage('saveas'); }
    if (ctrl && k.toLowerCase() === 'n') { e.preventDefault(); return newProject(); }
    if (ctrl && k.toLowerCase() === 'o') { e.preventDefault(); return openBackstage('open'); }
    if (ctrl && k.toLowerCase() === 'p') { e.preventDefault(); return Doc.d && openBackstage('print'); }
    if (ctrl && k === 'F1') { e.preventDefault(); return Doc.d && toggleRibbon(); }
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
    if (e.altKey && k === 'ArrowDown' && UI.active.id != null && ['start', 'finish'].includes(UI.active.col)) { e.preventDefault(); return startEdit(UI.active.id, UI.active.col, null, { calendar: true }); }
    if (k === 'Insert') { e.preventDefault(); return canEdit() && CMD.insertTask(); }
    if (k === 'Delete' && UI.sel.size) { e.preventDefault(); return deleteSel(); }
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); if (e.shiftKey && UI.active.id != null && UI.active.id !== 'new') { const rows = View.rows().map((c) => c.id); const i = rows.indexOf(UI.active.id) + (k === 'ArrowDown' ? 1 : -1); if (rows[i] != null) select(rows[i], { range: true }); return; } return moveActive(k === 'ArrowDown' ? 'down' : 'up'); }
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Tab') { e.preventDefault(); return moveActive(k === 'ArrowLeft' || (k === 'Tab' && e.shiftKey) ? 'left' : 'right'); }
    if (k === 'F2' || k === 'Enter') { e.preventDefault(); if (UI.active.id === 'new') return startEdit('new', 'name'); if (UI.active.id != null) return k === 'F2' ? startEdit(UI.active.id, UI.active.col) : moveActive('down'); return; }
    if (k === 'Home' && ctrl) { e.preventDefault(); const f = View.rows()[0]; if (f) select(f.id); return; }
    if (k.length === 1 && !ctrl && !e.altKey && UI.active.id != null && canEdit()) {
      const col = UI.active.id === 'new' ? 'name' : UI.active.col;
      const ed = COLS[col] && COLS[col].edit;
      if (ed === 'text' || ed === 'res' || ed === 'number' || (ed === 'date' && /[0-9a-z]/i.test(k))) { e.preventDefault(); return startEdit(UI.active.id, col, k); }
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
  out.rows = $$('#gridBody .grow-row[data-id]').length; out.bars = $$('#chartCanvas [data-bar]').length; out.links = $$('#chartCanvas svg.links path:not(.hit)').length;
  out.ribbon = $$('#ribbonBody .rb').length;
  out.headAligned = (() => { const h = $$('#gh [data-hcol]').map((x) => x.getBoundingClientRect().right); const r = $$('#gridBody .grow-row[data-id] > div').slice(0, h.length).map((x) => x.getBoundingClientRect().right); return h.every((v, i) => Math.abs(v - r[i]) < 0.5); })();
  Doc.undo(); out.afterUndo = Doc.computed[1].raw.deps.length;
  out.saved = {};
  for (const kind of ['posx', 'xml', 'csv', 'xlsx', 'pdf']) { await saveAs(kind); out.saved[kind] = true; }
  return out;
};

boot();
