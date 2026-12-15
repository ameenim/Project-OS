/* Organization screen: Integrations. An Admin connects the organization's Jira once and turns off the Jira projects that must
   stay private. A PMO Director and a Program Manager see the status only. Project Managers add the link in the project. */
(function () {
  'use strict';
  const PM = window.PM;
  const { esc, t, icon } = PM;
  const $c = () => document.getElementById('content');
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const api = (...a) => PM.api(...a);

  Object.assign(PM.I18N.en, {
    oi_title: 'Integrations', oi_sub: 'Connect the tools {org} uses. These settings apply only to this organization.', oi_sub_read: 'The tools {org} uses. An admin manages them.',
    oi_connected: 'Connected', oi_off: 'Not connected', oi_error: 'Needs attention', oi_connect: 'Connect Jira', oi_again: 'Connect again',
    oi_off_admin: 'Sign in once for the whole organization. After that, project managers only add the Jira link of their project.',
    oi_off_read: 'An organization admin can connect Jira here.', oi_not_ready: 'Jira is not switched on for this platform yet. Ask the platform owner to finish the one time setup.',
    oi_read_only: 'Read only. Last checked {d}.', oi_error_hint: 'Jira did not accept the last request. Check the connection, or connect again.', oi_error_read: 'Jira did not accept the last request, so sync is paused. An organization admin can fix it here.', oi_check: 'Check connection', oi_check_ok: 'The connection works',
    oi_disconnect: 'Disconnect', oi_disconnect_q: 'Disconnect Jira for the whole organization? Jira sync stops for every project. Saved work stays.', oi_disconnected: 'Jira is disconnected', oi_site: 'Jira site',
    oi_c_lead: 'You sign in once for all of {org}.', oi_c_1: 'Use a Jira account made for this, and not your own. If you use your own, sync stops when you leave.',
    oi_c_2: 'Every project this account can read will be allowed. Do not give it access to projects that must stay private.', oi_c_3: 'Project OS only reads. It cannot change anything in Jira.',
    oi_c_open: 'Sign in to Jira', oi_c_wait: 'Waiting for you to finish in the Jira window', oi_c_wait_hint: 'Keep this page open.', oi_c_blocked: 'The browser blocked the window. Allow pop ups for this site and try again.',
    oi_c_done: 'Jira is connected. Turn off any projects that must stay private.', oi_projects: 'Jira projects', oi_projects_hint: 'All projects are allowed, including new ones added in Jira later. Turn off the ones project managers should not link, such as HR or finance.',
    oi_all_on: 'All allowed', oi_n_off: '{n} turned off', oi_search: 'Find a Jira project', oi_linked_1: 'Linked to 1 project', oi_linked: 'Linked to {n} projects', oi_not_linked: 'Not linked yet', oi_more: 'Show more', oi_none: 'No Jira project matches.', oi_too_many: 'The first 500 projects are shown.',
    oi_off_q: 'Turn off {name}? Jira sync pauses for the projects linked to it. Saved work stays.', oi_turn_off: 'Turn off', oi_is_off: '{name} is turned off', oi_is_on: '{name} is allowed', oi_switch: 'Allow {name}',
    oi_requests: 'Requests', oi_asked: 'Asked by {who} for {project}', oi_allow: 'Allow', oi_decline: 'Decline', oi_declined: 'The request was declined', oi_unknown: 'Not found in your Jira',
    oi_history: 'History', oi_h_connected: 'Connected Jira', oi_h_disconnected: 'Disconnected Jira', oi_h_site_changed: 'Changed the Jira site', oi_h_project_on: 'Allowed {key}', oi_h_project_off: 'Turned off {key}', oi_h_request_declined: 'Declined the request for {key}', oi_h_project_requested: 'Asked for {key}',
  });
  Object.assign(PM.I18N.ar, {
    oi_title: 'التكاملات', oi_sub: 'اربط الأدوات التي تستخدمها {org}. تنطبق هذه الإعدادات على هذه المؤسسة فقط.', oi_sub_read: 'الأدوات التي تستخدمها {org}. يديرها مدير المؤسسة.',
    oi_connected: 'متصل', oi_off: 'غير متصل', oi_error: 'يحتاج إلى انتباه', oi_connect: 'ربط Jira', oi_again: 'الربط مجددا',
    oi_off_admin: 'سجّل الدخول مرة واحدة للمؤسسة كلها. بعد ذلك يضيف مديرو المشاريع رابط Jira لمشروعهم فقط.',
    oi_off_read: 'يمكن لمدير المؤسسة ربط Jira من هنا.', oi_not_ready: 'لم يتم تفعيل Jira على هذه المنصة بعد. اطلب من مالك المنصة إكمال الإعداد لمرة واحدة.',
    oi_read_only: 'للقراءة فقط. آخر فحص {d}.', oi_error_hint: 'لم يقبل Jira آخر طلب. افحص الاتصال أو اربطه مجددا.', oi_error_read: 'لم يقبل Jira آخر طلب، لذلك توقفت المزامنة. يمكن لمدير المؤسسة إصلاح ذلك من هنا.', oi_check: 'فحص الاتصال', oi_check_ok: 'الاتصال يعمل',
    oi_disconnect: 'قطع الاتصال', oi_disconnect_q: 'هل تريد قطع اتصال Jira للمؤسسة كلها؟ تتوقف مزامنة Jira لكل المشاريع ويبقى العمل المحفوظ.', oi_disconnected: 'تم قطع اتصال Jira', oi_site: 'موقع Jira',
    oi_c_lead: 'تسجّل الدخول مرة واحدة لكل {org}.', oi_c_1: 'استخدم حساب Jira مخصصا لهذا الغرض وليس حسابك الشخصي. إذا استخدمت حسابك فستتوقف المزامنة عند مغادرتك.',
    oi_c_2: 'سيُسمح بكل مشروع يستطيع هذا الحساب قراءته. لا تمنحه الوصول إلى المشاريع التي يجب أن تبقى خاصة.', oi_c_3: 'نظام Project OS يقرأ فقط ولا يمكنه تغيير أي شيء في Jira.',
    oi_c_open: 'تسجيل الدخول إلى Jira', oi_c_wait: 'بانتظار إكمال الخطوات في نافذة Jira', oi_c_wait_hint: 'اترك هذه الصفحة مفتوحة.', oi_c_blocked: 'حظر المتصفح النافذة. اسمح بالنوافذ المنبثقة لهذا الموقع وحاول مجددا.',
    oi_c_done: 'تم ربط Jira. أوقف المشاريع التي يجب أن تبقى خاصة.', oi_projects: 'مشاريع Jira', oi_projects_hint: 'كل المشاريع مسموحة، بما فيها المشاريع التي تُضاف إلى Jira لاحقا. أوقف ما لا ينبغي لمديري المشاريع ربطه مثل الموارد البشرية أو المالية.',
    oi_all_on: 'الكل مسموح', oi_n_off: '{n} موقوفة', oi_search: 'ابحث عن مشروع Jira', oi_linked_1: 'مرتبط بمشروع واحد', oi_linked: 'مرتبط بعدد {n} من المشاريع', oi_not_linked: 'غير مرتبط بعد', oi_more: 'عرض المزيد', oi_none: 'لا يوجد مشروع Jira مطابق.', oi_too_many: 'تظهر أول 500 مشروع.',
    oi_off_q: 'هل تريد إيقاف {name}؟ تتوقف مزامنة Jira مؤقتا للمشاريع المرتبطة به ويبقى العمل المحفوظ.', oi_turn_off: 'إيقاف', oi_is_off: 'تم إيقاف {name}', oi_is_on: 'تم السماح بـ {name}', oi_switch: 'السماح بـ {name}',
    oi_requests: 'الطلبات', oi_asked: 'طلبه {who} لمشروع {project}', oi_allow: 'سماح', oi_decline: 'رفض', oi_declined: 'تم رفض الطلب', oi_unknown: 'غير موجود في Jira لديكم',
    oi_history: 'السجل', oi_h_connected: 'ربط Jira', oi_h_disconnected: 'قطع اتصال Jira', oi_h_site_changed: 'غيّر موقع Jira', oi_h_project_on: 'سمح بـ {key}', oi_h_project_off: 'أوقف {key}', oi_h_request_declined: 'رفض طلب {key}', oi_h_project_requested: 'طلب {key}',
  });

  const PAGE = 8;
  const when = (v) => { try { return new Date(v).toLocaleString(document.documentElement.lang === 'ar' ? 'ar' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
  const bare = (u) => String(u || '').replace(/^https:\/\//, '');

  async function integrations(wid) {
    PM.shell('org_integrations', '');
    const alive = () => location.hash.startsWith(`#/organization/${wid}/integrations`);
    $c().innerHTML = `<div class="page org-page"><div class="card">${PM.skeleton ? PM.skeleton.list(4) : ''}</div></div>`;
    let o, j, list = null, listErr = '', more = false, find = '', shown = PAGE;
    const base = `/api/orgs/${wid}/jira`;
    const reload = async () => { j = (await api('GET', base)).jira; };
    const loadList = async () => {
      if (!j.can_manage || !j.connected) { list = null; return; }
      try { const r = await api('GET', `${base}/projects`); list = r.projects; more = r.more; listErr = ''; } catch (e) { list = []; listErr = e.message; }
    };
    try { o = await api('GET', `/api/orgs/${wid}`); await reload(); } catch (e) { if (alive()) $c().innerHTML = `<div class="page org-page"><div class="card empty">${esc(e.message)}</div></div>`; return; }

    const nameOf = (key) => { const p = (list || []).find((x) => x.key === key); return p ? `${p.name} (${key})` : key; };
    const connection = () => {
      const bad = j.connected && j.status === 'error';
      const chip = !j.connected ? `<span class="chip">${esc(t('oi_off'))}</span>` : bad ? `<span class="chip amber">${icon('alert')}${esc(t('oi_error'))}</span>` : `<span class="chip green">${icon('check')}${esc(t('oi_connected'))}</span>`;
      const top = `<div class="card-head"><h3>Jira</h3>${chip}</div>`;
      if (!j.connected) return `<div class="card">${top}<p class="muted">${esc(t(!j.can_manage ? 'oi_off_read' : j.available ? 'oi_off_admin' : 'oi_not_ready'))}</p>${j.can_manage && j.available ? `<button class="btn primary" type="button" id="oiConnect">${icon('link')}${esc(t('oi_connect'))}</button>` : ''}</div>`;
      const site = j.can_manage && j.sites.length > 1 ? `<label class="f oi-site">${esc(t('oi_site'))}<select id="oiSite">${j.sites.map((s) => `<option value="${esc(s.id)}" ${s.id === j.site_id ? 'selected' : ''}>${esc(s.name)} (${esc(bare(s.url))})</option>`).join('')}</select></label>` : '';
      const acts = j.can_manage ? `<button class="btn sm" type="button" id="oiTest">${esc(t('oi_check'))}</button>${bad && j.available ? `<button class="btn sm" type="button" id="oiConnect">${esc(t('oi_again'))}</button>` : ''}<button class="btn sm ghost" type="button" id="oiOff">${esc(t('oi_disconnect'))}</button>` : '';
      return `<div class="card">${top}<div class="conn-row"><div class="avatar conn-ic">${icon('jira')}</div><div class="grow"><div class="conn-name"><bdi>${esc(j.site)}</bdi></div><div class="small muted">${esc(t('oi_read_only', { d: when(j.checked_at) }))}</div></div>${acts}</div>
        ${bad ? `<div class="banner warn mt small">${icon('alert')}<div>${esc(t(j.can_manage ? 'oi_error_hint' : 'oi_error_read'))}</div></div>` : ''}${site}</div>`;
    };
    const requests = () => {
      if (!j.can_manage || !j.connected || !j.requests.length) return '';
      return `<div class="card mt"><div class="card-head"><h3>${esc(t('oi_requests'))}</h3><span class="chip amber">${j.requests.length}</span></div>${j.requests.map((r) => {
        const known = !list || listErr || more || list.some((p) => p.key === r.key);
        return `<div class="row wrap"><div class="grow"><b>${esc(nameOf(r.key))}</b><div class="small muted">${esc(t('oi_asked', { who: r.asked_by, project: r.project }))}${known ? '' : `. ${esc(t('oi_unknown'))}`}</div></div><button class="btn sm" type="button" data-decline="${esc(r.id)}">${esc(t('oi_decline'))}</button>${known ? `<button class="btn sm tonal" type="button" data-allow="${esc(r.key)}">${esc(t('oi_allow'))}</button>` : ''}</div>`;
      }).join('')}</div>`;
    };
    const rowsHtml = () => {
      const q = find.trim().toLowerCase(), hit = list.filter((p) => !q || `${p.name} ${p.key}`.toLowerCase().includes(q));
      if (!hit.length) return `<p class="muted">${esc(t('oi_none'))}</p>`;
      return hit.slice(0, shown).map((p) => `<div class="row"><div class="grow"><b>${esc(p.name)}</b> <span class="small muted"><bdi>${esc(p.key)}</bdi></span><div class="small muted">${esc(p.linked ? t(p.linked === 1 ? 'oi_linked_1' : 'oi_linked', { n: p.linked }) : t('oi_not_linked'))}</div></div><label class="switch"><input type="checkbox" data-key="${esc(p.key)}" ${p.allowed ? 'checked' : ''} aria-label="${esc(t('oi_switch', { name: p.name }))}"><span></span></label></div>`).join('')
        + (hit.length > shown ? `<button class="btn sm ghost" type="button" id="oiMore">${esc(t('oi_more'))}</button>` : '');
    };
    const projects = () => {
      if (!j.can_manage || !j.connected) return '';
      const off = j.blocked.length;
      const body = !list ? (PM.skeleton ? PM.skeleton.list(4) : '') : listErr ? `<div class="banner warn small">${icon('alert')}<div>${esc(listErr)}</div></div>`
        : `${list.length > PAGE ? `<input type="search" id="oiFind" value="${esc(find)}" placeholder="${esc(t('oi_search'))}" aria-label="${esc(t('oi_search'))}">` : ''}<div id="oiRows">${rowsHtml()}</div>${more ? `<p class="small muted">${esc(t('oi_too_many'))}</p>` : ''}`;
      return `<div class="card mt"><div class="card-head"><h3>${esc(t('oi_projects'))}</h3><span class="chip">${esc(off ? t('oi_n_off', { n: off }) : t('oi_all_on'))}</span></div><p class="muted small">${esc(t('oi_projects_hint'))}</p>${body}</div>`;
    };
    const history = () => (!j.can_manage || !j.history.length ? '' : `<details class="card mt oi-history"><summary>${esc(t('oi_history'))}</summary>${j.history.map((h) => `<div class="row small"><div class="grow"><b>${esc(t('oi_h_' + h.action.replace('jira.', ''), { key: h.key || '' }))}</b><div class="muted">${esc(h.actor)}</div></div><span class="muted">${esc(when(h.at))}</span></div>`).join('')}</details>`);

    const paint = () => {
      if (!alive()) return;
      $c().innerHTML = `<div class="page org-page"><div class="page-head"><div class="grow"><div class="small muted">${esc(t('nav_org'))} / ${esc(t('oi_title'))}</div><h1>${esc(t('oi_title'))}</h1><p class="muted">${esc(t(j.can_manage ? 'oi_sub' : 'oi_sub_read', { org: o.name }))}</p></div></div>${connection()}${requests()}${projects()}${history()}</div>`;
      bind();
    };
    const full = async () => { await reload(); await loadList(); paint(); };
    const setKey = async (key, allowed, undo) => {
      const name = nameOf(key);
      await api('PUT', `${base}/projects`, { key, allowed });
      await full();
      PM.toast(t(allowed ? 'oi_is_on' : 'oi_is_off', { name }), 'ok', undo ? { label: t('undo'), fn: () => setKey(key, !allowed, false).catch((e) => PM.toast(e.message, 'err')) } : undefined);
    };
    function bindRows() {
      $$('[data-key]', $c()).forEach((i) => {
        i.onchange = async () => {
          const p = list.find((x) => x.key === i.dataset.key), allowed = i.checked;
          i.disabled = true;
          if (!allowed && p.linked && !(await PM.confirmDlg({ title: t('oi_turn_off'), message: esc(t('oi_off_q', { name: p.name })), ok: t('oi_turn_off'), danger: true }))) { i.checked = true; i.disabled = false; return; }
          try { await setKey(p.key, allowed, true); } catch (e) { i.checked = !allowed; i.disabled = false; PM.toast(e.message, 'err'); }
        };
      });
      if ($('#oiMore')) $('#oiMore').onclick = () => { shown += 25; $('#oiRows').innerHTML = rowsHtml(); bindRows(); };
    }
    function bind() {
      bindRows();
      if ($('#oiConnect')) $('#oiConnect').onclick = connect;
      if ($('#oiFind')) $('#oiFind').oninput = (e) => { find = e.target.value; shown = PAGE; $('#oiRows').innerHTML = rowsHtml(); bindRows(); };
      if ($('#oiTest')) $('#oiTest').onclick = () => PM.busy($('#oiTest'), async () => {
        try { await api('POST', `${base}/test`, {}); PM.toast(t('oi_check_ok'), 'ok'); } catch (e) { PM.toast(e.message, 'err'); }
        await full();
      });
      if ($('#oiOff')) $('#oiOff').onclick = async () => {
        if (!(await PM.confirmDlg({ title: t('oi_disconnect'), message: esc(t('oi_disconnect_q')), ok: t('oi_disconnect'), danger: true }))) return;
        try { await api('DELETE', base); await full(); PM.toast(t('oi_disconnected'), 'ok'); } catch (e) { PM.toast(e.message, 'err'); }
      };
      if ($('#oiSite')) $('#oiSite').onchange = async (e) => {
        e.target.disabled = true;
        try { await api('POST', `${base}/site`, { site_id: e.target.value }); } catch (x) { PM.toast(x.message, 'err'); }
        await full().catch((x) => PM.toast(x.message, 'err'));
      };
      $$('[data-allow]', $c()).forEach((b) => { b.onclick = () => PM.busy(b, () => setKey(b.dataset.allow, true, false)); });
      $$('[data-decline]', $c()).forEach((b) => { b.onclick = () => PM.busy(b, async () => { await api('DELETE', `${base}/requests/${b.dataset.decline}`); await full(); PM.toast(t('oi_declined'), 'ok'); }); });
    }

    // Sign in happens in a Jira window. This page waits, then shows the projects so the Admin can turn off the private ones.
    function connect() {
      let poll = null, popup = null, done = false;
      const before = j.checked_at;
      const m = PM.modal({ title: t('oi_connect'), size: 'md', onClose: () => stop(), body: `<p>${esc(t('oi_c_lead', { org: o.name }))}</p><ul class="cw-list"><li>${esc(t('oi_c_1'))}</li><li>${esc(t('oi_c_2'))}</li><li>${esc(t('oi_c_3'))}</li></ul><div id="oiWait" role="status"></div>`,
        footer: `<button class="btn" data-close>${esc(t('cancel'))}</button><button class="btn primary" id="oiGo">${icon('link')}${esc(t('oi_c_open'))}</button>` });
      function stop() { clearInterval(poll); poll = null; window.removeEventListener('message', onMsg); }
      const say = (text) => { m.$('#oiWait').innerHTML = `<div class="banner warn small">${icon('alert')}<div>${esc(text)}</div></div>`; };
      const arrived = async () => {
        if (done) return;
        done = true; stop(); m.close();
        try { PM.state.status = (await api('GET', '/api/me')).status; } catch (e) { /* refreshed on the next load */ }
        try { await full(); PM.toast(t('oi_c_done'), 'ok'); } catch (e) { PM.toast(e.message, 'err'); }
      };
      function onMsg(e) {
        if (e.origin !== location.origin || !e.data || e.data.pmConnect !== 'jira') return;
        if (e.data.ok) arrived(); else { stop(); say(e.data.msg || t('oi_error_hint')); }
      }
      m.$('#oiGo').onclick = () => {
        // opened right on the click, before any waiting, so the browser does not block it
        popup = window.open('', 'pm_connect', 'width=520,height=680');
        if (!popup) return say(t('oi_c_blocked'));
        PM.busy(m.$('#oiGo'), async () => {
          try {
            const r = await api('POST', `${base}/start`, {});
            // only the browser that holds this cookie may finish the sign in
            document.cookie = `pm_oauth=${r.state}; path=/oauth; max-age=600; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
            popup.location.href = r.url;
          } catch (e) { popup.close(); return say(e.message); }
          stop();
          window.addEventListener('message', onMsg);
          m.$('#oiWait').innerHTML = `<div class="cx-wait">${PM.loader.html({ size: 'sm' })}<div><b>${esc(t('oi_c_wait'))}</b><div class="small muted">${esc(t('oi_c_wait_hint'))}</div></div></div>`;
          poll = setInterval(async () => {
            try { const x = (await api('GET', base)).jira; if (x.connected && x.status === 'ok' && x.checked_at !== before) arrived(); } catch (e) { /* keep waiting */ }
          }, 3000);
        });
      };
      m.$('#oiGo').focus();
    }

    paint();
    if (j.can_manage && j.connected) { await loadList(); paint(); }
  }

  PM.orgUi.integrations = integrations;
})();
