// Scrap Hauler: build a cargo ship out of scrap, then fly it through a sector and hope it holds together.
// At the dock, buy parts and bolt them onto the grid around your cockpit. On a voyage, pick one of two
// encounters at each fork: load crates, fight pirates, dodge meteor showers. Anything that loses its
// connection to the cockpit breaks off. Earn the sector's quota to clear it.
// The rules live in hauler-core.js; this file draws everything and runs the screens.
'use strict';
Arcade.enter('hauler');
const C = window.HaulerCore;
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

// ---------------------------------------------------------------- save
const SAVE_KEY = 'hauler-save-v1';
function fresh() { return { credits: 120, ship: C.newShip(), sector: 1, cleared: 0, stars: {}, best: {}, voyages: 0, wrecks: 0, helped: false }; }
let save = (() => { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.ship) return Object.assign(fresh(), s); } catch (e) { /* new game */ } return fresh(); })();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- canvas
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  makeStars();
}
window.addEventListener('resize', resize);
function txt(s, x, y, size, col, weight = 800, align = 'center', g = ctx) {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align;
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillText(s, x, y + 1.5);
  g.fillStyle = col; g.fillText(s, x, y);
}
function rr(x, y, w, h, r, g = ctx) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); }
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (c) => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function wrap(s, x, y, w, size, col, lh = size * 1.3, align = 'center', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = s.split(' '); let line = '', n = 0;
  for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (ctx.measureText(t).width > w && line) { txt(line, x, y + n * lh, size, col, weight, align); n++; line = wd; } else line = t; }
  if (line) txt(line, x, y + n * lh, size, col, weight, align);
  return n + 1;
}

