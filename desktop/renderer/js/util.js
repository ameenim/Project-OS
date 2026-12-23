'use strict';
/* Small helpers shared by every screen: DOM, text, dates, icons, toasts and in window dialogs. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = window.__Sched, MSP = window.__MSP, VER = window.__Versions;
const DESK = window.desktop;

// ---------- dates (all schedule dates are plain YYYY-MM-DD strings, like the platform) ----------
const DAYMS = 864e5;
const dnum = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAYMS;
const dstr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "Sun 03 Jan 27", the compact MS Project way
const fdate = (s) => { if (!s) return ''; const n = dnum(s); const d = new Date(n * DAYMS); return `${WD[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, '0')} ${MON[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`; };
const flong = (s) => { if (!s) return ''; const d = new Date(dnum(s) * DAYMS); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const ftime = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// accepts 2027-01-03, 3/1/27, 03 Jan 2027, Sun 03 Jan 27
function parseDate(v) {
  const s = String(v || '').trim().replace(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?\s+/i, '');
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/.exec(s);
  if (m) return ok(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = /^(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{2,4})$/i.exec(s);
  if (m) { const mo = MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()); if (mo >= 0) return ok(+m[3] < 100 ? 2000 + +m[3] : +m[3], mo + 1, +m[1]); }
  return null;
  function ok(y, mo, d) { const t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; }
}
const fdur = (t) => (t.is_milestone ? '0 days' : `${t.duration || 0} day${t.duration === 1 ? '' : 's'}`);
function parseDuration(v) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(d|day|days|w|wk|wks|week|weeks|mo|mon|month|months)?\s*\??\s*$/i.exec(String(v || ''));
  if (!m) return null;
  const n = Number(m[1]), u = (m[2] || 'd').toLowerCase();
  return Math.round(u.startsWith('w') ? n * 5 : u.startsWith('mo') ? n * 20 : n);
}

// ---------- icons (Fluent style, two tone) ----------
const IC = {
  save: '<path d="M4 3h12l4 4v14H4z" fill="#e8eefc"/><path d="M4 3h12l4 4v14H4zM8 3v5h8V3M7 21v-7h10v7" stroke="#2f55e4"/>',
  undo: '<path d="M9 14 4 9l5-5" stroke="currentColor"/><path d="M4 9h10a6 6 0 0 1 0 12h-3" stroke="currentColor"/>',
  redo: '<path d="m15 14 5-5-5-5" stroke="currentColor"/><path d="M20 9H10a6 6 0 0 0 0 12h3" stroke="currentColor"/>',
  sync: '<path d="M20 12a8 8 0 0 1-14 5.3L4 15m0 0v5m0-5h5M4 12A8 8 0 0 1 18 6.7L20 9m0 0V4m0 5h-5" stroke="#2f55e4"/>',
  gantt: '<path d="M3 4v16h18" stroke="#555"/><rect x="6" y="6" width="8" height="3" fill="#8fb0ee" stroke="#3d68d8"/><rect x="10" y="11" width="9" height="3" fill="#8fb0ee" stroke="#3d68d8"/><path d="m16 16 2 2-2 2-2-2z" fill="#1f2f55"/>',
  track: '<path d="M3 4v16h18" stroke="#555"/><rect x="6" y="6" width="8" height="3" fill="#8fb0ee" stroke="#3d68d8"/><rect x="6" y="10" width="9" height="2" fill="#b4bac6"/><rect x="10" y="14" width="9" height="3" fill="#f0a3a3" stroke="#c0303b"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1" fill="#e8eefc" stroke="#2f55e4"/><rect x="10" y="4" width="5" height="11" rx="1" fill="#e8eefc" stroke="#2f55e4"/><rect x="17" y="4" width="4" height="7" rx="1" fill="#e8eefc" stroke="#2f55e4"/>',
  timeline: '<rect x="3" y="9" width="18" height="6" rx="1" fill="#dbe4f6" stroke="#3d68d8"/><path d="M8 9v6M14 9v6" stroke="#3d68d8"/><path d="m18 3 2 2-2 2-2-2z" fill="#1f2f55"/>',
  task: '<rect x="3" y="8" width="18" height="8" rx="1" fill="#8fb0ee" stroke="#3d68d8"/><path d="M12 3v4M10 5h4" stroke="#12784a"/>',
  milestone: '<path d="m12 4 7 8-7 8-7-8z" fill="#1f2f55"/>',
  summary: '<path d="M3 8h18v3l-2 2-2-2H7l-2 2-2-2z" fill="#1f2f55"/><rect x="5" y="15" width="7" height="4" fill="#8fb0ee" stroke="#3d68d8"/>',
  del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" stroke="#c0303b"/>',
  indent: '<path d="M3 5h18M11 10h10M11 15h10M3 20h18" stroke="#555"/><path d="m3 9 4 3-4 3z" fill="#2f55e4"/>',
  outdent: '<path d="M3 5h18M11 10h10M11 15h10M3 20h18" stroke="#555"/><path d="m7 9-4 3 4 3z" fill="#2f55e4"/>',
  up: '<path d="m6 14 6-6 6 6" stroke="#2f55e4"/>', down: '<path d="m6 10 6 6 6-6" stroke="#2f55e4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" stroke="#2f55e4"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" stroke="#2f55e4"/>',
  unlink: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" stroke="#999"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" stroke="#999"/><path d="M4 4l16 16" stroke="#c0303b"/>',
  info: '<rect x="4" y="3" width="16" height="18" rx="1" fill="#fff" stroke="#555"/><path d="M8 8h8M8 12h8M8 16h5" stroke="#2f55e4"/>',
  notes: '<path d="M5 3h10l4 4v14H5z" fill="#fff4c2" stroke="#b18a00"/><path d="M8 11h8M8 15h6" stroke="#b18a00"/>',
  flag: '<path d="M6 21V4" stroke="#555"/><path d="M6 4h11l-2 4 2 4H6z" fill="#c0303b"/>',
  ontrack: '<circle cx="12" cy="12" r="8" fill="#e7f4ec" stroke="#12784a"/><path d="m8 12 3 3 5-6" stroke="#12784a"/>',
  auto: '<rect x="3" y="9" width="12" height="6" fill="#8fb0ee" stroke="#3d68d8"/><path d="M17 8a5 5 0 0 1 0 8" stroke="#2f55e4"/><path d="m19 4-2 4 4 1" stroke="#2f55e4"/>',
  manual: '<rect x="3" y="9" width="12" height="6" fill="#d5e1f8" stroke="#8a8a8a"/><path d="M18 5v8m0 0-2-2m2 2 2-2M17 19h3" stroke="#8a8a8a"/>',
  pin: '<path d="M12 17v4M9 3h6l-1 7 3 3H7l3-3z" stroke="#555"/>',
  scroll: '<path d="M3 12h11M10 8l4 4-4 4" stroke="#2f55e4"/><path d="M18 5v14" stroke="#555"/>',
  baseline: '<rect x="4" y="6" width="14" height="4" fill="#8fb0ee" stroke="#3d68d8"/><rect x="4" y="13" width="14" height="3" fill="#b4bac6" stroke="#8f96a4"/><path d="M3 20h18" stroke="#555"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="1" fill="#fff" stroke="#555"/><path d="M3 10h18M8 3v4M16 3v4" stroke="#555"/><rect x="6" y="13" width="3" height="3" fill="#2f55e4"/><rect x="15" y="13" width="3" height="3" fill="#c0303b"/>',
  check: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" fill="#e7f4ec" stroke="#12784a"/><path d="m8.5 12 2.5 2.5 4.5-5" stroke="#12784a"/>',
  versions: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" stroke="#555"/><path d="M4 4v4.5h4.5M12 8v4l3 2" stroke="#2f55e4"/>',
  project: '<rect x="3" y="4" width="18" height="16" rx="1" fill="#fff" stroke="#555"/><path d="M7 9h10M7 13h6" stroke="#2f55e4"/>',
  critical: '<rect x="3" y="6" width="9" height="4" fill="#f0a3a3" stroke="#c0303b"/><rect x="12" y="13" width="9" height="4" fill="#f0a3a3" stroke="#c0303b"/><path d="M12 8h2v7" stroke="#c0303b"/>',
  zoomin: '<circle cx="10" cy="10" r="6" stroke="#555"/><path d="m15 15 5 5M7 10h6M10 7v6" stroke="#555"/>',
  zoomout: '<circle cx="10" cy="10" r="6" stroke="#555"/><path d="m15 15 5 5M7 10h6" stroke="#555"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="1" stroke="#555"/><path d="M12 8v13" stroke="#e0453a" stroke-dasharray="2 2"/>',
  entire: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" stroke="#2f55e4"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z" fill="#e8eefc" stroke="#2f55e4"/>',
  find: '<circle cx="11" cy="11" r="6" stroke="#555"/><path d="m16 16 5 5" stroke="#555"/>',
  ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" fill="#efeafc" stroke="#6b4fd1"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" fill="#6b4fd1"/>',
  deliver: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z" fill="#e8eefc" stroke="#2f55e4"/><path d="M4 8l8 4 8-4M12 12v8" stroke="#2f55e4"/>',
  pay: '<rect x="3" y="6" width="18" height="12" rx="1" fill="#e7f4ec" stroke="#12784a"/><circle cx="12" cy="12" r="2.5" stroke="#12784a"/>',
  risk: '<path d="M12 3 2 20h20z" fill="#fff1e0" stroke="#955300"/><path d="M12 9v5M12 17v.5" stroke="#955300"/>',
  open: '<path d="M3 6h6l2 2h10v11H3z" fill="#ffe8a3" stroke="#b18a00"/>',
  newdoc: '<path d="M5 3h10l4 4v14H5z" fill="#fff" stroke="#555"/><path d="M12 10v6M9 13h6" stroke="#2f55e4"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z" fill="#e8eefc" stroke="#2f55e4"/>',
  pc: '<rect x="3" y="4" width="18" height="12" rx="1" fill="#e8eefc" stroke="#555"/><path d="M8 20h8M12 16v4" stroke="#555"/>',
  offline: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z" fill="#fff1e0" stroke="#955300"/><path d="M12 11v4m0 0-2-2m2 2 2-2" stroke="#955300"/>',
  pdf: '<path d="M5 3h10l4 4v14H5z" fill="#fde8ea" stroke="#c0303b"/><text x="7" y="17" font-size="6" font-family="Segoe UI" font-weight="700" fill="#c0303b">PDF</text>',
  excel: '<rect x="4" y="3" width="16" height="18" rx="1" fill="#e7f4ec" stroke="#12784a"/><path d="m8 8 8 8M16 8l-8 8" stroke="#12784a"/>',
  msp: '<rect x="4" y="3" width="16" height="18" rx="1" fill="#e3ecf9" stroke="#2f62b8"/><path d="M8 7h8M8 11h6M8 15h8" stroke="#2f62b8"/>',
  csv: '<path d="M5 3h10l4 4v14H5z" fill="#fff" stroke="#555"/><path d="M8 11h8M8 14h8M8 17h8" stroke="#555"/>',
  print: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2" stroke="#555"/><rect x="6" y="14" width="12" height="7" fill="#fff" stroke="#555"/>',
  user: '<circle cx="12" cy="8" r="4" stroke="#555"/><path d="M4 21a8 8 0 0 1 16 0" stroke="#555"/>',
  gear: '<circle cx="12" cy="12" r="3" stroke="#555"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="#555"/>',
  close: '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor"/>',
  chev: '<path d="m9 6 6 6-6 6" stroke="currentColor"/>', chevd: '<path d="m6 9 6 6 6-6" stroke="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor"/>', minus: '<path d="M5 12h14" stroke="currentColor"/>', chevu: '<path d="m6 15 6-6 6 6" stroke="currentColor"/>', chevl: '<path d="m15 6-6 6 6 6" stroke="currentColor"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2" stroke="currentColor"/><path d="M4 10h16M9 3v4M15 3v4" stroke="currentColor"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="1" fill="#fff" stroke="#555"/><path d="M9 4v16M15 4v16" stroke="#555"/><path d="M3 8h18" stroke="#2f55e4"/>',
  pinned: '<path d="m6 15 6-6 6 6" stroke="currentColor"/>', spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" fill="currentColor"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" fill="currentColor"/>',
  back: '<path d="M15 6l-6 6 6 6" stroke="currentColor"/>',
  pct0: '<circle cx="12" cy="12" r="8" stroke="#555"/>',
  pct25: '<circle cx="12" cy="12" r="8" stroke="#555"/><path d="M12 12V4a8 8 0 0 1 8 8z" fill="#2f55e4"/>',
  pct50: '<circle cx="12" cy="12" r="8" stroke="#555"/><path d="M12 4a8 8 0 0 1 0 16z" fill="#2f55e4"/>',
  pct75: '<circle cx="12" cy="12" r="8" stroke="#555"/><path d="M12 12V4a8 8 0 1 1-8 8z" fill="#2f55e4"/>',
  pct100: '<circle cx="12" cy="12" r="8" fill="#2f55e4"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" stroke="currentColor"/><circle cx="12" cy="19" r="1" fill="currentColor"/>',
};
const icon = (n, size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;

// ---------- toasts ----------
function toast(text, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`; el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), kind === 'bad' ? 8000 : 4000);
}

// ---------- in window dialogs (forms). Yes, no and save questions use the real Windows message box instead. ----------
function dialog({ title, body, buttons = [{ id: 'ok', label: 'OK', primary: true }, { id: 'cancel', label: 'Cancel' }], width = 460, tabs = null, onOpen, onButton, left = '' }) {
  return new Promise((resolve) => {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}" style="width:${width}px">
      <div class="dlg-h"><b>${esc(title)}</b><button type="button" data-x title="Close">${icon('close', 14)}</button></div>
      ${tabs ? `<div class="dlg-tabs" role="tablist">${tabs.map((t, i) => `<button type="button" data-tab="${t.id}" class="${i ? '' : 'on'}">${esc(t.label)}</button>`).join('')}</div>` : ''}
      <div class="dlg-b">${body}</div>
      <div class="dlg-f">${left ? `<div class="left">${left}</div>` : ''}${buttons.map((b) => `<button type="button" class="btn ${b.primary ? 'pri' : ''} ${b.danger ? 'danger' : ''}" data-b="${b.id}" ${b.disabled ? 'disabled' : ''}>${esc(b.label)}</button>`).join('')}</div>
    </div>`;
    $('#layer').appendChild(scrim);
    const box = scrim.firstElementChild;
    const prevFocus = document.activeElement;
    const api = {
      el: box, $: (s) => $(s, box), $$: (s) => $$(s, box),
      close: (v) => { scrim.remove(); document.removeEventListener('keydown', key, true); if (prevFocus && prevFocus.focus) prevFocus.focus(); resolve(v); },
      body: (html) => { $('.dlg-b', box).innerHTML = html; },
      tab: (id) => { $$('[data-tab]', box).forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); $$('[data-pane]', box).forEach((p) => { p.hidden = p.dataset.pane !== id; }); },
    };
    const press = async (id) => {
      if (onButton) { const r = await onButton(id, api); if (r === false) return; if (r !== undefined && r !== true) return api.close(r); }
      api.close(id === 'cancel' || id === 'x' ? null : id);
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-b]'); if (b && !b.disabled) return press(b.dataset.b);
      if (e.target.closest('[data-x]')) return press('cancel');
      const t = e.target.closest('[data-tab]'); if (t) api.tab(t.dataset.tab);
    });
    const key = (e) => {
      if (!document.body.contains(scrim) || scrim !== $('#layer').lastElementChild || Pop.el) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); press('cancel'); }
      if (e.key === 'Enter' && !e.target.matches('textarea, button, select')) { const p = $('.btn.pri', box); if (p && !p.disabled) { e.preventDefault(); e.stopPropagation(); press(p.dataset.b); } }
    };
    document.addEventListener('keydown', key, true);
    if (tabs) api.tab(tabs[0].id);
    if (onOpen) onOpen(api);
    const f = $('[autofocus]', box) || $('input:not([type=checkbox]):not([type=radio]), select, textarea', box) || $('.btn.pri', box);
    if (f) setTimeout(() => { f.focus(); if (f.select && f.type !== 'date') f.select(); }, 0);
  });
}

// a native message box; returns the index of the pressed button
async function ask(message, { detail, buttons = ['OK', 'Cancel'], type = 'question', defaultId = 0, cancelId = buttons.length - 1, checkboxLabel } = {}) {
  const r = await DESK.message({ message, detail, buttons, type, defaultId, cancelId, checkboxLabel, title: 'Project OS' });
  return checkboxLabel ? r : r.response;
}

// ---------- popups (the calendar, small pickers). One at a time; a click outside or Esc closes it. ----------
const Pop = {
  el: null, onClose: null,
  open(html, anchor, { onClose, align = 'left' } = {}) {
    this.close();
    const el = document.createElement('div'); el.className = 'pop'; el.innerHTML = html; $('#pop').appendChild(el); this.el = el; this.onClose = onClose || null;
    const r = anchor.getBoundingClientRect(); const w = el.offsetWidth, h = el.offsetHeight;
    let x = align === 'right' ? r.right - w : r.left; let y = r.bottom + 4;
    if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 4);
    x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
    el.style.left = `${x}px`; el.style.top = `${y}px`;
    setTimeout(() => { document.addEventListener('mousedown', this._out, true); document.addEventListener('keydown', this._key, true); }, 0);
    return el;
  },
  close(v) { if (!this.el) return; this.el.remove(); this.el = null; document.removeEventListener('mousedown', this._out, true); document.removeEventListener('keydown', this._key, true); const f = this.onClose; this.onClose = null; if (f) f(v); },
  _out(e) { if (Pop.el && !Pop.el.contains(e.target) && !e.target.closest('[data-cal],[data-calcell]')) Pop.close(); },
  _key(e) { if (e.key === 'Escape' && Pop.el) { e.preventDefault(); e.stopPropagation(); Pop.close(); } },
};
// A month calendar like Project's date drop down. Non working days and holidays of the open schedule are shaded,
// today is ringed. onPick gets YYYY-MM-DD.
function openCalendar(anchor, value, onPick, { onClose } = {}) {
  const sel = parseDate(value) || null;
  let view = sel || todayStr(); view = `${view.slice(0, 7)}-01`;
  const cal = Doc.d ? S.calendar(Doc.proj()) : null; const hol = new Set((Doc.d && Doc.d.project.holidays) || []);
  const draw = () => {
    const first = new Date(dnum(view) * DAYMS); const y = first.getUTCFullYear(), m = first.getUTCMonth();
    const startN = dnum(view) - first.getUTCDay(); const t = todayStr();
    let cells = WD.map((w) => `<span class="wd">${w.slice(0, 2)}</span>`).join('');
    for (let i = 0; i < 42; i++) {
      const n = startN + i, ds = dstr(n), d = new Date(n * DAYMS);
      const cls = [d.getUTCMonth() !== m ? 'out' : '', hol.has(ds) ? 'hol' : cal && !S.isWork(d, cal) ? 'off' : '', ds === t ? 'today' : '', ds === sel ? 'on' : ''].join(' ');
      cells += `<button type="button" class="${cls}" data-d="${ds}" title="${esc(flong(ds))}${hol.has(ds) ? ', holiday' : cal && !S.isWork(d, cal) ? ', non working day' : ''}">${d.getUTCDate()}</button>`;
    }
    el.innerHTML = `<div class="cal"><div class="cal-h"><button type="button" data-mv="-12" title="Previous year">${icon('chevl', 12)}${icon('chevl', 12)}</button><button type="button" data-mv="-1" title="Previous month">${icon('chevl', 14)}</button><b>${MONTHS[m]} ${y}</b><button type="button" data-mv="1" title="Next month">${icon('chev', 14)}</button><button type="button" data-mv="12" title="Next year">${icon('chev', 12)}${icon('chev', 12)}</button></div>
      <div class="cal-g">${cells}</div><div class="cal-f"><span class="muted">${cal ? 'Shaded days are not worked' : ''}</span><button type="button" class="btn sm" data-d="${t}">Today</button></div></div>`;
  };
  const el = Pop.open('', anchor, { onClose });
  draw();
  el.addEventListener('mousedown', (e) => e.preventDefault()); // keep the focus in the field being edited
  el.addEventListener('click', (e) => {
    const mv = e.target.closest('[data-mv]'); if (mv) { const d = new Date(dnum(view) * DAYMS); d.setUTCMonth(d.getUTCMonth() + Number(mv.dataset.mv)); view = d.toISOString().slice(0, 10); draw(); return; }
    const b = e.target.closest('[data-d]'); if (b) { const v = b.dataset.d; Pop.close(v); onPick(v); }
  });
  return el;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// a date field for dialogs: shows "Mon 12 Oct 26", accepts typed dates, and opens the calendar from its button.
// Read it with dateOf(input), which gives YYYY-MM-DD or null.
const dateField = (id, iso, disabled = false, extra = '') => `<div class="datef"><input id="${id}" value="${esc(fdate(iso))}" placeholder="Pick a date" ${disabled ? 'disabled' : ''} ${extra} autocomplete="off"><button type="button" data-cal="${id}" tabindex="-1" title="Open the calendar" ${disabled ? 'disabled' : ''}>${icon('cal', 15)}</button></div>`;
const dateOf = (el) => (el && el.value.trim() ? parseDate(el.value) : null);
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cal]'); if (!b || b.disabled) return;
  const inp = document.getElementById(b.dataset.cal); if (!inp) return;
  if (Pop.el) return Pop.close();
  openCalendar(b.closest('.datef') || inp, inp.value, (v) => { inp.value = fdate(v); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.focus(); });
});
document.addEventListener('keydown', (e) => {
  // Alt+Down in a date field opens the calendar, like Windows date pickers
  if (e.altKey && e.key === 'ArrowDown' && e.target.matches('.datef input')) { e.preventDefault(); const b = e.target.parentElement.querySelector('[data-cal]'); if (b) b.click(); }
});
