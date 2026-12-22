// Emberglass: a one-thumb glassblowing game. A glowing tube of glass spins on the pipe.
// Hold anywhere to blow, slide up and down (like a trackpad) to choose where it swells, and
// fill the dotted outline before the glass goes cold. Push too far past the line and it bursts.
'use strict';
Arcade.enter('glass');
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, room = null;
const satEl = document.createElement('div'), sabEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
sabEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden';
document.body.append(satEl, sabEl);
const safeTop = () => satEl.offsetHeight, safeBottom = () => sabEl.offsetHeight;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- shapes
// A piece is a profile: N radii from the pipe down to the base, in units of the piece's length.
// Every outline is a sum of soft bumps no narrower than the breath itself, so it can always be made.
const N = 72, R0 = 0.05, BREATH = 0.05;
const bell = (d, s) => Math.exp(-0.5 * (d / s) * (d / s));
const SHAPES = [   // [name, level it appears, [centre, size, width]...]
  ['Bud vase', 1, [0.68, 0.17, 0.13]],
  ['Lantern', 1, [0.45, 0.2, 0.17]],
  ['Teardrop', 1, [0.74, 0.21, 0.12]],
  ['Bottle', 2, [0.62, 0.13, 0.1], [0.82, 0.13, 0.09]],
  ['Gourd', 2, [0.32, 0.11, 0.08], [0.72, 0.21, 0.12]],
  ['Goblet', 3, [0.25, 0.18, 0.12], [0.88, 0.13, 0.06]],
  ['Spinning top', 3, [0.5, 0.23, 0.075]],
  ['Hourglass', 4, [0.24, 0.17, 0.1], [0.76, 0.17, 0.1]],
  ['Carafe', 4, [0.16, 0.08, 0.06], [0.7, 0.22, 0.13]],
  ['Lamp', 5, [0.2, 0.09, 0.06], [0.48, 0.21, 0.09], [0.86, 0.1, 0.06]],
  ['Totem', 6, [0.2, 0.13, 0.065], [0.5, 0.17, 0.065], [0.8, 0.21, 0.07]],
  ['Bell jar', 6, [0.4, 0.13, 0.09], [0.62, 0.14, 0.09], [0.84, 0.19, 0.07]],
  ['Beads', 8, [0.16, 0.12, 0.055], [0.39, 0.15, 0.055], [0.62, 0.15, 0.055], [0.85, 0.12, 0.055]],
  ['Pagoda', 9, [0.17, 0.09, 0.055], [0.4, 0.14, 0.055], [0.64, 0.19, 0.055], [0.88, 0.22, 0.055]],
];
const TINTS = [['#5fe0d0', 'sea'], ['#7fb2ff', 'sky'], ['#ff8fc0', 'rose'], ['#b79bff', 'violet'], ['#9fe87a', 'lime'], ['#ffd166', 'honey']];
function buildTarget(bumps) {
  const t = new Float32Array(N);
  for (let i = 0; i < N; i++) { let v = R0; for (const [c, a, s] of bumps) v += a * bell(i / (N - 1) - c, s); t[i] = v; }
  return t;
}

