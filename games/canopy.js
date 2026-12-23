// Canopy Dash: an auto-runner through a glowing night wood. Kip, a little forest spirit, runs on his
// own; tap to jump (hold to jump higher), and pick up new tricks world by world: gliding under a
// leaf, running up mossy walls, and dashing through glowstone. Each level has 100 glowberries along the best path and 3 hidden
// sun seeds. Levels are built and proven beatable in canopy-core.js; this file draws and plays them.
'use strict';
Arcade.enter('canopy');
const C = window.CanopyCore;
const cv = document.getElementById('c');
let ctx = cv.getContext('2d');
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
  sizeBuffer();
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
let clock = 0, screen = 'map', menu = null;

// ---------------------------------------------------------------- the look
// Night in a glowing wood, drawn as pixel art. The level is painted into a small buffer (about 240
// pixels across) and scaled up without smoothing. All the light comes from things in the scene:
// mushroom caps, waterfalls, berries, fireflies, and Kip himself, a little white spirit.
const LOOK = [
  { sky: '#03040b', horizon: '#18205a', layers: ['#141c48', '#0e1436', '#090d24'], ground: '#131a3c', deep: '#060914', rim: '#3a56b0', rimHi: '#9cb8ff', caps: ['#9b6bff', '#58b8ff'], warm: '#ffb04a', thorn: '#ff4d7a', fall: false },
  { sky: '#02070a', horizon: '#0e3a48', layers: ['#0f2c38', '#0a202a', '#06141b'], ground: '#0f2c36', deep: '#041014', rim: '#35a0a6', rimHi: '#b0fff4', caps: ['#5fe8ff', '#8a8cff'], warm: '#ffcc66', thorn: '#ff5a6e', fall: false },
  { sky: '#02030c', horizon: '#123068', layers: ['#132a5e', '#0d1f48', '#08142e'], ground: '#132857', deep: '#050b1c', rim: '#4683d6', rimHi: '#c4e2ff', caps: ['#7fd2ff', '#b08bff'], warm: '#ffb04a', thorn: '#ff4d7a', fall: true },
  { sky: '#05020a', horizon: '#3a1242', layers: ['#2a1442', '#1c0d2e', '#10071c'], ground: '#21123a', deep: '#090412', rim: '#8a48c2', rimHi: '#ecc8ff', caps: ['#ff6ad5', '#b46aff'], warm: '#ffb04a', thorn: '#ff5050', fall: false },
];
const look = () => LOOK[G ? G.L.world : 0];
function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function mixHex(a, b, k) { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), f = (s) => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k); return '#' + ((1 << 24) + (f(16) << 16) + (f(8) << 8) + f(0)).toString(16).slice(1); }

// the pixel buffer: PX device pixels per art pixel; bs = buffer pixels per world unit, U = its inverse
const buf = document.createElement('canvas'), bctx = buf.getContext('2d');
let PX = 2, BW = 240, BH = 420, bs = 0.5, U = 2, strips = {}, pats = {}, canopies = {};
function sizeBuffer() {
  PX = Math.max(1, Math.round((W * dpr) / 240)); BW = Math.ceil((W * dpr) / PX); BH = Math.ceil((H * dpr) / PX);
  buf.width = BW; buf.height = BH; bs = BW / VIEW; U = 1 / bs; strips = {}; pats = {}; canopies = {};
}
const sn = (v) => Math.round(v * bs) * U;   // snap a world coordinate to the pixel grid
function px(x, y, w = 1, h = 1) { ctx.fillRect(sn(x), sn(y), w * U, h * U); }
function pell(x, y, rx, ry) {   // a crisp pixel ellipse, in world units
  const cx = x * bs, cy = y * bs, Rx = rx * bs, Ry = Math.max(0.5, ry * bs), y0 = Math.round(cy - Ry), y1 = Math.round(cy + Ry);
  for (let j = y0; j < y1; j++) { const d = (j + 0.5 - cy) / Ry, hw = Rx * Math.sqrt(Math.max(0, 1 - d * d)), a = Math.round(cx - hw), b = Math.round(cx + hw); if (b > a) ctx.fillRect(a * U, j * U, (b - a) * U, U); }
}
function pdome(x, y, rx, ry) {   // the top half of an ellipse, flat side down at y
  const cx = x * bs, base = Math.round(y * bs), Ry = Math.max(1, Math.round(ry * bs)), Rx = rx * bs;
  for (let j = 0; j < Ry; j++) { const d = (Ry - j - 0.5) / Ry, hw = Rx * Math.sqrt(Math.max(0, 1 - d * d)), a = Math.round(cx - hw), b = Math.round(cx + hw); if (b > a) ctx.fillRect(a * U, (base - Ry + j) * U, (b - a) * U, U); }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x, y, level) => BAYER[(x & 3) + ((y & 3) << 2)] < level * 16;
