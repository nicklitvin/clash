// Neon Drift: your car is always drifting one way. Tap to flip the drift the other way.
// Stay on the winding road, grab gems, dodge barriers. It speeds up the further you go.
'use strict';
Arcade.enter('drift');
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const WW = 400;
let scale = 1, VH = 700, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  scale = innerWidth / WW; VH = innerHeight / scale;
}
window.addEventListener('resize', resize); resize();
const satEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
document.body.appendChild(satEl);
const rand = (a, b) => a + Math.random() * (b - a);

let G, state = 'title', deadT = 0, best = Arcade.best('drift');
const CAR_Y = 0.74;   // where the car sits on screen

function newGame() {
  G = { d: 0, x: WW / 2, lat: 0, steer: 0, ang: 0, gems: [], blocks: [], fx: [], marks: [], bonus: 0, t: 0, next: 400, p1: Math.random() * 7, p2: Math.random() * 7, p3: Math.random() * 7, flips: 0, shake: 0, combo: 0 };
}
// the road: centre line and width at distance d
function amp(d) { return Math.min(72, Math.max(0, (d - 250) * 0.03)); }
function cx(d) { const a = amp(d), h = Math.min(1, Math.max(0, (d - 3000) / 4000)); return WW / 2 + a * (0.6 * Math.sin(d * 0.0042 + G.p1) + 0.4 * Math.sin(d * 0.0097 + G.p2) + h * 0.25 * Math.sin(d * 0.019 + G.p3)); }
function rw(d) { return Math.max(96, 200 - d * 0.0065); }
const speed = () => Math.min(560, 270 + G.d * 0.013);

function spawnAhead() {
  while (G.next < G.d + VH * 1.4) {
    const d = G.next, w = rw(d);
    if (Math.random() < 0.6) G.gems.push({ d, off: rand(-0.32, 0.32) * w, got: false });
    if (d > 1200 && Math.random() < Math.min(0.55, 0.15 + d / 20000)) {
      const off = rand(-0.3, 0.3) * w;
      // keep a gap to drive through
      if (!G.gems.some((g) => Math.abs(g.d - d) < 40 && Math.abs(g.off - off) < 30)) G.blocks.push({ d: d + 90, off, w: Math.min(34, w * 0.26) });
    }
    G.next += rand(170, 260);
  }
}

function tap() {
  if (state === 'title') { newGame(); state = 'play'; Arcade.tone(330, 0.1, 'sawtooth', 0.1, 660); return; }
  if (state === 'dead') { if (deadT > 0.6) { newGame(); state = 'play'; Arcade.buzz('click'); } return; }
  G.steer = G.steer === 0 ? 1 : -G.steer; G.flips++;
  Arcade.tone(G.steer > 0 ? 300 : 360, 0.05, 'square', 0.05, 200); Arcade.buzz('click');
  for (let i = 0; i < 6; i++) G.fx.push({ x: G.x + rand(-8, 8), d: G.d - 14, vx: rand(-30, 30), vd: rand(-40, 0), t: 0, life: rand(0.3, 0.6), col: 'rgba(200,200,255,.5)', smoke: true });
}

function crash(why) {
  if (state !== 'play') return;
  state = 'dead'; deadT = 0; G.why = why; G.shake = 14;
  for (let i = 0; i < 36; i++) { const a = Math.random() * 7, v = rand(60, 260); G.fx.push({ x: G.x, d: G.d, vx: Math.cos(a) * v, vd: Math.sin(a) * v, t: 0, life: rand(0.4, 1), col: Math.random() < 0.5 ? '#3dffa8' : '#fff' }); }
  const score = scoreNow(), prev = best; best = Arcade.best('drift', score); G.newBest = score > prev && score > 0;
  Arcade.noise(0.5, 0.3, 120); Arcade.tone(200, 0.4, 'sawtooth', 0.12, 50); Arcade.buzz('lose');
}
const scoreNow = () => Math.floor(G.d / 10) + G.bonus;

