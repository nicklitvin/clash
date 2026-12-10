// Orbit Hop: you circle a planet. Tap to let go and fly off in a straight line; get caught by the
// next planet's gravity or drift into the dark. Quick hops build a streak.
'use strict';
Arcade.enter('orbit');
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const WW = 400;   // the world is 400 units wide, whatever the screen
let scale = 1, VH = 700, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  scale = innerWidth / WW; VH = innerHeight / scale;
}
window.addEventListener('resize', resize); resize();

const COLS = ['#c58bff', '#35f0ff', '#3dffa8', '#ffd23f', '#ff8a3d', '#ff4fd8', '#7dd3ff'];
const rand = (a, b) => a + Math.random() * (b - a);
let G, state = 'title', deadT = 0, best = Arcade.best('orbit');
const stars = Array.from({ length: 90 }, () => ({ x: Math.random() * WW, y: Math.random() * 2000, z: rand(0.15, 0.6), s: rand(0.6, 1.8) }));

function newGame() {
  G = { planets: [], rocks: [], gems: [], fx: [], score: 0, streak: 0, camY: 0, t: 0, n: 0, landT: 0, shake: 0 };
  const p0 = { x: WW / 2, y: 0, r: 34, well: 96, col: COLS[0], kind: 'home', visited: true, id: 0 };
  G.planets.push(p0);
  G.camY = p0.y - VH * 0.68;
  for (let i = 0; i < 5; i++) addPlanet();
  G.me = { mode: 'orbit', p: p0, a: Math.PI / 2, rad: p0.r + 18, dir: 1, x: 0, y: 0, vx: 0, vy: 0, flyT: 0, from: p0, trail: [] };
}
function addPlanet() {
  const prev = G.planets[G.planets.length - 1], n = ++G.n;
  const diff = Math.min(1, n / 40);
  let x, y, tries = 0;
  do { x = rand(70, WW - 70); y = prev.y - rand(170, 230 + diff * 60); tries++; } while (Math.hypot(x - prev.x, y - prev.y) < 160 && tries < 20);
  const roll = Math.random();
  let kind = 'normal';
  if (n > 6 && roll < 0.18 + diff * 0.12) kind = 'moving';
  else if (n > 10 && roll < 0.32 + diff * 0.12) kind = 'unstable';
  else if (n > 14 && roll < 0.42 + diff * 0.1) kind = 'tiny';
  const r = kind === 'tiny' ? rand(14, 18) : rand(22, 36);
  const p = { x, y, bx: x, r, well: r + (kind === 'tiny' ? 46 : 62), col: kind === 'unstable' ? '#ff3b5c' : COLS[n % COLS.length], kind, id: n,
    amp: kind === 'moving' ? rand(40, 90) : 0, ph: Math.random() * 7, spd: rand(0.6, 1.2), fuse: 0 };
  G.planets.push(p);
  // a gem halfway, sometimes off the straight line
  if (Math.random() < 0.55) G.gems.push({ x: (x + prev.x) / 2 + rand(-50, 50), y: (y + prev.y) / 2 + rand(-20, 20), got: false });
  // drifting rocks between planets later on
  if (n > 8 && Math.random() < 0.25 + diff * 0.35) G.rocks.push({ x: rand(0, WW), y: (y + prev.y) / 2 + rand(-30, 30), vx: rand(40, 90 + diff * 60) * (Math.random() < 0.5 ? -1 : 1), r: rand(7, 12), a: 0 });
}

function tap() {
  if (state === 'title') { newGame(); state = 'play'; Arcade.tone(440, 0.08, 'triangle', 0.15, 880); return; }
  if (state === 'dead') { if (deadT > 0.6) { newGame(); state = 'play'; Arcade.buzz('click'); } return; }
  const m = G.me;
  if (m.mode !== 'orbit') return;
  // let go: fly off along the tangent
  const sp = speed() * 1.35, tx = -Math.sin(m.a) * m.dir, ty = Math.cos(m.a) * m.dir;
  m.mode = 'fly'; m.vx = tx * sp; m.vy = ty * sp; m.flyT = 0; m.from = m.p;
  m.quick = G.t - G.landT < 1.1;
  Arcade.tone(520, 0.07, 'sine', 0.12, 900); Arcade.buzz('click');
}
const speed = () => Math.min(330, 200 + G.score * 2.2);

