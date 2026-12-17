// Orbit Hop: fly a small rocket from planet to planet. Tap to cut loose from orbit and
// coast in a straight line; get caught by the next planet's gravity before your oxygen runs out.
// Crystals you pick up buy power-ups, upgrades and paint jobs in the shop.
'use strict';
Arcade.enter('orbit');
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const WW = 400;   // the playfield is 400 units wide; on wide screens it sits in the middle
let scale = 1, VH = 700, dpr = 1, W = 0, H = 0, offX = 0, bgTile = null;
function resize() {
  // render at the screen's real pixel density (iPhones are 3x), so lines and text stay sharp
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  scale = Math.min(W / WW, H / 600);
  offX = (W - WW * scale) / 2;
  VH = H / scale;
  bgTile = null;
}
window.addEventListener('resize', resize); resize();

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function rng(seed) {   // small seeded random, so a planet always looks the same
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- saved progress
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  json: (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k)) || {}); } catch (e) { return d; } },
};
let wallet = +store.get('orbit-stars', 0) || 0;   // crystals (the key is from when they were star candies)
const inv = store.json('orbit-items', { boost: 0, magnet: 0, shield: 0, o2: 0, warp: 0 });
const upg = store.json('orbit-upg', { o2: 0, grav: 0, pull: 0, hull: 0 });
let paints = (() => { try { return JSON.parse(store.get('orbit-paints', '["classic"]')); } catch (e) { return ['classic']; } })();
if (!store.get('orbit-gift-v1', '')) { inv.boost += 2; inv.magnet += 1; inv.shield += 1; store.set('orbit-gift-v1', '1'); }
function saveProgress() {
  store.set('orbit-stars', wallet); store.set('orbit-items', JSON.stringify(inv)); store.set('orbit-upg', JSON.stringify(upg));
  store.set('orbit-paints', JSON.stringify(paints)); store.set('orbit-paint', paint.id);
}

const ITEMS = {
  boost: { name: 'Afterburner', desc: 'A burst of speed. Use it in orbit to launch with it.', price: 15, col: '#ff9a3d',
    svg: '<path d="M5 13l7-7 7 7M5 19l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' },
  magnet: { name: 'Tractor beam', desc: 'Your next hop bends toward the nearest planet.', price: 25, col: '#ff5a6e',
    svg: '<path d="M6 4v8a6 6 0 0 0 12 0V4" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M4.3 5h3.4M16.3 5h3.4" stroke="#fff" stroke-width="2.4"/>' },
  shield: { name: 'Shield', desc: 'Survive one crash, space rock or collapsing planet.', price: 30, col: '#5fd0ff',
    svg: '<path d="M12 3l7 3v5c0 5-3.2 8.2-7 10-3.8-1.8-7-5-7-10V6z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' },
  o2: { name: 'Oxygen tank', desc: 'Refills your oxygen mid-flight, with extra to spare.', price: 20, col: '#7dffb2',
    svg: '<rect x="7" y="6" width="10" height="15" rx="4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M10 3.5h4M12 3.5V6" stroke="currentColor" stroke-width="2.2"/><path d="M10 13.5h4" stroke="currentColor" stroke-width="2"/>' },
  warp: { name: 'Time warp', desc: 'Slows everything down for 4 seconds.', price: 20, col: '#c79bff',
    svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 7v5l3.5 2.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' },
};
const UPGRADES = {
  o2: { name: 'Bigger air tanks', what: (l) => `${(3.2 + l * 0.5).toFixed(1)} s of oxygen per hop`, cost: [40, 90, 160, 260], col: '#7dffb2' },
  grav: { name: 'Magnetic hull', what: (l) => `planets pull your rocket in from ${magR(l)} m out`, cost: [60, 140, 260], col: '#ffd166' },
  pull: { name: 'Crystal scoop', what: (l) => `grab crystals from ${22 + l * 10} m away`, cost: [30, 80, 150], col: '#6fe3ff' },
  hull: { name: 'Hull plating', what: (l) => (l ? 'every flight starts with a shield' : 'start every flight with a shield'), cost: [200], col: '#5fd0ff' },
};
const PAINTS = [
  { id: 'classic', name: 'Classic', body: '#e8ecf2', acc: '#d8412f', price: 0 },
  { id: 'cobalt', name: 'Cobalt', body: '#e8ecf2', acc: '#2f6fe0', price: 60 },
  { id: 'jade', name: 'Jade', body: '#dfe7e2', acc: '#1f9d6a', price: 120 },
  { id: 'gold', name: 'Gold rush', body: '#f1e6cf', acc: '#c9922a', price: 200 },
  { id: 'stealth', name: 'Stealth', body: '#3b404b', acc: '#8f99ab', price: 320 },
  { id: 'ember', name: 'Ember', body: '#2a2a30', acc: '#ff6a2a', price: 480 },
];
let paint = PAINTS.find((p) => p.id === store.get('orbit-paint', 'classic') && paints.includes(p.id)) || PAINTS[0];

const o2Max = () => 3.2 + upg.o2 * 0.5;
const magR = (l = upg.grav) => l * 30;   // Magnetic hull: how far outside a planet's catch zone its pull reaches
const pickR = () => 22 + upg.pull * 10;

// ---------------------------------------------------------------- planets
// Each kind has its own look: an ocean world, cratered rock, banded gas giant, cracked ice, sulfur haze,
// a crystal world, a molten lava world (it collapses if you stay too long) and tiny moons.
const PTYPES = {
  terra: { col: '#4aa3ff', atmo: '#9fd4ff' },
  rock: { col: '#c9a27e' },
  gas: { col: '#e5ad6e', atmo: '#f5cf98' },
  ice: { col: '#bfe6ff', atmo: '#e8f8ff' },
  toxic: { col: '#c3d93f', atmo: '#e4f27a' },
  crystal: { col: '#a98bff', atmo: '#d2c2ff' },
  lava: { col: '#ff6a2a' },
  dwarf: { col: '#9aa3b2' },
};
const NORMAL = ['terra', 'rock', 'gas', 'ice', 'toxic', 'crystal'];

function blob(g, r, cx, cy, rad, n = 11, rough = 0.35) {
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i % n) / n * Math.PI * 2, k = 1 - rough + r() * rough * 2;
    const x = cx + Math.cos(a) * rad * k, y = cy + Math.sin(a) * rad * k;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}
function craters(g, r, R, n, dark, light) {
  for (let i = 0; i < n; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * R * 0.85, cr = R * (0.06 + r() * 0.13), x = Math.cos(a) * d, y = Math.sin(a) * d;
    g.fillStyle = dark; g.beginPath(); g.arc(x, y, cr, 0, 7); g.fill();
    g.strokeStyle = light; g.lineWidth = Math.max(0.8, cr * 0.22); g.beginPath(); g.arc(x, y, cr, 0.2, 2.6); g.stroke();
  }
}
const PAINT = {
  terra(g, R, r) {
    const o = g.createLinearGradient(0, -R, 0, R); o.addColorStop(0, '#2a7fd4'); o.addColorStop(1, '#174f99');
    g.fillStyle = o; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 4; i++) {
      const cx = (r() - 0.5) * R * 1.3, cy = (r() - 0.5) * R * 1.3, rad = R * (0.25 + r() * 0.3);
      g.fillStyle = '#3f8a4a'; blob(g, r, cx, cy, rad, 13, 0.4); g.fill();
      g.fillStyle = '#b79c62'; blob(g, r, cx + rad * 0.2, cy + rad * 0.1, rad * 0.45, 9, 0.4); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(0, -R * 0.95, R * 0.6, R * 0.16, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse((r() - 0.5) * R * 1.7, (r() - 0.5) * R * 1.6, R * (0.18 + r() * 0.25), R * (0.04 + r() * 0.05), (r() - 0.5) * 0.5, 0, 7); g.fill(); }
  },
  rock(g, R, r) {
    g.fillStyle = '#a7835f'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 9; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,60,40,.28)' : 'rgba(230,200,160,.2)'; blob(g, r, (r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.2 + r() * 0.35)); g.fill(); }
    craters(g, r, R, 9, 'rgba(70,45,30,.45)', 'rgba(255,225,190,.35)');
  },
  gas(g, R, r) {
    const cols = ['#f0d2a4', '#d79a62', '#f4e2c2', '#c27a4c', '#e8bb84', '#a9603d'];
    g.fillStyle = '#e2b47f'; g.fillRect(-R, -R, R * 2, R * 2);
    let y = -R - R * 0.05;
    while (y < R) {
      const h = R * (0.1 + r() * 0.22), col = cols[Math.floor(r() * cols.length)], amp = R * 0.03, ph = r() * 7;
      g.fillStyle = col; g.beginPath(); g.moveTo(-R, y);
      for (let i = 0; i <= 16; i++) { const x = -R + i * R / 8; g.lineTo(x, y + Math.sin(x / R * 6 + ph) * amp); }
      g.lineTo(R, y + h + amp * 3); g.lineTo(-R, y + h + amp * 3); g.closePath(); g.fill();
      y += h;
    }
    const sx = (r() - 0.5) * R, sy = R * (0.15 + r() * 0.3);
    g.fillStyle = '#b5523a'; g.beginPath(); g.ellipse(sx, sy, R * 0.24, R * 0.12, 0, 0, 7); g.fill();
    g.fillStyle = '#e0856a'; g.beginPath(); g.ellipse(sx, sy, R * 0.13, R * 0.06, 0, 0, 7); g.fill();
  },
  ice(g, R, r) {
    const b = g.createLinearGradient(-R, -R, R, R); b.addColorStop(0, '#e9f7ff'); b.addColorStop(1, '#9cc9e6');
    g.fillStyle = b; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(120,175,215,.3)'; blob(g, r, (r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.15 + r() * 0.25)); g.fill(); }
    g.strokeStyle = 'rgba(60,120,170,.75)'; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      let x = (r() - 0.5) * R * 1.8, y = (r() - 0.5) * R * 1.8, a = r() * 7;
      g.lineWidth = Math.max(0.7, R * 0.025); g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 1.4; x += Math.cos(a) * R * 0.22; y += Math.sin(a) * R * 0.22; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, R * 0.98, R * 0.55, R * 0.2, 0, 0, 7); g.fill();
  },
  toxic(g, R, r) {
    g.fillStyle = '#9fb22c'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = i % 2 ? 'rgba(235,240,120,.5)' : 'rgba(80,95,20,.45)'; g.lineWidth = R * (0.08 + r() * 0.1);
      g.beginPath(); g.arc((r() - 0.5) * R, (r() - 0.5) * R, R * (0.3 + r() * 0.7), r() * 7, r() * 7 + 1.5 + r() * 2); g.stroke();
    }
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(60,70,15,.5)'; g.beginPath(); g.arc((r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.05 + r() * 0.08), 0, 7); g.fill(); }
  },
  crystal(g, R, r) {
    g.fillStyle = '#5b3f9a'; g.fillRect(-R, -R, R * 2, R * 2);
    const tones = ['#7b5cc4', '#9c7fe0', '#4a3282', '#b9a2ff', '#6a4cb0'];
    for (let i = 0; i < 26; i++) {
      const cx = (r() - 0.5) * R * 2, cy = (r() - 0.5) * R * 2, s = R * (0.15 + r() * 0.3), a = r() * 7;
      g.fillStyle = tones[i % tones.length]; g.beginPath();
      for (let k = 0; k < 3; k++) g.lineTo(cx + Math.cos(a + k * 2.1 + r() * 0.5) * s, cy + Math.sin(a + k * 2.1 + r() * 0.5) * s);
      g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * R * 1.6, y = (r() - 0.5) * R * 1.6, s = R * 0.05; g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x + s, y); g.lineTo(x, y + s * 2); g.lineTo(x - s, y); g.fill(); }
  },
  lava(g, R, r) {
    g.fillStyle = '#2c1d19'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 7; i++) { g.fillStyle = r() < 0.5 ? '#3a2620' : '#211613'; blob(g, r, (r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.2 + r() * 0.3)); g.fill(); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 6; i++) {
      const pts = []; let x = (r() - 0.5) * R * 1.8, y = (r() - 0.5) * R * 1.8, a = r() * 7;
      for (let k = 0; k < 6; k++) { pts.push([x, y]); a += (r() - 0.5) * 1.2; x += Math.cos(a) * R * 0.2; y += Math.sin(a) * R * 0.2; }
      for (const [w, c] of [[0.07, '#ff5a1f'], [0.025, '#ffd08a']]) { g.strokeStyle = c; g.lineWidth = Math.max(0.8, R * w); g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke(); }
    }
  },
  dwarf(g, R, r) {
    g.fillStyle = '#8b93a1'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,45,55,.25)'; blob(g, r, (r() - 0.5) * R * 1.4, (r() - 0.5) * R * 1.4, R * (0.2 + r() * 0.3)); g.fill(); }
    craters(g, r, R, 6, 'rgba(40,45,55,.45)', 'rgba(230,235,245,.35)');
  },
};
// The surface is painted once into its own canvas at screen resolution, then just rotated each frame.
function planetSprite(p, px) {
  const key = px.toFixed(2);
  if (p.sprite && p.sprite.key === key) return p.sprite;
  const R = p.r * px, size = Math.ceil(R * 2 + 4);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.translate(size / 2, size / 2);
  g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
  PAINT[p.type](g, R, rng(p.seed));
  p.sprite = { key, c, s: size / px };
  return p.sprite;
}

