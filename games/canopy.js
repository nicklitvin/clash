// Canopy Dash: an auto-runner. Kip the seed sprite runs on his own; tap to jump (hold to jump
// higher), and pick up new tricks world by world: gliding under a leaf, running up mossy walls,
// and dashing through crates. Each level has 100 glowberries along the best path and 3 hidden
// sun seeds. Levels are built and proven beatable in canopy-core.js; this file draws and plays them.
'use strict';
Arcade.enter('canopy');
const C = window.CanopyCore;
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1;
const satEl = document.createElement('div'), sabEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
sabEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden';
document.body.append(satEl, sabEl);
const safeTop = () => satEl.offsetHeight, safeBottom = () => sabEl.offsetHeight;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const TAU = Math.PI * 2;
const FONT = '"Exo 2", sans-serif';
const T = C.T;

// ---------------------------------------------------------------- save
const SAVE_KEY = 'canopy-save-v1';
function fresh() { return { lv: {}, open: 1, tips: {}, runs: 0, deaths: 0 }; }
let save = (() => { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.lv) return Object.assign(fresh(), s); } catch (e) { /* new game */ } return fresh(); })();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
const rec = (n) => save.lv[n] || { berries: 0, seeds: [false, false, false], leaf: false, time: 0 };
const totals = () => { let b = 0, s = 0, l = 0; for (const k in save.lv) { const r = save.lv[k]; b += r.berries; s += r.seeds.filter(Boolean).length; l += r.leaf ? 1 : 0; } return { b, s, l }; };

// ---------------------------------------------------------------- canvas
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
window.addEventListener('resize', resize);
function txt(s, x, y, size, col, weight = 800, align = 'center') {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillText(s, x, y + 1.5);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function ell(x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); }
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (c) => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
let btns = [];
function button(x, y, w, h, label, col, fn, opts = {}) {
  ctx.save(); if (opts.glow) { ctx.shadowColor = col; ctx.shadowBlur = 14 + 6 * Math.sin(clock * 5); }
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(col, 0.2)); g.addColorStop(1, shade(col, -0.14));
  ctx.fillStyle = g; rr(x, y, w, h, opts.r || 16); ctx.fill(); ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(x, y + h - 4, w, 4, 2); ctx.fill();
  txt(label, x + w / 2, y + h / 2 + (opts.size || 18) * 0.36, opts.size || 18, opts.ink || '#16240e', 800);
  btns.push({ x, y, w, h, fn });
}
let clock = 0, screen = 'map', menu = null;

