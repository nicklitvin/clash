// Orbit Hop: you're Blip, a little space critter circling a sleepy planet. Tap to let go and fly off
// in a straight line; get caught by the next planet's gravity or drift into the dark. Quick hops build
// a streak, star candies add up across games and unlock new looks.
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

const PASTEL = ['#b5a8ff', '#8fe3ff', '#9dffcf', '#ffe08a', '#ffb38a', '#ffb3d9', '#d6a8ff', '#a8ffe8'];
const rand = (a, b) => a + Math.random() * (b - a);
const STAR_KEY = 'orbit-stars', SKIN_KEY = 'orbit-skin';
const SKINS = [
  { id: 'blip', name: 'Blip', col: '#8fe3ff', need: 0 },
  { id: 'minty', name: 'Minty', col: '#9dffcf', acc: 'leaf', need: 20 },
  { id: 'peach', name: 'Peach', col: '#ffc29e', acc: 'bow', need: 50 },
  { id: 'grape', name: 'Grape', col: '#c9a8ff', acc: 'horns', need: 100 },
  { id: 'sunny', name: 'Sunny', col: '#ffe27a', acc: 'crown', need: 180 },
  { id: 'rosie', name: 'Rosie', col: '#ff9ccf', acc: 'heart', need: 300 },
];
const store = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
let totalStars = +store.get(STAR_KEY, 0) || 0;
let skin = SKINS.find((s) => s.id === store.get(SKIN_KEY, 'blip') && s.need <= totalStars) || SKINS[0];

let G, state = 'title', deadT = 0, best = Arcade.best('orbit'), scorePop = 0;
const stars = Array.from({ length: 110 }, () => ({ x: Math.random() * WW, y: Math.random() * 2000, z: rand(0.12, 0.6), s: rand(0.6, 2), tw: Math.random() * 7 }));
const blobs = Array.from({ length: 6 }, (_, i) => ({ x: rand(0, WW), y: i * 400 + rand(0, 200), r: rand(120, 220), col: ['#ff8ad8', '#8f7dff', '#5fd6ff'][i % 3] }));
let shooting = null;

function newGame() {
  G = { planets: [], rocks: [], gems: [], fx: [], score: 0, streak: 0, camY: 0, t: 0, n: 0, landT: 0, shake: 0, stars: 0, ghost: null };
  const p0 = { x: WW / 2, y: 0, r: 34, well: 96, col: PASTEL[0], kind: 'home', visited: true, id: 0, ring: false, happy: 1, bounce: 0 };
  G.planets.push(p0);
  G.camY = p0.y - VH * 0.68;
  for (let i = 0; i < 5; i++) addPlanet();
  G.me = { mode: 'orbit', p: p0, a: Math.PI / 2, rad: p0.r + 18, dir: 1, x: 0, y: 0, vx: 0, vy: 0, flyT: 0, from: p0, trail: [], squash: 0, blinkT: 2 };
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
  const p = { x, y, bx: x, r, well: r + (kind === 'tiny' ? 46 : 62), col: kind === 'unstable' ? '#ff7a9a' : PASTEL[n % PASTEL.length], kind, id: n,
    amp: kind === 'moving' ? rand(40, 90) : 0, ph: Math.random() * 7, spd: rand(0.6, 1.2), fuse: 0, ring: kind !== 'tiny' && Math.random() < 0.3, ringA: rand(-0.5, 0.5), happy: 0, bounce: 0,
    spots: Array.from({ length: 3 }, () => [rand(-0.5, 0.5), rand(-0.1, 0.55), rand(0.1, 0.22)]) };
  G.planets.push(p);
  // a star candy halfway, sometimes off the straight line
  if (Math.random() < 0.55) G.gems.push({ x: (x + prev.x) / 2 + rand(-50, 50), y: (y + prev.y) / 2 + rand(-20, 20), got: false, ph: Math.random() * 7 });
  // grumpy rocks drifting between planets later on
  if (n > 8 && Math.random() < 0.25 + diff * 0.35) G.rocks.push({ x: rand(0, WW), y: (y + prev.y) / 2 + rand(-30, 30), vx: rand(40, 90 + diff * 60) * (Math.random() < 0.5 ? -1 : 1), r: rand(8, 12), a: 0 });
}

function burst(x, y, col, n, kind = 'dot', sp = 120) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = rand(sp * 0.3, sp); G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 0.8), col, kind, rot: Math.random() * 7 }); }
}