// ---------------------------------------------------------------- game state
let G, state = 'title', deadT = 0, best = Arcade.best('orbit'), scorePop = 0;
const stars = Array.from({ length: 140 }, () => ({ x: Math.random() * 1, y: Math.random() * 2000, z: rand(0.1, 0.6), s: Math.random() < 0.85 ? 1 : 2, tw: Math.random() * 7 }));

const HOME_R = 34;
function newGame() {
  G = { planets: [], rocks: [], gems: [], fx: [], hudFx: [], banner: null, comboPop: 0, broke: null, bestSkip: 0, confetti: false, score: 0, mult: 1, bestMult: 1, maxId: 0, hops: 0, camY: 0, t: 0, n: 0, landT: 0, shake: 0, crystals: 0, slowT: 0,
    zoom: 2, introT: 0, flash: 0 };
  const p0 = { x: WW / 2, y: 0, r: HOME_R, well: HOME_R + 62, type: 'terra', col: PTYPES.terra.col, kind: 'home', visited: true, id: 0, seed: 7,
    rot: 0, spin: 0.05, ring: null };
  G.planets.push(p0);
  G.camY = p0.y - VH * 0.66;
  for (let i = 0; i < 5; i++) addPlanet();
  G.me = { mode: 'pad', p: p0, a: -Math.PI / 2, rad: HOME_R + 15, dir: 1, x: p0.x, y: p0.y - HOME_R - 15, vx: 0, vy: 0, flyT: 0, from: p0,
    ang: -Math.PI / 2, thrust: 0, spdMul: 1, boostT: 0, magnet: false, shield: upg.hull > 0, o2: o2Max(), o2Show: 0, trail: [] };
}
function addPlanet() {
  const prev = G.planets[G.planets.length - 1], n = ++G.n;
  const diff = Math.min(1, n / 40);
  let x, y, tries = 0;
  // planets spread further apart, their catch zones shrink and more of them drift (faster) the higher you go
  do { x = rand(60, WW - 60); y = prev.y - rand(205, 265 + diff * 95); tries++; } while (Math.hypot(x - prev.x, y - prev.y) < 205 && tries < 20);
  const roll = Math.random();
  let kind = 'normal';
  if (n > 3 && roll < 0.26 + diff * 0.2) kind = 'moving';
  else if (n > 8 && roll < 0.4 + diff * 0.14) kind = 'unstable';
  else if (n > 11 && roll < 0.52 + diff * 0.12) kind = 'tiny';
  const type = kind === 'unstable' ? 'lava' : kind === 'tiny' ? 'dwarf' : NORMAL[(n + Math.floor(Math.random() * 3)) % NORMAL.length];
  const r = kind === 'tiny' ? rand(13, 17) : rand(20, 32);
  const ringed = (type === 'gas' && Math.random() < 0.7) || (type === 'ice' && Math.random() < 0.3);
  const reach = (kind === 'tiny' ? 38 : 52) - diff * 12;
  // some planets change your speed: a fast one whips you round and flings you off, a slow one drags
  let zone = null;
  if (n > 4 && kind !== 'unstable') { const z = Math.random(); if (z < 0.17) zone = 'fast'; else if (z < 0.29) zone = 'slow'; }
  const p = { x, y, bx: x, r, well: r + reach, type, col: PTYPES[type].col, kind, id: n, zone, zk: zone === 'fast' ? 1.5 : zone === 'slow' ? 0.62 : 1, seed: Math.floor(Math.random() * 1e9),
    amp: kind === 'moving' ? rand(60, 115) : 0, ph: Math.random() * 7, spd: rand(0.9, 1.5) + diff * 0.7, fuse: 0,
    rot: rand(-0.4, 0.4), spin: type === 'gas' ? 0 : rand(-0.18, 0.18), ring: ringed ? { tilt: rand(-0.45, 0.45), w: rand(1.45, 1.8) } : null };
  G.planets.push(p);
  if (Math.random() < 0.7) G.gems.push({ x: (x + prev.x) / 2 + rand(-50, 50), y: (y + prev.y) / 2 + rand(-20, 20), got: false, ph: Math.random() * 7 });
  if (n > 6 && Math.random() < 0.3 + diff * 0.4) {
    const rr = rand(7, 12), pts = Array.from({ length: 9 }, () => rand(0.75, 1.05));
    G.rocks.push({ x: rand(0, WW), y: (y + prev.y) / 2 + rand(-30, 30), vx: rand(40, 90 + diff * 60) * (Math.random() < 0.5 ? -1 : 1), r: rr, a: 0, va: rand(-2, 2), pts });
  }
}
const wellOf = (p) => p.well;

function burst(x, y, cols, n, sp = 120, size = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = rand(sp * 0.3, sp);
    G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 0.9), col: cols[i % cols.length], size: size * rand(0.6, 1.3) });
  }
}

// ---------------------------------------------------------------- input
function tap() {
  if (state === 'title') { startIntro(); return; }
  if (state === 'dead') { if (deadT > 0.7) { newGame(); startIntro(); } return; }
  if (state === 'intro') { if (G.introT > 0.25) finishIntro(); return; }
  if (state === 'play') launch();
}
function startIntro() {
  state = 'intro'; G.introT = 0; showButtons();
  Arcade.buzz('click'); Arcade.tone(330, 0.08, 'triangle', 0.1);
}
function finishIntro() {
  const m = G.me, p = G.planets[0];
  if (!G.lifted) { m.a = -Math.PI / 2; m.rad = p.r + 22; }   // skipped before lift-off: start in orbit above the pad
  m.mode = 'orbit'; m.dir = 1; m.thrust = 0.25;
  state = 'play'; G.landT = G.t; showButtons();
}
function launch() {
  const m = G.me;
  if (m.mode !== 'orbit') return false;
  const sp = speed() * 1.35 * (m.p.zk || 1), tx = -Math.sin(m.a) * m.dir, ty = Math.cos(m.a) * m.dir;
  m.mode = 'fly'; m.vx = tx * sp; m.vy = ty * sp; m.flyT = 0; m.from = m.p;
  m.quick = G.t - G.landT < QUICK;
  Arcade.tone(180, 0.18, 'sawtooth', 0.06, 90); Arcade.noise(0.18, 0.08, 900); Arcade.buzz('click');
  return true;
}
const speed = () => Math.min(330, 200 + G.hops * 2.2);
const QUICK = 1.1;   // leave a planet within this many seconds of landing for a quick hop
const MULT_MAX = 25;
// the combo heats up as it climbs
const TIERS = [[15, 'COSMIC', '#7dfcff'], [10, 'INFERNO', '#ff4af0'], [6, 'BLAZING', '#ff6a3d'], [3, 'HOT', '#ffb13d'], [1, '', '#ffd166']];
const tierOf = (m) => TIERS.find((t) => m >= t[0]);
const SKIP_NAMES = ['', 'SKIP!', 'DOUBLE SKIP!', 'TRIPLE SKIP!', 'MEGA SKIP!', 'GALAXY SKIP!'];
const RANKS = [[0, 'Space Cadet', '#9aa3b2'], [30, 'Pilot', '#d08a4a'], [100, 'Navigator', '#c9d2e6'], [250, 'Ace', '#ffd166'], [500, 'Star Captain', '#7dfcff'], [1000, 'Cosmic Legend', '#ff6ad5']];