// ---------------------------------------------------------------- state
let G = null, state = 'title', deadT = 0, best = Arcade.best('glass'), scorePop = 0, menu = null, clock = 0;
function newGame() {
  G = { score: 0, order: 0, lives: 3, streak: 0, bestStreak: 0, flawless: 0, made: [], piece: null, phase: 'blow', phaseT: 0,
    y: 0.5, press: 0, speed: 0, shake: 0, flash: 0, fx: [], floats: [], spin: 0, taught: 0, why: '', newBest: false, party: false };
}
function newPiece() {
  G.order++;
  const lv = G.order, pool = SHAPES.filter((s) => s[1] <= lv && s[1] >= Math.min(6, lv - 6) && (!G.piece || s[0] !== G.piece.name));
  const s = lv === 1 ? SHAPES[1] : pool[Math.floor(Math.random() * pool.length)];
  const flip = lv > 3 && Math.random() < 0.3;
  const bumps = s.slice(2).map(([c, a, w]) => [clamp((flip ? 1 - c : c) + (lv > 1 ? rand(-0.025, 0.025) : 0), 0.12, 0.88), a * rand(0.92, 1.06), w]);
  const t = buildTarget(bumps), r = new Float32Array(N).fill(R0);
  let need = 0; for (let i = 0; i < N; i++) need += t[i] - R0;
  // hot bands swell faster, cold bands slower
  const bands = [];
  if (lv >= 4) bands.push({ y: rand(0.2, 0.8), w: 0.085, hot: true });
  if (lv >= 7) { let y; do y = rand(0.15, 0.85); while (Math.abs(y - bands[0].y) < 0.24); bands.push({ y, w: 0.085, hot: false }); }
  const rate = Math.min(0.26, 0.13 + lv * 0.008);
  // time to fill the outline with a perfect thumb, times some slack that shrinks
  const fill = (need / (N - 1)) / (rate * BREATH * 2.5);
  const time = lv === 1 ? 26 : fill * Math.max(2.3, 3.2 - lv * 0.06) + Math.max(3, 5 - lv * 0.14);
  G.piece = { name: s[0], t, r, need, bands, rate, time, left: time, tint: TINTS[(lv - 1) % TINTS.length][0], q: 0, strain: 0, limit: Math.max(0.05, 0.078 - lv * 0.002), draft: lv >= 10 ? Math.min(0.05, 0.02 + (lv - 10) * 0.003) : 0, dip: 0, lowTick: 99 };
  G.phase = 'enter'; G.phaseT = 0; G.speed = 0; hold = null;
  G.y = t.indexOf(Math.max(...t)) / (N - 1);   // start aimed at the widest part, where there is room to blow
  G.press = 0;
  if (lv === 4) say('HOT BAND: swells fast', '#ff9a5a'); else if (lv === 7) say('COLD BAND: swells slow', '#8fd0ff'); else if (lv === 10) say('A draught! The glow drifts', '#c9d2e6');
}
function say(s, col) { G.floats.push({ s, x: W / 2, y: dipBtn().y - 16, t: 0, life: 2.6, col, size: 16 }); }

function quality(p) {
  let miss = 0; for (let i = 0; i < N; i++) miss += Math.abs(p.t[i] - p.r[i]);
  return clamp(1 - miss / p.need, 0, 1);
}
const PASS = 0.7, GREAT = 0.84, PERFECT = 0.92;
const grade = (q) => q >= PERFECT ? ['FLAWLESS', '#ffe27a'] : q >= GREAT ? ['GREAT', '#8ff0c0'] : q >= PASS ? ['GOOD', '#cfe0ff'] : ['REJECTED', '#ff7a6a'];

// ---------------------------------------------------------------- layout: where the piece hangs
function view() {
  const y0 = safeTop() + 150, bottom = H - safeBottom() - 112;
  const L = Math.min(bottom - y0, W * 1.05, 620);
  return { x: W / 2, y0: y0 + (bottom - y0 - L) / 2, L };
}
function dipBtn() { const w = Math.min(250, W - 80); return { x: W / 2 - w / 2, y: H - safeBottom() - 78, w, h: 58 }; }
const canDip = () => G.phase === 'blow' && G.piece.q >= PASS;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  room = null;
}
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- input: hold = blow, slide = aim
let hold = null;
function down(e) {
  e.preventDefault();
  if (menu || hold) return;
  Arcade.unlock();
  if (state === 'title') { start(); return; }
  if (state === 'dead') { if (deadT > 0.9) { newGame(); start(); } return; }
  const b = dipBtn();
  if (canDip() && e.clientX > b.x && e.clientX < b.x + b.w && e.clientY > b.y - 6 && e.clientY < b.y + b.h + 12) { dip(); return; }
  hold = { id: e.pointerId, y: e.clientY };
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}
function move(e) {
  if (!hold || e.pointerId !== hold.id) return;
  const dy = (e.clientY - hold.y) / view().L; hold.y = e.clientY;
  if (state !== 'play' || G.phase === 'dip' || G.phase === 'burst') return;
  const y = clamp(G.y + dy * 1.35, 0.04, 0.96);
  G.speed += Math.abs(y - G.y) * 9; G.y = y;
}
function up(e) { if (hold && e.pointerId === hold.id) hold = null; }
cv.addEventListener('pointerdown', down);
cv.addEventListener('pointermove', move);
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);

function start() { state = 'play'; deadT = 0; hold = null; newPiece(); Arcade.buzz('click'); Arcade.tone(392, 0.12, 'triangle', 0.1, 588); }