// ---------------------------------------------------------------- art
// Kip: a round seed with a two-leaf sprout, stubby legs and big eyes. Drawn with feet at (0,0), facing right.
function drawKip(P, t, s = 1, g = ctx) {
  g.save(); g.scale(s, s);
  const run = P.ground && !P.dead, ph = t * 18;
  if (P.climb) { g.rotate(-Math.PI / 2); g.translate(17, 4); }
  if (P.dashT > 0) g.scale(1.25, 0.85);
  const squash = P.landT ? 1 - 0.18 * Math.max(0, 1 - (t - P.landT) * 8) : 1;
  g.scale(1 + (1 - squash) * 0.6, squash);
  // legs
  g.strokeStyle = '#7a4a1a'; g.lineWidth = 4.5; g.lineCap = 'round';
  const l1 = run || P.climb ? Math.sin(ph) * 7 : -4, l2 = run || P.climb ? -Math.sin(ph) * 7 : 4;
  g.beginPath(); g.moveTo(-4, -9); g.lineTo(-4 + l1, -1); g.moveTo(4, -9); g.lineTo(4 + l2, -1); g.stroke();
  g.fillStyle = '#5a3412'; ell2(g, -4 + l1 + 1.5, -1, 4, 2.4); ell2(g, 4 + l2 + 1.5, -1, 4, 2.4);
  // the leaf for gliding, held up overhead
  if (P.glide) {
    g.save(); g.translate(0, -42); g.rotate(Math.sin(t * 9) * 0.08);
    g.fillStyle = '#4fbf4a'; g.beginPath(); g.moveTo(-26, 6); g.quadraticCurveTo(0, -20, 26, 6); g.quadraticCurveTo(0, -2, -26, 6); g.fill();
    g.strokeStyle = '#2a8a2a'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-22, 4); g.quadraticCurveTo(0, -12, 22, 4); g.stroke();
    g.strokeStyle = '#5a3412'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -4); g.lineTo(2, 22); g.stroke();
    g.restore();
  }
  // body
  const gr = g.createRadialGradient(-4, -26, 2, 0, -19, 17); gr.addColorStop(0, '#ffe08a'); gr.addColorStop(1, '#e8962a');
  g.fillStyle = gr; ell2(g, 0, -19, 13.5, 14.5);
  g.fillStyle = 'rgba(160,80,10,.35)'; ell2(g, -2, -10, 8, 3);
  // sprout
  const sw = Math.sin(t * 7) * (run ? 0.25 : 0.1);
  g.save(); g.translate(0, -33); g.rotate(-0.15 + sw);
  g.strokeStyle = '#3a8a2a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(-1, -7); g.stroke();
  g.fillStyle = '#6fdc5a'; g.beginPath(); g.ellipse(-6, -9, 7, 3.6, -0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(5, -10, 6, 3.2, 0.6, 0, TAU); g.fill();
  g.restore();
  // arms
  g.strokeStyle = '#c87a20'; g.lineWidth = 3.5;
  const arm = P.glide ? -16 : P.dashT > 0 ? 0 : Math.sin(ph + 1) * 4;
  g.beginPath(); g.moveTo(-10, -18); g.lineTo(-15, -12 + arm * (P.glide ? 1.3 : 0.5)); g.moveTo(10, -18); g.lineTo(P.dashT > 0 ? 20 : 15, P.glide ? -32 : -12 - arm * 0.5); g.stroke();
  // face
  const blink = Math.sin(t * 1.7) > 0.985 ? 0.15 : 1;
  g.fillStyle = '#fff'; ell2(g, 4, -22, 4.6, 5.4 * blink); ell2(g, 11, -22, 3.8, 5 * blink);
  g.fillStyle = '#1a1206'; ell2(g, 5.5, -21.5, 2.3, 2.8 * blink); ell2(g, 12, -21.5, 2, 2.6 * blink);
  g.fillStyle = '#fff'; ell2(g, 6.3, -23, 0.9, 0.9);
  g.fillStyle = 'rgba(255,110,80,.5)'; ell2(g, 2, -14, 3, 1.8);
  g.strokeStyle = '#6a2a0a'; g.lineWidth = 1.6; g.beginPath();
  if (P.dead) { g.arc(8, -12, 3, Math.PI + 0.3, -0.3); } else g.arc(8, -15, 3, 0.2, Math.PI - 0.6);
  g.stroke();
  g.restore();
}
function ell2(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); g.fill(); }
function berry(x, y, t, s = 1) {
  const b = Math.sin(t * 3 + x * 0.05) * 2;
  ctx.fillStyle = 'rgba(255,140,60,.25)'; ell(x, y + b, 11 * s, 11 * s); ctx.fill();
  const g = ctx.createRadialGradient(x - 2, y + b - 2, 1, x, y + b, 7 * s); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#ff9a3a'); g.addColorStop(1, '#e0452a');
  ctx.fillStyle = g; ell(x, y + b, 6.5 * s, 6.5 * s); ctx.fill();
  ctx.fillStyle = '#4fbf4a'; ell(x + 3 * s, y + b - 7 * s, 3.5 * s, 1.8 * s, -0.6); ctx.fill();
}
function seed(x, y, t, got) {
  const b = Math.sin(t * 2.4 + x) * 3;
  ctx.save(); ctx.translate(x, y + b); ctx.scale(1.5, 1.5);
  if (!got) { ctx.save(); ctx.rotate(t * 0.8); ctx.fillStyle = 'rgba(255,220,90,.35)'; for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(0, -24); ctx.lineTo(3, 0); ctx.fill(); } ctx.restore(); }
  ctx.globalAlpha = got ? 0.35 : 1;
  const g = ctx.createRadialGradient(-3, -4, 1, 0, 0, 12); g.addColorStop(0, '#fffbe0'); g.addColorStop(1, '#f0b020');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -13); ctx.quadraticCurveTo(11, -2, 0, 12); ctx.quadraticCurveTo(-11, -2, 0, -13); ctx.fill();
  ctx.strokeStyle = '#b07a10'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 8); ctx.stroke();
  ctx.restore();
}
function thorns(h, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  if (h.dir === 'up' || h.dir === 'down') {
    const n = Math.max(1, Math.round(h.w / 13)), w = h.w / n;
    for (let i = 0; i < n; i++) {
      const x = h.x + i * w;
      if (h.dir === 'up') { ctx.moveTo(x, h.y + h.h); ctx.lineTo(x + w / 2, h.y - 2); ctx.lineTo(x + w, h.y + h.h); }
      else { ctx.moveTo(x, h.y); ctx.lineTo(x + w / 2, h.y + h.h + 2); ctx.lineTo(x + w, h.y); }
    }
  } else {
    const n = Math.max(1, Math.round(h.h / 13)), w = h.h / n;
    for (let i = 0; i < n; i++) { const y = h.y + i * w; ctx.moveTo(h.x + h.w, y); ctx.lineTo(h.x - 4, y + w / 2); ctx.lineTo(h.x + h.w, y + w); }
  }
  ctx.fill();
}
function beetle(q, t, wc) {
  const x = q.x + q.w / 2, y = q.y + q.h;
  ctx.strokeStyle = '#2a1a1a'; ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) { const k = Math.sin(t * 12 + i) * 3; ctx.beginPath(); ctx.moveTo(x + i * 7, y - 6); ctx.lineTo(x + i * 8 + k, y); ctx.stroke(); }
  ctx.fillStyle = wc ? '#5a3a9a' : '#3a6a2a'; ell(x, y - 11, 16, 11); ctx.fill();
  ctx.fillStyle = wc ? '#8a6ad0' : '#6aaa3a'; ell(x - 2, y - 14, 10, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y - 21); ctx.lineTo(x, y - 2); ctx.stroke();
  ctx.fillStyle = '#2a1a1a'; ell(x - 15, y - 8, 6, 5); ctx.fill();
  ctx.fillStyle = '#fff'; ell(x - 17, y - 10, 2.2, 2.2); ctx.fill(); ctx.fillStyle = '#e03020'; ell(x - 17.5, y - 10, 1.1, 1.1); ctx.fill();
}
function bat(q, t) {
  const x = q.x + q.w / 2, y = q.y + q.h / 2, f = Math.sin(t * 16);
  ctx.fillStyle = '#3a2a4a';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * 14, y - 10 - f * 8, x + s * 22, y - 2 - f * 10); ctx.quadraticCurveTo(x + s * 14, y + 2, x, y + 4); ctx.fill(); }
  ell(x, y, 8, 8); ctx.fill();
  ctx.fillStyle = '#ffdd55'; ell(x - 3, y - 1, 1.8, 1.8); ctx.fill(); ell(x + 3, y - 1, 1.8, 1.8); ctx.fill();
}

