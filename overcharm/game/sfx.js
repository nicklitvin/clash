// Overcharm's sound effects and vibration. Everything is synthesized: no audio files.
// Sfx.cue('land') plays a moment's sound together with its vibration. The voices are the same as Orbit Hop's.
//
// Scoring climbs: each thing that adds to a stack plays one step higher than the last, so a long chain
// sounds like it is winding up before the final slam.
(function () {
  'use strict';
  // C major pentatonic, from middle C up. Whole numbers are steps on the scale.
  const STEPS = [0, 2, 4, 7, 9];
  const note = (i) => 261.63 * Math.pow(2, (STEPS[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12);

  // Builds the voices on an audio context. `out` is where the sound goes.
  function rig(ac, out) {
    const sr = ac.sampleRate, rnd = (n) => { const b = ac.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; };
    const hiss = rnd(sr * 2);
    // everything goes through a limiter, so a busy moment never crackles
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.12;
    lim.connect(out);
    // reverb: 1.4 s of darkening noise
    const len = Math.floor(sr * 1.4), ir = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { const k = i / len; lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.45 * k); d[i] = lp * Math.pow(1 - k, 3); }
    }
    const verb = ac.createConvolver(); verb.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = 0.55; verb.connect(wet); wet.connect(lim);

    // routes a voice: dry, plus some into the reverb
    function route(node, send) { node.connect(lim); if (send) { const s = ac.createGain(); s.gain.value = send; node.connect(s); s.connect(verb); } }
    // volume shape: quick smooth rise, then a natural fade
    function env(t, v, a, d) {
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
      g.gain.setTargetAtTime(0, t + a, d / 4); return g;
    }
    function osc(type, f, t, end) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end); return o; }

    const now = () => ac.currentTime + 0.005;
    return {
      now,
      // a glassy bell: the note, an octave above it and a faint shimmer that dies first
      pluck(f, v = 0.2, d = 0.5, at = 0, send = 0.35) {
        const t = now() + at, mix = ac.createGain();
        [[1, 1, 1], [2, 0.28, 0.55], [4.02, 0.09, 0.25]].forEach(([m, k, l]) => {
          if (f * m > 9000) return;
          const g = env(t, v * k, 0.004, d * l); osc('sine', f * m, t, t + d * 1.6).connect(g); g.connect(mix);
        });
        route(mix, send);
      },
      // moving air: noise through a filter that sweeps from f0 to f1
      air(d, f0, f1, v = 0.2, at = 0, { q = 0.9, rise = 0.25, type = 'bandpass', send = 0.2 } = {}) {
        const t = now() + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q;
        f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * rise); g.gain.setTargetAtTime(0, t + d * rise, d * (1 - rise) / 3.5);
        s.connect(f); f.connect(g); s.start(t, Math.random() * 1.5); s.stop(t + d * 1.5); route(g, send);
      },
      // weight: a low note that drops, with a knock two octaves up because a phone speaker can't play the lowest part
      thump(f0, f1, d, v = 0.4, at = 0) {
        const t = now() + at, g = env(t, v, 0.004, d), o = osc('sine', f0, t, t + d * 1.6);
        o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.5); o.connect(g); route(g, 0.05);
        const kd = Math.min(0.12, d * 0.5), k = env(t, v * 0.32, 0.003, kd), o2 = osc('triangle', f0 * 4, t, t + kd * 1.8);
        o2.frequency.exponentialRampToValueAtTime(f1 * 4, t + kd); o2.connect(k); route(k, 0.05);
      },
      // a soft held note, gliding from f0 to f1, with an optional wobble
      glide(f0, f1, d, v = 0.12, at = 0, { type = 'sine', wob = 0, cut = 2400, send = 0.4 } = {}) {
        const t = now() + at, o = osc(type, f0, t, t + d * 1.5), f = ac.createBiquadFilter(), g = ac.createGain();
        o.frequency.exponentialRampToValueAtTime(f1, t + d); f.type = 'lowpass'; f.frequency.value = cut;
        if (wob) { const w = osc('sine', wob, t, t + d * 1.5), wg = ac.createGain(); wg.gain.value = f0 * 0.05; w.connect(wg); wg.connect(o.frequency); }
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.2); g.gain.setTargetAtTime(0, t + d * 0.55, d * 0.18);
        o.connect(f); f.connect(g); route(g, send);
      },
    };
  }

  // The sounds. r is the rig, k is how big the moment is (how far into a chain, or 0 to 1).
  const SOUNDS = {
    click: (r) => { r.pluck(note(7), 0.2, 0.1, 0, 0.1); r.thump(240, 150, 0.05, 0.2); },
    nope: (r) => { r.thump(170, 120, 0.12, 0.3); r.thump(140, 95, 0.16, 0.3, 0.11); },
    deal: (r) => { r.air(0.09, 2600, 5200, 0.22, 0, { rise: 0.15, send: 0.05 }); r.thump(300, 180, 0.04, 0.12, 0.05); },
    throw: (r) => r.air(0.16, 900, 3600, 0.3, 0, { rise: 0.4, send: 0.1 }),
    land: (r) => { r.thump(190, 84, 0.12, 0.45); r.air(0.05, 3500, 1800, 0.2, 0, { rise: 0.05, send: 0.05 }); },
    tense: (r) => { r.glide(note(0), note(3), 0.3, 0.1, 0, { type: 'triangle', cut: 1200 }); },
    pts: (r, k) => r.pluck(note(4 + Math.min(16, k)), 0.22, 0.22, 0, 0.25),
    mult: (r, k) => { r.pluck(note(4 + Math.min(16, k)), 0.24, 0.35, 0, 0.35); r.pluck(note(6 + Math.min(16, k)), 0.13, 0.3, 0.03, 0.35); r.thump(170, 110, 0.05, 0.16); },
    x: (r, k) => { r.thump(150, 42, 0.32, 0.7); [0, 2, 4].forEach((n) => r.pluck(note(4 + n + Math.min(14, k)), 0.15, 0.7, 0, 0.6)); r.air(0.35, 700, 4200, 0.25, 0, { rise: 0.1 }); },
    coin: (r) => { r.pluck(note(13), 0.16, 0.12, 0, 0.2); r.pluck(note(15), 0.16, 0.3, 0.06, 0.3); },
    wind: (r, k) => { r.air(0.42, 300, 3800, 0.3 + 0.2 * k, 0, { rise: 0.92 }); r.glide(note(2), note(9), 0.4, 0.08, 0, { type: 'triangle', cut: 1800 }); },
    tick: (r, k) => r.pluck(note(6 + Math.floor(k * 9)), 0.11, 0.06, 0, 0),
    slam: (r, k) => { r.thump(150, 34, 0.35 + 0.3 * k, 0.55 + 0.3 * k); r.air(0.5, 3200, 160, 0.3 + 0.35 * k, 0, { type: 'lowpass', rise: 0.02, q: 0.5 }); const m = Math.round(k * 5); for (let i = 0; i < 3 + m; i++) r.pluck(note(5 + i * 2), 0.13, 0.9, 0.03 + i * 0.045, 0.55); },
    one: (r) => { [7, 9, 10, 12].forEach((n, i) => r.pluck(note(n), 0.2, 0.5, i * 0.05, 0.5)); r.thump(140, 60, 0.2, 0.45); },
    bust: (r) => { r.air(0.7, 2400, 90, 0.7, 0, { type: 'lowpass', rise: 0.02, q: 0.5 }); r.thump(130, 34, 0.5, 0.75); [4, 2, 0].forEach((n, i) => r.pluck(note(n) * 0.5, 0.18, 0.6, 0.14 + i * 0.11, 0.4)); },
    saved: (r) => { r.thump(210, 60, 0.28, 0.6); [8, 11, 13].forEach((n) => r.pluck(note(n), 0.13, 0.7, 0, 0.6)); },
    clear: (r) => { [5, 7, 9, 10, 12].forEach((n, i) => r.pluck(note(n), 0.18, 0.6, i * 0.08, 0.5)); [10, 12, 14].forEach((n) => r.pluck(note(n), 0.13, 1.3, 0.44, 0.6)); r.thump(130, 55, 0.3, 0.4, 0.44); },
    buy: (r) => { [5, 7, 9, 12].forEach((n, i) => r.pluck(note(n), 0.17, 0.5, i * 0.055)); r.thump(150, 70, 0.18, 0.3); },
    snip: (r) => { r.air(0.05, 5200, 3000, 0.4, 0, { rise: 0.05, send: 0.05 }); r.air(0.05, 5600, 3000, 0.4, 0.1, { rise: 0.05, send: 0.05 }); },
    over: (r) => { r.air(1, 1800, 90, 0.5, 0, { type: 'lowpass', rise: 0.03, q: 0.5 }); [7, 5, 3, 0].forEach((n, i) => r.pluck(note(n) * 0.5, 0.2, 1, i * 0.18, 0.5)); },
  };
  // ---- the theme: 16 slow bars in the same key as the sounds, so they never clash. Built once into a buffer that loops ----
  const BEAT = 0.75, BARS = 16, LOOP = BEAT * 4 * BARS, TAIL = 4, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // each bar: bass note, chord, then the tune as [beat, note]
  const C = [36, [60, 64, 67, 74]], A = [33, [60, 64, 67, 69]], F = [41, [60, 64, 65, 69]], G = [43, [59, 62, 67, 69]], E = [40, [59, 62, 64, 67]], D = [38, [60, 62, 65, 69]];
  const SONG = [
    [C, [0, 76], [1.5, 79], [2, 74]], [A, [0, 72], [2, 69]], [F, [0, 69], [1.5, 72], [2, 76]], [G, [0, 74]],
    [C, [0, 76], [1.5, 79], [2, 74]], [A, [0, 72], [2, 76]], [F, [0, 81], [1.5, 79], [2, 76]], [G, [0, 74], [2, 67]],
    [F, [0, 81], [2, 76]], [G, [0, 79], [1.5, 74]], [E, [0, 76], [2, 74]], [A, [0, 72]],
    [D, [0, 74], [1.5, 77], [2, 81]], [F, [0, 79], [2, 76]], [G, [0, 74], [1.5, 72], [2, 74]], [G],
  ];
  function theme(done) {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!O) return;
    // bar by bar: a short piece with a few notes is far less work than the whole tune at once.
    // Each bar is added where it belongs, and what rings on past the end lands on the start, so the loop has no seam
    const sr = 24000, n = LOOP * sr, buf = ac.createBuffer(2, n, sr), len = (BEAT * 4 + TAIL) * sr;
    const bar = (i) => {
      if (i === BARS) { done(buf); return; }
      const oc = new O(2, len, sr), r = rig(oc, oc.destination), [[bass, chord], ...tune] = SONG[i], at = (b) => b * BEAT;
      chord.forEach((m) => r.glide(hz(m), hz(m), 3.1, 0.022, at(0), { type: 'triangle', cut: 900, send: 0.5 }));
      r.glide(hz(bass + 12), hz(bass + 12), 1.5, 0.11, at(0), { type: 'triangle', cut: 420, send: 0 }); r.glide(hz(bass + 12), hz(bass + 12), 0.8, 0.07, at(2.5), { type: 'triangle', cut: 420, send: 0 });
      [0, 2, 1, 3].forEach((c, k) => r.pluck(hz(chord[c]), 0.035, 0.5, at(k + 0.5), 0.5));
      tune.forEach(([b, m]) => r.pluck(hz(m), 0.085, 1.1, at(b), 0.6));
      [1, 3].forEach((b) => r.air(0.07, 5200, 4200, 0.03, at(b), { rise: 0.2, send: 0.1 }));
      oc.oncomplete = (e) => {
        const from = i * BEAT * 4 * sr;
        for (let c = 0; c < 2; c++) { const a = e.renderedBuffer.getChannelData(c), b = buf.getChannelData(c); for (let k = 0, q = from; k < len; k++) { b[q] += a[k]; if (++q === n) q = 0; } }
        setTimeout(() => bar(i + 1), 30);
      };
      oc.startRendering();
    };
    bar(0);
  }

  // Which vibration goes with each sound: the names in ios/OrbitHop/Haptics.swift. No entry: sound only.
  const FEEL = { click: 'tap', nope: 'nope', land: 'land', pts: 'tap', mult: 'soft', x: 'hit', coin: 'gem', slam: 'launch', one: 'win', bust: 'crash', saved: 'hit', clear: 'win', buy: 'win', snip: 'soft', over: 'rumble' };
  const FORCE = { pts: (k) => 0.4 + Math.min(0.6, k / 20), mult: (k) => 0.5 + Math.min(0.5, k / 16), slam: (k) => 0.6 + 0.4 * k };
  const PULSE = { tap: 8, soft: 12, land: 16, launch: 35, gem: 12, rumble: 40, hit: 45, crash: 90, nope: [15, 50, 15], win: [15, 50, 20, 50, 30] };

  // ---- settings, volume and the audio context ----
  const KEY = 'overcharm-settings', settings = { volume: 0.8, music: 0.5, haptics: true };
  try { const old = JSON.parse(localStorage.getItem(KEY)) || {}; if (old.volume === 0 && old.music == null) old.music = 0; Object.assign(settings, old); }   // whoever had the sound off gets no music either
  catch (e) { /* storage may be off */ }
  let ac = null, master = null, voices = null, band = null, tune = null, src = null, wanted = false, making = false, began = 0, tries = 0;
  // starts or stops the theme to match the setting. Only games that call Sfx.music() have one
  function music() {
    if (!wanted || !ac) return;
    if (!settings.music) { if (src) { src.stop(); src.disconnect(); src = null; began = 0; } return; }
    if (!tune) { if (!making) { making = true; theme((b) => { tune = b; music(); }); } return; }
    if (!src) { src = ac.createBufferSource(); src.buffer = tune; src.loop = true; src.connect(band); band.gain.setValueAtTime(0, ac.currentTime); src.start(0, began); began = ac.currentTime - began; band.gain.setTargetAtTime(Math.pow(settings.music, 1.6), ac.currentTime, 0.8); }
    else band.gain.setTargetAtTime(Math.pow(settings.music, 1.6), ac.currentTime, 0.05);
  }
  // iPhones count web sound as background sound, which the silent switch turns off and other sounds can cut. "playback" is for
  // apps where the sound matters: it always plays. It also pauses other apps' music, so with both sliders at 0 it's given up
  function session() { try { if (navigator.audioSession) navigator.audioSession.type = settings.volume || settings.music ? 'playback' : 'ambient'; } catch (e) { /* older iOS */ } }
  const level = () => { session(); if (master) master.gain.value = Math.pow(settings.volume, 1.6); music(); };
  function save() { level(); try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* storage may be off */ } }
  function unlock() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; session();
      ac = new C(); master = ac.createGain(); master.connect(ac.destination); band = ac.createGain(); band.connect(ac.destination); voices = rig(ac, master); level();
    }
    if (ac.state !== 'running') wake();   // a phone call can leave it 'interrupted'
  }
  // iOS can hand back a dead context after another app was in front: it says it runs but stays silent. So a fresh one is made
  // on every return, and the theme goes on where it was
  function renew() {
    const old = ac; if (src) { began = (((old.currentTime - began) % LOOP) + LOOP) % LOOP; src.disconnect(); src = null; }
    ac = null; try { old.close().catch(() => {}); } catch (e) { /* already closed */ }
    unlock();
  }
  // resumes, and starts over if the clock still doesn't move
  let waking = 0;
  function wake() {
    if (!ac || document.hidden) return; const mine = ac, t = ac.currentTime; ac.resume().catch(() => {}); clearTimeout(waking);
    waking = setTimeout(() => { if (ac !== mine || document.hidden) return; if (mine.state === 'running' && mine.currentTime > t) { tries = 0; return; } if (tries < 4) { tries++; renew(); } }, 500);
  }
  for (const e of ['pointerdown', 'touchend', 'click']) window.addEventListener(e, () => { tries = 0; unlock(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else { tries = 0; renew(); wake(); } });   // no music once the app is left

  function buzz(name, force = 1) {
    if (!settings.haptics) return;
    const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.haptic;
    if (native) { try { native.postMessage({ name, force }); } catch (e) { /* ignore */ } return; }
    if (navigator.vibrate) { try { navigator.vibrate(PULSE[name] || 12); } catch (e) { /* ignore */ } }
  }
  const play = (name, k = 1) => { if (voices && settings.volume > 0) SOUNDS[name](voices, k); };
  const cue = (name, k = 1) => { play(name, k); if (FEEL[name]) buzz(FEEL[name], FORCE[name] ? FORCE[name](k) : 1); };
  window.Sfx = { cue, play, buzz, rig, SOUNDS, settings, save, level, wake, theme: (done) => { unlock(); theme(done); }, music: () => { wanted = true; music(); } };
})();