function useItem(id) {
  if (state !== 'play' || !(inv[id] > 0) || !canUse(id)) { Arcade.buzz('nope'); return; }
  const m = G.me;
  inv[id]--; saveProgress();
  if (id === 'boost') {
    if (m.mode === 'orbit') launch();
    m.boostT = 0.9; Arcade.noise(0.35, 0.12, 500); Arcade.tone(120, 0.3, 'sawtooth', 0.07, 260);
  } else if (id === 'magnet') { m.magnet = true; Arcade.tone(300, 0.2, 'sine', 0.1, 600); }
  else if (id === 'shield') { m.shield = true; Arcade.tone(500, 0.15, 'sine', 0.1, 900); }
  else if (id === 'o2') { m.o2 = o2Max() + 1.5; Arcade.noise(0.25, 0.08, 2500); }
  else if (id === 'warp') { G.slowT = 4; Arcade.tone(600, 0.4, 'sine', 0.1, 200); }
  Arcade.buzz('build');
  renderItems();
}
function canUse(id) {
  if (state !== 'play') return false;
  const m = G.me;
  if (id === 'boost') return m.mode === 'orbit' || m.mode === 'fly';
  if (id === 'magnet') return !m.magnet;
  if (id === 'shield') return !m.shield;
  if (id === 'o2') return m.mode === 'fly';
  if (id === 'warp') return !(G.slowT > 0);
  return false;
}

function die(why) {
  if (state !== 'play') return;
  state = 'dead'; deadT = 0; G.why = why;
  const m = G.me;
  burst(m.x, m.y, ['#ffd08a', '#ff7a2a', '#ff4a2a', '#9aa3b2', paint.acc], 34, 190, 2.6);
  G.fx.push({ ring: true, x: m.x, y: m.y, t: 0, life: 0.5 });
  G.flash = 1; G.shake = 10;
  const prev = best; best = Arcade.best('orbit', G.score); G.newBest = G.score > prev && G.score > 0;
  wallet += G.crystals; saveProgress();
  Arcade.noise(0.6, 0.25, 200); Arcade.tone(140, 0.5, 'sawtooth', 0.08, 40); Arcade.buzz('lose');
  showButtons();
}
// a shield takes the hit instead of you
function useShield(x, y) {
  const m = G.me;
  m.shield = false; G.shake = 5;
  burst(x, y, ['#5fd0ff', '#d8f6ff'], 16, 140);
  G.fx.push({ ring: true, x: m.x, y: m.y, t: 0, life: 0.4, col: '#5fd0ff' });
  Arcade.tone(900, 0.12, 'square', 0.06, 300); Arcade.buzz('boom');
}

// ---------------------------------------------------------------- update
function update(rdt) {
  const dt = rdt * (G.slowT > 0 ? 0.45 : 1);
  G.comboPop = Math.max(0, G.comboPop - rdt * 3);
  if (G.banner && (G.banner.t += rdt) > 1.5) G.banner = null;
  if (G.broke && (G.broke.t += rdt) > 0.9) G.broke = null;
  G.slowT = Math.max(0, G.slowT - rdt);
  G.t += dt;
  const m = G.me;
  for (const p of G.planets) {
    if (p.kind === 'moving') p.x = clamp(p.bx + Math.sin(G.t * p.spd + p.ph) * p.amp, p.r + 10, WW - p.r - 10);
    p.rot += p.spin * dt;
  }
  for (const r of G.rocks) { r.x += r.vx * dt; r.a += r.va * dt; if (r.x < -30) r.x = WW + 30; if (r.x > WW + 30) r.x = -30; }
  m.boostT = Math.max(0, m.boostT - dt);
  m.spdMul += ((m.boostT > 0 ? 1.75 : 1) - m.spdMul) * Math.min(1, dt * 10);

  if (state === 'intro') updateIntro(dt);
  else if (state === 'play' && m.mode === 'orbit') {
    const p = m.p, target = clamp(m.targetRad || m.rad, p.r + 14, wellOf(p) - 8);
    m.rad += (target - m.rad) * Math.min(1, dt * 6);
    m.a += m.dir * speed() * (p.zk || 1) / m.rad * dt;
    m.x = p.x + Math.cos(m.a) * m.rad; m.y = p.y + Math.sin(m.a) * m.rad;
    m.ang = m.a + m.dir * Math.PI / 2;
    m.thrust += (0.22 - m.thrust) * Math.min(1, dt * 5);
    m.o2 = Math.min(Math.max(m.o2, o2Max()), m.o2 + dt * o2Max() * 1.6);   // breathe: refill while in orbit
    if (m.o2 > o2Max()) m.o2 = Math.max(o2Max(), m.o2 - dt * 0.5);
    if (p.kind === 'unstable') {
      p.fuse += dt;
      if (p.fuse > 2.2) {
        p.dead = true; burst(p.x, p.y, ['#ff5a1f', '#ffd08a', '#2c1d19', '#ff8a3d'], 40, 260, 3); G.shake = 8;
        Arcade.noise(0.5, 0.2, 150);
        if (m.shield) { useShield(m.x, m.y); launch(); } else die('The planet collapsed');
      }
    }
  } else if (state === 'play' && m.mode === 'fly') {
    m.flyT += dt;
    m.o2 -= dt;
    if (m.magnet) steerToPlanet(dt);
    if (upg.grav) magnetPull(dt);
    m.x += m.vx * m.spdMul * dt; m.y += m.vy * m.spdMul * dt;
    m.ang = Math.atan2(m.vy, m.vx);
    m.thrust += ((m.boostT > 0 ? 1.6 : 1) - m.thrust) * Math.min(1, dt * 8);
    for (const p of G.planets) {
      if ((p === m.from && m.flyT < 0.45) || p.dead) continue;
      const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
      if (d < p.r + 6) {
        if (m.shield) {   // bounce off instead of crashing
          useShield(m.x, m.y);
          const nx = dx / d, ny = dy / d, dot = m.vx * nx + m.vy * ny;
          m.vx -= 2 * dot * nx; m.vy -= 2 * dot * ny; m.x = p.x + nx * (p.r + 8); m.y = p.y + ny * (p.r + 8);
          m.from = p; m.flyT = 0;
          continue;
        }
        die('Crashed into a planet'); break;
      }
      if (d < wellOf(p)) { land(p, dx, dy, d); break; }
    }
    if (state === 'play' && m.mode === 'fly') {
      if (m.o2 <= 0) die('Out of oxygen');
      else if (m.x < -40 || m.x > WW + 40 || m.y > G.camY + VH + 50) die('Lost in space');
    }
  }
  if (state === 'play') {
    for (const g of G.gems) if (!g.got && Math.hypot(g.x - m.x, g.y - m.y) < pickR()) {
      g.got = true; G.score += 1; G.crystals++; scorePop = 1;
      G.fx.push({ text: '+1', x: g.x, y: g.y - 16, t: 0, life: 0.8, col: '#8ff0ff' });
      burst(g.x, g.y, ['#6fe3ff', '#d8fbff'], 8, 90, 1.8);
      Arcade.tone(1318, 0.06, 'sine', 0.1); Arcade.tone(1760, 0.1, 'sine', 0.08, 0, 0.05);
    }
    for (const r of G.rocks) {
      if (r.dead || Math.hypot(r.x - m.x, r.y - m.y) > r.r + 6) continue;
      if (m.shield) { useShield(r.x, r.y); r.dead = true; burst(r.x, r.y, ['#8a8f99', '#5b606a'], 14, 120); }
      else { die('Hit a space rock'); break; }
    }
    G.rocks = G.rocks.filter((r) => !r.dead);
  }
  // exhaust trail
  if (state === 'play' && m.mode === 'fly') {
    const tr = tierOf(G.mult);
    m.trail.push({ x: m.x - Math.cos(m.ang) * 15, y: m.y - Math.sin(m.ang) * 15, t: 0, col: G.mult >= 3 ? (G.mult >= 15 ? `hsl(${(G.t * 400) % 360},100%,65%)` : tr[2]) : null, fast: m.from && m.from.zone === 'fast' });
  }
  for (const s of m.trail) s.t += dt;
  m.trail = m.trail.filter((s) => s.t < (s.col ? 0.75 : 0.5));
  // oxygen ring fades in when you're using air
  m.o2Show += ((state === 'play' && (m.mode === 'fly' || m.o2 < o2Max() - 0.05) ? 1 : 0) - m.o2Show) * Math.min(1, dt * 8);
  // camera: keep the planet you're on low on the screen
  const focus = m.mode === 'orbit' || m.mode === 'pad' ? m.p.y : m.y;
  const want = focus - VH * 0.66;
  if (want < G.camY && state === 'play') G.camY += (want - G.camY) * Math.min(1, dt * 3);
  G.zoom += ((state === 'title' || (state === 'intro' && G.introT < IGNITE_END) ? 2 : 1) - G.zoom) * Math.min(1, rdt * 2.2);
  G.planets = G.planets.filter((p) => p.y < G.camY + VH + 200 || p === m.p);
  G.gems = G.gems.filter((g) => g.y < G.camY + VH + 100);
  G.rocks = G.rocks.filter((r) => r.y < G.camY + VH + 100);
  for (const f of G.fx) { f.t += dt; if (f.vx != null) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - dt * 2; f.vy *= 1 - dt * 2; } }
  G.fx = G.fx.filter((f) => f.t < f.life);
  G.shake *= Math.pow(0.02, rdt);
  G.flash = Math.max(0, G.flash - rdt * 3);
}
function land(p, dx, dy, d) {
  const m = G.me;
  m.mode = 'orbit'; m.p = p; m.a = Math.atan2(dy, dx); m.rad = d; m.targetRad = Math.max(p.r + 18, d * 0.8);
  m.dir = dx * m.vy - dy * m.vx > 0 ? 1 : -1;
  m.magnet = false; m.boostT = 0;
  G.landT = G.t;
  if (!p.visited) {
    p.visited = true;
    // Combo: quick hops and skipped planets build a multiplier; a slow, plain hop resets it.
    const skipped = Math.max(0, p.id - G.maxId - 1); G.maxIdPrev = G.maxId;
    for (const q of G.planets) if (q.id < p.id) q.visited = true;   // the ones you jumped over pay nothing later
    G.maxId = Math.max(G.maxId, p.id); G.hops += 1 + skipped;
    const quick = m.quick && m.from && m.from.kind !== 'home';
    const was = G.mult, wasTier = tierOf(was);
    // skips pay big: +2 combo per planet jumped, and 3 / 7 / 13 / 21 points before the multiplier
    if (quick || skipped) G.mult = Math.min(MULT_MAX, G.mult + (quick ? 1 : 0) + skipped * 2);
    else G.mult = 1;
    G.bestMult = Math.max(G.bestMult, G.mult); G.bestSkip = Math.max(G.bestSkip, skipped);
    const base = 1 + skipped * (skipped + 1), gain = base * G.mult, tier = tierOf(G.mult);
    G.score += gain; scorePop = 1 + Math.min(1.5, gain / 12);
    const hot = tier[2];
    if (quick && !skipped) G.fx.push({ text: 'QUICK', x: p.x, y: p.y - p.r - 44, t: 0, life: 1, col: '#8fe8ff', big: true });
    G.fx.push({ text: `+${gain}`, x: p.x, y: p.y - p.r - 22, t: 0, life: 1.1, col: gain > 1 ? hot : '#ffffff', big: gain > 1, huge: gain >= 20 });
    if (G.mult > was) {
      G.comboPop = 1;
      G.fx.push({ ring: true, x: p.x, y: p.y, t: 0, life: 0.55, col: hot, grow: p.r + 50, w: 3 });
      burst(p.x, p.y, [hot, '#ffffff'], 10 + Math.min(20, G.mult), 150, 2.2);
      if (tier !== wasTier && tier[1]) G.banner = { text: tier[1] + '!', sub: `x${G.mult} combo`, col: hot, t: 0 };
    }
    if (skipped) {
      // a big moment: flash, shake, and mark every planet you flew past (no freeze: the flight keeps its flow)
      G.banner = { text: SKIP_NAMES[Math.min(skipped, 5)], sub: `+${gain}`, col: '#7dffb2', t: 0, big: true };
      G.flash = Math.max(G.flash, 0.35 + 0.15 * skipped); G.shake = Math.max(G.shake, 3 + skipped * 2);
      burst(p.x, p.y, ['#7dffb2', '#d8fff0', '#ffd166', hot], 26 + skipped * 10, 200, 2.6);
      for (const q of G.planets) if (q.id < p.id && q.id > G.maxIdPrev) { G.fx.push({ star: true, x: q.x, y: q.y, t: 0, life: 0.9, col: '#ffd166' }); burst(q.x, q.y, ['#ffd166', '#fff'], 8, 90, 1.8); }
    }
    if (was >= 3 && G.mult === 1) { G.broke = { mult: was, col: wasTier[2], t: 0 }; Arcade.tone(300, 0.25, 'sawtooth', 0.06, 120); }
    const k = Math.min(G.mult - 1, 7), base0 = [523, 587, 659, 784, 880, 988, 1047, 1175][k], base1 = base0 * (G.mult > 8 ? 1 + Math.min(1, (G.mult - 8) / 17) : 1);
    Arcade.tone(base1, 0.09, 'triangle', 0.12); Arcade.tone(base1 * 1.5, 0.12, 'triangle', 0.09, 0, 0.07);
    if (skipped) for (let i = 0; i < skipped + 1; i++) Arcade.tone(base1 * 2 * Math.pow(1.122, i), 0.14, 'triangle', 0.08, 0, 0.14 + i * 0.07);
    if (p.zone) G.fx.push({ text: p.zone === 'fast' ? 'SPEED UP' : 'SLOW DOWN', x: p.x, y: p.y + p.r + 30, t: 0, life: 1.1, col: p.zone === 'fast' ? '#ffb13d' : '#7fb6ff' });
    Arcade.buzz(skipped || G.mult >= 4 ? 'win' : 'build');
    while (G.planets.length < 8 || G.planets[G.planets.length - 1].y > G.camY - VH) addPlanet();
  } else Arcade.tone(440, 0.07, 'triangle', 0.1);
  renderItems();
}
// Magnetic hull: near a planet (just outside its catch zone) the rocket gets drawn in
function magnetPull(dt) {
  const m = G.me; m.pull = null;
  let best = null, bk = 0;
  for (const p of G.planets) {
    if (p === m.from || p.dead) continue;
    const d = Math.hypot(p.x - m.x, p.y - m.y), out = d - wellOf(p);
    if (out < 0 || out > magR()) continue;
    const k = 1 - out / magR();
    if (k > bk) { bk = k; best = p; }
  }
  if (!best) return;
  m.pull = best; m.pullK = bk;
  const want = Math.atan2(best.y - m.y, best.x - m.x), cur = Math.atan2(m.vy, m.vx);
  let da = want - cur; da = Math.atan2(Math.sin(da), Math.cos(da));
  const turn = clamp(da, -1, 1) * (1.6 + 0.9 * upg.grav) * bk * dt, sp = Math.hypot(m.vx, m.vy);
  m.vx = Math.cos(cur + turn) * sp; m.vy = Math.sin(cur + turn) * sp;
}
// Tractor beam: bend the flight toward the nearest planet, preferring ones ahead of you.
function steerToPlanet(dt) {
  const m = G.me;
  let best = null, bs = Infinity;
  for (const p of G.planets) {
    if (p === m.from || p.dead) continue;
    const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
    if (d > 380) continue;
    const s = d - (dx * m.vx + dy * m.vy > 0 ? 120 : 0);
    if (s < bs) { bs = s; best = p; }
  }
  m.magTarget = best;
  if (!best) return;
  const want = Math.atan2(best.y - m.y, best.x - m.x), cur = Math.atan2(m.vy, m.vx);
  let da = want - cur;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  const turn = clamp(da, -3.4 * dt, 3.4 * dt), sp = Math.hypot(m.vx, m.vy);
  m.vx = Math.cos(cur + turn) * sp; m.vy = Math.sin(cur + turn) * sp;
}