// ---------------------------------------------------------------- playing a level
let G = null;
const VIEW = 460;   // world pixels across the screen
function startLevel(n, retry) {
  const L = C.makeLevel(n), Wd = C.WORLDS[L.world];
  G = { L, Wd, P: C.newPlayer(L), cam: { x: 0, y: -200 }, acc: 0, hold: false, press: false, dash: false, state: 'intro', stT: 0, attempts: retry ? (G && G.L.n === n ? G.attempts + 1 : 1) : 1,
    fx: [], pops: [], shake: 0, result: null, resT: 0, prevGot: 0, prevSeeds: 0, lastGround: true, t0: performance.now() };
  snapCam();
  screen = 'play';
  save.runs++; persist();
  Arcade.track('canopy_level_start', { level: n, world: L.world + 1, attempt: G.attempts });
  // a card about the world's new trick, the first time you get there
  if (!save.tips[L.world] && L.n === L.world * C.PER_WORLD + 1) { save.tips[L.world] = 1; persist(); G.tip = Wd.tip; }
}
function snapCam() { const sc = W / VIEW; G.cam.x = G.P.x - VIEW * 0.27; G.cam.y = G.P.y - (H / sc) * 0.58; }
function restart() { const n = G.L.n, a = G.attempts; const L = G.L; G.P = C.newPlayer(L); G.state = 'intro'; G.stT = 0.35; G.attempts = a + 1; G.fx = []; G.pops = []; G.prevGot = 0; G.prevSeeds = 0; snapCam(); G.t0 = performance.now(); G.hold = false; Arcade.track('canopy_level_start', { level: n, world: L.world + 1, attempt: G.attempts }); }
function updatePlay(dt) {
  G.stT += dt;
  if (G.state === 'intro') { if (G.stT > (G.tip ? 1e9 : 0.9)) { G.state = 'run'; G.stT = 0; } }
  if (G.state === 'run') {
    G.acc += dt;
    const P = G.P;
    while (G.acc >= C.DT) {
      const wasGround = P.ground, wasDash = P.dashT > 0;
      C.step(G.L, P, { hold: G.hold, press: G.press, dash: G.dash }, C.DT);
      if (G.press && !P.ground) Arcade.tone(520, 0.08, 'triangle', 0.05, 760);
      G.press = false; G.dash = false;
      if (!wasGround && P.ground) { P.landT = clock; dust(P.x, P.y, 5); }
      if (!wasDash && P.dashT > 0) { Arcade.noise(0.2, 0.08, 1800); Arcade.tone(300, 0.15, 'sawtooth', 0.05, 700); }
      G.acc -= C.DT;
      if (P.dead || P.won) break;
    }
    // berries and seeds picked up this frame
    if (P.got.size > G.prevGot) { for (let i = G.prevGot; i < P.got.size; i++) Arcade.tone(880 + (P.got.size % 8) * 60, 0.05, 'sine', 0.04); for (const i of P.got) if (!G.pops.some((p) => p.i === i)) { const b = G.L.berries[i]; G.pops.push({ i, x: b.x, y: b.y, t: 0 }); } G.prevGot = P.got.size; }
    if (P.seeds.size > G.prevSeeds) { G.prevSeeds = P.seeds.size; Arcade.buzz('win'); [784, 988, 1319].forEach((f, i) => Arcade.tone(f, 0.12, 'triangle', 0.08, 0, i * 0.07)); burst(P.x, P.y - 18, ['#ffe07a', '#fff'], 22); }
    if (P.stompT && P.stompT > (G.lastStomp || 0)) { G.lastStomp = P.stompT; Arcade.tone(300, 0.1, 'square', 0.06, 600); burst(P.x, P.y, ['#6aaa3a', '#fff'], 10); }
    if (P.springT && P.springT > (G.lastSpring || 0)) { G.lastSpring = P.springT; Arcade.tone(260, 0.25, 'triangle', 0.08, 900); }
    if (P.dead) { G.state = 'dead'; G.stT = 0; G.shake = 8; Arcade.buzz('lose'); Arcade.noise(0.3, 0.1, 700); Arcade.tone(400, 0.35, 'triangle', 0.07, 120); burst(P.x, P.y - 18, ['#ffb04a', '#ffe08a', '#6fdc5a'], 26); save.deaths++; persist();
      Arcade.track('canopy_death', { level: G.L.n, cause: P.dead, at: Math.round((P.x / G.L.endX) * 100), attempt: G.attempts }); }
    if (P.won) win();
  }
  if (G.state === 'dead' && G.stT > 0.75) restart();
  if (G.state === 'won') { G.resT += dt; G.P.x += 120 * dt * Math.max(0, 1 - G.resT); }
  // camera: look ahead, follow up and down gently
  const sc = W / VIEW, vh = H / sc, P = G.P;
  const tx = P.x - VIEW * 0.27, ty = P.y - vh * (P.climb ? 0.68 : 0.58);
  G.cam.x = tx; G.cam.y += (ty - G.cam.y) * Math.min(1, dt * (P.climb || P.vy < -600 ? 6 : 3.5));
  for (const f of G.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 600 * dt; }
  G.fx = G.fx.filter((f) => f.t < f.life);
  for (const p of G.pops) p.t += dt;
  G.shake *= Math.pow(0.02, dt);
}
function dust(x, y, n) { for (let i = 0; i < n; i++) G.fx.push({ x: x + rand(-8, 8), y, vx: rand(-60, 20), vy: rand(-80, -20), t: 0, life: 0.4, col: 'rgba(240,230,210,.7)', r: rand(2, 4) }); }
function burst(x, y, cols, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = rand(60, 240); G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: rand(0.4, 0.9), col: cols[i % cols.length], r: rand(2, 4) }); } }
function win() {
  const P = G.P, n = G.L.n, r = rec(n), got = P.got.size, time = (performance.now() - G.t0) / 1000;
  const seeds = r.seeds.map((v, i) => v || P.seeds.has(i)), leaf = r.leaf || got === 100;
  const res = { got, newBest: got > r.berries, seeds: [0, 1, 2].map((i) => P.seeds.has(i)), oldSeeds: r.seeds.slice(), leaf: got === 100, newLeaf: got === 100 && !r.leaf, first: !save.lv[n] };
  save.lv[n] = { berries: Math.max(r.berries, got), seeds, leaf, time: r.time ? Math.min(r.time, time) : time };
  if (n + 1 > save.open && n < C.LEVELS) save.open = n + 1;
  persist();
  G.state = 'won'; G.result = res; G.resT = 0;
  Arcade.track('canopy_level_end', { level: n, world: G.L.world + 1, berries: got, seeds: P.seeds.size, attempts: G.attempts, time: Math.round(time), leaf: res.leaf, first: res.first });
  Arcade.buzz('win'); [523, 659, 784, 1047].forEach((f, i) => Arcade.tone(f, 0.16, 'triangle', 0.09, 0, i * 0.11));
}

