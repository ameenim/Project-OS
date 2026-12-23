'use strict';
/* Schedule Check, the same check and layout as the web schedule: a score, task logic and coverage tiles,
   problems grouped by kind with Logic, Links and Overall filters, Fix buttons, and on Project OS projects the
   AI assistant ("Let the AI resolve it") right inside it. Also the Task Dependency dialog for a link line. */
const CHK_CAT = {
  logic: ['isolated', 'no_pred', 'no_succ', 'milestone_duration', 'long_lag', 'negative_lag', 'conflict', 'link', 'depth', 'duration', 'start', 'out_of_sequence'],
  links: ['del_unlinked', 'pay_unlinked', 'req_unlinked', 'risk_unlinked', 'pay_late_work', 'closed_open_tasks', 'ready_to_close', 'broken_link'],
  overall: ['over_contract', 'late', 'overdue', 'not_started', 'no_baseline', 'too_critical', 'no_owner'],
};
const CHK_TITLE = {
  isolated: 'Tasks with no links', no_pred: 'Tasks without a predecessor', no_succ: 'Tasks without a successor', milestone_duration: 'Milestones with a duration',
  long_lag: 'Very long lags', negative_lag: 'Overlapping links', conflict: 'Manual tasks that break their links', out_of_sequence: 'Finished before predecessors',
  link: 'Invalid links', depth: 'Too many levels', duration: 'Tasks without a duration', start: 'Tasks without a start date',
  del_unlinked: 'Deliverables without a task', pay_unlinked: 'Payments without a task', req_unlinked: 'Requirements without a task', risk_unlinked: 'Risks without a mitigation task',
  pay_late_work: 'Payments due before the work ends', closed_open_tasks: 'Closed deliverables with open tasks', ready_to_close: 'Deliverables ready to close', broken_link: 'Links to missing items',
  over_contract: 'Finishes after the contract end', late: 'Tasks finishing after the contract end', overdue: 'Late tasks', not_started: 'Tasks that should have started',
  no_baseline: 'No baseline', too_critical: 'Almost no slack', no_owner: 'Tasks without an owner',
};
const CHK_TEXT = {
  isolated: () => 'is not connected to any other task', no_pred: () => 'has no predecessor, so it will not move when earlier work slips',
  no_succ: () => 'has no successor, so a delay here does not reach the finish', milestone_duration: () => 'is a milestone but has a duration',
  long_lag: (p) => `has a lag of ${p.lag} days`, negative_lag: (p) => `starts ${Math.abs(p.lag)} days before its predecessor finishes`,
  conflict: () => 'is manual and starts before its predecessors finish', out_of_sequence: (p) => `is finished but its predecessor ${p.pred} is not`,
  del_unlinked: () => 'has no task delivering it', pay_unlinked: () => 'is not tied to a deliverable or a task', req_unlinked: () => 'is not covered by any task',
  risk_unlinked: () => 'has no mitigation task', pay_late_work: (p) => `is due ${fdate(p.due)} but the linked work finishes ${fdate(p.finish)}`,
  closed_open_tasks: () => 'is closed but its tasks are not all finished', ready_to_close: () => 'has all its tasks finished and can be closed',
  broken_link: () => 'is linked to an item that no longer exists', over_contract: (p) => `The schedule finishes ${fdate(p.finish)}, after the contract end ${fdate(p.end)}`,
  overdue: (p) => `finished on ${fdate(p.finish)} in the plan but is only ${p.pct}% done`, not_started: (p) => `should have started on ${fdate(p.start)}`,
  no_baseline: () => 'No baseline is saved yet. Set one to track slippage', too_critical: (p) => `${p.pct}% of the tasks are critical, so there is almost no slack`,
  no_owner: (p) => `${p.count} unfinished tasks have no owner`,
};
const SEV = { error: ['bad', 'Error'], warn: ['warn', 'Warning'], info: ['info', 'Note'] };
const FIXABLE = new Set(['isolated', 'no_pred', 'no_succ', 'overdue', 'milestone_duration', 'duration', 'conflict', 'not_started']);
const KIND = { deliverable: 'deliverable', milestone: 'payment milestone', requirement: 'requirement', risk: 'risk' };

function runCheck() {
  const d = Doc.d;
  return S.checkSchedule(d.tasks, Doc.proj(), { items: d.items || [], today: todayStr(), hasBaseline: d.tasks.some((t) => t.b_start) });
}