function dither(col, level, scale = U) {   // an ordered-dither fill on the buffer's pixel grid
  const key = col + level;
  if (!pats[key]) { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = col; for (let i = 0; i < 16; i++) if (BAYER[i] < level * 16) g.fillRect(i % 4, i >> 2, 1, 1); pats[key] = bctx.createPattern(c, 'repeat'); }
  const p = pats[key]; p.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0])); return p;
}
function glow(x, y, r, col, a) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, hexA(col, a)); g.addColorStop(1, hexA(col, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}

// ---------------------------------------------------------------- the backdrop: three layers baked once per world
function bakeShroom(g, x, y, s, cap, stem, ga) {
  const top = Math.round(y - s * 1.5), ch = Math.max(2, Math.round(s * 0.65));
  g.save(); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, top, 0, x, top, s * 4.5); gr.addColorStop(0, hexA(cap, ga)); gr.addColorStop(1, hexA(cap, 0));
  g.fillStyle = gr; g.fillRect(x - s * 5, top - s * 5, s * 10, s * 10); g.restore();
  const sw = Math.max(0, Math.round(s * 0.18));
  g.fillStyle = stem; g.fillRect(x - sw, top, sw * 2 + 1, Math.round(y) - top + 2);
  for (let j = 0; j < ch; j++) { const d = (ch - j - 0.5) / ch, hw = Math.round(s * Math.sqrt(1 - d * d)); g.fillStyle = j === 0 ? mixHex(cap, '#ffffff', 0.35) : cap; g.fillRect(x - hw, top - ch + j, hw * 2 + 1, 1); }
  g.fillStyle = mixHex(cap, '#ffffff', 0.5); for (let i = -s + 1; i < s; i += 2) g.fillRect(x + i, top, 1, 1);
}
function stripsFor(w) {
  if (strips[w]) return strips[w];
  const Lk = LOOK[w], S = BW * 3, SH = Math.round(BH * 1.6), out = [];
  for (let li = 0; li < 3; li++) {
    const c = document.createElement('canvas'); c.width = S; c.height = SH;
    const g = c.getContext('2d'), r = rng(w * 31 + li * 7 + 3), col = Lk.layers[li];
    const base = BH * [0.5, 0.64, 0.8][li], amp = BH * [0.15, 0.1, 0.06][li];
    const waves = [1, 2, 3, 5].map((k, i) => ({ k: k * (2 + li), a: (0.4 + r() * 0.6) / (i + 1), p: r() * TAU }));
    const top = new Array(S);
    for (let x = 0; x < S; x++) {
      let v = 0;
      for (const q of waves) { const s = Math.sin((q.k * TAU * x) / S + q.p); v += q.a * (w === 1 ? 1 - 2 * Math.abs(s) : s); }
      top[x] = Math.round(base - amp * v);
    }
    // the silhouette, with a dithered moonlit edge
    const edge = mixHex(col, Lk.rim, 0.35);
    for (let x = 0; x < S; x++) {
      g.fillStyle = col; g.fillRect(x, top[x], 1, SH - top[x]);
      g.fillStyle = edge; g.fillRect(x, top[x], 1, 1);
      for (let y = 1; y < 4; y++) if (bay(x, top[x] + y, 0.5 - y * 0.15)) g.fillRect(x, top[x] + y, 1, 1);
    }
    // waterfalls spilling down the slopes
    const falls = [];
    const nf = Lk.fall ? [2, 3, 1][li] : li === 1 ? 1 : 0;
    for (let i = 0; i < nf; i++) {
      const x = Math.floor(((i + 0.3 + r() * 0.4) / nf) * S), fw = [3, 4, 6][li], y0 = top[x] + 1;
      const k = [0.55, 0.35, 0.15][li], cols = ['#d8f2ff', '#7cc4f0', '#4a86d0'].map((cc) => mixHex(cc, col, k));
      for (let cx = 0; cx < fw; cx++) { g.fillStyle = cols[cx % 3 === 0 ? 1 : cx % 3 === 1 ? 0 : 2]; g.fillRect(x + cx, y0, 1, SH - y0); }
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(x + fw / 2, y0 + 30, 0, x + fw / 2, y0 + 30, 40); gr.addColorStop(0, hexA('#7cc4f0', 0.22 - li * 0.04)); gr.addColorStop(1, hexA('#7cc4f0', 0));
      g.fillStyle = gr; g.fillRect(x - 40, y0 - 10, fw + 80, 90); g.restore();
      falls.push({ x, y0, fw });
    }
    // glowing mushrooms on the slopes, and a few drooping bell flowers up close
    const n = [9, 7, 5][li];
    for (let i = 0; i < n; i++) {
      const x = Math.floor(r() * S), s = Math.round([2, 3, 5][li] * (0.8 + r() * 0.9)), cap = Lk.caps[i % 2];
      const dim = mixHex(cap, col, [0.55, 0.35, 0.15][li]), stem = mixHex('#cfc8f0', col, [0.75, 0.6, 0.45][li]);
      for (const o of [-S, 0, S]) bakeShroom(g, x + o, top[x] + 1, s, dim, stem, [0.15, 0.22, 0.3][li]);
    }
    if (li === 1) for (let i = 0; i < 2; i++) {
      const x = Math.floor(((i + 0.2 + r() * 0.5) / 2) * S), s = 11 + Math.floor(r() * 5), cap = Lk.caps[i % 2];
      for (const o of [-S, 0, S]) bakeShroom(g, x + o, top[x] + 1, s, mixHex(cap, col, 0.3), mixHex('#cfc8f0', col, 0.55), 0.35);
    }
    if (li === 2) for (let i = 0; i < 3; i++) {
      const x = Math.floor(r() * S), hgt = 16 + Math.floor(r() * 10), fc = mixHex('#e6e0ff', col, 0.45);
      g.fillStyle = fc;
      for (let k = 0; k <= hgt; k++) { const q = k / hgt; for (const o of [-S, 0, S]) g.fillRect(Math.round(x + o + Math.sin(q * 2.2) * 6), top[x] - k, 1, 1); }
      for (const o of [-S, 0, S]) { const bx = Math.round(x + o + Math.sin(2.2) * 6) + 1; g.fillRect(bx, top[x] - hgt + 1, 2, 3); }
    }
    out.push({ c, S, SH, k: [0.1, 0.22, 0.42][li], falls });
  }
  strips[w] = out;
  return out;
}
// the canopy overhead: dark leaves along the top edge with vines and glowing bulbs hanging down
function canopyFor(w) {
  if (canopies[w + ':' + BW]) return canopies[w + ':' + BW];
  const Lk = LOOK[w], S = BW * 3, CH = Math.round(BH * 0.32), c = document.createElement('canvas'); c.width = S; c.height = CH;
  const g = c.getContext('2d'), r = rng(w * 97 + 11), leaf = mixHex(Lk.deep, '#000000', 0.3), lit = mixHex(Lk.deep, Lk.rim, 0.35);
  const depth = (x) => 9 + 5 * Math.sin((x / S) * TAU * 6) + 3 * Math.sin((x / S) * TAU * 17 + 1);
  const bulbs = [];
  for (let x = 0; x < S; x++) { g.fillStyle = leaf; g.fillRect(x, 0, 1, Math.round(depth(x))); }
  for (let i = 0; i < S / 5; i++) {   // leaf clumps along the edge
    const x = Math.floor(r() * S), y = Math.round(depth(x)), rad = 2 + Math.floor(r() * 4);
    for (const o of [-S, 0, S]) for (let j = -rad; j <= rad; j++) { const hw = Math.round(Math.sqrt(rad * rad - j * j) * 1.4); g.fillStyle = leaf; g.fillRect(x + o - hw, y + j, hw * 2 + 1, 1); if (j === -rad + 1) { g.fillStyle = lit; g.fillRect(x + o - hw + 1, y + j, 2, 1); } }
  }
  for (let i = 0; i < S / 26; i++) {   // vines
    const x = Math.floor(r() * S), len = 10 + Math.floor(r() * (CH - 22)), y0 = Math.round(depth(x)), vc = mixHex(Lk.deep, Lk.rim, 0.25);
    for (let k = 0; k < len; k++) { const vx = Math.round(x + Math.sin(k * 0.12 + i) * 2); g.fillStyle = vc; for (const o of [-S, 0, S]) g.fillRect(vx + o, y0 + k, 1, 1); if (k % 7 === 3) { g.fillStyle = lit; for (const o of [-S, 0, S]) g.fillRect(vx + o + (k % 14 === 3 ? 1 : -2), y0 + k, 2, 1); } }
    if (r() < 0.7) bulbs.push({ x: Math.round(x + Math.sin(len * 0.12 + i) * 2), y: y0 + len, col: Lk.caps[i % 2], ph: r() * 7 });
  }
  return (canopies[w + ':' + BW] = { c, S, bulbs });
}
function drawCanopy(w, camX) {
  const C2 = canopyFor(w), g = bctx, ox = -((((Math.round(camX * bs * 0.7)) % C2.S) + C2.S) % C2.S);
  g.drawImage(C2.c, ox, 0); g.drawImage(C2.c, ox + C2.S, 0);
  for (const b of C2.bulbs) for (const o of [ox, ox + C2.S]) {
    const x = b.x + o; if (x < -12 || x > BW + 12) continue;
    const a = 0.7 + 0.3 * Math.sin(clock * 2 + b.ph);
    g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, b.y + 1, 0, x, b.y + 1, 9); gr.addColorStop(0, hexA(b.col, 0.45 * a)); gr.addColorStop(1, hexA(b.col, 0)); g.fillStyle = gr; g.fillRect(x - 9, b.y - 8, 18, 18); g.restore();
    g.fillStyle = b.col; g.fillRect(x - 1, b.y, 3, 2); g.fillStyle = mixHex(b.col, '#ffffff', 0.6); g.fillRect(x, b.y, 1, 1);
  }
}
const stars = Array.from({ length: 60 }, (_, i) => ({ x: (i * 0.618034) % 1, y: ((i * 0.381966 * 7) % 1) * 0.6, s: i % 9 === 0 ? 2 : 1, ph: i * 1.7 }));
function drawBackdrop(w, camX, camY, cam0) {
  const Lk = LOOK[w], g = bctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = Lk.sky; g.fillRect(0, 0, BW, BH);
  const hz = mixHex(Lk.horizon, Lk.sky, 0.45);
  [[0.36, 0.0625], [0.42, 0.125], [0.48, 0.25], [0.55, 0.375], [0.61, 0.5]].forEach(([y, lv]) => { g.fillStyle = dither(hz, lv, 1); g.fillRect(0, Math.round(BH * y), BW, Math.ceil(BH * 0.07)); });
  g.fillStyle = dither(hz, 0.62, 1); g.fillRect(0, Math.round(BH * 0.68), BW, BH);
  for (const s of stars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(clock * 0.9 + s.ph));
    g.fillStyle = `rgba(230,235,255,${a})`; g.fillRect(Math.round((((s.x * BW - camX * bs * 0.02) % BW) + BW) % BW), Math.round(s.y * BH), s.s, s.s);
  }
  for (const L of stripsFor(w)) {
    const ox = -((((Math.round(camX * bs * L.k)) % L.S) + L.S) % L.S), oy = Math.round(clamp((cam0 - camY) * bs * L.k * 0.5, -BH * 0.35, BH * 0.45));
    g.drawImage(L.c, ox, oy); g.drawImage(L.c, ox + L.S, oy);
    // water running down the falls
    g.fillStyle = 'rgba(240,250,255,.85)';
    for (const f of L.falls) for (const o of [ox, ox + L.S]) {
      const fx = f.x + o; if (fx < -10 || fx > BW + 10) continue;
      for (let cx = 0; cx < f.fw; cx++) for (let k = 0; k < 3; k++) { const yy = f.y0 + oy + ((((clock * (40 + cx * 7) + k * 37 + cx * 13) % 120) + 120) % 120); g.fillRect(fx + cx, Math.round(yy), 1, 2); }
    }
  }
}