function tap() {
  if (state === 'title') { newGame(); state = 'play'; showSkinBtn(); Arcade.tone(523, 0.08, 'sine', 0.15, 1046); return; }
  if (state === 'dead') { if (deadT > 0.7) { newGame(); state = 'play'; showSkinBtn(); Arcade.buzz('click'); Arcade.tone(523, 0.08, 'sine', 0.15, 1046); } return; }
  const m = G.me;
  if (m.mode !== 'orbit') return;
  // let go: fly off along the tangent
  const sp = speed() * 1.35, tx = -Math.sin(m.a) * m.dir, ty = Math.cos(m.a) * m.dir;
  m.mode = 'fly'; m.vx = tx * sp; m.vy = ty * sp; m.flyT = 0; m.from = m.p; m.squash = 1;
  m.quick = G.t - G.landT < 1.1;
  m.p.bounce = 1;
  Arcade.tone(420, 0.12, 'sine', 0.14, 980); Arcade.buzz('click');
}
const speed = () => Math.min(330, 200 + G.score * 2.2);

function die(why) {
  if (state !== 'play') return;
  state = 'dead'; deadT = 0; G.why = why;
  const m = G.me;
  burst(m.x, m.y, skin.col, 18, 'dot', 160); burst(m.x, m.y, '#fff', 8, 'star', 120);
  G.ghost = { x: m.x, y: m.y, t: 0 };
  G.shake = 9;
  const prev = best; best = Arcade.best('orbit', G.score); G.newBest = G.score > prev && G.score > 0;
  totalStars += G.stars; store.set(STAR_KEY, totalStars);
  G.unlocked = SKINS.filter((s) => s.need > totalStars - G.stars && s.need <= totalStars);
  Arcade.tone(600, 0.5, 'sine', 0.14, 150); Arcade.tone(300, 0.3, 'triangle', 0.08, 120, 0.15); Arcade.buzz('lose');
  showSkinBtn();
}

function update(dt) {
  G.t += dt;
  const m = G.me;
  for (const p of G.planets) {
    if (p.kind === 'moving') p.x = Math.max(p.r + 10, Math.min(WW - p.r - 10, p.bx + Math.sin(G.t * p.spd + p.ph) * p.amp));
    p.bounce = Math.max(0, p.bounce - dt * 3);
    p.happy += ((p === m.p && m.mode === 'orbit' ? 1 : 0) - p.happy) * Math.min(1, dt * 6);
  }
  for (const r of G.rocks) { r.x += r.vx * dt; r.a += dt * 2; if (r.x < -30) r.x = WW + 30; if (r.x > WW + 30) r.x = -30; }
  m.squash = Math.max(0, m.squash - dt * 4);
  m.blinkT -= dt; if (m.blinkT < -0.12) m.blinkT = rand(1.8, 4);
  if (state === 'dead') { if (G.ghost) { G.ghost.t += dt; G.ghost.y -= 40 * dt; } }
  else if (m.mode === 'orbit') {
    const p = m.p, target = Math.max(p.r + 14, Math.min(m.targetRad || m.rad, p.well - 8));
    m.rad += (target - m.rad) * Math.min(1, dt * 6);
    m.a += m.dir * speed() / m.rad * dt;
    m.x = p.x + Math.cos(m.a) * m.rad; m.y = p.y + Math.sin(m.a) * m.rad;
    if (p.kind === 'unstable') {
      p.fuse += dt;
      if (p.fuse > 2.2) { p.dead = true; burst(p.x, p.y, p.col, 30, 'dot', 260); burst(p.x, p.y, '#ffe08a', 10, 'star', 200); die('Pop! The planet burst'); }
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
        G.landT = G.t; m.squash = 0.8; p.bounce = 1;
        if (!p.visited) {
          p.visited = true;
          G.streak = m.quick ? G.streak + 1 : 0;
          const gain = 1 + Math.min(G.streak, 4);
          G.score += gain; scorePop = 1;
          G.fx.push({ text: gain > 1 ? `+${gain} streak!` : '+1', x: p.x, y: p.y - p.r - 26, t: 0, life: 1, col: gain > 1 ? '#ffe08a' : '#fff', big: gain > 1 });
          burst(p.x, p.y - p.r * 0.2, gain > 1 ? '#ffe08a' : '#ffb3d9', gain > 1 ? 10 : 6, 'heart', 90);
          const base = [523, 587, 659, 784, 880][Math.min(G.streak, 4)];
          Arcade.tone(base, 0.09, 'triangle', 0.13); Arcade.tone(base * 1.5, 0.12, 'triangle', 0.1, 0, 0.07); Arcade.buzz('build');
          while (G.planets.length < 8 || G.planets[G.planets.length - 1].y > G.camY - VH) addPlanet();
        } else Arcade.tone(440, 0.07, 'triangle', 0.1);
        burst(m.x, m.y, p.col, 8, 'dot', 70);
        break;
      }
      if (d < p.r + 4) { p.bounce = 1; die('Bonk!'); break; }
    }
    if (m.mode === 'fly' && (m.x < -30 || m.x > WW + 30 || m.y > G.camY + VH + 40 || m.flyT > 3.2)) die('Lost in space');
  }
  // star candies and rocks
  if (state === 'play') {
    for (const g of G.gems) if (!g.got && Math.hypot(g.x - m.x, g.y - m.y) < 22) {
      g.got = true; G.score += 1; G.stars++; scorePop = 1;
      G.fx.push({ text: '+1', x: g.x, y: g.y - 18, t: 0, life: 0.8, col: '#ffe08a' });
      burst(g.x, g.y, '#ffe08a', 8, 'star', 90);
      Arcade.tone(1318, 0.06, 'sine', 0.1); Arcade.tone(1760, 0.1, 'sine', 0.08, 0, 0.05);
    }
    for (const r of G.rocks) if (Math.hypot(r.x - m.x, r.y - m.y) < r.r + 6) die('Ouch, a space rock');
  }
  // trail
  if (state === 'play' || state === 'title') { m.trail.push([m.x, m.y]); if (m.trail.length > 22) m.trail.shift(); }
  // camera: keep the planet you're on low on the screen
  const focus = m.mode === 'orbit' ? m.p.y : m.y;
  const want = focus - VH * 0.66;
  if (want < G.camY && state === 'play') G.camY += (want - G.camY) * Math.min(1, dt * 3);
  // forget what fell off the bottom
  G.planets = G.planets.filter((p) => p.y < G.camY + VH + 200 || p === m.p);
  G.gems = G.gems.filter((g) => g.y < G.camY + VH + 100);
  G.rocks = G.rocks.filter((r) => r.y < G.camY + VH + 100);
  for (const f of G.fx) { f.t += dt; if (f.vx != null) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - dt * 2; f.vy *= 1 - dt * 2; } }
  G.fx = G.fx.filter((f) => f.t < f.life);
  G.shake *= Math.pow(0.02, dt);
}

