// Orbit Hop's sound effects, theme tune and vibration. Everything is synthesized: no audio files.
// Sfx.cue('launch') plays a moment's sound together with its vibration.
//
// One plucked string, a wooden knock and a puff of air make every sound. They're dry, low and short on purpose:
// no bells, no big reverb, no run of notes where one will do. (Clatter is the game with the bells.)
// Every note comes from one scale, the theme's, so sounds that overlap still fit together.
(function () {
  'use strict';
  // D major pentatonic, from the D below middle C up. Whole numbers are steps on the scale.
  const STEPS = [0, 2, 4, 7, 9];
  const note = (i) => 146.83 * Math.pow(2, (STEPS[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12);

  // A plucked string (Karplus-Strong): a soft burst of noise goes round and round a loop one wave long, losing its
  // top a little each time, the way a real string does. Made once for each pitch and length, then kept.
  const strings = {};
  function string(ac, f, d) {
    const sr = ac.sampleRate, N = Math.max(8, Math.round(sr / f - 0.5)), key = sr + '/' + N + '/' + d;
    if (strings[key]) return strings[key];
    const n = Math.floor(sr * Math.min(3, d * 1.25)), b = ac.createBuffer(1, n, sr), y = b.getChannelData(0), pick = Math.max(1, Math.round(N * 0.28));
    let seed = 7, lp = 0, mean = 0, top = 0;
    const burst = new Float32Array(N);
    for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) { if (!r) { seed = (seed * 16807) % 2147483647; burst[i] = seed / 1073741824 - 1; } lp += (burst[i] - lp) * 0.3; if (r) burst[i] = lp; }
    for (let i = 0; i < N; i++) mean += burst[i] / N;
    for (let i = 0; i < N; i++) y[i] = (burst[i] - burst[(i + N - pick) % N]) * 0.5 + (burst[i] - mean) * 0.5;
    const keep = Math.pow(10, -3 * N / sr / d);   // silent after d seconds
    for (let i = N; i < n; i++) y[i] = keep * 0.5 * (y[i - N] + (i > N ? y[i - N - 1] : 0));
    for (let i = 0; i < n; i++) { y[i] *= Math.min(1, i / (sr * 0.001)) * Math.min(1, (n - i) / (sr * 0.03)); top = Math.max(top, Math.abs(y[i])); }
    for (let i = 0; i < n; i++) y[i] /= top;
    return (strings[key] = { b, rate: f * (N + 0.5) / sr });
  }

  // Builds the voices on an audio context. `out` is where the sound goes.
  function rig(ac, out) {
    const sr = ac.sampleRate, rnd = (n) => { const b = ac.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; };
    const hiss = rnd(sr * 2);
    // everything goes through a limiter, so a busy moment never crackles
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.12;
    lim.connect(out);
    // the string's wooden body: a little warmth, and no fizz
    const body = ac.createBiquadFilter(), soft = ac.createBiquadFilter();
    body.type = 'peaking'; body.frequency.value = 260; body.Q.value = 0.8; body.gain.value = 4;
    soft.type = 'lowpass'; soft.frequency.value = 2200; soft.Q.value = 0.3; body.connect(soft); soft.connect(lim);

    // volume shape: quick smooth rise, then a natural fade
    function env(t, v, a, d) {
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
      g.gain.setTargetAtTime(0, t + a, d / 4); return g;
    }
    function osc(type, f, t, end) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end); return o; }

    const now = () => ac.currentTime + 0.005;
    return {
      now,
      // the plucked string. bend slides it to another pitch, as a multiple
      pluck(f, v = 0.3, d = 0.8, at = 0, bend = 1) {
        const t = now() + at, w = string(ac, f, d), s = ac.createBufferSource(), g = ac.createGain();
        s.buffer = w.b; s.playbackRate.setValueAtTime(w.rate, t); if (bend !== 1) s.playbackRate.exponentialRampToValueAtTime(w.rate * bend, t + d * 0.45);
        g.gain.value = v; s.connect(g); g.connect(body); s.start(t);
      },
      // a puff of air: noise through a filter that sweeps from f0 to f1
      air(d, f0, f1, v = 0.2, at = 0, rise = 0.1) {
        const t = now() + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = hiss; s.loop = true; f.type = 'lowpass'; f.Q.value = 0.4;
        f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * rise); g.gain.setTargetAtTime(0, t + d * rise, d * (1 - rise) / 3.5);
        s.connect(f); f.connect(g); g.connect(lim); s.start(t, Math.random() * 1.5); s.stop(t + d * 1.5);
      },
      // a knock on wood: a short tone that drops a little, and the tap itself
      knock(f, v = 0.3, d = 0.09, at = 0) {
        const t = now() + at;
        [[1, 1, 1], [2.76, 0.3, 0.45]].forEach(([m, k, l]) => {
          const g = env(t, v * k, 0.002, d * l), o = osc('sine', f * m * 1.25, t, t + d * 2); o.frequency.exponentialRampToValueAtTime(f * m, t + 0.03); o.connect(g); g.connect(lim);
        });
        const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = env(t, v * 0.5, 0.001, 0.02);
        s.buffer = hiss; b.type = 'bandpass'; b.frequency.value = f * 5; b.Q.value = 0.8; s.connect(b); b.connect(g); g.connect(lim); s.start(t, Math.random()); s.stop(t + 0.06);
      },
    };
  }

  // The sounds. r is the rig, k is how big the moment is (the combo, planets skipped...).
  let gemRun = 0, gemAt = 0;
  const SOUNDS = {
    // menus
    click: (r) => r.knock(420, 0.5, 0.07),
    pick: (r) => r.knock(560, 0.45, 0.07),
    nope: (r) => { r.knock(190, 0.24, 0.08); r.knock(170, 0.24, 0.09, 0.1); },
    buy: (r) => { r.knock(300, 0.22, 0.07); r.pluck(note(5), 0.34, 0.9, 0.03); r.pluck(note(8), 0.3, 1.1, 0.13); },
    claim: (r) => { r.pluck(note(7), 0.3, 0.7); r.pluck(note(10), 0.28, 1, 0.09); },
    achieve: (r) => { r.pluck(note(5), 0.22, 1.2, 0.05); r.pluck(note(9), 0.22, 1.2, 0.05); },
    // the launch pad
    ignite: (r) => { r.air(0.7, 160, 420, 0.55, 0, 0.7); r.knock(110, 0.3, 0.15); },
    liftoff: (r) => { r.air(1.1, 900, 130, 0.75, 0, 0.06); r.knock(95, 0.5, 0.3); },
    // flying
    launch: (r) => { r.air(0.22, 1500, 380, 0.6, 0, 0.08); r.knock(150, 0.45, 0.1); },
    land: (r, k) => { r.knock(210, 0.32, 0.08); r.pluck(note(3 + Math.min(12, k - 1)), 0.55, 0.9); },   // the string climbs the scale with your combo
    back: (r) => { r.knock(180, 0.26, 0.08); r.pluck(note(2), 0.2, 0.3); },
    skip: (r, k) => { r.knock(130, 0.4, 0.14); r.pluck(note(5), 0.34, 1, 0.02); r.pluck(note(8 + Math.min(3, k)), 0.34, 1.2, 0.1); },
    heat: (r, k) => { r.pluck(note(Math.min(5, k)), 0.26, 1.2, 0.05); r.pluck(note(3 + Math.min(5, k)), 0.2, 1.2, 0.05); },
    cool: (r) => r.pluck(note(4), 0.28, 0.7, 0.08, 0.75),
    gem: (r) => {   // crystals picked up in a row climb
      const t = r.now(); gemRun = t - gemAt < 2.5 ? Math.min(6, gemRun + 1) : 0; gemAt = t;
      r.pluck(note(10 + gemRun), 0.42, 0.9);
    },
    // power-ups
    boost: (r) => { r.air(0.6, 1900, 260, 0.6, 0, 0.06); r.knock(105, 0.45, 0.2); },
    magnet: (r) => r.pluck(note(3), 0.36, 0.9, 0, 1.5),
    shield: (r) => { r.knock(260, 0.26, 0.1); r.pluck(note(3), 0.3, 1, 0.02); },
    o2: (r) => { r.air(0.45, 2600, 1100, 0.2, 0, 0.15); r.pluck(note(7), 0.24, 0.6, 0.06); },
    warp: (r) => r.pluck(note(8), 0.36, 1.1, 0, 0.5),
    // trouble
    saved: (r) => { r.knock(160, 0.5, 0.12); r.knock(240, 0.3, 0.1, 0.07); r.pluck(note(5), 0.3, 0.8, 0.07); },
    collapse: (r) => { r.air(0.8, 900, 90, 0.8, 0, 0.03); r.knock(85, 0.5, 0.3); },
    die: (r) => { r.air(0.7, 1300, 90, 0.8, 0, 0.02); r.knock(80, 0.6, 0.35); r.pluck(note(0), 0.4, 1.6, 0.3, 0.84); },
    // after the flight
    tick: (r, k) => r.knock(380 + 260 * k, 0.26, 0.04),
    best: (r) => { r.pluck(note(5), 0.34, 1.2); r.pluck(note(8), 0.32, 1.2, 0.16); r.pluck(note(10), 0.34, 1.8, 0.32); },
    revive: (r) => { r.air(0.5, 300, 1300, 0.25, 0, 0.7); r.pluck(note(3), 0.32, 1, 0.1); r.pluck(note(5), 0.32, 1.2, 0.24); },
  };

  // ---- the theme: the string on its own, picked slowly, with room to breathe. Built once into a buffer that loops ----
  const BEAT = 0.82, BARS = 16, BAR = BEAT * 4, LOOP = BAR * BARS, TAIL = 3, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // each bar: [beat, note]
  const SONG = [
    [[0, 50], [1, 57], [2.5, 66]], [[0, 50], [1, 57], [2, 64]], [[0, 55], [1, 59], [2.5, 66]], [[0, 55], [1, 62]],
    [[0, 50], [1, 57], [2.5, 66], [3, 69]], [[0, 50], [1, 57], [2, 64]], [[0, 52], [1, 59], [2.5, 67], [3, 66]], [[0, 45], [1, 57], [2, 64]],
    [[0, 47], [1, 54], [2, 66], [3, 69]], [[0, 47], [1, 54], [2.5, 64]], [[0, 55], [1, 59], [2, 62], [3, 66]], [[0, 55], [1, 59], [2.5, 64]],
    [[0, 52], [1, 59], [2, 67], [3.5, 66]], [[0, 45], [1, 57], [2.5, 64]], [[0, 50], [1, 57], [2, 62]], [[0, 50]],
  ];
  // Bar by bar, so the phone never stalls. What rings on past the end lands on the start, so the loop has no seam
  function theme(ac, done) {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!O) return;
    const sr = 24000, n = Math.round(LOOP * sr), buf = ac.createBuffer(2, n, sr), len = Math.round((BAR + TAIL) * sr);
    const bar = (i) => {
      if (i === BARS) { done(buf); return; }
      const oc = new O(2, len, sr), r = rig(oc, oc.destination);
      // a hand is never exactly on the beat, or equally hard twice
      SONG[i].forEach(([b, m], k) => { const h = Math.sin(i * 12.9 + k * 78.2); r.pluck(hz(m), (k ? 0.3 : 0.34) + 0.04 * h, 3.2, 0.02 + b * BEAT + 0.012 * h); });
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