// ---------------------------------------------------------------- level pieces (drawn in world units onto the buffer)
function clearAt(L, x) { return !L.springs.some((s) => Math.abs(s.x + s.w / 2 - x) < 40) && !L.hazards.some((h) => x > h.x - 24 && x < h.x + h.w + 24); }
function drawGround(L, s, Lk, vy1, t) {
  const X0 = sn(s.x), X1 = sn(s.x + s.w), Y = sn(s.y), w = X1 - X0, h = Math.min(s.h, vy1 - s.y + 20);
  ctx.fillStyle = Lk.ground; ctx.fillRect(X0, Y, w, Math.min(h, 70));
  if (h > 70) {
    ctx.fillStyle = Lk.deep; ctx.fillRect(X0, Y + 70, w, h - 70);
    ctx.fillStyle = dither(Lk.ground, 0.5); ctx.fillRect(X0, Y + 70, w, 22);
    ctx.fillStyle = dither(Lk.ground, 0.25); ctx.fillRect(X0, Y + 92, w, 22);
  }
  const r = rng(s.id * 17 + 5);
  ctx.fillStyle = mixHex(Lk.ground, Lk.rim, 0.22);
  for (let i = 0; i < s.w / 30; i++) { const x = s.x + 6 + r() * (s.w - 12), y = s.y + 16 + r() * 60, n = 1 + Math.floor(r() * 2); px(x, y, n, 1); if (n > 1) px(x + U, y + U, 1, 1); }
  // the lit top: a bright line, then dithered moss fading down
  ctx.fillStyle = Lk.rim; ctx.fillRect(X0, Y, w, 2 * U);
  ctx.fillStyle = dither(Lk.rim, 0.5); ctx.fillRect(X0, Y + 2 * U, w, 2 * U);
  ctx.fillStyle = dither(Lk.rim, 0.25); ctx.fillRect(X0, Y + 4 * U, w, 3 * U);
  ctx.fillStyle = Lk.rimHi; for (let x = s.x + r() * 6; x < s.x + s.w - 2; x += 5 + r() * 12) px(x, s.y, 1 + Math.floor(r() * 2), 1);
  ctx.fillStyle = Lk.rim; for (let x = s.x + 2; x < s.x + s.w - 2; x += 4 + r() * 10) { const k = 1 + Math.floor(r() * 3); px(x, s.y - k * U, 1, k); }
  const lo = !L.solids.some((o) => o !== s && o.kind === 'ground' && o.y <= s.y + 1 && Math.abs(o.x + o.w - s.x) < 1);
  const ro = !L.solids.some((o) => o !== s && o.kind === 'ground' && o.y <= s.y + 1 && Math.abs(o.x - (s.x + s.w)) < 1);
  // moss hanging off open edges
  if (lo) { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(X0, Y + 2 * U, U, h); ctx.fillStyle = Lk.rim; for (let k = 0; k < 3; k++) px(s.x - U + k * 2 * U, s.y + 2 * U, 1, 2 + ((s.id + k) % 4)); }
  if (ro) { ctx.fillStyle = dither(Lk.rim, 0.5); ctx.fillRect(X1 - U, Y, U, Math.min(h, 60)); ctx.fillStyle = Lk.rim; for (let k = 0; k < 3; k++) px(s.x + s.w - k * 2 * U, s.y + 2 * U, 1, 2 + ((s.id + k * 2) % 5)); }
  // little glowing mushrooms and bell flowers along the top
  for (let x = s.x + 30; x < s.x + s.w - 20; x += 60) {
    const roll = r(), xx = x + r() * 30;
    if (!clearAt(L, xx)) continue;
    if (roll < 0.32) { const cap = Lk.caps[Math.floor(r() * 2)], sz = 4 + r() * 4; glow(xx, s.y - sz * 1.6, sz * 4, cap, 0.3); ctx.fillStyle = mixHex('#cfc8f0', Lk.ground, 0.3); px(xx - U * 0.5, s.y - sz * 1.4, 1, Math.round(sz * 1.4 * bs)); ctx.fillStyle = cap; pdome(xx, s.y - sz * 1.4, sz, sz * 0.8); ctx.fillStyle = mixHex(cap, '#ffffff', 0.5); px(xx - sz * 0.4, s.y - sz * 1.4 - sz * 0.7, 1, 1); }
    else if (roll < 0.42) bellFlower(xx, s.y, 34 + r() * 26, Lk, t, r() < 0.5 ? 1 : -1);
  }
  return ro;
}
function bellFlower(x, y, hgt, Lk, t, d) {
  const sway = Math.sin(t * 1.3 + x) * 2, n = Math.round(hgt * bs);
  ctx.fillStyle = mixHex('#dcd6f4', Lk.ground, 0.25);
  let tx = x, ty = y;
  for (let k = 0; k <= n; k++) { const q = k / n; tx = x + d * Math.sin(q * 2.3) * hgt * 0.4 + sway * q; ty = y - Math.sin(q * 1.9) * hgt; px(tx, ty, 1, 1); }
  glow(tx, ty + 6, 16, '#e6e0ff', 0.35);
  ctx.fillStyle = '#ece6ff'; pell(tx, ty + 5, 3, 4); ctx.fillStyle = mixHex('#ece6ff', Lk.rim, 0.5); px(tx - U, ty + 8, 2, 1);
}
function drawFall(L, s, Lk, t, vy1) {   // a waterfall spilling out of the cliff below an open ledge
  const land = L.solids.filter((o) => o.kind === 'ground' && o.x <= s.x + s.w + 30 && o.x + o.w > s.x + s.w && o.y > s.y + 20).sort((a, b) => a.y - b.y)[0];
  const x0 = s.x + s.w + 2 * U, y0 = s.y + 6, y1 = land ? land.y : Math.min(vy1, s.y + 700), fw = 8, span = Math.max(1, y1 - y0);
  glow(x0 + (fw * U) / 2, (y0 + y1) / 2, Math.min(160, span / 2 + 30), '#7cc4f0', 0.18);
  const cols = ['#7cc4f0', '#d8f2ff', '#4a86d0', '#9fd6ff', '#5a9ae0', '#c8ecff', '#6aaee8', '#3f74c0'];
  for (let i = 0; i < fw; i++) {
    const cx = x0 + i * U, bend = i === 0 ? 2 * U : 0;
    ctx.fillStyle = cols[i]; ctx.fillRect(sn(cx), sn(y0 + bend), U, sn(y1) - sn(y0 + bend));
    ctx.fillStyle = '#f4fbff';
    for (let k = 0; k < 5; k++) { const yy = y0 + ((((t * (150 + i * 23) + k * 61 + i * 29) % span) + span) % span); px(cx, yy, 1, 2 + (k % 2)); }
  }
  if (!land) { ctx.fillStyle = dither(Lk.sky, 0.5); ctx.fillRect(sn(x0), sn(y1 - 60), fw * U, sn(60)); }
  else {   // splash and mist where it lands
    glow(x0 + 6, y1 - 2, 30, '#c8ecff', 0.35);
    ctx.fillStyle = '#e8f6ff';
    for (let k = 0; k < 7; k++) { const a = (t * 3 + k * 0.37) % 1, sx = x0 + 3 + Math.cos(k * 2.1) * (4 + a * 16), sy = y1 - 2 - Math.sin(a * Math.PI) * 10; px(sx, sy, 1, 1); }
  }
}
function drawCap(s, Lk, vy1) {   // platforms are shelf mushrooms
  const cap = Lk.caps[s.id % 2], cx = s.x + s.w / 2, dark = mixHex(cap, '#000000', 0.45), light = mixHex(cap, '#ffffff', 0.45);
  glow(cx, s.y + 4, Math.max(50, s.w * 0.75), cap, 0.26);
  // the stem, fading into the dark below
  const stem = mixHex(mixHex('#d8d2f4', cap, 0.25), Lk.ground, 0.35), sw = 7, sy = s.y + s.h * 0.6, sl = Math.max(0, Math.min(90, vy1 - sy));
  ctx.fillStyle = stem; ctx.fillRect(sn(cx - sw), sn(sy), sn(sw * 2), sn(sl * 0.5));
  ctx.fillStyle = dither(stem, 0.5); ctx.fillRect(sn(cx - sw), sn(sy) + sn(sl * 0.5), sn(sw * 2), sn(sl * 0.25));
  ctx.fillStyle = dither(stem, 0.25); ctx.fillRect(sn(cx - sw), sn(sy) + sn(sl * 0.75), sn(sw * 2), sn(sl * 0.25));
  ctx.fillStyle = mixHex(stem, '#ffffff', 0.3); ctx.fillRect(sn(cx - sw), sn(sy), U, sn(sl * 0.5));
  // the cap: a rounded top, a lip that curls down at the ends, gills underneath
  const X0 = Math.round((s.x - 2) * bs), X1 = Math.round((s.x + s.w + 2) * bs), Y = Math.round(s.y * bs), Hp = Math.max(6, Math.round(s.h * bs * 1.05)), R = 4;
  for (let j = 0; j < Hp; j++) {
    const lip = j >= Hp - 3 ? j - (Hp - 4) : 0, inset = j < R ? Math.round(R - Math.sqrt(R * R - (R - j - 0.5) ** 2)) : 0;
    ctx.fillStyle = j === 0 ? light : lip ? dark : cap;
    ctx.fillRect((X0 + inset - lip) * U, (Y + j) * U, (X1 - X0 - (inset - lip) * 2) * U, U);
  }
  ctx.fillStyle = mixHex(cap, '#ffffff', 0.2); ctx.fillRect((X0 + 1) * U, (Y + 1) * U, (X1 - X0 - 2) * U, U);
  ctx.fillStyle = mixHex(cap, '#000000', 0.2);
  for (let x = X0 + 4; x < X1 - 4; x += 2) ctx.fillRect(x * U, (Y + Hp) * U, U, U);
  const r = rng(s.id * 5 + 1); ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let x = X0 + 3; x < X1 - 4; x += 5 + Math.floor(r() * 6)) ctx.fillRect(x * U, (Y + 2 + Math.floor(r() * 2)) * U, 2 * U, U);
}
function drawSpring(s, Lk) {
  const P = G.P, used = P.springT && P.t - P.springT < 0.18 && Math.abs(P.x - (s.x + s.w / 2)) < 60, k = used ? 0.6 : 1, cx = s.x + s.w / 2, cap = Lk.warm;
  glow(cx, s.y - 16, 56, cap, 0.45 + 0.08 * Math.sin(clock * 4));
  ctx.fillStyle = '#e8e0d0'; ctx.fillRect(sn(cx - 4), sn(s.y - 14 * k), sn(8), sn(14 * k) + U);
  ctx.fillStyle = mixHex(cap, '#000000', 0.35); pdome(cx, s.y - 12 * k, 23, 14 * k);
  ctx.fillStyle = cap; pdome(cx, s.y - 13 * k - U, 22, 13 * k - U);
  ctx.fillStyle = mixHex(cap, '#ffffff', 0.5); pdome(cx - 4, s.y - 13 * k - 9 * k, 11, 3);
  ctx.fillStyle = '#fff8e8'; for (const [dx, dy] of [[-12, -6], [-3, -11], [8, -8], [15, -4]]) px(cx + dx, s.y - 13 * k + dy * k, 2, 1);
}
function drawWall(s, Lk, vy1) {   // a mossy pillar you can run up; its near face glows with lichen
  const X0 = sn(s.x), X1 = sn(s.x + s.w), Y = sn(s.y), h = Math.min(s.h, vy1 - s.y + 20), body = mixHex(Lk.ground, '#000000', 0.15);
  ctx.fillStyle = body; ctx.fillRect(X0, Y, X1 - X0, h);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(X1 - 2 * U, Y, 2 * U, h);
  const r = rng(s.id * 3 + 7);
  ctx.fillStyle = mixHex(body, Lk.rim, 0.18);
  for (let y = s.y + 8; y < s.y + h; y += 18) { const o = (Math.floor((y - s.y) / 18) % 2) * 9; for (let x = s.x + 4 + o; x < s.x + s.w - 6; x += 18) px(x, y, 3, 1); }
  ctx.fillStyle = Lk.rim; ctx.fillRect(X0, Y, 2 * U, h); ctx.fillStyle = dither(Lk.rim, 0.5); ctx.fillRect(X0 + 2 * U, Y, 2 * U, h);
  ctx.fillStyle = Lk.rimHi; for (let y = s.y + r() * 10; y < s.y + h; y += 6 + r() * 14) px(s.x, y, 1, 1 + Math.floor(r() * 2));
  ctx.fillStyle = Lk.rim; ctx.fillRect(X0, Y, X1 - X0, 2 * U);
  for (let y = s.y + 40; y < s.y + h - 20; y += 70 + r() * 40) { const cap = Lk.caps[1]; glow(s.x - 4, y, 24, cap, 0.3); ctx.fillStyle = cap; pdome(s.x - 3, y + 2, 7, 4); ctx.fillStyle = mixHex(cap, '#ffffff', 0.5); px(s.x - 6, y - 1, 2, 1); }
}
function drawCrate(s, Lk, t) {   // a cracked glowstone block; a dash breaks it
  const X0 = sn(s.x), Y = sn(s.y), w = sn(s.x + s.w) - X0, h = sn(s.y + s.h) - Y, cr = Lk.caps[0];
  glow(s.x + s.w / 2, s.y + s.h / 2, 40, cr, 0.18 + 0.06 * Math.sin(t * 3 + s.id));
  ctx.fillStyle = '#05040a'; ctx.fillRect(X0, Y, w, h);
  ctx.fillStyle = mixHex(Lk.ground, '#ffffff', 0.08); ctx.fillRect(X0 + U, Y + U, w - 2 * U, h - 2 * U);
  ctx.fillStyle = mixHex(Lk.ground, Lk.rim, 0.45); ctx.fillRect(X0 + U, Y + U, w - 2 * U, U); ctx.fillRect(X0 + U, Y + U, U, h - 2 * U);
  const r = rng(s.id * 11 + 3); let cx = 0.25 + r() * 0.5, cy = 0.15;
  ctx.fillStyle = mixHex(cr, Lk.ground, 0.25);
  while (cy < 0.85) { const nx = clamp(cx + (r() - 0.5) * 0.35, 0.15, 0.85), ny = cy + 0.12 + r() * 0.1; for (let k = 0; k <= 3; k++) px(s.x + s.w * mix(cx, nx, k / 3), s.y + s.h * mix(cy, ny, k / 3), 1, 1); if (r() < 0.35) px(s.x + s.w * nx + U, s.y + s.h * ny, 2, 1); cx = nx; cy = ny; }
}
function drawThorns(h, Lk, t) {   // red-glowing crystal spikes: the one thing that hurts
  const col = Lk.thorn, dark = '#1c0610', light = mixHex(col, '#ffffff', 0.55);
  glow(h.x + h.w / 2, h.y + h.h / 2, Math.max(h.w, h.h) * 0.7 + 18, col, 0.28 + 0.08 * Math.sin(t * 4 + h.x));
  const r = rng(Math.round(h.x * 3 + h.y));
  if (h.dir === 'up' || h.dir === 'down') {
    const n = Math.max(2, Math.round(h.w / 11)), sw = (h.w / n) * bs, up = h.dir === 'up', base = Math.round((up ? h.y + h.h : h.y) * bs);
    for (let i = 0; i < n; i++) {
      const cx = h.x * bs + sw * (i + 0.5), tall = Math.round((h.h + 2) * bs * (0.75 + r() * 0.4));
      for (let j = 0; j < tall; j++) {
        const hw = (sw / 2 + 0.5) * (1 - j / tall), a = Math.round(cx - hw), b = Math.max(a + 1, Math.round(cx + hw)), y = up ? base - 1 - j : base + j;
        ctx.fillStyle = dark; ctx.fillRect(a * U, y * U, (b - a) * U, U);
        ctx.fillStyle = j > tall - 3 ? light : col; ctx.fillRect(a * U, y * U, U, U);
      }
    }
  } else {
    const n = Math.max(2, Math.round(h.h / 11)), sh = (h.h / n) * bs, base = Math.round((h.x + h.w) * bs);
    for (let i = 0; i < n; i++) {
      const cy = h.y * bs + sh * (i + 0.5), len = Math.round((h.w + 6) * bs * (0.75 + r() * 0.4));
      for (let j = 0; j < len; j++) {
        const hh = (sh / 2 + 0.5) * (1 - j / len), a = Math.round(cy - hh), b = Math.max(a + 1, Math.round(cy + hh)), x = base - 1 - j;
        ctx.fillStyle = dark; ctx.fillRect(x * U, a * U, U, (b - a) * U);
        ctx.fillStyle = j > len - 3 ? light : col; ctx.fillRect(x * U, a * U, U, U);
      }
    }
  }
}
function drawWind(d, t, Lk) {
  ctx.fillStyle = dither(Lk.caps[0], 0.12); ctx.fillRect(sn(d.x), sn(d.y), sn(d.x + d.w) - sn(d.x), sn(d.y + d.h) - sn(d.y));
  ctx.fillStyle = mixHex(Lk.caps[0], '#ffffff', 0.5);
  for (let i = 0; i < 14; i++) { const yy = d.y + ((((i * 83 - t * (180 + (i % 3) * 60)) % d.h) + d.h) % d.h), xx = d.x + d.w * ((i * 0.37) % 1) + Math.sin(t * 2 + i) * 6; px(xx, yy, 1, i % 3 ? 2 : 3); }
}
function drawGoal(x, y, t, Lk) {   // the way out: a great glowing mushroom
  const cap = Lk.caps[0];
  glow(x, y - 120, 150, cap, 0.45);
  const stem = mixHex('#e4def8', Lk.ground, 0.2);
  ctx.fillStyle = stem; ctx.fillRect(sn(x - 10), sn(y - 110), sn(20), sn(110));
  ctx.fillStyle = dither(mixHex(stem, '#000000', 0.4), 0.5); ctx.fillRect(sn(x + 2), sn(y - 110), sn(8), sn(110));
  ctx.fillStyle = mixHex(cap, '#000000', 0.4); pdome(x, y - 100, 72, 44);
  ctx.fillStyle = cap; pdome(x, y - 104, 70, 42);
  ctx.fillStyle = mixHex(cap, '#ffffff', 0.45); pdome(x - 14, y - 128, 36, 12);
  ctx.fillStyle = mixHex(cap, '#ffffff', 0.25); for (let k = -66; k < 66; k += 4) px(x + k, y - 102, 2, 1);
  ctx.fillStyle = '#ffffff'; for (const [dx, dy] of [[-40, -118], [-14, -136], [22, -126], [46, -112], [4, -116]]) px(x + dx, y + dy, 3, 2);
  ctx.fillStyle = mixHex(cap, '#ffffff', 0.6);
  for (let i = 0; i < 16; i++) { const k = (t * 0.25 + i * 0.0625) % 1, sx = x + Math.sin(i * 2.4 + t) * 60 * (0.3 + k), sy = y - 74 - k * 180; ctx.globalAlpha = 1 - k; px(sx, sy, 1, 1); }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- creatures and pickups
// Kip: a small white spirit with a two-leaf sprout. Feet at (x, y), facing right.
function drawKip(P, x, y, t) {
  const run = P.ground && !P.dead, ph = t * 18, dash = P.dashT > 0;
  const sq = P.landT ? 1 - 0.16 * Math.max(0, 1 - (t - P.landT) * 8) : 1;
  const rx = 11 * (1 + (1 - sq) * 0.7) * (dash ? 1.22 : 1), ry = 12.5 * sq * (dash ? 0.86 : 1), cy = y - 5 - ry;
  glow(x, cy, 40, '#d6dcff', 0.32);
  if (dash) for (let i = 1; i < 4; i++) { ctx.globalAlpha = 0.34 - i * 0.09; ctx.fillStyle = look().caps[0]; pell(x - i * 13, cy, rx, ry); }
  ctx.globalAlpha = 1;
  // feet
  ctx.fillStyle = '#b8b4e6';
  const l1 = run || P.climb ? Math.sin(ph) * 4 : -2, l2 = run || P.climb ? -Math.sin(ph) * 4 : 2;
  if (P.climb) { px(x + rx - 2, cy + l1, 2, 2); px(x + rx - 2, cy + 8 + l2, 2, 2); }
  else { px(x - 6 + l1, y - 4, 2, 2); px(x + 2 + l2, y - 4, 2, 2); }
  // the glide leaf, held over his head
  if (P.glide) {
    const ly = cy - ry - 12 + Math.round(Math.sin(t * 9));
    ctx.fillStyle = '#3f9a4a'; px(x, ly + 2, 1, Math.max(1, Math.round((cy - ry - ly) * bs)));
    glow(x, ly, 30, '#7dff8a', 0.25);
    ctx.fillStyle = '#2f8a44'; pell(x, ly, 22, 4.5); ctx.fillStyle = '#5fdc6a'; pell(x, ly - U, 20, 3); ctx.fillStyle = '#c8ffb8'; pell(x - 2, ly - 2 * U, 10, 1);
  }
  // body: a lavender rim on the shadow side, then white
  ctx.fillStyle = '#9d98d8'; pell(x, cy, rx, ry);
  ctx.fillStyle = '#f2f3ff'; pell(x + U * 0.7, cy - U * 0.7, rx - U * 0.9, ry - U * 0.9);
  ctx.fillStyle = '#ffffff'; pell(x - 2, cy - ry * 0.45, rx * 0.35, ry * 0.25);
  // sprout
  ctx.fillStyle = '#3f9a4a'; px(x - 1, cy - ry - 2 * U, 1, 2);
  ctx.fillStyle = '#7dff8a'; px(x - 1 - 3 * U, cy - ry - 3 * U, 3, 1); px(x - 1 + U, cy - ry - 4 * U, 3, 1);
  // eyes, looking ahead
  const blink = Math.sin(t * 1.7) > 0.985 || P.dead;
  ctx.fillStyle = '#16142c';
  px(x + 1, cy - 3, 1, blink ? 1 : 2); px(x + 6.5, cy - 3, 1, blink ? 1 : 2);
}
function berry(x, y, t) {
  const b = Math.round(Math.sin(t * 3 + x * 0.05) * 1.5);
  glow(x, y + b, 16, '#ffb04a', 0.5);
  ctx.fillStyle = '#e8702a'; pell(x, y + b, 4.6, 4.6);
  ctx.fillStyle = '#ffb04a'; pell(x - 0.6, y + b - 0.6, 3.6, 3.6);
  ctx.fillStyle = '#fff2c8'; px(x - 2, y + b - 2.4, 1, 1);
}
function seed(x, y, t, got) {
  const b = Math.round(Math.sin(t * 2.4 + x) * 2.5);
  if (!got) {
    glow(x, y + b, 46, '#ffd36a', 0.55);
    const s = 3 + Math.round(1.5 + 1.5 * Math.sin(t * 4));
    ctx.fillStyle = '#fff6d0'; px(x - (s + 6) * U, y + b, 2 * (s + 6) + 1, 1); px(x, y + b - (s + 6) * U, 1, 2 * (s + 6) + 1);
  }
  ctx.globalAlpha = got ? 0.3 : 1;
  ctx.fillStyle = '#a86410'; pell(x, y + b + 1, 8, 10);
  ctx.fillStyle = '#ffc83a'; pell(x - 0.8, y + b, 7, 9);
  ctx.fillStyle = '#fff0a8'; pell(x - 2.5, y + b - 3, 2.6, 4);
  ctx.fillStyle = '#ffc83a'; px(x - 1, y + b - 12, 2, 2);
  ctx.globalAlpha = 1;
}
function beetle(q, t, Lk) {
  const x = q.x + q.w / 2, y = q.y + q.h;
  ctx.fillStyle = '#07060e';
  for (let i = -1; i <= 1; i++) px(x + i * 7 + Math.sin(t * 12 + i * 2) * 2.5, y - 4, 1, 4);
  pell(x + 2, y - 11, 17, 11.5);
  ctx.fillStyle = '#1c1838'; pell(x + 2, y - 11.5, 15.5, 10);
  ctx.fillStyle = mixHex(Lk.caps[1], '#1c1838', 0.4); pell(x + 5, y - 16, 8, 3);
  ctx.fillStyle = mixHex(Lk.caps[1], '#ffffff', 0.3); px(x + 6, y - 18, 2, 1);
  ctx.fillStyle = '#07060e'; px(x + 2, y - 21, 1, 10);
  pell(x - 13, y - 8, 6.5, 5.5);
  glow(x - 16, y - 9, 10, '#ff4040', 0.7); ctx.fillStyle = '#ff7a6a'; px(x - 17, y - 10, 1, 1);
}
function bat(q, t) {
  const x = q.x + q.w / 2, y = q.y + q.h / 2, f = Math.sin(t * 16);
  ctx.fillStyle = '#07060e';
  for (const s of [-1, 1]) for (let k = 1; k <= 11; k++) { const wy = y - 2 - f * k * 0.8 - Math.sin((k / 11) * Math.PI) * 5; px(x + s * (5 + k * 2) - (s < 0 ? 2 * U : 0), wy, 2, Math.max(1, 4 - Math.floor(k / 4))); }
  pell(x, y, 7.5, 8); px(x - 6, y - 12, 2, 4); px(x + 4, y - 12, 2, 4);
  glow(x, y - 1, 12, '#ffe060', 0.5); ctx.fillStyle = '#ffe86a'; px(x - 3, y - 2, 1, 1); px(x + 2, y - 2, 1, 1);
}

// ---------------------------------------------------------------- crisp UI pieces, in the style of Orbit Hop
function panel(x, y, w, h, r = 22) {
  ctx.fillStyle = 'rgba(6,7,16,.92)'; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1;
  rr(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function pill(x, y, w, h, label, col, fn) {
  ctx.fillStyle = 'rgba(6,7,16,.85)'; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = hexA(col, 0.75); ctx.lineWidth = 1.5; rr(x + 0.75, y + 0.75, w - 1.5, h - 1.5, 13.5); ctx.stroke();
  txt(label, x + w / 2, y + h / 2 + 5.5, 15, '#fff', 800);
  btns.push({ x, y, w, h, fn });
}
function pulse(s, x, y, size = 19) { const a = ctx.globalAlpha; ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(clock * 4)); txt(s, x, y, size, '#fff'); ctx.globalAlpha = a; }
function hudBerry(x, y, s = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, 16 * s); g.addColorStop(0, 'rgba(255,170,70,.55)'); g.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 16 * s, y - 16 * s, 32 * s, 32 * s);
  ctx.fillStyle = '#ffa040'; ell(x, y, 5.5 * s, 5.5 * s); ctx.fill(); ctx.fillStyle = '#ffe6a8'; ell(x - 1.8 * s, y - 1.8 * s, 1.7 * s, 1.7 * s); ctx.fill();
}
function seedShape(x, y, s) { ctx.beginPath(); ctx.moveTo(x, y - 12 * s); ctx.bezierCurveTo(x + 10 * s, y - 6 * s, x + 8 * s, y + 8 * s, x, y + 11 * s); ctx.bezierCurveTo(x - 8 * s, y + 8 * s, x - 10 * s, y - 6 * s, x, y - 12 * s); }
function seedIcon(x, y, state, s = 0.75) {   // state: 0 not found, 1 found before, 2 found now
  if (state === 0) { ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.5; seedShape(x, y, s); ctx.stroke(); return; }
  const a = ctx.globalAlpha; ctx.globalAlpha = a * (state === 1 ? 0.5 : 1);
  const g = ctx.createLinearGradient(x - 6, y - 9, x + 6, y + 9); g.addColorStop(0, '#fff3c0'); g.addColorStop(1, '#e8a020');
  ctx.fillStyle = g; seedShape(x, y, s); ctx.fill(); ctx.globalAlpha = a;
}
function leafIcon(x, y, s, on) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.quadraticCurveTo(0, -8, 10, 0); ctx.quadraticCurveTo(0, 8, -10, 0);
  if (on) { const g = ctx.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, '#fff1a8'); g.addColorStop(1, '#e0a018'); ctx.fillStyle = g; ctx.fill(); }
  else { ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.4; ctx.stroke(); }
  ctx.restore();
}
function lockIcon(x, y, a = 0.4) { ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(x, y - 3, 4.5, Math.PI, 0); ctx.stroke(); ctx.fillStyle = `rgba(255,255,255,${a})`; rr(x - 6.5, y - 3, 13, 10, 2.5); ctx.fill(); }