function update(dt) {
  G.t += dt;
  if (state === 'play') {
    const v = speed();
    // lateral speed eases toward the drift direction: that's the whole control
    const target = G.steer * v * 0.56;
    G.lat += (target - G.lat) * Math.min(1, dt * 4.2);
    G.x += G.lat * dt; G.d += v * dt;
    G.ang = Math.atan2(G.lat, v);
    if (Math.random() < 0.9) G.marks.push({ x: G.x, d: G.d, t: G.t });
    const w = rw(G.d), off = G.x - cx(G.d), edge = w / 2 - 9;
    if (Math.abs(off) > edge) crash('Off the road');
    // gems
    for (const g of G.gems) if (!g.got && Math.abs(g.d - G.d) < 16 && Math.abs(cx(g.d) + g.off - G.x) < 18) {
      g.got = true; G.combo++; const gain = 10 * Math.min(G.combo, 5); G.bonus += gain;
      G.fx.push({ text: `+${gain}`, x: G.x, d: G.d + 30, t: 0, life: 0.8, col: '#3dffa8' });
      Arcade.tone(900 + Math.min(G.combo, 6) * 120, 0.06, 'square', 0.08, 1600); Arcade.buzz('build');
    }
    // a gem you drive past breaks the combo
    for (const g of G.gems) if (!g.got && !g.missed && g.d < G.d - 20) { g.missed = true; G.combo = 0; }
    for (const b of G.blocks) if (Math.abs(b.d - G.d) < 12 && Math.abs(cx(b.d) + b.off - G.x) < b.w / 2 + 8) crash('Hit a barrier');
    spawnAhead();
  } else if (state === 'dead') { G.d += 20 * dt; }
  G.gems = G.gems.filter((g) => g.d > G.d - VH);
  G.blocks = G.blocks.filter((b) => b.d > G.d - VH);
  G.marks = G.marks.filter((m) => G.t - m.t < 1.4 && m.d > G.d - VH);
  for (const f of G.fx) { f.t += dt; if (f.vx != null) { f.x += f.vx * dt; f.d += f.vd * dt; } }
  G.fx = G.fx.filter((f) => f.t < f.life);
  G.shake *= 0.9;
}