// ---------------------------------------------------------------- rules
function update(dt) {
  const p = G.piece;
  G.phaseT += dt; G.spin += dt * 2.6;
  G.shake = Math.max(0, G.shake - dt * 2.5); G.flash = Math.max(0, G.flash - dt * 2.5);
  G.speed *= Math.exp(-9 * dt);
  for (const f of G.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; }
  G.fx = G.fx.filter((f) => f.t < f.life);
  for (const f of G.floats) f.t += dt;
  G.floats = G.floats.filter((f) => f.t < f.life);
  if (state !== 'play') return;
  if (G.phase === 'enter') { if (G.phaseT > 0.4) { G.phase = 'blow'; G.phaseT = 0; } return; }
  if (G.phase === 'dip') { p.dip = Math.min(1, G.phaseT / 0.5); if (G.phaseT > 1.45) next(); return; }
  if (G.phase === 'burst') { if (G.phaseT > 1.25) next(); return; }
  if (p.draft && !hold) G.y = clamp(G.y + Math.sin(clock * 1.7) * p.draft * dt * 3, 0.04, 0.96);
  if (p.draft && hold) G.y = clamp(G.y + Math.sin(clock * 1.7) * p.draft * dt * 1.6, 0.04, 0.96);
  G.press = hold ? Math.min(1, G.press + dt * 6) : Math.max(0, G.press - dt * 12);
  if (hold && G.press > 0) blow(p, dt);
  // strain: how far the worst spot is past the outline
  let over = 0, at = 0; for (let i = 0; i < N; i++) { const o = p.r[i] - p.t[i]; if (o > over) { over = o; at = i; } }
  const strain = clamp((over - 0.022) / (p.limit - 0.022), 0, 1);
  if (strain > 0.25 && Math.floor(strain * 5) > Math.floor(p.strain * 5)) { Arcade.tone(1400 + strain * 900, 0.06, 'square', 0.05, 900); Arcade.buzz('nope'); }
  p.strain = strain; p.strainAt = at;
  if (strain >= 1) { burst(); return; }
  const was = p.q; p.q = quality(p);
  for (const [lim, f] of [[PASS, 660], [GREAT, 830], [PERFECT, 1046]]) if (was < lim && p.q >= lim) { Arcade.tone(f, 0.12, 'triangle', 0.13); Arcade.tone(f * 1.5, 0.16, 'triangle', 0.08, 0, 0.07); Arcade.buzz('build'); G.taught = Math.max(G.taught, 1); }
  // the first piece waits for the first breath
  if (G.order > 1 || p.q > 0 || hold) p.left -= dt;
  if (p.left < 4 && Math.ceil(p.left) !== p.lowTick) { p.lowTick = Math.ceil(p.left); Arcade.tone(980, 0.05, 'square', 0.06); Arcade.buzz('click'); }
  if (p.left <= 0) dip();
}
let puffT = 0;
function blow(p, dt) {
  let k = p.rate * G.press / (1 + 6 * G.speed * G.speed);
  for (const b of p.bands) k *= 1 + (b.hot ? 0.9 : -0.55) * bell(G.y - b.y, b.w);
  if (radiusAt(p.r, G.y) > radiusAt(p.t, G.y)) k *= 0.55;   // stretched glass resists: a moment to pull away
  for (let i = 0; i < N; i++) p.r[i] += k * dt * bell(i / (N - 1) - G.y, BREATH);
  puffT -= dt;
  if (puffT <= 0) {
    puffT = 0.09;
    const v = view(), r = radiusAt(p.r, G.y) * v.L, side = Math.random() < 0.5 ? -1 : 1;
    Arcade.tone(150 + radiusAt(p.r, G.y) * 900, 0.13, 'sine', 0.1);
    Arcade.noise(0.09, 0.025, 1800);
    G.fx.push({ x: v.x + side * r, y: v.y0 + G.y * v.L, vx: side * rand(20, 70), vy: rand(-60, 10), g: 60, t: 0, life: rand(0.3, 0.7), r: rand(1, 2.4), col: '#ffcf7a' });
  }
}
const radiusAt = (r, y) => { const f = clamp(y, 0, 1) * (N - 1), i = Math.min(N - 2, Math.floor(f)); return mix(r[i], r[i + 1], f - i); };