// The launch: the engine lights on the pad and the rocket climbs into orbit.
const IGNITE_END = 0.55, LIFT_END = 1.55;
function updateIntro(dt) {
  G.introT += dt;
  const t = G.introT, m = G.me, p = G.planets[0];
  if (t < IGNITE_END) {
    m.thrust = smooth(0, IGNITE_END, t) * 0.9;
    if (Math.random() < 0.6) G.fx.push({ smoke: true, x: m.x + rand(-4, 4), y: p.y - p.r - 1, vx: rand(-40, 40), vy: rand(-8, 0), t: 0, life: rand(0.6, 1), size: rand(3, 5) });
    if (!G.rumble) { G.rumble = true; Arcade.noise(0.6, 0.08, 120); }
  } else {
    if (!G.lifted) { G.lifted = true; Arcade.noise(0.8, 0.12, 300); Arcade.tone(90, 0.8, 'sawtooth', 0.05, 220); Arcade.buzz('build'); }
    const u = smooth(IGNITE_END, LIFT_END, t), orbitRad = p.r + 22;
    m.rad = lerp(p.r + 15, orbitRad, u);
    m.a += (speed() / orbitRad) * smooth(IGNITE_END + 0.35, LIFT_END, t) * dt;
    m.ang = m.a + (Math.PI / 2) * smooth(IGNITE_END + 0.3, LIFT_END, t);
    m.thrust = 1.1;
  }
  m.x = p.x + Math.cos(m.a) * m.rad; m.y = p.y + Math.sin(m.a) * m.rad;
  if (t < IGNITE_END) { m.x += rand(-0.4, 0.4); }
  if (t >= LIFT_END) finishIntro();
}

// ---------------------------------------------------------------- drawing
const RS = 1.2;   // rocket drawing scale
function drawRocket(g, x, y, ang, pt, thrust, t, hatch = 0) {
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(RS, RS);
  if (thrust > 0.02) {
    const fl = (5 + 11 * thrust) * (0.88 + 0.12 * Math.sin(t * 55));
    g.fillStyle = '#ff7a1f'; g.beginPath(); g.moveTo(-11.5, -3.4); g.quadraticCurveTo(-11.5 - fl * 0.55, -2.6, -11.5 - fl, 0); g.quadraticCurveTo(-11.5 - fl * 0.55, 2.6, -11.5, 3.4); g.fill();
    g.fillStyle = '#ffe3a1'; g.beginPath(); g.moveTo(-11.5, -1.9); g.quadraticCurveTo(-11.5 - fl * 0.35, -1.4, -11.5 - fl * 0.6, 0); g.quadraticCurveTo(-11.5 - fl * 0.35, 1.4, -11.5, 1.9); g.fill();
  }
  // fins
  g.fillStyle = pt.acc;
  for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(-3, sd * 4.4); g.lineTo(-11, sd * 9); g.lineTo(-11.5, sd * 4.4); g.closePath(); g.fill(); }
  // nozzle
  g.fillStyle = '#4b515d'; g.fillRect(-12.6, -2.8, 2.4, 5.6);
  // body
  const body = new Path2D();
  body.moveTo(-10.5, -4.6); body.lineTo(3, -4.6); body.quadraticCurveTo(10, -4.4, 13.5, 0); body.quadraticCurveTo(10, 4.4, 3, 4.6); body.lineTo(-10.5, 4.6); body.closePath();
  const bg = g.createLinearGradient(0, -4.6, 0, 4.6);
  bg.addColorStop(0, shade(pt.body, 0.25)); bg.addColorStop(0.45, pt.body); bg.addColorStop(1, shade(pt.body, -0.35));
  g.fillStyle = bg; g.fill(body);
  g.save(); g.clip(body);
  g.fillStyle = pt.acc; g.fillRect(6.2, -6, 9, 12); g.fillRect(-8, -6, 1.6, 12);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-11, 1.8, 26, 3);
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.6; g.stroke(body);
  // porthole (someone's in there); before launch it's an open hatch
  if (hatch) {
    g.fillStyle = '#05070b'; g.beginPath(); g.arc(0.5, 0, 2.7, 0, 7); g.fill();
    g.fillStyle = '#c3cad5'; g.strokeStyle = '#6d7684'; g.lineWidth = 0.6; g.beginPath(); g.ellipse(0.5, -5.6, 2.7, 0.9, 0, 0, 7); g.fill(); g.stroke();
  } else {
    g.fillStyle = '#1a2533'; g.beginPath(); g.arc(0.5, 0, 2.5, 0, 7); g.fill();
    g.strokeStyle = '#9aa5b4'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = 'rgba(190,220,255,.7)'; g.beginPath(); g.arc(-0.3, -0.8, 0.8, 0, 7); g.fill();
  }
  g.restore();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// launch pad under the rocket on the home planet