// screen y for a distance d (world units)
const sy = (d) => VH * CAR_Y - (d - G.d);

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#04040b'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  ctx.scale(scale, scale);
  if (!G) return;
  ctx.save();
  if (G.shake > 0.3) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake));
  // ground grid scrolling past
  ctx.strokeStyle = 'rgba(61,255,168,.06)'; ctx.lineWidth = 1;
  const gs = 40, off = (G.d % gs);
  for (let y = off; y < VH; y += gs) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WW, y); ctx.stroke(); }
  for (let x = 0; x <= WW; x += gs) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VH); ctx.stroke(); }
  // road
  const d0 = G.d - VH * (1 - CAR_Y) - 20, d1 = G.d + VH * CAR_Y + 20, step = 10;
  const L = [], R = [];
  for (let d = d0; d <= d1; d += step) { const c = cx(d), w = rw(d); L.push([c - w / 2, sy(d)]); R.push([c + w / 2, sy(d)]); }
  ctx.beginPath(); L.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]); ctx.closePath();
  ctx.fillStyle = '#0d0d22'; ctx.fill();
  // centre dashes
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 3; ctx.setLineDash([18, 22]); ctx.lineDashOffset = -G.d;
  ctx.beginPath(); for (let d = d0; d <= d1; d += step) { const y = sy(d); if (d === d0) ctx.moveTo(cx(d), y); else ctx.lineTo(cx(d), y); } ctx.stroke(); ctx.setLineDash([]);
  // glowing edges, colour shifts as you go
  const hue = (150 + G.d / 40) % 360, edgeCol = `hsl(${hue},100%,60%)`;
  ctx.save(); ctx.shadowColor = edgeCol; ctx.shadowBlur = 14; ctx.strokeStyle = edgeCol; ctx.lineWidth = 3;
  for (const side of [L, R]) { ctx.beginPath(); side.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
  ctx.restore();
  // tyre marks
  ctx.lineCap = 'round';
  for (let i = 1; i < G.marks.length; i++) {
    const a = G.marks[i - 1], b = G.marks[i], k = 1 - (G.t - b.t) / 1.4;
    if (b.d - a.d > 40) continue;
    ctx.strokeStyle = `rgba(255,79,216,${k * 0.35})`; ctx.lineWidth = 4;
    for (const s of [-6, 6]) { ctx.beginPath(); ctx.moveTo(a.x + s, sy(a.d)); ctx.lineTo(b.x + s, sy(b.d)); ctx.stroke(); }
  }
  // gems
  for (const g of G.gems) {
    if (g.got) continue;
    const x = cx(g.d) + g.off, y = sy(g.d);
    ctx.save(); ctx.translate(x, y); ctx.rotate(G.t * 2.5); ctx.shadowColor = '#3dffa8'; ctx.shadowBlur = 12; ctx.fillStyle = '#3dffa8';
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 0); ctx.lineTo(0, 9); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // barriers
  for (const b of G.blocks) {
    const x = cx(b.d) + b.off, y = sy(b.d);
    ctx.save(); ctx.shadowColor = '#ff3b5c'; ctx.shadowBlur = 12; ctx.fillStyle = '#3a0d18'; ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 2.5;
    ctx.fillRect(x - b.w / 2, y - 7, b.w, 14); ctx.strokeRect(x - b.w / 2, y - 7, b.w, 14);
    ctx.shadowBlur = 0; ctx.beginPath(); for (let i = -b.w / 2 + 6; i < b.w / 2; i += 10) { ctx.moveTo(x + i, y - 7); ctx.lineTo(x + i - 6, y + 7); } ctx.stroke(); ctx.restore();
  }
  // car
  if (state !== 'dead') {
    const y = sy(G.d);
    ctx.save(); ctx.translate(G.x, y); ctx.rotate(G.ang * 1.25);
    ctx.shadowColor = '#3dffa8'; ctx.shadowBlur = 18; ctx.fillStyle = '#0c2a20'; ctx.strokeStyle = '#3dffa8'; ctx.lineWidth = 2.5;
    roundRect(-10, -17, 20, 34, 6); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = '#3dffa8'; roundRect(-7, -8, 14, 9, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,200,.9)'; ctx.fillRect(-8, -18, 5, 3); ctx.fillRect(3, -18, 5, 3);
    ctx.fillStyle = '#ff3b5c'; ctx.fillRect(-8, 15, 5, 3); ctx.fillRect(3, 15, 5, 3);
    // headlight beams
    ctx.globalAlpha = 0.12; ctx.fillStyle = '#ffffc8'; ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(-30, -120); ctx.lineTo(30, -120); ctx.lineTo(8, -18); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    ctx.restore();
    // which way you're drifting
    if (state === 'play') { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = '800 18px "Exo 2", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(G.steer > 0 ? '›' : '‹', G.x + G.steer * 26, y + 6); }
  }
  // effects
  for (const f of G.fx) {
    const k = f.t / f.life; ctx.globalAlpha = 1 - k;
    if (f.text) { ctx.fillStyle = f.col; ctx.font = '800 18px "Exo 2", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.text, f.x, sy(f.d) - k * 24); }
    else if (f.smoke) { ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, sy(f.d), 4 + k * 10, 0, 7); ctx.fill(); }
    else { ctx.fillStyle = f.col; ctx.fillRect(f.x - 2, sy(f.d) - 2, 4, 4); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function hud() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = innerWidth, H = innerHeight, top = 18 + satEl.offsetHeight;
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  if (state === 'play' || state === 'dead') {
    ctx.font = '800 40px "Exo 2", sans-serif'; ctx.fillText(scoreNow(), W / 2, top + 34);
    if (state === 'play' && G.combo > 1) { ctx.font = '700 14px "Exo 2", sans-serif'; ctx.fillStyle = '#3dffa8'; ctx.fillText(`GEM COMBO x${Math.min(G.combo, 5)}`, W / 2, top + 56); }
  }
  if (state === 'title') {
    title(W, H, 'NEON DRIFT', '#3dffa8');
    ctx.font = '500 16px Inter, sans-serif'; ctx.fillStyle = '#aab1d6';
    ['Your car always drifts one way.', 'Tap to flip the drift.', 'Stay on the road, chain gems, dodge barriers.'].forEach((l, i) => ctx.fillText(l, W / 2, H * 0.42 + i * 24));
    pulse('TAP TO START', W / 2, H * 0.6);
    ctx.font = '600 14px Inter, sans-serif'; ctx.fillStyle = '#aab1d6'; ctx.fillText(`Best: ${best}`, W / 2, H * 0.66);
  }
  if (state === 'dead' && deadT > 0.3) {
    ctx.fillStyle = 'rgba(4,4,11,.6)'; ctx.fillRect(0, 0, W, H);
    title(W, H, G.why.toUpperCase(), '#ff3b5c');
    ctx.font = '800 64px "Exo 2", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(scoreNow(), W / 2, H * 0.5);
    ctx.font = '600 16px Inter, sans-serif'; ctx.fillStyle = G.newBest ? '#3dffa8' : '#aab1d6';
    ctx.fillText(G.newBest ? 'NEW BEST!' : `Best: ${best}`, W / 2, H * 0.5 + 34);
    ctx.fillStyle = '#aab1d6'; ctx.fillText(`${Math.floor(G.d / 10)} m · ${G.flips} drifts`, W / 2, H * 0.5 + 58);
    if (deadT > 0.6) pulse('TAP TO TRY AGAIN', W / 2, H * 0.7);
  }
}
function title(W, H, txt, col) { ctx.save(); ctx.font = '800 38px "Exo 2", sans-serif'; ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, H * 0.3); ctx.restore(); }
function pulse(txt, x, y) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 250); ctx.font = '800 20px "Exo 2", sans-serif'; ctx.fillStyle = '#35f0ff'; ctx.fillText(txt, x, y); ctx.globalAlpha = 1; }

let menu = null;
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); menu = Arcade.menu(); const c = menu.close; menu.close = (i) => { menu = null; c(i); }; };
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!menu) tap(); });
window.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!menu) tap(); } });

newGame(); spawnAhead();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!menu && !document.hidden) {
    if (state === 'play' || state === 'dead') update(dt);
    if (state === 'title') { G.t += dt; G.d += 120 * dt; G.x = cx(G.d) + Math.sin(G.t * 1.5) * 30; G.ang = Math.cos(G.t * 1.5) * 0.3; spawnAhead(); }
    if (state === 'dead') deadT += dt;
  }
  draw(); hud();
}
requestAnimationFrame(frame);
window.DriftDebug = { get G() { return G; }, tap, update, get state() { return state; }, cx, rw };
