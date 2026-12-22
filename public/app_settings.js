/* Settings: one page with a section menu. "You" holds what belongs to the person, "Organization" what belongs to everyone in
   the organization. The settings of a project stay in the project, in its Settings tab, and use the same menu and the same
   saving rule: a switch or a list saves at once, a text form shows Save and Discard once something changed, and leaving with
   unsaved changes asks first. The menu only decides what is offered. The server checks every change again. */
(function () {
  'use strict';
  const PM = window.PM;
  const { esc, t, icon, $, $$, api, toast, modal, busy, state: S } = PM;

  Object.assign(PM.I18N.en, {
    nav_settings: 'Settings', st_you: 'You', st_you_sub: 'Only you', st_org_sub: 'Everyone in {name}', st_section: 'Section',
    st_profile: 'Profile', st_profile_p: 'Who you are in Project OS.', st_preferences: 'Preferences', st_preferences_p: 'How Project OS looks for you. The switches in the side menu change the same values.',
    st_notifications: 'Notifications', st_notifications_p: 'Security emails, shared reports and invitations always arrive.', st_security: 'Security', st_security_p: 'Changing your password signs out your other devices.',
    st_connections: 'Connections', st_connections_p: 'Connect your accounts once. Every project can then read updates from them.', st_agent_rules: 'Agent rules', st_agent_rules_p: 'What agents may do for you. Every change is saved at once.',
    st_data: 'Data and sharing', st_data_p: 'Keep a copy of your projects and control the links you shared.', st_billing: 'Plan and billing', st_billing_p: 'Your own plan, usage and invoices.',
    st_general: 'General', st_org_general_p: 'Details that everyone in the organization sees.', st_logo: 'Organization logo', st_logo_p: 'Shown at the top of the side menu and on reports for everyone in {name}. Without a logo, everyone sees the Project OS logo.', st_org_name: 'Organization name', st_people: 'People and access', st_integrations: 'Integrations', st_ai: 'AI and agents', st_ai_p: 'Limits that apply to everyone. A person can only choose stricter ones.',
    st_plan: 'Plan and usage', st_plan_p: 'Seats, shared AI units and billing history.', st_org_security: 'Security and audit', st_org_security_p: 'Automatic user setup and a record of every sensitive change.',
    st_photo: 'Photo', st_mobile_h: 'With the country code, for example +971501234567.', st_save: 'Save changes', st_discard: 'Discard', st_unsaved: 'You have unsaved changes', st_email_h: 'The address you sign in with.',
    st_leave_q: 'Save your changes?', st_leave_p: 'You changed this section and did not save it.', st_stay: 'Stay here',
    st_turn_off: 'Turn off', st_cap: 'Limit per member each period', st_scim_url: 'Address', st_scim_token: 'Token', st_ai_off_q: 'Turn off AI for everyone?', st_ai_off_p: 'Nobody in the organization can use AI until you turn it on again.', st_cap_h: 'In AI units. Enter 0 for no limit.',
    st_scim_rep_q: 'Replace the SCIM token?', st_scim_rep_p: 'The current token stops working at once, so update your identity provider.', st_scim_rev_q: 'Turn off automatic user setup?', st_scim_rev_p: 'Your identity provider can no longer add or remove people here.',
    st_org_limit: 'Limited by your organization: {v}', st_kill_q: 'Switch off all agents?', st_kill_p: 'Agents stop for everyone these rules apply to.', st_no_rules: 'You do not manage agent rules in this organization.', st_agents_link: 'Agent rules',
    st_p_title: 'Project settings', st_p_sub: 'Only this project', st_p_general_p: 'Name, client, value and dates.', st_p_calendar: 'Calendar', st_p_team: 'Team directory', st_p_team_p: 'Names used to match tasks and messages. Being listed here gives no access to the project.', st_p_team_h: 'People on this project',
    st_p_access: 'Access', st_p_links: 'Links and sync', st_p_links_p: 'Where the project lives and how it stays up to date.', st_p_links_h: 'Links', st_p_export: 'Export', st_p_end: 'Archive or delete', st_p_end_p: 'Archive keeps everything. Delete cannot be undone.',
    st_days: 'Working days', st_days_min: 'Choose at least one working day.', st_hours: 'Working hours', st_hours_p: 'Used only in the text of generated documents. They do not change dates.', st_no_cur: 'Not set',
    st_auto: 'Apply updates automatically', st_thr: 'Apply only when the AI is at least this sure', st_thr_n: '{n}% sure',
    st_archive: 'Archive project', st_archive_h: 'Takes the project off the dashboards and alerts. You can bring it back at any time.', st_archive_q: 'Archive this project?', st_archive_p: '{name} leaves the dashboards and alerts. Nothing is deleted.', st_archived_h: 'This project is archived. It is not on the dashboards and sends no alerts.', st_restore: 'Bring back', st_archived_ok: 'Project archived', st_restored_ok: 'Project is active again',
    st_viewonly: 'View only. You need edit access to this project to change it.',
  });
  Object.assign(PM.I18N.ar, {
    nav_settings: 'الإعدادات', st_you: 'أنت', st_you_sub: 'أنت فقط', st_org_sub: 'كل من في {name}', st_section: 'القسم',
    st_profile: 'الملف الشخصي', st_profile_p: 'بياناتك في Project OS.', st_preferences: 'التفضيلات', st_preferences_p: 'كيف يظهر Project OS لك. مفاتيح القائمة الجانبية تغير القيم نفسها.',
    st_notifications: 'الإشعارات', st_notifications_p: 'رسائل الأمان والتقارير المشتركة والدعوات تصل دائما.', st_security: 'الأمان', st_security_p: 'تغيير كلمة المرور يسجل خروج أجهزتك الأخرى.',
    st_connections: 'الاتصالات', st_connections_p: 'اربط حساباتك مرة واحدة ثم تقرأ كل المشاريع التحديثات منها.', st_agent_rules: 'قواعد الوكلاء', st_agent_rules_p: 'ما يمكن للوكلاء فعله نيابة عنك. يحفظ كل تغيير فورا.',
    st_data: 'البيانات والمشاركة', st_data_p: 'احتفظ بنسخة من مشاريعك وتحكم في الروابط التي شاركتها.', st_billing: 'الباقة والفوترة', st_billing_p: 'باقتك واستخدامك وفواتيرك.',
    st_general: 'عام', st_org_general_p: 'بيانات يراها كل من في المؤسسة.', st_logo: 'شعار المؤسسة', st_logo_p: 'يظهر أعلى القائمة الجانبية وفي التقارير لكل من في {name}. بدون شعار يرى الجميع شعار Project OS.', st_org_name: 'اسم المؤسسة', st_people: 'الأشخاص والصلاحيات', st_integrations: 'التكاملات', st_ai: 'الذكاء الاصطناعي والوكلاء', st_ai_p: 'حدود تطبق على الجميع. يمكن للشخص اختيار حدود أشد فقط.',
    st_plan: 'الباقة والاستخدام', st_plan_p: 'المقاعد ووحدات الذكاء الاصطناعي المشتركة وسجل الفوترة.', st_org_security: 'الأمان والتدقيق', st_org_security_p: 'إعداد المستخدمين تلقائيا وسجل لكل تغيير حساس.',
    st_photo: 'الصورة', st_mobile_h: 'مع رمز الدولة، مثل 971501234567+.', st_save: 'حفظ التغييرات', st_discard: 'تجاهل', st_unsaved: 'لديك تغييرات غير محفوظة', st_email_h: 'العنوان الذي تسجل الدخول به.',
    st_leave_q: 'حفظ تغييراتك؟', st_leave_p: 'غيرت هذا القسم ولم تحفظه.', st_stay: 'البقاء هنا',
    st_turn_off: 'إيقاف', st_cap: 'حد لكل عضو في كل فترة', st_scim_url: 'العنوان', st_scim_token: 'الرمز', st_ai_off_q: 'إيقاف الذكاء الاصطناعي للجميع؟', st_ai_off_p: 'لن يستطيع أحد في المؤسسة استخدام الذكاء الاصطناعي حتى تشغله مرة أخرى.', st_cap_h: 'بوحدات الذكاء الاصطناعي. أدخل 0 لعدم وضع حد.',
    st_scim_rep_q: 'استبدال رمز SCIM؟', st_scim_rep_p: 'سيتوقف الرمز الحالي فورا، لذلك حدث مزود الهوية لديك.', st_scim_rev_q: 'إيقاف إعداد المستخدمين تلقائيا؟', st_scim_rev_p: 'لن يستطيع مزود الهوية إضافة الأشخاص أو إزالتهم هنا.',
    st_org_limit: 'تحده مؤسستك: {v}', st_kill_q: 'إيقاف كل الوكلاء؟', st_kill_p: 'يتوقف الوكلاء لكل من تنطبق عليه هذه القواعد.', st_no_rules: 'لا تدير قواعد الوكلاء في هذه المؤسسة.', st_agents_link: 'قواعد الوكلاء',
    st_p_title: 'إعدادات المشروع', st_p_sub: 'هذا المشروع فقط', st_p_general_p: 'الاسم والعميل والقيمة والتواريخ.', st_p_calendar: 'التقويم', st_p_team: 'دليل الفريق', st_p_team_p: 'أسماء تستخدم لمطابقة المهام والرسائل. الوجود هنا لا يمنح صلاحية على المشروع.', st_p_team_h: 'أشخاص هذا المشروع',
    st_p_access: 'الصلاحيات', st_p_links: 'الروابط والمزامنة', st_p_links_p: 'أين يوجد المشروع وكيف يبقى محدثا.', st_p_links_h: 'الروابط', st_p_export: 'التصدير', st_p_end: 'الأرشفة أو الحذف', st_p_end_p: 'الأرشفة تحتفظ بكل شيء. الحذف لا يمكن التراجع عنه.',
    st_days: 'أيام العمل', st_days_min: 'اختر يوم عمل واحدا على الأقل.', st_hours: 'ساعات العمل', st_hours_p: 'تستخدم في نص المستندات المولدة فقط ولا تغير التواريخ.', st_no_cur: 'غير محدد',
    st_auto: 'تطبيق التحديثات تلقائيا', st_thr: 'التطبيق فقط عندما يكون الذكاء الاصطناعي متأكدا بهذا القدر على الأقل', st_thr_n: 'متأكد بنسبة {n}%',
    st_archive: 'أرشفة المشروع', st_archive_h: 'تخرج المشروع من اللوحات والتنبيهات ويمكنك إعادته في أي وقت.', st_archive_q: 'أرشفة هذا المشروع؟', st_archive_p: 'سيخرج {name} من اللوحات والتنبيهات. لا يحذف أي شيء.', st_archived_h: 'هذا المشروع مؤرشف. لا يظهر في اللوحات ولا يرسل تنبيهات.', st_restore: 'إعادة المشروع', st_archived_ok: 'تمت أرشفة المشروع', st_restored_ok: 'عاد المشروع نشطا',
    st_viewonly: 'للعرض فقط. تحتاج إلى صلاحية تعديل على هذا المشروع لتغييره.',
  });

  // ---------- unsaved changes ----------
  // form(root, save) watches the text fields marked data-f inside root. save gets their values and answers with something truthy
  // when the server took them.
  const forms = new Set();
  const bar = (id) => `<div class="set-save" hidden><button type="button" class="btn primary" id="${id}">${t('st_save')}</button><button type="button" class="btn" data-discard>${t('st_discard')}</button><span class="small" role="status">${t('st_unsaved')}</span></div>`;
  function form(root, save) {
    const line = $('.set-save', root); if (!line) return null;
    const btn = $('.btn.primary', line), fields = () => $$('[data-f]', root);
    const read = () => Object.fromEntries(fields().map((f) => [f.dataset.f, f.value]));
    let was = read();
    const dirty = () => { const now = read(); return Object.keys(now).some((k) => now[k] !== was[k]); };
    const paint = () => { line.hidden = !dirty(); };
    const f = {
      root, dirty,
      discard() { fields().forEach((x) => { if (x.value !== was[x.dataset.f]) { x.value = was[x.dataset.f]; x.dispatchEvent(new Event('input', { bubbles: true })); } }); paint(); },
      async save() {
        if (btn.disabled) return false;
        const sent = read(), ok = await busy(btn, () => save(sent));
        if (ok) { was = sent; paint(); }
        return !!ok;
      },
    };
    root.addEventListener('input', paint);
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[data-f]') && dirty()) { e.preventDefault(); f.save(); } });
    btn.onclick = () => f.save();
    $('[data-discard]', line).onclick = () => f.discard();
    forms.add(f);
    return f;
  }
  const unsaved = () => [...forms].filter((f) => { if (!f.root.isConnected) { forms.delete(f); return false; } return f.dirty(); });
  let asking = false;
  // Runs go at once when nothing is unsaved. Otherwise the person chooses first.
  function leave(go) {
    if (!unsaved().length) return go();
    if (asking) return;
    asking = true;
    const m = modal({ title: t('st_leave_q'), body: `<p style="margin:0">${t('st_leave_p')}</p>`, onClose: () => { asking = false; $$('select[data-set-go]').forEach((s) => { s.value = s.dataset.cur; }); },
      footer: `<button class="btn" data-close>${t('st_stay')}</button><button class="btn" data-drop>${t('st_discard')}</button><button class="btn primary" data-keep>${t('st_save')}</button>` });
    m.$('[data-drop]').onclick = () => { forms.clear(); m.close(); go(); };
    m.$('[data-keep]').onclick = async () => {
      for (const f of unsaved()) if (!(await f.save())) { m.close(); return; }
      m.close(); go();
    };
    m.$('[data-keep]').focus();
  }
  // Called when the address changes. Puts the old address back while the person decides.
  function hold(e) {
    if (!e || !e.oldURL || e.oldURL === e.newURL || !unsaved().length) return false;
    const to = new URL(e.newURL).hash || '#/';
    history.replaceState(null, '', e.oldURL);
    leave(() => { location.hash = to; });
    return true;
  }
  window.addEventListener('beforeunload', (e) => { if (S.token && unsaved().length) { e.preventDefault(); e.returnValue = ''; } });
  PM.guard = { form, bar, leave, hold, unsaved };

  // ---------- shared pieces ----------
  // groups: [{ title, sub, items: [{ key, href, label }] }]
  const nav = (groups, cur) => `<nav class="set-nav" aria-label="${esc(t('nav_settings'))}">${groups.map((g) => `<div class="set-group"><h2>${esc(g.title)}</h2><div class="small muted">${esc(g.sub)}</div>${g.items.map((i) => `<a href="${i.href}" data-set="${i.key}" ${i.key === cur ? 'aria-current="page"' : ''}>${esc(i.label)}</a>`).join('')}</div>`).join('')}</nav>
    <label class="f set-pick">${t('st_section')}<select data-set-go data-cur="${esc((groups.flatMap((g) => g.items).find((i) => i.key === cur) || {}).href || '')}">${groups.map((g) => `<optgroup label="${esc(g.title)}">${g.items.map((i) => `<option value="${i.href}" ${i.key === cur ? 'selected' : ''}>${esc(i.label)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  const mark = (fr, key) => {
    $$('.set-nav a', fr).forEach((a) => (a.dataset.set === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    const s = $('select[data-set-go]', fr), a = $(`.set-nav a[data-set="${key}"]`, fr); if (a) { s.value = a.getAttribute('href'); s.dataset.cur = s.value; }
  };
  const bindNav = (root) => { const s = $('select[data-set-go]', root); if (s) s.onchange = () => { location.hash = s.value; }; };
  const head = (title, sub, actions) => `<div class="set-head"><div class="grow"><h2>${esc(title)}</h2>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}</div>${actions ? `<div class="row wrap">${actions}</div>` : ''}</div>`;
  // one setting: its name and what it does on one side, the control on the other
  const row = (label, hint, control, id) => `<div class="set-row"><div class="set-l">${id ? `<label for="${id}">${esc(label)}</label>` : `<b>${esc(label)}</b>`}${hint ? `<div class="small muted">${esc(hint)}</div>` : ''}</div><div class="set-c">${control}</div></div>`;
  const sw = (id, label, on, dis) => `<label class="switch"><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''} ${dis || ''} aria-label="${esc(label)}"><span></span></label>`;

  // ---------- who sees what ----------
  const roles = () => (S.status && S.status.org_roles) || [];
  const any = (...r) => roles().some((x) => r.includes(x));
  const only = (...r) => roles().length > 0 && roles().every((x) => r.includes(x));
  const noBill = () => only('pmo_director', 'program_manager', 'viewer', 'auditor');
  const YOU = [
    ['profile', 'st_profile'], ['preferences', 'st_preferences'], ['desktop', 'dk_title', () => !only('auditor')], ['notifications', 'st_notifications'], ['security', 'st_security'],
    ['connections', 'st_connections', () => !only('auditor')], ['agent-rules', 'st_agent_rules', () => !only('viewer', 'auditor')], ['data', 'st_data', () => !only('auditor')],
    // a person in an organization sees their own plan only when they pay for one, or when a link about it brought them here
    ['billing', 'st_billing', (cur) => !noBill() && (!roles().length || cur === 'billing' || !!(PM.billing && PM.billing.info().paid))],
  ];
  const ORG = [
    ['general', 'st_general', () => any('admin')], ['people', 'st_people', () => roles().some((r) => r !== 'auditor' && r !== 'project_manager')],
    ['integrations', 'st_integrations', () => any('admin', 'pmo_director', 'program_manager')], ['ai', 'st_ai', () => any('admin', 'pmo_director', 'program_manager')],
    ['plan', 'st_plan', () => any('admin', 'pmo_director', 'auditor')], ['security', 'st_org_security', () => any('admin', 'auditor')],
  ];
  const seen = (list, cur) => list.filter(([k, , ok]) => !ok || ok(cur));
  const homeOrg = () => Number(S.status && S.status.org && S.status.org_id) || null;
  function groupsFor(cur, wid) {
    const out = [{ title: t('st_you'), sub: t('st_you_sub'), items: seen(YOU, cur).map(([k, l]) => ({ key: k, href: `#/settings/${k}`, label: t(l) })) }];
    const org = wid ? seen(ORG) : [];
    if (org.length) out.push({ title: t('nav_org'), sub: wid === homeOrg() && S.status.org_name ? t('st_org_sub', { name: S.status.org_name }) : t('nav_org'), items: org.map(([k, l]) => ({ key: 'org-' + k, href: `#/settings/org/${wid}/${k}`, label: t(l) })) });
    return out;
  }

  // The page frame stays while the person moves between sections, so the menu keeps its place and the keyboard focus. Every
  // section gets a new, empty body, so an answer that arrives late lands in the body it was asked for and never in another one.
  function frame(key, wid) {
    const groups = groupsFor(key, wid);
    const sig = JSON.stringify([S.lang, S.theme, S.user.name, (S.user.avatar || '').length, groups]);
    let fr = $('#setFrame');
    if (!fr || fr.dataset.sig !== sig) {
      PM.shell('settings', `<div class="page set-wrap"><h1>${t('nav_settings')}</h1><div class="set-frame" id="setFrame">${nav(groups, key)}<div class="set-body"></div></div></div>`);
      fr = $('#setFrame'); fr.dataset.sig = sig; bindNav(fr);
    } else mark(fr, key);
    const body = document.createElement('div');
    body.className = 'set-body'; body.id = 'setBody';
    $('.set-body', fr).replaceWith(body);
    return body;
  }
  const wait = (el) => { el.innerHTML = `<div class="card">${PM.skeleton.list(4)}</div>`; };

  // ---------- You ----------
  const you = {
    profile(el) {
      const u = S.user;
      el.innerHTML = `${head(t('st_profile'), t('st_profile_p'))}<div class="card set-card" id="stProfile">
        ${row(t('st_photo'), '', `<div class="row">${PM.avatarHtml(u, 'lg')}<label class="btn"><input type="file" id="avFile" accept="image/*" class="sr-file">${icon('upload')}${t('upload_photo')}</label></div>`)}
        ${row(t('name'), '', `<input type="text" id="acName" data-f="name" value="${esc(u.name)}" autocomplete="name">`, 'acName')}
        ${row(t('ob_mobile'), t('st_mobile_h'), `<input type="tel" id="acPhone" data-f="phone" dir="ltr" value="${esc(u.phone || '')}" placeholder="+971501234567" inputmode="tel" autocomplete="tel">`, 'acPhone')}
        ${row(t('email'), t('st_email_h'), `<bdi class="muted">${esc(u.email)}</bdi>`)}${bar('acSave')}</div>`;
      form($('#stProfile', el), async (v) => {
        const ph = v.phone.trim(), bad = ph && PM.onboard ? PM.onboard.validatePhone(ph) : '';
        if (bad) { toast(bad, 'err'); $('#acPhone', el).focus(); return false; }
        const r = await api('PUT', '/api/me', { name: v.name.trim() || u.name, phone: ph });
        forms.clear(); PM.setUser(r.user); toast(t('saved'), 'ok');
        if (el.isConnected) you.profile(frame('profile', homeOrg()));
        return true;
      });
      $('#avFile', el).onchange = (e) => {
        const f0 = e.target.files[0]; if (!f0) return;
        PM.guard.leave(async () => {
          const fd = new FormData(); fd.append('file', await PM.smallImage(f0, 256));
          const r = await busy(null, () => api('POST', '/api/me/avatar', fd));
          if (r) { PM.setUser(r.user); toast(t('saved'), 'ok'); if (el.isConnected) you.profile(frame('profile', homeOrg())); }
        });
      };
    },
    preferences(el) {
      const opt = (v, l, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
      el.innerHTML = `${head(t('st_preferences'), t('st_preferences_p'))}<div class="card set-card">
        ${row(t('interface_language'), '', `<select id="acLang">${opt('en', 'English', S.lang)}${opt('ar', 'العربية', S.lang)}</select>`, 'acLang')}
        ${row(t('appearance'), '', `<select id="acTheme">${opt('light', t('light'), S.theme)}${opt('dark', t('dark'), S.theme)}</select>`, 'acTheme')}</div>`;
      $('#acLang', el).onchange = (e) => PM.setPref({ language: e.target.value });
      $('#acTheme', el).onchange = (e) => PM.setPref({ theme: e.target.value });
    },
    // the desktop schedule app: what it does and where to get it. The installer comes from the platform download address.
    desktop(el) {
      const li = (k) => `<li>${icon('check')}<span>${esc(t(k))}</span></li>`;
      el.innerHTML = `${head(t('dk_title'), t('dk_sub'))}<div class="card set-card dk-card"><ul class="dk-list">${li('dk_p1')}${li('dk_p2')}${li('dk_p3')}</ul>
        <div class="row"><a class="btn primary" href="/download/desktop/windows" rel="noopener">${icon('dl')}${esc(t('dk_download'))}</a></div><p class="small muted">${esc(t('dk_windows_only'))}</p></div>`;
    },
    notifications(el) { el.innerHTML = head(t('st_notifications'), t('st_notifications_p')) + PM.email.accountCard(); return PM.email.bindAccount(el); },
    security(el) {
      el.innerHTML = `${head(t('st_security'), t('st_security_p'))}<form class="card set-card" id="pwForm"><h3>${t('change_password')}</h3><input type="email" autocomplete="username" value="${esc(S.user.email)}" hidden>
        ${row(t('current_password'), '', '<input type="password" id="pwCur" autocomplete="current-password" required>', 'pwCur')}
        ${row(t('new_password'), '', '<input type="password" id="pwNew" autocomplete="new-password" minlength="8" required>', 'pwNew')}
        <div class="set-acts"><button class="btn primary" id="pwSave" type="submit">${t('update_password')}</button></div></form>`;
      $('#pwForm', el).onsubmit = (e) => {
        e.preventDefault();
        busy($('#pwSave', el), async () => { await api('POST', '/api/me/password', { current: $('#pwCur', el).value, next: $('#pwNew', el).value }); e.target.reset(); toast(t('saved'), 'ok'); });
      };
    },
    connections(el) { el.innerHTML = `${head(t('st_connections'), t('st_connections_p'))}<div class="card"><div id="connHost" class="conn-list"></div></div>`; return PM.connect.mountRows($('#connHost', el)); },
    async 'agent-rules'(el) { el.innerHTML = head(t('st_agent_rules'), t('st_agent_rules_p')) + '<div id="agHost"></div>'; wait($('#agHost', el)); await PM.agentRules.me($('#agHost', el)); },
    data(el) { el.innerHTML = head(t('st_data'), t('st_data_p')) + PM.data.accountCard() + PM.email.sharesCard(); PM.data.bindAccount(el); return PM.email.bindShares(el); },
    billing(el) { el.innerHTML = '<div id="billingPage"></div>'; return PM.billing.mount(); },
  };

  // ---------- Organization ----------
  const org = {
    async general(wid) {
      const el = frame('org-general', wid); wait(el);
      const o = await api('GET', `/api/orgs/${wid}`);
      el.innerHTML = `${head(t('st_general'), t('st_org_general_p'))}<div class="card set-card" id="stOrg">${row(t('st_org_name'), '', `<input type="text" id="ogName" data-f="name" maxlength="80" value="${esc(o.name)}">`, 'ogName')}${bar('ogSave')}</div>
        <div class="card set-card mt" id="stLogo"><h3>${t('st_logo')}</h3><p class="small muted" style="margin:0 0 12px">${esc(t('st_logo_p', { name: o.name }))}</p><div id="stLogoHost">${PM.skeleton ? PM.skeleton.list(2) : ''}</div></div>`;
      // the logo saves on its own, with its own checks, so it never waits on the name form
      PM.orgLogo.create({
        lang: () => S.lang, modal: PM.modal, toast, busy, confirm: PM.confirmDlg, orgName: () => o.name,
        load: () => api('GET', `/api/orgs/${wid}/logo`),
        save: (data_url, ai_fixed) => api('PUT', `/api/orgs/${wid}/logo`, { data_url, ai_fixed }),
        remove: () => api('DELETE', `/api/orgs/${wid}/logo`),
        fix: (preview, analysis) => api('POST', `/api/orgs/${wid}/logo/fix`, { preview, analysis }),
        onChange: (logo) => { if (PM.brand) PM.brand.set(wid, logo && logo.data_url); },
      }).mount($('#stLogoHost', el)).catch((e) => { const h = $('#stLogoHost', el); if (h) h.innerHTML = `<p class="small muted">${esc(e.message)}</p>`; });
      form($('#stOrg', el), async (v) => {
        const r = await api('PUT', `/api/orgs/${wid}`, { name: v.name });
        if (S.status && homeOrg() === wid) S.status.org_name = r.name;
        forms.clear(); toast(t('saved'), 'ok');
        if (el.isConnected) org.general(wid);
        return true;
      });
    },
  };

  PM.views.settings = async function (parts) {
    S.project = null;
    const [a, b, c, d] = parts;
    if (a === 'org') {
      const wid = Number(b) || homeOrg(), list = wid ? seen(ORG).map((x) => x[0]) : [];
      if (!list.length) { location.replace('#/settings/profile'); return; }
      if (!list.includes(c)) { location.replace(`#/settings/org/${wid}/${list[0]}`); return; }
      if (org[c]) return org[c](wid);
      await PM.lazy.load('org');
      return PM.orgUi[c](wid, d);
    }
    if (!seen(YOU, a).some((x) => x[0] === a)) { location.replace('#/settings/profile'); return; }
    return you[a](frame(a, homeOrg()));
  };
  PM.settings = { frame, head, row, sw, nav, mark, bindNav };
})();
