// Arcade: the shared bits every game in the app uses: the game switcher, settings
// (shared with Clash), sound, vibration and the drag-down bottom sheet.
(function () {
  const here = document.currentScript ? document.currentScript.src : location.href;
  const url = (p) => new URL(p, here).href;
  const GAMES = [
    { id: 'clash', name: 'Clash', sub: 'Build by day, hold off raiders every night', url: url('../index.html'), col: '#35f0ff',
      svg: '<path d="M6 26V12l4 3V9l6-5 6 5v6l4-3v14z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M13 26v-6h6v6" fill="none" stroke="currentColor" stroke-width="2.4"/>' },
    { id: 'siege', name: 'Neon Siege', sub: 'Tower defense: hold the lane for 40 waves', url: url('siege.html'), col: '#ff8a3d',
      svg: '<path d="M3 24C10 24 8 8 16 8s6 16 13 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="9" cy="10" r="3.2" fill="currentColor"/><circle cx="23" cy="13" r="3.2" fill="currentColor"/>' },
    { id: 'orbit', name: 'Orbit Hop', sub: 'One tap: fly a rocket from planet to planet', url: url('orbit.html'), col: '#6fe3ff',
      svg: '<circle cx="16" cy="16" r="6" fill="currentColor"/><ellipse cx="16" cy="16" rx="13" ry="5" fill="none" stroke="currentColor" stroke-width="2.2" transform="rotate(-25 16 16)"/>' },
    { id: 'wander', name: 'Wanderblade', sub: 'One thumb RPG: your knight fights, you cast', url: url('wander.html'), col: '#e8b65a',
      svg: '<path d="M24 4l4 0 0 4-12 12-4-4z" fill="currentColor"/><path d="M9 17l6 6-2.5 2.5-6-6z" fill="currentColor"/><path d="M8.5 22.5l1 1-4 4-1-1z" fill="currentColor"/>' },
    { id: 'muster', name: 'Muster', sub: 'Herding: steer your sheepdog, pen the flock', url: url('muster.html'), col: '#8ef07a',
      svg: '<ellipse cx="14" cy="17" rx="9" ry="7" fill="currentColor"/><circle cx="9" cy="12" r="4" fill="currentColor"/><circle cx="16" cy="11" r="4" fill="currentColor"/><circle cx="20" cy="15" r="4" fill="currentColor"/><ellipse cx="25" cy="17" rx="4" ry="3.2" fill="currentColor"/><path d="M10 23v4M18 23v4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' },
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

  // ---- bottom sheet: drag it down (or tap outside) to close ----
  let open = null;
  function sheet(title, html, opts = {}) {
    if (open) open.close(true);
    const bg = document.createElement('div');
    bg.className = 'arc-backdrop' + (opts.clear ? ' clear' : '');
    bg.innerHTML = `<div class="arc-sheet ${opts.cls || ''}"><div class="arc-grab"><span></span></div>
      ${title ? `<div class="arc-head">${title}</div>` : ''}<div class="arc-body">${html}</div></div>`;
    document.body.appendChild(bg);
    const win = bg.firstElementChild;
    requestAnimationFrame(() => bg.classList.add('in'));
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
      h.addEventListener('pointerdown', (e) => { try { h.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } begin(e.clientY); });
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

  function go(id) {
    const g = GAMES.find((x) => x.id === id);
    if (!g) return;
    try { localStorage.setItem('arcade-last', id); } catch (e) { /* ignore */ }
    location.href = g.url;
  }
  function enter(id) { current = id; try { localStorage.setItem('arcade-last', id); } catch (e) { /* ignore */ } }
  let current = null;

  // The menu every game opens: switch game, plus the shared settings. `extra` adds the game's own rows.
  function menu(extra = '', wire) {
    const tog = (k, label) => `<button class="arc-row" data-set="${k}"><b>${label}</b><span class="arc-switch${settings[k] ? ' on' : ''}"><i></i></span></button>`;
    const s = sheet('GAMES', `
      <div class="arc-games">${GAMES.map((g) => `<button class="arc-game${g.id === current ? ' here' : ''}" data-go="${g.id}" style="--c:${g.col}">
        <svg viewBox="0 0 32 32" width="34" height="34">${g.svg}</svg>
        <span class="arc-gt"><b>${g.name}</b><span>${g.id === current ? 'Playing now' : g.sub}</span></span></button>`).join('')}</div>
      ${extra}
      <div class="arc-group">${tog('sound', 'Sound')}
        <div class="arc-row${settings.sound ? '' : ' off'}" id="arcVolRow"><b>Volume</b><input type="range" id="arcVol" min="0" max="100" value="${Math.round(settings.volume * 100)}"></div>
        ${tog('haptics', 'Vibration')}${tog('lefty', 'Left-hand mode')}</div>`, { cls: 'arc-menu' });
    s.el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { buzz('click'); if (b.dataset.go === current) s.close(); else go(b.dataset.go); }; });
    s.el.querySelectorAll('[data-set]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.set; settings[k] = !settings[k]; saveSettings(); buzz('click'); tone(660, 0.05);
        b.querySelector('.arc-switch').classList.toggle('on', settings[k]);
        if (k === 'sound') s.el.querySelector('#arcVolRow').classList.toggle('off', !settings.sound);
        if (window.onArcadeSettings) window.onArcadeSettings(k);
      };
    });
    const vol = s.el.querySelector('#arcVol');
    vol.oninput = () => { settings.volume = vol.value / 100; applySettings(); };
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
  window.Arcade = { GAMES, settings, saveSettings, applySettings, tone, noise, buzz, sheet, menu, games, go, enter, best, unlock, get openSheet() { return open; } };
})();