function drawPad(g, p) {
  g.save(); g.translate(p.x, p.y - p.r);
  g.fillStyle = '#3d434e'; g.fillRect(-11, -1.6, 22, 2.4);
  g.strokeStyle = '#6d7684'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(9, 0); g.lineTo(9, -27); g.moveTo(13, 0); g.lineTo(13, -27); g.stroke();
  g.lineWidth = 0.6;
  for (let y = 0; y > -26; y -= 4.5) { g.beginPath(); g.moveTo(9, y); g.lineTo(13, y - 4.5); g.moveTo(13, y); g.lineTo(9, y - 4.5); g.stroke(); }
  g.fillStyle = '#ff4a3d'; g.beginPath(); g.arc(11, -28, 1, 0, 7); g.fill();
  g.restore();
}
function drawPlanet(g, p, t, onIt, px) {
  let x = p.x, y = p.y;
  const R = p.r;
  if (p.kind === 'unstable' && p.fuse > 0) { const k = p.fuse / 2.2; x += rand(-1, 1) * k * 2.5; y += rand(-1, 1) * k * 2.5; }
  // gravity well: a thin dashed circle
  g.strokeStyle = p.col; g.globalAlpha = onIt ? 0.42 : 0.22; g.lineWidth = 1; g.setLineDash([3, 6]);
  g.beginPath(); g.arc(x, y, wellOf(p), t * 0.15, t * 0.15 + Math.PI * 2); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  const ringCols = p.type === 'ice' ? ['#d8efff', '#9ec7e4'] : ['#e9cfa4', '#b98a5c'];
  if (p.ring) drawRing(g, x, y, R, p.ring, ringCols, true);
  // atmosphere haze
  const atmo = PTYPES[p.type].atmo;
  if (atmo) {
    const h = g.createRadialGradient(x, y, R * 0.92, x, y, R * 1.18);
    h.addColorStop(0, hexA(atmo, 0.35)); h.addColorStop(1, hexA(atmo, 0));
    g.fillStyle = h; g.beginPath(); g.arc(x, y, R * 1.18, 0, 7); g.fill();
  }
  // surface (rotating), then fixed sunlight from the top left
  const sp = planetSprite(p, px);
  g.save(); g.translate(x, y); g.rotate(p.rot); g.drawImage(sp.c, -sp.s / 2, -sp.s / 2, sp.s, sp.s); g.restore();
  const sh = g.createRadialGradient(x - R * 0.45, y - R * 0.5, R * 0.1, x - R * 0.15, y - R * 0.15, R * 1.3);
  sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(0.42, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.78)');
  g.fillStyle = sh; g.beginPath(); g.arc(x, y, R + 0.3, 0, 7); g.fill();
  if (p.type === 'lava') {
    const k = Math.min(1, p.fuse / 2.2);
    if (k > 0) {
      g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,90,30,${0.15 + k * 0.45 * (0.7 + 0.3 * Math.sin(t * 20))})`;
      g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, R + 6, 0, 7); g.stroke();
    g.strokeStyle = '#ff6a2a'; g.beginPath(); g.arc(x, y, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); g.stroke();
  }
  if (atmo) { g.strokeStyle = hexA(atmo, 0.55); g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, R + 0.4, Math.PI * 0.9, Math.PI * 1.75); g.stroke(); }
  if (p.ring) drawRing(g, x, y, R, p.ring, ringCols, false);
  if (p.zone) {
    // speed planets: chevrons racing (or crawling) round the catch zone
    const fast = p.zone === 'fast', col = fast ? '#ffb13d' : '#7fb6ff', n = fast ? 7 : 5, wr = wellOf(p) - 3, rot = t * (fast ? 2.4 : -0.45);
    g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = rot + i * Math.PI * 2 / n, cx = x + Math.cos(a) * wr, cy = y + Math.sin(a) * wr, dir = a + (fast ? Math.PI / 2 : -Math.PI / 2);
      g.globalAlpha = 0.75;
      for (const off of [0, 5]) { const bx = cx - Math.cos(dir) * off, by = cy - Math.sin(dir) * off; g.beginPath(); g.moveTo(bx + Math.cos(dir + 2.4) * 4, by + Math.sin(dir + 2.4) * 4); g.lineTo(bx, by); g.lineTo(bx + Math.cos(dir - 2.4) * 4, by + Math.sin(dir - 2.4) * 4); g.stroke(); }
    }
    g.globalAlpha = 1; g.lineCap = 'butt';
    if (!p.visited) { g.font = '800 9px "Exo 2", sans-serif'; g.textAlign = 'center'; g.fillStyle = col; g.fillText(fast ? 'FAST' : 'SLOW', x, y + wr + 13); }
  }
  if (p.kind === 'moving') {
    g.strokeStyle = p.col; g.globalAlpha = 0.55; g.lineWidth = 1.4; g.lineJoin = 'round';
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(x + sd * (R + 11), y - 4.5); g.lineTo(x + sd * (R + 16), y); g.lineTo(x + sd * (R + 11), y + 4.5); g.stroke(); }
    g.globalAlpha = 1;
  }
}
function drawRing(g, x, y, R, ring, cols, back) {
  g.save(); g.translate(x, y); g.rotate(ring.tilt);
  const a0 = back ? Math.PI : 0, a1 = back ? Math.PI * 2 : Math.PI;
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = cols[i % 2]; g.globalAlpha = back ? 0.55 : 0.85; g.lineWidth = 1.6 - i * 0.3;
    g.beginPath(); g.ellipse(0, 0, R * (ring.w + i * 0.12), R * (0.34 + i * 0.03), 0, a0, a1); g.stroke();
  }
  g.restore(); g.globalAlpha = 1;
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function crystal(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = '#6fe3ff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.62, -s * 0.2); g.lineTo(0, s); g.lineTo(-s * 0.62, -s * 0.2); g.closePath(); g.fill();
  g.fillStyle = '#c9f7ff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.62, -s * 0.2); g.lineTo(0, -s * 0.05); g.closePath(); g.fill();
  g.fillStyle = '#2aa9cf'; g.beginPath(); g.moveTo(0, s); g.lineTo(-s * 0.62, -s * 0.2); g.lineTo(0, -s * 0.05); g.closePath(); g.fill();
  g.restore();
}

// background: deep space with a faint nebula, painted once per screen size
function background() {
  if (!bgTile) {
    bgTile = document.createElement('canvas'); bgTile.width = cv.width; bgTile.height = cv.height * 2;
    const g = bgTile.getContext('2d'), w = bgTile.width, h = bgTile.height, r = rng(42);
    g.fillStyle = '#04060c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      const x = r() * w, y = r() * h, rad = (0.35 + r() * 0.5) * w, col = ['#1b2a5a', '#3a1f4f', '#123a46'][i % 3];
      for (const yy of [y, y - h, y + h]) { const gr = g.createRadialGradient(x, yy, 0, x, yy, rad); gr.addColorStop(0, hexA(col, 0.45)); gr.addColorStop(1, hexA(col, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    }
  }
  const camY = G ? G.camY : 0, h = bgTile.height;
  const off = (((-camY * 0.05 * scale * dpr) % h) + h) % h;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgTile, 0, off - h); ctx.drawImage(bgTile, 0, off);
}

// world → screen: the camera follows camY; during the launch it zooms in on the pad
function worldTransform() {
  const z = G.zoom, p0 = G.planets[0] || { x: WW / 2, y: 0, r: HOME_R };
  const k = clamp((z - 1) / 1, 0, 1);
  const cx = lerp(WW / 2, p0.x, k), cy = lerp(G.camY + VH / 2, p0.y - p0.r - 8 + VH * 0.05, k);
  const s = scale * z * dpr;
  ctx.setTransform(s, 0, 0, s, (offX + (WW / 2) * scale) * dpr - cx * s, (H / 2) * dpr - cy * s);
  return z;
}

function draw() {
  background();
  if (!G) return;
  const now = performance.now() / 1000, t = G.t, m = G.me;
  // stars
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const s of stars) {
    const y = ((s.y - G.camY * s.z * 0.6) % 2000 + 2000) % 2000;
    if (y > H) continue;
    ctx.fillStyle = `rgba(225,232,255,${s.z * (0.75 + 0.25 * Math.sin(now * 1.5 + s.tw))})`;
    const px = Math.round(s.x * W * dpr) / dpr, py = Math.round(y * dpr) / dpr, sz = s.s > 1 ? 2 : 1;   // whole device pixels: sharp
    ctx.fillRect(px, py, sz, sz);
  }
  ctx.save();
  const z = worldTransform();
  if (G.shake > 0.3) ctx.translate(rand(-G.shake, G.shake) * 0.5, rand(-G.shake, G.shake) * 0.5);
  const px = scale * dpr * (z > 1.05 ? 2 : 1);
  for (const p of G.planets) if (!p.dead) drawPlanet(ctx, p, t, p === m.p && m.mode === 'orbit', p.kind === 'home' ? scale * dpr * 2 : px);
  if (G.planets[0] && G.planets[0].kind === 'home') drawPad(ctx, G.planets[0]);
  // crystals
  for (const g of G.gems) if (!g.got) crystal(ctx, g.x, g.y + Math.sin(t * 3 + g.ph) * 2.5, 7, Math.sin(t * 1.5 + g.ph) * 0.25);
  // space rocks
  for (const r of G.rocks) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a);
    ctx.beginPath(); r.pts.forEach((k, i) => { const a = i / r.pts.length * Math.PI * 2; ctx.lineTo(Math.cos(a) * r.r * k, Math.sin(a) * r.r * k); }); ctx.closePath();
    ctx.fillStyle = '#6f737c'; ctx.fill(); ctx.strokeStyle = '#3b3e45'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#585c65'; ctx.beginPath(); ctx.arc(r.r * 0.3, r.r * 0.25, r.r * 0.22, 0, 7); ctx.arc(-r.r * 0.35, -r.r * 0.2, r.r * 0.14, 0, 7); ctx.fill();
    ctx.restore();
  }
  // tractor beam
  if (state === 'play' && m.magnet) {
    if (m.mode === 'fly' && m.magTarget) {
      ctx.strokeStyle = 'rgba(255,90,110,.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -now * 30;
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.magTarget.x, m.magTarget.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    ctx.strokeStyle = 'rgba(255,90,110,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(m.x, m.y, 15 + Math.sin(now * 6), 0, 7); ctx.stroke();
  }
  // exhaust puffs
  for (const s of m.trail) {
    if (s.col) { const k = s.t / 0.75; ctx.globalAlpha = 0.75 * (1 - k); ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(s.x, s.y, (2.6 + Math.min(G.mult, 15) * 0.12) * (1 - k * 0.6), 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    else { const k = s.t / 0.5; ctx.fillStyle = `rgba(200,205,215,${0.35 * (1 - k)})`; ctx.beginPath(); ctx.arc(s.x, s.y, 1.5 + k * 4, 0, 7); ctx.fill(); }
  }
  // magnetic hull pulling you in
  if (state === 'play' && m.mode === 'fly' && m.pull) {
    const p = m.pull; ctx.strokeStyle = `rgba(255,209,102,${0.25 + 0.45 * m.pullK})`; ctx.lineWidth = 1.2; ctx.setLineDash([2, 5]); ctx.lineDashOffset = now * 40;
    for (const o of [-0.35, 0, 0.35]) { const a = Math.atan2(m.y - p.y, m.x - p.x) + o * 0.5; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.quadraticCurveTo((m.x + p.x) / 2 + Math.cos(a + 1.57) * 14 * o, (m.y + p.y) / 2 + Math.sin(a + 1.57) * 14 * o, p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r); ctx.stroke(); }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  // the rocket
  if (state !== 'dead') {
    drawRocket(ctx, m.x, m.y, m.ang, paint, m.thrust, t);
    if (m.shield) { ctx.strokeStyle = 'rgba(95,208,255,.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(m.x, m.y, 18, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(95,208,255,.08)'; ctx.fill(); }
    if (m.o2Show > 0.02) drawO2(m, now);
  }
  // effects
  for (const f of G.fx) {
    const k = f.t / f.life;
    if (f.text) {
      ctx.globalAlpha = 1 - k * k; ctx.font = `800 ${f.huge ? 22 : f.big ? 16 : 14}px "Exo 2", sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(f.text, f.x + 0.8, f.y - k * 24 + 0.8); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y - k * 24);
    } else if (f.ring) {
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.col || '#ffd08a'; ctx.lineWidth = f.w || 2; ctx.beginPath(); ctx.arc(f.x, f.y, 8 + k * (f.grow || 40), 0, 7); ctx.stroke();
    } else if (f.star) {
      ctx.globalAlpha = 1 - k; ctx.fillStyle = f.col; ctx.save(); ctx.translate(f.x, f.y - k * 20); ctx.rotate(k * 3); const s = 7 + 5 * Math.sin(k * Math.PI);
      ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? s * 0.45 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.restore();
    } else if (f.smoke) {
      ctx.globalAlpha = 0.5 * (1 - k); ctx.fillStyle = '#c9ccd3'; ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1 + k * 1.5), 0, 7); ctx.fill();
    } else { ctx.globalAlpha = 1 - k * k; ctx.fillStyle = f.col; ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (G.flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,220,180,${G.flash * 0.35})`; ctx.fillRect(0, 0, cv.width, cv.height); }
  if (G.slowT > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(150,110,255,${Math.min(0.12, G.slowT * 0.1)})`; ctx.fillRect(0, 0, cv.width, cv.height); }
}
// Oxygen countdown: a ring around the rocket that empties while you fly between planets.
function drawO2(m, now) {
  const max = o2Max(), k = clamp(m.o2 / max, 0, 1.6), low = k < 0.3;
  const col = k > 0.55 ? '#5fe3ff' : k > 0.3 ? '#ffc24a' : '#ff4a4a';
  const R = 23, a0 = -Math.PI / 2;
  ctx.globalAlpha = m.o2Show * (low ? 0.65 + 0.35 * Math.sin(now * 18) : 1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(m.x, m.y, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(m.x, m.y, R, a0, a0 + Math.PI * 2 * Math.min(1, k)); ctx.stroke();
  if (k > 1) { ctx.strokeStyle = '#7dffb2'; ctx.beginPath(); ctx.arc(m.x, m.y, R + 3.5, a0, a0 + Math.PI * 2 * (k - 1) / 0.6); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}

// ---------------------------------------------------------------- HUD and screens
function txt(s, x, y, size, col, weight = 800, align = 'center') {
  ctx.font = `${weight} ${size}px "Exo 2", sans-serif`; ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(s, x + 1, y + 1.5);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function panel(x, y, w, h, r = 18) {
  ctx.fillStyle = 'rgba(10,14,24,.92)'; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
}
function hud(dt) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const top = 18 + safeTop(), now = performance.now() / 1000;
  scorePop = Math.max(0, scorePop - dt * 4);
  if (state === 'play') {
    ctx.save(); ctx.translate(W / 2, top + 30); ctx.scale(1 + scorePop * 0.25, 1 + scorePop * 0.25); txt(G.score, 0, 12, 42, '#fff'); ctx.restore();
    // combo badge: grows hotter with the multiplier; the ring around it drains while a quick hop still counts
    const m = G.me, left = m.mode === 'orbit' && m.p && m.p.kind !== 'home' ? 1 - (G.t - G.landT) / QUICK : 0;
    const bx = W / 2, by = top + 92, tier = tierOf(G.mult), col = G.mult >= 15 ? `hsl(${(now * 160) % 360},100%,70%)` : tier[2];
    if (G.mult > 1 || left > 0) {
      const R = 22 + Math.min(10, G.mult * 0.6), pop = 1 + G.comboPop * 0.45, wob = G.mult >= 6 ? Math.sin(now * 13) * 0.06 : 0;
      ctx.save(); ctx.translate(bx, by); ctx.scale(pop, pop); ctx.rotate(wob);
      if (G.mult >= 3) {
        // flames licking up around the badge
        if (Math.random() < 0.5 + Math.min(0.5, G.mult / 20)) G.hudFx.push({ x: bx + rand(-R, R) * 0.8, y: by + rand(-R, R) * 0.5, vy: -rand(30, 70), t: 0, life: rand(0.4, 0.8), col, s: rand(2, 4.5) });
        ctx.shadowColor = col; ctx.shadowBlur = 12 + Math.min(18, G.mult);
      }
      ctx.fillStyle = G.mult > 1 ? '#0a0c16' : 'rgba(10,12,22,.6)'; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3; ctx.strokeStyle = G.mult > 1 ? col : 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
      if (left > 0) { ctx.strokeStyle = '#8fe8ff'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke(); ctx.lineCap = 'butt'; }
      if (G.mult > 1) { txt('x' + G.mult, 0, R * 0.32, Math.round(R * 0.95), '#fff'); }
      else { ctx.globalAlpha = 0.7; txt('QUICK', 0, 4, 10, '#8fe8ff'); ctx.globalAlpha = 1; }
      ctx.restore();
      if (tier[1]) txt(tier[1], bx, by + R * pop + 20, 12, col, 800);
    }
    for (const f of G.hudFx) { f.t += dt; f.y += f.vy * dt; const k = f.t / f.life; ctx.globalAlpha = (1 - k) * 0.9; ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, f.s * (1 - k * 0.5), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; G.hudFx = G.hudFx.filter((f) => f.t < f.life);
    // a broken combo shatters and falls away
    if (G.broke) {
      const k = G.broke.t / 0.9; ctx.globalAlpha = 1 - k;
      txt('x' + G.broke.mult, bx - 14 - k * 30, by + k * k * 120, 24, G.broke.col); txt('COMBO LOST', bx + 10 + k * 20, by + 30 + k * k * 90, 13, '#ff8a6a');
      ctx.globalAlpha = 1;
    }
    // the screen edges glow at a big combo
    if (G.mult >= 6) {
      const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, hexA(G.mult >= 15 ? '#7dfcff' : tier[2], Math.min(0.3, 0.08 + (G.mult - 6) * 0.015) * (0.8 + 0.2 * Math.sin(now * 6))));
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    }
    // the big banner: skips and new heat levels
    if (G.banner) {
      const b = G.banner, k = b.t / 1.5, inK = Math.min(1, b.t / 0.18), sc = (b.big ? 1.15 : 1) * (0.6 + 0.4 * (1 - Math.pow(1 - inK, 3))) + (inK < 1 ? 0 : 0.04 * Math.sin(b.t * 20) * (1 - k));
      ctx.save(); ctx.translate(W / 2, H * 0.36 - k * 30); ctx.scale(sc, sc); ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      ctx.shadowColor = b.col; ctx.shadowBlur = 24; txt(b.text, 0, 0, 38, b.col); ctx.shadowBlur = 0;
      txt(b.sub, 0, 30, 20, '#fff');
      ctx.restore(); ctx.globalAlpha = 1;
    }
    if (G.crystals) { crystal(ctx, W - 58, top + 20, 8, 0); txt(G.crystals, W - 44, top + 26, 18, '#fff', 800, 'left'); }
  }
  if (state === 'title') {
    txt('ORBIT HOP', W / 2, H * 0.15, 46, '#ffffff', 800);
    txt('Tap to leave orbit and coast to the next planet.', W / 2, H * 0.15 + 34, 14, '#c9d2e6', 600);
    txt('Get there before your oxygen runs out.', W / 2, H * 0.15 + 54, 14, '#c9d2e6', 600);
    txt('Hop fast or skip planets to build a combo.', W / 2, H * 0.15 + 80, 14, '#ffd166', 700);
    txt('Skipping two or three at once pays huge.', W / 2, H * 0.15 + 100, 13, '#7dffb2', 700);
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 3.5); txt('TAP TO LAUNCH', W / 2, H * 0.82, 20, '#fff'); ctx.globalAlpha = 1;
    txt(`best ${best}`, W / 2, H * 0.82 + 26, 14, '#8d97b3', 600);
    placeShop(H * 0.82 - 88, 1);
  }
  if (state === 'intro' && G.introT > 0.25 && G.introT < LIFT_END) { ctx.globalAlpha = 0.5; txt('tap to skip', W / 2, H - 30 - safeBottom(), 12, '#c9d2e6', 600); ctx.globalAlpha = 1; }
  let adRect = null;
  if (state === 'dead' && deadT > 0.4) {
    const k = Math.min(1, (deadT - 0.4) / 0.3), ease = 1 - Math.pow(1 - k, 3);
    ctx.fillStyle = `rgba(3,5,10,${0.68 * ease})`; ctx.fillRect(0, 0, W, H);
    const rank = [...RANKS].reverse().find((r) => G.score >= r[0]);
    // the TV up top: the ad plays on its screen (AdMob's 320x100 banner)
    const sw = Math.min(320, W - 40), sh = 100, tvW = sw + 24, tvH = sh + 46, tvBase = safeTop() + 50;
    const tk = clamp((deadT - 0.45) / 0.55, 0, 1), drop = tk < 1 ? 1 + 2.2 * Math.pow(tk - 1, 3) + 1.2 * Math.pow(tk - 1, 2) : 1;
    const tvX = W / 2 - tvW / 2, tvY = tvBase - (1 - drop) * (tvBase + tvH + 40);
    const scr = { x: tvX + 12, y: tvY + 12, w: sw, h: sh };
    drawTV(tvX, tvY, tvW, tvH, scr, now, tk);
    if (tk >= 1 && !menu) adRect = scr;
    // the results card
    const pw = Math.min(340, W - 32), ph = 238, px = W / 2 - pw / 2, py = tvBase + tvH + 20 + (1 - ease) * 30;
    ctx.globalAlpha = ease; panel(px, py, pw, ph, 22);
    txt(G.why.toUpperCase(), W / 2, py + 30, 12, '#ff8a6a', 800);
    // the score counts up
    const ck = clamp((deadT - 0.6) / 1.1, 0, 1), shown = Math.round(G.score * (1 - Math.pow(1 - ck, 3)));
    if (ck < 1 && ck > 0 && Math.floor(shown / 3) !== Math.floor((G.lastShown || 0) / 3)) Arcade.tone(600 + shown % 12 * 40, 0.03, 'square', 0.03);
    G.lastShown = shown;
    const sp = ck >= 1 ? 1 + 0.1 * Math.max(0, 1 - (deadT - 1.7) * 4) : 1;
    ctx.save(); ctx.translate(W / 2, py + 86); ctx.scale(sp, sp); txt(shown, 0, 0, 60, '#fff'); ctx.restore();
    // rank pill
    if (deadT > 1.7) {
      const mk = clamp((deadT - 1.7) / 0.3, 0, 1), ms = 0.7 + 0.3 * (1 - Math.pow(1 - mk, 3));
      ctx.save(); ctx.globalAlpha = ease * mk; ctx.translate(W / 2, py + 116); ctx.scale(ms, ms);
      ctx.font = '800 13px "Exo 2", Inter, sans-serif'; const lw = ctx.measureText(rank[1].toUpperCase()).width + 44;
      ctx.fillStyle = hexA(rank[2], 0.13); ctx.strokeStyle = hexA(rank[2], 0.55); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-lw / 2, -13, lw, 26, 13) : ctx.rect(-lw / 2, -13, lw, 26); ctx.fill(); ctx.stroke();
      ctx.shadowColor = rank[2]; ctx.shadowBlur = 8; ctx.fillStyle = rank[2]; ctx.beginPath(); ctx.arc(-lw / 2 + 15, 0, 6, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 1.6 : 3.8; ctx.lineTo(-lw / 2 + 15 + Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
      txt(rank[1].toUpperCase(), 10, 5, 13, rank[2], 800);
      ctx.restore(); ctx.globalAlpha = ease;
    }
    // one row of stats with thin dividers
    const stats = [['PLANETS', G.maxId, '#e6ecf8'], ['TOP COMBO', 'x' + G.bestMult, tierOf(G.bestMult)[2]], ['BIGGEST SKIP', G.bestSkip || '-', '#7dffb2']];
    const cw = (pw - 24) / 3, sy = py + 146;
    stats.forEach(([lab, val, col], i) => {
      const cx = px + 12 + cw * (i + 0.5), sk = clamp((deadT - 0.9 - i * 0.1) / 0.3, 0, 1);
      ctx.globalAlpha = ease * sk;
      txt(String(val), cx, sy + 22 + (1 - sk) * 8, 22, col, 800);
      txt(lab, cx, sy + 42 + (1 - sk) * 8, 10, '#7f89a6', 800);
      if (i) { ctx.globalAlpha = ease * sk * 0.12; ctx.fillStyle = '#fff'; ctx.fillRect(px + 12 + cw * i, sy + 4, 1, 40); }
    });
    ctx.globalAlpha = ease;
    // footer: crystals earned, and your best
    ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(px + 20, py + ph - 46, pw - 40, 1);
    const fy = py + ph - 19;
    crystal(ctx, px + 30, fy - 5, 7, 0); txt(`+${G.crystals}`, px + 44, fy, 15, '#e6ecf8', 800, 'left');
    if (G.newBest) {
      const nb = 1 + 0.05 * Math.sin(now * 8);
      ctx.save(); ctx.translate(px + pw - 26, fy - 5); ctx.scale(nb, nb); ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 12; txt('★ NEW BEST', 0, 5, 15, '#ffd166', 800, 'right'); ctx.restore();
      if (!G.confetti && deadT > 1.75) { G.confetti = true; for (let i = 0; i < 70; i++) G.hudFx.push({ x: W / 2 + rand(-40, 40), y: py + 86, vx: rand(-220, 220), vy: rand(-380, -120), t: 0, life: rand(1.2, 2.2), col: ['#ffd166', '#ff6ad5', '#7dfcff', '#7dffb2', '#ff8a3d'][i % 5], s: rand(2.5, 4.5), g: 1 }); Arcade.buzz('win'); Arcade.tone(784, 0.1, 'triangle', 0.12); Arcade.tone(1047, 0.1, 'triangle', 0.12, 0, 0.1); Arcade.tone(1568, 0.25, 'triangle', 0.12, 0, 0.2); }
    } else txt(`BEST ${best}`, px + pw - 26, fy, 13, '#8d97b3', 800, 'right');
    ctx.globalAlpha = 1;
    for (const f of G.hudFx) { if (!f.g) continue; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 520 * dt; f.vx *= 1 - dt; const q = f.t / f.life; ctx.globalAlpha = 1 - q; ctx.fillStyle = f.col; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.t * 8 + f.s); ctx.fillRect(-f.s, -f.s * 0.5, f.s * 2, f.s); ctx.restore(); }
    ctx.globalAlpha = 1; G.hudFx = G.hudFx.filter((f) => f.g && f.t < f.life);
    placeShop(py + ph + 18, ease);
    if (deadT > 0.7) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 4); txt('TAP TO FLY AGAIN', W / 2, py + ph + 112, 19, '#fff'); ctx.globalAlpha = 1; }
  }
  if (window.Ads) { if (adRect) Ads.show(adRect); else Ads.hide(); }
}
// A little retro TV: antennas, a glowing bezel, knobs and a status strip. The ad sits over its screen.
const noiseFrames = [0, 1, 2].map(() => {
  const c = document.createElement('canvas'); c.width = 160; c.height = 50;
  const g = c.getContext('2d'), im = g.createImageData(160, 50);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 200 | 0; im.data[i] = v * 0.85; im.data[i + 1] = v * 0.95; im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
});
function drawTV(x, y, w, h, scr, now, tk) {
  const glow = '#7dfcff', mode = window.Ads ? Ads.mode : 'house', on = mode === 'ad' || mode === 'house';
  ctx.save();
  // antennas
  ctx.strokeStyle = '#8b93b0'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  const ax = x + w / 2, wob = Math.sin(now * 2.2) * 0.04 + (1 - tk) * Math.sin(now * 30) * 0.12;
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * (0.62 + wob * s), tx = ax + Math.cos(a) * 44, ty = y + 2 + Math.sin(a) * 44;
    ctx.beginPath(); ctx.moveTo(ax, y + 2); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = s < 0 ? '#ff6ad5' : glow; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(tx, ty, 3.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  }
  ctx.fillStyle = '#2a3150'; ctx.beginPath(); ctx.ellipse(ax, y + 1, 14, 7, 0, Math.PI, 0); ctx.fill();
  // feet
  ctx.fillStyle = '#1c2238';
  for (const fx of [x + 30, x + w - 46]) { ctx.beginPath(); ctx.moveTo(fx, y + h - 2); ctx.lineTo(fx + 16, y + h - 2); ctx.lineTo(fx + 12, y + h + 7); ctx.lineTo(fx + 4, y + h + 7); ctx.fill(); }
  // body
  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, '#2b3355'); body.addColorStop(1, '#151a2e');
  ctx.shadowColor = hexA(glow, 0.45); ctx.shadowBlur = 22;
  ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 16) : ctx.rect(x, y, w, h); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = hexA(glow, 0.55); ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 13) : ctx.rect(x + 4, y + 4, w - 8, h - 8); ctx.stroke();
  // the screen: static while it tunes in (the ad covers it once it loads)
  ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(scr.x, scr.y, scr.w, scr.h, 6) : ctx.rect(scr.x, scr.y, scr.w, scr.h); ctx.clip();
  ctx.fillStyle = '#05070d'; ctx.fillRect(scr.x, scr.y, scr.w, scr.h);
  if (!on) {
    ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 0.55;
    ctx.drawImage(noiseFrames[Math.floor(now * 20) % 3], scr.x, scr.y, scr.w, scr.h); ctx.globalAlpha = 1;
    const by = scr.y + ((now * 60) % (scr.h + 30)) - 15; ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(scr.x, by, scr.w, 14);
    if (tk >= 1) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(now * 6); txt('TUNING IN', scr.x + scr.w / 2, scr.y + scr.h / 2 + 5, 13, '#d8fbff', 800); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(scr.x - 1, scr.y - 1, scr.w + 2, scr.h + 2, 7) : ctx.rect(scr.x - 1, scr.y - 1, scr.w + 2, scr.h + 2); ctx.stroke();
  // the strip under the screen: brand, an on-air light, what's showing, and two knobs
  const sy = scr.y + scr.h + 17;
  txt('ORBIT·TV', x + 16, sy + 4, 10, '#8b93b0', 800, 'left');
  const led = on ? '#7dffb2' : (Math.sin(now * 10) > 0 ? '#ff4a6a' : '#5a2030');
  ctx.fillStyle = led; ctx.shadowColor = led; ctx.shadowBlur = on ? 8 : 4; ctx.beginPath(); ctx.arc(x + 80, sy, 3, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  txt(mode === 'ad' ? 'SPONSORED' : mode === 'house' ? 'MORE GAMES' : 'NO SIGNAL', x + 90, sy + 4, 9, '#6a7392', 800, 'left');
  for (const [i, kx] of [[0, x + w - 44], [1, x + w - 22]]) {
    ctx.fillStyle = '#0d1120'; ctx.beginPath(); ctx.arc(kx, sy, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = hexA(glow, 0.4); ctx.lineWidth = 1; ctx.stroke();
    const ka = (i ? 0.8 : -0.6) + (on ? 0 : Math.sin(now * 3 + i) * 1.2);
    ctx.strokeStyle = '#c9d2e6'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(kx, sy); ctx.lineTo(kx + Math.cos(ka - Math.PI / 2) * 5, sy + Math.sin(ka - Math.PI / 2) * 5); ctx.stroke();
  }
  ctx.restore();
}
const satEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
const sabEl = document.createElement('div');
sabEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden';
document.body.append(satEl, sabEl);
const safeTop = () => satEl.offsetHeight, safeBottom = () => sabEl.offsetHeight;

// ---------------------------------------------------------------- power-up buttons (bottom right)
const itemsEl = document.getElementById('items'), shopBtn = document.getElementById('shopBtn');
function renderItems() {
  const show = state === 'play';
  itemsEl.hidden = !show;
  if (!show) return;
  const html = Object.entries(ITEMS).filter(([id]) => inv[id] > 0 || isActive(id)).map(([id, it]) => {
    const on = isActive(id), ok = inv[id] > 0 && canUse(id);
    return `<button class="item${on ? ' on' : ''}${ok ? '' : ' off'}" data-item="${id}" style="--c:${it.col}" aria-label="${it.name}">
      <svg viewBox="0 0 24 24">${it.svg}</svg>${inv[id] > 0 ? `<b>${inv[id]}</b>` : ''}</button>`;
  }).join('');
  if (itemsEl.dataset.html !== html) { itemsEl.innerHTML = html; itemsEl.dataset.html = html; }
}
function isActive(id) {
  const m = G.me;
  return (id === 'boost' && m.boostT > 0) || (id === 'magnet' && m.magnet) || (id === 'shield' && m.shield) || (id === 'warp' && G.slowT > 0) || (id === 'o2' && m.o2 > o2Max() + 0.05);
}
itemsEl.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-item]');
  e.preventDefault(); e.stopPropagation();
  if (b) useItem(b.dataset.item);
});
// The shop button sits in the middle of the title and game-over screens, and glows when you can buy something.
function placeShop(y, a) {
  shopBtn.style.top = Math.round(y) + 'px'; shopBtn.style.opacity = a;
}
const canAfford = () => Object.values(ITEMS).some((it) => wallet >= it.price) || Object.entries(UPGRADES).some(([id, u]) => u.cost[upg[id]] != null && wallet >= u.cost[upg[id]]);
function showButtons() {
  shopBtn.hidden = !(state === 'title' || state === 'dead');
  if (state === 'dead') shopBtn.style.opacity = 0;
  shopBtn.classList.add('mid'); shopBtn.classList.toggle('glow', canAfford());
  shopBtn.querySelector('b').textContent = wallet;
  renderItems();
}