// ---------------------------------------------------------------- playing a level
let G = null;
const VIEW = 460;   // world pixels across the screen
function startLevel(n, retry) {
  const L = C.makeLevel(n), Wd = C.WORLDS[L.world];
  G = { L, Wd, P: C.newPlayer(L), cam: { x: 0, y: -200 }, acc: 0, hold: false, press: false, dash: false, state: 'intro', stT: 0, attempts: retry ? (G && G.L.n === n ? G.attempts + 1 : 1) : 1,
    fx: [], pops: [], shake: 0, result: null, resT: 0, prevGot: 0, prevSeeds: 0, lastGround: true, t0: performance.now() };
  snapCam(); G.cam0 = G.cam.y;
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
    if (P.stompT && P.stompT > (G.lastStomp || 0)) { G.lastStomp = P.stompT; Arcade.tone(300, 0.1, 'square', 0.06, 600); burst(P.x, P.y, ['#ff7a6a', '#fff'], 10); }
    if (P.springT && P.springT > (G.lastSpring || 0)) { G.lastSpring = P.springT; Arcade.tone(260, 0.25, 'triangle', 0.08, 900); }
    if (P.dead) { G.state = 'dead'; G.stT = 0; G.shake = 8; Arcade.buzz('lose'); Arcade.noise(0.3, 0.1, 700); Arcade.tone(400, 0.35, 'triangle', 0.07, 120); burst(P.x, P.y - 18, ['#f2f3ff', '#b8b4e6', '#7dff8a'], 26); save.deaths++; persist();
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
function dust(x, y, n) { for (let i = 0; i < n; i++) G.fx.push({ x: x + rand(-8, 8), y, vx: rand(-60, 20), vy: rand(-80, -20), t: 0, life: 0.4, col: 'rgba(200,210,255,.6)', r: rand(2, 4) }); }
function burst(x, y, cols, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = rand(60, 240); G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: rand(0.4, 0.9), col: cols[i % cols.length], r: rand(2, 4) }); } }
function win() {
  const P = G.P, n = G.L.n, r = rec(n), got = P.got.size, time = (performance.now() - G.t0) / 1000;
  const seeds = r.seeds.map((v, i) => v || P.seeds.has(i)), leaf = r.leaf || got === 100;
  const res = { time, got, newBest: got > r.berries, seeds: [0, 1, 2].map((i) => P.seeds.has(i)), oldSeeds: r.seeds.slice(), leaf: got === 100, newLeaf: got === 100 && !r.leaf, first: !save.lv[n] };
  save.lv[n] = { berries: Math.max(r.berries, got), seeds, leaf, time: r.time ? Math.min(r.time, time) : time };
  if (n + 1 > save.open && n < C.LEVELS) save.open = n + 1;
  persist();
  G.state = 'won'; G.result = res; G.resT = 0;
  Arcade.track('canopy_level_end', { level: n, world: G.L.world + 1, berries: got, seeds: P.seeds.size, attempts: G.attempts, time: Math.round(time), leaf: res.leaf, first: res.first });
  Arcade.buzz('win'); [523, 659, 784, 1047].forEach((f, i) => Arcade.tone(f, 0.16, 'triangle', 0.09, 0, i * 0.11));
}

