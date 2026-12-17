/* The organization logo editor, used by the organization Settings and by the super admin page.
   A logo picked by the person is checked here against the platform rules (the server sends the same rules and checks every saved
   logo again). A logo that fits is resized and saved. One that does not fit opens a warning with the rules, the file's own values
   and three choices: fix it with AI, use it as it is (only when the server would take it) or choose another file. The fix is
   planned by Claude on the server (where the logo is, which background to remove) and carried out here on a canvas, and the
   result is shown on light and dark before anything is saved. Without AI the same fix runs on plain rules, and the screen says so.
   The editor knows nothing about the page around it: create() gets the page's dialog, toast and request helpers. */
(function () {
  'use strict';
  const PM = (window.PM = window.PM || {});

  const STR = {
    en: {
      title: 'Organization logo', sub: 'Shown at the top of the side menu and on reports for everyone in {name}. Without a logo everyone sees the Project OS logo.',
      on_light: 'Light', on_dark: 'Dark', none: 'No logo yet. Everyone sees the Project OS logo.', default_alt: 'Project OS logo',
      meta: '{w} x {h} pixels, {type}, {kb} KB', meta_ai: 'Fixed with AI', updated: 'Updated {date}',
      upload: 'Upload logo', replace: 'Replace logo', remove: 'Remove', rules_h: 'Logo requirements', view_only: 'Only an organization Admin can change the logo.',
      r_format: 'Format', r_format_v: 'PNG, SVG, WebP or JPEG. PNG or SVG works best.',
      r_shape: 'Shape', r_shape_v: 'Square or wider than tall, up to {max} times wider than tall.',
      r_size: 'Size', r_size_v: 'At least {min} pixels tall. About 640 x 160 pixels is ideal.',
      r_bg: 'Background', r_bg_v: 'Transparent, so the logo sits well on light and dark screens.',
      r_margin: 'Empty space', r_margin_v: 'Little empty space around the logo.',
      r_weight: 'File size', r_weight_v: 'Up to {mb} MB to upload. It is made smaller before saving.',
      yours: 'Your file', ok: 'Fits', no: 'Does not fit',
      v_format: '{type}', v_shape: '{r} to 1 ({w} x {h})', v_size: '{h} pixels tall', v_vector: 'Vector, any size',
      v_bg_clear: 'Transparent', v_bg_plain: 'Solid {color}', v_bg_busy: 'Not transparent',
      v_margin: '{p}% empty on one side', v_margin_ok: 'Tight',
      warn_title: 'This logo does not fit the platform', warn_p: 'The platform needs the logo to meet these requirements. AI can fix it for you: it finds the logo in the image, removes a plain background, trims the empty space and resizes it. You see the result before anything is saved.',
      warn_hard: 'It cannot be used as it is, because of its shape or size.',
      fix_ai: 'Fix with AI', use_as_is: 'Use as it is', other: 'Choose another file', cancel: 'Cancel',
      fixing: 'Fixing the logo', fixed_title: 'Your fixed logo', before: 'Before', after: 'After',
      fixed_ai: 'AI checked your logo. {notes}', fixed_rules: 'Fixed with automatic rules, because {why}. Check the result carefully.',
      why_no_key: 'AI is not set up on this server', why_ai_off: 'AI is turned off for your organization', why_limit: 'the AI limit is reached', why_error: 'AI could not be reached',
      still: 'Still not right:', upscaled: 'The logo was small, so it was enlarged and may look soft. A larger file gives a sharper result.',
      use_fixed: 'Use this logo', saved: 'Logo saved', removed: 'Logo removed',
      rm_q: 'Remove the organization logo?', rm_p: 'Everyone in {name} sees the Project OS logo again, in the side menu and on new reports.',
      e_read: 'This file could not be opened as an image. Choose a PNG, SVG, WebP or JPEG file.', e_big: 'This file is larger than {mb} MB. Choose a smaller one.', e_fit: 'The logo could not be made small enough. Choose a simpler or smaller file.',
    },
    ar: {
      title: 'شعار المؤسسة', sub: 'يظهر أعلى القائمة الجانبية وفي التقارير لكل من في {name}. بدون شعار يرى الجميع شعار Project OS.',
      on_light: 'فاتح', on_dark: 'داكن', none: 'لا يوجد شعار بعد. يرى الجميع شعار Project OS.', default_alt: 'شعار Project OS',
      meta: '{w} × {h} بكسل، {type}، {kb} كيلوبايت', meta_ai: 'تم إصلاحه بالذكاء الاصطناعي', updated: 'تم التحديث {date}',
      upload: 'رفع الشعار', replace: 'استبدال الشعار', remove: 'إزالة', rules_h: 'متطلبات الشعار', view_only: 'يمكن لمسؤول المؤسسة فقط تغيير الشعار.',
      r_format: 'الصيغة', r_format_v: 'PNG أو SVG أو WebP أو JPEG. الأفضل PNG أو SVG.',
      r_shape: 'الشكل', r_shape_v: 'مربع أو أعرض من ارتفاعه، حتى {max} أضعاف الارتفاع.',
      r_size: 'الحجم', r_size_v: 'ارتفاع {min} بكسل على الأقل. المثالي نحو 640 × 160 بكسل.',
      r_bg: 'الخلفية', r_bg_v: 'شفافة، ليظهر الشعار جيدا على الشاشات الفاتحة والداكنة.',
      r_margin: 'المساحة الفارغة', r_margin_v: 'مساحة فارغة قليلة حول الشعار.',
      r_weight: 'حجم الملف', r_weight_v: 'حتى {mb} ميجابايت للرفع. يصغر قبل الحفظ.',
      yours: 'ملفك', ok: 'مناسب', no: 'غير مناسب',
      v_format: '{type}', v_shape: '{r} إلى 1 ({w} × {h})', v_size: 'ارتفاع {h} بكسل', v_vector: 'متجه، أي حجم',
      v_bg_clear: 'شفافة', v_bg_plain: 'لون ثابت {color}', v_bg_busy: 'غير شفافة',
      v_margin: '{p}% فارغ في أحد الجوانب', v_margin_ok: 'محكم',
      warn_title: 'هذا الشعار لا يناسب المنصة', warn_p: 'تحتاج المنصة أن يحقق الشعار هذه المتطلبات. يمكن للذكاء الاصطناعي إصلاحه لك: يحدد الشعار في الصورة ويزيل الخلفية الثابتة ويقص المساحة الفارغة ويغير الحجم. ترى النتيجة قبل حفظ أي شيء.',
      warn_hard: 'لا يمكن استخدامه كما هو بسبب شكله أو حجمه.',
      fix_ai: 'إصلاح بالذكاء الاصطناعي', use_as_is: 'استخدامه كما هو', other: 'اختيار ملف آخر', cancel: 'إلغاء',
      fixing: 'جار إصلاح الشعار', fixed_title: 'الشعار بعد الإصلاح', before: 'قبل', after: 'بعد',
      fixed_ai: 'راجع الذكاء الاصطناعي شعارك. {notes}', fixed_rules: 'تم الإصلاح بقواعد تلقائية لأن {why}. راجع النتيجة جيدا.',
      why_no_key: 'الذكاء الاصطناعي غير مفعل على هذا الخادم', why_ai_off: 'الذكاء الاصطناعي متوقف في مؤسستك', why_limit: 'تم بلوغ حد الذكاء الاصطناعي', why_error: 'تعذر الوصول إلى الذكاء الاصطناعي',
      still: 'ما زال غير مناسب:', upscaled: 'كان الشعار صغيرا فتم تكبيره وقد يبدو غير حاد. ملف أكبر يعطي نتيجة أوضح.',
      use_fixed: 'استخدام هذا الشعار', saved: 'تم حفظ الشعار', removed: 'تمت إزالة الشعار',
      rm_q: 'إزالة شعار المؤسسة؟', rm_p: 'سيرى كل من في {name} شعار Project OS مرة أخرى في القائمة الجانبية وفي التقارير الجديدة.',
      e_read: 'تعذر فتح هذا الملف كصورة. اختر ملف PNG أو SVG أو WebP أو JPEG.', e_big: 'هذا الملف أكبر من {mb} ميجابايت. اختر ملفا أصغر.', e_fit: 'تعذر تصغير الشعار بما يكفي. اختر ملفا أبسط أو أصغر.',
    },
  };

  // The same rules the server sends. The server's copy wins when it arrives.
  const DEFAULT_RULES = { formats: ['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'], max_bytes: 150 * 1024, max_upload_mb: 10, min_height: 64, max_side: 2000, ratio_min: 1, ratio_max: 5, box: { w: 800, h: 160 }, margin_max: 0.12 };
  const TYPE_NAME = { 'image/png': 'PNG', 'image/svg+xml': 'SVG', 'image/webp': 'WebP', 'image/jpeg': 'JPEG', 'image/gif': 'GIF', 'image/bmp': 'BMP' };
  const ICON = {
    ok: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>',
    no: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>',
    ai: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>',
  };
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m));

  // ---------- reading and measuring ----------
  function loadImage(src) {
    return new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(new Error('read')); i.src = src; });
  }
  const fileToDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('read')); r.readAsDataURL(blob); });
  function svgSize(text) {
    const tag = (text.match(/<svg\b[^>]*>/i) || [''])[0];
    const vb = tag.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
    if (vb) return { w: +vb[1], h: +vb[2] };
    const w = tag.match(/\swidth\s*=\s*["']([\d.]+)(px)?["']/i), h = tag.match(/\sheight\s*=\s*["']([\d.]+)(px)?["']/i);
    return w && h ? { w: +w[1], h: +h[1] } : null;
  }
  // the same test the server runs, so a file it would refuse is turned into a PNG instead of being sent
  const svgSafe = (s) => /<svg[\s>]/i.test(s) && !/<script|<foreignObject|<iframe|<embed|<object|\son\w+\s*=|javascript:|<!ENTITY|<\?xml-stylesheet|@import/i.test(s)
    && !(s.match(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi) || []).some((l) => !/=\s*["']#/.test(l)) && !/url\(\s*["']?(?!#)/i.test(s);

  // Draws a source on a canvas no larger than max on its longest side.
  function toCanvas(img, w, h, max) {
    const k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const fromHex = (h) => { const s = String(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };

  // What the pixels say: transparency, a plain background, where the logo itself is.
  function measure(c) {
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
    const px = (x, y) => { const i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
    const border = [];
    const step = Math.max(1, Math.floor(Math.min(W, H) / 60));
    for (let x = 0; x < W; x += step) { border.push(px(x, 0), px(x, H - 1)); }
    for (let y = 0; y < H; y += step) { border.push(px(0, y), px(W - 1, y)); }
    const clearEdge = border.filter((p) => p[3] < 200).length / border.length;
    let anyClear = clearEdge > 0.05;
    if (!anyClear) for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 200) { anyClear = true; break; }
    const solid = border.filter((p) => p[3] >= 200);
    let bg = null, plain = false;
    if (solid.length) {
      const med = [0, 1, 2].map((k) => solid.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(solid.length / 2)]);
      plain = solid.filter((p) => dist(p, med) < 32).length / border.length > 0.85;
      bg = med;
    }
    const transparent = clearEdge > 0.6;
    // the logo is every pixel that is visible and differs from a plain background
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] <= 16) continue;
      if (!transparent && plain && dist([d[i], d[i + 1], d[i + 2]], bg) < 40) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const box = x1 < 0 ? { x: 0, y: 0, w: W, h: H } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    const margin = Math.max(box.x / W, (W - box.x - box.w) / W, box.y / H, (H - box.y - box.h) / H);
    return { transparent, anyClear, plain: !transparent && plain, bg, box, margin };
  }

  // Reads a picked file and checks it. Answers { src, type, w, h, vector, svgText, canvas, m, checks, passed, hardOk }.
  async function analyze(file, R) {
    if (file.size > R.max_upload_mb * 1024 * 1024) throw new Error('big');
    const type = file.type || (/\.svg$/i.test(file.name || '') ? 'image/svg+xml' : '');
    const vector = type === 'image/svg+xml';
    let svgText = '', url, w, h, img;
    if (vector) {
      svgText = await file.text();
      const sz = svgSize(svgText);
      url = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText)));
      img = await loadImage(url);
      w = sz ? sz.w : img.naturalWidth || 300; h = sz ? sz.h : img.naturalHeight || 150;
    } else {
      url = await fileToDataUrl(file);
      img = await loadImage(url);
      w = img.naturalWidth; h = img.naturalHeight;
    }
    if (!(w > 0 && h > 0)) throw new Error('read');
    return checkImage({ img, src: url, type, w, h, vector, svgText, bytes: file.size }, R);
  }
  function checkImage(a, R) {
    const canvas = toCanvas(a.img, a.w, a.h, 512);
    const m = measure(canvas);
    const ratio = a.w / a.h;
    const checks = [
      { key: 'format', ok: R.formats.includes(a.type) && (!a.vector || svgSafe(a.svgText)), hard: false, v: ['v_format', { type: TYPE_NAME[a.type] || a.type || '?' }] },
      { key: 'shape', ok: ratio >= R.ratio_min - 0.02 && ratio <= R.ratio_max + 0.02, hard: true, v: ['v_shape', { r: ratio.toFixed(2), w: Math.round(a.w), h: Math.round(a.h) }] },
      { key: 'size', ok: a.vector || a.h >= R.min_height, hard: true, v: a.vector ? ['v_vector', {}] : ['v_size', { h: Math.round(a.h) }] },
      { key: 'bg', ok: m.transparent, hard: false, v: m.transparent ? ['v_bg_clear', {}] : m.plain ? ['v_bg_plain', { color: hex(m.bg) }] : ['v_bg_busy', {}] },
      { key: 'margin', ok: m.margin <= R.margin_max, hard: false, v: m.margin <= R.margin_max ? ['v_margin_ok', {}] : ['v_margin', { p: Math.round(m.margin * 100) }] },
    ];
    return { ...a, canvas, m, checks, passed: checks.every((c) => c.ok), hardOk: checks.filter((c) => c.hard).every((c) => c.ok) };
  }

  // ---------- making the saved file ----------
  async function encode(c, R) {
    for (let k = 1; k > 0.3; k *= 0.8) {
      let cv = c;
      if (k < 1) { cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(c.width * k)); cv.height = Math.max(1, Math.round(c.height * k)); cv.getContext('2d').drawImage(c, 0, 0, cv.width, cv.height); }
      if (cv.height < R.min_height) break;
      for (const [t, qy] of [['image/png'], ['image/webp', 0.92]]) {
        const blob = await new Promise((ok) => cv.toBlob(ok, t, qy));
        if (blob && blob.type === t && blob.size <= R.max_bytes) return { dataUrl: await fileToDataUrl(blob), w: cv.width, h: cv.height, type: t, bytes: blob.size };
      }
    }
    throw new Error('fit');
  }
  // A logo that fits: kept as it is when it is a clean small SVG, otherwise resized into the box.
  async function normalize(a, R) {
    if (a.vector && svgSafe(a.svgText) && new Blob([a.svgText]).size <= R.max_bytes) return { dataUrl: a.src, w: a.w, h: a.h, type: 'image/svg+xml', bytes: new Blob([a.svgText]).size };
    const k = Math.min(R.box.w / a.w, R.box.h / a.h, a.vector ? Infinity : 1);
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(a.w * k)); c.height = Math.max(1, Math.round(a.h * k));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a.img, 0, 0, c.width, c.height);
    return encode(c, R);
  }

  // The plan when there is no AI: remove a plain background, trim, pad, fit the shape.
  const rulesPlan = (a) => ({ background: a.m.plain ? 'remove' : 'keep', background_color: a.m.bg ? hex(a.m.bg) : null, trim: true, padding: 0.06 });

  // Carries out a plan on the original picture. Answers a canvas and whether it had to be enlarged.
  function applyPlan(a, plan, R) {
    // work at a good size: big enough to keep detail, small enough to stay quick
    const big = Math.max(a.w, a.h), k0 = a.vector ? 1600 / big : Math.min(1, 1600 / big);
    let c = document.createElement('canvas'); c.width = Math.max(1, Math.round(a.w * k0)); c.height = Math.max(1, Math.round(a.h * k0));
    let g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a.img, 0, 0, c.width, c.height);
    const cut = (x, y, w, h) => { const n = document.createElement('canvas'); n.width = Math.max(1, Math.round(w)); n.height = Math.max(1, Math.round(h)); n.getContext('2d').drawImage(c, x, y, w, h, 0, 0, n.width, n.height); c = n; g = c.getContext('2d'); };
    if (plan.crop) cut(plan.crop.x * c.width, plan.crop.y * c.height, plan.crop.w * c.width, plan.crop.h * c.height);
    const W = c.width, H = c.height;
    let img = g.getImageData(0, 0, W, H); const d = img.data;
    // background: everything joined to the edge that has the background color becomes transparent, with a soft edge
    let bg = null;
    if (plan.background === 'remove') {
      bg = plan.background_color ? fromHex(plan.background_color) : a.m.bg;
      if (bg) {
        const TOL = 42, SOFT = 78, seen = new Uint8Array(W * H), stack = [];
        const near = (i) => d[i * 4 + 3] > 0 && dist([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], bg) < SOFT;
        for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
        for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
        while (stack.length) {
          const i = stack.pop(); if (seen[i]) continue; seen[i] = 1;
          if (!near(i)) continue;
          const e = dist([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], bg);
          d[i * 4 + 3] = e < TOL ? 0 : Math.round(d[i * 4 + 3] * (e - TOL) / (SOFT - TOL));
          if (e >= TOL) continue; // a soft edge pixel stops the fill, so it never runs into the logo
          const x = i % W, y = (i - x) / W;
          if (x > 0) stack.push(i - 1); if (x < W - 1) stack.push(i + 1); if (y > 0) stack.push(i - W); if (y < H - 1) stack.push(i + W);
        }
        g.putImageData(img, 0, 0);
      }
    }
    // trim the empty space
    if (plan.trim !== false) {
      img = g.getImageData(0, 0, W, H);
      const keepBg = plan.background !== 'remove' && a.m.plain ? a.m.bg : null;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (img.data[i + 3] <= 16) continue;
        if (keepBg && dist([img.data[i], img.data[i + 1], img.data[i + 2]], keepBg) < 40) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 >= 0) cut(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }
    // padding, then the shape: never taller than wide, never wider than the limit
    const pad = Math.round(Math.max(0, Math.min(0.2, plan.padding == null ? 0.06 : plan.padding)) * c.height);
    let w = c.width + pad * 2, h = c.height + pad * 2;
    if (w / h < R.ratio_min) w = Math.ceil(h * R.ratio_min);
    if (w / h > R.ratio_max) h = Math.ceil(w / R.ratio_max);
    const out = document.createElement('canvas');
    // fit into the box, and enlarge a logo that is too small to stay sharp
    let k = Math.min(1, R.box.w / w, R.box.h / h), upscaled = false;
    if (h * k < R.min_height) { k = R.min_height / h; upscaled = true; }
    out.width = Math.max(1, Math.round(w * k)); out.height = Math.max(1, Math.round(h * k));
    const og = out.getContext('2d'); og.imageSmoothingQuality = 'high';
    og.drawImage(c, Math.round(((w - c.width) / 2) * k), Math.round(((h - c.height) / 2) * k), Math.round(c.width * k), Math.round(c.height * k));
    return { canvas: out, upscaled };
  }
  // A small picture of the original for Claude: on white where it is transparent, JPEG when it is large.
  async function preview(a) {
    const c = toCanvas(a.img, a.w, a.h, 1024);
    if (a.m.anyClear) { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; const g = n.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, n.width, n.height); g.drawImage(c, 0, 0); return n.toDataURL('image/png'); }
    const png = c.toDataURL('image/png');
    return png.length < 1000000 ? png : c.toDataURL('image/jpeg', 0.9);
  }

  // ---------- the editor ----------
  // o: { lang(), modal, toast, busy, confirm, load(), save(dataUrl, aiFixed), remove(), fix(preview, analysis), orgName(), onChange(logo) }
  function create(o) {
    const L = (k, v) => fill((STR[o.lang && o.lang() === 'ar' ? 'ar' : 'en'] || STR.en)[k] || STR.en[k] || k, v);
    let R = DEFAULT_RULES, state = { logo: null, can_edit: false };
    const ruleText = (k) => L('r_' + k + '_v', { max: R.ratio_max, min: R.min_height, mb: R.max_upload_mb });
    const plate = (src, alt) => `<div class="olg-plate">${src ? `<img src="${escH(src)}" alt="${escH(alt)}">` : ''}</div>`;
    const pair = (src, alt) => `<div class="olg-pair"><figure class="olg-pv light">${src ? plate(src, alt) : `<img class="olg-def" src="brand/full-light.svg" alt="${escH(L('default_alt'))}">`}<figcaption>${escH(L('on_light'))}</figcaption></figure><figure class="olg-pv dark">${src ? plate(src, alt) : `<img class="olg-def" src="brand/full-dark.svg" alt="${escH(L('default_alt'))}">`}<figcaption>${escH(L('on_dark'))}</figcaption></figure></div>`;
    const rulesList = () => `<ul class="olg-rules">${['format', 'shape', 'size', 'bg', 'margin', 'weight'].map((k) => `<li><b>${escH(L('r_' + k))}</b><span>${escH(ruleText(k))}</span></li>`).join('')}</ul>`;
    const checkTable = (a) => `<table class="olg-check"><thead><tr><th>${escH(L('rules_h'))}</th><th>${escH(L('yours'))}</th></tr></thead><tbody>${a.checks.map((c) => `<tr class="${c.ok ? 'ok' : 'no'}"><td><b>${escH(L('r_' + c.key))}</b><div class="small">${escH(ruleText(c.key))}</div></td><td><span class="olg-st">${c.ok ? ICON.ok : ICON.no}<span>${escH(c.ok ? L('ok') : L('no'))}</span></span><div class="small">${escH(L(c.v[0], c.v[1]))}</div></td></tr>`).join('')}</tbody></table>`;

    function draw(host) {
      const lg = state.logo, name = o.orgName ? o.orgName() : '';
      const meta = lg ? [L('meta', { w: lg.width, h: lg.height, type: TYPE_NAME[lg.mime] || lg.mime, kb: Math.max(1, Math.round(lg.bytes / 1024)) }), lg.ai_fixed ? L('meta_ai') : '', lg.updated_at ? L('updated', { date: new Date(lg.updated_at).toLocaleDateString(o.lang && o.lang() === 'ar' ? 'ar' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }) }) : ''].filter(Boolean).join('. ') : L('none');
      host.innerHTML = `<div class="olg">${pair(lg && lg.data_url, name)}<p class="small muted olg-meta">${escH(meta)}</p>
        ${state.can_edit ? `<div class="olg-acts"><label class="btn"><input type="file" class="sr-file" data-olg-file accept="image/png,image/svg+xml,image/webp,image/jpeg,image/gif,image/bmp,.svg">${ICON.up}<span>${escH(lg ? L('replace') : L('upload'))}</span></label>${lg ? `<button type="button" class="btn ghost danger" data-olg-rm>${escH(L('remove'))}</button>` : ''}</div>` : `<p class="small muted">${escH(L('view_only'))}</p>`}
        <details class="olg-req"><summary>${escH(L('rules_h'))}</summary>${rulesList()}</details></div>`;
      const f = host.querySelector('[data-olg-file]');
      if (f) f.onchange = (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) picked(host, file); };
      const rm = host.querySelector('[data-olg-rm]');
      if (rm) rm.onclick = async () => {
        if (!(await o.confirm({ title: L('rm_q'), message: escH(L('rm_p', { name: o.orgName ? o.orgName() : '' })), ok: L('remove'), danger: true }))) return;
        const r = await o.busy(rm, () => o.remove());
        if (r !== undefined) { state.logo = null; o.toast(L('removed'), 'ok'); draw(host); if (o.onChange) o.onChange(null); }
      };
    }
    async function store(host, made, aiFixed) {
      const r = await o.save(made.dataUrl, aiFixed);
      if (r && r.logo !== undefined) { state.logo = r.logo; o.toast(L('saved'), 'ok'); draw(host); if (o.onChange) o.onChange(r.logo); return true; }
      return false;
    }
    async function picked(host, file) {
      let a;
      try { a = await analyze(file, R); }
      catch (e) { o.toast(e.message === 'big' ? L('e_big', { mb: R.max_upload_mb }) : L('e_read'), 'err'); return; }
      if (a.passed) {
        await o.busy(null, async () => { let made; try { made = await normalize(a, R); } catch (e) { throw new Error(L('e_fit')); } await store(host, made, false); });
        return;
      }
      warn(host, a);
    }
    // The warning: the rules, what the file has, and the choices.
    function warn(host, a) {
      const m = o.modal({ title: L('warn_title'), size: 'lg',
        body: `<div class="olg-warn"><p>${escH(L('warn_p'))}</p>${pair(a.src, '')}${checkTable(a)}${a.hardOk ? '' : `<p class="small olg-hard">${ICON.no}<span>${escH(L('warn_hard'))}</span></p>`}</div>`,
        footer: `<label class="btn"><input type="file" class="sr-file" data-olg-other accept="image/png,image/svg+xml,image/webp,image/jpeg,image/gif,image/bmp,.svg"><span>${escH(L('other'))}</span></label>${a.hardOk ? `<button type="button" class="btn" data-olg-asis>${escH(L('use_as_is'))}</button>` : ''}<button type="button" class="btn primary" data-olg-fix>${ICON.ai}<span>${escH(L('fix_ai'))}</span></button>` });
      m.$('[data-olg-other]').onchange = (e) => { const file = e.target.files[0]; if (file) { m.close(); picked(host, file); } };
      const asis = m.$('[data-olg-asis]');
      if (asis) asis.onclick = () => o.busy(asis, async () => { let made; try { made = await normalize(a, R); } catch (e) { throw new Error(L('e_fit')); } if (await store(host, made, false)) m.close(); });
      const fixBtn = m.$('[data-olg-fix]');
      fixBtn.onclick = () => o.busy(fixBtn, async () => {
        const ans = await o.fix(await preview(a), { width: Math.round(a.w), height: Math.round(a.h), transparent: a.m.transparent, failed: a.checks.filter((c) => !c.ok).map((c) => `${STR.en['r_' + c.key]}: ${fill(STR.en[c.v[0]], c.v[1])}`) });
        const ai = ans && ans.engine === 'ai' && ans.plan;
        const plan = ai ? { ...rulesPlan(a), ...ans.plan } : rulesPlan(a);
        const done = applyPlan(a, plan, R);
        let made; try { made = await encode(done.canvas, R); } catch (e) { throw new Error(L('e_fit')); }
        const after = checkImage({ img: await loadImage(made.dataUrl), src: made.dataUrl, type: made.type, w: made.w, h: made.h, vector: false, svgText: '', bytes: made.bytes }, R);
        m.close();
        result(host, a, made, after, ai ? { ai: true, notes: ans.plan.notes || '' } : { ai: false, why: (ans && ans.reason) || 'error' }, done.upscaled);
      });
    }
    // The fixed logo next to the original, before anything is saved.
    function result(host, a, made, after, how, upscaled) {
      const left = after.checks.filter((c) => !c.ok && c.hard);
      const note = how.ai ? L('fixed_ai', { notes: how.notes }) : L('fixed_rules', { why: L('why_' + how.why) || L('why_error') });
      const m = o.modal({ title: L('fixed_title'), size: 'lg',
        body: `<div class="olg-warn"><p class="olg-note ${how.ai ? 'ai' : ''}">${how.ai ? ICON.ai : ''}<span>${escH(note)}</span></p>
          <div class="olg-ba"><div><h4>${escH(L('before'))}</h4>${pair(a.src, '')}</div><div><h4>${escH(L('after'))}</h4>${pair(made.dataUrl, '')}<p class="small muted">${escH(L('meta', { w: made.w, h: made.h, type: TYPE_NAME[made.type], kb: Math.max(1, Math.round(made.bytes / 1024)) }))}</p></div></div>
          ${upscaled ? `<p class="small olg-hard">${ICON.no}<span>${escH(L('upscaled'))}</span></p>` : ''}
          ${left.length ? `<p class="small olg-hard">${ICON.no}<span>${escH(L('still'))} ${escH(left.map((c) => L('r_' + c.key)).join(', '))}</span></p>` : ''}</div>`,
        footer: `<button type="button" class="btn" data-close>${escH(L('cancel'))}</button><label class="btn"><input type="file" class="sr-file" data-olg-other accept="image/png,image/svg+xml,image/webp,image/jpeg,image/gif,image/bmp,.svg"><span>${escH(L('other'))}</span></label><button type="button" class="btn primary" data-olg-use ${after.hardOk ? '' : 'disabled'}>${escH(L('use_fixed'))}</button>` });
      m.$('[data-olg-other]').onchange = (e) => { const file = e.target.files[0]; if (file) { m.close(); picked(host, file); } };
      const use = m.$('[data-olg-use]');
      use.onclick = () => o.busy(use, async () => { if (await store(host, made, how.ai)) m.close(); });
    }

    return {
      async mount(host) {
        const r = await o.load();
        if (r && r.rules) R = { ...DEFAULT_RULES, ...r.rules };
        state = { logo: (r && r.logo) || null, can_edit: !!(r && r.can_edit) };
        draw(host);
      },
    };
  }

  // A logo as a PNG for reports (Word and PowerPoint cannot hold SVG), at most 600 pixels wide, transparency kept.
  async function asPng(src) {
    if (!src || !/^data:image\//.test(src)) return null;
    try {
      const img = await loadImage(src);
      let sz = { w: img.naturalWidth, h: img.naturalHeight };
      if (/^data:image\/svg/.test(src)) { let txt = ''; try { txt = decodeURIComponent(escape(atob(src.split(',')[1]))); } catch (e) { /* size from the image */ } sz = svgSize(txt) || { w: sz.w || 640, h: sz.h || 160 }; }
      const k = Math.min(600 / sz.w, 240 / sz.h, /^data:image\/svg/.test(src) ? Infinity : 1);
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sz.w * k)); c.height = Math.max(1, Math.round(sz.h * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      return { data: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
    } catch (e) { return null; }
  }

  PM.orgLogo = { create, analyze, checkImage, applyPlan, normalize, rulesPlan, asPng, RULES: DEFAULT_RULES, STR };
})();