// ---------------------------------------------------------------- drawing a level
function drawBackdrop(Wd, cam, sc) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, Wd.sky[0]); g.addColorStop(1, Wd.sky[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (G.L.world === 3) { for (let i = 0; i < 60; i++) { const x = ((i * 97.3 - cam.x * 0.05) % W + W) % W, y = (i * 53.7) % (H * 0.6); ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(clock * 2 + i)})`; ctx.fillRect(x, y, 1.6, 1.6); } }
  else { ctx.fillStyle = 'rgba(255,255,240,.85)'; ell(W * 0.78, H * 0.16, 34, 34); ctx.fill(); }
  // two layers of hills drifting slower than the ground
  for (const [k, a, amp, base] of [[0.15, 0.45, 70, 0.55], [0.35, 0.8, 50, 0.7]]) {
    ctx.fillStyle = shade(Wd.hill, -0.15 * (1 - a)); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.moveTo(0, H);
    const off = cam.x * k * sc, by = H * base - (cam.y * k * sc * 0.25);
    for (let x = 0; x <= W + 20; x += 20) { const wx = x + off; ctx.lineTo(x, by - amp * (0.5 + 0.5 * Math.sin(wx * 0.006 + k * 9)) - 20 * Math.sin(wx * 0.017)); }
    ctx.lineTo(W, H); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawLevel() {
  const L = G.L, Wd = G.Wd, sc = W / VIEW, cam = G.cam, t = clock;
  drawBackdrop(Wd, cam, sc);
  ctx.save();
  ctx.scale(sc, sc);
  if (G.shake > 0.3) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake));
  ctx.translate(-cam.x, -cam.y);
  const vx0 = cam.x - 60, vx1 = cam.x + VIEW + 60, vy0 = cam.y - 60, vy1 = cam.y + H / sc + 60;
  const vis = (o) => o.x + o.w > vx0 && o.x < vx1 && o.y < vy1 && o.y + (o.h || 0) > vy0;
  // wind
  for (const d of L.drafts) {
    if (!vis(d)) continue;
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(d.x, d.y, d.w, d.h);
    for (let i = 0; i < 9; i++) { const yy = d.y + ((i * 97 - t * 260) % d.h + d.h) % d.h, xx = d.x + d.w * (0.2 + 0.6 * ((i * 37) % 10) / 10) + Math.sin(t * 3 + i) * 8; ctx.fillStyle = 'rgba(140,220,120,.8)'; ell(xx, yy, 4, 2, t * 4 + i); ctx.fill(); }
  }
  // the ground, platforms, walls and crates
  for (const s of L.solids) {
    if (!vis(s) || G.P.gone.has(s.id)) continue;
    if (s.kind === 'ground') {
      const h = Math.min(s.h, vy1 - s.y);
      const g = ctx.createLinearGradient(0, s.y, 0, s.y + 300); g.addColorStop(0, Wd.ground); g.addColorStop(1, shade(Wd.ground, -0.45));
      ctx.fillStyle = g; rr(s.x, s.y, s.w, h, 8); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.12)'; for (let x = s.x + 14; x < s.x + s.w - 8; x += 34) { ell(x + ((x * 7) % 13), s.y + 30 + ((x * 3) % 40), 5, 3.5); ctx.fill(); }
      ctx.fillStyle = Wd.grass; rr(s.x - 2, s.y - 3, s.w + 4, 12, 6); ctx.fill();
      ctx.fillStyle = shade(Wd.grass, 0.25); for (let x = s.x + 4; x < s.x + s.w - 2; x += 9) { ctx.beginPath(); ctx.moveTo(x, s.y - 2); ctx.lineTo(x + 2, s.y - 8 - ((x * 13) % 5)); ctx.lineTo(x + 4, s.y - 2); ctx.fill(); }
    } else if (s.kind === 'plat') {
      ctx.fillStyle = '#8a5a2a'; rr(s.x, s.y, s.w, s.h, 8); ctx.fill(); ctx.fillStyle = '#a8763a'; rr(s.x + 3, s.y + 2, s.w - 6, 5, 3); ctx.fill();
      ctx.fillStyle = Wd.grass; for (let x = s.x + 6; x < s.x + s.w; x += 22) { ell(x, s.y, 7, 4, -0.3); ctx.fill(); }
    } else if (s.kind === 'wall') {
      const h = Math.min(s.h, vy1 - s.y);
      ctx.fillStyle = '#5a6a4a'; rr(s.x, s.y, s.w, h, 6); ctx.fill();
      ctx.fillStyle = '#4a8a3a'; rr(s.x - 4, s.y, 10, h, 4); ctx.fill();
      ctx.strokeStyle = '#3a7a2a'; ctx.lineWidth = 3;
      for (let y = s.y + 10; y < s.y + h; y += 46) { ctx.beginPath(); ctx.moveTo(s.x - 2, y); ctx.quadraticCurveTo(s.x + 14, y + 12, s.x + 4, y + 28); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,.25)'; for (let y = s.y + 30; y < Math.min(s.y + h, s.y + 400); y += 60) { ctx.beginPath(); ctx.moveTo(s.x + 16, y); ctx.lineTo(s.x + 24, y - 10); ctx.lineTo(s.x + 32, y); ctx.fill(); }
    } else if (s.kind === 'crate') {
      ctx.fillStyle = '#b07a3a'; rr(s.x + 1, s.y + 1, s.w - 2, s.h - 2, 4); ctx.fill();
      ctx.strokeStyle = '#6a4218'; ctx.lineWidth = 4; rr(s.x + 3, s.y + 3, s.w - 6, s.h - 6, 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s.x + 5, s.y + 5); ctx.lineTo(s.x + s.w - 5, s.y + s.h - 5); ctx.moveTo(s.x + s.w - 5, s.y + 5); ctx.lineTo(s.x + 5, s.y + s.h - 5); ctx.stroke();
    }
  }
  // springs
  for (const s of L.springs) {
    if (!vis({ ...s, y: s.y - 30, h: 30 })) continue;
    const k = G.P.springT && clock - (G.lastSpringClock || 0) < 0.2 ? 0.7 : 1;
    ctx.fillStyle = '#f0e0c0'; ctx.fillRect(s.x + 15, s.y - 14 * k, 10, 14 * k);
    ctx.fillStyle = '#e04a3a'; ell(s.x + 20, s.y - 14 * k, 22, 11 * k); ctx.fill();
    ctx.fillStyle = '#fff'; ell(s.x + 12, s.y - 17 * k, 3.5, 2.5); ctx.fill(); ell(s.x + 26, s.y - 19 * k, 3, 2.2); ctx.fill(); ell(s.x + 20, s.y - 11 * k, 2.6, 2); ctx.fill();
  }
  for (const h of L.hazards) if (vis(h)) thorns(h, L.world === 3 ? '#c050e0' : '#b0304a');
  for (const e of L.enemies) { if (G.P.gone.has(e.id)) continue; const q = C.enemyPos(e, G.P.t); if (!vis(q)) continue; if (e.kind === 'beetle') beetle(q, t, L.world === 3); else bat(q, t); }
  // berries and seeds
  for (let i = 0; i < L.berries.length; i++) { const b = L.berries[i]; if (G.P.got.has(i) || b.x < vx0 || b.x > vx1) continue; berry(b.x, b.y, t); }
  for (const p of G.pops) { if (p.t > 0.3) continue; const k = p.t / 0.3; ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffd07a'; ctx.lineWidth = 2; ell(p.x, p.y, 6 + k * 14, 6 + k * 14); ctx.stroke(); ctx.globalAlpha = 1; }
  G.pops = G.pops.filter((p) => p.t < 0.3);
  L.seeds.forEach((s, i) => { if (s.x > vx0 && s.x < vx1) seed(s.x, s.y, t, G.P.seeds.has(i)); });
  // the goal: a glowing flower arch
  const gx = L.goal.x, gy = L.goal.y;
  if (gx > vx0 - 100 && gx < vx1 + 100) {
    ctx.strokeStyle = '#7a4a1a'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(gx - 40, gy); ctx.quadraticCurveTo(gx, gy - 190, gx + 40, gy); ctx.stroke();
    for (let i = 0; i < 9; i++) { const k = i / 8, x = mix(gx - 40, gx + 40, k), y = gy - Math.sin(k * Math.PI) * 140; ctx.fillStyle = ['#ff7aa8', '#ffe07a', '#ffffff'][i % 3]; for (let p = 0; p < 5; p++) { ell(x + Math.cos(p * 1.26 + t) * 6, y + Math.sin(p * 1.26 + t) * 6, 5, 5); ctx.fill(); } ctx.fillStyle = '#ffb020'; ell(x, y, 3.5, 3.5); ctx.fill(); }
    ctx.fillStyle = `rgba(255,240,180,${0.25 + 0.1 * Math.sin(t * 3)})`; ell(gx, gy - 60, 34, 60); ctx.fill();
  }
  // Kip
  const P = G.P;
  if (!(G.state === 'dead' && G.stT > 0.08)) {
    ctx.save(); ctx.translate(P.x, P.y);
    if (P.dashT > 0) { ctx.fillStyle = 'rgba(255,220,140,.5)'; for (let i = 1; i < 4; i++) { ell(-i * 14, -18, 12 - i * 2, 10 - i * 2); ctx.fill(); } }
    drawKip(P, clock, 1);
    ctx.restore();
  }
  for (const f of G.fx) { ctx.globalAlpha = 1 - f.t / f.life; ctx.fillStyle = f.col; ell(f.x, f.y, f.r, f.r); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawHud();
}
function drawHud() {
  const L = G.L, P = G.P, ty = safeTop() + 14;
  // progress along the level
  const k = clamp((P.x - L.startX) / (L.endX - L.startX), 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(64, ty + 40, W - 80, 6, 3); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.85)'; rr(64, ty + 40, (W - 80) * k, 6, 3); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(64, ty, 118, 32, 16); ctx.fill();
  const sv = ctx.save(); berry(84, ty + 18, 0, 1.1); ctx.restore();
  txt(`${P.got.size}`, 100, ty + 23, 17, '#fff', 800, 'left'); txt('/100', 100 + String(P.got.size).length * 10 + 4, ty + 23, 12, 'rgba(255,255,255,.7)', 700, 'left');
  const old = rec(L.n).seeds;
  for (let i = 0; i < 3; i++) { const x = W - 86 + i * 26, y = ty + 16; ctx.globalAlpha = P.seeds.has(i) ? 1 : old[i] ? 0.55 : 0.2; seedIcon(x, y, P.seeds.has(i) || old[i]); ctx.globalAlpha = 1; }
  txt(`${L.world + 1}-${((L.n - 1) % C.PER_WORLD) + 1}`, W / 2 + 40, ty + 22, 13, 'rgba(255,255,255,.85)', 800);
  if (G.state === 'intro') {
    const a = G.tip ? 1 : clamp(1 - (G.stT - 0.6) / 0.3, 0, 1);
    ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, H * 0.3, W, G.tip ? 150 : 74);
    txt(`${L.world + 1}-${((L.n - 1) % C.PER_WORLD) + 1}  ${G.Wd.name.toUpperCase()}`, W / 2, H * 0.3 + 34, 22, '#fff');
    if (G.tip) { wrapTxt(G.tip, W / 2, H * 0.3 + 70, W - 60, 15, '#fff6d0'); txt('tap to start', W / 2, H * 0.3 + 132, 13, `rgba(255,255,255,${0.5 + 0.4 * Math.sin(clock * 4)})`, 700); }
    else if (G.attempts > 1) txt(`attempt ${G.attempts}`, W / 2, H * 0.3 + 58, 12, 'rgba(255,255,255,.75)', 700);
    else txt(L.ability >= 4 ? 'left side: jump · right side: dash' : 'tap to jump · hold to go higher', W / 2, H * 0.3 + 58, 12, 'rgba(255,255,255,.8)', 700);
    ctx.globalAlpha = 1;
  }
  if (L.ability >= 4 && G.state === 'run' && G.P.t < 4) {
    const a = 0.5 * clamp(1 - (G.P.t - 3) , 0, 1); ctx.globalAlpha = a;
    txt('JUMP', W * 0.25, H - safeBottom() - 30, 14, '#fff'); txt('DASH ▶', W * 0.75, H - safeBottom() - 30, 14, '#fff');
    ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(W / 2 - 1, H - safeBottom() - 70, 2, 50); ctx.globalAlpha = 1;
  }
  if (G.state === 'dead') { ctx.fillStyle = `rgba(255,255,255,${Math.max(0, 0.35 - G.stT)})`; ctx.fillRect(0, 0, W, H); }
  if (G.state === 'won') drawResult();
}
function seedIcon(x, y, on) { ctx.fillStyle = on ? '#ffcf3a' : 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.quadraticCurveTo(x + 9, y, x, y + 10); ctx.quadraticCurveTo(x - 9, y, x, y - 10); ctx.fill(); }
function wrapTxt(s, x, y, w, size, col, lh = size * 1.35) {
  ctx.font = `700 ${size}px ${FONT}`; const words = s.split(' '); let line = '', n = 0;
  for (const wd of words) { const t2 = line ? line + ' ' + wd : wd; if (ctx.measureText(t2).width > w && line) { txt(line, x, y + n * lh, size, col, 700); n++; line = wd; } else line = t2; }
  if (line) txt(line, x, y + n * lh, size, col, 700);
}
function drawResult() {
  const R = G.result, k = ease(G.resT / 0.4), pw = Math.min(340, W - 32), px = W / 2 - pw / 2, n = G.L.n;
  ctx.fillStyle = `rgba(10,20,14,${0.55 * k})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k;
  let y = safeTop() + 110;
  txt('LEVEL DONE!', W / 2, y, 34, '#ffe9a0'); y += 26;
  txt(`${G.L.world + 1}-${((n - 1) % C.PER_WORLD) + 1} · ${G.Wd.name}`, W / 2, y, 14, '#e8f4d8', 700); y += 24;
  ctx.fillStyle = 'rgba(20,32,22,.92)'; rr(px, y, pw, 190, 18); ctx.fill();
  // berries counting up
  const shown = Math.round(R.got * clamp((G.resT - 0.3) / 1.2, 0, 1));
  berry(px + 34, y + 38, clock, 1.5); txt(`${shown}`, px + 58, y + 47, 30, '#fff', 800, 'left'); txt('/ 100', px + 64 + String(shown).length * 17, y + 47, 15, 'rgba(255,255,255,.6)', 700, 'left');
  if (R.newBest && G.resT > 1.5) txt('NEW BEST', px + pw - 16, y + 44, 12, '#9fffa0', 800, 'right');
  ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(px + 18, y + 64, pw - 36, 10, 5); ctx.fill();
  ctx.fillStyle = '#ffa040'; rr(px + 18, y + 64, (pw - 36) * shown / 100, 10, 5); ctx.fill();
  // seeds
  for (let i = 0; i < 3; i++) { const x = px + pw / 2 + (i - 1) * 50, sy = y + 112, on = R.seeds[i], had = R.oldSeeds[i]; ctx.globalAlpha = k * (on ? 1 : had ? 0.5 : 0.2); seedIcon(x, sy, on || had); ctx.save(); ctx.translate(x, sy); ctx.scale(1.7, 1.7); ctx.restore(); ctx.globalAlpha = k; }
  txt(`${R.seeds.filter(Boolean).length} of 3 sun seeds`, W / 2, y + 142, 12.5, '#e8f4d8', 700);
  // the gold leaf for every berry
  if (R.leaf) { ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.ellipse(W / 2 - 74, y + 172, 10, 5, -0.6, 0, TAU); ctx.fill(); txt(R.newLeaf ? 'ALL 100 BERRIES: GOLD LEAF!' : 'GOLD LEAF', W / 2 + 6, y + 177, 13, '#ffe07a', 800); }
  else txt('Get all 100 berries in one run for a gold leaf', W / 2, y + 177, 11.5, 'rgba(255,255,255,.55)', 700);
  y += 210;
  if (G.resT > 0.9) {
    const has = n < C.LEVELS, bw = has ? (pw - 20) / 3 : (pw - 10) / 2;
    button(px, y, bw, 54, 'MAP', '#c8d8b8', toMap);
    button(px + bw + 10, y, bw, 54, 'RETRY', '#ffd08a', () => startLevel(n, true));
    if (has) button(px + 2 * (bw + 10), y, bw, 54, 'NEXT ▶', '#8aff8a', () => startLevel(n + 1), { glow: true });
  }
  ctx.globalAlpha = 1;
}
function toMap() { screen = 'map'; G = null; scrollToOpen(); }

// ---------------------------------------------------------------- the level map
let mapY = 0, mapVel = 0, drag = null;
const PANEL = 290;
const mapTop = () => safeTop() + 70;
const maxMap = () => Math.max(0, C.WORLDS.length * PANEL + 40 - (H - mapTop() - safeBottom()));
function scrollToOpen() { const w = Math.floor((Math.min(save.open, C.LEVELS) - 1) / C.PER_WORLD); mapY = clamp(w * PANEL - 20, 0, maxMap()); }
function drawMap() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1e3a2a'); g.addColorStop(1, '#0e1c14'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 30; i++) { const x = (i * 131.7) % W, y = ((i * 89.3 - mapY * 0.3) % H + H) % H; ctx.fillStyle = `rgba(200,255,160,${0.15 + 0.15 * Math.sin(clock * 2 + i)})`; ell(x, y, 2, 2); ctx.fill(); }
  const top = mapTop();
  ctx.save(); ctx.beginPath(); ctx.rect(0, top - 6, W, H - top + 6); ctx.clip();
  C.WORLDS.forEach((Wd, w) => {
    const y0 = top + w * PANEL - mapY, first = w * C.PER_WORLD + 1, open = save.open >= first;
    if (y0 > H || y0 + PANEL < 0) return;
    const pg = ctx.createLinearGradient(0, y0, 0, y0 + PANEL - 16); pg.addColorStop(0, Wd.sky[0]); pg.addColorStop(1, Wd.sky[1]);
    ctx.fillStyle = pg; rr(12, y0, W - 24, PANEL - 16, 22); ctx.fill();
    ctx.save(); rr(12, y0, W - 24, PANEL - 16, 22); ctx.clip();
    ctx.fillStyle = Wd.hill; ctx.beginPath(); ctx.moveTo(12, y0 + PANEL); for (let x = 12; x <= W; x += 16) ctx.lineTo(x, y0 + PANEL - 70 - 26 * Math.sin(x * 0.02 + w)); ctx.lineTo(W, y0 + PANEL); ctx.fill();
    ctx.fillStyle = Wd.grass; ctx.fillRect(12, y0 + PANEL - 34, W, 30);
    ctx.restore();
    let wb = 0, ws = 0; for (let i = 0; i < C.PER_WORLD; i++) { const r = rec(first + i); wb += r.berries; ws += r.seeds.filter(Boolean).length; }
    txt(`WORLD ${w + 1}`, 30, y0 + 30, 12, 'rgba(20,20,20,.6)', 800, 'left');
    txt(Wd.name.toUpperCase(), 30, y0 + 54, 22, '#fff', 800, 'left');
    txt(`${wb}`, W - 64, y0 + 32, 14, '#fff', 800, 'right'); berry(W - 46, y0 + 27, clock, 0.9);
    txt(`${ws}/18`, W - 64, y0 + 54, 14, '#fff', 800, 'right'); seedIcon(W - 46, y0 + 49, true);
    if (!open) { ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(12, y0, W - 24, PANEL - 16, 22); ctx.fill(); txt('🔒', W / 2, y0 + 140, 30, '#fff'); txt(`Finish world ${w} to open`, W / 2, y0 + 172, 14, '#fff', 700); return; }
    const cw = (W - 24 - 40 - 20) / 3, ch = 86;
    for (let i = 0; i < C.PER_WORLD; i++) {
      const n = first + i, r = rec(n), cx = 32 + (i % 3) * (cw + 10), cy = y0 + 76 + Math.floor(i / 3) * (ch + 12), avail = n <= save.open, next = n === save.open;
      ctx.fillStyle = avail ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.35)'; rr(cx, cy, cw, ch, 16); ctx.fill();
      if (next) { ctx.strokeStyle = `rgba(255,170,60,${0.6 + 0.4 * Math.sin(clock * 4)})`; ctx.lineWidth = 3.5; rr(cx, cy, cw, ch, 16); ctx.stroke(); }
      if (!avail) { txt('🔒', cx + cw / 2, cy + 50, 20, '#555'); continue; }
      txt(`${w + 1}-${i + 1}`, cx + cw / 2, cy + 30, 20, '#2a3a20', 800);
      ctx.fillStyle = 'rgba(0,0,0,.12)'; rr(cx + 10, cy + 42, cw - 20, 7, 3.5); ctx.fill();
      ctx.fillStyle = r.leaf ? '#ffc020' : '#ff8a30'; rr(cx + 10, cy + 42, (cw - 20) * r.berries / 100, 7, 3.5); ctx.fill();
      for (let s = 0; s < 3; s++) { ctx.globalAlpha = r.seeds[s] ? 1 : 0.25; seedIcon(cx + cw / 2 + (s - 1) * 16, cy + 66, r.seeds[s]); }
      ctx.globalAlpha = 1;
      if (r.leaf) { ctx.fillStyle = '#ffc020'; ctx.beginPath(); ctx.ellipse(cx + cw - 14, cy + 14, 7, 3.5, -0.6, 0, TAU); ctx.fill(); }
      btns.push({ x: cx, y: cy, w: cw, h: ch, fn: () => startLevel(n), map: true });
    }
  });
  ctx.restore();
  // header
  const tt = totals(), ty = safeTop() + 14;
  txt('CANOPY DASH', 66, ty + 27, 20, '#eaffd8', 800, 'left');
  txt(`${tt.b} berries · ${tt.s} seeds · ${tt.l} leaves`, W - 16, ty + 25, 11, 'rgba(255,255,255,.75)', 700, 'right');
}

