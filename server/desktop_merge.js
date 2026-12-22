'use strict';
// Three way merge for the desktop app. The desktop keeps the schedule it downloaded (base), the project manager edits
// it offline (mine), and the platform may have changed meanwhile (theirs). A field changed on one side only is taken
// from that side. A field changed on both sides to different values is a conflict that the project manager settles
// per task: keep mine or use the platform version. Dates the engine works out by itself (the start of a linked
// automatic task, the dates and progress of a summary) never count as conflicts, the recalculation settles them.

const FIELDS = ['name', 'start', 'duration', 'progress', 'assignee', 'notes', 'is_milestone', 'jira_key', 'color', 'deliverable_id', 'parent_id', 'position', 'mode', 'flag', 'links', 'deps'];
const ROLLED = new Set(['start', 'duration', 'progress']);

function norm(k, v) {
  if (v === undefined || v === '' ) v = null;
  if (k === 'deps') return JSON.stringify((Array.isArray(v) ? v : []).map((d) => [String(d.id), String(d.type || 'FS').toUpperCase(), Number(d.lag) || 0]).sort());
  if (k === 'links') return JSON.stringify((Array.isArray(v) ? v : []).map(Number).sort((a, b) => a - b));
  if (k === 'is_milestone' || k === 'flag') return v ? '1' : '0';
  if (k === 'mode') return v === 'manual' ? 'manual' : 'auto';
  if (k === 'progress' || k === 'duration' || k === 'position') return String(Number(v) || 0);
  if (k === 'parent_id' || k === 'deliverable_id') return v == null || v === 0 ? 'null' : String(v);
  return JSON.stringify(v);
}
const same = (k, a, b) => norm(k, a) === norm(k, b);
const key = (id) => String(id);

/**
 * @param {object[]} base   tasks as the desktop last received them
 * @param {object[]} mine   tasks as the desktop has them now (new tasks carry ids the base does not have)
 * @param {object[]} theirs tasks as the platform has them now
 * @param {object} resolve  { [taskId]: 'mine' | 'theirs' } for tasks the project manager already settled
 * @returns {{ tasks: object[], added: string[], conflicts: object[], changed: number, deleted: number }}
 */
function merge(base, mine, theirs, resolve = {}) {
  const B = new Map((base || []).map((t) => [key(t.id), t]));
  const M = new Map((mine || []).map((t) => [key(t.id), t]));
  const T = new Map((theirs || []).map((t) => [key(t.id), t]));
  const parents = new Set();
  for (const src of [mine, theirs]) for (const t of src || []) if (t.parent_id != null) parents.add(key(t.parent_id));
  const out = [], added = [], conflicts = [];
  let changed = 0, deleted = 0;
  const pick = (id) => resolve[id] === 'mine' || resolve[id] === 'theirs' ? resolve[id] : null;
  const ids = new Set([...B.keys(), ...M.keys(), ...T.keys()]);
  for (const id of ids) {
    const b = B.get(id), m = M.get(id), t = T.get(id);
    if (!b) {
      if (m && !t) { out.push({ ...m }); added.push(id); }
      else if (t) out.push({ ...t }); // added on the platform (or by both, which cannot share an id)
      continue;
    }
    if (!m && !t) continue;
    const diff = (x) => FIELDS.filter((k) => !same(k, x[k], b[k]));
    if (!m) { // deleted on the desktop
      const theirChanges = diff(t);
      if (!theirChanges.length) { deleted++; continue; }
      const r = pick(id);
      if (r === 'mine') { deleted++; continue; }
      if (r === 'theirs') { out.push({ ...t }); continue; }
      conflicts.push({ id: t.id, name: t.name, kind: 'deleted_here', fields: theirChanges.map((k) => ({ field: k, base: b[k] ?? null, mine: null, theirs: t[k] ?? null })) });
      out.push({ ...t });
      continue;
    }
    if (!t) { // deleted on the platform
      const myChanges = diff(m);
      if (!myChanges.length) continue;
      const r = pick(id);
      if (r === 'mine') { out.push({ ...m }); changed++; continue; }
      if (r === 'theirs') continue;
      conflicts.push({ id: m.id, name: m.name, kind: 'deleted_there', fields: myChanges.map((k) => ({ field: k, base: b[k] ?? null, mine: m[k] ?? null, theirs: null })) });
      continue;
    }
    const row = { ...t };
    const clash = [];
    const derived = (k) => ROLLED.has(k) && (parents.has(id) || (k === 'start' && (m.mode || 'auto') !== 'manual' && Array.isArray(m.deps) && m.deps.length));
    let touched = false;
    for (const k of FIELDS) {
      const mc = !same(k, m[k], b[k]), tc = !same(k, t[k], b[k]);
      if (!mc) continue;
      if (!tc || same(k, m[k], t[k])) { row[k] = m[k]; touched = touched || !same(k, m[k], t[k]); continue; }
      if (derived(k)) continue; // the platform value stays and the recalculation settles it
      clash.push({ field: k, base: b[k] ?? null, mine: m[k] ?? null, theirs: t[k] ?? null });
    }
    if (clash.length) {
      const r = pick(id);
      if (r === 'mine') { for (const c of clash) row[c.field] = c.mine; touched = true; }
      else if (r !== 'theirs') conflicts.push({ id: t.id, name: m.name || t.name, kind: 'both_changed', fields: clash });
    }
    if (touched) changed++;
    out.push(row);
  }
  return { tasks: out, added, conflicts, changed, deleted };
}

module.exports = { merge, FIELDS };