async function scheduleCheck({ runAi = false, cat = 'all' } = {}) {
  if (!Doc.d) return;
  let r; try { r = runCheck(); } catch (e) { return ask('The check could not run.', { detail: e.message, buttons: ['OK'], type: 'error' }); }
  const plat = isPlatform();
  const ai = { state: 'idle', data: null, done: new Set(), error: null }; // idle, running, ready
  let after = null; // what to do once the dialog has closed (open a task, link an item)

  const top = () => {
    const st = r.stats, sc = st.score, band = sc >= 85 ? ['', 'ok', 'Healthy schedule'] : sc >= 65 ? ['mid', 'warn', 'Needs attention'] : ['bad', 'bad', 'At risk'];
    const late = st.contract_end && st.finish && st.finish > st.contract_end;
    const tile = (label, v, sub, hint) => `<div class="chk-tile" title="${esc(hint)}"><span class="small muted">${esc(label)}</span><b>${v}</b><div class="bar-mini"><i style="width:${typeof v === 'string' && v.endsWith('%') ? v : '0%'}"></i></div><span class="small muted">${esc(sub)}</span></div>`;
    const cov = (k, label) => { const c = (st.coverage || {})[k] || { total: 0, linked: 0 }; return c.total ? tile(label, `${Math.round((100 * c.linked) / c.total)}%`, `${c.linked} of ${c.total} linked`, `How many open ${label.toLowerCase()} have a task`) : `<div class="chk-tile"><span class="small muted">${esc(label)}</span><b class="muted">None</b><span class="small muted">${plat ? 'Nothing open' : 'Only on Project OS projects'}</span></div>`; };
    return `<div class="chk-top"><div class="ring ${band[0]}" style="--v:${sc}"><b>${sc}</b></div><div class="grow"><span class="chip ${band[1]}">${band[2]}</span>
      <div style="margin-top:6px">${st.finish ? `Finishes <b>${esc(fdate(st.finish))}</b>` : 'No tasks yet'} ${st.contract_end ? `<span class="${late ? '' : 'muted'}" style="${late ? 'color:var(--danger)' : ''}">(contract end ${esc(fdate(st.contract_end))})</span>` : ''}</div>
      <div class="small muted" style="margin-top:2px">${r.errors} errors · ${r.warnings} warnings · ${r.infos} notes · ${st.tasks} tasks</div></div></div>
      <div class="chk-tiles">${tile('Task logic', `${st.logic_ok}%`, `${st.with_pred} with a predecessor, ${st.with_succ} with a successor`, 'Tasks that have a predecessor (or start the project) and a successor (or finish it)')}${cov('deliverable', 'Deliverables')}${cov('milestone', 'Payments')}${cov('requirement', 'Requirements')}</div>`;
  };
  const list = () => {
    const inCat = (i) => cat === 'all' || (CHK_CAT[cat] || []).includes(i.code);
    const counts = Object.fromEntries(['all', 'logic', 'links', 'overall'].map((k) => [k, r.issues.filter((i) => k === 'all' || (CHK_CAT[k] || []).includes(i.code)).length]));
    const chips = `<div class="chk-cats">${[['all', 'All'], ['logic', 'Logic'], ['links', 'Links'], ['overall', 'Overall']].map(([k, l]) => `<button type="button" class="fchip ${cat === k ? 'on' : ''}" data-cat="${k}">${l}<b>${counts[k]}</b></button>`).join('')}</div>`;
    const shown = r.issues.filter(inCat);
    if (!shown.length) return `${chips}<div class="empty"><div class="big">${icon('ontrack', 22)}</div>${r.issues.length ? 'Nothing in this group.' : 'No problems found. The schedule is in good shape.'}</div>`;
    const groups = new Map(); for (const i of shown) { if (!groups.has(i.code)) groups.set(i.code, []); groups.get(i.code).push(i); }
    const order = { error: 0, warn: 1, info: 2 };
    const html = [...groups.entries()].sort((a, b) => order[a[1][0].severity] - order[b[1][0].severity]).map(([code, rows]) => {
      const sev = SEV[rows[0].severity] || SEV.info; const open = ai.open && ai.open.has(code);
      const line = (i) => {
        const text = CHK_TEXT[code] ? CHK_TEXT[code](i.params || {}) : i.message || code.replace(/_/g, ' ');
        const subject = i.task_id != null ? `<b>${esc(i.task)}</b> ` : i.item_title ? `<b>${esc(i.item_title)}</b> <span class="small muted">${esc(KIND[i.kind] || '')}</span> ` : '';
        const fix = i.task_id != null && FIXABLE.has(code) && canEdit() ? `<button type="button" class="btn sm" data-fix="${i.task_id}">Fix</button>` : i.item_id != null && ['del_unlinked', 'pay_unlinked', 'req_unlinked', 'risk_unlinked'].includes(code) && canEdit() ? `<button type="button" class="btn sm" data-linkitem="${i.item_id}">Link to task</button>` : '';
        return `<div class="chk-row" ${i.task_id != null ? `data-goto="${i.task_id}" title="Double click to go to the task"` : ''}><div class="grow">${subject}${esc(text)}</div>${fix}</div>`;
      };
      return `<div class="chk-grp"><div class="chk-h"><span class="chip ${sev[0]}">${sev[1]}</span><b class="grow">${esc(CHK_TITLE[code] || code)}</b><span class="muted small">${rows.length}</span></div>${(open ? rows : rows.slice(0, 6)).map(line).join('')}${!open && rows.length > 6 ? `<button type="button" class="chk-more btn ghost sm" data-more="${code}">and ${rows.length - 6} more</button>` : ''}</div>`;
    }).join('');
    return chips + html;
  };
  // ----- the AI part -----
  const assistBox = () => {
    if (!plat) return '';
    const off = !App.online || !canEdit();
    if (ai.state === 'running') return `<div class="asst"><div class="spinner"></div><div class="grow"><b>The AI is checking the schedule...</b><div class="small muted">It reads every open finding and the tasks. This can take up to a minute.</div></div></div>`;
    if (ai.state !== 'ready') return `<div class="asst"><div class="asst-ic" style="color:var(--violet)">${icon('spark', 18)}</div><div class="grow"><b>Let the AI resolve it</b><div class="small muted">${off ? (!App.online ? 'Needs an internet connection.' : 'You can view this project but not change it.') : 'The AI links payments, deliverables, requirements and risks to tasks, adds missing predecessors and closes finished deliverables. It applies what it is sure about and suggests the rest. Your changes are synced first.'}</div>${ai.error ? `<div class="small" style="color:var(--danger);margin-top:4px">${esc(ai.error)}</div>` : ''}</div><button type="button" class="btn ai" data-ai="run" ${off ? 'disabled' : ''}>${icon('spark', 14)} Resolve with AI</button></div>`;
    const a = ai.data; const sugg = (a.suggestions || []).filter((x) => !ai.done.has(x.key));
    const note = ({ unavailable: 'The AI service was not available, so only simple name matching was used.', budget: 'Your organization has used its AI allowance, so only simple name matching was used.', bad_key: 'The AI service key or credit needs attention, so only simple name matching was used.' })[a.note];
    return `${(a.applied || []).length ? `<div class="asst-sec ok"><div class="asst-hd">${icon('ontrack', 15)}<b class="grow">The AI fixed ${a.applied.length} item${a.applied.length === 1 ? '' : 's'}</b>${a.token && !ai.undone ? '<button type="button" class="btn sm" data-ai="undo">Undo all</button>' : ai.undone ? '<span class="small muted">Undone</span>' : ''}</div>${a.applied.map((x) => `<div class="asst-row"><div class="grow">${esc(assistTitle(x))}<div class="small muted">${esc(x.reason || '')}</div></div></div>`).join('')}</div>` : ''}
      ${sugg.length ? `<div class="asst-sec"><div class="asst-hd">${icon('spark', 15)}<b class="grow">Suggested by the AI (${sugg.length})</b><button type="button" class="btn sm pri" data-ai="all">Apply all</button></div>${sugg.map((x) => `<div class="asst-row"><div class="grow">${esc(assistTitle(x))}<div class="small muted">${esc(x.reason || '')}</div></div><span class="chip ${x.confidence >= 0.8 ? 'ok' : 'info'}" title="How sure the AI is">${Math.round((x.confidence || 0) * 100)}%</span><button type="button" class="btn sm" data-apply="${esc(x.key)}">Apply</button><button type="button" class="btn sm ghost" data-dismiss="${esc(x.key)}">Dismiss</button></div>`).join('')}</div>` : !(a.applied || []).length ? '<div class="asst-sec"><div class="asst-row"><div class="grow muted">Nothing more can be fixed with confidence. The remaining findings need your decision.</div></div></div>' : ''}
      ${note ? `<p class="small muted">${esc(note)}</p>` : ''}<div style="text-align:right;margin-bottom:8px"><button type="button" class="btn sm" data-ai="run">${icon('spark', 13)} Check again with AI</button></div>`;
  };
  let api = null;
  const paint = () => { if (!api) return; api.$('#chkBody').innerHTML = `${top()}${assistBox()}${list()}`; };
  const recheck = () => { try { r = runCheck(); } catch (e) { /* keep the last result */ } paint(); };

  const runAssist = async () => {
    ai.state = 'running'; ai.error = null; paint();
    const d = Doc.d;
    if (!(await syncNow({ quiet: false }))) { ai.state = 'idle'; ai.error = 'Your changes could not be synced, so the AI did not run.'; return paint(); }
    const res = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/assist`, {});
    if (res.status !== 200) { ai.state = 'idle'; ai.error = await platformError(res, 'The AI could not run.'); return paint(); }
    ai.data = res.data; ai.state = 'ready'; ai.done = new Set(); ai.undone = false;
    if ((res.data.applied || []).length) await syncNow({ quiet: true });
    recheck();
  };
  const applyKeys = async (keys) => {
    const d = Doc.d; const actions = (ai.data.suggestions || []).filter((x) => keys.includes(x.key)).map(({ key, ...x }) => x);
    if (!actions.length) return;
    const ap = await DESK.api('POST', `/api/projects/${d.link.project_id}/schedule/assist/apply`, { actions });
    if (ap.status !== 200) { ai.error = await platformError(ap, 'The suggestions were not applied.'); ai.state = 'idle'; return paint(); }
    keys.forEach((k) => ai.done.add(k));
    await syncNow({ quiet: true }); toast(`${ap.data.applied} change${ap.data.applied === 1 ? '' : 's'} applied`, 'ok'); recheck();
  };

  await dialog({ title: 'Schedule Check', width: 760, buttons: [{ id: 'cancel', label: 'Close', primary: true }],
    left: '<span class="small muted">Double click a row to go to the task. The check runs on this computer and works offline.</span>',
    body: '<div id="chkBody" style="max-height:min(62vh,560px);overflow:auto;padding-right:4px"></div>',
    onOpen: (a) => {
      api = a; paint();
      a.el.addEventListener('click', async (e) => {
        const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; return paint(); }
        const m = e.target.closest('[data-more]'); if (m) { ai.open = ai.open || new Set(); ai.open.add(m.dataset.more); return paint(); }
        const f = e.target.closest('[data-fix]'); if (f) { after = { fix: Number(f.dataset.fix) }; return a.close(null); }
        const li = e.target.closest('[data-linkitem]'); if (li) { after = { link: Number(li.dataset.linkitem) }; return a.close(null); }
        const b = e.target.closest('[data-ai]');
        if (b) {
          if (b.dataset.ai === 'run') return runAssist();
          if (b.dataset.ai === 'all') return applyKeys((ai.data.suggestions || []).filter((x) => !ai.done.has(x.key)).map((x) => x.key));
          if (b.dataset.ai === 'undo') { const u = await DESK.api('POST', `/api/projects/${Doc.d.link.project_id}/schedule/assist/undo`, { token: ai.data.token }); if (u.status === 200) { ai.undone = true; await syncNow({ quiet: true }); toast('The AI changes were undone', 'ok'); recheck(); } else { ai.error = await platformError(u, 'The changes could not be undone.'); ai.state = 'idle'; paint(); } return; }
        }
        const ap = e.target.closest('[data-apply]'); if (ap) return applyKeys([ap.dataset.apply]);
        const di = e.target.closest('[data-dismiss]'); if (di) { ai.done.add(di.dataset.dismiss); return paint(); }
      });
      a.el.addEventListener('dblclick', (e) => { const g = e.target.closest('[data-goto]'); if (g) { after = { go: Number(g.dataset.goto) }; a.close(null); } });
      if (runAi && plat && App.online && canEdit()) runAssist();
    } });
  if (!after) return;
  if (after.go != null && Doc.byId.has(after.go)) { select(after.go); CMD.scrollTo(); return; }
  if (after.fix != null && Doc.byId.has(after.fix)) { select(after.fix); await taskInfo(after.fix, 'pred'); return scheduleCheck({ cat }); }
  if (after.link != null) { await linkItemToTask(after.link); return scheduleCheck({ cat }); }
}
// one line per assistant action, the same wording as the web
function assistTitle(x) {
  const q = (v) => `"${v || '?'}"`;
  if (x.type === 'dep') return `Make ${q(x.task_name)} follow ${q(x.pred_name)}`;
  if (x.type === 'link') return `Link the ${KIND[x.kind] || 'item'} ${q(x.item_title)} to ${(x.task_names || []).map(q).join(', ')}`;
  if (x.type === 'duration') return `Set the milestone ${q(x.task_name)} to zero days`;
  if (x.type === 'unlink') return `Remove a broken link from ${q(x.task_name)}`;
  if (x.type === 'close') return `Close the deliverable ${q(x.item_title)}`;
  return 'Schedule fix';
}
// links a deliverable, payment, requirement or risk to a task picked from the list
async function linkItemToTask(itemId) {
  const it = (Doc.d.items || []).find((i) => i.id === itemId); if (!it) return;
  const leaves = Doc.computed.filter((c) => !c.summary);
  const pick = await dialog({ title: `Link ${KIND[it.kind] || 'item'} to a task`, width: 460,
    body: `<p style="margin-top:0"><b>${esc(it.title)}</b></p><label class="fld"><span>Task</span><select id="liTask">${leaves.map((c) => `<option value="${c.id}">${c.row}  ${esc(c.name)}</option>`).join('')}</select></label><p class="small muted">The link reaches Project OS when you sync.</p>`,
    onButton: (b, a) => (b === 'ok' ? Number(a.$('#liTask').value) : undefined) });
  if (pick == null) return;
  const t = Doc.task(pick);
  if (it.kind === 'deliverable' && !t.deliverable_id) Doc.update(pick, { deliverable_id: it.id }, 'Link deliverable');
  else Doc.update(pick, { links: [...new Set([...(t.links || []), it.id])] }, 'Link item');
  toast(`Linked to "${t.name}"`, 'ok');
}

// ---------- Task Dependency (double click a link line, like Project) ----------
async function linkDialog(succId, predId) {
  const s = Doc.task(succId), p = Doc.task(predId); if (!s || !p) return;
  const dep = (s.deps || []).find((x) => x.id === predId); if (!dep) return;
  const ro = !canEdit();
  const r = await dialog({ title: 'Task Dependency', width: 460,
    buttons: [{ id: 'ok', label: 'OK', primary: true, disabled: ro }, { id: 'del', label: 'Delete', danger: true, disabled: ro }, { id: 'cancel', label: 'Cancel' }],
    body: `<div class="fld"><span>From</span><div><b>${Doc.rowOf(predId)}</b>  ${esc(p.name)}</div></div><div class="fld"><span>To</span><div><b>${Doc.rowOf(succId)}</b>  ${esc(s.name)}</div></div>
      <div style="display:grid;grid-template-columns:1fr 120px;gap:10px"><label class="fld"><span>Type</span><select id="ldType" ${ro ? 'disabled' : ''}>${[['FS', 'Finish-to-Start (FS)'], ['SS', 'Start-to-Start (SS)'], ['FF', 'Finish-to-Finish (FF)'], ['SF', 'Start-to-Finish (SF)']].map(([v, l]) => `<option value="${v}" ${(dep.type || 'FS') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="fld"><span>Lag (days)</span><input id="ldLag" type="number" step="1" value="${dep.lag || 0}" ${ro ? 'disabled' : ''}></label></div><p class="small muted">A negative lag lets the task overlap its predecessor.</p>`,
    onButton: (b, a) => (b === 'ok' ? { type: a.$('#ldType').value, lag: Math.round(Number(a.$('#ldLag').value) || 0) } : b === 'del' ? { del: true } : undefined) });
  if (!r) return;
  const next = r.del ? (s.deps || []).filter((x) => x.id !== predId) : (s.deps || []).map((x) => (x.id === predId ? { ...x, type: r.type, lag: r.lag } : x));
  if (!r.del) { const errs = S.validateLinks(Doc.d.tasks, succId, next); if (errs.length) return ask(errs[0], { buttons: ['OK'], type: 'warning' }); }
  applyWithImpact(succId, { deps: next }, r.del ? 'Delete link' : 'Change link');
}