// ---------------------------------------------------------------- menu
function openHelp(from) {
  const sh = Arcade.sheet('HOW TO PLAY', `<div class="cd-help">
    <p><b>Run.</b> Kip runs by himself. Tap to jump, and hold for a higher jump. Land on beetles to bounce off them.</p>
    <p><b>Berries.</b> Each level has 100 glowberries laid along the best path. Get all of them in one run for a gold leaf.</p>
    <p><b>Sun seeds.</b> Three per level, hidden above the trail. Big, well-timed jumps reach them.</p>
    <p><b>New tricks.</b> World 2: keep holding while falling to glide, and ride the wind up. World 3: run into mossy walls to run up them, and tap on a wall to leap past thorns. World 4: tap the right side of the screen to dash through crates and critters.</p>
    <p><b>Falling.</b> Fall or touch thorns and you start the level again right away. Levels are short.</p></div>`,
  { cls: 'cd-sheet', back: from === 'menu' ? () => openMenu() : null, onClose: () => { if (menu === sh) menu = null; } });
  menu = sh;
}
function openMenu() {
  const row = (id, label, sub, svg) => `<button class="arc-row" data-row="${id}"><span class="arc-ico"><svg viewBox="0 0 24 24">${svg}</svg></span><span class="arc-rt"><b>${label}</b><i>${sub}</i></span><em class="arc-go">›</em></button>`;
  const extra = `<div class="arc-group">${row('help', 'How to play', 'Jumping, gliding, walls and dashing', '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14M12 17.2v.3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>')}
    ${screen === 'play' ? row('map', 'Level map', 'Leave this level', '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>') : ''}</div>`;
  const sh = Arcade.menu(extra, (s) => {
    s.el.querySelectorAll('[data-row]').forEach((b) => {
      b.onclick = () => { Arcade.buzz('click'); if (b.dataset.row === 'help') openHelp('menu'); else { s.close(); toMap(); } };
    });
  });
  menu = sh; const c = sh.close; sh.close = (i) => { if (menu === sh) menu = null; c(i); };
}
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); if (G) G.hold = false; openMenu(); };