function dip() {
  const p = G.piece, v = view(), ok = p.q >= PASS;
  G.phase = 'dip'; G.phaseT = 0; hold = null; p.ok = ok; p.early = Math.max(0, p.left);
  Arcade.noise(0.5, 0.22, 2600);
  for (let i = 0; i < 26; i++) G.fx.push({ x: v.x + rand(-60, 60), y: v.y0 + v.L * rand(0.3, 1), vx: rand(-30, 30), vy: rand(-130, -40), t: 0, life: rand(0.6, 1.3), r: rand(5, 13), col: 'rgba(220,235,255,.22)' });
  if (!ok) { fail('The last piece went cold'); return; }
  G.streak = p.q >= GREAT ? G.streak + 1 : 0; G.bestStreak = Math.max(G.bestStreak, G.streak);
  p.mult = clamp(G.streak, 1, 5);
  p.pts = Math.round(p.q * 100) * p.mult + Math.round(p.early * 4);
  G.score += p.pts; scorePop = 1;
  G.made.push({ r: p.r, tint: p.tint, q: p.q });
  if (p.q >= PERFECT) {
    G.flawless++; G.flash = 0.7; Arcade.buzz('win');
    [784, 988, 1175, 1568].forEach((f, i) => Arcade.tone(f, 0.2, 'triangle', 0.1, 0, 0.12 + i * 0.07));
    for (let i = 0; i < 34; i++) { const a = rand(0, TAU), s = rand(80, 280); G.fx.push({ x: v.x, y: v.y0 + v.L * 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 160, t: 0, life: rand(0.6, 1.2), r: rand(1.5, 3.5), col: i % 2 ? '#ffe27a' : p.tint }); }
    if (G.flawless % 3 === 0 && G.lives < 3) { G.lives++; p.heal = true; }
  } else { Arcade.buzz('boom'); [587, 784].forEach((f, i) => Arcade.tone(f, 0.18, 'triangle', 0.1, 0, 0.12 + i * 0.08)); }
}
function burst() {
  const p = G.piece, v = view();
  G.phase = 'burst'; G.phaseT = 0; hold = null; G.shake = 1; G.flash = 0.5;
  for (let i = 0; i < N; i += 1) for (const s of [-1, 1]) {
    const x = v.x + s * p.r[i] * v.L * rand(0.5, 1), y = v.y0 + i / (N - 1) * v.L;
    G.fx.push({ x, y, vx: s * rand(30, 330), vy: rand(-260, 120), g: 720, t: 0, life: rand(0.7, 1.3), r: rand(2, 6), shard: rand(0, TAU), col: Math.random() < 0.5 ? '#ffb35a' : p.tint });
  }
  Arcade.noise(0.45, 0.4, 1800); [2400, 3100, 1900, 2700].forEach((f, i) => Arcade.tone(f, 0.12, 'triangle', 0.08, f * 0.6, i * 0.04));
  fail('Blown too far');
}
function fail(why) {
  G.lives--; G.streak = 0; G.why = why;
  Arcade.buzz('lose'); Arcade.tone(260, 0.35, 'sawtooth', 0.07, 110, 0.15);
}
function next() {
  if (G.lives <= 0) { die(); return; }
  newPiece(); Arcade.tone(330, 0.1, 'triangle', 0.06, 440);
}
function die() {
  state = 'dead'; deadT = 0; hold = null;
  const prev = best; best = Arcade.best('glass', G.score); G.newBest = G.score > prev && G.score > 0;
  [392, 330, 247].forEach((f, i) => Arcade.tone(f, i === 2 ? 0.5 : 0.2, 'triangle', 0.1, 0, i * 0.18));
}