// ---------------------------------------------------------------- parts art
// Ship parts are engineered hardware lit from the top left: gunmetal plates with a bevel and panel
// seams, and one colour of light per part (engine glow, shield blue, lit cabin windows, cockpit glass).
// Each part is drawn in its cell (x, y is the top-left, s the cell size). c: { t, hp }.
const HULL = '#424c5d';
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function srng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }
function plate(g, x, y, s, base = HULL, r = 0.12) {
  const i = Math.max(1, s * 0.035), X = x + i, Y = y + i, S = s - i * 2, R = s * r;
  g.fillStyle = '#0a0d13'; rr(X, Y, S, S, R, g); g.fill();
  const gr = g.createLinearGradient(X, Y, X + S * 0.5, Y + S); gr.addColorStop(0, shade(base, 0.16)); gr.addColorStop(1, shade(base, -0.3));
  g.fillStyle = gr; rr(X + 1.2, Y + 1.2, S - 2.4, S - 2.4, Math.max(0, R - 1), g); g.fill();
  g.lineWidth = Math.max(1, s * 0.022);
  g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(X + R, Y + 2.2); g.lineTo(X + S - R, Y + 2.2); g.moveTo(X + 2.2, Y + R); g.lineTo(X + 2.2, Y + S - R); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.moveTo(X + R, Y + S - 2.2); g.lineTo(X + S - R, Y + S - 2.2); g.moveTo(X + S - 2.2, Y + R); g.lineTo(X + S - 2.2, Y + S - R); g.stroke();
}
function rivets(g, x, y, s, k = 0.17) {
  for (const [a, b] of [[k, k], [1 - k, k], [k, 1 - k], [1 - k, 1 - k]]) { g.fillStyle = 'rgba(0,0,0,.5)'; ell(g, x + s * a, y + s * b + 0.6, s * 0.03, s * 0.03); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; ell(g, x + s * a, y + s * b, s * 0.022, s * 0.022); g.fill(); }
}
function seam(g, x1, y1, x2, y2, s) {
  g.lineWidth = Math.max(1, s * 0.02);
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(x1, y1 + 1); g.lineTo(x2, y2 + 1); g.stroke();
}
function glowDot(g, x, y, r, col, a = 1) {
  g.save(); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, hexA(col, Math.min(1, 0.6 * a))); gr.addColorStop(1, hexA(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
function crate(g, x, y, s) {
  g.fillStyle = '#2a1808'; g.fillRect(x, y, s, s);
  const gr = g.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, '#eaa94e'); gr.addColorStop(1, '#a4652a');
  g.fillStyle = gr; g.fillRect(x + 1, y + 1, s - 2, s - 2);
  g.fillStyle = 'rgba(60,30,8,.55)'; g.fillRect(x + 1, y + s * 0.42, s - 2, s * 0.16);
  g.fillStyle = 'rgba(255,240,200,.4)'; g.fillRect(x + 1, y + 1, s - 2, Math.max(1, s * 0.08));
}
function drawPart(g, c, x, y, s, o = {}) {
  const t = o.t || 0, cx = x + s / 2, cy = y + s / 2, P = C.PARTS[c.t];
  switch (c.t) {
    case 'frame': {   // an open girder: you can see space through it
      const i = s * 0.13, w = s * 0.11;
      const path = () => { g.beginPath(); g.rect(x + i, y + i, s - i * 2, s - i * 2); g.moveTo(x + i, y + i); g.lineTo(x + s - i, y + s - i); g.moveTo(x + s - i, y + i); g.lineTo(x + i, y + s - i); };
      g.lineJoin = 'round'; g.strokeStyle = '#0a0d13'; g.lineWidth = w + 2.5; path(); g.stroke();
      g.strokeStyle = '#596478'; g.lineWidth = w; path(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(1, s * 0.02);
      g.beginPath(); g.moveTo(x + i, y + i - w * 0.3); g.lineTo(x + s - i, y + i - w * 0.3); g.moveTo(x + i - w * 0.3, y + i); g.lineTo(x + i - w * 0.3, y + s - i); g.stroke();
      for (const [a, b] of [[i, i], [s - i, i], [i, s - i], [s - i, s - i], [s / 2, s / 2]]) { g.fillStyle = '#262d3a'; ell(g, x + a, y + b, w * 0.78, w * 0.78); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; ell(g, x + a - w * 0.18, y + b - w * 0.18, w * 0.24, w * 0.24); g.fill(); }
      break;
    }
    case 'armor': {
      plate(g, x, y, s, '#59616f', 0.08);
      g.fillStyle = shade('#59616f', 0.06); rr(x + s * 0.18, y + s * 0.18, s * 0.64, s * 0.64, s * 0.05, g); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(1, s * 0.03); rr(x + s * 0.18, y + s * 0.18, s * 0.64, s * 0.64, s * 0.05, g); g.stroke();
      g.save(); g.beginPath(); g.rect(x + s * 0.18, y + s * 0.43, s * 0.64, s * 0.14); g.clip();
      g.fillStyle = '#16191f'; g.fillRect(x, y + s * 0.43, s, s * 0.14); g.fillStyle = '#d0a038';
      for (let k = -1; k < 6; k++) { const bx = x + s * 0.18 + k * s * 0.16; g.beginPath(); g.moveTo(bx, y + s * 0.57); g.lineTo(bx + s * 0.08, y + s * 0.57); g.lineTo(bx + s * 0.16, y + s * 0.43); g.lineTo(bx + s * 0.08, y + s * 0.43); g.fill(); }
      g.restore();
      rivets(g, x, y, s, 0.11);
      break;
    }
    case 'cargo': {
      plate(g, x, y, s, HULL, 0.1);
      const bx = x + s * 0.14, by = y + s * 0.16, bw = s * 0.72, bh = s * 0.68;
      g.fillStyle = '#0f131a'; rr(bx, by, bw, bh, s * 0.05, g); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;
      for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(bx, by + (bh * k) / 4); g.lineTo(bx + bw, by + (bh * k) / 4); g.stroke(); }
      g.fillStyle = '#e0a24a'; g.fillRect(bx + 2, by, bw - 4, Math.max(1.5, s * 0.035));
      glowDot(g, cx, by + 2, s * 0.32, '#e0a24a', 0.45);
      const n = o.crates || 0, cs = s * 0.29;
      for (let i = 0; i < n; i++) crate(g, x + s * (i ? 0.52 : 0.19), y + s * 0.5, cs);
      break;
    }
    case 'cannon': {
      plate(g, x, y, s, HULL);
      g.fillStyle = '#0a0d13'; rr(cx - s * 0.11, y - s * 0.3, s * 0.22, s * 0.64, s * 0.04, g); g.fill();
      const bg = g.createLinearGradient(cx - s * 0.09, 0, cx + s * 0.09, 0); bg.addColorStop(0, '#8691a4'); bg.addColorStop(1, '#2c3442');
      g.fillStyle = bg; rr(cx - s * 0.09, y - s * 0.28, s * 0.18, s * 0.6, s * 0.03, g); g.fill();
      g.fillStyle = '#161b23'; g.fillRect(cx - s * 0.09, y - s * 0.1, s * 0.18, s * 0.035);
      g.fillStyle = '#ff6a4a'; g.fillRect(cx - s * 0.09, y - s * 0.28, s * 0.18, s * 0.045); glowDot(g, cx, y - s * 0.26, s * 0.2, '#ff6a4a', 0.6);
      g.fillStyle = '#0a0d13'; ell(g, cx, cy + s * 0.08, s * 0.29, s * 0.25); g.fill();
      const tg = g.createRadialGradient(cx - s * 0.08, cy, s * 0.02, cx, cy + s * 0.08, s * 0.28); tg.addColorStop(0, '#8a96aa'); tg.addColorStop(1, '#262d3a');
      g.fillStyle = tg; ell(g, cx, cy + s * 0.08, s * 0.26, s * 0.22); g.fill();
      if (o.flash) glowDot(g, cx, y - s * 0.34, s * 0.5 * (1 + o.flash), '#ffe08a', o.flash * 1.6);
      break;
    }
    case 'engine': {
      if (o.flame) {
        const f = s * (0.55 + 0.15 * Math.sin(t * 30) + 0.08 * Math.sin(t * 47)) * o.flame;
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createLinearGradient(0, y + s, 0, y + s + f); gr.addColorStop(0, 'rgba(255,245,210,.95)'); gr.addColorStop(0.35, 'rgba(255,160,70,.75)'); gr.addColorStop(1, 'rgba(255,70,40,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(cx - s * 0.19, y + s * 0.96); g.quadraticCurveTo(cx, y + s + f * 1.25, cx + s * 0.19, y + s * 0.96); g.fill();
        g.restore();
      }
      plate(g, x, y, s, HULL);
      for (let k = 0; k < 3; k++) seam(g, x + s * 0.26, y + s * (0.18 + k * 0.09), x + s * 0.74, y + s * (0.18 + k * 0.09), s);
      g.fillStyle = '#0a0d13'; g.beginPath(); g.moveTo(cx - s * 0.2, y + s * 0.5); g.lineTo(cx + s * 0.2, y + s * 0.5); g.lineTo(cx + s * 0.31, y + s * 1.03); g.lineTo(cx - s * 0.31, y + s * 1.03); g.fill();
      const ng = g.createLinearGradient(cx - s * 0.3, 0, cx + s * 0.3, 0); ng.addColorStop(0, '#7f8a9e'); ng.addColorStop(0.5, '#3a4352'); ng.addColorStop(1, '#1c222c');
      g.fillStyle = ng; g.beginPath(); g.moveTo(cx - s * 0.17, y + s * 0.53); g.lineTo(cx + s * 0.17, y + s * 0.53); g.lineTo(cx + s * 0.28, y + s * 1.0); g.lineTo(cx - s * 0.28, y + s * 1.0); g.fill();
      g.fillStyle = '#ffb060'; ell(g, cx, y + s * 0.99, s * 0.24, s * 0.035); g.fill(); glowDot(g, cx, y + s, s * 0.4, '#ff9a3a', 0.7);
      break;
    }
    case 'shield': {
      plate(g, x, y, s, HULL);
      const p = 0.5 + 0.5 * Math.sin(t * 3);
      g.fillStyle = '#0a0d13'; ell(g, cx, cy, s * 0.3, s * 0.3); g.fill();
      g.strokeStyle = '#2f5a70'; g.lineWidth = Math.max(1, s * 0.03); ell(g, cx, cy, s * 0.24, s * 0.24); g.stroke(); ell(g, cx, cy, s * 0.16, s * 0.16); g.stroke();
      glowDot(g, cx, cy, s * (0.45 + 0.08 * p), '#6ff0ff', 0.9);
      g.fillStyle = '#d0fcff'; ell(g, cx, cy, s * 0.075, s * 0.075); g.fill();
      rivets(g, x, y, s);
      break;
    }
    case 'cabin': {
      plate(g, x, y, s, HULL);
      const n = o.crew == null ? 2 : o.crew;
      for (let i = 0; i < 2; i++) {
        const wx = x + s * (i ? 0.69 : 0.31), wy = cy - s * 0.04, on = i < n;
        g.fillStyle = '#0a0d13'; ell(g, wx, wy, s * 0.17, s * 0.17); g.fill();
        g.strokeStyle = '#8692a6'; g.lineWidth = Math.max(1, s * 0.035); ell(g, wx, wy, s * 0.145, s * 0.145); g.stroke();
        if (on) { glowDot(g, wx, wy, s * 0.3, '#ffc070', 0.55); const wg = g.createRadialGradient(wx, wy + s * 0.04, 0, wx, wy, s * 0.13); wg.addColorStop(0, '#fff0c8'); wg.addColorStop(1, '#d88a30'); g.fillStyle = wg; }
        else g.fillStyle = '#14233a';
        ell(g, wx, wy, s * 0.11, s * 0.11); g.fill();
        g.fillStyle = 'rgba(255,255,255,.4)'; ell(g, wx - s * 0.04, wy - s * 0.05, s * 0.04, s * 0.022, -0.6); g.fill();
      }
      seam(g, x + s * 0.2, y + s * 0.76, x + s * 0.8, y + s * 0.76, s);
      break;
    }
    case 'cockpit': {
      plate(g, x, y, s, '#5a6680', 0.3);
      g.fillStyle = '#0a0d13'; ell(g, cx, cy, s * 0.36, s * 0.34); g.fill();
      const gg = g.createLinearGradient(cx, cy - s * 0.32, cx, cy + s * 0.32); gg.addColorStop(0, '#5ab8e8'); gg.addColorStop(0.55, '#123a5c'); gg.addColorStop(1, '#091a2e');
      g.fillStyle = gg; ell(g, cx, cy, s * 0.32, s * 0.3); g.fill();
      glowDot(g, cx, cy + s * 0.14, s * 0.3, '#7fe8ff', 0.5);
      g.fillStyle = '#7fe8ff'; for (const dx of [-0.12, 0, 0.12]) g.fillRect(cx + s * dx - s * 0.03, cy + s * 0.15, s * 0.06, s * 0.025);
      g.fillStyle = Math.sin(t * 2.3) > 0.6 ? '#ff6a4a' : '#4a2424'; ell(g, cx + s * 0.2, cy + s * 0.07, s * 0.02, s * 0.02); g.fill();
      g.save(); ell(g, cx, cy, s * 0.32, s * 0.3); g.clip();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(cx - s * 0.27, cy - s * 0.05); g.quadraticCurveTo(cx - s * 0.2, cy - s * 0.27, cx + s * 0.03, cy - s * 0.31); g.lineTo(cx + s * 0.06, cy - s * 0.24); g.quadraticCurveTo(cx - s * 0.14, cy - s * 0.2, cx - s * 0.2, cy - s * 0.03); g.fill();
      g.restore();
      break;
    }
  }
  // damage: cracks, scorch and sparks
  if (c.hp < P.hp) {
    g.strokeStyle = 'rgba(8,6,4,.9)'; g.lineWidth = Math.max(1.2, s * 0.03);
    g.beginPath(); g.moveTo(x + s * 0.3, y + s * 0.2); g.lineTo(x + s * 0.45, y + s * 0.42); g.lineTo(x + s * 0.38, y + s * 0.55); g.lineTo(x + s * 0.55, y + s * 0.78); g.moveTo(x + s * 0.45, y + s * 0.42); g.lineTo(x + s * 0.66, y + s * 0.38); g.stroke();
    g.fillStyle = 'rgba(20,12,6,.35)'; ell(g, x + s * 0.48, y + s * 0.5, s * 0.25, s * 0.2); g.fill();
    if (Math.sin(t * 9 + x) > 0.6) glowDot(g, x + s * 0.45, y + s * 0.42, s * 0.12, '#ffd070', 1.4);
  }
}
// the whole ship: connectors between joined parts first, then the parts. crates and crew are spread across bays.
function drawShip(g, grid, ox, oy, s, o = {}) {
  const t = o.t || 0;
  for (let y = 0; y < C.GH; y++) for (let x = 0; x < C.GW; x++) {
    if (!grid[y][x]) continue;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (!(grid[y + dy] && grid[y + dy][x + dx])) continue;
      const hx = dx ? ox + (x + 1) * s - s * 0.12 : ox + x * s + s * 0.32, hy = dx ? oy + y * s + s * 0.32 : oy + (y + 1) * s - s * 0.12, w = dx ? s * 0.24 : s * 0.36, h = dx ? s * 0.36 : s * 0.24;
      g.fillStyle = '#0a0d13'; rr(hx, hy, w, h, s * 0.04, g); g.fill(); g.fillStyle = '#2e3644'; rr(hx + 1, hy + 1, w - 2, h - 2, s * 0.03, g); g.fill();
    }
  }
  let crates = o.crates || 0, crew = o.crew == null ? 99 : o.crew;
  for (let y = 0; y < C.GH; y++) for (let x = 0; x < C.GW; x++) {
    const c = grid[y][x]; if (!c) continue;
    const po = { t, flame: o.flame, flash: o.flash && o.flash[x + ',' + y] };
    if (c.t === 'cargo') { po.crates = Math.min(2, crates); crates -= po.crates; }
    if (c.t === 'cabin') { po.crew = Math.min(2, crew); crew -= po.crew; }
    const hit = o.hit && o.hit[x + ',' + y];
    if (hit) { g.save(); g.translate(rand(-2, 2) * hit, rand(-2, 2) * hit); }
    drawPart(g, c, ox + x * s, oy + y * s, s, po);
    if (hit) { g.fillStyle = `rgba(255,255,255,${hit * 0.6})`; rr(ox + x * s + 2, oy + y * s + 2, s - 4, s - 4, s * 0.15, g); g.fill(); g.restore(); }
  }
}

// ---------------------------------------------------------------- space: a nebula painted once per sector, stars, and planets
let stars = [], spaceTile = null, spaceKey = '';
function makeStars() { stars = Array.from({ length: Math.round((W * H) / 2600) }, () => ({ x: Math.random() * W, y: Math.random() * H, z: rand(0.2, 1) })); }
const NEB = ['#2a4a7a', '#5a3a7a', '#7a4a2a', '#7a2a3a', '#2a6a6a', '#4a2a7a', '#4a5a7a', '#2a3a7a', '#8a2a1a', '#3a1a5a', '#8a4a1a', '#2a5a4a'];
function drawSpace(speed, sector, dt) {
  const key = sector + ':' + W + 'x' + H + ':' + dpr;
  if (key !== spaceKey) {
    spaceKey = key; spaceTile = document.createElement('canvas'); spaceTile.width = Math.round(W * dpr); spaceTile.height = Math.round(H * dpr);
    const g = spaceTile.getContext('2d'), w = spaceTile.width, h = spaceTile.height, r = srng(sector * 7 + 1), col = NEB[(sector - 1) % NEB.length];
    g.fillStyle = '#04060c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      const x = r() * w, y = r() * h, rad = (0.35 + r() * 0.5) * w, c = [col, '#1b2a5a', '#3a1f4f'][i % 3];
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, hexA(c, 0.42)); gr.addColorStop(1, hexA(c, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(spaceTile, 0, 0); ctx.restore();
  for (const s of stars) {
    s.y += speed * s.z * dt; if (s.y > H) { s.y -= H; s.x = Math.random() * W; }
    ctx.fillStyle = `rgba(255,255,255,${0.25 + s.z * 0.6})`;
    if (speed > 200) ctx.fillRect(s.x, s.y, 1.2 * s.z + 0.4, 2 + speed * s.z * 0.02); else ctx.fillRect(s.x, s.y, 1.2 * s.z + 0.4, 1.2 * s.z + 0.4);
  }
}
function blob(g, r, cx, cy, rad, n = 11, rough = 0.35) {
  g.beginPath();
  for (let i = 0; i <= n; i++) { const a = ((i % n) / n) * TAU, k = 1 - rough + r() * rough * 2; const x = cx + Math.cos(a) * rad * k, y = cy + Math.sin(a) * rad * k; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  g.closePath();
}
function craters(g, r, R, n, dark, light) {
  for (let i = 0; i < n; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * R * 0.85, cr = R * (0.06 + r() * 0.13), x = Math.cos(a) * d, y = Math.sin(a) * d;
    g.fillStyle = dark; g.beginPath(); g.arc(x, y, cr, 0, 7); g.fill();
    g.strokeStyle = light; g.lineWidth = Math.max(0.8, cr * 0.22); g.beginPath(); g.arc(x, y, cr, 0.2, 2.6); g.stroke();
  }
}
// one world per sector: an ocean world, cratered rock, banded gas, ice, a toxic giant, a red desert
const WORLDS = [
  { k: 'terra', atmo: '#9fd4ff' }, { k: 'rock', base: '#a7835f' }, { k: 'gas', cols: ['#f0d2a4', '#d79a62', '#f4e2c2', '#c27a4c', '#e8bb84', '#a9603d'], base: '#e2b47f', atmo: '#f5cf98' },
  { k: 'rock', base: '#a9cfe6', atmo: '#e8f8ff' }, { k: 'gas', cols: ['#d8e86a', '#a8c040', '#eef4a0', '#8aa030', '#c8dc5a'], base: '#c3d93f', atmo: '#e4f27a' }, { k: 'rock', base: '#b0523a', atmo: '#ffb08a' },
];
const planetCache = {};
function planetSprite(seed, R, wi) {
  const key = seed + ':' + R + ':' + wi + ':' + dpr;
  if (planetCache[key]) return planetCache[key];
  const P = WORLDS[wi], S = Math.ceil(R * 2 * dpr) + 4, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = srng(seed);
  g.translate(S / 2, S / 2); g.scale(dpr, dpr); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
  if (P.k === 'terra') {
    const o = g.createLinearGradient(0, -R, 0, R); o.addColorStop(0, '#2a7fd4'); o.addColorStop(1, '#174f99'); g.fillStyle = o; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * R * 1.4, y = (r() - 0.5) * R * 1.4, rad = R * (0.22 + r() * 0.28); g.fillStyle = '#3f8a4a'; blob(g, r, x, y, rad, 13, 0.4); g.fill(); g.fillStyle = '#b79c62'; blob(g, r, x + rad * 0.2, y + rad * 0.1, rad * 0.45, 9, 0.4); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse((r() - 0.5) * R * 1.7, (r() - 0.5) * R * 1.6, R * (0.18 + r() * 0.25), R * (0.04 + r() * 0.05), (r() - 0.5) * 0.5, 0, 7); g.fill(); }
  } else if (P.k === 'gas') {
    g.fillStyle = P.base; g.fillRect(-R, -R, R * 2, R * 2);
    let y = -R;
    while (y < R) { const h = R * (0.08 + r() * 0.2), ph = r() * 7; g.fillStyle = P.cols[Math.floor(r() * P.cols.length)]; g.beginPath(); g.moveTo(-R, y); for (let x = -R; x <= R; x += R / 10) g.lineTo(x, y + Math.sin(x / R * 6 + ph) * R * 0.025); g.lineTo(R, y + h); g.lineTo(-R, y + h); g.fill(); y += h; }
    g.fillStyle = hexA(P.cols[3] || '#a9603d', 0.7); g.beginPath(); g.ellipse(R * 0.25, R * 0.3, R * 0.18, R * 0.09, 0, 0, 7); g.fill();
  } else {
    g.fillStyle = P.base; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 10; i++) { g.fillStyle = r() < 0.5 ? 'rgba(40,25,20,.25)' : 'rgba(255,240,220,.16)'; blob(g, r, (r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.2 + r() * 0.35)); g.fill(); }
    craters(g, r, R, 12, 'rgba(40,25,20,.38)', 'rgba(255,240,220,.3)');
  }
  // fixed sunlight from the top left
  g.setTransform(1, 0, 0, 1, 0, 0); g.translate(S / 2, S / 2); g.scale(dpr, dpr);
  const sh = g.createRadialGradient(-R * 0.45, -R * 0.5, R * 0.1, -R * 0.15, -R * 0.15, R * 1.3);
  sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(0.42, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.82)');
  g.fillStyle = sh; g.fillRect(-R, -R, R * 2, R * 2);
  return (planetCache[key] = { c, S: S / dpr, atmo: P.atmo });
}
function drawPlanet(x, y, R, seed, wi) {
  const p = planetSprite(seed, R, wi);
  if (p.atmo) { const h = ctx.createRadialGradient(x, y, R * 0.92, x, y, R * 1.2); h.addColorStop(0, hexA(p.atmo, 0.32)); h.addColorStop(1, hexA(p.atmo, 0)); ctx.fillStyle = h; ell(ctx, x, y, R * 1.2, R * 1.2); ctx.fill(); }
  ctx.drawImage(p.c, x - p.S / 2, y - p.S / 2, p.S, p.S);
  if (p.atmo) { ctx.strokeStyle = hexA(p.atmo, 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R + 0.4, Math.PI * 0.9, Math.PI * 1.75); ctx.stroke(); }
}
const rockCache = {};
function rockSprite(R) {
  const key = Math.round(R) + ':' + dpr;
  if (rockCache[key]) return rockCache[key];
  const S = Math.ceil(R * 2.4 * dpr), c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = srng(Math.round(R) * 31);
  g.translate(S / 2, S / 2); g.scale(dpr, dpr);
  g.fillStyle = '#8a7660'; blob(g, r, 0, 0, R, 10, 0.22); g.fill(); g.save(); g.clip();
  for (let i = 0; i < 5; i++) { g.fillStyle = r() < 0.5 ? 'rgba(50,35,25,.3)' : 'rgba(255,230,200,.15)'; blob(g, r, (r() - 0.5) * R, (r() - 0.5) * R, R * (0.3 + r() * 0.3)); g.fill(); }
  craters(g, r, R, 4, 'rgba(50,35,25,.45)', 'rgba(255,230,200,.3)');
  const sh = g.createRadialGradient(-R * 0.4, -R * 0.45, R * 0.1, 0, 0, R * 1.2); sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(0.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.75)');
  g.fillStyle = sh; g.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4); g.restore();
  return (rockCache[key] = { c, S: S / dpr });
}

// ---------------------------------------------------------------- line icons, used on cards and the HUD
function hexPath(g, x, y, r) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); }
function icon(kind, x, y, s = 1, g = ctx, col = '#fff') {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round';
  switch (kind) {
    case 'credits': {   // a gold chip
      g.fillStyle = '#6a4a08'; hexPath(g, 0, 0.9, 8.5); g.fill();
      const gr = g.createLinearGradient(0, -8, 0, 8); gr.addColorStop(0, '#ffe9a0'); gr.addColorStop(1, '#d4941c'); g.fillStyle = gr; hexPath(g, 0, 0, 8); g.fill();
      g.strokeStyle = 'rgba(110,70,8,.75)'; g.lineWidth = 1.3; hexPath(g, 0, 0, 4.3); g.stroke(); break;
    }
    case 'fire': g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 0); g.stroke(); ell(g, 0, 4.5, 6, 4.5); g.stroke(); break;
    case 'thrust': g.beginPath(); g.moveTo(-4, -8); g.lineTo(4, -8); g.lineTo(6.5, 1); g.lineTo(-6.5, 1); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-3, 4); g.lineTo(0, 9); g.lineTo(3, 4); g.stroke(); break;
    case 'hold': g.strokeRect(-7, -7, 14, 14); g.beginPath(); g.moveTo(-7, -1); g.lineTo(7, -1); g.stroke(); break;
    case 'crew': ell(g, 0, -4, 4, 4); g.stroke(); g.beginPath(); g.arc(0, 10, 7.5, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); break;
    case 'meteor': ell(g, 3, 3, 5, 5); g.stroke(); g.beginPath(); g.moveTo(-0.5, -0.5); g.lineTo(-9, -9); g.moveTo(-2.5, 3); g.lineTo(-10, -3); g.moveTo(3, -2.5); g.lineTo(-3, -10); g.stroke(); break;
    case 'rock': g.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, r = 8.5 + ((i * 5) % 3) * 1.2 - 1.2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); ell(g, -2.5, -1.5, 2.4, 2.4); g.stroke(); ell(g, 3.5, 3, 1.4, 1.4); g.stroke(); break;
    case 'planet':
      g.beginPath(); g.ellipse(0, 0, 13, 4, -0.35, Math.PI, TAU); g.stroke();
      g.fillStyle = '#0b0f1a'; ell(g, 0, 0, 7.5, 7.5); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0, 0, 13, 4, -0.35, 0, Math.PI); g.stroke(); break;
    case 'skull': g.beginPath(); g.arc(0, -2, 7.5, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(4, 8); g.lineTo(-4, 8); g.closePath(); g.stroke(); ell(g, -3, -1.5, 2.1, 2.4); g.fill(); ell(g, 3, -1.5, 2.1, 2.4); g.fill(); g.beginPath(); g.moveTo(-1.5, 8); g.lineTo(-1.5, 5.5); g.moveTo(1.5, 8); g.lineTo(1.5, 5.5); g.stroke(); break;
    case 'mask': g.beginPath(); g.moveTo(-11, -3); g.quadraticCurveTo(0, -9, 11, -3); g.quadraticCurveTo(10, 5, 4, 4); g.lineTo(0, 1); g.lineTo(-4, 4); g.quadraticCurveTo(-10, 5, -11, -3); g.closePath(); g.stroke(); ell(g, -5, -1.5, 2.2, 1.5); g.fill(); ell(g, 5, -1.5, 2.2, 1.5); g.fill(); break;
    case 'wreck': g.beginPath(); g.moveTo(-11, -4); g.lineTo(-1, -4); g.lineTo(-3, 0); g.lineTo(0, 4); g.lineTo(-11, 4); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(3, -6); g.lineTo(11, -4); g.lineTo(10, 5); g.lineTo(4, 3); g.lineTo(6, -1); g.closePath(); g.stroke(); break;
    case 'stars': for (const [yy, l] of [[-6, 13], [0, 20], [6, 9]]) { g.beginPath(); g.moveTo(10 - l, yy); g.lineTo(10, yy); g.stroke(); } break;
    case 'lock': g.beginPath(); g.arc(0, -3, 4.5, Math.PI, 0); g.stroke(); rr(-6.5, -3, 13, 10, 2.5, g); g.fill(); break;
    case 'star': g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4 : 9.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); break;
  }
  g.restore();
}
function star(x, y, s, on) {
  if (on) { ctx.save(); ctx.shadowColor = '#ffb020'; ctx.shadowBlur = 10; icon('star', x, y, s, ctx, '#ffd34a'); ctx.restore(); }
  else icon('star', x, y, s, ctx, 'rgba(255,255,255,.16)');
}
// Orbit Hop's look: dark translucent panels with a hairline border, and outline pills for buttons
function panel(x, y, w, h, r = 18) {
  ctx.fillStyle = 'rgba(8,11,20,.9)'; ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1;
  rr(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
let btns = [];
function pill(x, y, w, h, label, col, fn, o = {}) {
  ctx.save();
  if (o.glow) { ctx.shadowColor = col; ctx.shadowBlur = 12 + 6 * Math.sin(clock * 4); }
  ctx.fillStyle = 'rgba(8,11,20,.9)'; rr(x, y, w, h, o.r || 16); ctx.fill(); ctx.restore();
  ctx.strokeStyle = hexA(col, o.dim ? 0.25 : 0.85); ctx.lineWidth = 1.5; rr(x + 0.75, y + 0.75, w - 1.5, h - 1.5, (o.r || 16) - 0.5); ctx.stroke();
  txt(label, x + w / 2, y + h / 2 + (o.size || 16) * 0.36, o.size || 16, o.dim ? 'rgba(255,255,255,.4)' : '#fff', 800);
  btns.push({ x, y, w, h, fn });
}
function pulse(s, x, y, size = 18) { const a = ctx.globalAlpha; ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(clock * 4)); txt(s, x, y, size, '#fff'); ctx.globalAlpha = a; }
function chevron(x, y, dir, on) { ctx.strokeStyle = on ? 'rgba(255,255,255,.8)' : 'rgba(255,255,255,.15)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x + dir * -4, y - 8); ctx.lineTo(x + dir * 4, y); ctx.lineTo(x + dir * -4, y + 8); ctx.stroke(); }
let clock = 0, screen = 'dock', menu = null;

// ---------------------------------------------------------------- the dock: build your ship
let pickT = null, info = null, toastMsg = null;   // the part picked in the tray; the part tapped on the ship
function dockLay() {
  const top = safeTop() + 120, bot = H - safeBottom();
  const launchY = bot - 70, trayY = launchY - 80, infoY = trayY - 74, statY = infoY - 30;
  const s = Math.floor(Math.min((W - 40) / C.GW, (statY - top - 14) / C.GH, 72));
  return { top, bot, launchY, trayY, infoY, statY, s, ox: Math.round(W / 2 - (s * C.GW) / 2), oy: Math.round(top + (statY - top - s * C.GH) / 2 + 6) };
}
const unlocked = (t) => C.PARTS[t].unlock <= save.cleared + 1;
function say(s, col = '#ffd0a0') { toastMsg = { s, col, t: 0 }; }
function place(x, y) {
  const t = pickT, P = C.PARTS[t];
  const why = C.placeProblem(save.ship, x, y, t);
  if (why) { say(why); Arcade.buzz('nope'); return; }
  if (save.credits < P.cost) { say(`Not enough credits: ${P.name} costs ${P.cost}`); Arcade.buzz('nope'); return; }
  save.credits -= P.cost; save.ship[y][x] = { t, hp: P.hp }; persist();
  bolts.push({ x, y, t: 0 });
  Arcade.buzz('build'); Arcade.noise(0.06, 0.09, 2600); Arcade.tone(320, 0.06, 'square', 0.05, 520);
  if (save.credits < P.cost) pickT = null;
}
function sell(x, y) {
  const c = save.ship[y][x], why = C.removeProblem(save.ship, x, y);
  if (why) { say(why); Arcade.buzz('nope'); return; }
  save.credits += C.PARTS[c.t].cost; save.ship[y][x] = null; persist(); info = null;
  Arcade.buzz('click'); Arcade.tone(520, 0.06, 'triangle', 0.06, 300);
}
let bolts = [];
function drawDock(dt) {
  drawSpace(14, save.sector, dt);
  const L = dockLay(), s = L.s, sh = save.ship, st = C.stats(sh), sec = save.sector, goals = C.starGoals(sec);
  // the sector's world, looming at the top right
  const R = Math.round(Math.min(W * 0.36, 170));
  drawPlanet(W + R * 0.12, safeTop() + 24 - R * 0.2, R, sec * 13 + 5, (sec - 1) % WORLDS.length);
  // top: credits and stars
  const ty = safeTop() + 12;
  icon('credits', 76, ty + 21, 1); txt(String(save.credits), 90, ty + 28, 20, '#fff', 800, 'left');
  const sl = `${totalStars()}/${C.SECTORS * 3}`; ctx.font = `800 15px ${FONT}`; const sw = ctx.measureText(sl).width;
  star(W - 30 - sw, ty + 21, 0.8, true); txt(sl, W - 18, ty + 27, 15, '#fff', 800, 'right');
  // the sector you'll fly
  const sy = ty + 54, canL = sec > 1, canR = sec < Math.min(C.SECTORS, save.cleared + 1);
  txt(`SECTOR ${sec} OF ${C.SECTORS}`, W / 2, sy, 11, '#7dffb0', 800);
  txt(C.SECTOR_NAMES[sec - 1].toUpperCase(), W / 2, sy + 26, 22, '#fff', 800);
  const ql = `QUOTA ${goals[0]}${save.best[sec] ? ` · BEST ${save.best[sec]}` : ''}`; ctx.font = `800 11px ${FONT}`; const qw = ctx.measureText(ql).width;
  txt(ql, W / 2 - 26, sy + 45, 11, '#8d97b3', 800);
  for (let i = 0; i < 3; i++) star(W / 2 - 26 + qw / 2 + 14 + i * 13, sy + 41, 0.5, i < (save.stars[sec] || 0));
  chevron(30, sy + 18, -1, canL); chevron(W - 30, sy + 18, 1, canR);
  if (canL) btns.push({ x: 6, y: sy - 8, w: 48, h: 52, fn: () => { save.sector--; persist(); Arcade.tone(500, 0.04, 'square', 0.04); } });
  if (canR) btns.push({ x: W - 54, y: sy - 8, w: 48, h: 52, fn: () => { save.sector++; persist(); Arcade.tone(560, 0.04, 'square', 0.04); } });
  // the grid
  const placing = pickT && unlocked(pickT);
  for (let y = 0; y < C.GH; y++) for (let x = 0; x < C.GW; x++) {
    if (sh[y][x]) continue;
    const px = L.ox + x * s, py = L.oy + y * s, ok = placing && !C.placeProblem(sh, x, y, pickT);
    ctx.strokeStyle = ok ? `rgba(125,255,176,${0.55 + 0.3 * Math.sin(clock * 5)})` : 'rgba(150,175,220,.12)'; ctx.lineWidth = ok ? 1.5 : 1;
    ctx.setLineDash(ok ? [] : [3, 5]); rr(px + 3, py + 3, s - 6, s - 6, s * 0.14); ctx.stroke(); ctx.setLineDash([]);
    if (ok) { ctx.fillStyle = 'rgba(125,255,176,.07)'; rr(px + 3, py + 3, s - 6, s - 6, s * 0.14); ctx.fill(); }
  }
  C.each(sh, (c, x, y) => { if (c.t === 'shield') { ctx.fillStyle = 'rgba(111,240,255,.06)'; rr(L.ox + (x - 1) * s, L.oy + (y - 1) * s, s * 3, s * 3, s * 0.3); ctx.fill(); } });
  drawShip(ctx, sh, L.ox, L.oy, s, { t: clock, flame: 0.35 });
  if (info) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; rr(L.ox + info.x * s + 1, L.oy + info.y * s + 1, s - 2, s - 2, s * 0.16); ctx.stroke(); }
  for (const b of bolts) { b.t += dt; const k = b.t / 0.35, px = L.ox + (b.x + 0.5) * s, py = L.oy + (b.y + 0.5) * s; ctx.strokeStyle = `rgba(255,240,180,${1 - k})`; ctx.lineWidth = 2; ell(ctx, px, py, s * (0.4 + k * 0.5), s * (0.4 + k * 0.5)); ctx.stroke(); }
  bolts = bolts.filter((b) => b.t < 0.35);
  // stats: big numbers, small labels, thin dividers
  const items = [['FIREPOWER', st.fire], ['THRUST', st.thrust], ['HOLD', st.hold], ['CREW', st.crew]].filter((it, i) => i < 3 || it[1] > 0);
  const cw = (W - 24) / items.length;
  items.forEach(([lab, n], i) => {
    const cx = 12 + cw * (i + 0.5);
    txt(String(n), cx, L.statY + 12, 20, '#fff', 800); txt(lab, cx, L.statY + 26, 9.5, '#7f89a6', 800);
    if (i) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(12 + cw * i, L.statY - 6, 1, 34); }
  });
  // what's picked or tapped
  panel(12, L.infoY, W - 24, 66, 16);
  const showT = info ? sh[info.y] && sh[info.y][info.x] && sh[info.y][info.x].t : pickT;
  if (showT) {
    const P = C.PARTS[showT];
    txt(P.name.toUpperCase(), 26, L.infoY + 23, 13, '#fff', 800, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(12, L.infoY, W - 24 - (info ? 100 : 0), 66); ctx.clip();
    wrap(P.desc, 26, L.infoY + 42, W - 64 - (info ? 100 : 0), 11.5, '#a6b0c8', 14.5, 'left'); ctx.restore();
    if (info && showT !== 'cockpit') pill(W - 108, L.infoY + 13, 84, 40, `SELL ${P.cost}`, '#ffb36b', () => sell(info.x, info.y), { size: 13, r: 12 });
  } else if (st.parts === 1) {
    txt('PICK A PART, THEN A GLOWING SLOT', W / 2, L.infoY + 29, 12, '#7dffb0', 800);
    txt('Cargo bays carry crates to sell. Cannons fight.', W / 2, L.infoY + 48, 12, '#a6b0c8', 600);
  } else {
    txt('TAP A PART ON YOUR SHIP TO SELL IT', W / 2, L.infoY + 29, 11, '#8d97b3', 800);
    txt('Full refund. Parts lost in flight are gone.', W / 2, L.infoY + 48, 12, '#a6b0c8', 600);
  }
  // the tray of parts
  const n = C.SHOP.length, tw = (W - 24) / n;
  C.SHOP.forEach((t, i) => {
    const x = 12 + i * tw, y = L.trayY, on = pickT === t, open = unlocked(t), afford = save.credits >= C.PARTS[t].cost;
    ctx.fillStyle = on ? 'rgba(125,255,176,.09)' : 'rgba(255,255,255,.03)'; rr(x + 2, y, tw - 4, 72, 12); ctx.fill();
    ctx.strokeStyle = on ? 'rgba(125,255,176,.85)' : 'rgba(255,255,255,.08)'; ctx.lineWidth = on ? 1.5 : 1; rr(x + 2.5, y + 0.5, tw - 5, 71, 12); ctx.stroke();
    const ps = Math.min(36, tw - 14);
    if (open) {
      ctx.globalAlpha = afford ? 1 : 0.35; drawPart(ctx, { t, hp: C.PARTS[t].hp }, x + tw / 2 - ps / 2, y + 11, ps, { t: clock }); ctx.globalAlpha = 1;
      ctx.font = `800 11px ${FONT}`; const cwid = ctx.measureText(String(C.PARTS[t].cost)).width;
      icon('credits', x + tw / 2 - cwid / 2 - 5, y + 60, 0.5); txt(String(C.PARTS[t].cost), x + tw / 2 + 3, y + 64, 11, afford ? '#e6ecf8' : '#ff8a7a', 800);
    } else {
      icon('lock', x + tw / 2, y + 32, 1, ctx, 'rgba(255,255,255,.35)'); txt(`S${C.PARTS[t].unlock}`, x + tw / 2, y + 62, 10, '#6f7896', 800);
    }
    btns.push({ x, y, w: tw, h: 72, fn: () => {
      if (!open) { say(`${C.PARTS[t].name}s unlock at sector ${C.PARTS[t].unlock}`); Arcade.buzz('nope'); return; }
      pickT = pickT === t ? null : t; info = null; Arcade.tone(600, 0.04, 'triangle', 0.05);
    } });
  });
  pill(12, L.launchY, W - 24, 56, `LAUNCH TO SECTOR ${sec}`, '#7dffb0', launch, { glow: st.hold > 0, size: 17 });
  if (toastMsg) {
    toastMsg.t += dt; const k = toastMsg.t; if (k > 2.2) toastMsg = null;
    else { ctx.globalAlpha = Math.min(1, (2.2 - k) * 3); ctx.font = `800 13px ${FONT}`; const w = ctx.measureText(toastMsg.s).width + 32; panel(W / 2 - w / 2, L.statY - 52, w, 34, 17); txt(toastMsg.s, W / 2, L.statY - 30, 13, toastMsg.col); ctx.globalAlpha = 1; }
  }
}
function dockTap(x, y) {
  const L = dockLay(), gx = Math.floor((x - L.ox) / L.s), gy = Math.floor((y - L.oy) / L.s);
  if (gx < 0 || gy < 0 || gx >= C.GW || gy >= C.GH) { info = null; return; }
  const c = save.ship[gy][gx];
  if (c) { info = info && info.x === gx && info.y === gy ? null : { x: gx, y: gy }; pickT = null; Arcade.tone(700, 0.04, 'triangle', 0.05); return; }
  if (pickT) place(gx, gy);
  else { info = null; say('Pick a part from the tray first'); }
}

// ---------------------------------------------------------------- the voyage
let V = null;
function flyLay() {
  const top = safeTop() + 104, cardsY = H - safeBottom() - 186;
  const s = Math.floor(Math.min((W - 80) / C.GW, (cardsY - top - 30) / C.GH, 60));
  return { top, cardsY, s, ox: Math.round(W / 2 - (s * C.GW) / 2), oy: Math.round(top + (cardsY - top - s * C.GH) / 2) };
}
function launch() {
  const st = C.stats(save.ship);
  if (st.hold === 0 && !V) { say('Add a cargo bay first: crates are how you earn'); Arcade.buzz('nope'); return; }
  pickT = null; info = null;
  const run = C.startRun(save.ship, save.sector, (Math.random() * 1e9) | 0);
  V = { run, disp: C.cloneShip(run.ship), stage: 'fork', q: [], cur: null, t: 0, fx: [], debris: [], floats: [], banner: { s: `SECTOR ${run.s}`, sub: C.SECTOR_NAMES[run.s - 1], t: 0, life: 1.6 },
    crates: 0, crew: run.crew, earned: 0, hit: {}, flash: {}, scene: null, speed: 140, cardT: 0, res: null, resT: 0, fast: false, shake: 0, enemyBoom: 0, flame: 1, beams: [], flying: [], curSpeed: 140 };
  screen = 'fly'; save.voyages++; persist();
  Arcade.track('hauler_launch', { sector: run.s, parts: st.parts, value: st.value, fire: st.fire, thrust: st.thrust, hold: st.hold, crew: st.crew, credits: save.credits });
  Arcade.buzz('win'); Arcade.noise(0.8, 0.12, 300); Arcade.tone(110, 0.8, 'sawtooth', 0.05, 220);
}
const msgY = () => flyLay().cardsY + 70;
const cellC = (x, y) => { const L = flyLay(); return { x: L.ox + (x + 0.5) * L.s, y: L.oy + (y + 0.5) * L.s }; };
function choose(i) {
  if (!V || V.stage !== 'fork') return;
  const run = V.run, e = run.v.forks[run.leg][i], other = run.v.forks[run.leg][1 - i];
  Arcade.track('hauler_choice', { sector: run.s, leg: run.leg + 1, kind: e.kind, other: other.kind });
  const ops = C.play(run, e, Math.random);
  V.stage = 'event'; V.scene = { kind: e.kind, e, t: 0 }; V.q = [{ t: 'intro', e }, ...ops, { t: 'outro' }];
  V.banner = { s: C.EVENTS[e.kind].name.toUpperCase(), t: 0, life: 1.2 };
  Arcade.buzz('click'); Arcade.tone(440, 0.08, 'triangle', 0.07); Arcade.tone(660, 0.1, 'triangle', 0.07, 0, 0.08);
}
function turnBack() {
  if (!V || V.stage !== 'fork' || V.run.leg === 0) return;
  Arcade.buzz('click'); finishRun(false);
}
// what each card tells you before you pick it
function cardLines(e) {
  const run = V.run, st = C.stats(run.ship), room = st.hold - run.crates.length;
  const sm = (e.shots || []).filter((s) => s.kind === 'small').length, bg = (e.shots || []).filter((s) => s.kind === 'big').length;
  switch (e.kind) {
    case 'meteors': return [[`${sm} small rocks${bg ? ` + ${bg} big` : ''}`, '#ffb0a0'], [st.fire || C.count(run.ship, 'shield') ? 'Shields and cannons help' : 'No shields: expect damage', C.count(run.ship, 'shield') ? '#9fe0ff' : '#ff8a7a']];
    case 'belt': return [[`${bg} big rocks + ${sm} small`, '#ffb0a0'], [`Cannons cover ${new Set(colsWithCannon(run.ship)).size} of 5 columns`, st.fire ? '#9fe0ff' : '#ff8a7a']];
    case 'planet': return [[`${e.crates.length} crates · worth ${e.crates[e.crates.length - 1]}–${e.crates[0]}`, '#ffe9a0'], [room > 0 ? `Room for ${room}` : 'Your hold is full!', room > 0 ? '#9fffb0' : '#ff8a7a']];
    case 'pirates': {
      const out = e.outrun && st.thrust >= e.outrun;
      return [[`Power ${e.power} · you have ${st.fire}`, st.fire > e.power ? '#9fffb0' : st.fire === e.power ? '#ffe07a' : '#ff8a7a'],
        out ? [`Your ${st.thrust} engines can outrun them`, '#9fe0ff'] : [`Win: +${e.reward} · Lose: ${e.shots.length} laser shots`, '#c8d4ec']];
    }
    case 'smugglers': return [[`Power ${e.power} · you have ${st.fire}`, st.fire > e.power ? '#9fffb0' : st.fire === e.power ? '#ffe07a' : '#ff8a7a'], [`Win: +${e.reward} · Lose: your 2 best crates`, '#c8d4ec']];
    case 'derelict': return [[`Needs ${e.need} crew · you have ${run.crew}`, run.crew >= e.need ? '#9fffb0' : '#ff8a7a'], [`Salvage +${e.reward} (1 crew stays)`, '#ffe9a0']];
    case 'open': return [[st.thrust ? `${st.thrust} engines × ${e.rate} = +${st.thrust * e.rate}` : 'No engines: no bonus', st.thrust ? '#9fffb0' : '#c8d4ec'], ['Safe flying', '#c8d4ec']];
  }
  return [];
}
const colsWithCannon = (g) => { const o = []; C.each(g, (c, x) => { if (c.t === 'cannon') o.push(x); }); return o; };
function laneEnds(shot, hitX, hitY) {
  const L = flyLay(), s = L.s;
  if (shot.from === 'top') { const x = L.ox + (shot.line + 0.5) * s; return { x0: x, y0: -40, x1: x, y1: hitY == null ? H + 40 : L.oy + hitY * s + s * 0.1 }; }
  const y = L.oy + (shot.line + 0.5) * s;
  if (shot.from === 'left') return { x0: -40, y0: y, x1: hitX == null ? W + 40 : L.ox + hitX * s + s * 0.1, y1: y };
  return { x0: W + 40, y0: y, x1: hitX == null ? -40 : L.ox + (hitX + 1) * s - s * 0.1, y1: y };
}
function boom(x, y, cols, n, sp = 160, r = 3) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = rand(sp * 0.2, sp); V.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.3, 0.8), col: cols[i % cols.length], r: r * rand(0.5, 1.4) }); } }
function float(x, y, s, col, size = 18) { V.floats.push({ x, y, s, col, size, t: 0, life: 1.3 }); }
function breakOff(list, from) {
  const L = flyLay(), cx = L.ox + L.s * (C.CX + 0.5), cy = L.oy + L.s * (C.CY + 0.5);
  for (const p of list) {
    const c = V.disp[p.y][p.x]; if (!c) continue;
    V.disp[p.y][p.x] = null;
    const px = L.ox + p.x * L.s, py = L.oy + p.y * L.s, dx = px + L.s / 2 - cx, dy = py + L.s / 2 - cy, d = Math.hypot(dx, dy) || 1;
    V.debris.push({ c, x: px, y: py, vx: (dx / d) * rand(60, 130) + (from ? from.vx : 0), vy: (dy / d) * rand(60, 130) + 30 + (from ? from.vy : 0), a: 0, va: rand(-3, 3), t: 0 });
  }
}
const SFX = {
  warn: () => Arcade.tone(880, 0.05, 'square', 0.04),
  whoosh: () => Arcade.noise(0.25, 0.05, 1200),
  boom: () => { Arcade.noise(0.35, 0.16, 500); Arcade.tone(90, 0.3, 'sawtooth', 0.08, 40); },
  clank: () => { Arcade.noise(0.1, 0.12, 2400); Arcade.tone(200, 0.08, 'square', 0.06, 120); },
  zap: () => Arcade.tone(1400, 0.12, 'sawtooth', 0.05, 300),
  shield: () => { Arcade.tone(900, 0.15, 'sine', 0.07, 1300); Arcade.noise(0.08, 0.05, 4000); },
  coin: () => { Arcade.tone(988, 0.06, 'square', 0.05); Arcade.tone(1319, 0.12, 'square', 0.05, 0, 0.06); },
};
// how long each op plays, and what happens at its key moment
function opDur(op) {
  switch (op.t) {
    case 'intro': return op.e.kind === 'open' ? 0.9 : 1.1;
    case 'shot': return op.res === 'miss' ? 0.95 : 1.05;
    case 'fight': return 1.6; case 'outrun': return 1.4; case 'load': return 0.5 + 0.28 * op.crates.length + (op.left ? 0.5 : 0);
    case 'steal': return 1.1; case 'salvage': return 1.3; case 'gain': return 0.9; case 'idle': return 0.7; case 'wreck': return 1.8; case 'outro': return 0.5;
  }
  return 0.5;
}
function stepOps(dt) {
  if (!V.cur) {
    if (!V.q.length) { afterEvent(); return; }
    V.cur = V.q.shift(); V.t = 0; V.done = {};
  }
  const op = V.cur, k = V.t, L = flyLay();
  const once = (id, fn) => { if (!V.done[id]) { V.done[id] = 1; fn(); } };
  switch (op.t) {
    case 'shot': {
      once('warn', () => SFX.warn());
      if (k > 0.5) once('fly', () => SFX.whoosh());
      if (op.res === 'shot' && k > 0.62) once('gun', () => { V.flash[op.gx + ',' + op.gy] = 1; SFX.zap(); });
      if (k > 0.8) once('hit', () => {
        const e = laneEnds(op.shot, op.x, op.y);
        if (op.res === 'shot') { const y = L.oy - L.s * 0.9; boom(e.x0, y, ['#ffcf8a', '#9a8a7a', '#fff'], 18, 140); SFX.boom(); float(e.x0, y - 10, 'SHOT DOWN', '#9fffb0', 13); }
        else if (op.res === 'blocked') { V.shieldFlash = { x: op.x, y: op.y, t: 0 }; boom(e.x1, e.y1, ['#9ff0ff', '#fff'], 12, 120, 2.5); SFX.shield(); float(e.x1, e.y1 - 16, 'BLOCKED', '#9ff0ff', 13); }
        else if (op.res === 'dent') { V.disp[op.y][op.x].hp = op.hp; V.hit[op.x + ',' + op.y] = 1; boom(e.x1, e.y1, ['#ffd070', '#fff', '#ff8a4a'], 12, 130, 2.2); SFX.clank(); V.shake = 5; float(e.x1, e.y1 - 14, 'DENTED', '#ffd070', 13); Arcade.buzz('build'); }
        else if (op.res === 'broke') {
          const c = cellC(op.x, op.y); boom(c.x, c.y, ['#ffd070', '#ff6a3a', '#fff', '#8b97a8'], 26, 200, 3.4); SFX.boom(); V.shake = 9; Arcade.buzz('lose');
          const dir = op.shot.from === 'top' ? { vx: 0, vy: 80 } : op.shot.from === 'left' ? { vx: 80, vy: 0 } : { vx: -80, vy: 0 };
          breakOff([{ x: op.x, y: op.y }], dir); if (op.lost.length) { breakOff(op.lost, dir); float(W / 2, msgY(), `${op.lost.length + 1} PARTS BROKE OFF!`, '#ff8a7a', 16); }
          else float(c.x, c.y - 20, `${C.PARTS[op.part].name.toUpperCase()} LOST`, '#ff8a7a', 13);
          if (op.cratesLost && op.cratesLost.length) { V.crates = Math.max(0, V.crates - op.cratesLost.length); float(c.x, c.y + 10, `−${op.cratesLost.length} crates`, '#ffb36b', 13); }
          V.crew = Math.min(V.crew, C.stats(V.disp).crew + 0);
        }
      });
      break;
    }
    case 'fight':
      if (k < 0.9) { const cs = []; C.each(V.disp, (c, x, y) => { if (c.t === 'cannon') cs.push(x + ',' + y); }); const i = Math.floor(k / 0.18); if (cs[i % Math.max(1, cs.length)] && i < 5 && !V.done['g' + i]) { V.done['g' + i] = 1; V.flash[cs[i % cs.length]] = 1; SFX.zap(); V.beams.push({ from: cs[i % cs.length], t: 0 }); } }
      if (k > 1.0) once('res', () => {
        if (op.out === 'win') { V.enemyBoom = 0.001; SFX.boom(); Arcade.buzz('win'); }
        else if (op.out === 'lose') { Arcade.buzz('lose'); Arcade.tone(200, 0.3, 'sawtooth', 0.06, 90); }
        else Arcade.tone(400, 0.2, 'triangle', 0.06);
      });
      break;
    case 'outrun': V.flame = 1.8; V.speed = 520; once('s', () => { Arcade.noise(1, 0.1, 600); Arcade.tone(150, 1, 'sawtooth', 0.05, 400); }); break;
    case 'load': {
      const i = Math.floor((k - 0.4) / 0.28);
      for (let j = 0; j <= i && j < op.crates.length; j++) once('c' + j, () => { V.crates++; SFX.coin(); V.flying.push({ t: 0, v: op.crates[j] }); });
      if (op.left && k > 0.4 + 0.28 * op.crates.length) once('left', () => float(W / 2, msgY(), `No room for ${op.left} more`, '#ffb36b', 14));
      break;
    }
    case 'steal': once('s', () => { V.crates = Math.max(0, V.crates - op.crates.length); float(W / 2, msgY(), op.crates.length ? `They took ${op.crates.length} crates!` : 'Nothing to steal!', '#ff8a7a', 16); Arcade.buzz('lose'); }); break;
    case 'salvage': once('s', () => { if (op.ok) { V.crew = op.crew; float(W / 2, msgY(), 'Salvaged! One crew stays aboard.', '#9fffb0', 14); } else { float(W / 2, msgY(), `Need ${op.need} crew to board`, '#ff8a7a', 15); Arcade.buzz('nope'); } }); break;
    case 'gain': once('g', () => { V.earned += op.n; SFX.coin(); float(W / 2, msgY() - 16, `+${op.n}`, '#ffe07a', 30); float(W / 2, msgY() + 12, op.why, '#fff4c0', 13); }); break;
    case 'idle': once('i', () => float(W / 2, msgY(), 'Quiet skies', '#c8d4ec', 15)); break;
    case 'wreck': once('w', () => {
      const all = []; C.each(V.disp, (c, x, y) => all.push({ x, y })); const c = cellC(C.CX, C.CY);
      boom(c.x, c.y, ['#ffd070', '#ff6a3a', '#fff'], 50, 280, 4); SFX.boom(); V.shake = 14; Arcade.buzz('lose'); breakOff(all, { vx: 0, vy: 0 });
      V.banner = { s: 'WRECKED!', sub: 'Your cockpit broke. Towing you home...', t: 0, life: 2, col: '#ff8a7a' };
    }); break;
  }
  V.t += dt * (V.fast ? 2.6 : 1);
  if (V.t >= opDur(op)) { V.cur = null; V.flame = 1; V.speed = 140; }
}
function afterEvent() {
  const run = V.run;
  V.scene = null;
  if (run.dead || run.done) { finishRun(run.done); return; }
  V.stage = 'fork'; V.cardT = 0; V.fast = false;
}
function finishRun(full) {
  const run = V.run, r = C.settle(run, full && !run.dead);
  const s = run.s, before = save.stars[s] || 0, first = r.cleared && s > save.cleared;
  save.credits += r.total;
  save.ship = C.repair(C.cloneShip(run.ship));
  if (run.dead) { save.wrecks++; save.ship = C.repair(C.cloneShip(run.ship)); if (!save.ship[C.CY][C.CX]) save.ship[C.CY][C.CX] = { t: 'cockpit', hp: C.PARTS.cockpit.hp }; }
  if (r.cleared) { save.stars[s] = Math.max(before, r.stars); if (s > save.cleared) save.cleared = s; }
  if (!run.dead) save.best[s] = Math.max(save.best[s] || 0, r.total);
  if (first && save.sector < C.SECTORS) save.sector = s + 1;
  persist();
  V.stage = 'end'; V.res = { ...r, dead: run.dead, full, first, lost: run.lostParts.length, newStars: Math.max(0, r.stars - before) }; V.resT = 0;
  Arcade.track('hauler_end', { sector: s, result: run.dead ? 'wreck' : full ? 'arrived' : 'turned_back', total: r.total, stars: r.stars || 0, cleared: r.cleared, first, legs: run.leg, lost: run.lostParts.length, credits: save.credits });
  if (r.cleared) { Arcade.buzz('win'); [523, 659, 784, 1047].forEach((f, i) => Arcade.tone(f, 0.16, 'triangle', 0.09, 0, i * 0.12)); }
}
function updateFly(dt) {
  if (V.stage === 'event') stepOps(dt);
  if (V.stage === 'fork') V.cardT += dt;
  if (V.stage === 'end') V.resT += dt;
  if (V.scene) V.scene.t += dt;
  if (V.enemyBoom) V.enemyBoom += dt;
  for (const k in V.hit) { V.hit[k] -= dt * 3; if (V.hit[k] <= 0) delete V.hit[k]; }
  for (const k in V.flash) { V.flash[k] -= dt * 4; if (V.flash[k] <= 0) delete V.flash[k]; }
  for (const b of V.beams) b.t += dt; V.beams = V.beams.filter((b) => b.t < 0.25);
  for (const f of V.flying) f.t += dt; V.flying = V.flying.filter((f) => f.t < 0.5);
  for (const f of V.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.97; f.vy *= 0.97; }
  V.fx = V.fx.filter((f) => f.t < f.life);
  for (const d of V.debris) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt; d.vy += 40 * dt; }
  V.debris = V.debris.filter((d) => d.t < 5 && d.y < H + 100 && d.x > -100 && d.x < W + 100);
  for (const f of V.floats) { f.t += dt; f.y -= 26 * dt; }
  V.floats = V.floats.filter((f) => f.t < f.life);
  if (V.banner && (V.banner.t += dt) > V.banner.life) V.banner = null;
  if (V.shieldFlash && (V.shieldFlash.t += dt) > 0.5) V.shieldFlash = null;
  V.shake *= Math.pow(0.01, dt);
  const target = V.scene && V.scene.kind === 'open' ? 600 : V.speed;
  V.curSpeed = mix(V.curSpeed || 140, target, Math.min(1, dt * 2));
}