// ---------------------------------------------------------------- input
const touches = new Set();
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); Arcade.unlock();
  if (menu || Arcade.openSheet) return;
  const x = e.clientX, y = e.clientY;
  for (let i = btns.length - 1; i >= 0; i--) { const b = btns[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { if (b.map) { drag = { y, s: mapY, moved: false, t: performance.now(), last: y, btn: b }; return; } Arcade.buzz('click'); b.fn(); return; } }
  if (screen === 'map') { drag = { y, s: mapY, moved: false, t: performance.now(), last: y }; mapVel = 0; return; }
  if (!G) return;
  if (G.state === 'intro' && G.tip) { G.tip = null; G.stT = 0.6; return; }
  if (G.state !== 'run' && G.state !== 'intro') return;
  if (G.L.ability >= 4 && x > W / 2) { G.dash = true; return; }
  touches.add(e.pointerId); G.hold = true; G.press = true;
  if (G.state === 'intro') { G.state = 'run'; G.stT = 0; }
});
const up = (e) => {
  touches.delete(e.pointerId); if (G && !touches.size) G.hold = false;
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.moved && d.btn) { Arcade.buzz('click'); d.btn.fn(); }
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dy = e.clientY - drag.y;
  if (Math.abs(dy) > 8) drag.moved = true;
  if (drag.moved) { const now = performance.now(); mapVel = -(e.clientY - drag.last) / Math.max(1, now - drag.t) * 1000; drag.t = now; drag.last = e.clientY; mapY = clamp(drag.s - dy, -40, maxMap() + 40); }
});
cv.addEventListener('wheel', (e) => { if (screen === 'map') mapY = clamp(mapY + e.deltaY, 0, maxMap()); }, { passive: true });
addEventListener('keydown', (e) => {
  if (!G || e.repeat || menu) return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { if (G.state === 'intro' && G.tip) { G.tip = null; G.stT = 0.6; return; } G.hold = true; G.press = true; if (G.state === 'intro') G.state = 'run'; e.preventDefault(); }
  if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ShiftLeft') G.dash = true;
});
addEventListener('keyup', (e) => { if (G && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) G.hold = false; });

// ---------------------------------------------------------------- loop
resize(); scrollToOpen();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (document.hidden) return;
  clock += dt;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  btns = [];
  if (screen === 'play' && G) { if (!menu) updatePlay(dt); drawLevel(); }
  else {
    if (!drag) { mapY = clamp(mapY + mapVel * dt, 0, maxMap()); mapVel *= Math.pow(0.05, dt); }
    drawMap();
  }
}
requestAnimationFrame(frame);
window.CanopyDebug = { get G() { return G; }, get save() { return save; }, get screen() { return screen; }, startLevel, toMap, persist, reset() { save = fresh(); persist(); } };
