// Arcade: the shared bits of the game: settings, sound, vibration, analytics, toasts
// and the drag-down bottom sheet.
(function () {
  const here = document.currentScript ? document.currentScript.src : location.href;
  const url = (p) => new URL(p, here).href;
  // Orbit Hop on its own: one game, no game switcher.
  const GAMES = [
    { id: 'orbit', name: 'Orbit Hop', sub: 'One tap: fly a rocket from planet to planet', url: url('../index.html'), col: '#6fe3ff',
      svg: '<circle cx="16" cy="16" r="6" fill="currentColor"/><ellipse cx="16" cy="16" rx="13" ry="5" fill="none" stroke="currentColor" stroke-width="2.2" transform="rotate(-25 16 16)"/>' },
  ];

  const KEY = 'clash-settings-v1';
  const settings = Object.assign({ sound: true, volume: 0.8, haptics: true, lefty: false },
    (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } applySettings(); }
  function applySettings() {
    document.body.classList.toggle('lefty', !!settings.lefty);
    if (master) master.gain.value = settings.sound ? settings.volume * 0.5 : 0;
  }

  // ---- sound: tiny synth blips, no files ----
  let ac = null, master = null;
  function unlock() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ac = new C(); master = ac.createGain(); master.connect(ac.destination); applySettings();
  }
  // Clash has its own sound engine, so it loads this file with data-noaudio
  if (!(document.currentScript && document.currentScript.dataset.noaudio != null)) window.addEventListener('pointerdown', unlock, { capture: true });
  // tone(freq, seconds, wave, volume, slide to freq, delay)
  function tone(f, d = 0.08, type = 'square', v = 0.15, to = 0, delay = 0) {
    if (!ac || !settings.sound) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02);
  }
  function noise(d = 0.15, v = 0.2, hp = 400) {
    if (!ac || !settings.sound) return;
    const n = Math.floor(ac.sampleRate * d), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp; s.buffer = buf; g.gain.value = v;
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }

  // ---- vibration (native haptics inside the iOS app) ----
  function buzz(name = 'click') {
    if (!settings.haptics) return;
    const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.haptic;
    if (native) { try { native.postMessage(name); } catch (e) { /* ignore */ } return; }
    if (navigator.vibrate) { try { navigator.vibrate({ click: 6, build: 10, boom: 18, nope: [10, 40, 10], win: [12, 60, 20], lose: 60 }[name] || 8); } catch (e) { /* ignore */ } }
  }

  // ---- keep canvases sharp ----
  // In the iOS app a page can load before the web view is on screen, when it still reports a 1x display.
  // When it reaches the 3x screen nothing fires 'resize' (the size is the same), so the canvas would stay
  // at a third of the resolution. Watch the pixel density and the size, and send 'resize' when either changes.
  let seenDpr = window.devicePixelRatio || 1, seenW = innerWidth, seenH = innerHeight;
  setInterval(() => {
    const d = window.devicePixelRatio || 1;
    if (d !== seenDpr || innerWidth !== seenW || innerHeight !== seenH) {
      seenDpr = d; seenW = innerWidth; seenH = innerHeight;
      window.dispatchEvent(new Event('resize'));
    }
  }, 250);

  // ---- bottom sheet: drag it down (or tap outside) to close ----
  let open = null;
  function sheet(title, html, opts = {}) {
    if (open) open.close(true);
    const bg = document.createElement('div');
    bg.className = 'arc-backdrop' + (opts.clear ? ' clear' : '');
    bg.innerHTML = `<div class="arc-sheet ${opts.cls || ''}"><div class="arc-grab"><span></span></div>
      ${title ? `<div class="arc-head">${opts.back ? '<button class="arc-back" aria-label="Back"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : ''}${title}</div>` : ''}<div class="arc-body">${html}</div></div>`;
    document.body.appendChild(bg);
    const win = bg.firstElementChild;
    requestAnimationFrame(() => bg.classList.add('in'));
    const back = win.querySelector('.arc-back');
    if (back) back.addEventListener('click', (e) => { e.stopPropagation(); buzz('click'); opts.back(); });
    const api = {
      el: win,
      close(instant) {
        if (open === api) open = null;
        if (instant) { bg.remove(); } else { bg.classList.remove('in'); win.style.transform = ''; setTimeout(() => bg.remove(), 220); }
        if (opts.onClose) opts.onClose();
      },
    };
    bg.addEventListener('pointerdown', (e) => { if (e.target === bg) { e.preventDefault(); api.close(); } });
    let st = null;
    const begin = (y) => { st = { y, t: performance.now(), dy: 0 }; win.style.transition = 'none'; };
    const move = (y) => { if (!st) return; st.dy = Math.max(0, y - st.y); win.style.transform = `translateY(${st.dy}px)`; };
    const end = () => {
      if (!st) return;
      const v = st.dy / Math.max(1, performance.now() - st.t), far = st.dy > 80 || (v > 0.6 && st.dy > 25);
      st = null; win.style.transition = '';
      if (far) api.close(); else win.style.transform = '';
    };
    for (const h of win.querySelectorAll('.arc-grab, .arc-head')) {
      h.addEventListener('pointerdown', (e) => { if (e.target.closest('.arc-back')) return; try { h.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } begin(e.clientY); });
      h.addEventListener('pointermove', (e) => move(e.clientY));
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    }
    // pulling the content down from the top drags the sheet too
    const body = win.querySelector('.arc-body');
    let ty = null;
    win.addEventListener('touchstart', (e) => { ty = (!e.target.closest('input') && body.scrollTop <= 0 && !e.target.closest('.arc-grab, .arc-head')) ? e.touches[0].clientY : null; }, { passive: true });
    win.addEventListener('touchmove', (e) => {
      if (ty == null) return;
      const y = e.touches[0].clientY;
      if (!st) { if (y - ty > 8) begin(ty); else { if (y - ty < -4) ty = null; return; } }
      move(y); e.preventDefault();
    }, { passive: false });
    win.addEventListener('touchend', () => { if (ty != null) { ty = null; end(); } });
    open = api;
    return api;
  }

  // ---- analytics: events are saved on the device first and sent in batches when there is a connection ----
  // They go to Mixpanel (mixpanel.com). Paste your project token below (Project settings > Project token;
  // it is public, not a secret). Until a token is set, events just wait in the queue. Offline, or if sending
  // fails, nothing breaks: the queue keeps the newest events and tries again later.
  // EU data residency projects use host 'https://api-eu.mixpanel.com'.
  const TRACK = { host: 'https://api.mixpanel.com', token: '' };
  const QKEY = 'arcade-events', QMAX = 400, MAX_AGE = 4.5 * 864e5;   // Mixpanel's /track takes events up to 5 days old
  const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });
  let uid = 'anon';
  try { uid = localStorage.getItem('arcade-uid') || ''; if (!uid) { uid = uuid(); localStorage.setItem('arcade-uid', uid); } } catch (e) { uid = 'anon'; }
  const platform = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.store ? 'ios' : 'web';
  const appVersion = (document.querySelector('meta[name="app-version"]') || {}).content || '';
  const readQ = () => { try { const q = JSON.parse(localStorage.getItem(QKEY)); return Array.isArray(q) ? q : []; } catch (e) { return []; } };
  const writeQ = (q) => { try { localStorage.setItem(QKEY, JSON.stringify(q.slice(-QMAX))); } catch (e) { /* ignore */ } };
  let flushTimer = null, sending = false;
  function track(event, props) {
    try {
      const q = readQ();
      // $insert_id lets Mixpanel drop an event it already has, so a retry never counts twice
      q.push({ event, properties: Object.assign({ time: Date.now(), distinct_id: uid, $insert_id: uuid(), game: current, platform, app_version: appVersion, mp_lib: 'orbit-hop' }, props || {}) });
      writeQ(q);
      clearTimeout(flushTimer); flushTimer = setTimeout(flush, 2000);
    } catch (e) { /* never let analytics break a game */ }
  }
  function flush() {
    try {
      if (sending || !TRACK.token || navigator.onLine === false || typeof fetch !== 'function') return;
      const now = Date.now(), all = readQ(), fresh = all.filter((e) => now - e.properties.time < MAX_AGE);
      if (fresh.length !== all.length) writeQ(fresh);
      const batch = fresh.slice(0, 50);
      if (!batch.length) return;
      sending = true;
      const data = batch.map((e) => ({ event: e.event, properties: Object.assign({}, e.properties, { token: TRACK.token }) }));
      // a form post is a "simple" request, so it also works from the app's own page origin (no CORS preflight)
      const body = 'data=' + encodeURIComponent(JSON.stringify(data)), url = TRACK.host + '/track?ip=1', keepalive = body.length < 60000;
      const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
      const done = () => {
        const sent = new Set(batch.map((e) => e.properties.$insert_id)), rest = readQ().filter((e) => !sent.has(e.properties.$insert_id));
        writeQ(rest); sending = false;
        if (rest.length) setTimeout(flush, 1000);
      };
      const fail = () => { sending = false; };
      fetch(url, { method: 'POST', keepalive, headers, body })
        .then((r) => { if (r.ok) done(); else fail(); })
        .catch(() => {
          if (navigator.onLine === false) { fail(); return; }
          fetch(url, { method: 'POST', mode: 'no-cors', keepalive, headers, body }).then(done, fail);
        });
    } catch (e) { sending = false; }
  }
  window.addEventListener('online', () => setTimeout(flush, 500));
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  setTimeout(flush, 3000);

  // ---- toasts: small cards that slide in at the top and never block a tap (achievements use them) ----
  let toastBox = null; const toastQ = [];
  function toast(html, col = '#ffd166') {
    toastQ.push({ html, col });
    if (toastQ.length === 1) nextToast();
  }
  function nextToast() {
    if (!toastQ.length) return;
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'arc-toasts'; document.body.appendChild(toastBox); }
    const t = toastQ[0], el = document.createElement('div');
    el.className = 'arc-toast'; el.style.setProperty('--c', t.col); el.innerHTML = t.html;
    toastBox.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); setTimeout(() => { el.remove(); toastQ.shift(); nextToast(); }, 300); }, 2600);
  }

  function go(id) {
    const g = GAMES.find((x) => x.id === id);
    if (!g) return;
    try { localStorage.setItem('arcade-last', id); } catch (e) { /* ignore */ }
    location.href = g.url;
  }
  function enter(id) { current = id; try { localStorage.setItem('arcade-last', id); } catch (e) { /* ignore */ } track('game_open'); }
  let current = null;

  const ICON = {
    sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    haptics: '<rect x="8" y="3.5" width="8" height="17" rx="2.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 8v8M19.5 8v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    lefty: '<path d="M9 21v-6.5L6.2 11a1.6 1.6 0 0 1 2.4-2.1L10 10.5V4.8a1.4 1.4 0 0 1 2.8 0V10l.1-1.2a1.4 1.4 0 0 1 2.8.2v1.4a1.4 1.4 0 0 1 2.7.4V15c0 3-1.8 6-4.4 6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>',
  };
  const ico = (k) => `<span class="arc-ico"><svg viewBox="0 0 24 24">${ICON[k]}</svg></span>`;
  // The menu every game opens: switch game, the game's own rows (`extra`), and the shared settings.
  function menu(extra = '', wire, opts = {}) {
    const here = GAMES.find((g) => g.id === current);
    const tog = (k, label, sub) => `<button class="arc-row" data-set="${k}">${ico(k)}<span class="arc-rt"><b>${label}</b>${sub ? `<i>${sub}</i>` : ''}</span><span class="arc-switch${settings[k] ? ' on' : ''}"><i></i></span></button>`;
    const s = sheet('MENU', `
      ${extra ? `<div class="arc-label">${here ? here.name.toUpperCase() : 'THIS GAME'}</div>${extra}` : ''}
      <div class="arc-label">SETTINGS</div>
      <div class="arc-group">${tog('sound', 'Sound')}
        <div class="arc-row arc-vol${settings.sound ? '' : ' off'}" id="arcVolRow">${ico('vol')}<span class="arc-rt"><b>Volume</b></span><input type="range" id="arcVol" min="0" max="100" value="${Math.round(settings.volume * 100)}"><output id="arcVolN">${Math.round(settings.volume * 100)}</output></div>
        ${tog('haptics', 'Vibration')}${opts.noLefty ? '' : tog('lefty', 'Left-hand mode', 'Moves the buttons to the other side')}</div>
      ${GAMES.length > 1 ? `<div class="arc-label">GAMES</div>
      <div class="arc-games">${GAMES.map((g) => `<button class="arc-game${g.id === current ? ' here' : ''}" data-go="${g.id}" style="--c:${g.col}">
        <span class="arc-gi"><svg viewBox="0 0 32 32" width="30" height="30">${g.svg}</svg></span>
        <span class="arc-gt"><b>${g.name}</b><span>${g.sub}</span></span>${g.id === current ? '<em class="arc-now">PLAYING</em>' : '<em class="arc-go">›</em>'}</button>`).join('')}</div>` : ''}
      <div class="arc-ver">${(document.querySelector('meta[name="app-version"]') || {}).content ? 'Orbit Hop ' + document.querySelector('meta[name="app-version"]').content : ''}</div>`, { cls: 'arc-menu' });
    s.el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { buzz('click'); if (b.dataset.go === current) s.close(); else go(b.dataset.go); }; });
    s.el.querySelectorAll('[data-set]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.set; settings[k] = !settings[k]; saveSettings(); buzz('click'); tone(660, 0.05);
        b.querySelector('.arc-switch').classList.toggle('on', settings[k]);
        if (k === 'sound') s.el.querySelector('#arcVolRow').classList.toggle('off', !settings.sound);
        if (window.onArcadeSettings) window.onArcadeSettings(k);
      };
    });
    const vol = s.el.querySelector('#arcVol'), volN = s.el.querySelector('#arcVolN');
    const paintVol = () => vol.style.setProperty('--v', vol.value + '%');
    paintVol();
    vol.oninput = () => { settings.volume = vol.value / 100; volN.textContent = vol.value; paintVol(); applySettings(); };
    vol.onchange = () => { saveSettings(); tone(660, 0.05); };
    if (wire) wire(s);
    return s;
  }
  // Only the game list (Clash has its own settings sheet).
  function games() {
    const s = sheet('GAMES', `<div class="arc-games">${GAMES.map((g) => `<button class="arc-game${g.id === current ? ' here' : ''}" data-go="${g.id}" style="--c:${g.col}">
        <svg viewBox="0 0 32 32" width="34" height="34">${g.svg}</svg>
        <span class="arc-gt"><b>${g.name}</b><span>${g.id === current ? 'Playing now' : g.sub}</span></span></button>`).join('')}</div>`, { cls: 'arc-menu' });
    s.el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { buzz('click'); if (b.dataset.go === current) s.close(); else go(b.dataset.go); }; });
    return s;
  }

  // Best scores, kept per game.
  function best(key, v) {
    const k = 'arcade-best-' + key;
    let b = 0; try { b = +localStorage.getItem(k) || 0; } catch (e) { /* ignore */ }
    if (v != null && v > b) { b = v; try { localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } }
    return b;
  }

  document.addEventListener('DOMContentLoaded', applySettings);
  if (document.body) applySettings();
  window.Arcade = { GAMES, settings, saveSettings, applySettings, tone, noise, buzz, sheet, menu, games, go, enter, best, unlock, track, flush, toast, get openSheet() { return open; } };
})();
