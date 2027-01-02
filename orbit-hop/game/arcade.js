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
  const settings = Object.assign({ volume: 0.8, music: 0.5, haptics: true, lefty: false },
    (() => {
      try {
        const old = JSON.parse(localStorage.getItem(KEY)) || {};
        if (old.music == null && (old.volume === 0 || old.sound === false)) old.music = 0;   // whoever had the sound off gets no music either
        return old;
      } catch (e) { return {}; }
    })());
  // there used to be a sound switch next to the volume: off is now volume 0
  if (settings.sound === false) settings.volume = 0;
  delete settings.sound;
  function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } applySettings(); }
  function applySettings() {
    document.body.classList.toggle('lefty', !!settings.lefty);
    level();
  }

  // ---- sound: the audio context and its two volumes; the sounds and the theme themselves are in sfx.js ----
  let ac = null, master = null, band = null, quiet = false, tries = 0, waking = 0, onAudio = null;
  // iPhones count web sound as background sound, which the silent switch turns off and other sounds can cut. "playback" is for
  // apps where the sound matters: it always plays. With both sliders at 0 it's given up again
  function session() { try { if (navigator.audioSession) navigator.audioSession.type = settings.volume || settings.music ? 'playback' : 'ambient'; } catch (e) { /* older iOS */ } }
  function level() {
    session();
    if (master) master.gain.value = Math.pow(settings.volume, 1.6);   // the ear's idea of an even slider
    if (onAudio) onAudio();
  }
  function unlock() {
    if (quiet) return;
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      session();
      ac = new C(); master = ac.createGain(); master.connect(ac.destination); band = ac.createGain(); band.connect(ac.destination);
      level();
    }
    if (ac.state !== 'running') wake();   // an ad or a phone call can leave it 'interrupted'
  }
  // iOS can hand back a dead context after an ad or another app was in front: it says it runs but stays silent.
  // So a fresh one is made on every return
  function renew() {
    const old = ac; ac = null;
    if (old) old.close().catch(() => {});
    unlock();
  }
  // resumes, and starts over if the clock still doesn't move
  function wake() {
    if (!ac || quiet || document.hidden) return;
    const mine = ac, t = ac.currentTime;
    ac.resume().catch(() => {}); clearTimeout(waking);
    waking = setTimeout(() => {
      if (ac !== mine || quiet || document.hidden) return;
      if (mine.state === 'running' && mine.currentTime > t) { tries = 0; return; }
      if (tries < 4) { tries++; renew(); }
    }, 500);
  }
  // an iPhone only lets sound start at the end of a touch, not when the finger goes down
  for (const e of ['pointerdown', 'touchend', 'click']) window.addEventListener(e, () => { tries = 0; unlock(); }, { capture: true, passive: true });
  const back = () => { if (ac && !quiet && !document.hidden) { tries = 0; renew(); wake(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (ac) ac.suspend().catch(() => {}); } else back(); });
  // silence while a full-screen ad plays its own sound
  function hush(on) { quiet = on; if (on) { if (ac) ac.suspend().catch(() => {}); } else back(); }
  // what sfx.js plays into; nothing when the volume is at zero
  const audio = () => (ac && settings.volume > 0 ? { ac, master } : null);

  // ---- vibration: the iPhone's haptic engine inside the app (ios/OrbitHop/Haptics.swift), a plain buzz elsewhere ----
  const PULSE = { tap: 10, soft: 12, land: 18, launch: 22, gem: 12, power: 30, boost: 60, rumble: 40, liftoff: 70, skip: [20, 40, 30, 30, 40], hit: 50, crash: 90, nope: [15, 50, 15], win: [15, 50, 20, 50, 30] };
  function buzz(name = 'tap', force = 1) {
    if (!settings.haptics) return;
    const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.haptic;
    if (native) { try { native.postMessage({ name, force }); } catch (e) { /* ignore */ } return; }
    if (navigator.vibrate) { try { navigator.vibrate(PULSE[name] || 12); } catch (e) { /* ignore */ } }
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
    if (back) back.addEventListener('click', (e) => { e.stopPropagation(); Sfx.cue('click'); opts.back(); });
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
      q.push({ event, properties: Object.assign({ time: Date.now(), distinct_id: uid, $insert_id: uuid(), game: current, platform, app_version: appVersion, test_build: !!window.NATIVE_TEST, mp_lib: 'orbit-hop' }, props || {}) });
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
    haptics: '<rect x="8" y="3.5" width="8" height="17" rx="2.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 8v8M19.5 8v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    lefty: '<path d="M9 21v-6.5L6.2 11a1.6 1.6 0 0 1 2.4-2.1L10 10.5V4.8a1.4 1.4 0 0 1 2.8 0V10l.1-1.2a1.4 1.4 0 0 1 2.8.2v1.4a1.4 1.4 0 0 1 2.7.4V15c0 3-1.8 6-4.4 6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    music: '<path d="M9.5 17.5V6l9-2v11.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="2.7" fill="currentColor"/><circle cx="16" cy="15.5" r="2.7" fill="currentColor"/>',
    vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>',
  };
  const ico = (k) => `<span class="arc-ico"><svg viewBox="0 0 24 24">${ICON[k]}</svg></span>`;
  // The menu every game opens: switch game, the game's own rows (`extra`), and the shared settings.
  function menu(extra = '', wire, opts = {}) {
    const tog = (k, label, sub) => `<button class="arc-row" data-set="${k}">${ico(k)}<span class="arc-rt"><b>${label}</b>${sub ? `<i>${sub}</i>` : ''}</span><span class="arc-switch${settings[k] ? ' on' : ''}"><i></i></span></button>`;
    const s = sheet('SETTINGS', `
      <div class="arc-group">
        <div class="arc-row arc-vol">${ico('vol')}<span class="arc-rt"><b>Sound</b></span><input type="range" id="arcVol" aria-label="Sound" min="0" max="100" value="${Math.round(settings.volume * 100)}"><output>${Math.round(settings.volume * 100)}</output></div>
        <div class="arc-row arc-vol">${ico('music')}<span class="arc-rt"><b>Music</b></span><input type="range" id="arcMus" aria-label="Music" min="0" max="100" value="${Math.round(settings.music * 100)}"><output>${Math.round(settings.music * 100)}</output></div>
        ${tog('haptics', 'Vibration')}${opts.noLefty ? '' : tog('lefty', 'Left-hand mode', 'Moves the buttons to the other side')}</div>
      ${extra ? `<div class="arc-label">HELP</div>${extra}` : ''}
      ${GAMES.length > 1 ? `<div class="arc-label">GAMES</div>
      <div class="arc-games">${GAMES.map((g) => `<button class="arc-game${g.id === current ? ' here' : ''}" data-go="${g.id}" style="--c:${g.col}">
        <span class="arc-gi"><svg viewBox="0 0 32 32" width="30" height="30">${g.svg}</svg></span>
        <span class="arc-gt"><b>${g.name}</b><span>${g.sub}</span></span>${g.id === current ? '<em class="arc-now">PLAYING</em>' : '<em class="arc-go">›</em>'}</button>`).join('')}</div>` : ''}
      <div class="arc-ver">${(document.querySelector('meta[name="app-version"]') || {}).content ? 'Orbit Hop ' + document.querySelector('meta[name="app-version"]').content : ''}</div>`, { cls: 'arc-menu' });
    s.el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { Sfx.cue('click'); if (b.dataset.go === current) s.close(); else go(b.dataset.go); }; });
    s.el.querySelectorAll('[data-set]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.set; settings[k] = !settings[k]; saveSettings(); Sfx.cue('pick'); track('setting', { name: k, value: settings[k] });
        b.querySelector('.arc-switch').classList.toggle('on', settings[k]);
        if (window.onArcadeSettings) window.onArcadeSettings(k);
      };
    });
    const slider = (id, key, after) => {
      const el = s.el.querySelector(id), paint = () => { el.style.setProperty('--v', el.value + '%'); el.nextElementSibling.textContent = el.value; };
      paint();
      el.oninput = () => { settings[key] = el.value / 100; paint(); applySettings(); };
      el.onchange = () => { saveSettings(); track('setting', { name: key, value: settings[key] }); if (after) after(); };
    };
    slider('#arcVol', 'volume', () => Sfx.play('gem')); slider('#arcMus', 'music');
    if (wire) wire(s);
    return s;
  }
  // Only the game list (Clash has its own settings sheet).
  function games() {
    const s = sheet('GAMES', `<div class="arc-games">${GAMES.map((g) => `<button class="arc-game${g.id === current ? ' here' : ''}" data-go="${g.id}" style="--c:${g.col}">
        <svg viewBox="0 0 32 32" width="34" height="34">${g.svg}</svg>
        <span class="arc-gt"><b>${g.name}</b><span>${g.id === current ? 'Playing now' : g.sub}</span></span></button>`).join('')}</div>`, { cls: 'arc-menu' });
    s.el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { Sfx.cue('click'); if (b.dataset.go === current) s.close(); else go(b.dataset.go); }; });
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
  window.Arcade = { GAMES, settings, saveSettings, applySettings, audio, hush, buzz, sheet,
    get band() { return ac && { ac, band }; }, set onAudio(f) { onAudio = f; },
     menu, games, go, enter, best, unlock, track, flush, toast, get openSheet() { return open; } };
})();
