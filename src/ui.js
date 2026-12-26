/* Online screens, built from the game's own boards, stones, characters and bitmap lettering. */
(function () {
  'use strict';
  var FB = window.FB, N = FB.net, $ = function (i) { return document.getElementById(i); };
  var tr = /^tr/i.test(navigator.language);
  var S = {
    online: ['Play Online', 'Online Oyna'], title: ['Play Online', 'Online Oyna'], host: ['Create Room', 'Oda Kur'], join: ['Join', 'Katıl'],
    or: ['or type your friend\'s code', 'ya da arkadaşının kodunu yaz'], close: ['Back', 'Geri'], cancel: ['Cancel', 'İptal'], ok: ['Ok', 'Tamam'],
    opening: ['Opening the room...', 'Oda açılıyor...'], waiting: ['Send this code to your friend', 'Bu kodu arkadaşına gönder'], copy: ['Copy', 'Kopyala'], copied: ['Copied', 'Kopyalandı'],
    joining: ['Connecting...', 'Bağlanıyor...'], linked: ['Your friend is here!', 'Arkadaşın geldi!'], dropped: ['Your friend disconnected', 'Arkadaşının bağlantısı koptu'],
    noRoom: ['There is no room with that code', 'Bu kodla bir oda yok'], noDirect: ['Could not reach your friend\'s PC', 'Arkadaşının bilgisayarına ulaşılamadı'],
    noServer: ['Could not reach the room service', 'Oda servisine ulaşılamadı'], full: ['That room is full', 'Bu oda dolu'], version: ['Your game versions are different', 'Oyun sürümleriniz farklı'],
    you: ['You', 'Sen'], friend: ['Friend', 'Arkadaşın'], swap: ['Swap', 'Değiştir'], leave: ['Leave', 'Ayrıl'], pick: ['Pick Level', 'Bölüm Seç'],
    hostPicks: ['Your friend is picking a level...', 'Arkadaşın bölüm seçiyor...'], askRetry: ['Asked your friend to restart', 'Yeniden başlatma istendi'], resync: ['Restarting to get back in sync', 'Eşitlemek için yeniden başlıyor'],
    waitP: ['Waiting for your friend...', 'Arkadaşın bekleniyor...'], connected: ['Online', 'Online']
  };
  var t = FB.t = function (k) { return S[k] ? S[k][tr ? 1 : 0] : k; };

  /* ---------- the game's bitmap fonts, drawn to canvases ---------- */
  var fonts = {};
  function loadFont(n) {
    return Promise.all([fetch('assets/fonts/' + n + '.fnt').then(function (r) { return r.text(); }), new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.src = 'assets/fonts/' + n + '.png'; })]).then(function (r) {
      var x = new DOMParser().parseFromString(r[0].trim(), 'text/xml'), g = function (e, a) { return parseInt(e.getAttribute(a), 10) || 0; };
      var f = { img: r[1], size: g(x.querySelector('info'), 'size'), line: g(x.querySelector('common'), 'lineHeight'), c: {}, k: {} };
      x.querySelectorAll('char').forEach(function (e) { f.c[g(e, 'id')] = { x: g(e, 'x'), y: g(e, 'y'), w: g(e, 'width'), h: g(e, 'height'), ox: g(e, 'xoffset'), oy: g(e, 'yoffset'), a: g(e, 'xadvance') }; });
      x.querySelectorAll('kerning').forEach(function (e) { f.k[g(e, 'first') + ',' + g(e, 'second')] = g(e, 'amount'); });
      fonts[n] = f;
    });
  }
  function fontFor(s) { var f = fonts.font; if (tr && fonts.font_tr && !/^[A-Z0-9]{1,6}$/.test(s)) return fonts.font_tr; if (f) for (var i = 0; i < s.length; i++) if (s[i] !== ' ' && !f.c[s.charCodeAt(i)]) return fonts.font_tr || f; return f; }
  function word(w, f, size) { // size in game units (the screen is 900 units high)
    var x = 0, i, c, prev = 0, lo = 0, hi = 0, top = 1e9, bot = 0, q = [];
    for (i = 0; i < w.length; i++) { var id = w.charCodeAt(i); c = f.c[id]; if (!c) continue; x += f.k[prev + ',' + id] || 0; q.push([c, x + c.ox]); lo = Math.min(lo, x + c.ox); hi = Math.max(hi, x + c.ox + c.w); x += c.a; prev = id; }
    var cv = document.createElement('canvas'), H = f.line + 30, s = size / f.size * (f === fonts.font ? 1 : 1.45), box = size * 1.2;
    cv.width = Math.max(1, hi - lo); cv.height = H; var g = cv.getContext('2d'), cap = f.c[72], mid = cap.oy + cap.h / 2 - (f === fonts.font ? 2 : 0);
    q.forEach(function (o) { c = o[0]; if (c.w && c.h) g.drawImage(f.img, c.x, c.y, c.w, c.h, o[1] - lo, c.oy, c.w, c.h); });
    var u = function (v) { return 'calc(var(--u)*' + v.toFixed(2) + ')'; }, mt = box / 2 - mid * s;
    cv.style.width = u(cv.width * s); cv.style.height = u(H * s); // capitals sit on the middle of the line box
    cv.style.margin = u(mt) + ' ' + u((x - hi) * s) + ' ' + u(box - H * s - mt) + ' ' + u(lo * s); cv._w = x * s; return cv;
  }
  function text(s, size, el) { // letters are pictures, so the real words live in aria-label
    el = el || document.createElement('div'); el.classList.add('txt'); el.setAttribute('aria-label', s); if (el.tagName === 'DIV') el.setAttribute('role', 'img');
    el.textContent = ''; var f = fontFor(s); if (!f || !s) return el;
    el.style.columnGap = 'calc(var(--u)*' + size * 0.42 + ')'; el._w = -size * 0.42;
    s.split(' ').forEach(function (w) { if (w) { var c = word(w, f, size); el._w += c._w + size * 0.42; el.appendChild(c); } }); return el;
  }
  function click() { try { var g = FB.game; if (g.settings.fx) g.currentSounds.pusher.play(); } catch (e) {} }
  function stone(label, fn, type) { var b = document.createElement('button'); b.type = type || 'button'; b.className = 'stone'; text(label, 26, b); if (b._w > 176) b.style.width = 'calc(var(--u)*' + (b._w + 98) + ')'; if (fn) b.onclick = function () { click(); b.blur(); fn(); }; return b; }
  function row() { var r = document.createElement('div'); r.className = 'row'; for (var i = 0; i < arguments.length; i++) if (arguments[i]) r.appendChild(arguments[i]); return r; }
  function pic(n, c) { var i = new Image(); i.src = 'ui/' + n + '.png'; i.alt = ''; i.className = c || ''; i.draggable = false; return i; }

  var open = false, toastT, lastKey = '';
  FB.toast = function (m) { var e = $('toast'); text(m, 28, e); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, 2600); };
  function who(ch, label) { var d = document.createElement('div'); d.className = 'who'; d.append(pic(ch), text(label, 26)); return d; }

  function panel(b) {
    b.textContent = ''; var st = N.status;
    if (st === 'off' || st === 'error') {
      b.append(text(t('title'), 40)); if (N.error) b.append(text(N.error, 24));
      b.append(stone(t('host'), function () { N.host(); }));
      b.append(text(t('or'), 22));
      var f = document.createElement('form'), w = document.createElement('label'), i = document.createElement('input'), v = document.createElement('div');
      w.className = 'field'; i.maxLength = 6; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', t('or'));
      var show = function () { i.value = i.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); text(i.value, 40, v); }; i.oninput = show;
      w.append(i, v); f.className = 'row'; f.append(w, stone(t('join'), null, 'submit'));
      f.onsubmit = function (e) { e.preventDefault(); click(); if (i.value) N.join(i.value); }; b.append(f);
      b.append(stone(t('close'), function () { open = false; FB.uiUpdate(); })); setTimeout(function () { i.focus(); }, 0);
    } else if (st === 'waiting') {
      var c = text(N.code, 62); c.id = 'code'; c.dataset.code = N.code; var s = document.createElement('div'); s.className = 'slab'; s.append(c);
      b.append(text(t('waiting'), 28), s, row(stone(t('copy'), function () { navigator.clipboard.writeText(N.code).then(function () { FB.toast(t('copied')); }); }), stone(t('cancel'), function () { N.leave(); })));
    } else if (st === 'on') {
      var host = N.role === 'host';
      b.append(row(who('fb', N.me === 'fb' ? t('you') : t('friend')), who('wg', N.me === 'wg' ? t('you') : t('friend'))));
      if (host) b.append(row(stone(t('swap'), function () { N.swap(); }), stone(t('pick'), function () { open = false; FB.uiUpdate(); }))); else b.append(text(t('hostPicks'), 26));
      b.append(stone(t('leave'), function () { N.leave(); open = false; FB.uiUpdate(); }));
    } else b.append(text(t(st), 32), stone(t('cancel'), function () { N.leave(); }));
  }
  FB.uiUpdate = function () {
    if (!fonts.font || (tr && !fonts.font_tr)) return;
    var st = FB.game && FB.game.state && FB.game.state.current, inMenu = (st === 'menu' || st === 'levelMenu') && !FB.game.state.fading;
    if (!inMenu && open && !(st === 'menu' || st === 'levelMenu')) open = false;
    var guest = N.connected && N.role === 'guest' && inMenu, key = [st, inMenu, open, N.status, N.role, N.me, N.code, N.waiting, N.pending(), N.error, FB.showFps].join('|'); if (key === lastKey) return; lastKey = key;
    var o = $('onlineBtn'), show = inMenu && !open && !guest; o.style.display = show ? '' : 'none';
    if (show) { text(N.connected ? t('connected') : t('online'), 30, o); if (N.connected) o.prepend(pic('tick', 'tick')); }
    text(N.waiting || (N.connected && N.pending()) ? t('waitP') : '', 32, $('note')); $('fps').style.display = FB.showFps ? '' : 'none';
    var on = open || guest, was = $('online').classList.contains('on'); $('online').classList.toggle('on', on);
    if (on) panel($('panel')); else if (was) setTimeout(function () { if (!$('online').classList.contains('on')) $('panel').textContent = ''; }, 300);
  };
  FB.onFps = function () { if (FB.showFps) text(FB.fps + ' fps' + (N.connected ? '  ' + Math.round(N.rtt) + ' ms' : ''), 22, $('fps')); FB.uiUpdate(); };
  function unit() { document.documentElement.style.setProperty('--u', FB.viewScale(innerWidth, innerHeight) + 'px'); }
  window.addEventListener('resize', unit);
  window.addEventListener('DOMContentLoaded', function () {
    unit(); loadFont('font').then(FB.uiUpdate); loadFont('font_tr').then(FB.uiUpdate);
    $('onlineBtn').onclick = function () { click(); open = true; this.blur(); FB.uiUpdate(); };
    ['mousedown', 'mouseup', 'click', 'touchstart', 'wheel', 'pointerdown', 'pointerup'].forEach(function (e) { ['online', 'onlineBtn'].forEach(function (i) { $(i).addEventListener(e, function (x) { x.stopPropagation(); }); }); });
    window.addEventListener('keydown', function (e) { if (e.code === 'Escape' && open && (N.status === 'off' || N.status === 'error' || N.connected)) { open = false; FB.uiUpdate(); } });
    setInterval(FB.uiUpdate, 100);
  });
})();
