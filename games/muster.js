// Muster: you are a sheepdog. Drag anywhere (like a trackpad) to run, tap to bark,
// and drive the flock through the gate of the pen before the clock runs out.
// Every sheep penned buys a little time; a cleared field buys more. Wolves turn up later.
'use strict';
Arcade.enter('muster');
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, K = 1, grass = null;
const satEl = document.createElement('div'), sabEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
sabEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden';
document.body.append(satEl, sabEl);
const safeTop = () => satEl.offsetHeight, safeBottom = () => sabEl.offsetHeight;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  K = Math.max(0.85, Math.min(1.35, W / 390));   // size of things, so tablets don't get tiny sheep
  grass = null;
  if (G) layoutField(false);
}
window.addEventListener('resize', resize);

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = Math.hypot;
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---------------------------------------------------------------- the meadow (painted once per size)
function paintGrass() {
  const c = document.createElement('canvas'); c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const r = rng(7);
  g.fillStyle = '#4c8a3a'; g.fillRect(0, 0, W, H);
  const band = 46 * K;
  for (let y = 0; y < H; y += band * 2) { g.fillStyle = '#548f40'; g.fillRect(0, y, W, band); }
  for (let i = 0; i < W * H / 900; i++) {
    const x = r() * W, y = r() * H;
    g.strokeStyle = r() < 0.5 ? 'rgba(30,70,25,.35)' : 'rgba(150,200,100,.28)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4); g.stroke();
  }
  for (let i = 0; i < W * H / 9000; i++) {
    const x = r() * W, y = r() * H, col = ['#fff7d6', '#ffd95a', '#f3a6d8', '#ffffff'][Math.floor(r() * 4)];
    g.fillStyle = col;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.57) * 1.6, y + Math.sin(k * 1.57) * 1.6, 1.3, 0, 7); g.fill(); }
    g.fillStyle = '#e8a73a'; g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill();
  }
  return c;
}

// ---------------------------------------------------------------- game state
let G = null, state = 'title', deadT = 0, best = Arcade.best('muster'), scorePop = 0, menu = null;
const fieldTop = () => safeTop() + 120, fieldBot = () => H - safeBottom() - 8;

function newGame() {
  G = { round: 0, score: 0, clock: 35, herded: 0, mult: 1, lastPen: -9, bestMult: 1, t: 0, shake: 0, flash: 0,
    sheep: [], wolves: [], rocks: [], fx: [], floats: [], pen: null, dog: null, bark: 0, barkCd: 0, clearT: 0,
    wolfT: 0, lowTick: 0, why: '', cleared: 0, newBest: false, confetti: false };
  G.dog = { x: W / 2, y: fieldBot() - 40, tx: W / 2, ty: fieldBot() - 40, a: -Math.PI / 2, vx: 0, vy: 0, step: 0 };
}

// Round n: more sheep, a narrower gate, more bushes; wolves from round 3, stubborn black sheep from round 4.
function startRound() {
  G.round++;
  const n = G.round;
  const pw = clamp(W * 0.42, 150, 220), ph = 92 * K;
  const side = n === 1 ? 0.5 : [0.5, 0.25, 0.75][Math.floor(Math.random() * 3)];
  const cx = clamp(W * side, pw / 2 + 12, W - pw / 2 - 12);
  const gate = Math.max(52, 118 - n * 7) * K;
  G.pen = { x1: cx - pw / 2, x2: cx + pw / 2, y1: 0, y2: ph, gx1: cx - gate / 2, gx2: cx + gate / 2, side };
  G.rocks = []; G.wolves = []; G.sheep = G.sheep.filter((s) => false);
  G.penned = 0;
  layoutField(true);
  const count = Math.min(16, 3 + n);
  const fy = fieldTop(), fb = fieldBot();
  const hx = rand(W * 0.3, W * 0.7), hy = fy + (fb - fy) * rand(0.45, 0.62);
  for (let i = 0; i < count; i++) {
    let kind = 'white';
    if (n >= 4 && i < Math.floor((n - 2) / 2) && i < 4) kind = 'black';
    else if (n >= 2 && i === count - 1 && Math.random() < 0.35) kind = 'gold';
    const a = rand(0, 7), d = rand(0, 50 * K);
    G.sheep.push({ x: clamp(hx + Math.cos(a) * d, 20, W - 20), y: hy + Math.sin(a) * d, vx: 0, vy: 0, a: rand(0, 7), kind,
      wander: rand(0, 7), step: rand(0, 7), penned: false, pop: 0, bleatT: rand(1, 6), seed: Math.random() * 1e9 });
  }
  G.wolfT = n >= 3 ? rand(5, 9) : 1e9;
  G.dog.x = G.dog.tx = clamp(G.dog.x, 20, W - 20); G.dog.y = G.dog.ty = fb - 40;
  G.flash = 0.4;
  G.floats.push({ x: W / 2, y: (fy + fb) / 2, s: `ROUND ${n}`, col: '#fff', t: 0, life: 1.4, big: 2 });
  Arcade.tone(523, 0.1, 'triangle', 0.12); Arcade.tone(784, 0.14, 'triangle', 0.12, 0, 0.1);
}

