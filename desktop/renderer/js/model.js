'use strict';
/* The open schedule. One document at a time, like one Project window.
   kind 'local'    : a .posx file on this computer (or a new, never saved schedule). No sign in needed.
   kind 'platform' : a Project OS project. It is kept as an offline copy on this computer and synced with the platform.
   Tasks keep the platform's own fields, so the same scheduling engine and the same sync rules apply. */
const FORMAT = 'project-os-schedule';
const WIRE_FIELDS = ['name', 'start', 'duration', 'progress', 'assignee', 'notes', 'is_milestone', 'jira_key', 'color', 'deliverable_id', 'parent_id', 'position', 'mode', 'flag', 'links', 'deps'];

const Doc = {
  d: null, computed: [], byId: new Map(), order: [], undoStack: [], redoStack: [], listeners: new Set(),

  // ---------- life cycle ----------
  blank({ name = 'Project1', start = todayStr(), workDays = [0, 1, 2, 3, 4] } = {}) {
    return { kind: 'local', path: null, fileName: null, project: { name, start_date: start, work_days: workDays, holidays: [] }, tasks: [], baselines: [], versions: [], items: [], link: null, readOnly: false };
  },
  load(d) { this.d = d; this.undoStack = []; this.redoStack = []; this.dirty = false; this.recalc(); this.emit('load'); },
  close() { this.d = null; this.computed = []; this.byId = new Map(); this.order = []; this.dirty = false; this.emit('load'); },
  on(fn) { this.listeners.add(fn); },
  emit(what) { for (const fn of this.listeners) fn(what); },
  get isOpen() { return !!this.d; },
  get title() { if (!this.d) return 'Project OS'; return this.d.kind === 'local' ? (this.d.fileName || this.d.project.name || 'Project1') : this.d.project.name; },
  proj() { const p = this.d.project; return { ...p, work_days: JSON.stringify(p.work_days || [1, 2, 3, 4, 5]), holidays: JSON.stringify(p.holidays || []) }; },

  // ---------- calculation ----------
  recalc() {
    const d = this.d; if (!d) return;
    d.tasks.sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
    let comp = [];
    try { comp = S.schedule(d.tasks, this.proj()); } catch (e) { console.error(e); comp = d.tasks.map((t) => ({ ...t, finish: t.start })); }
    const cmap = new Map(comp.map((c) => [c.id, c]));
    // the same write back the platform does after every change, so the offline copy matches what the server would store
    for (const t of d.tasks) { const c = cmap.get(t.id); if (c) { t.start = c.start; t.duration = c.duration; t.progress = c.progress || 0; } }
    // outline order with WBS numbers and levels
    const kids = new Map(); const ids = new Set(d.tasks.map((t) => t.id));
    for (const t of d.tasks) { const p = t.parent_id != null && ids.has(t.parent_id) ? t.parent_id : 0; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(t); }
    const order = [];
    const walk = (pid, pre, lvl) => (kids.get(pid) || []).forEach((t, i) => { const wbs = pre ? `${pre}.${i + 1}` : String(i + 1); order.push({ id: t.id, wbs, level: lvl }); walk(t.id, wbs, lvl + 1); });
    walk(0, '', 0);
    const today = todayStr();
    this.order = order;
    this.computed = order.map((o, i) => {
      const c = cmap.get(o.id) || {}; const raw = d.tasks.find((x) => x.id === o.id);
      const late = !c.summary && c.finish && c.finish < today && (c.progress || 0) < 100;
      return { ...c, raw, row: i + 1, wbs: o.wbs, level: o.level, late, hasKids: kids.has(o.id) };
    });
    this.byId = new Map(this.computed.map((c) => [c.id, c]));
  },
  task(id) { return this.d && this.d.tasks.find((t) => t.id === id); },
  rowOf(id) { const c = this.byId.get(id); return c ? c.row : null; },
  idOfRow(n) { const c = this.computed[n - 1]; return c ? c.id : null; },

  // ---------- edits (every edit goes through change() so undo, dirty and recalculation always happen) ----------
  snapshot() { return JSON.stringify({ tasks: this.d.tasks, project: this.d.project, baselines: this.d.baselines }); },
  change(label, fn) {
    if (!this.d || this.d.readOnly) return false;
    const before = this.snapshot();
    const r = fn(this.d);
    if (r === false) return false;
    this.recalc();
    if (this.snapshot() === before) return false;
    this.undoStack.push({ label, s: before }); if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
    this.setDirty(true);
    this.emit('change');
    return true;
  },
  restore(s) { const o = JSON.parse(s); this.d.tasks = o.tasks; this.d.project = o.project; this.d.baselines = o.baselines || []; this.recalc(); },
  undo() { const u = this.undoStack.pop(); if (!u) return; this.redoStack.push({ label: u.label, s: this.snapshot() }); this.restore(u.s); this.setDirty(true); this.emit('change'); return u.label; },
  redo() { const u = this.redoStack.pop(); if (!u) return; this.undoStack.push({ label: u.label, s: this.snapshot() }); this.restore(u.s); this.setDirty(true); this.emit('change'); return u.label; },
  setDirty(v) { this.dirty = !!v; if (DESK) DESK.setDirty(this.dirty); this.emit('dirty'); },

  newId() {
    if (this.d.kind === 'platform') { const min = this.d.tasks.reduce((m, t) => Math.min(m, t.id), 0); return Math.min(-1, min - 1); }
    return this.d.tasks.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  },
  blankTask(o = {}) {
    return { id: this.newId(), parent_id: null, position: 0, name: 'New task', start: this.d.project.start_date || todayStr(), duration: 1, progress: 0, assignee: null, notes: null, is_milestone: 0, jira_key: null, color: null, deliverable_id: null, links: [], deps: [], mode: 'auto', flag: 0, b_start: null, b_end: null, ...o };
  },
  // inserts a task above the given row (like Insert in Project), or at the end
  insert(beforeId, o = {}) {
    let created = null;
    this.change(o.is_milestone ? 'Insert milestone' : 'Insert task', (d) => {
      const ref = beforeId != null ? this.task(beforeId) : null;
      const t = this.blankTask({ ...o, parent_id: ref ? ref.parent_id : (o.parent_id ?? null) });
      const startRef = ref ? this.byId.get(ref.id) : this.computed.filter((c) => !c.summary).slice(-1)[0];
      if (startRef && startRef.start) t.start = startRef.start;
      if (t.is_milestone) t.duration = 0;
      // positions are global; open a gap
      const at = ref ? (ref.position ?? 0) : d.tasks.reduce((m, x) => Math.max(m, x.position ?? 0), -1) + 1;
      for (const x of d.tasks) if ((x.position ?? 0) >= at) x.position = (x.position ?? 0) + 1;
      t.position = at;
      d.tasks.push(t); created = t.id;
    });
    return created;
  },
  update(id, fields, label = 'Edit task') { return this.change(label, () => { const t = this.task(id); if (!t) return false; Object.assign(t, fields); if (t.is_milestone) t.duration = 0; }); },
  // bridge: a task that waited for a deleted one waits for what the deleted one waited for, so the chain stays whole
  remove(ids, { bridge = false } = {}) {
    return this.change(ids.length > 1 ? `Delete ${ids.length} tasks` : 'Delete task', (d) => {
      const kill = new Set();
      const add = (id) => { kill.add(id); for (const t of d.tasks) if (t.parent_id === id) add(t.id); };
      ids.forEach(add);
      d.tasks = this.withoutTasks(kill, bridge);
    });
  },
  withoutTasks(kill, bridge) {
    const all = new Map(this.d.tasks.map((t) => [t.id, t]));
    // the tasks a deleted task waited for, looking through other deleted tasks
    const isAncestor = (id, t) => { for (let p = t.parent_id; p != null; p = (all.get(p) || {}).parent_id) if (p === id) return true; return false; };
    const upstream = (id, seen = new Set()) => { if (seen.has(id)) return []; seen.add(id); const t = all.get(id); return (t ? t.deps || [] : []).flatMap((x) => (kill.has(x.id) ? upstream(x.id, seen) : [x.id])); };
    return this.d.tasks.filter((t) => !kill.has(t.id)).map((t) => {
      const deps = [];
      for (const x of t.deps || []) {
        if (!kill.has(x.id)) { if (!deps.some((y) => y.id === x.id)) deps.push(x); continue; }
        if (bridge) for (const p of upstream(x.id)) if (p !== t.id && !isAncestor(p, t) && !deps.some((y) => y.id === p)) deps.push({ id: p, type: 'FS', lag: 0 });
      }
      return { ...t, deps };
    });
  },
  // Project rules: indent puts the task under the task above it; outdent moves it one level up
  indent(ids) {
    return this.change('Indent', () => {
      for (const id of ids) {
        const c = this.byId.get(id); if (!c) continue;
        const above = this.computed.slice(0, c.row - 1).reverse().find((x) => x.level === c.level);
        if (!above || above.level + 1 > S.MAX_LEVEL) continue;
        const t = this.task(id); t.parent_id = above.id;
        // a task cannot link to its own summary
        const ab = this.task(above.id); ab.deps = (ab.deps || []).filter((x) => x.id !== id); t.deps = (t.deps || []).filter((x) => x.id !== above.id);
      }
    });
  },
  outdent(ids) {
    return this.change('Outdent', () => {
      for (const id of ids) { const t = this.task(id); if (!t || t.parent_id == null) continue; const p = this.task(t.parent_id); t.parent_id = p ? p.parent_id : null; }
    });
  },
  move(id, dir) {
    return this.change(dir < 0 ? 'Move up' : 'Move down', (d) => {
      const t = this.task(id); if (!t) return false;
      const sib = d.tasks.filter((x) => (x.parent_id ?? null) === (t.parent_id ?? null)).sort((a, b) => a.position - b.position);
      const i = sib.indexOf(t), j = i + dir; if (j < 0 || j >= sib.length) return false;
      const o = sib[j]; const p = t.position; t.position = o.position; o.position = p;
    });
  },
  // drag and drop in the sheet: the task (with its subtasks) goes above another row and joins that row's summary
  moveBefore(id, beforeId) {
    const t = this.task(id); if (!t) return false;
    const ref = beforeId != null ? this.task(beforeId) : null;
    const under = (x, top) => { for (let p = x; p != null; p = (this.task(p) || {}).parent_id) if (p === top) return true; return false; };
    if (ref && under(ref.id, id)) return { error: 'A task cannot be moved inside its own subtasks' };
    return this.change('Move task', (d) => {
      t.parent_id = ref ? ref.parent_id : null;
      const at = ref ? ref.position ?? 0 : d.tasks.reduce((m, x) => Math.max(m, x.position ?? 0), -1) + 1;
      for (const x of d.tasks) if (x !== t && (x.position ?? 0) >= at) x.position = (x.position ?? 0) + 1;
      t.position = at;
      // a task cannot link to its own summary
      for (let p = t.parent_id; p != null; p = (this.task(p) || {}).parent_id) { const s = this.task(p); t.deps = (t.deps || []).filter((x) => x.id !== p); if (s) s.deps = (s.deps || []).filter((x) => x.id !== id); }
    });
  },
  link(ids) {
    return this.change('Link tasks', () => {
      for (let i = 1; i < ids.length; i++) {
        const t = this.task(ids[i]); const pre = ids[i - 1];
        if ((t.deps || []).some((x) => x.id === pre)) continue;
        const next = [...(t.deps || []), { id: pre, type: 'FS', lag: 0 }];
        if (S.validateLinks(this.d.tasks, t.id, next).length) continue;
        t.deps = next;
      }
    });
  },
  unlink(ids) {
    const set = new Set(ids);
    return this.change('Unlink tasks', () => {
      if (ids.length === 1) { const t = this.task(ids[0]); t.deps = []; for (const o of this.d.tasks) o.deps = (o.deps || []).filter((x) => x.id !== ids[0]); return; }
      for (const id of ids) { const t = this.task(id); t.deps = (t.deps || []).filter((x) => !set.has(x.id)); }
    });
  },
  setBaseline() {
    return this.change('Set baseline', (d) => {
      const snap = {};
      for (const c of this.computed) { const t = this.task(c.id); t.b_start = c.start; t.b_end = c.finish; if (c.start && c.finish) snap[t.id] = [c.start, c.finish]; }
      d.baselines = d.baselines || [];
      d.baselines.push({ n: (d.baselines.length ? d.baselines[d.baselines.length - 1].n : 0) + 1, at: new Date().toISOString(), tasks: snap });
      while (d.baselines.length > 11) d.baselines.shift();
    });
  },
  plannedPercent(id) { const t = this.task(id); return t ? S.plannedPercent(t, todayStr(), S.calendar(this.proj())) : null; },

  // "3FS+2, 5" for the Predecessors column (numbers are row IDs, like Project)
  predText(t) {
    return (t.deps || []).map((x) => { const r = this.rowOf(x.id); if (!r) return ''; const ty = x.type && x.type !== 'FS' ? x.type : ''; const lag = x.lag ? (x.lag > 0 ? `+${x.lag}d` : `${x.lag}d`) : ''; return `${r}${ty || (lag ? 'FS' : '')}${lag}`; }).filter(Boolean).join(',');
  },
  parsePred(text) {
    const out = [];
    for (const part of String(text || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
      const m = /^(\d+)\s*(FS|SS|FF|SF)?\s*([+-]\s*\d+)?\s*(d|days?)?$/i.exec(part);
      if (!m) throw new Error(`"${part}" is not a predecessor. Use the ID, for example 3 or 3SS+2`);
      const id = this.idOfRow(Number(m[1])); if (!id) throw new Error(`There is no task with ID ${m[1]}`);
      out.push({ id, type: (m[2] || 'FS').toUpperCase(), lag: m[3] ? Number(m[3].replace(/\s+/g, '')) : 0 });
    }
    return out;
  },

  // ---------- files ----------
  toFile() {
    const d = this.d;
    return JSON.stringify({ format: FORMAT, version: 1, app: 'Project OS desktop', saved_at: new Date().toISOString(), project: d.project, tasks: d.tasks, baselines: d.baselines || [], versions: d.versions || [] }, null, 1);
  },
  fromFile(text, f) {
    let o; try { o = JSON.parse(text); } catch (e) { throw new Error('This file is damaged or is not a Project OS schedule.'); }
    if (!o || o.format !== FORMAT || !Array.isArray(o.tasks)) throw new Error('This is not a Project OS schedule file.');
    if (o.version > 1) throw new Error('This file was saved by a newer version of Project OS. Update the app to open it.');
    const p = o.project || {};
    return { kind: 'local', path: f.path, fileName: f.name, project: { name: p.name || f.name.replace(/\.posx$/i, ''), start_date: p.start_date || null, work_days: Array.isArray(p.work_days) ? p.work_days : [1, 2, 3, 4, 5], holidays: Array.isArray(p.holidays) ? p.holidays : [] }, tasks: o.tasks.map(cleanTask), baselines: o.baselines || [], versions: o.versions || [], items: [], link: null, readOnly: false };
  },
  // Microsoft Project XML becomes a new, unsaved schedule
  fromXml(text, name) {
    const parsed = MSP.parse(MSP.slim(text));
    const plan = MSP.plan([], parsed, 'replace');
    const d = this.blank({ name: parsed.name || String(name || 'Imported').replace(/\.xml$/i, '') });
    const idOf = new Map(); let id = 1;
    for (const r of plan.rows) idOf.set(r.uid, id++);
    d.tasks = plan.rows.map((r) => cleanTask({ id: idOf.get(r.uid), parent_id: r.parent_uid ? idOf.get(r.parent_uid) : null, position: r.position, name: r.name, start: r.start, duration: r.duration, progress: r.progress, assignee: r.owner, notes: r.notes, is_milestone: r.milestone ? 1 : 0, b_start: r.b_start, b_end: r.b_end, ext_uid: r.uid, deps: r.preds.map((p) => ({ id: idOf.get(p.uid), type: p.type, lag: p.lag })).filter((x) => x.id) }));
    if (parsed.calendar) { d.project.work_days = parsed.calendar.work_days; d.project.holidays = parsed.calendar.holidays; }
    const starts = d.tasks.map((t) => t.start).filter(Boolean).sort(); d.project.start_date = starts[0] || todayStr();
    if (d.tasks.some((t) => t.b_start)) { const snap = {}; for (const t of d.tasks) if (t.b_start) snap[t.id] = [t.b_start, t.b_end]; d.baselines = [{ n: 1, at: null, tasks: snap }]; }
    return { doc: d, summary: plan.summary };
  },
  toXml() {
    let next = this.d.tasks.reduce((m, t) => Math.max(m, Number(t.ext_uid) || 0), 0) + 1;
    for (const t of this.d.tasks) if (!t.ext_uid) t.ext_uid = String(next++);
    const comp = this.computed.map((c) => ({ ...c, ext_uid: this.task(c.id).ext_uid }));
    return MSP.toXml(this.proj(), comp);
  },

  // ---------- platform projects ----------
  // the schedule exactly as the platform sent it becomes the base for the next sync
  fromPlatform(server, project, sched, key) {
    const tasks = sched.tasks.map((t) => cleanTask({ ...t, bl: undefined }));
    const baselines = (sched.baselines || []).map((b, i) => { const snap = {}; for (const t of sched.tasks) if (t.bl && t.bl[i]) snap[t.id] = t.bl[i]; return { n: b.n, at: b.at, tasks: snap }; });
    return {
      kind: 'platform', path: null, fileName: null,
      project: { name: project.name, start_date: project.start_date || null, work_days: sched.calendar.work_days || [1, 2, 3, 4, 5], holidays: sched.calendar.holidays || [], client: project.client || null },
      tasks, baselines, versions: [], items: sched.items || [], resources: sched.resources || [],
      link: { server, project_id: project.id, key, role: project.role || null, base: wireTasks(tasks), base_calendar: { work_days: sched.calendar.work_days, holidays: sched.calendar.holidays }, synced_at: new Date().toISOString(), pending: false },
      readOnly: project.can_edit === false,
    };
  },
  toCopy() { const d = this.d; return { format: FORMAT, version: 1, saved_at: new Date().toISOString(), project: d.project, tasks: d.tasks, baselines: d.baselines, items: d.items, resources: d.resources || [], link: d.link, readOnly: d.readOnly }; },
  fromCopy(o) { return { kind: 'platform', path: null, fileName: null, project: o.project, tasks: (o.tasks || []).map(cleanTask), baselines: o.baselines || [], versions: [], items: o.items || [], resources: o.resources || [], link: o.link, readOnly: !!o.readOnly }; },
  // what changed since the last sync, in words, for the File > Info page and the close question
  pendingChanges() {
    const d = this.d; if (!d || !d.link) return [];
    const base = new Map(d.link.base.map((t) => [String(t.id), t])); const now = wireTasks(d.tasks); const out = [];
    for (const t of now) {
      const b = base.get(String(t.id));
      if (!b) { out.push(`Added "${t.name}"`); continue; }
      // same rule as the platform: a summary's dates and % come from its subtasks, a linked auto task's start from its links
      const summary = now.some((x) => String(x.parent_id) === String(t.id));
      const derived = (k) => (summary && ['start', 'duration', 'progress'].includes(k)) || (k === 'start' && t.mode !== 'manual' && t.deps.length > 0);
      const f = WIRE_FIELDS.filter((k) => JSON.stringify(t[k] ?? null) !== JSON.stringify(b[k] ?? null) && !derived(k));
      if (f.length) out.push(`"${t.name}": ${f.map(fieldLabel).join(', ')}`);
    }
    const ids = new Set(now.map((t) => String(t.id)));
    for (const b of d.link.base) if (!ids.has(String(b.id))) out.push(`Deleted "${b.name}"`);
    const cal = d.link.base_calendar || {};
    if (JSON.stringify(cal.work_days) !== JSON.stringify(d.project.work_days) || JSON.stringify([...(cal.holidays || [])].sort()) !== JSON.stringify([...(d.project.holidays || [])].sort())) out.push('Working time changed');
    return out;
  },
};

function cleanTask(t) {
  return { id: t.id, parent_id: t.parent_id ?? null, position: Number(t.position) || 0, name: String(t.name || 'Task'), start: t.start || todayStr(), duration: Number(t.duration) || 0, progress: Number(t.progress) || 0,
    assignee: t.assignee || null, notes: t.notes || null, is_milestone: t.is_milestone ? 1 : 0, jira_key: t.jira_key || null, color: t.color || null, deliverable_id: t.deliverable_id || null,
    links: Array.isArray(t.links) ? t.links : [], deps: Array.isArray(t.deps) ? t.deps.map((x) => ({ id: x.id, type: x.type || 'FS', lag: Number(x.lag) || 0 })) : [], mode: t.mode === 'manual' ? 'manual' : 'auto', flag: t.flag ? 1 : 0,
    b_start: t.b_start || null, b_end: t.b_end || null, ext_uid: t.ext_uid || null };
}
// new tasks carry negative ids on this computer; the platform knows them as n1, n2 until it gives them real ids
const wireId = (v) => (v == null ? null : v < 0 ? `n${-v}` : v);
function wireTasks(tasks) { return tasks.map((t) => { const o = { id: wireId(t.id) }; for (const k of WIRE_FIELDS) o[k] = t[k] ?? null; o.parent_id = wireId(t.parent_id); o.deps = (t.deps || []).map((x) => ({ ...x, id: wireId(x.id) })); return o; }); }
const FIELD_NAMES = { name: 'name', start: 'start', duration: 'duration', progress: '% complete', assignee: 'owner', notes: 'notes', is_milestone: 'milestone', jira_key: 'Jira key', color: 'color', deliverable_id: 'deliverable', parent_id: 'outline', position: 'order', mode: 'task mode', flag: 'flag', links: 'linked items', deps: 'predecessors', calendar: 'working time' };
const fieldLabel = (k) => FIELD_NAMES[k] || k;