// ---------------------------------------------------------------- drawing a level
const motes = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.9, ph: Math.random() * 7 }));
function drawLevel() {
  const L = G.L, Lk = look(), cam = G.cam, t = clock, P = G.P, main = ctx;
  ctx = bctx;
  drawBackdrop(L.world, cam.x, cam.y, G.cam0);
  const shx = G.shake > 0.3 ? Math.round(rand(-G.shake, G.shake) * bs) : 0, shy = G.shake > 0.3 ? Math.round(rand(-G.shake, G.shake) * bs) : 0;
  ctx.setTransform(bs, 0, 0, bs, -Math.round(cam.x * bs) + shx, -Math.round(cam.y * bs) + shy);
  const vx0 = cam.x - 80, vx1 = cam.x + VIEW + 80, vy0 = cam.y - 80, vy1 = cam.y + BH * U + 80;
  const vis = (o) => o.x + o.w > vx0 && o.x < vx1 && o.y < vy1 && o.y + (o.h || 0) > vy0;
  for (const d of L.drafts) if (vis(d)) drawWind(d, t, Lk);
  for (const s of L.solids) {
    if (!vis(s) || P.gone.has(s.id)) continue;
    if (s.kind === 'ground') { if (drawGround(L, s, Lk, vy1, t) && (Lk.fall ? s.id % 3 !== 0 : s.id % 4 === 0)) drawFall(L, s, Lk, t, vy1); }
    else if (s.kind === 'wall') drawWall(s, Lk, vy1);
  }
  for (const s of L.solids) { if (!vis(s) || P.gone.has(s.id)) continue; if (s.kind === 'plat') drawCap(s, Lk, vy1); else if (s.kind === 'crate') drawCrate(s, Lk, t); }
  for (const s of L.springs) if (vis({ ...s, y: s.y - 40, h: 40 })) drawSpring(s, Lk);
  for (const h of L.hazards) if (vis(h)) drawThorns(h, Lk, t);
  for (const e of L.enemies) { if (P.gone.has(e.id)) continue; const q = C.enemyPos(e, P.t); if (!vis(q)) continue; if (e.kind === 'beetle') beetle(q, t, Lk); else bat(q, t); }
  for (let i = 0; i < L.berries.length; i++) { const b = L.berries[i]; if (P.got.has(i) || b.x < vx0 || b.x > vx1) continue; berry(b.x, b.y, t); }
  ctx.fillStyle = '#fff2c0';
  for (const p of G.pops) { if (p.t > 0.3) continue; const s = 1 + Math.round((p.t / 0.3) * 4); ctx.globalAlpha = 1 - p.t / 0.3; px(p.x - s * U, p.y, 2 * s + 1, 1); px(p.x, p.y - s * U, 1, 2 * s + 1); }
  ctx.globalAlpha = 1; G.pops = G.pops.filter((p) => p.t < 0.3);
  L.seeds.forEach((s, i) => { if (s.x > vx0 && s.x < vx1) seed(s.x, s.y, t, P.seeds.has(i)); });
  if (L.goal.x > vx0 - 160 && L.goal.x < vx1 + 160) drawGoal(L.goal.x, L.goal.y, t, Lk);
  if (!(G.state === 'dead' && G.stT > 0.08)) drawKip(P, P.x, P.y, t);
  for (const f of G.fx) { ctx.globalAlpha = 1 - f.t / f.life; ctx.fillStyle = f.col; px(f.x, f.y, f.r > 3 ? 2 : 1, f.r > 3 ? 2 : 1); }
  ctx.globalAlpha = 1;
  // the canopy overhead, then fireflies drifting in front of everything
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawCanopy(L.world, cam.x);
  for (const m of motes) {
    const x = Math.round(((((m.x * BW * 1.3 - cam.x * bs * m.z * 0.6 + Math.sin(t * 0.7 + m.ph) * 10) % (BW * 1.3)) + BW * 1.3) % (BW * 1.3)) - BW * 0.15);
    const y = Math.round((((m.y * BH + Math.sin(t * 0.5 + m.ph) * 16 - cam.y * bs * m.z * 0.2 - t * 4 * m.z) % BH) + BH) % BH);
    const a = (0.45 + 0.55 * Math.sin(t * 2 + m.ph * 3)) * m.z;
    if (a <= 0.05) continue;
    const col = m.z > 0.9 ? Lk.caps[0] : '#f2f0ff';
    ctx.fillStyle = hexA(col, a * 0.25); ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = hexA(col, Math.min(1, a)); ctx.fillRect(x, y, 1, 1);
  }
  ctx = main;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, 0, 0, BW * PX, BH * PX);
  ctx.imageSmoothingEnabled = true;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawHud();
}
function drawHud() {
  const L = G.L, P = G.P, Lk = look(), top = safeTop() + 18, sv = rec(L.n).seeds, acc = Lk.caps[0];
  // a hairline of progress along the top edge
  const k = clamp((P.x - L.startX) / (L.endX - L.startX), 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(0, safeTop(), W, 2); ctx.fillStyle = hexA(acc, 0.9); ctx.fillRect(0, safeTop(), W * k, 2);
  if (G.state === 'run' || G.state === 'dead') {
    ctx.font = `800 40px ${FONT}`; const nw = ctx.measureText(String(P.got.size)).width;
    hudBerry(W / 2 - nw / 2 - 16, top + 27, 1.1);
    txt(String(P.got.size), W / 2 + 6, top + 42, 40, '#fff');
    for (let i = 0; i < 3; i++) seedIcon(W - 74 + i * 22, top + 26, P.seeds.has(i) ? 2 : sv[i] ? 1 : 0, 0.72);
  }
  if (G.state === 'intro') {
    const a = G.tip ? 1 : clamp(1 - (G.stT - 0.55) / 0.35, 0, 1), cy = H * 0.3;
    ctx.globalAlpha = a;
    txt(`WORLD ${L.world + 1} · LEVEL ${((L.n - 1) % C.PER_WORLD) + 1}`, W / 2, cy - 30, 12, hexA(acc, 0.9), 800);
    txt(G.Wd.name.toUpperCase(), W / 2, cy + 8, 34, '#fff');
    if (G.tip) {
      const pw = Math.min(330, W - 40), px0 = W / 2 - pw / 2, py = cy + 36;
      panel(px0, py, pw, 106, 20);
      txt('NEW TRICK', W / 2, py + 27, 11, acc, 800);
      wrapTxt(G.tip.replace(/^New: /, ''), W / 2, py + 53, pw - 44, 14, '#e4e6f4');
      pulse('TAP TO RUN', W / 2, py + 152, 18);
    } else if (G.attempts > 1) txt(`TRY ${G.attempts}`, W / 2, cy + 36, 13, 'rgba(255,255,255,.55)', 800);
    ctx.globalAlpha = 1;
  }
  if (L.ability >= 4 && G.state === 'run' && P.t < 4) {
    ctx.globalAlpha = 0.55 * clamp(4 - P.t, 0, 1);
    txt('JUMP', W * 0.25, H - safeBottom() - 34, 13, '#fff', 800); txt('DASH', W * 0.75, H - safeBottom() - 34, 13, '#fff', 800);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(W / 2 - 0.5, H - safeBottom() - 76, 1, 56); ctx.globalAlpha = 1;
  }
  if (G.state === 'dead') { ctx.fillStyle = `rgba(0,0,0,${Math.min(0.55, G.stT * 1.2)})`; ctx.fillRect(0, 0, W, H); }
  if (G.state === 'won') drawResult();
}
function wrapTxt(s, x, y, w, size, col, lh = size * 1.4) {
  ctx.font = `600 ${size}px ${FONT}`; const words = s.split(' '); let line = '', n = 0;
  for (const wd of words) { const t2 = line ? line + ' ' + wd : wd; if (ctx.measureText(t2).width > w && line) { txt(line, x, y + n * lh, size, col, 600); n++; line = wd; } else line = t2; }
  if (line) txt(line, x, y + n * lh, size, col, 600);
}
function drawResult() {
  const R = G.result, k = ease(G.resT / 0.35), pw = Math.min(340, W - 32), ph = 214, px0 = W / 2 - pw / 2, n = G.L.n, acc = look().caps[0];
  ctx.fillStyle = `rgba(2,3,8,${0.7 * k})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k;
  const py = Math.max(safeTop() + 70, H * 0.5 - ph / 2 - 70) + (1 - k) * 30;
  panel(px0, py, pw, ph, 22);
  txt('LEVEL CLEAR', W / 2, py + 30, 12, acc, 800);
  const ck = clamp((G.resT - 0.3) / 1.1, 0, 1), shown = Math.round(R.got * (1 - Math.pow(1 - ck, 3)));
  if (ck > 0 && ck < 1 && shown !== G.lastShown) Arcade.tone(700 + (shown % 10) * 30, 0.025, 'square', 0.025);
  G.lastShown = shown;
  txt(String(shown), W / 2, py + 88, 60, '#fff');
  txt('OF 100 GLOWBERRIES', W / 2, py + 110, 10, '#7f86a6', 800);
  const secs = Math.round(R.time || 0);
  const stats = [['SEEDS', `${R.seeds.filter(Boolean).length}/3`, '#ffd166'], ['TIME', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, '#e6e8f4'], ['TRIES', String(G.attempts), '#e6e8f4']];
  const cw = (pw - 24) / 3, sy = py + 122;
  stats.forEach(([lab, val, col], i) => {
    const cx = px0 + 12 + cw * (i + 0.5), sk = clamp((G.resT - 0.7 - i * 0.1) / 0.3, 0, 1);
    ctx.globalAlpha = k * sk; txt(val, cx, sy + 24 + (1 - sk) * 8, 22, col, 800); txt(lab, cx, sy + 43 + (1 - sk) * 8, 10, '#7f86a6', 800);
    if (i) { ctx.globalAlpha = k * sk * 0.12; ctx.fillStyle = '#fff'; ctx.fillRect(px0 + 12 + cw * i, sy + 6, 1, 40); }
  });
  ctx.globalAlpha = k;
  ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(px0 + 20, py + ph - 42, pw - 40, 1);
  const fy = py + ph - 17;
  leafIcon(px0 + 32, fy - 5, 0.9, R.leaf);
  txt(R.leaf ? (R.newLeaf ? 'GOLD LEAF!' : 'GOLD LEAF') : 'ALL 100 FOR A GOLD LEAF', px0 + 48, fy, 12, R.leaf ? '#ffd166' : '#7f86a6', 800, 'left');
  if (R.newBest && G.resT > 1.4) { ctx.save(); ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 10; txt('NEW BEST', px0 + pw - 22, fy, 13, '#ffd166', 800, 'right'); ctx.restore(); }
  else txt(`BEST ${Math.max(rec(n).berries, R.got)}`, px0 + pw - 22, fy, 12, '#7f86a6', 800, 'right');
  if (G.resT > 0.9) {
    const bw = 124, by = py + ph + 18;
    pill(W / 2 - bw - 6, by, bw, 50, 'MAP', '#9aa6d8', toMap);
    pill(W / 2 + 6, by, bw, 50, 'RETRY', '#ffd166', () => startLevel(n, true));
    pulse(n < C.LEVELS ? 'TAP FOR NEXT LEVEL' : 'TAP FOR THE MAP', W / 2, by + 104, 18);
  }
  ctx.globalAlpha = 1;
}
function toMap() { screen = 'map'; G = null; scrollToOpen(); }
function nextFromResult() { if (G.L.n < C.LEVELS) startLevel(G.L.n + 1); else toMap(); }

// ---------------------------------------------------------------- the level map
let mapY = 0, mapVel = 0, drag = null;
const PANEL = 312;
const mapTop = () => safeTop() + 86;
const maxMap = () => Math.max(0, C.WORLDS.length * PANEL + 30 - (H - mapTop() - safeBottom()));
function scrollToOpen() { const w = Math.floor((Math.min(save.open, C.LEVELS) - 1) / C.PER_WORLD); mapY = clamp(w * PANEL - 10, 0, maxMap()); }
function nodeAt(w, i, y0) { const span = W - 112; return { x: 56 + (i / (C.PER_WORLD - 1)) * span, y: y0 + 186 + Math.sin(i * 1.25 + w * 2) * 34 }; }
function drawMap() {
  ctx.fillStyle = '#03040a'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { const x = (i * 131.7) % W, y = (((i * 89.3 - mapY * 0.2) % H) + H) % H; ctx.fillStyle = `rgba(230,235,255,${0.2 + 0.3 * Math.abs(Math.sin(clock + i))})`; ctx.fillRect(Math.round(x), Math.round(y), 1.5, 1.5); }
  const top = mapTop(), k = PX / dpr;
  ctx.save(); ctx.beginPath(); ctx.rect(0, top - 8, W, H - top + 8); ctx.clip();
  C.WORLDS.forEach((Wd, w) => {
    const Lk = LOOK[w], y0 = top + w * PANEL - mapY, bh = PANEL - 18, first = w * C.PER_WORLD + 1, open = save.open >= first;
    if (y0 > H || y0 + PANEL < 0) return;
    // the world's own pixel scene, drifting slowly behind
    ctx.save(); rr(12, y0, W - 24, bh, 24); ctx.clip();
    ctx.fillStyle = Lk.sky; ctx.fillRect(12, y0, W - 24, bh);
    ctx.fillStyle = Lk.horizon; ctx.globalAlpha = 0.6; ctx.fillRect(12, y0 + bh * 0.55, W - 24, bh); ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    for (const L of stripsFor(w)) {
      const off = -((w * 173 + clock * 5 * L.k) % L.S), dy = y0 + bh - BH * 0.84 * k;
      ctx.drawImage(L.c, Math.round(off * k), Math.round(dy), L.S * k, L.SH * k); ctx.drawImage(L.c, Math.round((off + L.S) * k), Math.round(dy), L.S * k, L.SH * k);
    }
    ctx.imageSmoothingEnabled = true;
    const sh = ctx.createLinearGradient(0, y0, 0, y0 + bh); sh.addColorStop(0, 'rgba(0,0,0,.55)'); sh.addColorStop(0.4, 'rgba(0,0,0,.15)'); sh.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = sh; ctx.fillRect(12, y0, W - 24, bh);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; rr(12.5, y0 + 0.5, W - 25, bh - 1, 24); ctx.stroke();
    let wb = 0, ws = 0; for (let i = 0; i < C.PER_WORLD; i++) { const r = rec(first + i); wb += r.berries; ws += r.seeds.filter(Boolean).length; }
    txt(`WORLD ${w + 1}`, 32, y0 + 34, 11, hexA(Lk.caps[0], 0.9), 800, 'left');
    txt(Wd.name.toUpperCase(), 32, y0 + 62, 24, '#fff', 800, 'left');
    txt(String(wb), W - 52, y0 + 38, 14, '#fff', 800, 'right'); hudBerry(W - 37, y0 + 33, 0.85);
    txt(`${ws}/18`, W - 52, y0 + 62, 14, '#fff', 800, 'right'); seedIcon(W - 37, y0 + 57, 2, 0.55);
    if (!open) { ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(12, y0, W - 24, bh, 24); ctx.fill(); lockIcon(W / 2, y0 + 166, 0.7); txt(`FINISH WORLD ${w} TO OPEN`, W / 2, y0 + 200, 12, 'rgba(255,255,255,.7)', 800); return; }
    // the trail between levels
    ctx.save(); ctx.setLineDash([3, 7]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i < C.PER_WORLD; i++) { const p = nodeAt(w, i, y0); if (i) { const q = nodeAt(w, i - 1, y0); ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 - 22, p.x, p.y); } else ctx.moveTo(p.x, p.y); }
    ctx.stroke(); ctx.restore();
    for (let i = 0; i < C.PER_WORLD; i++) {
      const n = first + i, r = rec(n), p = nodeAt(w, i, y0), avail = n <= save.open, next = n === save.open && !save.lv[n], R = 22;
      if (next) { const g = 9 + Math.sin(clock * 4) * 1.5; ctx.strokeStyle = hexA(Lk.caps[0], 0.45 + 0.35 * Math.sin(clock * 4)); ctx.lineWidth = 2; ell(p.x, p.y, R + g, R + g); ctx.stroke(); }
      ctx.fillStyle = 'rgba(5,6,14,.9)'; ell(p.x, p.y, R, R); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2.5; ell(p.x, p.y, R, R); ctx.stroke();
      if (!avail) { lockIcon(p.x, p.y + 2, 0.35); continue; }
      if (r.berries) { ctx.strokeStyle = r.leaf ? '#ffd166' : Lk.caps[0]; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(p.x, p.y, R, -Math.PI / 2, -Math.PI / 2 + (TAU * r.berries) / 100); ctx.stroke(); ctx.lineCap = 'butt'; }
      txt(String(i + 1), p.x, p.y + 6.5, 18, '#fff', 800);
      for (let s = 0; s < 3; s++) seedIcon(p.x + (s - 1) * 11, p.y + R + 14, r.seeds[s] ? 2 : 0, 0.42);
      if (r.leaf) leafIcon(p.x + R - 2, p.y - R + 3, 0.65, true);
      btns.push({ x: p.x - R - 6, y: p.y - R - 6, w: R * 2 + 12, h: R * 2 + 26, fn: () => startLevel(n), map: true });
    }
  });
  ctx.restore();
  const tt = totals(), ty = safeTop() + 14;
  txt('CANOPY DASH', W / 2, ty + 32, 28, '#ffffff', 800);
  txt(`${tt.b} BERRIES · ${tt.s} SEEDS · ${tt.l} GOLD LEAVES`, W / 2, ty + 54, 10.5, 'rgba(255,255,255,.5)', 800);
}

// ---------------------------------------------------------------- menu
function openHelp(from) {
  const sh = Arcade.sheet('HOW TO PLAY', `<div class="cd-help">
    <p><b>Run.</b> Kip runs by himself. Tap to jump, and hold for a higher jump. Land on beetles to bounce off them.</p>
    <p><b>Berries.</b> Each level has 100 glowberries laid along the best path. Get all of them in one run for a gold leaf.</p>
    <p><b>Sun seeds.</b> Three per level, hidden above the trail. Big, well-timed jumps reach them.</p>
    <p><b>New tricks.</b> World 2: keep holding while falling to glide, and ride the wind up. World 3: run into mossy walls to run up them, and tap on a wall to leap past thorns. World 4: tap the right side of the screen to dash through glowstone and critters.</p>
    <p><b>Falling.</b> Fall or touch the red crystal thorns and you start the level again right away. Levels are short.</p></div>`,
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
  if (G.state === 'won') { if (G.resT > 0.9) { Arcade.buzz('click'); nextFromResult(); } return; }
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