// Pen sits just under the HUD; bushes are scattered in the middle of the field.
function layoutField(fresh) {
  const p = G.pen; if (!p) return;
  const dy = fieldTop() - p.y1; p.y1 += dy; p.y2 += dy;
  if (!fresh) return;
  const n = G.round, fy = fieldTop(), fb = fieldBot();
  const bushes = Math.min(4, Math.floor(n / 2));
  for (let i = 0; i < bushes; i++) {
    for (let tries = 0; tries < 30; tries++) {
      const r = rand(16, 26) * K, x = rand(r + 10, W - r - 10), y = rand(p.y2 + 60 * K, fb - 120 * K);
      if (G.rocks.every((b) => hyp(b.x - x, b.y - y) > b.r + r + 40) && Math.abs(x - (p.gx1 + p.gx2) / 2) > 50 * K + r) {
        G.rocks.push({ x, y, r, seed: Math.random() * 1e9 }); break;
      }
    }
  }
}

function fenceSegs() {
  const p = G.pen;
  return [[p.x1, p.y1, p.x1, p.y2], [p.x2, p.y1, p.x2, p.y2], [p.x1, p.y2, p.gx1, p.y2], [p.gx2, p.y2, p.x2, p.y2], [p.x1, p.y1, p.x2, p.y1]];
}
function pushOutSeg(o, r, s) {
  const [ax, ay, bx, by] = s, dx = bx - ax, dy = by - ay;
  const t = clamp(((o.x - ax) * dx + (o.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  const cx = ax + dx * t, cy = ay + dy * t, d = hyp(o.x - cx, o.y - cy);
  if (d < r && d > 0.0001) {
    const nx = (o.x - cx) / d, ny = (o.y - cy) / d;
    o.x = cx + nx * r; o.y = cy + ny * r;
    const vn = o.vx * nx + o.vy * ny; if (vn < 0) { o.vx -= vn * nx * 1.3; o.vy -= vn * ny * 1.3; }
  }
}
function inPen(o, m = 0) { const p = G.pen; return o.x > p.x1 + m && o.x < p.x2 - m && o.y > p.y1 + m && o.y < p.y2 - m; }

// ---------------------------------------------------------------- input: drag = run (trackpad style), tap = bark
let drag = null;
function down(e) {
  e.preventDefault();
  if (menu) return;
  Arcade.unlock();
  if (state === 'title') { start(); return; }
  if (state === 'dead') { if (deadT > 0.9) { newGame(); start(); } return; }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 };
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}
function move(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY; drag.moved += hyp(dx, dy);
  if (state !== 'play' && state !== 'clear') return;
  const d = G.dog, gain = 1.7;
  d.tx = clamp(d.tx + dx * gain, 12, W - 12);
  d.ty = clamp(d.ty + dy * gain, fieldTop() + 8, fieldBot() - 10);
}
function up(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const quick = performance.now() - drag.t < 320 && drag.moved < 12;
  drag = null;
  if (quick && state === 'play') bark();
}
cv.addEventListener('pointerdown', down);
cv.addEventListener('pointermove', move);
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', () => { drag = null; });

function start() {
  state = 'play'; deadT = 0;
  startRound();
  Arcade.buzz('click');
}

function bark() {
  if (G.barkCd > 0) { Arcade.buzz('nope'); return; }
  G.bark = 0.45; G.barkCd = 0.9;
  const d = G.dog, R = 135 * K;
  for (const s of G.sheep) {
    if (s.penned) continue;
    const dist = hyp(s.x - d.x, s.y - d.y);
    if (dist < R) {
      const k = (1 - dist / R) * (s.kind === 'black' ? 330 : 240) * K;
      s.vx += (s.x - d.x) / (dist || 1) * k; s.vy += (s.y - d.y) / (dist || 1) * k; s.pop = 1;
    }
  }
  for (const w of G.wolves) if (!w.flee && hyp(w.x - d.x, w.y - d.y) < R * 1.25) scareWolf(w);
  Arcade.noise(0.07, 0.18, 500); Arcade.tone(330, 0.08, 'sawtooth', 0.08, 180); Arcade.tone(300, 0.09, 'sawtooth', 0.07, 160, 0.12);
  Arcade.buzz('click');
}
function scareWolf(w) {
  w.flee = true; addScore(20, w.x, w.y - 18, 'SCARED OFF');
  Arcade.tone(220, 0.25, 'triangle', 0.1, 520); Arcade.buzz('build');
}
function addScore(v, x, y, label) {
  G.score += v; scorePop = 1;
  G.floats.push({ x, y, s: label ? `${label} +${v}` : `+${v}`, col: label ? '#ffd166' : '#fff', t: 0, life: 1, big: label ? 1 : 0 });
}

// ---------------------------------------------------------------- update
function update(dt) {
  G.t += dt;
  G.shake = Math.max(0, G.shake - dt * 3); G.flash = Math.max(0, G.flash - dt * 1.5);
  G.bark = Math.max(0, G.bark - dt); G.barkCd = Math.max(0, G.barkCd - dt);
  const fy = fieldTop(), fb = fieldBot(), segs = fenceSegs(), p = G.pen;

  if (state === 'play') {
    G.clock -= dt;
    if (G.clock < 6 && Math.ceil(G.clock) !== G.lowTick) { G.lowTick = Math.ceil(G.clock); Arcade.tone(880, 0.05, 'square', 0.06); Arcade.buzz('click'); }
    if (G.clock <= 0) { G.clock = 0; die("Time's up"); }
  }
  if (state === 'clear') {
    G.clearT += dt;
    if (G.clearT > 1.7) { state = 'play'; startRound(); }
  }

  // dog runs to where your thumb has steered it
  const d = G.dog, maxV = 290 * K;
  let ex = d.tx - d.x, ey = d.ty - d.y, el = hyp(ex, ey);
  const want = el > 2 ? Math.min(maxV, el * 9) : 0;
  const wvx = el > 0 ? ex / el * want : 0, wvy = el > 0 ? ey / el * want : 0;
  d.vx += (wvx - d.vx) * Math.min(1, dt * 14); d.vy += (wvy - d.vy) * Math.min(1, dt * 14);
  d.x += d.vx * dt; d.y += d.vy * dt;
  const sp = hyp(d.vx, d.vy);
  if (sp > 15) { d.a = lerpAng(d.a, Math.atan2(d.vy, d.vx), Math.min(1, dt * 12)); d.step += sp * dt * 0.09; }
  // the dog can't go in the pen
  if (d.x > p.x1 - 10 && d.x < p.x2 + 10 && d.y < p.y2 + 12 * K) {
    d.y = p.y2 + 12 * K; d.ty = Math.max(d.ty, d.y);
  }
  for (const b of G.rocks) pushOutCircle(d, 11 * K, b);
  d.x = clamp(d.x, 10, W - 10); d.y = clamp(d.y, fy, fb - 6);

  // sheep: scared of the dog, like to stay together, drift about when calm
  const fear = 95 * K, R = 9 * K;
  const live = G.sheep.filter((s) => !s.penned);
  for (const s of G.sheep) {
    s.pop = Math.max(0, s.pop - dt * 3);
    s.bleatT -= dt;
    if (s.bleatT < 0) { s.bleatT = rand(3, 9); if (state === 'play' && Math.random() < 0.5) bleat(s); }
    let ax = 0, ay = 0;
    if (s.penned) {
      s.wander += rand(-2, 2) * dt;
      ax = Math.cos(s.wander) * 12; ay = Math.sin(s.wander) * 12;
    } else {
      const dx = s.x - d.x, dy = s.y - d.y, dist = hyp(dx, dy);
      const f = s.kind === 'black' ? fear * 0.65 : fear;
      if (dist < f) {
        const k = (1 - dist / f), push = (s.kind === 'black' ? 420 : 820) * K * (0.4 + k);
        ax += dx / (dist || 1) * push; ay += dy / (dist || 1) * push;
        if (k > 0.5 && s.pop < 0.1 && Math.random() < dt * 2) { s.pop = 0.6; }
      } else {
        s.wander += rand(-3, 3) * dt;
        const calm = (10 + G.round * 2.2) * K;
        ax += Math.cos(s.wander) * calm; ay += Math.sin(s.wander) * calm;
      }
      // flocking
      let cx = 0, cy = 0, cn = 0;
      for (const o of live) {
        if (o === s) continue;
        const ox = s.x - o.x, oy = s.y - o.y, od = hyp(ox, oy);
        if (od < R * 2.3 && od > 0.01) { const k = (R * 2.3 - od) * 30; ax += ox / od * k; ay += oy / od * k; }
        if (od < 70 * K) { cx += o.x; cy += o.y; cn++; }
      }
      if (cn) { ax += (cx / cn - s.x) * 1.4; ay += (cy / cn - s.y) * 1.4; }
      // wolves are scarier than dogs
      for (const w of G.wolves) {
        const wx = s.x - w.x, wy = s.y - w.y, wd = hyp(wx, wy);
        if (wd < 80 * K && !w.flee) { ax += wx / wd * 300; ay += wy / wd * 300; }
      }
      // the gate draws them in a little once they're close
      const gx = (p.gx1 + p.gx2) / 2, gd = hyp(s.x - gx, s.y - p.y2);
      if (gd < 60 * K && s.y > p.y2 - 4) { ax += (gx - s.x) * 3; ay -= 60; }
    }
    s.vx += ax * dt; s.vy += ay * dt;
    const fr = Math.pow(0.12, dt); s.vx *= fr; s.vy *= fr;
    const top = (s.kind === 'black' ? 105 : 150) * K * (s.penned ? 0.3 : 1), v = hyp(s.vx, s.vy);
    if (v > top) { s.vx *= top / v; s.vy *= top / v; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (v > 8) { s.a = lerpAng(s.a, Math.atan2(s.vy, s.vx), Math.min(1, dt * 6)); s.step += v * dt * 0.12; }
    for (const g of segs) pushOutSeg(s, R, g);
    for (const b of G.rocks) pushOutCircle(s, R, b);
    if (s.penned) { s.x = clamp(s.x, p.x1 + R + 2, p.x2 - R - 2); s.y = clamp(s.y, p.y1 + R + 2, p.y2 - R - 2); }
    else {
      if (s.x < R) { s.x = R; s.vx = Math.abs(s.vx); } if (s.x > W - R) { s.x = W - R; s.vx = -Math.abs(s.vx); }
      if (s.y < fy - 10) { s.y = fy - 10; s.vy = Math.abs(s.vy); } if (s.y > fb - R) { s.y = fb - R; s.vy = -Math.abs(s.vy); }
      if (state === 'play' && inPen(s, 2) && s.y < p.y2 - R) pen(s);
    }
  }

  // wolves slink in from the sides, go for the nearest sheep, and run off when barked at
  if (state === 'play') {
    G.wolfT -= dt;
    if (G.wolfT <= 0 && live.length > 1) {
      G.wolfT = Math.max(7, 15 - G.round) + rand(0, 4);
      const left = Math.random() < 0.5;
      G.wolves.push({ x: left ? -20 : W + 20, y: rand(fy + 140 * K, fb - 100 * K), vx: 0, vy: 0, a: left ? 0 : Math.PI, flee: false, step: 0, warn: 1.2 });
      Arcade.tone(160, 0.5, 'sawtooth', 0.05, 110); Arcade.buzz('nope');
    }
  }
  for (const w of G.wolves) {
    w.warn = Math.max(0, w.warn - dt);
    let tx, ty;
    if (w.flee) { tx = w.x < W / 2 ? -80 : W + 80; ty = w.y; }
    else {
      let bestD = 1e9, t = null;
      for (const s of live) { const dd = hyp(s.x - w.x, s.y - w.y); if (dd < bestD) { bestD = dd; t = s; } }
      if (!t) { w.flee = true; continue; }
      tx = t.x; ty = t.y;
      if (bestD < 14 * K) eat(w, t);
      if (hyp(w.x - d.x, w.y - d.y) < 34 * K) scareWolf(w);
    }
    const sp2 = (w.flee ? 230 : 70 + G.round * 4) * K * (w.warn > 0 ? 0.4 : 1), ux = tx - w.x, uy = ty - w.y, ul = hyp(ux, uy) || 1;
    w.vx += (ux / ul * sp2 - w.vx) * Math.min(1, dt * 5); w.vy += (uy / ul * sp2 - w.vy) * Math.min(1, dt * 5);
    w.x += w.vx * dt; w.y += w.vy * dt;
    w.a = lerpAng(w.a, Math.atan2(w.vy, w.vx), Math.min(1, dt * 8)); w.step += hyp(w.vx, w.vy) * dt * 0.1;
    if (!w.flee) for (const g of segs) pushOutSeg(w, 11 * K, g);
  }
  G.wolves = G.wolves.filter((w) => !(w.flee && (w.x < -60 || w.x > W + 60)));

  for (const f of G.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.94; f.vy *= 0.94; }
  G.fx = G.fx.filter((f) => f.t < f.life);
  for (const f of G.floats) f.t += dt;
  G.floats = G.floats.filter((f) => f.t < f.life);
  if (G.mult > 1 && G.t - G.lastPen > 2.2) G.mult = 1;
}
function pushOutCircle(o, r, b) {
  const dx = o.x - b.x, dy = o.y - b.y, d = hyp(dx, dy), m = r + b.r;
  if (d < m && d > 0.001) { o.x = b.x + dx / d * m; o.y = b.y + dy / d * m; const vn = (o.vx * dx + o.vy * dy) / d; if (vn < 0) { o.vx -= vn * dx / d; o.vy -= vn * dy / d; } }
}
function lerpAng(a, b, k) { let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * k; }

function bleat(s) {
  const f = s.kind === 'black' ? 260 : s.kind === 'gold' ? 620 : 420 + Math.random() * 80;
  Arcade.tone(f, 0.22, 'triangle', 0.035, f * 0.85);
}
function pen(s) {
  s.penned = true;
  G.mult = G.t - G.lastPen < 2.2 ? Math.min(8, G.mult + 1) : 1; G.lastPen = G.t;
  G.bestMult = Math.max(G.bestMult, G.mult);
  const gold = s.kind === 'gold', base = gold ? 50 : s.kind === 'black' ? 20 : 10;
  G.herded++; G.penned++;
  G.clock += gold ? 4 : 1.5;
  addScore(base * G.mult, s.x, s.y - 16, G.mult > 1 ? `x${G.mult}` : '');
  for (let i = 0; i < 10; i++) G.fx.push({ x: s.x, y: s.y, vx: rand(-90, 90), vy: rand(-90, 60), t: 0, life: rand(0.4, 0.8), r: rand(3, 6) * K, col: gold ? '#ffe27a' : '#ffffff' });
  Arcade.tone(660 + G.mult * 70, 0.08, 'triangle', 0.12); Arcade.tone(990 + G.mult * 70, 0.1, 'triangle', 0.08, 0, 0.06);
  Arcade.buzz(G.mult >= 3 ? 'build' : 'click');
  if (G.sheep.every((o) => o.penned)) clearRound();
}
function eat(w, s) {
  G.sheep.splice(G.sheep.indexOf(s), 1);
  w.flee = true; G.shake = 0.6; G.mult = 1; G.clock = Math.max(0.5, G.clock - 3);
  for (let i = 0; i < 14; i++) G.fx.push({ x: s.x, y: s.y, vx: rand(-120, 120), vy: rand(-120, 120), t: 0, life: rand(0.5, 0.9), r: rand(3, 6) * K, col: i % 3 ? '#f4f1ea' : '#d94a4a' });
  G.floats.push({ x: s.x, y: s.y - 14, s: 'LOST A SHEEP  -3s', col: '#ff8a6a', t: 0, life: 1.3, big: 1 });
  Arcade.noise(0.3, 0.2, 300); Arcade.tone(200, 0.3, 'sawtooth', 0.08, 70); Arcade.buzz('boom');
  if (G.sheep.length && G.sheep.every((o) => o.penned)) clearRound();
  else if (!G.sheep.length) clearRound();
}
function clearRound() {
  state = 'clear'; G.clearT = 0; G.cleared++;
  const bonus = 25 * G.round;
  G.score += bonus; G.clock += 6; scorePop = 1; G.flash = 0.8;
  G.clearBonus = bonus;
  G.wolves.forEach((w) => { w.flee = true; });
  Arcade.buzz('win');
  [523, 659, 784, 1047].forEach((f, i) => Arcade.tone(f, 0.14, 'triangle', 0.11, 0, i * 0.08));
}
function die(why) {
  state = 'dead'; deadT = 0; G.why = why; G.shake = 0.5; drag = null;
  const prev = best; best = Arcade.best('muster', G.score); G.newBest = G.score > prev && G.score > 0;
  Arcade.tone(392, 0.2, 'triangle', 0.1); Arcade.tone(330, 0.2, 'triangle', 0.1, 0, 0.18); Arcade.tone(247, 0.5, 'triangle', 0.1, 0, 0.36);
  Arcade.buzz('lose');
}

// ---------------------------------------------------------------- drawing
function shadow(x, y, rx, ry) { ctx.fillStyle = 'rgba(20,40,10,.28)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 4, rx, ry, 0, 0, 7); ctx.fill(); }
function drawSheep(s) {
  const R = 9 * K * (1 + s.pop * 0.15), bob = Math.abs(Math.sin(s.step)) * 1.5 * K;
  const body = s.kind === 'black' ? '#3d3843' : s.kind === 'gold' ? '#ffd65a' : '#f6f2ea';
  const shade = s.kind === 'black' ? '#2a262f' : s.kind === 'gold' ? '#e0a92e' : '#d9d2c4';
  shadow(s.x, s.y, R * 1.1, R * 0.8);
  ctx.save(); ctx.translate(s.x, s.y - bob); ctx.rotate(s.a);
  // legs peeking out
  ctx.fillStyle = '#2b2730';
  const lg = Math.sin(s.step * 2) * 2 * K;
  for (const [lx, ly] of [[R * 0.6, R * 0.75], [R * 0.6, -R * 0.75], [-R * 0.6, R * 0.75], [-R * 0.6, -R * 0.75]]) { ctx.beginPath(); ctx.arc(lx + (ly > 0 ? lg : -lg), ly, 2 * K, 0, 7); ctx.fill(); }
  const r = rng(s.seed);
  ctx.fillStyle = shade; ctx.beginPath(); ctx.ellipse(0, 1, R * 1.15, R * 0.95, 0, 0, 7); ctx.fill();
  ctx.fillStyle = body;
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.45, R * (0.48 + r() * 0.12), 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.arc(0, 0, R * 0.6, 0, 7); ctx.fill();
  // head
  ctx.fillStyle = s.kind === 'black' ? '#141217' : '#2b2730';
  ctx.beginPath(); ctx.ellipse(R * 1.05, 0, R * 0.48, R * 0.38, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(R * 0.85, R * 0.4, R * 0.28, R * 0.13, 0.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(R * 0.85, -R * 0.4, R * 0.28, R * 0.13, -0.6, 0, 7); ctx.fill();
  ctx.restore();
  if (s.kind === 'gold') {
    const t = G ? G.t : 0; ctx.fillStyle = `rgba(255,250,200,${0.5 + 0.5 * Math.sin(t * 6 + s.seed)})`;
    star(s.x + R * 0.6, s.y - R * 1.1, 3 * K);
  }
}
function star(x, y, s) { ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.lineTo(x + s * 0.6, y); ctx.lineTo(x, y + s * 2); ctx.lineTo(x - s * 0.6, y); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - s * 2, y); ctx.lineTo(x, y + s * 0.6); ctx.lineTo(x + s * 2, y); ctx.lineTo(x, y - s * 0.6); ctx.closePath(); ctx.fill(); }

function drawDog(d, wolf) {
  const L = (wolf ? 15 : 13) * K, bob = Math.abs(Math.sin(d.step)) * 1.2 * K;
  shadow(d.x, d.y, L * 1.1, L * 0.6);
  ctx.save(); ctx.translate(d.x, d.y - bob); ctx.rotate(d.a);
  const fur = wolf ? '#7d828c' : '#232227', back = wolf ? '#5d616a' : '#151418', light = wolf ? '#b9bdc4' : '#f2efe8';
  const lg = Math.sin(d.step * 2) * 3 * K;
  ctx.fillStyle = back;
  for (const [lx, ly, s] of [[L * 0.55, L * 0.42, 1], [L * 0.55, -L * 0.42, -1], [-L * 0.55, L * 0.42, -1], [-L * 0.55, -L * 0.42, 1]]) { ctx.beginPath(); ctx.ellipse(lx + lg * s, ly, 3 * K, 2.2 * K, 0, 0, 7); ctx.fill(); }
  // tail wags (the wolf's just hangs)
  const wag = wolf ? 0 : Math.sin(performance.now() / 70) * 0.6;
  ctx.save(); ctx.translate(-L * 0.9, 0); ctx.rotate(Math.PI + wag);
  ctx.fillStyle = fur; ctx.beginPath(); ctx.ellipse(L * 0.4, 0, L * 0.45, L * 0.14, 0, 0, 7); ctx.fill();
  if (!wolf) { ctx.fillStyle = light; ctx.beginPath(); ctx.arc(L * 0.8, 0, L * 0.12, 0, 7); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = fur; ctx.beginPath(); ctx.ellipse(0, 0, L, L * 0.5, 0, 0, 7); ctx.fill();
  if (!wolf) { ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(L * 0.55, 0, L * 0.32, L * 0.38, 0, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = back; ctx.beginPath(); ctx.ellipse(-L * 0.1, 0, L * 0.7, L * 0.22, 0, 0, 7); ctx.fill(); }
  // head
  ctx.fillStyle = fur; ctx.beginPath(); ctx.ellipse(L * 1.0, 0, L * 0.42, L * 0.36, 0, 0, 7); ctx.fill();
  ctx.fillStyle = wolf ? light : light; ctx.beginPath(); ctx.ellipse(L * 1.3, 0, L * 0.22, wolf ? L * 0.14 : L * 0.12, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(L * 1.5, 0, L * 0.07, 0, 7); ctx.fill();
  ctx.fillStyle = back;
  for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(L * 0.85, s * L * 0.2); ctx.lineTo(L * (wolf ? 0.7 : 0.75), s * L * (wolf ? 0.55 : 0.48)); ctx.lineTo(L * 1.05, s * L * 0.3); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = wolf ? '#ffd23a' : '#111';
  for (const s of [1, -1]) { ctx.beginPath(); ctx.arc(L * 1.12, s * L * 0.14, L * 0.055, 0, 7); ctx.fill(); }
  ctx.restore();
}

function drawBush(b) {
  const r = rng(b.seed);
  shadow(b.x, b.y, b.r * 1.05, b.r * 0.85);
  ctx.fillStyle = '#2d6a2a'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = r() * 7, d = r() * b.r * 0.5;
    ctx.fillStyle = i % 2 ? '#3c8735' : '#357a30'; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d - 2, b.r * (0.4 + r() * 0.25), 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#e0465a';
  for (let i = 0; i < 4; i++) { const a = r() * 7, d = r() * b.r * 0.7; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 1.8 * K, 0, 7); ctx.fill(); }
}

function drawPen() {
  const p = G.pen;
  // hay floor
  ctx.fillStyle = '#c9a85a'; ctx.fillRect(p.x1, p.y1, p.x2 - p.x1, p.y2 - p.y1);
  const r = rng(3);
  ctx.strokeStyle = 'rgba(140,105,40,.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < (p.x2 - p.x1) * (p.y2 - p.y1) / 60; i++) {
    const x = p.x1 + r() * (p.x2 - p.x1), y = p.y1 + r() * (p.y2 - p.y1), a = r() * 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); ctx.stroke();
  }
  // gate glow: shows where they go in
  const gp = 0.5 + 0.5 * Math.sin(G.t * 4);
  const gr = ctx.createLinearGradient(0, p.y2, 0, p.y2 + 46 * K);
  gr.addColorStop(0, `rgba(255,236,150,${0.35 + 0.25 * gp})`); gr.addColorStop(1, 'rgba(255,236,150,0)');
  ctx.fillStyle = gr; ctx.fillRect(p.gx1, p.y2, p.gx2 - p.gx1, 46 * K);
  ctx.fillStyle = `rgba(255,240,170,${0.6 + 0.4 * gp})`;
  const cx = (p.gx1 + p.gx2) / 2;
  for (let i = 0; i < 2; i++) { const y = p.y2 + 18 * K + i * 11 * K - gp * 3; ctx.beginPath(); ctx.moveTo(cx - 9 * K, y + 6 * K); ctx.lineTo(cx, y); ctx.lineTo(cx + 9 * K, y + 6 * K); ctx.lineWidth = 3 * K; ctx.strokeStyle = ctx.fillStyle; ctx.stroke(); }
  // fence
  for (const [ax, ay, bx, by] of fenceSegs()) {
    if (ay === by && ay === p.y1) continue;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 6 * K; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#a8743f'; ctx.lineWidth = 3.4 * K; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    const len = hyp(bx - ax, by - ay), n = Math.max(1, Math.round(len / (26 * K)));
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n;
      ctx.fillStyle = '#4a2e16'; ctx.fillRect(x - 4 * K, y - 4 * K, 8 * K, 8 * K);
      ctx.fillStyle = '#8a5a2e'; ctx.fillRect(x - 3 * K, y - 3 * K, 6 * K, 6 * K);
    }
  }
  // count on the pen's back wall
  const left = G.sheep.length - G.penned;
  ctx.font = `800 ${13 * K}px "Exo 2", sans-serif`; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(70,45,15,.55)'; ctx.fillText(`${G.penned} / ${G.sheep.length}`, (p.x1 + p.x2) / 2, p.y1 + 18 * K);
  void left;
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!grass) grass = paintGrass();
  const sh = G.shake * 6;
  const ox = sh ? rand(-sh, sh) : 0, oy = sh ? rand(-sh, sh) : 0;
  ctx.save(); ctx.translate(ox, oy);
  ctx.drawImage(grass, 0, 0, W, H);
  if (state !== 'title' && G.pen) {
    drawPen();
    for (const b of G.rocks) drawBush(b);
    // bark ring
    if (G.bark > 0) {
      const k = 1 - G.bark / 0.45;
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(G.dog.x, G.dog.y, 20 + k * 120 * K, 0, 7); ctx.stroke();
    }
    // where the dog is heading
    const d = G.dog, far = hyp(d.tx - d.x, d.ty - d.y);
    if (far > 14 && state === 'play') { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.tx, d.ty, 7 * K, 0, 7); ctx.stroke(); }
    const all = [...G.sheep.map((s) => ({ y: s.y, f: () => drawSheep(s) })), ...G.wolves.map((w) => ({ y: w.y, f: () => drawDog(w, true) })), { y: d.y, f: () => drawDog(d, false) }];
    all.sort((a, b) => a.y - b.y).forEach((o) => o.f());
    for (const w of G.wolves) if (w.warn > 0 && Math.floor(w.warn * 8) % 2 === 0) txt('!', clamp(w.x, 20, W - 20), w.y - 18, 26, '#ff5a4a');
  } else {
    drawTitleScene();
  }
  for (const f of G.fx) { ctx.globalAlpha = 1 - f.t / f.life; ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + f.t / f.life), 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const f of G.floats) {
    const k = f.t / f.life;
    ctx.globalAlpha = 1 - k * k;
    txt(f.s, f.x, f.y - k * 30, f.big === 2 ? 34 : f.big ? 17 : 15, f.col);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,250,220,${G.flash * 0.25})`; ctx.fillRect(0, 0, W, H); }
}

// title: a little flock grazing with the dog lying by them
const titleFlock = [];
function drawTitleScene() {
  if (!titleFlock.length) for (let i = 0; i < 7; i++) titleFlock.push({ x: 0, y: 0, ox: rand(-70, 70), oy: rand(-40, 40), a: rand(0, 7), step: 0, pop: 0, kind: i === 6 ? 'gold' : i === 5 ? 'black' : 'white', seed: i * 999 + 1 });
  const cx = W / 2, cy = H * 0.52, t = performance.now() / 1000;
  for (const s of titleFlock) { s.x = cx + s.ox * K + Math.sin(t * 0.5 + s.seed) * 6; s.y = cy + s.oy * K; s.a += Math.sin(t + s.seed) * 0.005; }
  [...titleFlock].sort((a, b) => a.y - b.y).forEach(drawSheep);
  drawDog({ x: cx + 10, y: cy + 90 * K, a: -Math.PI / 2, step: 0 }, false);
}

function txt(s, x, y, size, col, weight = 800, align = 'center') {
  ctx.font = `${weight} ${size}px "Exo 2", sans-serif`; ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(s, x + 1, y + 1.5);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function panel(x, y, w, h, r = 18) {
  ctx.fillStyle = 'rgba(18,30,14,.93)'; ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
}

function hud(dt) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const top = safeTop(), now = performance.now() / 1000;
  scorePop = Math.max(0, scorePop - dt * 4);
  if (state === 'play' || state === 'clear') {
    // a dark band behind the HUD so it reads over the grass
    const bg = ctx.createLinearGradient(0, 0, 0, top + 108); bg.addColorStop(0, 'rgba(15,30,12,.75)'); bg.addColorStop(1, 'rgba(15,30,12,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, top + 108);
    ctx.save(); ctx.translate(W / 2, top + 38); ctx.scale(1 + scorePop * 0.2, 1 + scorePop * 0.2); txt(G.score, 0, 12, 36, '#fff'); ctx.restore();
    txt(`ROUND ${G.round}`, W / 2, top + 68, 12, '#d8f0c0', 800);
    // the clock
    const bw = Math.min(220, W - 150), bx = W / 2 - bw / 2, by = top + 78, k = clamp(G.clock / 40, 0, 1);
    const low = G.clock < 6, col = low ? (Math.floor(now * 4) % 2 ? '#ff5a4a' : '#ffb04a') : G.clock < 12 ? '#ffd166' : '#8ef07a';
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.roundRect(bx, by, bw, 9, 5); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(9, bw * k), 9, 5); ctx.fill();
    txt(`${Math.ceil(G.clock)}s`, bx + bw + 8, by + 9, 13, col, 800, 'left');
    if (G.mult > 1 && state === 'play') {
      const k2 = clamp(1 - (G.t - G.lastPen) / 2.2, 0, 1);
      ctx.globalAlpha = 0.4 + 0.6 * k2; txt(`COMBO x${G.mult}`, W / 2, by + 30, 15, '#ffd166'); ctx.globalAlpha = 1;
    }
    // bark readiness, bottom corner away from the menu
    if (state === 'play' && G.round <= 2 && G.t < 14) {
      ctx.globalAlpha = 0.75; txt('drag anywhere to run · tap to bark', W / 2, H - safeBottom() - 20, 13, '#fff', 700); ctx.globalAlpha = 1;
    }
  }
  if (state === 'clear') {
    const k = Math.min(1, G.clearT / 0.3), y = H * 0.45;
    ctx.globalAlpha = Math.min(1, (1.7 - G.clearT) * 3);
    ctx.save(); ctx.translate(W / 2, y); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    panel(-130, -46, 260, 92, 20);
    txt('FIELD CLEARED!', 0, -10, 26, '#ffe27a');
    txt(`+${G.clearBonus}  ·  +6s`, 0, 22, 16, '#d8f0c0', 700);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (state === 'title') {
    const y0 = top + Math.max(70, H * 0.12);
    txt('MUSTER', W / 2, y0, 50, '#ffffff', 800);
    txt('Drag anywhere to steer your sheepdog.', W / 2, y0 + 36, 15, '#eef5e4', 600);
    txt('Tap to bark. Herd every sheep into the pen.', W / 2, y0 + 58, 15, '#eef5e4', 600);
    txt('Each sheep buys time. Quick pens build a combo.', W / 2, y0 + 84, 14, '#ffd166', 700);
    txt('Bark at wolves to chase them off!', W / 2, y0 + 104, 14, '#ffb4a0', 700);
    const by = H - safeBottom() - Math.max(90, H * 0.14);
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 3.5); txt('TAP TO START', W / 2, by, 22, '#fff'); ctx.globalAlpha = 1;
    txt(`best ${best}`, W / 2, by + 28, 14, '#d8f0c0', 600);
  }
  if (state === 'dead' && deadT > 0.35) {
    const k = Math.min(1, (deadT - 0.35) / 0.35), ease = 1 - Math.pow(1 - k, 3);
    ctx.fillStyle = `rgba(8,16,6,${0.6 * ease})`; ctx.fillRect(0, 0, W, H);
    const pw = Math.min(330, W - 32), ph = 260, px = W / 2 - pw / 2, py = Math.max(top + 70, H * 0.42 - ph / 2) + (1 - ease) * 30;
    ctx.globalAlpha = ease; panel(px, py, pw, ph, 22);
    txt(G.why.toUpperCase(), W / 2, py + 34, 15, '#ffb04a', 800);
    const ck = clamp((deadT - 0.5) / 0.9, 0, 1), shown = Math.round(G.score * (1 - Math.pow(1 - ck, 3)));
    txt(shown, W / 2, py + 96, 54, '#fff');
    txt('SCORE', W / 2, py + 118, 11, '#9fb98f', 700);
    const cols = [[G.cleared, 'FIELDS'], [G.herded, 'SHEEP'], [`x${G.bestMult}`, 'BEST COMBO']];
    cols.forEach(([v, l], i) => {
      const x = px + pw * (i + 0.5) / 3;
      txt(String(v), x, py + 166, 24, '#d8f0c0'); txt(l, x, py + 184, 10.5, '#9fb98f', 700);
    });
    if (G.newBest && ck >= 1) {
      txt('NEW BEST!', W / 2, py + 228, 20, `hsl(${(now * 120) % 360},90%,70%)`);
      if (!G.confetti) {
        G.confetti = true; Arcade.buzz('win');
        [784, 1047, 1568].forEach((f, i) => Arcade.tone(f, 0.12, 'triangle', 0.1, 0, i * 0.1));
        for (let i = 0; i < 50; i++) G.fx.push({ x: W / 2 + rand(-50, 50), y: py + 90, vx: rand(-260, 260), vy: rand(-300, 80), t: 0, life: rand(1, 1.8), r: rand(2, 4), col: ['#ffd166', '#ffffff', '#8ef07a', '#ff9ab8'][i % 4] });
      }
    } else txt(`best ${best}`, W / 2, py + 228, 15, '#9fb98f', 600);
    ctx.globalAlpha = 1;
    if (deadT > 0.9) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 3.5); txt('TAP TO HERD AGAIN', W / 2, H - safeBottom() - Math.max(70, H * 0.11), 20, '#fff'); ctx.globalAlpha = 1; }
  }
}

// ---------------------------------------------------------------- loop
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); drag = null; menu = Arcade.menu(); const c = menu.close; menu.close = (i) => { menu = null; c(i); }; };
window.addEventListener('keydown', (e) => {
  if (menu) return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (state === 'play') bark(); else down({ preventDefault() {}, pointerId: -1, clientX: 0, clientY: 0 }); }
});
document.addEventListener('visibilitychange', () => { drag = null; });

newGame(); resize();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!menu && !document.hidden) {
    if (state === 'play' || state === 'clear' || state === 'dead') update(state === 'dead' ? dt * 0.3 : dt);
    if (state === 'dead') deadT += dt;
  }
  draw(); hud(dt);
}
requestAnimationFrame(frame);
window.MusterDebug = { get G() { return G; }, get state() { return state; }, bark, die, update };
