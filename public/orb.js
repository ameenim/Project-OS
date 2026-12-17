/* Project OS home page: the glyph sphere behind the hero.
   A slowly turning globe of small marks (dots, stars, brackets) that breathes, swaps its marks now and then, and leans and
   parts around the pointer. Colors come from tokens.css, so light and dark follow the theme toggle.
   Smoothness: every change is eased over time and never snaps. Marks crossfade when they swap, a mark blends into a streak
   as the pointer pulls it, the copy area fades the marks with a soft edge, the pointer and the layout glide to new values,
   and the clock only runs while the sphere is drawn, so it resumes where it stopped.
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
  var BAR = GLYPHS.length - 1; /* the "|" mark a pulled mark stretches into */
  var CELL = 32;               /* atlas cell size in device pixels */
  var SWAP = .6;               /* seconds a swapped mark takes to crossfade */
  var atlas = null, atlasKey = '';
  var pts = [], W = 0, H = 0, dpr = 1, laidOutW = 0;
  /* live layout values glide toward their targets, so a resize or a language change never makes the sphere jump */
  var cur = null, tgt = { R: 100, cx: 0, cy: 0, hx: 0, hy: 0, hrx: 1, hry: 1 };
  var running = false, visible = true, raf = 0, last = 0, clock = 0;
  var tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  var ptr = { x: 0, y: 0, sx: 0, sy: 0, on: false, k: 0, seen: false };

  /* frame rate independent easing: the share of the gap to close in dt seconds */
  function follow(rate, dt) { return 1 - Math.exp(-rate * dt); }
  function smooth(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function expoOut(x) { return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); }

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
      var g = pick(rnd(i));
      pts.push({
        x: Math.cos(th) * r, y: y, z: Math.sin(th) * r,
        lat: Math.asin(y),
        g: g, pg: g, f: 1,          /* current mark, previous mark, crossfade progress */
        next: 1.5 + rnd(i + 7) * 6,
        acc: rnd(i + 3) < .07 ? 1 : 0,
        size: .7 + rnd(i + 11) * .55,
        pull: 0, ang: 0
      });
    }
  }

  function layout() {
    var rect = host.getBoundingClientRect();
    W = Math.max(1, Math.round(canvas.clientWidth));
    H = Math.max(1, Math.round(canvas.clientHeight));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    var c = canvas.getBoundingClientRect();
    /* center the sphere on the hero copy: from the headline to the trial note */
    var h1 = host.querySelector('h1'), note = host.querySelector('.hz-note');
    var top = h1 ? h1.getBoundingClientRect().top : rect.top, bot = note ? note.getBoundingClientRect().bottom : rect.bottom;
    var cx = W / 2, cy = (top + bot) / 2 - c.top;
    var R = W < 700 ? Math.min(W * .56, (bot - top) * .62) : Math.min(W * .37, (bot - top) * .8, 540);
    R = Math.max(120, Math.min(R, (cy - 8) / 1.05, (H - cy - 8) / 1.05));
    /* where the copy sits: marks there are drawn lighter so the words stay easy to read */
    var p = host.querySelector('p');
    var pr = p ? p.getBoundingClientRect() : rect;
    tgt = { R: R, cx: cx, cy: cy, hx: cx, hy: cy, hrx: Math.max(120, pr.width / 2 + 10), hry: Math.max(80, (bot - top) / 2) };
    if (!cur) cur = Object.assign({}, tgt);
    /* rebuild the marks only on a real width change. a phone's address bar only changes the height */
    var n = Math.round(Math.min(1500, Math.max(520, R * R * .0068)));
    if (!pts.length || (W !== laidOutW && Math.abs(n - pts.length) / pts.length > .2)) makePoints(n);
    laidOutW = W;
    buildAtlas();
  }

  function stamp(g, acc, x, y, w, h) {
    ctx.drawImage(atlas, g * CELL, acc * CELL, CELL, CELL, x - w / 2, y - h / 2, w, h);
  }

  function draw(now) {
    var still = reduce();
    var dt = Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (still) dt = 0; else clock += dt;
    var t = clock;

    /* ease the live values toward their targets */
    if (still) cur = Object.assign({}, tgt);
    else { var kL = follow(5, dt); for (var key in tgt) cur[key] += (tgt[key] - cur[key]) * kL; }
    var kT = follow(3, dt);
    tilt.x += (tilt.tx - tilt.x) * kT; tilt.y += (tilt.ty - tilt.y) * kT;
    var kP = follow(8, dt);
    ptr.sx += (ptr.x - ptr.sx) * kP; ptr.sy += (ptr.y - ptr.sy) * kP;
    ptr.k += ((ptr.on ? 1 : 0) - ptr.k) * follow(ptr.on ? 3 : 2, dt);

    var R = cur.R, cx = cur.cx, cy = cur.cy;
    var ry = (still ? .6 : t * .14) + tilt.y, rx = -.32 + tilt.x;
    var cyR = Math.cos(ry), syR = Math.sin(ry), cxR = Math.cos(rx), sxR = Math.sin(rx);
    var breathe = still ? 1 : 1 + Math.sin(t * .6) * .016;
    /* entrance: marks fade in and the sphere settles from slightly smaller, eased out over 1.4s */
    var appear = still ? 1 : expoOut(Math.min(1, t / 1.4));
    var grow = .92 + .08 * appear;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var dark = root.getAttribute('data-theme') === 'dark';
    var baseA = (dark ? .95 : .9) * appear;
    var holeK = dark ? .55 : .5;
    var pullR = Math.max(70, R * .26), pullOn = ptr.k > .002;
    var kPull = follow(4.5, dt), kAng = follow(10, dt);

    for (var i = 0; i < pts.length; i++) {
      var q = pts[i];
      /* swap the mark now and then, crossfading from the old one */
      if (!still) {
        if (t > q.next) { q.pg = q.g; q.g = pick(Math.random()); q.f = 0; q.next = t + 2.5 + Math.random() * 5; }
        if (q.f < 1) q.f = Math.min(1, q.f + dt / SWAP);
      }
      /* a slow wave runs over the latitudes */
      var wave = still ? 1 : 1 + Math.sin(q.lat * 5 - t * 1.1) * .02;
      var x1 = q.x * cyR + q.z * syR, z1 = -q.x * syR + q.z * cyR;
      var y2 = q.y * cxR - z1 * sxR, z2 = q.y * sxR + z1 * cxR;
      var rr = R * breathe * wave * grow;
      var sx = cx + x1 * rr, sy = cy + y2 * rr;
      var depth = (z2 + 1) / 2; /* 0 back, 1 front */

      /* the pointer pushes nearby front marks aside and stretches them into streaks.
         each mark keeps its own push direction, so it eases back along the same line */
      var target = 0;
      if (pullOn) {
        var dx = sx - ptr.sx, dy = sy - ptr.sy, d = Math.sqrt(dx * dx + dy * dy);
        if (d < pullR) {
          target = smooth(0, 1, 1 - d / pullR) * ptr.k * smooth(.3, .5, depth);
          var a0 = Math.atan2(dy, dx), da = a0 - q.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          q.ang += da * (q.pull < .02 ? 1 : kAng);
        }
      }
      q.pull += (target - q.pull) * kPull;
      var pull = q.pull;
      if (pull > .002) { sx += Math.cos(q.ang) * pull * 22; sy += Math.sin(q.ang) * pull * 22; }

      var a = (.16 + depth * .84) * baseA;
      var ex = (sx - cur.hx) / cur.hrx, ey = (sy - cur.hy) / cur.hry;
      a *= holeK + (1 - holeK) * smooth(.8, 1.15, Math.sqrt(ex * ex + ey * ey));
      if (a < .01) continue;
      var w = CELL * (.38 + depth * .42) * q.size * (1 + pull * .35);

      /* how far the mark has turned into a streak */
      var b = smooth(.2, .7, pull);
      if (b < 1) {
        var dotA = a * (1 - b);
        if (q.f < 1) {
          var e = q.f * q.f * (3 - 2 * q.f);
          ctx.globalAlpha = dotA * (1 - e); stamp(q.pg, q.acc, sx, sy, w, w);
          ctx.globalAlpha = dotA * e; stamp(q.g, q.acc, sx, sy, w, w);
        } else {
          ctx.globalAlpha = dotA; stamp(q.g, q.acc, sx, sy, w, w);
        }
      }
      if (b > 0) {
        ctx.globalAlpha = a * b;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(q.ang + Math.PI / 2);
        stamp(BAR, q.acc, 0, 0, w, w * (1 + pull));
        ctx.restore();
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
    if (reduce()) { stop(); last = performance.now(); draw(last); return; }
    if (running || !visible || document.hidden) return;
    running = true; last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  function redrawIfIdle() { if (!running) { last = performance.now(); draw(last); } }

  /* pointer: lean toward it and part the marks under it (listening on the whole hero, the canvas takes no events) */
  var section = host.closest('section') || host;
  function release() { ptr.on = false; tilt.tx = 0; tilt.ty = 0; }
  section.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return; /* a finger on the hero is scrolling, not pointing */
    var c = canvas.getBoundingClientRect();
    ptr.x = e.clientX - c.left; ptr.y = e.clientY - c.top; ptr.on = true;
    /* the first move puts the smoothed pointer in place, so the parting does not sweep in from a corner */
    if (!ptr.seen) { ptr.sx = ptr.x; ptr.sy = ptr.y; ptr.seen = true; }
    tilt.ty = Math.max(-1, Math.min(1, (ptr.x - cur.cx) / (cur.R * 2))) * .4;
    tilt.tx = Math.max(-1, Math.min(1, (ptr.y - cur.cy) / (cur.R * 2))) * -.26;
  }, { passive: true });
  section.addEventListener('pointerleave', release);
  section.addEventListener('pointercancel', release);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); else stop(); }).observe(canvas);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  if (mqReduce) {
    var onChange = function () { stop(); start(); };
    if (mqReduce.addEventListener) mqReduce.addEventListener('change', onChange); else if (mqReduce.addListener) mqReduce.addListener(onChange);
  }
  /* theme and language changes: redraw the marks in the new colors and glide to the new copy */
  new MutationObserver(function () { layout(); redrawIfIdle(); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme', 'dir', 'lang'] });
  var resizeT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { layout(); redrawIfIdle(); }, 120);
  });

  function init() {
    layout();
    canvas.classList.add('on');
    start();
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(init); else init();
})();
