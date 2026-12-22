'use strict';
/* Gantt Chart view (sheet on the left, bars on the right), Tracking Gantt, Task Board, Timeline and the print layout. */
const ROW = 22;
const UI = {
  view: 'gantt', table: 'entry', filter: 'all', ppd: 12, critical: false, timeline: true, collapsed: new Set(),
  sel: new Set(), active: { id: null, col: 'name' }, anchor: null, gridWidth: 760, widths: {}, find: '',
};
const COLS = {
  id: { label: '', w: 34, cls: 'c-id num' },
  ind: { label: '', w: 32, cls: 'ind', title: 'Indicators' },
  mode: { label: '', w: 28, cls: 'ind', title: 'Task Mode', edit: 'mode' },
  wbs: { label: 'WBS', w: 50 },
  name: { label: 'Task Name', w: 250, edit: 'text' },
  dur: { label: 'Duration', w: 70, cls: 'num', edit: 'text' },
  start: { label: 'Start', w: 100, edit: 'date' },
  finish: { label: 'Finish', w: 100, cls: 'c-finish', edit: 'date' },
  pred: { label: 'Predecessors', w: 92, edit: 'text' },
  pct: { label: '% Complete', w: 78, cls: 'num', edit: 'text' },
  res: { label: 'Resource Names', w: 130, edit: 'res' },
  jira: { label: 'Jira Key', w: 80, edit: 'text' },
  bstart: { label: 'Baseline Start', w: 100 },
  bfinish: { label: 'Baseline Finish', w: 100 },
  fvar: { label: 'Finish Var.', w: 74, cls: 'num' },
};
const TABLES = {
  entry: ['id', 'ind', 'mode', 'name', 'dur', 'start', 'finish', 'pred', 'res', 'pct', 'jira'],
  tracking: ['id', 'ind', 'name', 'start', 'finish', 'bstart', 'bfinish', 'fvar', 'pct', 'dur'],
  wbs: ['id', 'ind', 'wbs', 'name', 'dur', 'start', 'finish', 'pred', 'res'],
};
const FILTERS = { all: 'All Tasks', open: 'Incomplete Tasks', late: 'Late Tasks', critical: 'Critical', milestones: 'Milestones', flagged: 'Flagged Tasks' };
const colW = (k) => UI.widths[k] || COLS[k].w;

