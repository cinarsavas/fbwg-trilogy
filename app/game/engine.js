/* FBWG merged build - engine layer.
   Fixed 60 Hz simulation (original physics step), interpolated rendering at display rate,
   deterministic clock/input so online lockstep stays in sync. */
(function () {
  'use strict';
  var STEP = 1000 / 60;
  var FB = window.FB = {
    STEP: STEP, version: '1.1.0', game: null, level: null, LevelClass: null,
    simTick: 0, tickNo: 0, rate: 1, wide: false, showFps: false, fps: 0, stalled: false
  };
  try { FB.wide = localStorage.getItem('fbwg-wide') === '1'; FB.showFps = localStorage.getItem('fbwg-fps') === '1'; } catch (e) {}

  /* ---------- stubs for ad / branding libraries ---------- */
  var nop = function () {};
  var ads = {
    AdEvents: { CONTENT_PAUSED: 'p', CONTENT_RESUMED: 'r', AD_REWARDED: 'w' },
    AdType: { rewarded: 'rewarded', interstitial: 'interstitial' },
    adWrapper: { setAdProvider: nop, once: nop, addListener: nop, removeAllListeners: nop, preloadAd: nop, showAd: nop, adAvailable: function () { return false; } },
    GameDistribution: nop
  };
  var bar = function (p) { var b = document.getElementById('boot-fill'); if (b) b.style.setProperty('--p', p + '%'); };
  var splashCb = null, splash = {
    create: function () { return Promise.resolve(); },
    setLoadProgress: function (p) { bar(p); if (p >= 100 && splashCb) { var c = splashCb; splashCb = null; setTimeout(function () { c(); }, 60); } },
    setButtonCallback: function (cb) { splashCb = cb; },
    destroy: function () { var b = document.getElementById('boot'); if (b) b.remove(); }
  };
  var no = function () { return false; };
  var branding = {
    BrandingDomain: { Neutral: 'neutral' },
    Utils: { getBrandingDomain: function () { return 'neutral'; }, inGDGameZone: function () { return true; }, getSourceSite: function () { return ''; } },
    Hosts: { isYandex: no }, Branding: { outGoingLinksAllowed: no, openCampaignLink: nop },
    SplashLoader: { getInstance: function () { return splash; } }
  };
  var rtbInst = { createAdBlock: nop, removeAdBlock: nop, resize: nop, show: nop, hide: nop };
  window.h5ads = ads; window.h5branding = branding;
  window.AzRTBHelper = { AzRTB: { getInstance: function () { return rtbInst; } } };
  define('h5ads', [], function () { return ads; });
  define('h5branding', [], function () { return branding; });

  /* ---------- input ---------- */
  var mk = function () { return { up: { isDown: false }, left: { isDown: false }, right: { isDown: false } }; };
  FB.btn = { fb: mk(), wg: mk() };
  var held = {}, latch = {};
  var UP = 1, LEFT = 2, RIGHT = 4;
  var SETS = { fb: ['ArrowUp', 'ArrowLeft', 'ArrowRight'], wg: ['KeyW', 'KeyA', 'KeyD'] };
  window.addEventListener('keydown', function (e) {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (!e.repeat) { held[e.code] = true; latch[e.code] = true; }
    if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey) { FB.wide = !FB.wide; try { localStorage.setItem('fbwg-wide', FB.wide ? '1' : '0'); } catch (x) {} FB.toast && inLevel() && FB.toast(FB.wide ? 'Camera: fill the screen' : 'Camera: whole level'); }
    if (e.code === 'F3' && !e.repeat) { e.preventDefault(); FB.showFps = !FB.showFps; try { localStorage.setItem('fbwg-fps', FB.showFps ? '1' : '0'); } catch (x) {} }
  }, true);
  window.addEventListener('keyup', function (e) { held[e.code] = false; }, true);
  window.addEventListener('blur', function () { held = {}; });
  function readSet(s) {
    var k = SETS[s], f = function (c) { return held[c] || latch[c]; };
    return (f(k[0]) ? UP : 0) | (f(k[1]) ? LEFT : 0) | (f(k[2]) ? RIGHT : 0);
  }
  FB.setButtons = function (ch, bits) {
    var b = FB.btn[ch]; b.up.isDown = !!(bits & UP); b.left.isDown = !!(bits & LEFT); b.right.isDown = !!(bits & RIGHT);
  };
  /* tests can drive characters through this */
  FB.auto = null;
  FB.sampleLocal = function () { // both key sets merged - used online where you own one character
    var v = readSet('fb') | readSet('wg'); return v;
  };

  /* ---------- tick based timers (replaces _.delay / _.defer) ---------- */
  var queue = [], qid = 0, simNow = 0;
  FB.later = function (fn, ms) { var it = { at: simNow + Math.max(0, +ms || 0), id: qid++, fn: fn }; queue.push(it); return it; };
  function runQueue() {
    if (!queue.length) return;
    var due = [];
    for (var i = queue.length; i--;) if (queue[i].at <= simNow + 1e-6) due.push(queue.splice(i, 1)[0]);
    due.sort(function (a, b) { return a.at - b.at || a.id - b.id; });
    for (var j = 0; j < due.length; j++) { try { due[j].fn(); } catch (e) { FB.lateErr = e; } } // like setTimeout: one stale callback never blocks the others
  }
  function patchUnderscore(u) {
    u.delay = function (f, ms) { var a = [].slice.call(arguments, 2); return FB.later(function () { f.apply(null, a); }, ms); };
    u.defer = function (f) { var a = [].slice.call(arguments, 1); return FB.later(function () { f.apply(null, a); }, 1); };
    u.debounce = function (f, ms) { // presentation only: keep on real time
      var t = null; return function () { var s = this, a = arguments; clearTimeout(t); t = setTimeout(function () { f.apply(s, a); }, ms); };
    };
  }

  /* ---------- clock + main loop ---------- */
  function advanceClock(t) {
    simNow += STEP;
    t.time += STEP; t.elapsedMS = STEP; t.prevTime = t.now; t.now += STEP; t.elapsed = STEP; t.suggestedFps = 60;
    if (!t.game.paused) { t.events.update(t.time); if (t._timers.length) t.updateTimers(); }
  }
  function patchClock() {
    var T = Phaser.Time.prototype;
    T.update = nop; T.refresh = nop;
    T.gamePaused = function () { this._pauseStarted = this.time; this.events.pause(); for (var a = this._timers.length; a--;) this._timers[a]._pause(); };
    T.gameResumed = function () { this.pauseDuration = this.time - this._pauseStarted; this.events.resume(); for (var a = this._timers.length; a--;) this._timers[a]._resume(); };
  }
  FB.jumpClock = function (base) { // online: both sides continue from an identical clock value
    var t = FB.game.time; t.time = base; t.now = base; t.prevTime = base - STEP;
  };

  function inLevel() { return FB.game && FB.game.state.current === 'level' && FB.level && FB.level.loadCompleted; }
  FB.inLevel = inLevel;

  function tick(game) {
    game.stage.updateTransform();           // undo interpolated world transforms before logic reads them
    FB.net && FB.net.beforeTick();
    advanceClock(game.time);
    if (!(FB.net && FB.net.playing)) {
      if (FB.auto) { var a = FB.auto(FB.simTick) || {}; FB.setButtons('fb', a.fb | 0); FB.setButtons('wg', a.wg | 0); }
      else if (FB.net && FB.net.connected) { FB.setButtons('fb', 0); FB.setButtons('wg', 0); }
      else { FB.setButtons('fb', readSet('fb')); FB.setButtons('wg', readSet('wg')); }
    }
    latch = {};
    runQueue();
    game.updateLogic(1 / 60);
    FB.tickNo++; FB.simTick++;
    FB.net && FB.net.afterTick();
    snapshot(game);
  }

  var last = 0, acc = 0, frames = 0, fpsT = 0, lastFrame = 0;
  FB.frameTimes = [];
  function frame(game, render) {
    var now = performance.now();
    if (!last) { last = now; }
    var dt = Math.min(now - last, 200); last = now;
    acc += dt * FB.rate;
    var n = 0; FB.stalled = false;
    while (acc >= STEP) {
      if (FB.net && !FB.net.canTick()) { acc = STEP; FB.stalled = true; break; }
      tick(game); acc -= STEP;
      if (++n >= 12) { acc = 0; break; }
    }
    FB.net && FB.net.poll(now);
    if (!render) return;
    lastFrame = now;
    draw(game, Math.min(1, acc / STEP));
    frames++;
    if (now - fpsT >= 500) { FB.fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; FB.onFps && FB.onFps(); }
  }
  // If the window is minimised rAF stops; keep the simulation alive so an online partner is not frozen.
  setInterval(function () { if (FB.net && FB.net.connected && FB.game && FB.game.isBooted && performance.now() - lastFrame > 120) frame(FB.game, false); }, 16);

  /* ---------- interpolation ---------- */
  var moving = [], snapId = 0;
  function snapshot(game) {
    snapId++; moving.length = 0;
    walk(game.stage, inLevel() ? 64 : 500);
  }
  function walk(o, lim) {
    var ch = o.children; if (!ch) return;
    for (var i = 0, n = ch.length; i < n; i++) {
      var c = ch[i]; if (!c.visible) continue;
      var p = c.position, sc = c.scale, s = c._ip;
      if (!s) s = c._ip = { t: snapId, x: p.x, y: p.y, r: c.rotation, sx: sc.x, sy: sc.y, px: p.x, py: p.y, pr: c.rotation, psx: sc.x, psy: sc.y };
      else {
        if (s.t === snapId - 1) { s.px = s.x; s.py = s.y; s.pr = s.r; s.psx = s.sx; s.psy = s.sy; }
        else { s.px = p.x; s.py = p.y; s.pr = c.rotation; s.psx = sc.x; s.psy = sc.y; }
        s.x = p.x; s.y = p.y; s.r = c.rotation; s.sx = sc.x; s.sy = sc.y; s.t = snapId;
        var dx = s.x - s.px, dy = s.y - s.py;
        if (dx > lim || dx < -lim || dy > lim || dy < -lim || dx !== dx || dy !== dy) { s.px = s.x; s.py = s.y; s.pr = s.r; dx = dy = 0; }
        if (s.sx * s.psx <= 0) s.psx = s.sx;
        if (s.sy * s.psy <= 0) s.psy = s.sy;
        var dr = s.r - s.pr;
        if (dr > Math.PI) s.pr += 2 * Math.PI; else if (dr < -Math.PI) s.pr -= 2 * Math.PI;
        if (Math.abs(s.r - s.pr) > 1) s.pr = s.r;
        if (dx || dy || s.r !== s.pr || s.sx !== s.psx || s.sy !== s.psy) moving.push(c);
      }
      if (c.children && c.children.length && !c._cacheAsBitmap) walk(c, lim);
    }
  }
  FB.interp = true; FB.step = tick; FB.frame = frame;
  function draw(game, a) {
    var m = moving, n = m.length, i, c, s, live = FB._live || (FB._live = []);
    if (FB.interp && n && a < 1) {
      for (i = 0; i < n; i++) {
        c = m[i]; s = c._ip; if (!c.parent || !c.position) { live[i] = null; continue; }
        // logic outside the tick (resize, UI callbacks) may have moved it since: leave those alone
        if (c.position.x !== s.x || c.position.y !== s.y || c.scale.x !== s.sx || c.scale.y !== s.sy || c.rotation !== s.r) { live[i] = null; continue; }
        live[i] = s;
        c.position.x = s.px + (s.x - s.px) * a; c.position.y = s.py + (s.y - s.py) * a;
        c.rotation = s.pr + (s.r - s.pr) * a;
        c.scale.x = s.psx + (s.sx - s.psx) * a; c.scale.y = s.psy + (s.sy - s.psy) * a;
      }
      game.stage.updateTransform(); FB.probe && FB.probe(a);
      game.updateRender(a);
      for (i = 0; i < n; i++) {
        s = live[i]; if (!s) continue; c = m[i];
        c.position.x = s.x; c.position.y = s.y; c.rotation = s.r; c.scale.x = s.sx; c.scale.y = s.sy;
      }
    } else { game.stage.updateTransform(); FB.probe && FB.probe(1); game.updateRender(a); }
  }

  /* ---------- hooks called from the patched bundle ---------- */
  FB.onGame = function (g) { FB.game = g; };
  FB.install = function (u) {
    patchClock(); patchUnderscore(u);
    var add = Phaser.Cache.prototype.addTextureAtlas;
    Phaser.Cache.prototype.addTextureAtlas = function (key) {
      var old = key === 'TempleAssets' && this._cache.image[key], r = add.apply(this, arguments);
      if (old && old.base && gl) { (old.base._glTextures || []).forEach(function (t) { if (t) gl.deleteTexture(t); }); old.base._glTextures = []; }
      return r;
    };
    Phaser.Game.prototype.update = function () {
      this._kickstart = false; if (!FB.clockSet) { FB.clockSet = true; FB.jumpClock(Math.floor(Date.now())); }
      frame(this, true);
    };
  };
  // 16:9 layout: virtual screen is always 900 units high, so menus look the same at 720p, 1080p, 1440p, 4K
  FB.viewScale = function (w, h) { return Math.min(w / 1200, h / 900); };

  /* ---------- free GPU memory between levels (the originals leaked ~24 MB per level) ---------- */
  var gl = null, sized = new Map();
  function watchTextures() {
    gl = FB.game.renderer && FB.game.renderer.gl; if (!gl || gl._fbwg) return; gl._fbwg = 1; var bound = null, o = {};
    ['bindTexture', 'texImage2D', 'deleteTexture'].forEach(function (k) { o[k] = gl[k]; });
    gl.bindTexture = function (t, x) { bound = x; return o.bindTexture.call(gl, t, x); };
    gl.texImage2D = function () { if (bound && arguments.length > 6) sized.set(bound, arguments[3] + 'x' + arguments[4]); else if (bound && arguments[5]) sized.set(bound, arguments[5].width + 'x' + arguments[5].height); return o.texImage2D.apply(gl, arguments); };
    gl.deleteTexture = function (t) { sized.delete(t); return o.deleteTexture.call(gl, t); };
  }
  function freeOldLevel(w, h) { // nothing on screen uses level-sized textures while the next level is loading
    if (!gl) return; var k = w + 'x' + h; sized.forEach(function (v, t) { if (v === k) gl.deleteTexture(t); });
  }
  function freeFilters() { (FB.keep || []).forEach(function (f) { (f.shaders || []).forEach(function (s) { if (s && s.program) { gl.deleteProgram(s.program); s.program = null; } }); }); FB.keep = null; }

  FB.patchLevel = function (L) {
    FB.LevelClass = L; var P = L.prototype;
    var init = P.init, start = P.startLevel, toggle = P.togglePause, retry = P.retry, quit = P.quit, done = P.loadComplete, shut = P.shutdown;
    P.init = function (d) { FB.level = this; this.loadCompleted = this.leaving = this.ended = this.levelStarted = false; FB.net && FB.net.onLevelInit(d); return init.apply(this, arguments); };
    P.loadComplete = function () {
      watchTextures(); freeOldLevel(this.mapData.width * 32 + 64, this.mapData.height * 32 + 64);
      var r = done.apply(this, arguments); freeFilters(); this._loadedAt = FB.tickNo; dressSides(this); return r; };
    P.startLevel = function () {
      var me = this, go = function () { FB.simTick = 0; start.call(me); };
      if (FB.net && FB.net.connected) FB.net.gate(this, go); else if (FB.testGate) FB.testGate(go); else go();
    };
    P.togglePause = function () { if (FB.net && FB.net.playing) return FB.net.cmd('pause'); return toggle.call(this); };
    P.doTogglePause = function () { return toggle.call(this); };
    P.retry = function () { if (FB.net && FB.net.connected) return FB.net.wantRetry(); if (FB.game.state.fading) return; this.leaving = true; return retry.call(this); };
    P.doRetry = function (d) { if (d) this.levelData = d; this.leaving = true; return retry.call(this); };
    P._quit = function () { this.leaving = true; return quit.call(this); };
    P.quit = function () { if (FB.game.state.fading) return; FB.net && FB.net.onQuit(); return this._quit(); };
    // a death or finish that lands during the fade-out must not hijack the transition
    ['gameOver', 'gameFinish'].forEach(function (k) { var o = P[k]; P[k] = function () { if (this.leaving) return; return o.apply(this, arguments); }; });
    P.shutdown = function () { FB.net && FB.net.onLevelEnd(); return shut.apply(this, arguments); };
  };

  // fill the area beside the 4:3 level with darkened temple wall instead of black
  function dressSides(level) {
    try {
      var g = FB.game, W = 1600, w = level.size.width, h = level.size.height;
      var wall = g.make.tileSprite(-W, -W / 2, w + 2 * W, h + W, 'TempleAssets', 'ForeGround0000');
      wall.tint = 0x5a5a5a; g.layers.background.addChildAt(wall, 0);
      var s = g.make.graphics(0, 0), i;
      for (i = 0; i < 14; i++) { s.beginFill(0, 0.055); s.drawRect(-10 - i * 5, -10 - i * 5, w + 20 + i * 10, h + 20 + i * 10); s.endFill(); }
      g.layers.background.addChildAt(s, 1);
    } catch (e) { console.error('sides', e); }
  }

  // camera zoom: whole level by default, C = fill a 16:9 screen and follow
  FB.cameraScale = function (cam, spread) {
    var g = FB.game, sz = g.level.size, fit = Math.min(1.5, g.realWidth / sz.width, g.realHeight / sz.height);
    if (!FB.wide) return fit;
    var fill = Math.min(1.5, g.realWidth / sz.width);
    return Math.max(fit, Math.min(fill, g.realHeight / (Math.abs(spread.y) + 260)));
  };

  /* ---------- state checksum ---------- */
  var f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
  FB.checksum = function () {
    var h = 2166136261, w = FB.game.physics.box2d && FB.game.physics.box2d.world; if (!w) return 0;
    var add = function (v) { f64[0] = v; h = Math.imul(h ^ u32[0], 16777619); h = Math.imul(h ^ u32[1], 16777619); };
    for (var b = w.GetBodyList(); b; b = b.GetNext()) { if (!b.GetFixtureList()) continue; var p = b.GetPosition(), v = b.GetLinearVelocity(); add(p.x); add(p.y); add(b.GetAngle()); add(v.x); add(v.y); }
    return h >>> 0;
  };
})();