// ---------------------------------------------------------------- drawing
const FONT = '"Exo 2", sans-serif';
function txt(s, x, y, size, col, weight = 800, align = 'center') {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(s, x, y + 1.5);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

// the workshop: dark brick, a furnace mouth glowing low down, painted once per size
function paintRoom() {
  const c = document.createElement('canvas'); c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#150d17'); bg.addColorStop(0.6, '#24131a'); bg.addColorStop(1, '#3a1a14');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const bh = 26, bw = 62;
  for (let y = 0, row = 0; y < H; y += bh, row++) for (let x = -(row % 2) * bw / 2; x < W; x += bw) {
    const s = Math.sin(row * 12.99 + x * 0.782) * 43758.5, n = s - Math.floor(s);
    g.fillStyle = `rgba(${n > 0.5 ? '255,170,120' : '0,0,0'},${0.012 + n * 0.03})`; g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
  }
  const gl = g.createRadialGradient(W / 2, H * 1.04, 10, W / 2, H * 1.04, H * 0.62);
  gl.addColorStop(0, 'rgba(255,130,50,.5)'); gl.addColorStop(0.35, 'rgba(255,90,40,.18)'); gl.addColorStop(1, 'rgba(255,80,40,0)');
  g.fillStyle = gl; g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H * 0.5, H * 0.3, W / 2, H * 0.5, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  return c;
}
function outline(r, x, y0, L, side, first = true) {
  for (let i = 0; i < N; i++) {
    const k = side > 0 ? i : N - 1 - i, px = x + side * r[k] * L, py = y0 + k / (N - 1) * L;
    if (first && i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
}
// heat 1 = glowing orange, 0 = finished coloured glass
function drawGlass(r, x, y0, L, tint, heat, spin, bands) {
  let max = 0; for (let i = 0; i < N; i++) max = Math.max(max, r[i]);
  const R = max * L, cool = hex(tint), hot = blend([255, 96, 30], [255, 190, 90], heat), body = blend(cool, hot, heat);
  ctx.save();
  if (heat > 0.02 && L > 120) {
    const gl = ctx.createRadialGradient(x, y0 + L * 0.5, 10, x, y0 + L * 0.5, L * 0.62);
    gl.addColorStop(0, `rgba(255,130,50,${0.3 * heat})`); gl.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = gl; ctx.fillRect(x - L, y0 - L * 0.2, L * 2, L * 1.4);
  }
  ctx.beginPath(); outline(r, x, y0, L, 1);
  const e = r[N - 1] * L; ctx.quadraticCurveTo(x, y0 + L + e * 0.45, x - e, y0 + L);
  outline(r, x, y0, L, -1, false); ctx.closePath();
  const g = ctx.createLinearGradient(x - R, 0, x + R, 0), edge = blend(body, [255, 255, 255], 0.25);
  g.addColorStop(0, rgba(edge, 0.95)); g.addColorStop(0.16, rgba(body, 0.72)); g.addColorStop(0.5, rgba(body, 0.42 + heat * 0.3)); g.addColorStop(0.84, rgba(body, 0.7)); g.addColorStop(1, rgba(edge, 0.95));
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  if (bands) for (const b of bands) {
    const c = b.hot ? '255,250,190' : '70,130,255', y = y0 + b.y * L, h = b.w * L * 1.5, bg = ctx.createLinearGradient(0, y - h, 0, y + h);
    bg.addColorStop(0, `rgba(${c},0)`); bg.addColorStop(0.5, `rgba(${c},.75)`); bg.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = bg; ctx.fillRect(x - R, y - h, R * 2, h * 2);
  }
  // threads of colour wound round the glass show that it is turning
  ctx.lineWidth = Math.max(1, L * 0.008);
  for (let s = 0; s < 3; s++) {
    for (let i = 0; i < N - 1; i += 2) {
      const a = spin + s * TAU / 3 + i * 0.09, z = Math.cos(a);
      if (z < -0.1) continue;
      const j = Math.min(N - 1, i + 2);
      ctx.strokeStyle = rgba(blend(cool, [255, 255, 255], 0.45), 0.12 + z * 0.38);
      ctx.beginPath(); ctx.moveTo(x + Math.sin(a) * r[i] * L * 0.97, y0 + i / (N - 1) * L); ctx.lineTo(x + Math.sin(a + (j - i) * 0.09) * r[j] * L * 0.97, y0 + j / (N - 1) * L); ctx.stroke();
    }
  }
  ctx.restore();
  // highlights that follow the wall
  for (const [k, w, a] of [[-0.68, 0.02, 0.6], [0.74, 0.009, 0.4]]) {
    ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = Math.max(1, L * w); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 4; i < N - 4; i++) { const px = x + k * r[i] * L, py = y0 + i / (N - 1) * L; if (i === 4) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
}
function drawPipe(x, y0, r, top) {
  const g = ctx.createLinearGradient(x - 9, 0, x + 9, 0); g.addColorStop(0, '#4a4652'); g.addColorStop(0.35, '#d9d4e2'); g.addColorStop(1, '#3a3642');
  ctx.fillStyle = g; ctx.fillRect(x - 6, top, 12, y0 - top); rr(x - r - 3, y0 - 9, r * 2 + 6, 11, 4); ctx.fill();
}
function drawTarget(p, v) {
  // dotted while empty, green where it fits, red where it is overblown
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) for (let i = 0; i < N - 1; i++) {
    const d = p.r[i] - p.t[i], need = p.t[i] - R0, fits = Math.abs(d) < Math.max(0.014, p.t[i] * 0.075);
    if (!fits && d < 0 && i % 2) continue;
    ctx.strokeStyle = d > 0.022 ? '#ff5548' : fits ? (need < 0.012 ? 'rgba(142,255,190,.35)' : '#8effbe') : 'rgba(255,255,255,.85)';
    ctx.lineWidth = fits || d > 0 ? 3 : 2.4;
    ctx.beginPath(); ctx.moveTo(v.x + side * p.t[i] * v.L, v.y0 + i / (N - 1) * v.L); ctx.lineTo(v.x + side * p.t[i + 1] * v.L, v.y0 + (i + 1) / (N - 1) * v.L); ctx.stroke();
  }
}
function drawAim(p, v) {
  const y = v.y0 + G.y * v.L, r = radiusAt(p.r, G.y) * v.L, on = G.press, out = Math.max(r, radiusAt(p.t, G.y) * v.L) + 15 - on * 4;
  ctx.strokeStyle = `rgba(255,255,255,${0.55 + on * 0.4})`; ctx.lineWidth = 2 + on * 1.5;
  ctx.beginPath(); ctx.ellipse(v.x, y, r + 1, Math.max(3, r * 0.16), 0, 0, TAU); ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.fillStyle = on > 0.1 ? '#ffd166' : '#ffffff'; const x = v.x + s * out;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * 13, y - 8); ctx.lineTo(x + s * 13, y + 8); ctx.closePath(); ctx.fill();
  }
}
function heart(x, y, s, full) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.9); ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.1, x, y - s * 0.35); ctx.bezierCurveTo(x + s * 0.8, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  ctx.fillStyle = full ? '#ff6f7d' : 'rgba(255,255,255,.14)'; ctx.fill();
}
const TITLE_R = buildTarget([[0.2, 0.09, 0.06], [0.66, 0.24, 0.14]]);

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!room) room = paintRoom();
  ctx.drawImage(room, 0, 0, W, H);
  const p = G.piece, v = view(), top = safeTop();
  const sh = G.shake * 9 + (p && G.phase === 'blow' ? p.strain * 3.5 : 0);
  ctx.save(); if (sh && state === 'play') ctx.translate(rand(-sh, sh), rand(-sh, sh));
  if (state === 'title') {
    const L = Math.min(H * 0.36, 300), y = H * 0.385 + top * 0.5, pulse = 0.5 + 0.5 * Math.sin(clock * 0.9);
    const r = TITLE_R.map((t) => mix(R0, t, 0.6 + 0.4 * pulse));
    drawPipe(W / 2, y, r[0] * L, y - 40); drawGlass(r, W / 2, y, L, TINTS[Math.floor(clock / 7) % TINTS.length][0], 1 - pulse * 0.75, clock * 2, null);
  } else if (p && state === 'play') {
    let y0 = v.y0;
    if (G.phase === 'enter') y0 -= (1 - Math.min(1, G.phaseT / 0.4)) ** 2 * H * 0.7;
    if (G.phase === 'dip' && G.phaseT > 1.15) y0 += ((G.phaseT - 1.15) / 0.3) ** 2 * H * 0.8;
    const w = { x: v.x, y0, L: v.L }, heat = G.phase === 'dip' ? 0.3 * (1 - p.dip) : 0.3 + 0.7 * clamp(p.left / p.time, 0, 1);
    drawPipe(v.x, y0, R0 * v.L, G.phase === 'dip' ? y0 - 30 : top + 118);
    if (G.phase !== 'burst') {
      drawGlass(p.r, v.x, y0, v.L, p.tint, heat, G.spin, G.phase === 'dip' ? null : p.bands);
      if (G.phase !== 'dip') drawTarget(p, w);
      if (G.phase === 'blow') drawAim(p, w);
      if (p.strain > 0.05 && G.phase === 'blow') {
        const y = y0 + p.strainAt / (N - 1) * v.L, r = p.r[p.strainAt] * v.L; ctx.strokeStyle = `rgba(255,70,60,${0.4 + p.strain * 0.6})`; ctx.lineWidth = 2 + p.strain * 4;
        ctx.beginPath(); ctx.ellipse(v.x, y, r + 3, Math.max(4, r * 0.18), 0, 0, TAU); ctx.stroke();
      }
    }
  }
  for (const f of G.fx) {
    ctx.globalAlpha = clamp(1.4 * (1 - f.t / f.life), 0, 1); ctx.fillStyle = f.col;
    if (f.shard != null) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.shard + f.t * 9); ctx.beginPath(); ctx.moveTo(-f.r, f.r * 0.7); ctx.lineTo(f.r * 1.3, 0); ctx.lineTo(-f.r * 0.4, -f.r); ctx.fill(); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); }
  }
  ctx.globalAlpha = 1; ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,235,200,${G.flash * 0.3})`; ctx.fillRect(0, 0, W, H); }
}

function hud(dt) {
  const top = safeTop(), bot = H - safeBottom();
  scorePop = Math.max(0, scorePop - dt * 4);
  if (state === 'play') hudPlay(top, bot);
  if (state === 'title') {
    const y0 = top + Math.max(106, H * 0.16);
    const fs = Math.min(50, W * 0.125);
    txt('EMBERGLASS', W / 2, y0, fs, '#ffe0b0');
    txt('Hold to blow. Slide up or down to aim.', W / 2, y0 + 34, 15.5, '#fff', 600);
    txt('Fill the dotted line, but don\'t burst it.', W / 2, y0 + 57, 15.5, '#ffc98a', 600);
    const by = bot - Math.max(76, H * 0.11);
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 3.5); txt('TAP TO START', W / 2, by, 23, '#fff'); ctx.globalAlpha = 1;
    txt(`best ${best}`, W / 2, by + 29, 14.5, '#e8c8b0', 600);
  }
  if (state === 'dead') hudDead(top, bot);
}
function hudPlay(top, bot) {
  const p = G.piece, lefty = document.body.classList.contains('lefty');
  ctx.save(); ctx.translate(W / 2, top + 38); ctx.scale(1 + scorePop * 0.2, 1 + scorePop * 0.2); txt(G.score, 0, 8, 34, '#fff'); ctx.restore();
  for (let i = 0; i < 3; i++) heart(lefty ? 24 + i * 25 : W - 24 - (2 - i) * 25, top + 32, 9, i < G.lives);
  txt(`${G.order}. ${p.name.toUpperCase()}`, W / 2, top + 68, 13, '#ffd9b0');
  // heat left in the glass
  const bw = Math.min(230, W - 130), bx = W / 2 - bw / 2, by = top + 80, k = clamp(p.left / p.time, 0, 1), low = p.left < 4;
  ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(bx, by, bw, 10, 5); ctx.fill();
  const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#6fa8ff'); g.addColorStop(0.35, '#ff7a3a'); g.addColorStop(1, '#ffd166');
  ctx.fillStyle = low && Math.floor(clock * 5) % 2 ? '#fff' : g; if (k > 0) { rr(bx, by, Math.max(10, bw * k), 10, 5); ctx.fill(); }
  txt('HEAT', bx - 8, by + 9.5, 11, '#e8c8b0', 700, 'right'); txt(`${Math.ceil(Math.max(0, p.left))}s`, bx + bw + 8, by + 9.5, 13, low ? '#ff9a8a' : '#ffd9b0', 800, 'left');
  if (G.streak > 1) txt(`STREAK x${Math.min(5, G.streak)}`, W / 2, top + 109, 13, '#ffe27a');

  const b = dipBtn();
  if (G.phase === 'blow' || G.phase === 'enter') {
    // fit meter that turns into the finish button once the piece would pass
    const ready = canDip(), [name, col] = grade(p.q);
    ctx.fillStyle = ready ? 'rgba(24,52,64,.96)' : 'rgba(14,9,14,.78)'; rr(b.x, b.y, b.w, b.h, 18); ctx.fill();
    ctx.save(); rr(b.x, b.y, b.w, b.h, 18); ctx.clip();
    ctx.fillStyle = ready ? 'rgba(80,190,215,.42)' : 'rgba(255,150,80,.3)'; ctx.fillRect(b.x, b.y, b.w * p.q, b.h);
    ctx.fillStyle = 'rgba(255,255,255,.4)'; if (!ready) ctx.fillRect(b.x + b.w * PASS - 1, b.y, 2, b.h);
    ctx.restore();
    ctx.strokeStyle = ready ? col : 'rgba(255,255,255,.2)'; ctx.lineWidth = ready ? 2.5 : 1.5; rr(b.x, b.y, b.w, b.h, 18); ctx.stroke();
    if (ready) { txt('TAP TO COOL', W / 2, b.y + 26, 18, '#fff'); txt(`${Math.floor(p.q * 100)}%  ${name}`, W / 2, b.y + 46, 14, col); }
    else { txt(`${Math.floor(p.q * 100)}% fit`, W / 2, b.y + 26, 17, '#fff'); txt(`needs ${PASS * 100}%`, W / 2, b.y + 45, 13, '#ffd9b0', 600); }
    let tip = '';
    if (p.strain > 0.1) tip = 'Too far! Move away';
    else if (G.order === 1) tip = p.q >= PASS ? 'Good fit. Keep shaping, or cool it now' : hold ? 'Slide up and down to spread the glass' : 'Hold anywhere to blow';
    else if (G.order === 2 && p.q < 0.2) tip = 'Slow swells more. Quick slides swell less';
    if (tip) txt(tip, W / 2, b.y - 13, 14, p.strain > 0.1 ? '#ff8a7a' : '#fff', 700);
  }
  if (G.phase === 'dip' || G.phase === 'burst') {
    const bad = G.phase === 'burst' || !p.ok, k2 = Math.min(1, G.phaseT / 0.18), y = b.y + 12;
    ctx.save(); ctx.translate(W / 2, y); ctx.scale(1.4 - 0.4 * k2, 1.4 - 0.4 * k2); ctx.globalAlpha = k2;
    const [name, col] = G.phase === 'burst' ? ['IT BURST!', '#ff7a6a'] : p.ok ? grade(p.q) : ['TOO COLD', '#8fc4ff'];
    txt(name, 0, 0, 32, col);
    txt(bad ? (G.phase === 'burst' ? 'pushed too far past the line' : `only ${Math.floor(p.q * 100)}% fit`) : `${Math.floor(p.q * 100)}% fit${p.mult > 1 ? `  x${p.mult}` : ''}   +${p.pts}${p.heal ? '   +1 heart' : ''}`, 0, 26, 15.5, '#fff', 700);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  for (const f of G.floats) { const a = f.t / f.life; ctx.globalAlpha = 1 - a ** 3; const w = f.s.length * f.size * 0.56 + 28; ctx.fillStyle = 'rgba(14,9,14,.85)'; rr(f.x - w / 2, f.y - f.size - 6, w, f.size + 22, 12); ctx.fill(); txt(f.s, f.x, f.y, f.size, f.col); }
  ctx.globalAlpha = 1;
}
function hudDead(top, bot) {
  const e = 1 - (1 - Math.min(1, deadT / 0.4)) ** 3;
  ctx.fillStyle = `rgba(10,5,10,${0.55 * e})`; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(340, W - 32), ph = 372, px = W / 2 - pw / 2, py = Math.max(top + 62, (bot - 90 + top) / 2 - ph / 2 + 20) + (1 - e) * 30, cx = W / 2;
  ctx.globalAlpha = e;
  ctx.fillStyle = 'rgba(30,18,26,.96)'; ctx.strokeStyle = 'rgba(255,190,130,.3)'; ctx.lineWidth = 1.5; rr(px, py, pw, ph, 22); ctx.fill(); ctx.stroke();
  txt(G.why.toUpperCase(), cx, py + 34, 15, '#ffb27a');
  const ck = clamp((deadT - 0.3) / 0.8, 0, 1);
  txt(Math.round(G.score * (1 - (1 - ck) ** 3)), cx, py + 92, 54, '#fff');
  if (G.newBest && ck >= 1) txt('NEW BEST!', cx, py + 119, 18, '#ffe27a'); else txt(`best ${G.newBest ? '' : best}`.trim(), cx, py + 119, 15, '#d8b8a8', 600);
  // your best pieces, on a shelf
  const show = [...G.made].sort((a, b) => b.q - a.q).slice(0, 5), sy = py + 238;
  if (show.length) show.forEach((m, i) => { const x = cx + (i - (show.length - 1) / 2) * (pw - 40) / 5; drawGlass(m.r, x, sy - 90, 86, m.tint, 0, i * 1.3 + clock * 0.8, null); });
  else txt('No pieces for the shelf yet', cx, sy - 36, 14, '#d8b8a8', 600);
  ctx.fillStyle = '#8a5434'; rr(px + 18, sy, pw - 36, 7, 3); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(px + 22, sy + 7, pw - 44, 4);
  txt(show.length ? 'YOUR BEST PIECES' : 'EMPTY SHELF', cx, sy + 28, 12, '#d8b8a8', 700);
  [[G.made.length, 'MADE'], [G.flawless, 'FLAWLESS'], [G.bestStreak, 'BEST STREAK']].forEach(([n, l], i) => { const x = px + pw * (i + 0.5) / 3; txt(n, x, py + 322, 25, '#ffe0b0'); txt(l, x, py + 342, 12, '#d8b8a8', 700); });
  ctx.globalAlpha = 1;
  if (G.newBest && ck >= 1 && !G.party) {
    G.party = true; Arcade.buzz('win'); [784, 1047, 1568].forEach((f, i) => Arcade.tone(f, 0.12, 'triangle', 0.1, 0, i * 0.1));
    for (let i = 0; i < 50; i++) G.fx.push({ x: cx + rand(-60, 60), y: py + 20, vx: rand(-260, 260), vy: rand(-320, -40), g: 300, t: 0, life: rand(1, 1.8), r: rand(2, 4), col: TINTS[i % TINTS.length][0] });
  }
  if (deadT > 0.9) { ctx.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 3.5); txt('TAP TO BLOW AGAIN', cx, Math.min(bot - 26, py + ph + 52), 21, '#fff'); ctx.globalAlpha = 1; }
}

// ---------------------------------------------------------------- loop
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); hold = null; menu = Arcade.menu(); const c = menu.close; menu.close = (i) => { menu = null; c(i); }; };
document.addEventListener('visibilitychange', () => { hold = null; });
newGame(); resize();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (!menu && !document.hidden) { clock += dt; if (state !== 'title') update(dt); if (state === 'dead') deadT += dt; }
  draw(); hud(dt);
}
requestAnimationFrame(frame);
window.GlassDebug = { get G() { return G; }, get state() { return state; }, view, dipBtn };
