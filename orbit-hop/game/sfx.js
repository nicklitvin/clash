// Orbit Hop's sound effects, theme tune and vibration. Everything is synthesized: no audio files.
// Sfx.cue('launch') plays a moment's sound together with its vibration.
//
// Three voices make every sound: a glassy pluck (notes), a filtered rush of air (movement) and a soft low
// thump (weight). They share a small reverb, and every note comes from one scale, so sounds that overlap
// still fit together.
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

  // The sounds. r is the rig, k is how big the moment is (the combo, planets skipped...).
  let gemRun = 0, gemAt = 0;
  const SOUNDS = {
    // menus
    click: (r) => { r.pluck(note(7), 0.22, 0.1, 0, 0.1); r.thump(240, 150, 0.05, 0.2); },
    pick: (r) => r.pluck(note(9), 0.24, 0.14, 0, 0.15),
    nope: (r) => { r.thump(170, 120, 0.12, 0.3); r.thump(140, 95, 0.16, 0.3, 0.11); },
    buy: (r) => { [5, 7, 9, 12].forEach((n, i) => r.pluck(note(n), 0.17, 0.5, i * 0.055)); r.thump(150, 70, 0.18, 0.3); },
    claim: (r) => { [7, 9, 10, 12, 14].forEach((n, i) => r.pluck(note(n), 0.14, 0.5, i * 0.05, 0.5)); },
    achieve: (r) => { r.pluck(note(9), 0.13, 0.5, 0.05, 0.5); r.pluck(note(12), 0.15, 0.8, 0.16, 0.5); },
    // the launch pad
    ignite: (r) => { r.air(0.75, 90, 420, 0.5, 0, { type: 'lowpass', rise: 0.7, q: 0.5 }); r.thump(70, 48, 0.4, 0.35); },
    liftoff: (r) => { r.air(1.1, 300, 2200, 0.32, 0, { rise: 0.2, q: 0.6 }); r.air(0.9, 420, 90, 0.5, 0, { type: 'lowpass', rise: 0.08, q: 0.5 }); r.thump(120, 42, 0.5, 0.55); },
    // flying
    launch: (r) => { r.air(0.32, 500, 2800, 0.5, 0, { rise: 0.18 }); r.thump(190, 62, 0.16, 0.5); },
    land: (r, k) => {   // the note climbs the scale with your combo
      const n = 3 + Math.min(12, k - 1);
      r.thump(165, 82, 0.13, 0.38); r.pluck(note(n), 0.28, 0.45); if (k > 1) r.pluck(note(n + 2), 0.17, 0.5, 0.065);
    },
    back: (r) => { r.thump(140, 80, 0.12, 0.34); r.pluck(note(2), 0.16, 0.25); },
    skip: (r, k) => { for (let i = 0; i < 3 + k; i++) r.pluck(note(6 + i * 2), 0.16, 0.7, 0.09 + i * 0.065, 0.55); r.air(0.55, 900, 5200, 0.12, 0.04, { rise: 0.5, send: 0.5 }); r.thump(130, 50, 0.3, 0.45); },
    heat: (r, k) => { [0, 2, 4].forEach((n) => r.glide(note(n + Math.min(5, k)) * 0.995, note(n + Math.min(5, k)), 0.7, 0.07, 0.06, { type: 'triangle', cut: 1800 })); },
    cool: (r) => { r.pluck(note(4), 0.18, 0.3, 0.1); r.pluck(note(1), 0.2, 0.5, 0.22); },
    gem: (r) => {   // crystals picked up in a row climb
      const t = r.now(); gemRun = t - gemAt < 2.5 ? Math.min(6, gemRun + 1) : 0; gemAt = t;
      r.pluck(note(12 + gemRun), 0.18, 0.35, 0, 0.5); r.pluck(note(14 + gemRun), 0.15, 0.6, 0.055, 0.6);
    },
    // power-ups
    boost: (r) => { r.air(0.8, 350, 3000, 0.42, 0, { rise: 0.12, q: 0.7 }); r.thump(150, 45, 0.4, 0.55); r.glide(130, 300, 0.5, 0.1, 0, { type: 'triangle', cut: 900 }); },
    magnet: (r) => r.glide(note(3), note(8), 0.55, 0.16, 0, { wob: 11 }),
    shield: (r) => { [5, 7, 9].forEach((n, i) => r.glide(note(n) * 0.98, note(n), 0.6, 0.09, i * 0.04)); r.air(0.5, 1200, 4200, 0.07, 0, { rise: 0.5 }); },
    o2: (r) => { r.air(0.6, 2200, 5200, 0.2, 0, { rise: 0.12, q: 0.7 }); r.pluck(note(8), 0.12, 0.5, 0.08); r.pluck(note(10), 0.12, 0.6, 0.17); },
    warp: (r) => { r.glide(note(10), note(0), 0.9, 0.17, 0, { wob: 5 }); r.air(0.9, 2400, 260, 0.13, 0, { rise: 0.1 }); },
    // trouble
    saved: (r) => { r.thump(210, 60, 0.28, 0.6); [8, 11, 13].forEach((n) => r.pluck(note(n) * 1.01, 0.12, 0.7, 0, 0.6)); r.air(0.3, 3200, 700, 0.2, 0, { rise: 0.04 }); },
    collapse: (r) => { r.air(1, 1400, 80, 0.7, 0, { type: 'lowpass', rise: 0.03, q: 0.5 }); r.thump(110, 34, 0.6, 0.7); },
    die: (r) => { r.air(1.1, 2600, 90, 0.75, 0, { type: 'lowpass', rise: 0.02, q: 0.5 }); r.thump(140, 32, 0.8, 0.85); [5, 3, 1].forEach((n, i) => r.pluck(note(n) * 0.5, 0.16, 0.9, 0.28 + i * 0.16, 0.5)); },
    // after the flight
    tick: (r, k) => r.pluck(note(6 + Math.floor(k * 8)), 0.13, 0.06, 0, 0),
    best: (r) => { [5, 7, 9, 10].forEach((n, i) => r.pluck(note(n), 0.18, 0.6, i * 0.1, 0.5)); [10, 12, 14].forEach((n) => r.pluck(note(n), 0.13, 1.3, 0.42, 0.6)); r.thump(130, 55, 0.3, 0.4, 0.42); },
    revive: (r) => { r.air(0.7, 400, 3600, 0.22, 0, { rise: 0.6 }); [3, 5, 7, 10].forEach((n, i) => r.pluck(note(n), 0.17, 0.7, i * 0.09, 0.5)); r.thump(120, 55, 0.3, 0.4); },
  };

  // ---- the theme: 16 floating bars in the same key as the sounds, so they never clash. Built once into a buffer that loops ----
  const BEAT = 0.6, BARS = 16, BAR = BEAT * 4, LOOP = BAR * BARS, TAIL = 3, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // each bar: bass note, the arpeggio's four notes, then the tune as [beat, note]
  const Am = [45, [57, 60, 64, 67]], F = [41, [57, 60, 65, 67]], C = [48, [55, 60, 64, 67]], G = [43, [55, 59, 62, 67]];
  const SONG = [
    [...Am, [0, 76], [3, 74]], [...F, [0, 72]], [...C, [0, 79], [2, 76]], [...G, [0, 74]],
    [...Am, [0, 76], [3, 79]], [...F, [0, 81]], [...C, [0, 79], [2, 76]], [...G, [0, 74], [2, 71]],
    [...F, [0, 72], [1.5, 76], [3, 79]], [...G, [0, 79], [2, 74]], [...Am, [0, 76], [1.5, 79], [3, 81]], [...C, [0, 84], [2, 79]],
    [...F, [0, 81], [2, 76]], [...G, [0, 74], [2, 79]], [...Am, [0, 76]], [...G],
  ];
  // Bar by bar, so the phone never stalls. What rings on past the end lands on the start, so the loop has no seam
  function theme(ac, done) {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!O) return;
    const sr = 24000, n = Math.round(LOOP * sr), buf = ac.createBuffer(2, n, sr), len = Math.round((BAR + TAIL) * sr);
    const bar = (i) => {
      if (i === BARS) { done(buf); return; }
      const oc = new O(2, len, sr), r = rig(oc, oc.destination), [bass, arp, ...tune] = SONG[i], at = (b) => b * BEAT;
      arp.slice(0, 3).forEach((m) => r.glide(hz(m), hz(m), BAR, 0.024, 0, { type: 'triangle', cut: 800, send: 0.6 }));
      [0, 1.5, 2.5].forEach((b) => r.glide(hz(bass), hz(bass), 0.55, 0.1, at(b), { type: 'triangle', cut: 520, send: 0 }));
      [0, 1, 2, 3, 2, 1, 2, 3].forEach((a, k) => r.pluck(hz(arp[a] + 12), k % 4 ? 0.026 : 0.038, 0.4, at(k * 0.5), 0.6));
      tune.forEach(([b, m]) => r.pluck(hz(m), 0.09, 1.3, at(b), 0.7));
      oc.oncomplete = (e) => {
        const from = Math.round(i * BAR * sr);
        for (let c = 0; c < 2; c++) { const a = e.renderedBuffer.getChannelData(c), b = buf.getChannelData(c); for (let k = 0, q = from; k < len; k++) { b[q] += a[k]; if (++q === n) q = 0; } }
        setTimeout(() => bar(i + 1), 30);
      };
      oc.startRendering();
    };
    bar(0);
  }
  // starts, stops or fades the theme to match the Music slider, and carries on where it was after an ad or another app
  let tune = null, making = false, src = null, srcAc = null, began = 0;
  function music() {
    const a = Arcade.band, vol = Arcade.settings.music;
    if (!a) return;
    if (src && srcAc !== a.ac) { began = (((srcAc.currentTime - began) % LOOP) + LOOP) % LOOP; src.disconnect(); src = null; }
    if (!vol) { if (src) { src.stop(); src.disconnect(); src = null; began = 0; } return; }
    if (!tune) { if (!making) { making = true; theme(a.ac, (b) => { tune = b; music(); }); } return; }
    if (src) { a.band.gain.setTargetAtTime(Math.pow(vol, 1.6), a.ac.currentTime, 0.05); return; }
    srcAc = a.ac; src = srcAc.createBufferSource(); src.buffer = tune; src.loop = true; src.connect(a.band);
    a.band.gain.setValueAtTime(0, srcAc.currentTime); src.start(0, began); began = srcAc.currentTime - began;
    a.band.gain.setTargetAtTime(Math.pow(vol, 1.6), srcAc.currentTime, 0.8);
  }
  Arcade.onAudio = music;

  // Which vibration goes with each sound (ios/OrbitHop/Haptics.swift has the patterns). No entry: sound only.
  const FEEL = {
    click: 'tap', pick: 'tap', nope: 'nope', buy: 'win', claim: 'win', achieve: 'win', ignite: 'rumble', liftoff: 'liftoff',
    launch: 'launch', land: 'land', back: 'land', skip: 'skip', cool: 'soft', gem: 'gem',
    boost: 'boost', magnet: 'power', shield: 'power', o2: 'power', warp: 'power', saved: 'hit', collapse: 'hit', die: 'crash', best: 'win', revive: 'win',
  };
  // how strong, 0 to 1: landings hit harder as the combo grows, skips with every planet jumped
  const FORCE = { land: (k) => 0.55 + 0.45 * Math.min(1, (k - 1) / 9), skip: (k) => 0.7 + 0.1 * Math.min(3, k) };

  let mine = null, on = null;
  function play(name, k = 1) {
    const a = Arcade.audio();
    if (!a) return;
    if (on !== a.ac) { on = a.ac; mine = rig(a.ac, a.master); }
    SOUNDS[name](mine, k);
  }
  function cue(name, k = 1) {
    play(name, k);
    if (FEEL[name]) Arcade.buzz(FEEL[name], FORCE[name] ? FORCE[name](k) : 1);
  }
  window.Sfx = { cue, play, rig, SOUNDS, FEEL, theme, get playing() { return !!src; } };
})();