const View = {
  // ---------- which rows show ----------
  rows() {
    const hiddenBy = new Set();
    const out = [];
    const f = UI.filter, q = UI.find.trim().toLowerCase();
    for (const c of Doc.computed) {
      if (c.parent_id != null && (hiddenBy.has(c.parent_id) || UI.collapsed.has(c.parent_id))) { hiddenBy.add(c.id); continue; }
      out.push(c);
    }
    if (f === 'all' && !q) return out;
    const keep = (c) => (!q || c.name.toLowerCase().includes(q)) && (f === 'all' || (f === 'open' && c.progress < 100) || (f === 'late' && c.late) || (f === 'critical' && c.critical) || (f === 'milestones' && c.is_milestone) || (f === 'flagged' && c.flag));
    // a filter keeps the summaries above a match, like Project's "show related summary rows"
    const show = new Set();
    for (const c of Doc.computed) if (!c.summary && keep(c)) { show.add(c.id); let p = c.parent_id; while (p != null && !show.has(p)) { show.add(p); p = (Doc.byId.get(p) || {}).parent_id ?? null; } }
    return out.filter((c) => show.has(c.id));
  },

  // ---------- the sheet ----------
  renderGrid() {
    const cols = TABLES[UI.table] || TABLES.entry;
    const width = cols.reduce((s, k) => s + colW(k), 0);
    $('#gridHead').innerHTML = `<div class="gh" style="width:${width}px">${cols.map((k) => `<div class="${COLS[k].cls || ''}" style="width:${colW(k)}px" title="${esc(COLS[k].title || COLS[k].label)}">${k === 'ind' ? icon('info', 12) : k === 'mode' ? icon('auto', 13) : esc(COLS[k].label)}<span class="rs" data-rs="${k}"></span></div>`).join('')}</div>`;
    const rows = this.rows();
    const ro = Doc.d && Doc.d.readOnly;
    let html = '';
    for (const c of rows) html += this.rowHtml(c, cols);
    // the empty row at the end: type a name there to add a task, like Project
    if (!ro) html += `<div class="grow-row ghost" data-new="1" style="width:${width}px">${cols.map((k) => `<div class="cell ${COLS[k].cls || ''}" data-col="${k}" style="width:${colW(k)}px">${k === 'name' && UI.active.id === 'new' ? '' : ''}</div>`).join('')}</div>`;
    const body = $('#gridBody');
    body.innerHTML = `<div style="width:${width}px;min-height:100%">${html}</div>`;
    $('#gridHead').scrollLeft = body.scrollLeft;
  },
  rowHtml(c, cols) {
    const sel = UI.sel.has(c.id), act = UI.active.id === c.id;
    const pend = Doc.d.link && this.pendingIds().has(c.id);
    const cell = (k, inner, title) => `<div class="cell ${COLS[k].cls || ''} ${act && UI.active.col === k ? 'act' : ''}" data-col="${k}" style="width:${colW(k)}px" ${title ? `title="${esc(title)}"` : ''}>${inner}</div>`;
    const parts = cols.map((k) => {
      switch (k) {
        case 'id': return cell(k, c.row);
        case 'ind': return cell(k, `${pend ? '<span class="dot" title="Changed since the last sync"></span>' : ''}${c.flag ? icon('flag', 12) : ''}${c.notes ? `<span title="${esc(c.notes.slice(0, 200))}">${icon('notes', 12)}</span>` : ''}${c.progress >= 100 ? `<span title="Complete">${icon('ontrack', 12)}</span>` : c.late ? `<span title="Late: should have finished by ${esc(fdate(c.finish))}">${icon('risk', 12)}</span>` : ''}`);
        case 'mode': return cell(k, `<span class="mode-ic ${c.mode === 'manual' ? 'man' : ''}" title="${c.mode === 'manual' ? 'Manually Scheduled' : 'Auto Scheduled'}">${icon(c.mode === 'manual' ? 'manual' : 'auto', 14)}</span>`);
        case 'wbs': return cell(k, esc(c.wbs));
        case 'name': return cell(k, `<span style="width:${c.level * 16}px;flex:none"></span>${c.hasKids ? `<span class="tw" data-tw="${c.id}">${icon(UI.collapsed.has(c.id) ? 'chev' : 'chevd', 11)}</span>` : '<span class="tw"></span>'}${c.is_milestone ? `<span style="margin-right:4px;display:flex">${icon('milestone', 10)}</span>` : ''}<span class="tx">${esc(c.name)}</span>`, c.name);
        case 'dur': return cell(k, esc(fdur(c)));
        case 'start': return cell(k, esc(fdate(c.start)));
        case 'finish': return cell(k, esc(fdate(c.finish)));
        case 'pred': return cell(k, esc(Doc.predText(c.raw)));
        case 'pct': return cell(k, `${c.progress || 0}%`);
        case 'res': return cell(k, esc(c.assignee || ''));
        case 'jira': return cell(k, esc(c.jira_key || ''));
        case 'bstart': return cell(k, esc(fdate(c.raw.b_start)));
        case 'bfinish': return cell(k, esc(fdate(c.raw.b_end)));
        case 'fvar': { if (!c.raw.b_end || !c.finish) return cell(k, ''); const v = S.countWork(c.raw.b_end < c.finish ? c.raw.b_end : c.finish, c.raw.b_end < c.finish ? c.finish : c.raw.b_end, S.calendar(Doc.proj())) - 1; const s = c.finish > c.raw.b_end ? v : -v; return cell(k, `<span style="color:${s > 0 ? 'var(--bad)' : 'inherit'}">${s} d</span>`); }
        default: return cell(k, '');
      }
    }).join('');
    return `<div class="grow-row ${sel ? 'sel' : ''} ${c.summary ? 'sum' : ''} ${c.late ? 'late' : ''}" data-id="${c.id}">${parts}</div>`;
  },
  _pend: null,
  pendingIds() {
    if (this._pend) return this._pend;
    const s = new Set(); const d = Doc.d;
    if (d && d.link) {
      const base = new Map(d.link.base.map((t) => [String(t.id), t])); const now = wireTasks(d.tasks);
      now.forEach((t, i) => { const b = base.get(String(t.id)); if (!b || WIRE_FIELDS.some((k) => k !== 'start' && JSON.stringify(t[k] ?? null) !== JSON.stringify(b[k] ?? null)) || (t.mode === 'manual' && t.start !== b.start)) s.add(d.tasks[i].id); });
    }
    this._pend = s; return s;
  },

  // ---------- the chart ----------
  range() {
    const comp = Doc.computed.filter((c) => c.start);
    let a = comp.length ? Math.min(...comp.map((c) => dnum(c.start))) : dnum(Doc.d.project.start_date || todayStr());
    let b = comp.length ? Math.max(...comp.map((c) => dnum(c.finish || c.start))) : a + 30;
    const t = dnum(todayStr());
    if (t >= a - 60 && t <= b + 60) { a = Math.min(a, t); b = Math.max(b, t); }
    a -= 7; b += 28;
    a -= ((new Date(a * DAYMS).getUTCDay()) + 7) % 7; // start on a Sunday
    return { a, b, days: b - a + 1 };
  },
  renderChart() {
    const ppd = UI.ppd; const R = this.range(); this.R = R;
    const W = R.days * ppd; const rows = this.rows(); const H = Math.max(rows.length + 1, 1) * ROW;
    const cal = S.calendar(Doc.proj());
    // timescale: two tiers, like Project
    let t1 = '', t2 = '';
    const x = (n) => (n - R.a) * ppd;
    // a cut-off first period shows no label when there is no room for it, so it never runs into the next one
    const lab = (w, text) => (w >= text.length * 7 + 8 ? text : '');
    if (ppd >= 14) {
      for (let n = R.a; n <= R.b; n++) {
        const d = new Date(n * DAYMS); const wd = d.getUTCDay();
        if (wd === 0) t1 += `<div class="t1" style="left:${x(n)}px;width:${7 * ppd}px">${fdate(dstr(n))}</div>`;
        t2 += `<div class="t2 ${S.isWork(new Date(n * DAYMS), cal) ? '' : 'off'}" style="left:${x(n)}px;width:${ppd}px">${'SMTWTFS'[wd]}</div>`;
      }
    } else if (ppd >= 5) {
      for (let n = R.a; n <= R.b; n++) {
        const d = new Date(n * DAYMS);
        if (d.getUTCDate() === 1 || n === R.a) { const days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)) / DAYMS - n; t1 += `<div class="t1" style="left:${x(n)}px;width:${days * ppd}px">${lab(days * ppd, `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`)}</div>`; }
        if (d.getUTCDay() === 0) t2 += `<div class="t2" style="left:${x(n)}px;width:${7 * ppd}px">${String(d.getUTCDate()).padStart(2, '0')} ${MON[d.getUTCMonth()]}</div>`;
      }
    } else {
      for (let n = R.a; n <= R.b; n++) {
        const d = new Date(n * DAYMS);
        if ((d.getUTCMonth() === 0 && d.getUTCDate() === 1) || n === R.a) { const days = Date.UTC(d.getUTCFullYear() + 1, 0, 1) / DAYMS - n; t1 += `<div class="t1" style="left:${x(n)}px;width:${days * ppd}px">${lab(days * ppd, String(d.getUTCFullYear()))}</div>`; }
        if (d.getUTCDate() === 1) { const days = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAYMS - n; t2 += `<div class="t2" style="left:${x(n)}px;width:${days * ppd}px">${MON[d.getUTCMonth()].slice(0, ppd * days < 30 ? 1 : 3)}</div>`; }
      }
    }
    $('#chartHead').innerHTML = `<div class="ts" style="width:${W}px">${t1}${t2}</div>`;
    // non working days, row stripes, today
    let bg = '';
    if (ppd >= 3) { for (let n = R.a; n <= R.b; n++) if (!S.isWork(new Date(n * DAYMS), cal)) { let m = n; while (m + 1 <= R.b && !S.isWork(new Date((m + 1) * DAYMS), cal)) m++; bg += `<div class="cb-off" style="left:${x(n)}px;width:${(m - n + 1) * ppd}px"></div>`; n = m; } }
    const tn = dnum(todayStr());
    if (tn >= R.a && tn <= R.b) bg += `<div class="cb-today" style="left:${x(tn)}px" title="Today"></div>`;
    let bars = ''; const pos = new Map();
    const tracking = UI.view === 'tracking';
    rows.forEach((c, i) => {
      const top = i * ROW;
      bars += `<div class="cb-row ${UI.sel.has(c.id) ? 'sel' : ''}" style="top:${top}px" data-id="${c.id}"></div>`;
      if (!c.start) return;
      const s = dnum(c.start), f = dnum(c.finish || c.start);
      const crit = (UI.critical || tracking) && c.critical && !c.summary;
      if (tracking && c.raw.b_start && c.raw.b_end) bars += `<div class="bl" style="top:${top}px;left:${x(dnum(c.raw.b_start))}px;width:${Math.max((dnum(c.raw.b_end) - dnum(c.raw.b_start) + 1) * ppd, 3)}px" title="Baseline ${esc(fdate(c.raw.b_start))} to ${esc(fdate(c.raw.b_end))}"></div>`;
      if (c.is_milestone) {
        const mx = x(s) + ppd / 2;
        bars += `<div class="ms ${crit ? 'crit' : ''}" data-bar="${c.id}" style="top:${top}px;left:${mx}px" title="${esc(c.name)}: ${esc(fdate(c.start))}"></div><div class="blab" style="top:${top}px;left:${mx + 10}px">${esc(fdate(c.start).slice(4))}</div>`;
        pos.set(c.id, { y: top + ROW / 2, s: mx - 6, f: mx + 6 });
        return;
      }
      const bx = x(s), bw = Math.max((f - s + 1) * ppd, 4);
      const drag = !Doc.d.readOnly && !c.summary;
      bars += `<div class="bar ${c.summary ? 'sum' : ''} ${crit ? 'crit' : ''} ${c.mode === 'manual' && !c.summary ? 'man' : ''}" data-bar="${c.id}" style="top:${top}px;left:${bx}px;width:${bw}px" title="${esc(c.name)}\n${esc(fdate(c.start))} to ${esc(fdate(c.finish))}, ${esc(fdur(c))}, ${c.progress || 0}% complete">
        <div class="p" style="width:${Math.min(100, c.progress || 0)}%"></div>${drag ? '<div class="h" data-h="1"></div>' : ''}</div>`;
      if (!c.summary && c.assignee) bars += `<div class="blab" style="top:${top}px;left:${bx + bw + 6}px">${esc(c.assignee)}</div>`;
      pos.set(c.id, { y: top + ROW / 2, s: bx, f: bx + bw });
    });
    // dependency lines
    let paths = '';
    for (const c of rows) {
      const to = pos.get(c.id); if (!to) continue;
      for (const dpd of c.raw.deps || []) {
        const fr = pos.get(dpd.id); if (!fr) continue;
        const ty = dpd.type || 'FS';
        const x1 = ty === 'SS' || ty === 'SF' ? fr.s : fr.f, x2 = ty === 'FF' || ty === 'SF' ? to.f : to.s;
        const crit = (UI.critical || tracking) && c.critical && (Doc.byId.get(dpd.id) || {}).critical;
        const y1 = fr.y, y2 = to.y, down = y2 > y1;
        let d, arrow;
        if (ty === "FF" || ty === "SF") { // arrives at the finish, from the right
          const ex = Math.max(x1, x2) + 8;
          d = `M${x1} ${y1}H${ex}V${y2}H${x2 + 1}`; arrow = `${x2 + 6},${y2 - 3} ${x2 + 6},${y2 + 3} ${x2 + 1},${y2}`;
        } else if (x2 >= x1 + 10 && ty === "FS") { // room to drop straight onto the bar, the Project way
          const xv = x2 + 4, ye = down ? y2 - 6 : y2 + 6;
          d = `M${x1} ${y1}H${xv}V${ye}`; arrow = down ? `${xv - 3},${ye - 5} ${xv + 3},${ye - 5} ${xv},${ye}` : `${xv - 3},${ye + 5} ${xv + 3},${ye + 5} ${xv},${ye}`;
        } else { // go around and come in from the left
          const out = ty === "SS" ? Math.min(x1, x2) - 8 : x1 + 6, mid = down ? y2 - ROW / 2 : y2 + ROW / 2;
          d = ty === "SS" ? `M${x1} ${y1}H${out}V${y2}H${x2 - 1}` : `M${x1} ${y1}H${out}V${mid}H${x2 - 8}V${y2}H${x2 - 1}`;
          arrow = `${x2 - 6},${y2 - 3} ${x2 - 6},${y2 + 3} ${x2 - 1},${y2}`;
        }
        paths += `<path class="${crit ? 'crit' : ''}" d="${d}"/><polygon class="${crit ? 'crit' : ''}" points="${arrow}"/>`;
      }
    }
    $('#chartCanvas').style.width = `${W}px`; $('#chartCanvas').style.height = `${H}px`;
    $('#chartCanvas').innerHTML = `${bg}${bars}<svg class="links" width="${W}" height="${H}">${paths}</svg>`;
  },
  scrollToDate(s) { if (!this.R || !s) return; $('#chartBody').scrollLeft = Math.max(0, (dnum(s) - this.R.a) * UI.ppd - 40); },

  // ---------- timeline strip ----------
  renderTimeline() {
    const el = $('#timeline'); el.hidden = !UI.timeline || UI.view === 'board';
    if (el.hidden || !Doc.computed.length) { el.innerHTML = ''; return; }
    const leaves = Doc.computed.filter((c) => c.start);
    const a = Math.min(...leaves.map((c) => dnum(c.start))), b = Math.max(...leaves.map((c) => dnum(c.finish || c.start)));
    const span = Math.max(b - a + 1, 1); const w = el.clientWidth - 90;
    const px = (n) => 70 + ((n - a) / span) * w;
    const tops = Doc.computed.filter((c) => c.level === 0 && !c.is_milestone);
    let html = `<div class="tl-lab" style="left:8px;top:26px">Start<br><b>${esc(fdate(dstr(a)))}</b></div><div class="tl-band"></div>`;
    for (const c of tops) html += `<div class="tl-task" style="top:22px;left:${px(dnum(c.start))}px;width:${Math.max(((dnum(c.finish) - dnum(c.start) + 1) / span) * w, 2)}px" title="${esc(c.name)}">${esc(c.name)}</div>`;
    for (const c of Doc.computed.filter((x) => x.is_milestone).slice(0, 12)) html += `<div class="tl-ms" style="left:${px(dnum(c.start))}px" title="${esc(c.name)}"></div>`;
    const tn = dnum(todayStr()); if (tn >= a && tn <= b) html += `<div class="tl-today" style="left:${px(tn)}px" title="Today"></div>`;
    html += `<div class="tl-end" style="right:4px;text-align:right">Finish<br><b>${esc(fdate(dstr(b)))}</b></div>`;
    el.innerHTML = html;
  },

  // ---------- Task Board ----------
  renderBoard() {
    const leaves = this.rows().filter((c) => !c.summary);
    const lanes = [['todo', 'Not Started', (c) => (c.progress || 0) === 0], ['doing', 'In Progress', (c) => c.progress > 0 && c.progress < 100], ['done', 'Completed', (c) => c.progress >= 100]];
    $('#board').innerHTML = lanes.map(([k, label, fn]) => {
      const list = leaves.filter(fn);
      return `<section class="bcol" data-lane="${k}"><h3>${label}<span class="muted">${list.length}</span></h3><div class="list">${list.map((c) => `<div class="card ${UI.sel.has(c.id) ? 'sel' : ''}" draggable="${Doc.d.readOnly ? 'false' : 'true'}" data-id="${c.id}">
        <div class="n">${c.flag ? icon('flag', 11) : ''} ${esc(c.name)}</div>
        <div class="m"><span>${esc(fdate(c.start))} to ${esc(fdate(c.finish))}</span>${c.assignee ? `<span>${esc(c.assignee)}</span>` : ''}${c.late ? '<span class="late">Late</span>' : ''}${c.critical ? '<span>Critical</span>' : ''}</div>
        <div class="pg"><i style="width:${c.progress || 0}%"></i></div></div>`).join('')}</div></section>`;
    }).join('');
  },

  // ---------- print and PDF ----------
  buildPrint({ title } = {}) {
    const rows = this.rows(); const comp = rows.filter((c) => c.start);
    const a = comp.length ? Math.min(...comp.map((c) => dnum(c.start))) : 0, b = comp.length ? Math.max(...comp.map((c) => dnum(c.finish || c.start))) : 1;
    const span = Math.max(b - a + 1, 1); const pc = (n) => ((n - a) / span) * 100;
    const body = rows.map((c) => {
      const g = !c.start ? '' : c.is_milestone ? `<b style="left:${pc(dnum(c.start))}%"></b>` : `<i class="${c.summary ? 's' : c.critical && UI.critical ? 'c' : ''}" style="left:${pc(dnum(c.start))}%;width:${Math.max(((dnum(c.finish) - dnum(c.start) + 1) / span) * 100, 0.4)}%"></i>`;
      return `<tr class="${c.summary ? 'sum' : ''}"><td>${c.row}</td><td>${esc(c.wbs)}</td><td style="padding-left:${4 + c.level * 12}px">${esc(c.name)}</td><td>${esc(fdur(c))}</td><td>${esc(fdate(c.start))}</td><td>${esc(fdate(c.finish))}</td><td>${c.progress || 0}%</td><td>${esc(c.assignee || '')}</td><td class="g">${g}</td></tr>`;
    }).join('');
    $('#print').innerHTML = `<div class="ph"><div><h1>${esc(title || Doc.title)}</h1><div class="small muted">${esc(FILTERS[UI.filter])} · ${rows.length} rows</div></div><div class="small muted">Printed ${esc(flong(todayStr()))}${comp.length ? ` · ${esc(flong(dstr(a)))} to ${esc(flong(dstr(b)))}` : ''}</div></div>
      <table><thead><tr><th>ID</th><th>WBS</th><th>Task Name</th><th>Duration</th><th>Start</th><th>Finish</th><th>%</th><th>Resource</th><th>${comp.length ? `${esc(fdate(dstr(a)))} to ${esc(fdate(dstr(b)))}` : ''}</th></tr></thead><tbody>${body}</tbody></table>`;
  },
};