// ---------------------------------------------------------------- drawing
function heart(g, x, y, s) {
  g.beginPath(); g.moveTo(x, y + s * 0.35);
  g.bezierCurveTo(x - s, y - s * 0.3, x - s * 0.45, y - s, x, y - s * 0.45);
  g.bezierCurveTo(x + s * 0.45, y - s, x + s, y - s * 0.3, x, y + s * 0.35); g.fill();
}
function star(g, x, y, r, rot = 0, inner = 0.45) {
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// Blip: round body, big eyes, blush, an antenna, and the skin's accessory.
function drawBlip(g, x, y, R, look, sq, sk, blink, t, dead) {
  g.save(); g.translate(x, y);
  const s = 1 + sq * 0.28;
  g.save(); g.rotate(look); g.scale(s, 1 / s); g.rotate(-look);
  // antenna
  g.strokeStyle = shade(sk.col, -0.25); g.lineWidth = 1.8; g.lineCap = 'round';
  const sway = Math.sin(t * 6) * 0.25;
  g.beginPath(); g.moveTo(0, -R * 0.8); g.quadraticCurveTo(R * 0.25 * sway, -R * 1.35, R * 0.35 * sway, -R * 1.6); g.stroke();
  g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(R * 0.35 * sway, -R * 1.6, R * 0.22, 0, 7); g.fill();
  // body
  g.shadowColor = sk.col; g.shadowBlur = 14;
  const grd = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.35, sk.col); grd.addColorStop(1, shade(sk.col, -0.3));
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.shadowBlur = 0;
  // accessory
  g.fillStyle = '#ff6b9d'; g.strokeStyle = '#ff6b9d';
  switch (sk.acc) {
    case 'leaf': g.fillStyle = '#4fdc8a'; g.beginPath(); g.ellipse(R * 0.45, -R * 0.95, R * 0.42, R * 0.2, -0.6, 0, 7); g.fill(); break;
    case 'bow': g.beginPath(); g.moveTo(R * 0.45, -R * 0.75); g.lineTo(R * 0.05, -R * 1.05); g.lineTo(R * 0.1, -R * 0.5); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(R * 0.45, -R * 0.75); g.lineTo(R * 0.85, -R * 1.05); g.lineTo(R * 0.85, -R * 0.45); g.closePath(); g.fill(); g.beginPath(); g.arc(R * 0.45, -R * 0.75, R * 0.13, 0, 7); g.fillStyle = '#ffd0e2'; g.fill(); break;
    case 'horns': g.fillStyle = '#fff4d6'; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * R * 0.35, -R * 0.75); g.lineTo(sd * R * 0.62, -R * 1.2); g.lineTo(sd * R * 0.7, -R * 0.62); g.closePath(); g.fill(); } break;
    case 'crown': g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(-R * 0.5, -R * 0.72); g.lineTo(-R * 0.55, -R * 1.2); g.lineTo(-R * 0.25, -R * 0.95); g.lineTo(0, -R * 1.3); g.lineTo(R * 0.25, -R * 0.95); g.lineTo(R * 0.55, -R * 1.2); g.lineTo(R * 0.5, -R * 0.72); g.closePath(); g.fill(); break;
    case 'heart': g.fillStyle = '#ff4f8b'; heart(g, R * 0.5, -R * 0.85, R * 0.42); break;
  }
  g.restore();
  // face, looking where it's headed
  const lx = Math.cos(look) * R * 0.14, ly = Math.sin(look) * R * 0.1;
  g.fillStyle = 'rgba(255,120,170,.55)'; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * R * 0.55 + lx * 0.5, R * 0.22 + ly * 0.5, R * 0.2, R * 0.12, 0, 0, 7); g.fill(); }
  if (dead) {
    g.strokeStyle = '#2a2050'; g.lineWidth = 1.6;
    for (const sd of [-1, 1]) { const ex = sd * R * 0.32, ey = -R * 0.1, k = R * 0.14; g.beginPath(); g.moveTo(ex - k, ey - k); g.lineTo(ex + k, ey + k); g.moveTo(ex + k, ey - k); g.lineTo(ex - k, ey + k); g.stroke(); }
  } else if (blink) {
    g.strokeStyle = '#2a2050'; g.lineWidth = 1.6; for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * R * 0.32 + lx, -R * 0.08 + ly, R * 0.16, 0.2, Math.PI - 0.2); g.stroke(); }
  } else {
    for (const sd of [-1, 1]) {
      const ex = sd * R * 0.32 + lx, ey = -R * 0.1 + ly;
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ey, R * 0.22, R * 0.27, 0, 0, 7); g.fill();
      g.fillStyle = '#2a2050'; g.beginPath(); g.arc(ex + lx * 0.5, ey + ly * 0.6, R * 0.15, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + lx * 0.5 - R * 0.06, ey + ly * 0.6 - R * 0.07, R * 0.05, 0, 7); g.fill();
    }
  }
  g.strokeStyle = '#2a2050'; g.lineWidth = 1.4; g.lineCap = 'round';
  g.beginPath(); if (dead) { g.arc(lx, R * 0.42 + ly, R * 0.1, Math.PI + 0.3, -0.3); } else { g.arc(lx, R * 0.2 + ly, R * 0.12, 0.3, Math.PI - 0.3); } g.stroke();
  g.restore();
}
function drawPlanet(g, p, t, onIt) {
  let x = p.x, y = p.y;
  const R = p.r * (1 + Math.sin(p.bounce * Math.PI) * 0.08);
  if (p.kind === 'unstable' && p.fuse > 0) { const k = p.fuse / 2.2; x += rand(-1, 1) * k * 4; y += rand(-1, 1) * k * 4; }
  // gravity well: a soft dotted ring that breathes
  g.strokeStyle = p.col; g.globalAlpha = 0.16 + (onIt ? 0.1 : 0); g.lineWidth = 2; g.setLineDash([2, 9]); g.lineCap = 'round';
  g.beginPath(); g.arc(x, y, p.well + Math.sin(t * 2 + p.id) * 2, t * 0.2, t * 0.2 + 7); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  // ring behind
  if (p.ring) { g.strokeStyle = shade(p.col, 0.4); g.globalAlpha = 0.7; g.lineWidth = 3.5; g.beginPath(); g.ellipse(x, y, R * 1.6, R * 0.45, p.ringA, Math.PI, 0); g.stroke(); g.globalAlpha = 1; }
  // body
  g.save(); g.shadowColor = p.col; g.shadowBlur = 22;
  const grd = g.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
  grd.addColorStop(0, shade(p.col, 0.7)); grd.addColorStop(0.45, p.col); grd.addColorStop(1, shade(p.col, -0.35));
  g.fillStyle = grd; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.restore();
  // soft spots
  g.fillStyle = shade(p.col, -0.15); g.globalAlpha = 0.5;
  for (const [sx, sy, sr] of p.spots || []) { g.beginPath(); g.arc(x + sx * R, y + sy * R, sr * R, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  // ring in front
  if (p.ring) { g.strokeStyle = shade(p.col, 0.4); g.globalAlpha = 0.85; g.lineWidth = 3.5; g.beginPath(); g.ellipse(x, y, R * 1.6, R * 0.45, p.ringA, 0, Math.PI); g.stroke(); g.globalAlpha = 1; }
  // face
  const ink = '#2a2050', er = Math.max(1.6, R * 0.09), ey = y - R * 0.05, gap = R * 0.32;
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = Math.max(1.4, R * 0.06); g.lineCap = 'round';
  g.fillStyle = 'rgba(255,110,160,.45)'; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * R * 0.5, y + R * 0.15, R * 0.15, R * 0.09, 0, 0, 7); g.fill(); }
  g.fillStyle = ink;
  if (p.kind === 'unstable') {
    // nervous: wide eyes, wobbly mouth, a sweat drop
    for (const sd of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + sd * gap, ey, er * 1.5, 0, 7); g.fill(); g.fillStyle = ink; g.beginPath(); g.arc(x + sd * gap, ey, er * 0.8, 0, 7); g.fill(); }
    g.beginPath(); for (let i = 0; i <= 6; i++) g.lineTo(x - R * 0.2 + i * R * 0.067, y + R * 0.3 + (i % 2 ? -1 : 1) * R * 0.04); g.stroke();
    g.fillStyle = '#8fe3ff'; g.beginPath(); g.ellipse(x + R * 0.62, y - R * 0.45 + (t * 20 % 6), R * 0.09, R * 0.14, 0, 0, 7); g.fill();
  } else if (p.happy > 0.5) {
    // you're here: wide awake and smiling
    for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * gap, ey, er, er * 1.3, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + sd * gap - er * 0.3, ey - er * 0.4, er * 0.4, 0, 7); g.fill(); g.fillStyle = ink; }
    g.beginPath(); g.arc(x, y + R * 0.18, R * 0.16, 0.15, Math.PI - 0.15); g.fill();
  } else if (p.visited) {
    // content: ^ ^
    for (const sd of [-1, 1]) { g.beginPath(); g.arc(x + sd * gap, ey + er * 0.5, er * 1.1, Math.PI + 0.3, -0.3); g.stroke(); }
    g.beginPath(); g.arc(x, y + R * 0.16, R * 0.1, 0.2, Math.PI - 0.2); g.stroke();
  } else {
    // asleep: closed eyes and a tiny z
    for (const sd of [-1, 1]) { g.beginPath(); g.arc(x + sd * gap, ey - er * 0.2, er * 1.1, 0.3, Math.PI - 0.3); g.stroke(); }
    g.beginPath(); g.arc(x, y + R * 0.25, R * 0.05, 0, 7); g.fill();
    const zt = (t * 0.6 + p.id * 0.37) % 1;
    g.globalAlpha = Math.sin(zt * Math.PI) * 0.8; g.font = `800 ${Math.round(8 + zt * 6)}px "Exo 2", sans-serif`; g.textAlign = 'center';
    g.fillStyle = '#fff'; g.fillText('z', x + R * 0.7 + zt * 10, y - R * 0.7 - zt * 16); g.globalAlpha = 1;
  }
  if (p.kind === 'unstable') {
    const k = Math.min(1, p.fuse / 2.2);
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, R + 7, 0, 7); g.stroke();
    g.strokeStyle = '#ff5f87'; g.beginPath(); g.arc(x, y, R + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); g.stroke();
  }
  if (p.kind === 'moving') { g.fillStyle = p.col; g.globalAlpha = 0.5; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(x + sd * (R + 12), y - 5); g.lineTo(x + sd * (R + 20), y); g.lineTo(x + sd * (R + 12), y + 5); g.fill(); } g.globalAlpha = 1; }
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, innerHeight);
  bg.addColorStop(0, '#1c1140'); bg.addColorStop(0.55, '#120f33'); bg.addColorStop(1, '#0a0b22');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, innerWidth, innerHeight);
  ctx.scale(scale, scale);
  const cam = G ? G.camY : 0, now = performance.now() / 1000;
  // soft nebula clouds
  for (const b of blobs) {
    const y = ((b.y - cam * 0.08) % 2400 + 2400) % 2400 - 300;
    const grd = ctx.createRadialGradient(b.x, y, 0, b.x, y, b.r);
    grd.addColorStop(0, b.col + '22'); grd.addColorStop(1, b.col + '00');
    ctx.fillStyle = grd; ctx.fillRect(b.x - b.r, y - b.r, b.r * 2, b.r * 2);
  }
  // twinkling stars
  for (const s of stars) {
    const y = ((s.y - cam * s.z) % 2000 + 2000) % 2000;
    if (y > VH) continue;
    const a = s.z * (0.6 + 0.4 * Math.sin(now * 2 + s.tw));
    ctx.fillStyle = `rgba(230,225,255,${a})`;
    if (s.s > 1.6) { ctx.fillRect(s.x - 2.5, y - 0.4, 5, 0.8); ctx.fillRect(s.x - 0.4, y - 2.5, 0.8, 5); } else ctx.fillRect(s.x, y, s.s, s.s);
  }
  // a shooting star now and then
  if (!shooting && Math.random() < 0.004) shooting = { x: rand(0, WW), y: rand(0, VH * 0.5), t: 0 };
  if (shooting) {
    shooting.t += 1 / 60; const k = shooting.t / 0.7, x = shooting.x + k * 160, y = shooting.y + k * 80;
    const grd = ctx.createLinearGradient(x - 50, y - 25, x, y); grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(1, `rgba(255,255,255,${1 - k})`);
    ctx.strokeStyle = grd; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 50, y - 25); ctx.lineTo(x, y); ctx.stroke();
    if (k >= 1) shooting = null;
  }
  if (!G) return;
  ctx.save();
  if (G.shake > 0.3) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake));
  ctx.translate(0, -cam);
  const m = G.me, t = G.t;
  for (const p of G.planets) if (!p.dead) drawPlanet(ctx, p, t, p === m.p && m.mode === 'orbit');
  // star candies
  for (const g of G.gems) {
    if (g.got) continue;
    const bob = Math.sin(t * 3 + g.ph) * 3;
    ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 12; ctx.fillStyle = '#ffe08a'; star(ctx, g.x, g.y + bob, 10, Math.sin(t * 2 + g.ph) * 0.3); ctx.restore();
    ctx.fillStyle = '#fff6c8'; star(ctx, g.x - 2, g.y + bob - 2, 3.5, 0);
  }
  // grumpy space rocks
  for (const r of G.rocks) {
    ctx.save(); ctx.translate(r.x, r.y);
    ctx.save(); ctx.rotate(r.a); ctx.fillStyle = '#6b5a8f'; ctx.strokeStyle = '#3d2f5c'; ctx.lineWidth = 2;
    ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, rr = r.r * (0.82 + ((i * 37) % 5) / 18); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5a4b7c'; ctx.beginPath(); ctx.arc(r.r * 0.35, r.r * 0.3, r.r * 0.2, 0, 7); ctx.fill(); ctx.restore();
    const look = r.vx > 0 ? 1 : -1;
    ctx.strokeStyle = '#1e1636'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * r.r * 0.5 + look * 1.5, -r.r * 0.35 - (sd === look ? 0 : 2)); ctx.lineTo(sd * r.r * 0.15 + look * 1.5, -r.r * 0.2); ctx.stroke(); ctx.fillStyle = '#1e1636'; ctx.beginPath(); ctx.arc(sd * r.r * 0.3 + look * 2, -r.r * 0.05, 1.6, 0, 7); ctx.fill(); }
    ctx.beginPath(); ctx.arc(look * 1.5, r.r * 0.45, r.r * 0.2, Math.PI + 0.4, -0.4); ctx.stroke();
    ctx.restore();
  }
  // aim hint: little dots showing where you'd go if you let go now
  if (state === 'play' && m.mode === 'orbit') {
    const tx = -Math.sin(m.a) * m.dir, ty = Math.cos(m.a) * m.dir;
    for (let i = 1; i <= 6; i++) { ctx.fillStyle = `rgba(255,255,255,${0.5 - i * 0.07})`; ctx.beginPath(); ctx.arc(m.x + tx * i * 14, m.y + ty * i * 14, 2.4 - i * 0.2, 0, 7); ctx.fill(); }
  }
  // sparkly trail and Blip
  if (state !== 'dead') {
    for (let i = 1; i < m.trail.length; i++) {
      const k = i / m.trail.length; ctx.fillStyle = i % 3 === 0 ? `rgba(255,224,138,${k * 0.8})` : hexA(skin.col, k * 0.5);
      ctx.beginPath(); ctx.arc(m.trail[i][0], m.trail[i][1], 1 + k * 4, 0, 7); ctx.fill();
    }
    const look = m.mode === 'fly' ? Math.atan2(m.vy, m.vx) : m.a + m.dir * Math.PI / 2;
    drawBlip(ctx, m.x, m.y, 12, look, m.squash, skin, m.blinkT < 0, t, false);
  } else if (G.ghost) {
    // a little ghost floats away
    const gh = G.ghost; ctx.globalAlpha = Math.max(0, 1 - gh.t / 2.2);
    drawBlip(ctx, gh.x + Math.sin(gh.t * 4) * 6, gh.y, 12, Math.PI / 2, 0, skin, false, t, true);
    ctx.globalAlpha = 1;
  }
  // effects
  for (const f of G.fx) {
    const k = f.t / f.life; ctx.globalAlpha = 1 - k * k;
    if (f.text) {
      const pop = f.t < 0.12 ? 0.6 + f.t / 0.12 * 0.6 : 1.2 - Math.min(0.2, (f.t - 0.12));
      ctx.save(); ctx.translate(f.x, f.y - k * 28); ctx.scale(pop, pop);
      ctx.font = `800 ${f.big ? 20 : 18}px "Exo 2", sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#2a2050'; ctx.strokeText(f.text, 0, 0); ctx.fillStyle = f.col; ctx.fillText(f.text, 0, 0); ctx.restore();
    } else if (f.kind === 'heart') { ctx.fillStyle = f.col; heart(ctx, f.x, f.y, 5 * (1 - k * 0.5)); }
    else if (f.kind === 'star') { ctx.fillStyle = f.col; star(ctx, f.x, f.y, 4.5 * (1 - k * 0.4), f.rot + k * 3); }
    else { ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, 2.5 * (1 - k * 0.6), 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

// ---------------------------------------------------------------- HUD and screens
function txt(s, x, y, size, col, outline = true, weight = 800) {
  ctx.font = `${weight} ${size}px "Exo 2", sans-serif`; ctx.textAlign = 'center';
  if (outline) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = '#1a1036'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function panel(x, y, w, h, r = 22) {
  ctx.fillStyle = 'rgba(26,18,60,.86)'; ctx.strokeStyle = 'rgba(255,179,217,.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
}
function hud(dt) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = innerWidth, H = innerHeight, top = 18 + safeTop(), now = performance.now() / 1000;
  scorePop = Math.max(0, scorePop - dt * 4);
  if (state === 'play') {
    ctx.save(); ctx.translate(W / 2, top + 30); ctx.scale(1 + scorePop * 0.3, 1 + scorePop * 0.3); txt(G.score, 0, 12, 44, '#fff'); ctx.restore();
    if (G.streak > 0) {
      const label = `streak x${1 + Math.min(G.streak, 4)}`; ctx.font = '800 14px "Exo 2", sans-serif'; const w = ctx.measureText(label).width + 22;
      ctx.fillStyle = 'rgba(255,224,138,.18)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - w / 2, top + 52, w, 22, 11) : ctx.rect(W / 2 - w / 2, top + 52, w, 22); ctx.fill();
      txt(label, W / 2, top + 68, 14, '#ffe08a', false);
    }
    if (G.stars) { ctx.fillStyle = '#ffe08a'; star(ctx, W - 60, top + 22, 9, 0); txt(G.stars, W - 34, top + 28, 18, '#fff'); }
  }
  if (state === 'title') {
    const bob = Math.sin(now * 2) * 6;
    ctx.save(); ctx.translate(W / 2, H * 0.2 + bob); ctx.rotate(Math.sin(now * 1.3) * 0.03);
    txt('ORBIT', 0, 0, 52, '#ffb3d9'); txt('HOP', 0, 48, 52, '#8fe3ff'); ctx.restore();
    txt('Tap to let go of your planet.', W / 2, H * 0.36, 17, '#e8e2ff', true, 600);
    txt('Get caught by the next one!', W / 2, H * 0.36 + 25, 17, '#e8e2ff', true, 600);
    txt('Quick hops make a streak. Red planets go pop.', W / 2, H * 0.36 + 50, 14, '#c4b8f0', true, 600);
    const k = 0.6 + 0.4 * Math.sin(now * 4);
    ctx.globalAlpha = k; txt('TAP TO START', W / 2, H * 0.84, 22, '#fff'); ctx.globalAlpha = 1;
    txt(`best ${best}`, W / 2, H * 0.84 + 28, 15, '#a99ed8', false, 600);
  }
  if (state === 'dead' && deadT > 0.35) {
    const k = Math.min(1, (deadT - 0.35) / 0.25), ease = 1 - Math.pow(1 - k, 3);
    ctx.fillStyle = `rgba(10,8,30,${0.5 * ease})`; ctx.fillRect(0, 0, W, H);
    const pw = Math.min(320, W - 40), ph = G.unlocked && G.unlocked.length ? 250 : 220, px = W / 2 - pw / 2, py = H * 0.28 + (1 - ease) * 40;
    ctx.globalAlpha = ease; panel(px, py, pw, ph);
    txt(G.why, W / 2, py + 42, 22, '#ffb3d9');
    txt(G.score, W / 2, py + 118, 68, '#fff');
    if (G.newBest) { ctx.fillStyle = '#ffe08a'; star(ctx, W / 2 - 70, py + 148, 8, now * 2); star(ctx, W / 2 + 70, py + 148, 8, -now * 2); txt('NEW BEST!', W / 2, py + 154, 18, '#ffe08a'); }
    else txt(`best ${best}`, W / 2, py + 154, 16, '#a99ed8', false, 600);
    ctx.fillStyle = '#ffe08a'; star(ctx, W / 2 - 46, py + 190, 9, 0);
    txt(`+${G.stars}  (${totalStars} total)`, W / 2 + 12, py + 196, 15, '#fff', false, 700);
    if (G.unlocked && G.unlocked.length) txt(`New look: ${G.unlocked.map((s) => s.name).join(', ')}!`, W / 2, py + 226, 14, '#9dffcf', false, 700);
    ctx.globalAlpha = 1;
    if (deadT > 0.7) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 4); txt('TAP TO HOP AGAIN', W / 2, py + ph + 52, 20, '#fff'); ctx.globalAlpha = 1; }
  }
}
const satEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
document.body.appendChild(satEl);
function safeTop() { return satEl.offsetHeight; }

// ---------------------------------------------------------------- looks (skins)
const skinBtn = document.getElementById('skinBtn');
function showSkinBtn() {
  skinBtn.hidden = !(state === 'title' || state === 'dead');
  skinBtn.querySelector('b').textContent = totalStars;
}
function openSkins() {
  const cards = SKINS.map((s) => {
    const own = s.need <= totalStars;
    return `<button class="skin${s.id === skin.id ? ' on' : ''}${own ? '' : ' lock'}" data-skin="${s.id}"><canvas width="120" height="120"></canvas><b>${s.name}</b><span>${own ? (s.id === skin.id ? 'Wearing' : 'Tap to wear') : `★ ${s.need}`}</span></button>`;
  }).join('');
  const sh = Arcade.sheet('LOOKS', `<p class="skin-note">Star candies you grab add up across games. You have <b>★ ${totalStars}</b>.</p><div class="skins">${cards}</div>`);
  menu = sh; const c = sh.close; sh.close = (i) => { menu = null; c(i); };
  sh.el.querySelectorAll('[data-skin]').forEach((b) => {
    const s = SKINS.find((x) => x.id === b.dataset.skin), g = b.querySelector('canvas').getContext('2d');
    g.scale(2, 2); drawBlip(g, 30, 34, 15, Math.PI / 2, 0, s, false, 0, false);
    b.onclick = () => {
      if (s.need > totalStars) { Arcade.buzz('nope'); Arcade.tone(200, 0.1, 'triangle', 0.1); return; }
      skin = s; store.set(SKIN_KEY, s.id); Arcade.buzz('win'); Arcade.tone(784, 0.08, 'triangle', 0.12); Arcade.tone(1046, 0.12, 'triangle', 0.12, 0, 0.07);
      sh.el.querySelectorAll('[data-skin]').forEach((x) => { const sx = SKINS.find((y) => y.id === x.dataset.skin); x.classList.toggle('on', x === b); if (sx.need <= totalStars) x.querySelector('span').textContent = x === b ? 'Wearing' : 'Tap to wear'; });
    };
  });
}
skinBtn.onclick = (e) => { e.stopPropagation(); Arcade.buzz('click'); openSkins(); };

let menu = null;
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); menu = Arcade.menu(); const c = menu.close; menu.close = (i) => { menu = null; c(i); }; };
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!menu) tap(); });
window.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!menu) tap(); } });

newGame(); showSkinBtn();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!menu && !document.hidden) {
    if (state === 'play' || state === 'dead') update(dt);
    if (state === 'title') {
      G.t += dt; const m = G.me; m.a += m.dir * 1.6 * dt; m.x = m.p.x + Math.cos(m.a) * m.rad; m.y = m.p.y + Math.sin(m.a) * m.rad;
      m.trail.push([m.x, m.y]); if (m.trail.length > 22) m.trail.shift();
      m.blinkT -= dt; if (m.blinkT < -0.12) m.blinkT = rand(1.8, 4);
      m.p.happy = 1;
    }
    if (state === 'dead') deadT += dt;
  }
  draw(); hud(dt);
}
requestAnimationFrame(frame);
window.OrbitDebug = { get G() { return G; }, tap, update, get state() { return state; }, setStars: (n) => { totalStars = n; showSkinBtn(); }, openSkins };
