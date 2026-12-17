/* Project OS home page: the glyph sphere behind the hero.
   A slowly turning globe of small marks (dots, stars, brackets) that breathes, swaps its marks now and then, and leans and
   parts around the pointer. Colors come from tokens.css, so light and dark follow the theme toggle.
   It pauses when the hero is off screen or the tab is hidden, and draws one still frame under reduced motion.
   Purely decorative: the canvas is aria-hidden and never takes pointer events. */
(function () {
  'use strict';
  var canvas = document.getElementById('hzOrb');
  if (!canvas || !canvas.getContext) return;
  var host = canvas.parentElement;
  var ctx = canvas.getContext('2d');
  var root = document.documentElement;
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduce() { return !!(mqReduce && mqReduce.matches); }

  var GLYPHS = ['·', '•', '∙', '*', '+', '×', '※', ':', '°', ']', '[', '∘', '⁎', '-', '|'];
  /* most marks are dots, like a printed globe. the rest are small symbols */
  var POOL = [0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  function pick(r) { return POOL[Math.floor(r * POOL.length)]; }
  var BAR = GLYPHS.length - 1; /* the "|" mark, used when the pointer pulls a mark into a streak */
  var CELL = 32;               /* atlas cell size in device pixels */
  var atlas = null, atlasKey = '';
  var pts = [], W = 0, H = 0, dpr = 1, R = 100, cx = 0, cy = 0;
  var hole = { x: 0, y: 0, rx: 0, ry: 0 };
  var running = false, visible = true, raf = 0, t0 = 0, last = 0, born = 0;
  var tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  var ptr = { x: -9999, y: -9999, on: false, k: 0 };

  function css(name, fallback) {
    var v = getComputedStyle(root).getPropertyValue(name).trim();
    return v || fallback;
  }

  /* draw every mark once per color, so each frame is only drawImage calls */
  function buildAtlas() {
    var ink = css('--muted', '#5b6680'), acc = css('--primary', '#2f55e4');
    var key = ink + acc;
    if (key === atlasKey && atlas) return;
    atlasKey = key;
    atlas = document.createElement('canvas');
    atlas.width = CELL * GLYPHS.length; atlas.height = CELL * 2;
    var a = atlas.getContext('2d');
    a.textAlign = 'center'; a.textBaseline = 'middle';
    a.font = '600 22px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
    [ink, acc].forEach(function (c, row) {
      a.fillStyle = c;
      GLYPHS.forEach(function (g, i) { a.fillText(g, i * CELL + CELL / 2, row * CELL + CELL / 2 + 1); });
    });
  }

  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  /* even spread over the sphere (golden spiral) */
  function makePoints(n) {
    pts = [];
    var ga = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < n; i++) {
      var y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), th = ga * i;
      pts.push({
        x: Math.cos(th) * r, y: y, z: Math.sin(th) * r,
        lat: Math.asin(y),
        g: pick(rnd(i)),
        next: rnd(i + 7) * 6,
        acc: rnd(i + 3) < .07 ? 1 : 0,
        size: .7 + rnd(i + 11) * .55,
        pull: 0
      });
    }
  }

  function layout() {
    var rect = host.getBoundingClientRect();
    W = Math.max(1, Math.round(canvas.clientWidth));
    H = Math.max(1, Math.round(canvas.clientHeight));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    var c = canvas.getBoundingClientRect();
    /* center the sphere on the hero copy: from the headline to the trial note */
    var h1 = host.querySelector('h1'), note = host.querySelector('.hz-note');
    var top = h1 ? h1.getBoundingClientRect().top : rect.top, bot = note ? note.getBoundingClientRect().bottom : rect.bottom;
    cx = W / 2; cy = (top + bot) / 2 - c.top;
    var narrow = W < 700;
    R = narrow ? Math.min(W * .56, (bot - top) * .62) : Math.min(W * .37, (bot - top) * .8, 540);
    R = Math.max(120, Math.min(R, (cy - 8) / 1.05, (H - cy - 8) / 1.05));
    /* where the copy sits: marks there are drawn lighter so the words stay easy to read */
    var p = host.querySelector('p');
    var pr = p ? p.getBoundingClientRect() : rect;
    hole = { x: cx, y: cy, rx: Math.max(120, pr.width / 2 + 10), ry: Math.max(80, (bot - top) / 2) };
    var n = Math.round(Math.min(1500, Math.max(520, R * R * .0068)));
    if (n !== pts.length) makePoints(n);
    buildAtlas();
  }

  function draw(now) {
    var t = (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    var still = reduce();
    tilt.x += (tilt.tx - tilt.x) * Math.min(1, dt * 2.5);
    tilt.y += (tilt.ty - tilt.y) * Math.min(1, dt * 2.5);
    ptr.k += ((ptr.on ? 1 : 0) - ptr.k) * Math.min(1, dt * 4);

    var ry = (still ? .6 : t * .16) + tilt.y, rx = -.32 + tilt.x;
    var cyR = Math.cos(ry), syR = Math.sin(ry), cxR = Math.cos(rx), sxR = Math.sin(rx);
    var breathe = still ? 1 : 1 + Math.sin(t * .7) * .018;
    var appear = still ? 1 : Math.min(1, (now - born) / 900);
    var grow = .9 + .1 * (1 - Math.pow(1 - appear, 3));
    var cell = CELL;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var dark = root.getAttribute('data-theme') === 'dark';
    var baseA = dark ? .95 : .9;
    var pullR = Math.max(70, R * .26);

    for (var i = 0; i < pts.length; i++) {
      var q = pts[i];
      /* swap the mark now and then */
      if (!still && t > q.next) { q.g = pick(Math.random()); q.next = t + 2 + Math.random() * 5; }
      /* a slow wave runs over the latitudes */
      var wave = still ? 1 : 1 + Math.sin(q.lat * 5 - t * 1.3) * .022;
      var x = q.x, y = q.y, z = q.z;
      var x1 = x * cyR + z * syR, z1 = -x * syR + z * cyR;
      var y2 = y * cxR - z1 * sxR, z2 = y * sxR + z1 * cxR;
      var rr = R * breathe * wave * grow;
      var sx = cx + x1 * rr, sy = cy + y2 * rr;
      var depth = (z2 + 1) / 2; /* 0 back, 1 front */

      /* the pointer pushes nearby front marks aside and pulls them into short streaks */
      var target = 0, ang = 0;
      if (ptr.k > .01 && depth > .35) {
        var dx = sx - ptr.x, dy = sy - ptr.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < pullR) { target = (1 - d / pullR) * ptr.k; ang = Math.atan2(dy, dx); }
      }
      q.pull += (target - q.pull) * Math.min(1, dt * 8 || 1);
      if (q.pull > .01) { sx += Math.cos(ang) * q.pull * 22; sy += Math.sin(ang) * q.pull * 22; }

      var a = (.16 + depth * .84) * baseA * appear;
      var ex = (sx - hole.x) / hole.rx, ey = (sy - hole.y) / hole.ry;
      if (ex * ex + ey * ey < 1) a *= dark ? .55 : .5;
      var s = (.38 + depth * .42) * q.size * (1 + q.pull * .35);
      var g = q.pull > .45 ? BAR : q.g;
      var w = cell * s;
      ctx.globalAlpha = a;
      if (g === BAR && q.pull > .45) {
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang + Math.PI / 2);
        ctx.drawImage(atlas, g * cell, q.acc * cell, cell, cell, -w / 2, -w / 2 * (1 + q.pull), w, w * (1 + q.pull));
        ctx.restore();
      } else {
        ctx.drawImage(atlas, g * cell, q.acc * cell, cell, cell, sx - w / 2, sy - w / 2, w, w);
      }
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    raf = 0;
    if (!running) return;
    draw(now);
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (reduce()) { running = false; draw(performance.now()); return; }
    if (running || !visible || document.hidden) return;
    running = true; last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  /* pointer: lean toward it and part the marks under it (listening on the whole hero, the canvas takes no events) */
  var section = host.closest('section') || host;
  section.addEventListener('pointermove', function (e) {
    var c = canvas.getBoundingClientRect();
    ptr.x = e.clientX - c.left; ptr.y = e.clientY - c.top; ptr.on = true;
    tilt.ty = Math.max(-1, Math.min(1, (ptr.x - cx) / (R * 2))) * .45;
    tilt.tx = Math.max(-1, Math.min(1, (ptr.y - cy) / (R * 2))) * -.3;
    if (reduce()) draw(performance.now());
  }, { passive: true });
  section.addEventListener('pointerleave', function () { ptr.on = false; tilt.tx = 0; tilt.ty = 0; });
  section.addEventListener('pointercancel', function () { ptr.on = false; tilt.tx = 0; tilt.ty = 0; });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); else stop(); }).observe(canvas);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  if (mqReduce) {
    var onChange = function () { stop(); start(); };
    if (mqReduce.addEventListener) mqReduce.addEventListener('change', onChange); else if (mqReduce.addListener) mqReduce.addListener(onChange);
  }
  /* theme and language changes: redraw the marks in the new colors and re-center on the new copy */
  new MutationObserver(function () { layout(); if (!running) draw(performance.now()); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme', 'dir', 'lang'] });
  var resizeT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { layout(); if (!running) draw(performance.now()); }, 120);
  });

  function init() {
    layout();
    t0 = born = performance.now();
    canvas.classList.add('on');
    start();
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(init); else init();
})();