// ---------------------------------------------------------------- drawing the voyage
function drawEnemy(kind, x, y, s, t) {
  const pir = kind === 'pirates', light = pir ? '#ff4a4a' : '#b07aff';
  ctx.save(); ctx.translate(x, y);
  // they fly nose-down toward you, engines glowing behind
  glowDot(ctx, -s * 0.42, -s * 0.52, s * 0.55, light, 0.7); glowDot(ctx, s * 0.42, -s * 0.52, s * 0.55, light, 0.7);
  ctx.fillStyle = hexA(light, 0.9); ell(ctx, -s * 0.42, -s * 0.5, s * 0.1, s * 0.05); ctx.fill(); ell(ctx, s * 0.42, -s * 0.5, s * 0.1, s * 0.05); ctx.fill();
  const hull = () => { ctx.beginPath(); ctx.moveTo(0, s * 0.78); ctx.lineTo(-s * 0.28, s * 0.1); ctx.lineTo(-s, -s * 0.06); ctx.lineTo(-s * 0.58, -s * 0.48); ctx.lineTo(-s * 0.16, -s * 0.3); ctx.lineTo(0, -s * 0.42); ctx.lineTo(s * 0.16, -s * 0.3); ctx.lineTo(s * 0.58, -s * 0.48); ctx.lineTo(s, -s * 0.06); ctx.lineTo(s * 0.28, s * 0.1); ctx.closePath(); };
  ctx.fillStyle = '#05070b'; ctx.save(); ctx.translate(0, 1.5); hull(); ctx.fill(); ctx.restore();
  const g = ctx.createLinearGradient(-s, -s * 0.5, s * 0.6, s * 0.7); g.addColorStop(0, '#4a5262'); g.addColorStop(1, '#14181f');
  ctx.fillStyle = g; hull(); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = hexA(light, 0.85); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-s * 0.85, -s * 0.06); ctx.lineTo(-s * 0.3, s * 0.06); ctx.moveTo(s * 0.85, -s * 0.06); ctx.lineTo(s * 0.3, s * 0.06); ctx.stroke();
  glowDot(ctx, 0, s * 0.18, s * 0.35, light, 0.7); ctx.fillStyle = hexA(light, 1); ell(ctx, 0, s * 0.2, s * 0.06, s * 0.16); ctx.fill();
  if (Math.sin(t * 6) > 0) { ctx.fillStyle = '#fff'; ell(ctx, -s, -s * 0.06, 1.6, 1.6); ctx.fill(); ell(ctx, s, -s * 0.06, 1.6, 1.6); ctx.fill(); }
  ctx.restore();
}
function drawScene(L) {
  const sc = V.scene; if (!sc) return;
  const t = sc.t, k = ease(t / 0.8);
  if (sc.kind === 'planet') {
    const r = Math.min(W * 0.32, 130), x = W + r * 0.25 - k * r * 0.9, y = L.oy + L.s * 2;
    drawPlanet(x, y, r, V.run.s * 17 + V.run.leg, 0);
    for (const f of V.flying) { const q = ease(f.t / 0.5), fx = mix(x - r * 0.6, W / 2, q), fy = mix(y, L.oy + L.s * 3.5, q) - Math.sin(q * Math.PI) * 50; crate(ctx, fx - 9, fy - 9, 18); }
  }
  if (sc.kind === 'pirates' || sc.kind === 'smugglers') {
    const s = 34, x = W / 2, y = mix(-80, L.top - 4, k) + Math.sin(t * 2) * 3;
    const op = V.cur && V.cur.t === 'outrun' ? V.cur : null, away = op ? ease(V.t / 1.2) : 0;
    if (!V.enemyBoom || V.enemyBoom < 0.15) drawEnemy(sc.kind, x, y - away * 200, s * (1 - away * 0.6), t);
    if (V.enemyBoom && !V.done.eb) { V.done.eb = 1; boom(x, y, ['#ffd070', '#ff6a3a', '#fff', '#8a2a2a'], 40, 240, 4); }
    for (const b of V.beams) { const [gx, gy] = b.from.split(',').map(Number), c = cellC(gx, gy); ctx.save(); ctx.shadowColor = '#ffe07a'; ctx.shadowBlur = 10; ctx.strokeStyle = `rgba(255,236,170,${1 - b.t / 0.25})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c.x, c.y - L.s * 0.6); ctx.lineTo(x + rand(-20, 20), y); ctx.stroke(); ctx.restore(); }
    const f = V.cur && V.cur.t === 'fight' ? V.cur : null;
    if (f && V.t > 0.2) {
      const py = msgY() - 22, a = Math.min(1, (V.t - 0.2) * 4), col = sc.kind === 'pirates' ? '#ff6a6a' : '#b07aff';
      ctx.globalAlpha = a; panel(W / 2 - 118, py - 26, 236, 44, 22);
      icon('fire', W / 2 - 88, py - 4, 1, ctx, '#9fe8ff'); txt(String(f.fire), W / 2 - 70, py + 4, 22, '#fff', 800, 'left');
      txt('VS', W / 2, py + 2, 11, '#7f89a6', 800); txt(String(f.power), W / 2 + 68, py + 4, 22, '#fff', 800, 'right'); icon(sc.kind === 'pirates' ? 'skull' : 'mask', W / 2 + 90, py - 4, 1, ctx, col);
      if (V.t > 1.0) txt(f.out === 'win' ? 'YOU WIN' : f.out === 'draw' ? 'A DRAW: THEY LEAVE' : 'THEY WIN', W / 2, py + 44, 16, f.out === 'win' ? '#7dffb0' : f.out === 'draw' ? '#ffd166' : '#ff8a6a');
      ctx.globalAlpha = 1;
    }
    if (op && V.t > 0.3) txt('OUTRAN THEM', W / 2, msgY(), 18, '#8fe8ff');
  }
  if (sc.kind === 'derelict') {
    const x = mix(-90, W * 0.18, k), y = L.oy + L.s * 1.5;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.4 + t * 0.05);
    const g = ctx.createLinearGradient(0, -18, 0, 18); g.addColorStop(0, '#5a6474'); g.addColorStop(1, '#262c36');
    ctx.fillStyle = '#05070b'; ctx.fillRect(-51, -19, 72, 38); ctx.fillRect(19, -11, 28, 22);
    ctx.fillStyle = g; ctx.fillRect(-50, -18, 70, 36); ctx.fillRect(20, -10, 26, 20);
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(-20, -18, 2, 36); ctx.fillRect(0, -18, 2, 36);
    ctx.fillStyle = '#04060c'; ctx.beginPath(); ctx.moveTo(-50, -18); ctx.lineTo(-36, -4); ctx.lineTo(-44, 4); ctx.lineTo(-38, 18); ctx.lineTo(-50, 18); ctx.fill();
    glowDot(ctx, 30, 0, 14, '#ffb060', 0.5 + 0.5 * Math.sin(t * 6)); ctx.fillStyle = '#ffd090'; ell(ctx, 30, 0, 2.5, 2.5); ctx.fill();
    ctx.restore();
  }
}
function drawShot(L) {
  const op = V.cur; if (!op || op.t !== 'shot') return;
  const k = V.t, e = laneEnds(op.shot, op.res === 'miss' ? null : op.x, op.res === 'miss' ? null : op.y);
  const big = op.shot.kind === 'big', laser = op.shot.kind === 'laser' || op.shot.kind === 'heavy';
  // the warning: which lane, and what's coming
  if (k < 0.55) {
    const a = 0.35 + 0.35 * Math.sin(k * 30);
    ctx.save(); ctx.strokeStyle = laser ? `rgba(255,80,120,${a})` : `rgba(255,160,80,${a})`; ctx.lineWidth = big || op.shot.kind === 'heavy' ? L.s * 0.6 : L.s * 0.3; ctx.globalAlpha = 0.5;
    ctx.beginPath(); if (op.shot.from === 'top') { ctx.moveTo(e.x0, 0); ctx.lineTo(e.x0, H); } else { ctx.moveTo(0, e.y0); ctx.lineTo(W, e.y0); } ctx.stroke(); ctx.restore();
    const ax = op.shot.from === 'top' ? e.x0 : op.shot.from === 'left' ? 22 : W - 22, ay = op.shot.from === 'top' ? L.top - 18 : e.y0;
    ctx.fillStyle = 'rgba(8,11,20,.9)'; ell(ctx, ax, ay, 17, 17); ctx.fill(); ctx.strokeStyle = laser ? '#ff5a8a' : '#ffb36b'; ctx.lineWidth = 1.5; ell(ctx, ax, ay, 17, 17); ctx.stroke();
    if (laser) { ctx.fillStyle = op.shot.kind === 'heavy' ? '#ff5aff' : '#ff5a8a'; rr(ax - (op.shot.from === 'top' ? 2.5 : 9), ay - (op.shot.from === 'top' ? 9 : 2.5), op.shot.from === 'top' ? 5 : 18, op.shot.from === 'top' ? 18 : 5, 2); ctx.fill(); }
    else icon(big ? 'rock' : 'meteor', ax, ay, big ? 1 : 0.85, ctx, '#ffb36b');
    if (op.shot.kind === 'heavy') txt('HEAVY', ax, ay + 30, 10, '#ff9aff');
    return;
  }
  // the flight
  const q = clamp((k - 0.5) / 0.3, 0, 1);
  if (q <= 0 || (q >= 1 && op.res !== 'miss')) return;
  let x = mix(e.x0, e.x1, q), y = mix(e.y0, e.y1, q);
  if (op.res === 'shot') { y = mix(e.y0, L.oy - L.s * 0.9, q); }
  if (op.res === 'blocked') { const d = L.s * 0.55; if (op.shot.from === 'top') y = mix(e.y0, e.y1 - d, q); else x = mix(e.x0, op.shot.from === 'left' ? e.x1 - d : e.x1 + d, q); }
  if (laser) {
    const hv = op.shot.kind === 'heavy', len = 46, dx = Math.sign(e.x1 - e.x0) * len, dy = Math.sign(e.y1 - e.y0) * len;
    ctx.save(); ctx.shadowColor = hv ? '#ff5aff' : '#ff5a8a'; ctx.shadowBlur = 14; ctx.strokeStyle = hv ? '#ffb0ff' : '#ffc0d0'; ctx.lineWidth = hv ? 8 : 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x, y); ctx.stroke(); ctx.restore();
  } else {
    const r = big ? L.s * 0.36 : L.s * 0.18;
    const tg = ctx.createLinearGradient(x, y, x - (e.x1 - e.x0) * 0.15, y - (e.y1 - e.y0) * 0.15); tg.addColorStop(0, 'rgba(255,170,80,.8)'); tg.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.strokeStyle = tg; ctx.lineWidth = r * 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (e.x1 - e.x0) * 0.12, y - (e.y1 - e.y0) * 0.12); ctx.stroke();
    const rs = rockSprite(r); ctx.save(); ctx.translate(x, y); ctx.rotate(k * 6); ctx.drawImage(rs.c, -rs.S / 2, -rs.S / 2, rs.S, rs.S); ctx.restore();
  }
  if (op.res === 'shot' && k > 0.62) { const gx = cellC(op.gx, op.gy); ctx.save(); ctx.strokeStyle = 'rgba(255,240,160,.9)'; ctx.shadowColor = '#ffe07a'; ctx.shadowBlur = 12; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(gx.x, gx.y - L.s * 0.7); ctx.lineTo(x, y); ctx.stroke(); ctx.restore(); }
}
function drawFly(dt) {
  const L = flyLay(), s = L.s, run = V.run;
  drawSpace(V.curSpeed, run.s, dt);
  ctx.save(); if (V.shake > 0.4) ctx.translate(rand(-V.shake, V.shake), rand(-V.shake, V.shake));
  drawScene(L);
  // shields' glow
  C.each(V.disp, (c, x, y) => {
    if (c.t !== 'shield') return;
    const fl = V.shieldFlash && Math.abs(V.shieldFlash.x - x) <= 1 && Math.abs(V.shieldFlash.y - y) <= 1 ? 1 - V.shieldFlash.t / 0.5 : 0;
    ctx.fillStyle = `rgba(120,230,255,${0.06 + fl * 0.3})`; ctx.strokeStyle = `rgba(160,240,255,${0.25 + fl * 0.6})`; ctx.lineWidth = 2;
    rr(L.ox + (x - 1) * s - 2, L.oy + (y - 1) * s - 2, s * 3 + 4, s * 3 + 4, s * 0.6); ctx.fill(); ctx.stroke();
  });
  const bob = Math.sin(clock * 1.6) * 3;
  drawShip(ctx, V.disp, L.ox, L.oy + bob, s, { t: clock, flame: V.flame, crates: V.crates, crew: V.crew, hit: V.hit, flash: V.flash });
  for (const d of V.debris) { ctx.save(); ctx.translate(d.x + s / 2, d.y + s / 2); ctx.rotate(d.a); ctx.globalAlpha = clamp(1 - (d.t - 3.5) / 1.5, 0, 1); drawPart(ctx, d.c, -s / 2, -s / 2, s, { t: clock }); ctx.restore(); }
  drawShot(L);
  for (const f of V.fx) { const k = f.t / f.life; ctx.globalAlpha = 1 - k; ctx.fillStyle = f.col; ell(ctx, f.x, f.y, f.r, f.r); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.restore();
  for (const f of V.floats) { const k = f.t / f.life; ctx.globalAlpha = 1 - k * k; txt(f.s, f.x, f.y, f.size, f.col); }
  ctx.globalAlpha = 1;
  // top: the route, then what you're carrying
  const ty = safeTop() + 12, n = run.v.forks.length, rx0 = 74, rx1 = W - 30;
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(rx0, ty + 18, rx1 - rx0, 1.5);
  for (let i = 0; i <= n; i++) {
    const x = mix(rx0, rx1, i / n), done = i < run.leg || (i === run.leg && V.stage === 'event');
    if (i === n) { ctx.strokeStyle = run.done ? '#7dffb0' : 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5; ell(ctx, x, ty + 18.75, 6, 6); ctx.stroke(); ctx.fillStyle = ctx.strokeStyle; ell(ctx, x, ty + 18.75, 2.2, 2.2); ctx.fill(); continue; }
    ctx.fillStyle = done ? '#7dffb0' : 'rgba(255,255,255,.25)'; ell(ctx, x, ty + 18.75, 3.2, 3.2); ctx.fill();
  }
  const sx = mix(rx0, rx1, Math.min(n, run.leg - (V.stage === 'event' ? 1 - Math.min(1, V.cur ? 0.5 : 1) : 0)) / n);
  ctx.save(); ctx.translate(sx, ty + 18.75); ctx.shadowColor = '#fff'; ctx.shadowBlur = 8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 3); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.restore();
  const iy = ty + 50, st = C.stats(V.disp), goal = C.starGoals(run.s)[0], worth = V.earned + run.crates.slice(0, V.crates).reduce((a, b) => a + b, 0);
  icon('credits', 24, iy - 5, 0.8); txt(String(V.earned), 36, iy, 16, '#fff', 800, 'left');
  ctx.font = `800 16px ${FONT}`; let hx = 36 + ctx.measureText(String(V.earned)).width + 18;
  txt('HOLD', hx, iy - 1, 9.5, '#7f89a6', 800, 'left'); hx += 30; txt(`${V.crates}/${st.hold}`, hx, iy, 16, '#fff', 800, 'left');
  if (C.count(V.disp, 'cabin') || V.crew) { ctx.font = `800 16px ${FONT}`; hx += ctx.measureText(`${V.crates}/${st.hold}`).width + 16; txt('CREW', hx, iy - 1, 9.5, '#7f89a6', 800, 'left'); txt(String(V.crew), hx + 32, iy, 16, '#fff', 800, 'left'); }
  txt(`${worth}`, W - 18 - 62, iy, 16, worth >= goal ? '#7dffb0' : '#fff', 800, 'right'); txt(`/ ${goal}`, W - 18 - 58, iy, 12, '#8d97b3', 800, 'left');
  txt('QUOTA', W - 18, iy + 15, 9, '#6f7896', 800, 'right');
  if (V.stage === 'fork') drawCards(L);
  else if (V.stage === 'event' && V.cur && V.cur.t !== 'outro' && !V.fast) { ctx.globalAlpha = 0.45; txt('TAP TO SPEED UP', W / 2, H - safeBottom() - 24, 11, '#fff', 800); ctx.globalAlpha = 1; }
  if (V.banner) {
    const b = V.banner, k = b.t / b.life, a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1, y = L.oy + L.s * 3.5 - (1 - Math.min(1, k * 6)) * 10;
    ctx.globalAlpha = a; ctx.font = `800 26px ${FONT}`; const bw = Math.max(200, ctx.measureText(b.s).width + 56), bh = b.sub ? 70 : 52;
    panel(W / 2 - bw / 2, y - bh / 2 - 4, bw, bh, 20);
    txt(b.s, W / 2, y + (b.sub ? 2 : 6), 26, b.col || '#fff');
    if (b.sub) txt(b.sub.toUpperCase(), W / 2, y + 22, 11, '#9aa6c4', 800);
    ctx.globalAlpha = 1;
  }
  if (V.stage === 'end') drawEnd(L);
}
const CARD_COL = { meteors: '#ff8a6a', belt: '#ff8a6a', planet: '#ffd166', pirates: '#ff5a6a', smugglers: '#b07aff', derelict: '#8fe8ff', open: '#7dffb0' };
function drawCards(L) {
  const run = V.run, pair = run.v.forks[run.leg], k = ease(V.cardT / 0.35), cw = (W - 36) / 2, ch = 168, y = L.cardsY + 14 + (1 - k) * 200;
  txt(run.leg === 0 ? 'CHOOSE YOUR ROUTE' : `LEG ${run.leg + 1} OF ${run.v.forks.length}`, 18, y - 13, 11, '#8d97b3', 800, 'left');
  if (run.leg > 0) {
    const keep = V.earned + run.crates.reduce((a, b) => a + b, 0), label = `TURN BACK +${keep}`;
    ctx.font = `800 11px ${FONT}`; const w = ctx.measureText(label).width + 24;
    ctx.fillStyle = 'rgba(8,11,20,.85)'; rr(W - 12 - w, y - 32, w, 26, 13); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1; rr(W - 12 - w + 0.5, y - 31.5, w - 1, 25, 12.5); ctx.stroke();
    txt(label, W - 12 - w / 2, y - 15, 11, '#c8d0e4', 800);
    if (V.cardT > 0.45) btns.push({ x: W - 12 - w, y: y - 36, w, h: 34, fn: turnBack });
  }
  pair.forEach((e, i) => {
    const x = 12 + i * (cw + 12), E = C.EVENTS[e.kind], lines = cardLines(e), col = CARD_COL[e.kind] || '#fff';
    ctx.fillStyle = 'rgba(8,11,20,.92)'; rr(x, y, cw, ch, 18); ctx.fill();
    ctx.strokeStyle = hexA(col, 0.45); ctx.lineWidth = 1.5; rr(x + 0.75, y + 0.75, cw - 1.5, ch - 1.5, 17.5); ctx.stroke();
    glowDot(ctx, x + 28, y + 30, 26, col, 0.35);
    icon(E.icon, x + 28, y + 30, 1.25, ctx, col);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, cw, ch); ctx.clip();
    wrap(E.name.toUpperCase(), x + 52, y + 35, cw - 58, 12.5, '#fff', 15, 'left', 800);
    let ly = y + 70;
    for (const [s, c2] of lines) { ly += wrap(s, x + 14, ly, cw - 28, 12, c2, 15, 'left', 700) * 15 + 5; }
    ctx.restore();
    txt('TAP TO GO', x + cw / 2, y + ch - 14, 10, hexA(col, 0.6), 800);
    if (V.cardT > 0.45) btns.push({ x, y, w: cw, h: ch, fn: () => choose(i) });
  });
}
function drawEnd(L) {
  const r = V.res, k = ease(V.resT / 0.35), pw = Math.min(340, W - 32), ph = 244, px = W / 2 - pw / 2;
  ctx.fillStyle = `rgba(3,5,10,${0.72 * k})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k;
  const py = Math.max(safeTop() + 64, H * 0.5 - ph / 2 - 60) + (1 - k) * 30;
  panel(px, py, pw, ph, 22);
  const title = r.dead ? 'TOWED HOME' : !r.full ? 'TURNED BACK' : r.cleared ? 'CONTRACT COMPLETE' : 'SHORT OF THE QUOTA', col = r.dead ? '#ff8a6a' : r.cleared ? '#7dffb0' : '#ffd166';
  txt(title, W / 2, py + 30, 12, col, 800);
  txt(r.dead ? 'Your cockpit broke and the cargo was lost' : !r.full ? 'Earnings kept. Contracts need the full trip.' : r.cleared ? `Sector ${V.run.s} delivered` : 'Build more cargo and try again', W / 2, py + 48, 11.5, '#8d97b3', 600);
  // the total counts up
  const ck = clamp((V.resT - 0.4) / 1, 0, 1), shown = Math.round(r.total * (1 - Math.pow(1 - ck, 3)));
  if (ck > 0 && ck < 1 && shown !== V.lastShown && shown % 3 === 0) Arcade.tone(600 + (shown % 12) * 40, 0.03, 'square', 0.03);
  V.lastShown = shown;
  icon('credits', W / 2 - 14 - String('+' + shown).length * 15, py + 86, 1.25);
  txt('+' + shown, W / 2 + 8, py + 104, 52, '#fff');
  if (r.full && !r.dead) for (let i = 0; i < 3; i++) { const sk = ease((V.resT - 1.1 - i * 0.18) / 0.25); star(W / 2 + (i - 1) * 28, py + 128, 0.95 * (sk > 0 ? 1 + 0.4 * (1 - sk) : 1), sk > 0.5 && i < r.stars); }
  const stats = [['CRATES', r.crates], ['ARRIVAL', r.bonus], ['BOUNTIES', r.earned]];
  const cw = (pw - 24) / 3, sy = py + 140;
  stats.forEach(([lab, v], i) => {
    const cx = px + 12 + cw * (i + 0.5), sk = clamp((V.resT - 0.7 - i * 0.1) / 0.3, 0, 1);
    ctx.globalAlpha = k * sk; txt(String(v), cx, sy + 24 + (1 - sk) * 8, 20, '#e6ecf8', 800); txt(lab, cx, sy + 41 + (1 - sk) * 8, 9.5, '#7f89a6', 800);
    if (i) { ctx.globalAlpha = k * sk * 0.12; ctx.fillStyle = '#fff'; ctx.fillRect(px + 12 + cw * i, sy + 6, 1, 38); }
  });
  ctx.globalAlpha = k;
  // the quota line with the three star marks
  const g = r.goals || C.starGoals(V.run.s), bx = px + 22, bw = pw - 44, by = py + ph - 34, top = g[2] * 1.08, kk = clamp((ck * r.total) / top, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(bx, by, bw, 3); ctx.fillStyle = '#ffd166'; ctx.fillRect(bx, by, bw * kk, 3);
  g.forEach((v, i) => { const x = bx + (bw * v) / top; ctx.fillStyle = r.total >= v ? '#ffd166' : 'rgba(255,255,255,.5)'; ctx.fillRect(x - 0.75, by - 4, 1.5, 11); txt(String(v), x, by + 20, 9.5, '#7f89a6', 800); });
  let y = py + ph + 26;
  if (r.lost) { txt(`${r.lost} PART${r.lost > 1 ? 'S' : ''} LOST ON THE WAY`, W / 2, y, 11, '#ff9a8a', 800); y += 20; }
  if (r.first && V.run.s < C.SECTORS) { const nu = C.SHOP.filter((t) => C.PARTS[t].unlock === V.run.s + 1); txt(`SECTOR ${V.run.s + 1} UNLOCKED${nu.length ? ` · NEW PART: ${nu.map((t) => C.PARTS[t].name.toUpperCase()).join(', ')}` : ''}`, W / 2, y, 11, '#8fe8ff', 800); y += 20; }
  if (V.resT > 0.8) pulse('TAP TO RETURN TO DOCK', W / 2, Math.max(y + 40, py + ph + 80), 18);
  ctx.globalAlpha = 1;
}
function toDock() { screen = 'dock'; V = null; }

// ---------------------------------------------------------------- menu and help
function openHelp(from) {
  const sh = Arcade.sheet('HOW TO PLAY', `<div class="hl-help">
    <p><b>Build.</b> Pick a part from the tray and tap a glowing slot next to your ship. Tap a part on the ship to sell it back for full price.</p>
    <p><b>Fly.</b> At each fork, pick one of two encounters. Planets sell you crates, pirates and smugglers fight your cannons, meteors hit whatever they reach first.</p>
    <p><b>Hits.</b> Rocks and lasers fly in along a row or column and hit the first part in their way. Cannons shoot big rocks coming down their column. Shields stop small rocks and light lasers around them.</p>
    <p><b>Breaking off.</b> If a part breaks, anything no longer joined to the cockpit floats away for good. Bolt things on in more than one place.</p>
    <p><b>Contracts.</b> Each sector has a quota. Fly the whole route and earn it to clear the sector. Turning back keeps your earnings but doesn't count.</p></div>`,
  { cls: 'hl-sheet', back: from === 'menu' ? () => openMenu() : null, onClose: () => { if (menu === sh) menu = null; } });
  menu = sh;
}
function openMenu() {
  const row = (id, label, sub, svg) => `<button class="arc-row" data-row="${id}"><span class="arc-ico"><svg viewBox="0 0 24 24">${svg}</svg></span><span class="arc-rt"><b>${label}</b><i>${sub}</i></span><em class="arc-go">›</em></button>`;
  const extra = `<div class="arc-group">${row('help', 'How to play', 'Building, hits and contracts', '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14M12 17.2v.3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>')}
    ${screen === 'dock' ? row('scrap', 'Scrap the ship', 'Sell every part and start the build over', '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>') : ''}</div>`;
  const sh = Arcade.menu(extra, (s) => {
    s.el.querySelectorAll('[data-row]').forEach((b) => {
      b.onclick = () => {
        Arcade.buzz('click');
        if (b.dataset.row === 'help') openHelp('menu');
        else { let v = 0; C.each(save.ship, (c) => { v += C.PARTS[c.t].cost; }); save.credits += v; save.ship = C.newShip(); persist(); info = null; s.close(); }
      };
    });
  });
  menu = sh; const c = sh.close; sh.close = (i) => { if (menu === sh) menu = null; c(i); };
}
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); openMenu(); };

// ---------------------------------------------------------------- input and loop
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); Arcade.unlock();
  if (menu || Arcade.openSheet) return;
  const x = e.clientX, y = e.clientY;
  for (let i = btns.length - 1; i >= 0; i--) { const b = btns[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { Arcade.buzz('click'); b.fn(); return; } }
  if (screen === 'dock') dockTap(x, y);
  else if (V && V.stage === 'event') V.fast = true;
  else if (V && V.stage === 'end' && V.resT > 0.8) { Arcade.buzz('click'); toDock(); }
});
resize();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (document.hidden) return;
  clock += dt;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  btns = [];
  if (screen === 'fly' && V) { updateFly(dt); drawFly(dt); } else drawDock(dt);
}
requestAnimationFrame(frame);
if (!save.helped) { save.helped = true; persist(); setTimeout(() => openHelp(), 400); }
window.HaulerDebug = { dockLay, flyLay, get save() { return save; }, get V() { return V; }, get screen() { return screen; }, launch, choose, turnBack, toDock, persist, reset() { save = fresh(); persist(); } };
