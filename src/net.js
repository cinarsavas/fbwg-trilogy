/* Online co-op: both PCs run the same deterministic simulation and exchange only inputs (lockstep). */
(function () {
  'use strict';
  var FB = window.FB, STEP = FB.STEP, PAUSE = 8, PREFIX = 'fbwg3-';
  var N = FB.net = {
    connected: false, playing: false, role: null, me: 'fb', peer: null, conn: null, code: '',
    epoch: 0, delay: 3, rtt: 60, jit: 5, status: 'off', desyncs: 0, stalls: 0
  };
  var L = [], R = [], acked = 0, cmdBits = 0, pending = null, remoteRdy = null, myRdyClk = 0, sums = {}, theirSums = {},
      advE = 0, lastRecv = 0, lastPing = 0, lastSend = 0, stallAt = 0, joinTimer = null, wantLvl = null;
  var T = function (k, a) { return FB.t ? FB.t(k, a) : k; };
  var ui = function () { FB.uiUpdate && FB.uiUpdate(); };
  function send(o) { if (N.conn && N.conn.open) try { N.conn.send(JSON.stringify(o)); } catch (e) {} }

  /* ---------- connecting ---------- */
  function opts() {
    var c = (window.fbwgHost && window.fbwgHost.config && window.fbwgHost.config.signalServer) || FB.signalServer;
    return c ? { host: c.host, port: c.port || 443, path: c.path || '/', secure: c.secure !== false, key: c.key || 'peerjs', config: c.ice, debug: 1 } : { debug: 1 };
  }
  function mkCode() { var a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', s = '', r = crypto.getRandomValues(new Uint32Array(6)); for (var i = 0; i < 6; i++) s += a[r[i] % a.length]; return s; }
  N.host = function (tries) {
    N.leave(true); N.role = 'host'; N.code = mkCode(); N.status = 'opening'; ui();
    var p = N.peer = new Peer(PREFIX + N.code, opts());
    p.on('open', function () { if (p !== N.peer) return; N.status = 'waiting'; ui(); });
    p.on('connection', function (c) {
      if (N.conn && N.conn.open) { c.on('open', function () { c.send(JSON.stringify({ t: 'full' })); setTimeout(function () { c.close(); }, 500); }); return; }
      wire(c);
    });
    p.on('error', function (e) {
      if (p !== N.peer) return;
      if (e.type === 'unavailable-id' && (tries | 0) < 4) return N.host((tries | 0) + 1);
      if (N.connected) return; // room server hiccup does not matter once players are linked
      fail(e.type);
    });
    p.on('disconnected', function () { if (p === N.peer && !N.connected && !p.destroyed) setTimeout(function () { try { p.reconnect(); } catch (e) {} }, 1500); });
  };
  N.join = function (code) {
    N.leave(true); N.role = 'guest'; N.code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); N.status = 'joining'; ui();
    var p = N.peer = new Peer(opts());
    p.on('open', function () { if (p === N.peer) wire(p.connect(PREFIX + N.code, { reliable: false, serialization: 'raw' })); });
    p.on('error', function (e) { if (p === N.peer && !N.connected) fail(e.type); });
    joinTimer = setTimeout(function () { if (!N.connected && p === N.peer) fail('timeout'); }, 20000);
  };
  function fail(type) {
    var m = type === 'peer-unavailable' ? 'noRoom' : type === 'timeout' || type === 'webrtc' ? 'noDirect' : type === 'full' ? 'full' : type === 'version' ? 'version' : 'noServer';
    N.leave(true); N.status = 'error'; N.error = T(m); ui();
  }
  function wire(c) {
    N.conn = c; var seenVersion = false;
    c.on('open', function () { send({ t: 'hi', v: FB.version }); });
    c.on('data', function (d) {
      if (c !== N.conn) return; var m; try { m = JSON.parse(d); } catch (e) { return; }
      lastRecv = performance.now();
      if (m.t === 'hi') {
        if (m.v !== FB.version) { fail('version'); return; }
        if (seenVersion) return; seenVersion = true; clearTimeout(joinTimer);
        N.connected = true; N.status = 'on'; if (N.role === 'host') sendRole(); FB.toast && FB.toast(T('linked')); ui(); return;
      }
      if (m.t === 'full') return fail('full');
      if (N.connected) onMsg(m);
    });
    c.on('close', function () { if (c === N.conn) dropped(); });
    c.on('error', function () { if (c === N.conn && !N.connected) fail('webrtc'); });
  }
  function dropped() {
    if (!N.connected) return;
    N.leave(true); FB.toast && FB.toast(T('dropped')); ui();
  }
  N.leave = function (quiet) {
    clearTimeout(joinTimer); if (N.connected) send({ t: 'bye' });
    var p = N.peer; N.peer = null; N.conn = null; N.connected = N.playing = false; N.status = 'off'; N.error = null; N.role = null; FB.rate = 1; stallAt = 0;
    var go = pending; pending = null; remoteRdy = null; wantLvl = null;
    if (p) setTimeout(function () { p.destroy(); }, 150);
    if (go) FB.later(go, 0); // was waiting at the start line: just play locally
    if (!quiet) ui();
  };
  function sendRole() { send({ t: 'role', host: N.me }); }
  N.swap = function () { if (N.role !== 'host' || FB.inLevel()) return; N.me = N.me === 'fb' ? 'wg' : 'fb'; sendRole(); ui(); };

  /* ---------- messages ---------- */
  function onMsg(m) {
    if (m.t === 'i') {
      if (m.e !== N.epoch) return;
      for (var i = 0; i < m.b.length; i++) if (R[m.f + i] === undefined) R[m.f + i] = m.b[i];
      if (m.a > acked) acked = m.a;
      if (N.playing) { var adv = FB.simTick - (m.s + N.rtt / 2 / STEP); advE += (adv - advE) * 0.08; FB.rate = Math.max(0.96, Math.min(1.04, 1 - advE * 0.012)); }
    } else if (m.t === 'p') send({ t: 'q', n: m.n });
    else if (m.t === 'q') { var r = performance.now() - m.n; N.jit += (Math.abs(r - N.rtt) - N.jit) * 0.15; N.rtt += (r - N.rtt) * 0.2; }
    else if (m.t === 'c') { if (m.e === N.epoch) { theirSums[m.k] = m.s; compare(m.k); } }
    else if (m.t === 'role') { N.me = m.host === 'fb' ? 'wg' : 'fb'; ui(); }
    else if (m.t === 'lvl') { N.epoch = m.e; N.delay = m.d; N.playing = false; pending = null; reset(); wantLvl = m; }
    else if (m.t === 'rdy') remoteRdy = m;
    else if (m.t === 'stop') { if (m.e === N.epoch) { N.playing = false; freeze(); } }
    else if (m.t === 'retry') { if (N.role === 'host') N.wantRetry(); }
    else if (m.t === 'quit') { if (m.e === N.epoch) { N.playing = false; pending = null; quitLocal(); } }
    else if (m.t === 'bye') dropped();
  }
  function freeze() { var b = FB.game.physics.box2d; if (FB.inLevel() && b) b.paused = true; }
  function reset() { L = []; R = []; acked = 0; cmdBits = 0; sums = {}; theirSums = {}; advE = 0; FB.rate = 1; stallAt = 0; }
  function busy() {
    var s = FB.game.state; if (s.fading || s._pendingState) return true;
    if (s.current === 'level') return !(FB.level && (FB.level.levelStarted || pending) && FB.level.loadCompleted && !FB.level.ended && !FB.level.leaving);
    return !(s.current === 'menu' || s.current === 'levelMenu' || s.current === 'endGame' || s.current === 'gameComplete');
  }
  function followHost() { // guest: enter the level the host picked
    if (busy()) return; var m = wantLvl; wantLvl = null; FB.goTo(m.temple, m.id);
  }
  FB.busy = busy;
  FB.goTo = function (temple, id) {
    var g = FB.game;
    var tm = g.progress.get('temples').filter(function (t) { return t.id === temple; })[0];
    var d = tm && tm.levels.filter(function (l) { return l._id === id; })[0]; if (!d) return;
    if (N.playing) { N.playing = false; send({ t: 'stop', e: N.epoch }); }
    g.currentTemple = tm; g.progress.setPlayed(d);
    if (!g.state.states.levelMenu) g.state.add('levelMenu', window.require('States/LevelMenu/LevelMenu'));
    if (g.state.current === 'level' || g.state.current === 'endGame') { FB.level.doRetry(d); return; }
    if (g.menuMusic) g.menuMusic.stop();
    g.state.add('level', FB.LevelClass); g.state.fade('level', true, false, d, false);
  };
  function quitLocal() {
    if (FB.inLevel()) FB.LevelClass.prototype._quit.call(FB.level);
  }

  /* ---------- level flow hooks ---------- */
  N.onLevelInit = function (d) {
    if (!N.connected) return;
    N.playing = false; pending = null;
    if (N.role === 'host') {
      reset(); N.epoch++; remoteRdy = null;
      N.delay = N.forceDelay || Math.max(2, Math.min(12, Math.ceil((N.rtt / 2 + N.jit * 2 + 4) / STEP) + 1));
      send({ t: 'lvl', e: N.epoch, temple: FB.game.currentTemple.id, id: d._id, d: N.delay });
    }
    ui();
  };
  N.gate = function (level, go) { pending = go; myRdyClk = Math.ceil(FB.game.time.time); send({ t: 'rdy', e: N.epoch, clk: myRdyClk }); ui(); };
  N.wantRetry = function () {
    if (N.role === 'guest') { send({ t: 'retry' }); FB.toast && FB.toast(T('askRetry')); return; }
    if (!FB.level || wantLvl || busy()) return;
    N.playing = false; send({ t: 'stop', e: N.epoch }); FB.level.doRetry();
  };
  N.onQuit = function () { if (N.connected) { N.playing = false; send({ t: 'quit', e: N.epoch }); } };
  N.onLevelEnd = function () { N.playing = false; FB.rate = 1; };
  N.cmd = function (c) { if (c === 'pause') cmdBits |= PAUSE; };

  function begin() {
    var go = pending; pending = null; var base = Math.max(myRdyClk, remoteRdy.clk) + 600000;
    for (var i = 0; i < N.delay; i++) { L[i] = 0; R[i] = 0; }
    FB.jumpClock(base); N.playing = true; go(); ui();
  }
  N.beforeTick = function () {
    if (!N.connected) return;
    if (wantLvl) followHost();
    if (pending && remoteRdy && remoteRdy.e === N.epoch && FB.tickNo - FB.level._loadedAt >= 20) begin();
    if (!N.playing) return;
    var t = FB.simTick, bits = N.auto ? N.auto(t) : FB.sampleLocal();
    L[t + N.delay] = bits | cmdBits; cmdBits = 0; push();
    var mine = L[t], theirs = R[t], other = N.me === 'fb' ? 'wg' : 'fb';
    FB.setButtons(N.me, mine); FB.setButtons(other, theirs);
    if ((mine | theirs) & PAUSE) FB.level.doTogglePause();
  };
  function push() {
    var from = Math.max(acked, 0); lastSend = performance.now();
    var got = R.length; for (var i = Math.max(0, FB.simTick - 1); i < R.length; i++) if (R[i] === undefined) { got = i; break; }
    send({ t: 'i', e: N.epoch, f: from, b: L.slice(from), a: got, s: FB.simTick });
  }
  N.canTick = function () { return !N.playing || R[FB.simTick] !== undefined; };
  N.afterTick = function () {
    if (!N.playing || FB.simTick % 30) return; var k = FB.simTick; sums[k] = FB.checksum(); send({ t: 'c', e: N.epoch, k: k, s: sums[k] }); compare(k);
  };
  N.lastGood = 0;
  function compare(k) {
    if (sums[k] === undefined || theirSums[k] === undefined) return;
    if (sums[k] === theirSums[k]) { N.lastGood = k; delete sums[k]; delete theirSums[k]; return; }
    N.desyncs++; console.error('desync at', k); delete sums[k]; delete theirSums[k];
    if (N.role === 'host') { FB.toast && FB.toast(T('resync')); N.wantRetry(); }
  }
  N.poll = function (now) {
    if (!N.connected) return;
    if (now - lastPing > 400) { lastPing = now; send({ t: 'p', n: now }); }
    if (now - lastRecv > 12000) return dropped();
    if (N.playing && FB.stalled) {
      if (!stallAt) { stallAt = now; N.stalls++; } if (now - lastSend > 40) push();
    } else stallAt = 0;
    var w = !!(stallAt && now - stallAt > 500); if (w !== N.waiting) { N.waiting = w; ui(); }
  };
  N.pending = function () { return !!pending; };
})();
