/* =====================================================================
   Bounce — game logic (vanilla JavaScript, one IIFE)

   Sections:
     1. CONFIG            6. INPUT              11. CAMERA
     2. STORAGE           7. LEVEL PARSING      12. RENDER
     3. DOM               8. PHYSICS            13. UI / OVERLAYS
     4. STATE             9. ENTITIES           14. LOOP
     5. AUDIO            10. GAME FLOW          15. INIT
   ===================================================================== */
(function () {
  'use strict';

  /* 1. CONFIG ---------------------------------------------------------- */
  var LEVELS = window.BOUNCE_LEVELS || [];
  var T = 32, VW = 640, VH = 384, STEP = 1 / 120;
  var K = {
    R: 12, GRAVITY: 1800, MAX_FALL: 900, JUMP_V: 580, PAD_V: 820,
    ACC_G: 1500, ACC_A: 950, TURN: 1.6, DEC_G: 1100, DRAG_A: 180, MAX_VX: 270,
    COYOTE: 0.08, BUFFER: 0.12, INVULN: 1, PATROL: 70, ENEMY_R: 11,
    LIVES: 3, MAX_LIVES: 5
  };
  // Mode: "modern" (precise platformer) or "retro" (always-bouncing ball, pumps change its size).
  var MODE = document.body.getAttribute('data-mode') === 'retro' ? 'retro' : 'modern';
  var RETRO = MODE === 'retro';
  var PX = RETRO ? 'retro.' : '';
  var SIZES = null;
  if (RETRO) {
    // The ball never rests: it hops constantly, and holding jump bounces it higher.
    Object.assign(K, { GRAVITY: 1500, MAX_FALL: 800, PAD_V: 780, ACC_G: 900, ACC_A: 750, TURN: 1, DEC_G: 500, DRAG_A: 140, MAX_VX: 170, BUFFER: 0.15 });
    SIZES = {
      small: { r: 9, hop: 280, jump: 480 },
      big: { r: 17, hop: 380, jump: 640 }
    };
  }
  var SCORE = { ring: 100, clear: 1000, timePer: 20, flawless: 500, lifeBonus: 500 };
  var params = new URLSearchParams(location.search);
  var DEBUG = params.has('debug');

  /* 2. STORAGE --------------------------------------------------------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('bounce.' + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('bounce.' + k, String(v)); } catch (e) {} }
  };

  /* 3. DOM ------------------------------------------------------------- */
  function $(id) { return document.getElementById(id); }
  var root = document.documentElement;
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var stage = $('stage'), touchBar = $('touch');
  var overlays = Array.prototype.slice.call(document.querySelectorAll('.overlay'));
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 4. STATE ----------------------------------------------------------- */
  var state = 'menu';            // menu intro playing paused dying complete over win
  var run = { score: 0, lives: K.LIVES };
  var lvl = 0, L = null, ball = null;
  var levelStartScore = 0, runStartBest = 0;
  var cam = { x: 0, y: 0 };
  var keys = {}, touch = { l: false, r: false, j: false };
  var particles = [];
  var introT = 0, dyingT = 0, time = 0, exitHintT = 0, tick = 0;
  var best = +store.get(PX + 'best', 0), unlocked = Math.min(LEVELS.length, Math.max(1, +store.get(PX + 'unlocked', 1)));
  var scale = 1, col = {};
  var lastFocus = null;

  /* 5. AUDIO ----------------------------------------------------------- */
  var actx = null, muted = store.get('muted', '0') === '1';
  function ac() {
    if (!actx) {
      var A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      actx = new A();
    }
    if (actx.state === 'suspended' && state !== 'paused') actx.resume();
    return actx;
  }
  function blip(f0, f1, dur, type, gain, delay) {
    if (muted) return;
    var a = ac(); if (!a) return;
    var t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain || 0.07, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  var sfx = {
    jump: function () { blip(420, 620, 0.07, 'sine'); },
    ring: function () { blip(880, 880, 0.08, 'triangle'); blip(1320, 1320, 0.08, 'triangle', 0.07, 0.06); },
    pad: function () { blip(260, 780, 0.18, 'sine'); },
    check: function () { blip(660, 660, 0.12, 'triangle'); },
    open: function () { blip(523, 523, 0.1, 'triangle'); blip(659, 659, 0.1, 'triangle', 0.07, 0.08); blip(784, 784, 0.14, 'triangle', 0.07, 0.16); },
    death: function () { blip(300, 70, 0.35, 'triangle'); },
    clear: function () { [523, 659, 784, 1046].forEach(function (f, i) { blip(f, f, 0.14, 'triangle', 0.07, i * 0.09); }); },
    life: function () { blip(600, 1000, 0.15, 'sine'); }
  };
  function setMuted(m) {
    muted = m; store.set('muted', m ? '1' : '0');
    var b = $('b-mute'); b.textContent = m ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', m ? 'true' : 'false');
  }

  /* 6. INPUT ----------------------------------------------------------- */
  var KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump' };
  function isFormTarget(t) { return t && /^(BUTTON|INPUT|A|SELECT|TEXTAREA)$/.test(t.tagName); }

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    ac();
    var code = e.code;
    if (state === 'intro') { e.preventDefault(); skipIntro(); return; }
    if (code === 'KeyM') { setMuted(!muted); return; }
    if (code === 'KeyP' || code === 'Escape') {
      if (state === 'playing') pause(); else if (state === 'paused') resume();
      return;
    }
    var k = KEYMAP[code];
    if (!k) return;
    if (state === 'playing' || state === 'dying') {
      e.preventDefault();
      if (state === 'playing' && k === 'jump' && !keys.jump && ball) ball.jumpBuf = K.BUFFER;
      keys[k] = true;
    } else if (!isFormTarget(e.target) || code.indexOf('Arrow') === 0) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', function (e) {
    var k = KEYMAP[e.code];
    if (k) keys[k] = false;
  });
  function clearInput() { keys = {}; touch.l = touch.r = touch.j = false; }
  window.addEventListener('blur', function () { clearInput(); if (state === 'playing') pause(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clearInput(); if (state === 'playing') pause(); }
  });

  function holdButton(el, down, up) {
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault(); ac();
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      down();
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { el.addEventListener(ev, up); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  function bindTouch() {
    holdButton($('t-left'), function () { touch.l = true; }, function () { touch.l = false; });
    holdButton($('t-right'), function () { touch.r = true; }, function () { touch.r = false; });
    holdButton($('t-jump'), function () { touch.j = true; if (state === 'playing' && ball) ball.jumpBuf = K.BUFFER; }, function () { touch.j = false; });
    function showTouch() { if (!touchBar.classList.contains('on')) { touchBar.classList.add('on'); resize(); } }
    if (window.matchMedia('(pointer: coarse)').matches) showTouch();
    window.addEventListener('touchstart', showTouch, { once: true, passive: true });
  }

  /* 7. LEVEL PARSING --------------------------------------------------- */
  function parseLevel(def) {
    var rows = def.map.slice();
    while (rows.length < 12) rows.unshift('');
    var w = 0; rows.forEach(function (r) { if (r.length > w) w = r.length; });
    var h = rows.length;
    var o = { name: def.name, par: def.par, w: w, h: h, grid: [], rings: [], spikes: [], enemies: [], checks: [], lives: [], pumps: [], startSize: def.size, checkSize: null, start: null, exit: null, ringsGot: 0, open: false, deaths: 0, check: null };
    for (var r = 0; r < h; r++) {
      var line = [];
      for (var c = 0; c < w; c++) {
        var ch = rows[r][c] || '.', cx = c * T + T / 2, cy = r * T + T / 2, cell = '.';
        switch (ch) {
          case '#': case '=': case 'B': cell = ch; break;
          case '^': o.spikes.push({ c: c, r: r, up: true, hx: c * T + 7, hy: r * T + 14, hw: 18, hh: 18 }); break;
          case 'v': o.spikes.push({ c: c, r: r, up: false, hx: c * T + 7, hy: r * T, hw: 18, hh: 18 }); break;
          case 'o': o.rings.push({ x: cx, y: cy, got: false }); break;
          case '+': o.lives.push({ x: cx, y: cy, got: false }); break;
          case '*': o.checks.push({ c: c, r: r, x: cx, yb: r * T + T, active: false }); break;
          case 'x': o.enemies.push({ axis: 'x', x: cx, y: cy, dir: 1, ang: 0 }); break;
          case 'y': o.enemies.push({ axis: 'y', x: cx, y: cy, dir: -1, ang: 0 }); break;
          case 'P': o.pumps.push({ x: cx, y: cy, size: 'big' }); break;
          case 'D': o.pumps.push({ x: cx, y: cy, size: 'small' }); break;
          case 'S': o.start = { x: cx, yb: r * T + T }; break;
          case 'E': o.exit = { x: cx, y: cy, c: c, r: r }; break;
        }
        line.push(cell);
      }
      o.grid.push(line);
    }
    if (!o.start || !o.exit) console.warn('Level "' + def.name + '" needs exactly one S and one E.');
    if (!o.start) o.start = { x: 48, yb: 96 };
    if (!o.exit) o.exit = { x: 80, y: 48, c: 2, r: 1 };
    return o;
  }
  function tileAt(c, r) {
    if (c < 0 || c >= L.w) return '#';
    if (r < 0 || r >= L.h) return null;
    var t = L.grid[r][c];
    return t === '.' ? null : t;
  }
  function solidAt(c, r) { var t = tileAt(c, r); return t === '#' || t === 'B'; }

  /* 8. PHYSICS --------------------------------------------------------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function contact(c, r, ch) {
    var b = ball, BR = b.r;
    var rx = c * T, ry = r * T, hh = ch === '=' ? 8 : T;
    if (ch === '=' && (b.vy < 0 || b.prevY + BR > ry + 1)) return null;
    var cx = clamp(b.x, rx, rx + T), cy = clamp(b.y, ry, ry + hh);
    var dx = b.x - cx, dy = b.y - cy, nx, ny, pen;
    if (dx === 0 && dy === 0) {
      // centre inside the tile: push out along the cheapest open side
      var opts = [
        { d: b.x - rx, nx: -1, ny: 0, open: !solidAt(c - 1, r) && ch !== '=' },
        { d: rx + T - b.x, nx: 1, ny: 0, open: !solidAt(c + 1, r) && ch !== '=' },
        { d: b.y - ry, nx: 0, ny: -1, open: !solidAt(c, r - 1) },
        { d: ry + hh - b.y, nx: 0, ny: 1, open: !solidAt(c, r + 1) && ch !== '=' }
      ];
      var pick = null, i;
      for (i = 0; i < 4; i++) if (opts[i].open && (!pick || opts[i].d < pick.d)) pick = opts[i];
      if (!pick) return null;
      return { c: c, r: r, ch: ch, nx: pick.nx, ny: pick.ny, pen: pick.d + BR };
    }
    if (ch !== '=' && dx !== 0 && dy !== 0) {
      // corner contact: ignore edges that are interior to a flat run of tiles
      if (solidAt(dx < 0 ? c - 1 : c + 1, r)) dx = 0;
      if (solidAt(c, dy < 0 ? r - 1 : r + 1)) dy = 0;
      if (dx === 0 && dy === 0) return null;
    }
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d >= BR) return null;
    nx = dx / d; ny = dy / d; pen = BR - d;
    if (ch === '=' && ny > -0.5) return null;
    return { c: c, r: r, ch: ch, nx: nx, ny: ny, pen: pen };
  }

  function applyContact(ct) {
    var b = ball;
    b.x += ct.nx * ct.pen; b.y += ct.ny * ct.pen;
    var vn = b.vx * ct.nx + b.vy * ct.ny;
    if (vn < 0) {
      var sp = -vn, e;
      if (ct.ny < -0.7) e = sp > 240 ? 0.42 : 0;
      else if (ct.ny > 0.7) e = 0;
      else e = sp > 120 ? 0.3 : 0;
      b.vx -= (1 + e) * vn * ct.nx; b.vy -= (1 + e) * vn * ct.ny;
      if (ct.ny < -0.7 && sp > 200 && !b.wasGrounded) b.squash = 0.12;
    }
    if (ct.ny < -0.7) {
      b.grounded = true;
      if (RETRO && ct.ch !== 'B') {
        var z = SIZES[b.size];
        if (b.jumpBuf > 0 || keys.jump || touch.j) { b.vy = -z.jump; b.jumpBuf = 0; sfx.jump(); }
        else b.vy = -z.hop;
        b.grounded = false; b.squash = 0.1;
      }
      if (ct.ch === 'B') { b.vy = -K.PAD_V; b.grounded = false; b.coyote = 0; sfx.pad(); }
    }
  }

  function collide() {
    var b = ball, BR = b.r;
    b.grounded = false;
    for (var pass = 0; pass < 3; pass++) {
      var c0 = Math.floor((b.x - BR) / T), c1 = Math.floor((b.x + BR) / T);
      var r0 = Math.floor((b.y - BR) / T), r1 = Math.floor((b.y + BR) / T);
      var list = [];
      for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) {
        var ch = tileAt(c, r);
        if (!ch) continue;
        var ct = contact(c, r, ch);
        if (ct) list.push(ct);
      }
      if (!list.length) break;
      list.sort(function (a, z) { return z.pen - a.pen; });
      for (var i = 0; i < list.length; i++) {
        var c2 = contact(list[i].c, list[i].r, list[i].ch);
        if (c2) applyContact(c2);
      }
    }
  }

  function circleRect(cx, cy, cr, rx, ry, rw, rh) {
    var px = clamp(cx, rx, rx + rw), py = clamp(cy, ry, ry + rh);
    var dx = cx - px, dy = cy - py;
    return dx * dx + dy * dy < cr * cr;
  }

  function stepPlay() {
    var b = ball;
    time += STEP; tick++;
    var left = keys.left || touch.l, right = keys.right || touch.r;
    var dir = (right ? 1 : 0) - (left ? 1 : 0);
    var acc = b.grounded ? K.ACC_G : K.ACC_A;
    if (dir) {
      if (b.grounded && b.vx * dir < 0) acc *= K.TURN;
      b.vx += dir * acc * STEP;
      if (Math.abs(b.vx) > K.MAX_VX && b.vx * dir > 0) b.vx = dir * K.MAX_VX;
    } else {
      var dec = (b.grounded ? K.DEC_G : K.DRAG_A) * STEP;
      if (Math.abs(b.vx) <= dec) b.vx = 0; else b.vx -= Math.sign(b.vx) * dec;
    }

    if (keys.jump || touch.j) b.jumpBuf = K.BUFFER;
    if (!RETRO && b.jumpBuf > 0 && b.coyote > 0) {
      b.vy = -K.JUMP_V; b.jumpBuf = 0; b.coyote = 0; b.grounded = false; sfx.jump();
    }

    b.vy = Math.min(b.vy + K.GRAVITY * STEP, K.MAX_FALL);
    b.prevX = b.x; b.prevY = b.y;
    b.x += b.vx * STEP; b.y += b.vy * STEP;
    b.wasGrounded = b.grounded;
    collide();

    if (b.grounded) b.coyote = K.COYOTE; else b.coyote = Math.max(0, b.coyote - STEP);
    b.jumpBuf = Math.max(0, b.jumpBuf - STEP);
    b.invuln = Math.max(0, b.invuln - STEP);
    b.squash = Math.max(0, b.squash - STEP);
    b.angle += b.vx * STEP / b.r;

    updateEnemies();
    pickups();
    if (state !== 'playing') return;

    if (b.y - b.r > L.h * T + 64) { die(); return; }
    if (b.invuln <= 0 && hazards()) die();
  }

  /* 9. ENTITIES -------------------------------------------------------- */
  function updateEnemies() {
    L.enemies.forEach(function (e) {
      e.ang += 0.03 * e.dir;
      var ER = K.ENEMY_R;
      if (e.axis === 'x') {
        var nx = e.x + e.dir * K.PATROL * STEP;
        var col2 = Math.floor((nx + e.dir * ER) / T), row = Math.floor(e.y / T);
        if (tileAt(col2, row) || !tileAt(col2, row + 1)) e.dir *= -1; else e.x = nx;
      } else {
        var ny = e.y + e.dir * K.PATROL * STEP;
        var row2 = Math.floor((ny + e.dir * ER) / T), c = Math.floor(e.x / T);
        if (row2 < 0 || row2 >= L.h || tileAt(c, row2)) e.dir *= -1; else e.y = ny;
      }
    });
  }

  function pickups() {
    var b = ball, i, o, dx, dy;
    for (i = 0; i < L.rings.length; i++) {
      o = L.rings[i]; if (o.got) continue;
      dx = b.x - o.x; dy = b.y - o.y;
      if (dx * dx + dy * dy < (b.r + 8) * (b.r + 8)) {
        o.got = true; L.ringsGot++; run.score += SCORE.ring; sfx.ring(); burst(o.x, o.y);
        if (L.ringsGot === L.rings.length) {
          L.open = true; sfx.open(); announce('Exit open'); flashRings(); toast('Exit open');
        }
      }
    }
    for (i = 0; i < L.lives.length; i++) {
      o = L.lives[i]; if (o.got) continue;
      dx = b.x - o.x; dy = b.y - o.y;
      if (dx * dx + dy * dy < 400) {
        o.got = true; sfx.life();
        if (run.lives >= K.MAX_LIVES) run.score += SCORE.lifeBonus; else run.lives++;
        toast('Extra life');
      }
    }
    if (RETRO) for (i = 0; i < L.pumps.length; i++) {
      o = L.pumps[i];
      dx = b.x - o.x; dy = b.y - o.y;
      if (b.size !== o.size && Math.abs(dx) < 20 && Math.abs(dy) < 56) { // forgiving: also catches a high bounce
        b.size = o.size; b.r = SIZES[o.size].r; b.squash = 0.12;
        blip(o.size === 'big' ? 300 : 700, o.size === 'big' ? 700 : 300, 0.15, 'sine');
        toast(o.size === 'big' ? 'Inflated' : 'Deflated');
      }
    }
    for (i = 0; i < L.checks.length; i++) {
      o = L.checks[i];
      if (Math.abs(b.x - o.x) < T / 2 && Math.abs(b.y - (o.r * T + T / 2)) < T) {
        if (L.check !== o) {
          L.checks.forEach(function (c) { c.active = false; });
          o.active = true; L.check = o; L.checkSize = ball.size; sfx.check(); toast('Checkpoint');
        }
      }
    }
    var ex = L.exit;
    dx = b.x - ex.x; dy = b.y - ex.y;
    if (dx * dx + dy * dy < 18 * 18) {
      if (L.open) completeLevel();
      else if (exitHintT <= 0) { toast('Collect all rings'); exitHintT = 2; }
    }
  }

  function hazards() {
    var b = ball, rh = b.r - 2, i;
    for (i = 0; i < L.spikes.length; i++) {
      var s = L.spikes[i];
      if (circleRect(b.x, b.y, rh, s.hx, s.hy, s.hw, s.hh)) return true;
    }
    for (i = 0; i < L.enemies.length; i++) {
      var e = L.enemies[i], dx = b.x - e.x, dy = b.y - e.y, lim = rh + K.ENEMY_R - 1;
      if (dx * dx + dy * dy < lim * lim) return true;
    }
    return false;
  }

  function burst(x, y) {
    if (reduced) return;
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * Math.PI * 2;
      particles.push({ x: x, y: y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.3, max: 0.3, kind: 'line', a: a });
    }
  }
  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'dot') p.vy += 400 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  /* 10. GAME FLOW ------------------------------------------------------ */
  function newBall() {
    var sz = RETRO ? (L.startSize || 'big') : null;
    return newBallAt(L.start.x, L.start.yb, sz);
  }
  function newBallAt(x, yb, sz) {
    var r = RETRO ? SIZES[sz].r : K.R;
    return { size: sz, r: r, x: x, y: yb - r - 1, vx: 0, vy: 0, prevX: 0, prevY: 0, grounded: false, wasGrounded: false,
             coyote: 0, jumpBuf: 0, invuln: 0, squash: 0, angle: 0, alpha: 1, scale: 1 };
  }
  function loadLevel(i) {
    lvl = i; L = parseLevel(LEVELS[i]); ball = newBall();
    time = 0; particles = []; exitHintT = 0; clearInput();
    updateCam(0, true);
    $('game').setAttribute('aria-label', 'Bounce, level ' + (i + 1) + ': ' + L.name);
  }
  function startRun(i) {
    run = { score: 0, lives: K.LIVES }; runStartBest = best;
    startLevel(i);
  }
  function startLevel(i) {
    levelStartScore = run.score;
    loadLevel(i);
    $('in-num').textContent = pad2(i + 1);
    $('in-name').textContent = L.name;
    $('in-rings').textContent = L.rings.length + ' rings';
    state = 'intro'; introT = reduced ? 1.2 : 1.4;
    showOv('ov-intro');
  }
  function skipIntro() {
    if (state !== 'intro') return;
    hideOv(); state = 'playing'; accum = 0;
    announce('Level ' + (lvl + 1) + ', ' + L.name);
  }
  function pause() {
    if (state !== 'playing') return;
    state = 'paused'; clearInput();
    if (actx) actx.suspend();
    showOv('ov-pause');
  }
  function resume() {
    if (state !== 'paused') return;
    hideOv(); state = 'playing'; accum = 0;
    if (actx && !muted) actx.resume();
  }
  function die() {
    state = 'dying'; dyingT = reduced ? 0.4 : 0.6;
    run.lives--; L.deaths++; sfx.death(); clearInput();
    if (!reduced) for (var i = 0; i < 6; i++) {
      var a = i / 6 * Math.PI * 2;
      particles.push({ x: ball.x, y: ball.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 - 80, life: 0.6, max: 0.6, kind: 'dot' });
    }
    announce(run.lives > 0 ? run.lives + (run.lives === 1 ? ' life left' : ' lives left') : 'Out of lives');
  }
  function afterDeath() {
    if (run.lives <= 0) { gameOver(); return; }
    var at = L.check || L.start;
    ball = newBallAt(at.x, at.yb, L.check ? L.checkSize : (L.startSize || 'big')); ball.invuln = K.INVULN;
    updateCam(0, true);
    state = 'playing'; accum = 0;
  }
  function gameOver() {
    state = 'over';
    var isNew = run.score > runStartBest && run.score > 0;
    if (run.score > best) { best = run.score; store.set(PX + 'best', best); }
    fillTable($('ov-table'), [['Score', fmt6(run.score)], ['Best', fmt6(best)]]);
    $('ov-new').hidden = !isNew;
    showOv('ov-over');
  }
  function completeLevel() {
    state = 'complete'; clearInput(); sfx.clear();
    var secs = Math.floor(time);
    var tb = Math.max(0, L.par - secs) * SCORE.timePer;
    var fl = L.deaths === 0 ? SCORE.flawless : 0;
    run.score += SCORE.clear + tb + fl;
    if (run.score > best) { best = run.score; store.set(PX + 'best', best); }
    if (lvl + 1 < LEVELS.length && unlocked < lvl + 2) { unlocked = lvl + 2; store.set(PX + 'unlocked', unlocked); }
    fillTable($('cl-table'), [
      ['Rings', L.ringsGot + '/' + L.rings.length],
      ['Time', fmtTime(secs) + (tb ? '  +' + tb : '')],
      ['Flawless', fl ? '+' + fl : '—'],
      ['Level', '+' + SCORE.clear],
      ['Score', fmt6(run.score), true]
    ]);
    $('t-complete').textContent = 'Clear.';
    $('b-next').textContent = lvl + 1 < LEVELS.length ? 'Next' : 'Finish';
    announce('Level clear');
    showOv('ov-complete');
  }
  function nextLevel() {
    if (lvl + 1 < LEVELS.length) { startLevel(lvl + 1); return; }
    state = 'win';
    var words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
    var w = words[LEVELS.length] || String(LEVELS.length);
    $('t-win').textContent = 'All ' + w + '.';
    var isNew = run.score > runStartBest;
    fillTable($('win-table'), [['Score', fmt6(run.score)], ['Best', fmt6(best)]]);
    $('win-new').hidden = !isNew;
    showOv('ov-win');
  }
  function toMenu() {
    state = 'menu'; clearInput();
    if (actx && !muted) actx.resume();
    loadLevel(0);
    buildMenu();
    showOv('ov-menu');
  }

  /* 11. CAMERA --------------------------------------------------------- */
  function updateCam(dt, snap) {
    if (!L || !ball) return;
    var tx = ball.x - VW * 0.42 + ball.vx * 0.25, ty = ball.y - VH * 0.55;
    var maxX = L.w * T - VW, maxY = L.h * T - VH;
    tx = maxX < 0 ? maxX / 2 : clamp(tx, 0, maxX);
    ty = maxY < 0 ? maxY * 0.65 : clamp(ty, 0, maxY); // short levels sit low in a tall view
    if (snap) { cam.x = tx; cam.y = ty; return; }
    cam.x += (tx - cam.x) * (1 - Math.exp(-8 * dt));
    cam.y += (ty - cam.y) * (1 - Math.exp(-6 * dt));
  }

  /* 12. RENDER --------------------------------------------------------- */
  function readColors() {
    var cs = getComputedStyle(root);
    ['surface', 'tile', 'ink', 'muted', 'line', 'accent', 'grid-dot'].forEach(function (k) {
      col[k] = cs.getPropertyValue('--' + k).trim();
    });
  }
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  function resize() {
    var top = $('top').offsetHeight, hint = $('hint').offsetHeight;
    var tb = touchBar.classList.contains('on') ? touchBar.offsetHeight + 16 : 0;
    var slack = window.innerWidth <= 600 ? 40 : 72;
    var availH = Math.max(200, window.innerHeight - top - hint - tb - slack);
    var wrapW = $('top').clientWidth; // header spans the content box (no padding)
    var cssW, cssH, dpr = window.devicePixelRatio || 1;
    if (wrapW / availH < 1.25) {
      // Portrait / narrow: fill the screen with a taller, narrower view of the world.
      cssW = Math.max(240, wrapW);
      cssH = Math.min(availH, cssW * 1.7);
      VW = 352; VH = Math.round(VW * cssH / cssW);
    } else {
      cssW = Math.max(280, Math.min(wrapW, availH * 5 / 3, 1100));
      cssH = cssW * 3 / 5;
      VW = 640; VH = 384;
    }
    stage.style.width = cssW + 'px'; stage.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    scale = canvas.width / VW;
    updateCam(0, true);
  }

  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = col.surface; ctx.fillRect(0, 0, VW, VH);
    if (!L) return;
    var ox = Math.round(cam.x * scale) / scale, oy = Math.round(cam.y * scale) / scale;
    ctx.save(); ctx.translate(-ox, -oy);
    var c0 = Math.max(0, Math.floor(ox / T) - 1), c1 = Math.min(L.w - 1, Math.ceil((ox + VW) / T) + 1);
    var r0 = Math.max(0, Math.floor(oy / T) - 1), r1 = Math.min(L.h - 1, Math.ceil((oy + VH) / T) + 1);
    var c, r, ch, i;

    ctx.fillStyle = col['grid-dot'];
    for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
      if (c % 2 === 0 && r % 2 === 0) { ctx.beginPath(); ctx.arc(c * T, r * T, 1.5, 0, 6.2832); ctx.fill(); }
    }
    for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
      ch = L.grid[r][c];
      if (ch === '#') { ctx.fillStyle = col.tile; rr(c * T + 0.5, r * T + 0.5, T - 1, T - 1, 4); ctx.fill(); }
      else if (ch === 'B') {
        ctx.fillStyle = col.tile; rr(c * T + 0.5, r * T + 0.5, T - 1, T - 1, 4); ctx.fill();
        ctx.fillStyle = col.accent; rr(c * T + 4, r * T + 2, T - 8, 3, 1.5); ctx.fill();
      } else if (ch === '=') { ctx.fillStyle = col.ink; rr(c * T + 1, r * T + 1, T - 2, 6, 3); ctx.fill(); }
    }
    // spikes
    ctx.fillStyle = col.ink;
    L.spikes.forEach(function (s) {
      var x = s.c * T, y = s.r * T;
      ctx.beginPath();
      if (s.up) { ctx.moveTo(x + 4, y + T); ctx.lineTo(x + T / 2, y + T - 20); ctx.lineTo(x + T - 4, y + T); }
      else { ctx.moveTo(x + 4, y); ctx.lineTo(x + T / 2, y + 20); ctx.lineTo(x + T - 4, y); }
      ctx.closePath(); ctx.fill();
    });
    // rings
    ctx.strokeStyle = col.ink; ctx.lineWidth = 2;
    var tt = performance.now() / 1000;
    L.rings.forEach(function (o, k) {
      if (o.got) return;
      var bob = reduced ? 0 : Math.sin(tt * 2.2 + k) * 1.5;
      ctx.beginPath(); ctx.arc(o.x, o.y + bob, 10, 0, 6.2832); ctx.stroke();
    });
    // extra lives
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    L.lives.forEach(function (o) {
      if (o.got) return;
      ctx.beginPath(); ctx.moveTo(o.x - 7, o.y); ctx.lineTo(o.x + 7, o.y); ctx.moveTo(o.x, o.y - 7); ctx.lineTo(o.x, o.y + 7); ctx.stroke();
    });
    // pumps (retro): outlined disc, accent plus = inflate, minus = deflate
    L.pumps.forEach(function (p) {
      ctx.lineWidth = 2; ctx.strokeStyle = col.accent;
      ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, 6.2832); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x - 5, p.y); ctx.lineTo(p.x + 5, p.y);
      if (p.size === 'big') { ctx.moveTo(p.x, p.y - 5); ctx.lineTo(p.x, p.y + 5); }
      ctx.stroke();
    });
    // checkpoints
    L.checks.forEach(function (o) {
      var x = o.c * T + T / 2, y = o.r * T;
      ctx.lineWidth = 1; ctx.strokeStyle = col.muted;
      ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + T); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 12, y + 10); ctx.lineTo(x, y + 16); ctx.closePath();
      if (o.active) { ctx.fillStyle = col.accent; ctx.fill(); } else ctx.stroke();
    });
    // exit
    (function () {
      var e = L.exit, w = 24, h = 28;
      ctx.lineWidth = 2;
      if (L.open) {
        var pulse = reduced ? 0 : Math.sin(tt * 3) * 1.5;
        ctx.strokeStyle = col.accent; ctx.setLineDash([]);
        rr(e.x - w / 2 - pulse, e.y - h / 2 - pulse, w + pulse * 2, h + pulse * 2, 6);
      } else {
        ctx.strokeStyle = col.muted; ctx.setLineDash([4, 4]);
        rr(e.x - w / 2, e.y - h / 2, w, h, 6);
      }
      ctx.stroke(); ctx.setLineDash([]);
    })();
    // enemies
    L.enemies.forEach(function (e) {
      ctx.fillStyle = col.ink; ctx.strokeStyle = col.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, K.ENEMY_R - 2, 0, 6.2832); ctx.fill();
      for (var k = 0; k < 8; k++) {
        var a = e.ang + k * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a) * (K.ENEMY_R - 3), e.y + Math.sin(a) * (K.ENEMY_R - 3));
        ctx.lineTo(e.x + Math.cos(a) * (K.ENEMY_R + 1), e.y + Math.sin(a) * (K.ENEMY_R + 1));
        ctx.stroke();
      }
    });
    // ball
    if (ball && !(state === 'dying' && dyingT <= 0)) {
      var alpha = 1, sx = 1, sy = 1;
      if (state === 'dying') { var f = Math.max(0, dyingT / 0.6); alpha = f; if (!reduced) sx = sy = 0.4 + 0.6 * f; }
      else if (ball.invuln > 0) alpha = reduced ? 0.5 : (Math.floor(performance.now() / 62) % 2 ? 0.35 : 1);
      if (!reduced && ball.squash > 0) { var q = ball.squash / 0.12; sx = 1 + 0.12 * q; sy = 1 - 0.18 * q; }
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.translate(ball.x, ball.y + ball.r * (1 - sy)); ctx.scale(sx, sy);
      ctx.rotate(ball.angle);
      ctx.fillStyle = col.accent; ctx.beginPath(); ctx.arc(0, 0, ball.r, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = col.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-ball.r * 0.55, ball.r * 0.3); ctx.lineTo(ball.r * 0.55, ball.r * 0.3); ctx.stroke();
      ctx.restore();
    }
    // particles
    particles.forEach(function (p) {
      var a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      if (p.kind === 'dot') { ctx.fillStyle = col.accent; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 6.2832); ctx.fill(); }
      else {
        ctx.strokeStyle = col.ink; ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(p.a) * 5, p.y + Math.sin(p.a) * 5); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });
    if (DEBUG && ball) {
      ctx.strokeStyle = '#0a0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, 6.2832); ctx.stroke();
      L.spikes.forEach(function (s) { ctx.strokeRect(s.hx, s.hy, s.hw, s.hh); });
    }
    ctx.restore();
    if (DEBUG) { ctx.fillStyle = col.ink; ctx.font = '10px monospace'; ctx.fillText(Math.round(fps) + ' fps', 6, 12); }
  }

  /* 13. UI / OVERLAYS -------------------------------------------------- */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmt6(n) { var s = String(Math.max(0, Math.floor(n))); while (s.length < 6) s = '0' + s; return s; }
  function fmtTime(s) { return Math.floor(s / 60) + ':' + pad2(Math.floor(s % 60)); }
  function announce(msg) { var sr = $('sr'); sr.textContent = ''; setTimeout(function () { sr.textContent = msg; }, 30); }
  var toastTimer = 0;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1600);
  }
  function flashRings() {
    var w = $('h-rings-wrap'); w.classList.add('flash');
    setTimeout(function () { w.classList.remove('flash'); }, 600);
  }
  function fillTable(dl, rows) {
    dl.innerHTML = '';
    rows.forEach(function (r) {
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = r[0]; dd.textContent = r[1];
      if (r[2]) { dt.className = 'total'; dd.className = 'total'; }
      dl.appendChild(dt); dl.appendChild(dd);
    });
  }
  function showOv(id) {
    if (!document.querySelector('.overlay:not([hidden])')) lastFocus = document.activeElement;
    overlays.forEach(function (o) { o.hidden = o.id !== id; });
    var el = $(id), p = el.querySelector('[data-primary]');
    if (p && !p.hidden) p.focus();
  }
  function hideOv() {
    overlays.forEach(function (o) { o.hidden = true; });
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    stage.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var ov = document.querySelector('.overlay:not([hidden])');
    if (!ov) return;
    var items = Array.prototype.slice.call(ov.querySelectorAll('button:not([disabled]):not([hidden])'));
    if (!items.length) return;
    var i = items.indexOf(document.activeElement);
    e.preventDefault();
    i = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
    items[i].focus();
  });

  function buildMenu() {
    var g = $('levels'); g.innerHTML = '';
    LEVELS.forEach(function (l, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lv'; b.textContent = pad2(i + 1);
      if (i + 1 > unlocked) { b.disabled = true; b.setAttribute('aria-label', 'Level ' + (i + 1) + ', locked'); }
      else b.setAttribute('aria-label', 'Level ' + (i + 1) + ', ' + l.name);
      b.title = l.name;
      b.addEventListener('click', function () { startRun(i); });
      g.appendChild(b);
    });
    $('b-play').textContent = unlocked > 1 ? 'Continue · Level ' + unlocked : 'Play';
    $('b-new').hidden = unlocked <= 1;
    $('best-menu').textContent = fmt6(best);
  }

  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function hud() {
    if (!L) return;
    setText('h-level', pad2(lvl + 1));
    setText('h-rings', L.ringsGot + '/' + L.rings.length);
    setText('h-score', fmt6(run.score));
    setText('h-time', fmtTime(Math.floor(time)));
    var s = '';
    for (var i = 0; i < K.MAX_LIVES; i++) if (i < Math.max(run.lives, K.LIVES)) s += i < run.lives ? '●' : '○';
    setText('h-lives', s);
  }

  function setTheme(t) {
    if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
    store.set('theme', t);
    $('b-theme').textContent = 'Theme: ' + (t === 'light' || t === 'dark' ? t : 'auto');
    readColors();
  }

  /* 14. LOOP ----------------------------------------------------------- */
  var last = 0, accum = 0, fps = 60;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
    if (dt > 0) fps += (1 / dt - fps) * 0.1;
    exitHintT = Math.max(0, exitHintT - dt);
    if (state === 'playing') {
      accum += dt; var n = 0;
      while (accum >= STEP && n < 8) { stepPlay(); accum -= STEP; n++; if (state !== 'playing') break; }
      if (n >= 8) accum = 0;
    } else if (state === 'intro') {
      introT -= dt; if (introT <= 0) skipIntro();
    } else if (state === 'dying') {
      dyingT -= dt; if (dyingT <= 0) afterDeath();
    }
    updateParticles(dt);
    updateCam(dt, false);
    draw(); hud();
  }

  /* 15. INIT ----------------------------------------------------------- */
  function bind(id, fn) {
    $(id).addEventListener('click', function () { ac(); fn(); });
  }
  function init() {
    if (!LEVELS.length) return;
    readColors();
    var th = store.get('theme', 'system');
    setTheme(th);
    setMuted(muted);
    bindTouch();
    function applySwap(v) {
      touchBar.classList.toggle('swap', v); $('b-swap').setAttribute('aria-pressed', v ? 'true' : 'false');
      store.set('swap', v ? '1' : '0');
    }
    applySwap(store.get('swap', '0') === '1');
    $('b-swap').addEventListener('click', function () { applySwap(!touchBar.classList.contains('swap')); });

    bind('b-play', function () { startRun(Math.min(unlocked, LEVELS.length) - 1); });
    bind('b-new', function () { startRun(0); });
    bind('b-resume', resume);
    bind('b-restart', function () { run.score = levelStartScore; startLevel(lvl); });
    ['b-menu1', 'b-menu2', 'b-menu3', 'b-menu4'].forEach(function (id) { bind(id, toMenu); });
    bind('b-next', nextLevel);
    bind('b-retry', function () { startRun(lvl); });
    bind('b-again', function () { startRun(0); });
    $('ov-intro').addEventListener('pointerdown', skipIntro);

    $('b-pause').addEventListener('click', function (e) {
      if (state === 'playing') pause(); else if (state === 'paused') resume();
      e.currentTarget.blur();
    });
    $('b-mute').addEventListener('click', function (e) { setMuted(!muted); e.currentTarget.blur(); });
    $('b-theme').addEventListener('click', function (e) {
      var cur = store.get('theme', 'system'), next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
      setTheme(next); e.currentTarget.blur();
    });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);

    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 100); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
    resize();

    loadLevel(0);
    buildMenu();
    showOv('ov-menu');
    requestAnimationFrame(frame);

    if (DEBUG) {
      // Test hook (only with ?debug): advance the simulation without rAF.
      window.__bounce = {
        step: function (n) {
          for (var i = 0; i < n; i++) {
            if (state === 'intro') skipIntro();
            else if (state === 'dying') afterDeath();
            else if (state === 'playing') stepPlay();
            else break;
          }
        },
        get: function () { return { state: state, x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, rings: L.ringsGot, total: L.rings.length, lives: run.lives, score: run.score, grounded: ball.grounded, open: L.open, size: ball.size, r: ball.r }; },
        start: function (i) { startRun(i); },
        key: function (k, v) { keys[k] = v; }
      };
    }
    var q = parseInt(params.get('level'), 10);
    if (q >= 1 && q <= LEVELS.length) startRun(q - 1);

    // Optional visitor count (hidden unless the counter responds).
    try {
      fetch('https://yvj.goatcounter.com/counter/' + encodeURIComponent(location.pathname) + '.json')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.count) { $('visit-count').textContent = j.count; $('visits').hidden = false; } })
        .catch(function () {});
    } catch (e) {}
  }
  init();
})();