function die(why) {
  if (state !== 'play') return;
  state = 'dead'; deadT = 0; G.why = why;
  const m = G.me;
  for (let i = 0; i < 30; i++) { const a = Math.random() * 7, v = rand(40, 200); G.fx.push({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 0.9), col: '#fff' }); }
  G.shake = 12;
  const prev = best; best = Arcade.best('orbit', G.score); G.newBest = G.score > prev && G.score > 0;
  Arcade.noise(0.4, 0.25, 150); Arcade.tone(300, 0.4, 'sawtooth', 0.12, 60); Arcade.buzz('lose');
}

function update(dt) {
  G.t += dt;
  const m = G.me;
  for (const p of G.planets) {
    if (p.kind === 'moving') p.x = Math.max(p.r + 10, Math.min(WW - p.r - 10, p.bx + Math.sin(G.t * p.spd + p.ph) * p.amp));
  }
  for (const r of G.rocks) { r.x += r.vx * dt; r.a += dt * 2; if (r.x < -30) r.x = WW + 30; if (r.x > WW + 30) r.x = -30; }
  if (m.mode === 'orbit') {
    const p = m.p, target = Math.max(p.r + 14, Math.min(m.targetRad || m.rad, p.well - 8));
    m.rad += (target - m.rad) * Math.min(1, dt * 6);
    m.a += m.dir * speed() / m.rad * dt;
    m.x = p.x + Math.cos(m.a) * m.rad; m.y = p.y + Math.sin(m.a) * m.rad;
    if (p.kind === 'unstable') {
      p.fuse += dt;
      if (p.fuse > 2.2) { p.dead = true; for (let i = 0; i < 40; i++) { const a = Math.random() * 7, v = rand(60, 260); G.fx.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 1), col: p.col }); } die('The planet blew up'); }
    }
  } else if (state === 'play') {
    m.flyT += dt; m.x += m.vx * dt; m.y += m.vy * dt;
    for (const p of G.planets) {
      if (p === m.from && m.flyT < 0.45) continue;
      if (p.dead) continue;
      const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
      if (d < p.well) {
        // caught: orbit at the distance we came in, turning the way we were flying
        m.mode = 'orbit'; m.p = p; m.a = Math.atan2(dy, dx); m.rad = d; m.targetRad = Math.max(p.r + 16, d * 0.8);
        m.dir = dx * m.vy - dy * m.vx > 0 ? 1 : -1;
        G.landT = G.t;
        if (!p.visited) {
          p.visited = true;
          G.streak = m.quick ? G.streak + 1 : 0;
          const gain = 1 + Math.min(G.streak, 4);
          G.score += gain;
          G.fx.push({ text: gain > 1 ? `+${gain} STREAK` : '+1', x: p.x, y: p.y - p.r - 26, t: 0, life: 0.9, col: gain > 1 ? '#ffd23f' : '#fff' });
          Arcade.tone(660 + Math.min(G.streak, 6) * 90, 0.09, 'triangle', 0.14); Arcade.buzz('build');
          while (G.planets.length < 8 || G.planets[G.planets.length - 1].y > G.camY - VH) addPlanet();
        } else Arcade.tone(500, 0.06, 'triangle', 0.1);
        for (let i = 0; i < 12; i++) { const a = Math.random() * 7; G.fx.push({ x: m.x, y: m.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, t: 0, life: 0.4, col: p.col }); }
        break;
      }
      if (d < p.r + 4) { die('Crashed'); break; }
    }
    if (m.mode === 'fly' && (m.x < -30 || m.x > WW + 30 || m.y > G.camY + VH + 40 || m.flyT > 3.2)) die('Lost in space');
  }
  // gems and rocks
  for (const g of G.gems) if (!g.got && Math.hypot(g.x - m.x, g.y - m.y) < 20) { g.got = true; G.score += 1; G.fx.push({ text: '+1', x: g.x, y: g.y - 18, t: 0, life: 0.7, col: '#3dffa8' }); Arcade.tone(1200, 0.06, 'square', 0.08, 1800); }
  for (const r of G.rocks) if (state === 'play' && Math.hypot(r.x - m.x, r.y - m.y) < r.r + 6) die('Hit a rock');
  // trail
  m.trail.push([m.x, m.y]); if (m.trail.length > 26) m.trail.shift();
  // camera: keep the planet you're on low on the screen
  const focus = m.mode === 'orbit' ? m.p.y : m.y;
  const want = focus - VH * 0.66;
  if (want < G.camY) G.camY += (want - G.camY) * Math.min(1, dt * 3);
  // forget what fell off the bottom
  G.planets = G.planets.filter((p) => p.y < G.camY + VH + 200 || p === m.p);
  G.gems = G.gems.filter((g) => g.y < G.camY + VH + 100);
  G.rocks = G.rocks.filter((r) => r.y < G.camY + VH + 100);
  for (const f of G.fx) { f.t += dt; if (f.vx != null) { f.x += f.vx * dt; f.y += f.vy * dt; } }
  G.fx = G.fx.filter((f) => f.t < f.life);
  G.shake *= 0.9;
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#05050d'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  ctx.scale(scale, scale);
  const cam = G ? G.camY : 0;
  // parallax stars
  for (const s of stars) {
    const y = ((s.y - cam * s.z) % 2000 + 2000) % 2000;
    if (y > VH) continue;
    ctx.fillStyle = `rgba(200,210,255,${s.z})`; ctx.fillRect(s.x, y, s.s, s.s);
  }
  if (!G) return;
  ctx.save();
  if (G.shake > 0.3) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake));
  ctx.translate(0, -cam);
  const m = G.me;
  // gravity wells and planets
  for (const p of G.planets) {
    if (p.dead) continue;
    ctx.strokeStyle = p.col; ctx.globalAlpha = 0.18; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.well, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.save(); ctx.shadowColor = p.col; ctx.shadowBlur = 18;
    const grd = ctx.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.1, p.x, p.y, p.r);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.25, p.col); grd.addColorStop(1, '#14142c');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.restore();
    if (p.kind === 'unstable') {
      const k = Math.min(1, p.fuse / 2.2);
      ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); ctx.stroke();
      if (p.fuse > 0) { ctx.globalAlpha = 0.3 + 0.3 * Math.sin(G.t * 20); ctx.fillStyle = '#ff3b5c'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    }
    if (p.kind === 'moving') { ctx.strokeStyle = p.col; ctx.globalAlpha = 0.3; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x - p.r - 10, p.y); ctx.lineTo(p.x - p.r - 22, p.y); ctx.moveTo(p.x + p.r + 10, p.y); ctx.lineTo(p.x + p.r + 22, p.y); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  // gems
  for (const g of G.gems) {
    if (g.got) continue;
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(G.t * 2); ctx.shadowColor = '#3dffa8'; ctx.shadowBlur = 12; ctx.fillStyle = '#3dffa8';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // rocks
  for (const r of G.rocks) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a); ctx.strokeStyle = '#ff8a3d'; ctx.fillStyle = '#2a1a14'; ctx.lineWidth = 2;
    ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, rr = r.r * (0.75 + ((i * 37) % 5) / 10); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  // aim hint: where you'd go if you let go now
  if (state === 'play' && m.mode === 'orbit') {
    const tx = -Math.sin(m.a) * m.dir, ty = Math.cos(m.a) * m.dir;
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.setLineDash([3, 7]);
    ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + tx * 70, m.y + ty * 70); ctx.stroke(); ctx.setLineDash([]);
  }
  // trail and ship
  if (state !== 'dead') {
    ctx.lineCap = 'round';
    for (let i = 1; i < m.trail.length; i++) { ctx.strokeStyle = `rgba(53,240,255,${i / m.trail.length * 0.6})`; ctx.lineWidth = i / m.trail.length * 5; ctx.beginPath(); ctx.moveTo(...m.trail[i - 1]); ctx.lineTo(...m.trail[i]); ctx.stroke(); }
    ctx.save(); ctx.shadowColor = '#35f0ff'; ctx.shadowBlur = 16; ctx.fillStyle = '#eaffff'; ctx.beginPath(); ctx.arc(m.x, m.y, 7, 0, 7); ctx.fill(); ctx.restore();
  }
  // effects
  for (const f of G.fx) {
    const k = f.t / f.life; ctx.globalAlpha = 1 - k;
    if (f.text) { ctx.fillStyle = f.col; ctx.font = '800 18px "Exo 2", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.text, f.x, f.y - k * 24); }
    else { ctx.fillStyle = f.col; ctx.fillRect(f.x - 2, f.y - 2, 4, 4); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function hud() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = innerWidth, H = innerHeight, top = 18 + safeTop();
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  if (state === 'play' || state === 'dead') {
    ctx.font = '800 40px "Exo 2", sans-serif'; ctx.fillText(G.score, W / 2, top + 34);
    if (G.streak > 0 && state === 'play') { ctx.font = '700 14px "Exo 2", sans-serif'; ctx.fillStyle = '#ffd23f'; ctx.fillText(`STREAK x${1 + Math.min(G.streak, 4)}`, W / 2, top + 56); }
  }
  if (state === 'title') {
    title(W, H, 'ORBIT HOP', '#c58bff');
    ctx.font = '500 16px Inter, sans-serif'; ctx.fillStyle = '#aab1d6';
    lines(['Tap to let go of your planet.', 'Get caught by the next one.', 'Hop fast for a streak. Red planets explode!'], W / 2, H * 0.41);
    pulse('TAP TO START', W / 2, H * 0.86);
    ctx.font = '600 14px Inter, sans-serif'; ctx.fillStyle = '#aab1d6'; ctx.fillText(`Best: ${best}`, W / 2, H * 0.9);
  }
  if (state === 'dead' && deadT > 0.3) {
    ctx.fillStyle = 'rgba(5,5,13,.6)'; ctx.fillRect(0, 0, W, H);
    title(W, H, G.why.toUpperCase(), '#ff3b5c');
    ctx.font = '800 64px "Exo 2", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(G.score, W / 2, H * 0.5);
    ctx.font = '600 16px Inter, sans-serif'; ctx.fillStyle = G.newBest ? '#ffd23f' : '#aab1d6'; ctx.fillText(G.newBest ? 'NEW BEST!' : `Best: ${best}`, W / 2, H * 0.5 + 34);
    if (deadT > 0.6) pulse('TAP TO TRY AGAIN', W / 2, H * 0.7);
  }
}
function title(W, H, txt, col) { ctx.save(); ctx.font = '800 38px "Exo 2", sans-serif'; ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, H * 0.33); ctx.restore(); }
function lines(arr, x, y) { arr.forEach((l, i) => ctx.fillText(l, x, y + i * 24)); }
function pulse(txt, x, y) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 250); ctx.font = '800 20px "Exo 2", sans-serif'; ctx.fillStyle = '#35f0ff'; ctx.fillText(txt, x, y); ctx.globalAlpha = 1; }
const satEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
document.body.appendChild(satEl);
function safeTop() { return satEl.offsetHeight; }

let menu = null;
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); menu = Arcade.menu(); const c = menu.close; menu.close = (i) => { menu = null; c(i); }; };
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!menu) tap(); });
window.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!menu) tap(); } });

newGame();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!menu && !document.hidden) {
    if (state === 'play' || state === 'dead') update(dt);
    if (state === 'title') { G.t += dt; const m = G.me; m.a += m.dir * 1.6 * dt; m.x = m.p.x + Math.cos(m.a) * m.rad; m.y = m.p.y + Math.sin(m.a) * m.rad; m.trail.push([m.x, m.y]); if (m.trail.length > 26) m.trail.shift(); }
    if (state === 'dead') deadT += dt;
  }
  draw(); hud();
}
requestAnimationFrame(frame);
window.OrbitDebug = { get G() { return G; }, tap, update, get state() { return state; } };