// ---------------------------------------------------------------- shop
function openShop() {
  const ico = (it) => `<span class="sh-ico" style="--c:${it.col}"><svg viewBox="0 0 24 24">${it.svg}</svg></span>`;
  const price = (n, ok, attrs) => `<button class="sh-buy${ok ? '' : ' no'}" ${attrs}><i></i>${n}</button>`;
  const body = () => `
    <p class="sh-note">Crystals you pick up while flying are saved here. You have <b><i class="cr"></i>${wallet}</b>.</p>
    <div class="sh-sec">POWER-UPS <span>use them mid-flight</span></div>
    ${Object.entries(ITEMS).map(([id, it]) => `<div class="sh-row">${ico(it)}<div class="sh-txt"><b>${it.name} <em>×${inv[id]}</em></b><span>${it.desc}</span></div>
      ${price(it.price, wallet >= it.price, `data-buy="${id}"`)}</div>`).join('')}
    <div class="sh-sec">UPGRADES <span>permanent</span></div>
    ${Object.entries(UPGRADES).map(([id, u]) => {
      const l = upg[id], max = u.cost.length, next = u.cost[l];
      return `<div class="sh-row"><span class="sh-ico lv" style="--c:${u.col}">${l}/${max}</span><div class="sh-txt"><b>${u.name}</b><span>${l < max ? `Next: ${u.what(l + 1)}` : u.what(l)}</span></div>
        ${l < max ? price(next, wallet >= next, `data-up="${id}"`) : '<span class="sh-max">MAX</span>'}</div>`;
    }).join('')}
    <div class="sh-sec">PAINT</div>
    <div class="sh-paints">${PAINTS.map((pt) => {
      const own = paints.includes(pt.id), on = pt.id === paint.id;
      return `<button class="sh-paint${on ? ' on' : ''}" data-paint="${pt.id}"><canvas width="140" height="80"></canvas><b>${pt.name}</b>
        <span>${on ? 'Flying' : own ? 'Tap to use' : `<i class="cr"></i>${pt.price}`}</span></button>`;
    }).join('')}</div>`;
  const sh = Arcade.sheet('SHOP', body(), { cls: 'shop' });
  menu = sh; const c = sh.close; sh.close = (i) => { menu = null; c(i); showButtons(); };
  const wire = () => {
    sh.el.querySelectorAll('.sh-paint canvas').forEach((cn) => {
      const pt = PAINTS.find((x) => x.id === cn.parentElement.dataset.paint), g = cn.getContext('2d');
      g.scale(2, 2); drawRocket(g, 37, 20, -0.3, pt, 0.6, 1);
    });
    sh.el.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => buy(ITEMS[b.dataset.buy].price, () => { inv[b.dataset.buy]++; }); });
    sh.el.querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => { const id = b.dataset.up; buy(UPGRADES[id].cost[upg[id]], () => { upg[id]++; }); }; });
    sh.el.querySelectorAll('[data-paint]').forEach((b) => {
      b.onclick = () => {
        const pt = PAINTS.find((x) => x.id === b.dataset.paint);
        if (paints.includes(pt.id)) { paint = pt; saveProgress(); Arcade.buzz('click'); Arcade.tone(660, 0.06, 'triangle', 0.1); refresh(); }
        else buy(pt.price, () => { paints.push(pt.id); paint = pt; });
      };
    });
  };
  const refresh = () => { const body2 = sh.el.querySelector('.arc-body'), st = body2.scrollTop; body2.innerHTML = body(); body2.scrollTop = st; wire(); shopBtn.querySelector('b').textContent = wallet; };
  const buy = (cost, give) => {
    if (cost == null || wallet < cost) { Arcade.buzz('nope'); Arcade.tone(200, 0.1, 'triangle', 0.1); return; }
    wallet -= cost; give(); saveProgress();
    Arcade.buzz('win'); Arcade.tone(784, 0.07, 'triangle', 0.12); Arcade.tone(1175, 0.1, 'triangle', 0.1, 0, 0.06);
    refresh();
  };
  wire();
}
shopBtn.onclick = (e) => { e.stopPropagation(); Arcade.buzz('click'); openShop(); };

let menu = null;
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); menu = Arcade.menu(); const c = menu.close; menu.close = (i) => { menu = null; c(i); }; };
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!menu) tap(); });
window.addEventListener('keydown', (e) => {
  if (menu) return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); tap(); }
  const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
  if (n >= 0) useItem(Object.keys(ITEMS)[n]);
});

newGame(); showButtons();
let last = performance.now(), itemTick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!menu && !document.hidden) {
    if (state !== 'title') update(dt);
    else { G.t += dt; for (const p of G.planets) p.rot += p.spin * dt; }
    if (state === 'dead') deadT += dt;
    if ((itemTick += dt) > 0.15) { itemTick = 0; renderItems(); }
  }
  draw(); hud(dt);
}
requestAnimationFrame(frame);
window.OrbitDebug = { get G() { return G; }, tap, update, die, useItem, launch, get state() { return state; }, get inv() { return inv; }, get upg() { return upg; },
  setWallet: (n) => { wallet = n; showButtons(); }, openShop, o2Max };
