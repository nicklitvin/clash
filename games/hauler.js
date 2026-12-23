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
// Each part is drawn in its cell (x, y is the top-left, s the cell size). c: { t, hp }.
const PCOL = { cockpit: '#e8eef6', frame: '#8b97a8', armor: '#5d6677', cargo: '#c98a3e', cannon: '#9aa6b8', engine: '#7d8796', shield: '#6fa8c8', cabin: '#b8a6d8' };
function plate(g, x, y, s, col, r = 0.16) {
  const gr = g.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, shade(col, 0.22)); gr.addColorStop(1, shade(col, -0.22));
  g.fillStyle = gr; rr(x + 1.5, y + 1.5, s - 3, s - 3, s * r, g); g.fill();
  g.strokeStyle = shade(col, -0.45); g.lineWidth = Math.max(1.2, s * 0.035); rr(x + 1.5, y + 1.5, s - 3, s - 3, s * r, g); g.stroke();
  g.fillStyle = shade(col, -0.4);
  for (const [a, b] of [[0.16, 0.16], [0.84, 0.16], [0.16, 0.84], [0.84, 0.84]]) { ell(g, x + s * a, y + s * b, s * 0.035, s * 0.035); g.fill(); }
}
function crate(g, x, y, s) { g.fillStyle = '#e0a84a'; g.fillRect(x, y, s, s); g.strokeStyle = '#7a4f1a'; g.lineWidth = Math.max(1, s * 0.12); g.strokeRect(x, y, s, s); g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y + s); g.stroke(); }
function drawPart(g, c, x, y, s, o = {}) {
  const t = o.t || 0, cx = x + s / 2, cy = y + s / 2, P = C.PARTS[c.t];
  switch (c.t) {
    case 'frame':
      plate(g, x, y, s, PCOL.frame);
      g.strokeStyle = 'rgba(40,50,64,.55)'; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(x + s * 0.28, y + s * 0.28); g.lineTo(x + s * 0.72, y + s * 0.72); g.moveTo(x + s * 0.72, y + s * 0.28); g.lineTo(x + s * 0.28, y + s * 0.72); g.stroke();
      break;
    case 'armor':
      plate(g, x, y, s, PCOL.armor, 0.08);
      g.fillStyle = shade(PCOL.armor, 0.15); rr(x + s * 0.2, y + s * 0.2, s * 0.6, s * 0.6, s * 0.06, g); g.fill();
      g.strokeStyle = shade(PCOL.armor, -0.5); g.lineWidth = s * 0.04; rr(x + s * 0.2, y + s * 0.2, s * 0.6, s * 0.6, s * 0.06, g); g.stroke();
      g.fillStyle = '#c9d2de'; for (const [a, b] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) { ell(g, x + s * a, y + s * b, s * 0.045, s * 0.045); g.fill(); }
      break;
    case 'cargo': {
      plate(g, x, y, s, PCOL.cargo, 0.1);
      g.fillStyle = 'rgba(40,24,8,.55)'; rr(x + s * 0.14, y + s * 0.22, s * 0.72, s * 0.62, s * 0.06, g); g.fill();
      const n = o.crates || 0, cs = s * 0.28;
      for (let i = 0; i < n; i++) crate(g, x + s * (i ? 0.53 : 0.19), y + s * 0.42, cs);
      g.fillStyle = '#3a2410'; g.fillRect(x + s * 0.14, y + s * 0.18, s * 0.72, s * 0.07);
      break;
    }
    case 'cannon':
      plate(g, x, y, s, PCOL.cannon);
      g.fillStyle = '#3c4656'; rr(cx - s * 0.1, y - s * 0.28, s * 0.2, s * 0.6, s * 0.05, g); g.fill();
      g.fillStyle = '#ff6a4a'; g.fillRect(cx - s * 0.1, y - s * 0.28, s * 0.2, s * 0.06);
      g.fillStyle = '#56627a'; ell(g, cx, cy + s * 0.06, s * 0.26, s * 0.22); g.fill();
      g.fillStyle = '#8fa0b8'; ell(g, cx - s * 0.06, cy, s * 0.1, s * 0.07); g.fill();
      if (o.flash) { g.fillStyle = `rgba(255,230,140,${o.flash})`; ell(g, cx, y - s * 0.32, s * 0.2 * (1 + o.flash), s * 0.26 * (1 + o.flash)); g.fill(); }
      break;
    case 'engine': {
      if (o.flame) {
        const f = s * (0.5 + 0.18 * Math.sin(t * 30) + 0.1 * Math.sin(t * 47)) * o.flame;
        const gr = g.createLinearGradient(0, y + s, 0, y + s + f); gr.addColorStop(0, 'rgba(255,240,180,.95)'); gr.addColorStop(0.4, 'rgba(255,150,60,.8)'); gr.addColorStop(1, 'rgba(255,60,40,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(cx - s * 0.2, y + s * 0.95); g.quadraticCurveTo(cx, y + s + f * 1.2, cx + s * 0.2, y + s * 0.95); g.fill();
      }
      plate(g, x, y, s, PCOL.engine);
      g.fillStyle = '#3a404c'; g.beginPath(); g.moveTo(cx - s * 0.2, y + s * 0.6); g.lineTo(cx + s * 0.2, y + s * 0.6); g.lineTo(cx + s * 0.3, y + s * 1.02); g.lineTo(cx - s * 0.3, y + s * 1.02); g.fill();
      g.fillStyle = '#ff9a4a'; ell(g, cx, y + s * 0.34, s * 0.14, s * 0.14); g.fill(); g.fillStyle = '#ffe0a0'; ell(g, cx, y + s * 0.34, s * 0.07, s * 0.07); g.fill();
      break;
    }
    case 'shield':
      plate(g, x, y, s, PCOL.shield);
      g.fillStyle = '#2c4a5e'; ell(g, cx, cy + s * 0.08, s * 0.28, s * 0.2); g.fill();
      g.save(); g.shadowColor = '#7fe8ff'; g.shadowBlur = s * 0.3; g.fillStyle = '#9ff0ff'; ell(g, cx, cy - s * 0.02, s * (0.14 + 0.02 * Math.sin(t * 4)), s * (0.14 + 0.02 * Math.sin(t * 4))); g.fill(); g.restore();
      break;
    case 'cabin': {
      plate(g, x, y, s, PCOL.cabin);
      const n = o.crew == null ? 2 : o.crew;
      for (let i = 0; i < 2; i++) {
        const wx = x + s * (i ? 0.68 : 0.32), wy = cy;
        g.fillStyle = '#2a2440'; ell(g, wx, wy, s * 0.16, s * 0.16); g.fill();
        if (i < n) { g.fillStyle = ['#ffcf9a', '#9ad0ff'][i]; ell(g, wx, wy + s * 0.04, s * 0.09, s * 0.09); g.fill(); g.fillStyle = '#2a2440'; ell(g, wx - s * 0.03, wy + s * 0.02, s * 0.015, s * 0.02); g.fill(); ell(g, wx + s * 0.03, wy + s * 0.02, s * 0.015, s * 0.02); g.fill(); }
        g.strokeStyle = '#e8e0ff'; g.lineWidth = s * 0.04; ell(g, wx, wy, s * 0.16, s * 0.16); g.stroke();
      }
      break;
    }
    case 'cockpit': {
      plate(g, x, y, s, '#d6dde8', 0.3);
      const gr = g.createRadialGradient(cx - s * 0.1, cy - s * 0.12, s * 0.02, cx, cy, s * 0.36); gr.addColorStop(0, '#d8f4ff'); gr.addColorStop(1, '#3a7ab0');
      g.fillStyle = gr; ell(g, cx, cy, s * 0.34, s * 0.32); g.fill();
      // the pilot: a round little scavenger in goggles
      g.fillStyle = '#ffb36b'; ell(g, cx, cy + s * 0.06, s * 0.17, s * 0.16); g.fill();
      g.fillStyle = '#ffb36b'; ell(g, cx - s * 0.14, cy - s * 0.06, s * 0.06, s * 0.08); g.fill(); ell(g, cx + s * 0.14, cy - s * 0.06, s * 0.06, s * 0.08); g.fill();
      g.fillStyle = '#5a3a1a'; g.fillRect(cx - s * 0.17, cy - s * 0.01, s * 0.34, s * 0.06);
      const blink = Math.sin(t * 1.3) > 0.97 ? 0.2 : 1;
      g.fillStyle = '#bfe8ff'; ell(g, cx - s * 0.07, cy + s * 0.02, s * 0.055, s * 0.055); g.fill(); ell(g, cx + s * 0.07, cy + s * 0.02, s * 0.055, s * 0.055); g.fill();
      g.fillStyle = '#1a1a24'; ell(g, cx - s * 0.07, cy + s * 0.02, s * 0.025, s * 0.025 * blink); g.fill(); ell(g, cx + s * 0.07, cy + s * 0.02, s * 0.025, s * 0.025 * blink); g.fill();
      g.strokeStyle = '#3a2a1a'; g.lineWidth = s * 0.025; g.beginPath(); g.arc(cx, cy + s * 0.1, s * 0.05, 0.2, Math.PI - 0.2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.45)'; ell(g, cx - s * 0.14, cy - s * 0.16, s * 0.08, s * 0.04, -0.5); g.fill();
      break;
    }
  }
  // damage: cracks and soot
  if (c.hp < P.hp) {
    g.strokeStyle = 'rgba(20,14,10,.85)'; g.lineWidth = Math.max(1.2, s * 0.03);
    g.beginPath(); g.moveTo(x + s * 0.3, y + s * 0.2); g.lineTo(x + s * 0.45, y + s * 0.42); g.lineTo(x + s * 0.38, y + s * 0.55); g.lineTo(x + s * 0.55, y + s * 0.78); g.moveTo(x + s * 0.45, y + s * 0.42); g.lineTo(x + s * 0.66, y + s * 0.38); g.stroke();
    g.fillStyle = 'rgba(30,20,10,.3)'; ell(g, x + s * 0.48, y + s * 0.5, s * 0.25, s * 0.2); g.fill();
    if (Math.sin(t * 9 + x) > 0.6) { g.fillStyle = '#ffd070'; ell(g, x + s * 0.45, y + s * 0.42, s * 0.03, s * 0.03); g.fill(); }
  }
}
// the whole ship: bolts between joined parts first, then the parts. crates and crew are spread across bays.
function drawShip(g, grid, ox, oy, s, o = {}) {
  const t = o.t || 0;
  g.fillStyle = '#4a5466';
  for (let y = 0; y < C.GH; y++) for (let x = 0; x < C.GW; x++) {
    if (!grid[y][x]) continue;
    if (x + 1 < C.GW && grid[y][x + 1]) { rr(ox + (x + 1) * s - s * 0.12, oy + y * s + s * 0.3, s * 0.24, s * 0.4, s * 0.05, g); g.fill(); }
    if (y + 1 < C.GH && grid[y + 1][x]) { rr(ox + x * s + s * 0.3, oy + (y + 1) * s - s * 0.12, s * 0.4, s * 0.24, s * 0.05, g); g.fill(); }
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

// ---------------------------------------------------------------- stars behind everything
let stars = [];
function makeStars() { stars = Array.from({ length: Math.round((W * H) / 2600) }, () => ({ x: Math.random() * W, y: Math.random() * H, z: rand(0.2, 1) })); }
const NEB = ['#3a5a8a', '#6a4a8a', '#8a5a3a', '#8a3a4a', '#3a8a7a', '#5a3a8a', '#7a7a8a', '#3a4a8a', '#9a3a2a', '#4a2a6a', '#aa5a2a', '#3a7a5a'];
function drawSpace(speed, sector, dt) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05060f'); g.addColorStop(1, '#0c1024'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const col = NEB[(sector - 1) % NEB.length];
  const ng = ctx.createRadialGradient(W * 0.75, H * 0.25, 10, W * 0.75, H * 0.25, W * 0.9); ng.addColorStop(0, col + '66'); ng.addColorStop(1, col + '00'); ctx.fillStyle = ng; ctx.fillRect(0, 0, W, H);
  const ng2 = ctx.createRadialGradient(W * 0.1, H * 0.8, 10, W * 0.1, H * 0.8, W * 0.7); ng2.addColorStop(0, col + '44'); ng2.addColorStop(1, col + '00'); ctx.fillStyle = ng2; ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    s.y += speed * s.z * dt; if (s.y > H) { s.y -= H; s.x = Math.random() * W; }
    ctx.fillStyle = `rgba(255,255,255,${0.3 + s.z * 0.6})`;
    if (speed > 200) ctx.fillRect(s.x, s.y, 1.3 * s.z + 0.4, 2 + speed * s.z * 0.02); else ctx.fillRect(s.x, s.y, 1.3 * s.z + 0.4, 1.3 * s.z + 0.4);
  }
}

// ---------------------------------------------------------------- small icons used on cards and the dock
function icon(kind, x, y, s = 1, g = ctx) {
  g.save(); g.translate(x, y); g.scale(s, s);
  switch (kind) {
    case 'credits': g.fillStyle = '#b8860b'; ell(g, 0, 1, 8, 8); g.fill(); g.fillStyle = '#ffd34a'; ell(g, 0, 0, 8, 8); g.fill(); g.fillStyle = '#b8860b'; g.font = `800 10px ${FONT}`; g.textAlign = 'center'; g.fillText('¢', 0, 3.5); break;
    case 'fire': g.fillStyle = '#9aa6b8'; g.fillRect(-2.5, -9, 5, 12); g.fillStyle = '#ff6a4a'; g.fillRect(-2.5, -9, 5, 3); g.fillStyle = '#56627a'; ell(g, 0, 5, 7, 5); g.fill(); break;
    case 'thrust': g.fillStyle = '#ff9a3a'; g.beginPath(); g.moveTo(-5, -2); g.quadraticCurveTo(0, 14, 5, -2); g.fill(); g.fillStyle = '#7d8796'; g.fillRect(-6, -9, 12, 8); break;
    case 'hold': crate(g, -7, -7, 14); break;
    case 'crew': g.fillStyle = '#ffcf9a'; ell(g, 0, -3, 5, 5); g.fill(); g.fillStyle = '#b8a6d8'; ell(g, 0, 7, 8, 5); g.fill(); break;
    case 'meteor': for (const [a, b, r] of [[-5, 3, 4], [3, -2, 3.2], [5, 6, 2.4]]) { g.fillStyle = '#9a8a7a'; ell(g, a, b, r, r); g.fill(); g.fillStyle = 'rgba(255,160,80,.6)'; g.fillRect(a - 1, b - r - 6, 2, 5); } break;
    case 'rock': g.fillStyle = '#7a6a5a'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = 8 + (i % 3) * 1.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.fillStyle = '#5a4a3a'; ell(g, -2, -2, 2.5, 2.5); g.fill(); ell(g, 3, 3, 2, 2); g.fill(); break;
    case 'planet': g.fillStyle = '#5ab87a'; ell(g, 0, 0, 9, 9); g.fill(); g.fillStyle = '#3a8a5a'; ell(g, -3, -2, 4, 2.5); g.fill(); ell(g, 3, 4, 3, 2); g.fill(); g.strokeStyle = '#ffd070'; g.lineWidth = 1.6; ell(g, 0, 0, 13, 3.5, -0.3); g.stroke(); break;
    case 'skull': g.fillStyle = '#f0e8e0'; ell(g, 0, -2, 8, 7.5); g.fill(); g.fillRect(-4.5, 3, 9, 5); g.fillStyle = '#1a1a24'; ell(g, -3, -2, 2.4, 2.6); g.fill(); ell(g, 3, -2, 2.4, 2.6); g.fill(); g.fillRect(-0.8, 3, 1.6, 4); break;
    case 'mask': g.fillStyle = '#2a2a3a'; g.beginPath(); g.moveTo(-11, -3); g.quadraticCurveTo(0, -9, 11, -3); g.quadraticCurveTo(10, 5, 4, 4); g.lineTo(0, 1); g.lineTo(-4, 4); g.quadraticCurveTo(-10, 5, -11, -3); g.fill(); g.fillStyle = '#fff'; ell(g, -5, -1, 2.2, 1.6); g.fill(); ell(g, 5, -1, 2.2, 1.6); g.fill(); break;
    case 'wreck': g.fillStyle = '#6a7484'; g.save(); g.rotate(-0.4); g.fillRect(-10, -4, 14, 8); g.fillRect(6, -4, 4, 8); g.restore(); g.fillStyle = '#ffb36b'; ell(g, -2, -1, 2, 2); g.fill(); break;
    case 'stars': g.fillStyle = '#fff'; for (const [a, b, r] of [[-5, -4, 2], [4, -1, 2.6], [-2, 5, 1.6], [7, 6, 1.4]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU, rr2 = i % 2 ? r * 0.4 : r * 1.6; g.lineTo(a + Math.cos(an) * rr2, b + Math.sin(an) * rr2); } g.fill(); } break;
    case 'star': g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4 : 9.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); break;
  }
  g.restore();
}
function star(x, y, s, on) { ctx.fillStyle = on ? '#ffd34a' : 'rgba(255,255,255,.18)'; if (on) { ctx.save(); ctx.shadowColor = '#ffb020'; ctx.shadowBlur = 10; } icon('star', x, y, s); if (on) ctx.restore(); }
let btns = [];
function button(x, y, w, h, label, col, fn, opts = {}) {
  ctx.save();
  if (opts.glow) { ctx.shadowColor = col; ctx.shadowBlur = 14 + 6 * Math.sin(clock * 5); }
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(col, 0.18)); g.addColorStop(1, shade(col, -0.14));
  ctx.fillStyle = opts.dim ? 'rgba(255,255,255,.1)' : g; rr(x, y, w, h, opts.r || 16); ctx.fill();
  ctx.restore();
  if (!opts.dim) { ctx.fillStyle = 'rgba(0,0,0,.2)'; rr(x, y + h - 4, w, 4, 2); ctx.fill(); }
  txt(label, x + w / 2, y + h / 2 + (opts.size || 18) * 0.36, opts.size || 18, opts.dim ? 'rgba(255,255,255,.45)' : opts.ink || '#0e1420', 800);
  btns.push({ x, y, w, h, fn });
}
let clock = 0, screen = 'dock', menu = null;

// ---------------------------------------------------------------- the dock: build your ship
let pickT = null, info = null, toastMsg = null;   // the part picked in the tray; the part tapped on the ship
function dockLay() {
  const top = safeTop() + 112, bot = H - safeBottom();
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
  const L = dockLay(), s = L.s, sh = save.ship, st = C.stats(sh);
  // top: credits, then the sector you'll fly
  const ty = safeTop() + 12;
  ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(62, ty, 130, 36, 18); ctx.fill(); icon('credits', 82, ty + 18, 1.05); txt(String(save.credits), 100, ty + 25, 18, '#fff', 800, 'left');
  ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(W - 104, ty, 92, 36, 18); ctx.fill(); star(W - 84, ty + 18, 0.95, true); txt(`${totalStars()}/${C.SECTORS * 3}`, W - 70, ty + 25, 15, '#fff', 800, 'left');
  const sy = ty + 46, sec = save.sector, goals = C.starGoals(sec);
  ctx.fillStyle = 'rgba(20,28,48,.8)'; rr(12, sy, W - 24, 52, 16); ctx.fill();
  const canL = sec > 1, canR = sec < Math.min(C.SECTORS, save.cleared + 1);
  button(16, sy + 6, 40, 40, '‹', '#9fb4d8', () => { save.sector--; persist(); Arcade.tone(500, 0.04, 'square', 0.04); }, { dim: !canL, size: 24, r: 12 });
  button(W - 56, sy + 6, 40, 40, '›', '#9fb4d8', () => { save.sector++; persist(); Arcade.tone(560, 0.04, 'square', 0.04); }, { dim: !canR, size: 24, r: 12 });
  if (!canL) btns.pop(); if (!canR) btns.pop();
  txt(`SECTOR ${sec} · ${C.SECTOR_NAMES[sec - 1].toUpperCase()}`, W / 2, sy + 22, 14, '#fff', 800);
  for (let i = 0; i < 3; i++) star(W / 2 - 58 + i * 15, sy + 38, 0.6, i < (save.stars[sec] || 0));
  txt(`quota ${goals[0]}${save.best[sec] ? ` · best ${save.best[sec]}` : ''}`, W / 2 - 30, sy + 43, 12, '#b8c8e8', 700, 'left');
  // the grid
  const placing = pickT && unlocked(pickT);
  for (let y = 0; y < C.GH; y++) for (let x = 0; x < C.GW; x++) {
    if (sh[y][x]) continue;
    const px = L.ox + x * s, py = L.oy + y * s, ok = placing && !C.placeProblem(sh, x, y, pickT);
    ctx.strokeStyle = ok ? `rgba(125,255,170,${0.55 + 0.3 * Math.sin(clock * 5)})` : 'rgba(140,170,220,.13)'; ctx.lineWidth = ok ? 2 : 1;
    ctx.setLineDash(ok ? [] : [4, 4]); rr(px + 3, py + 3, s - 6, s - 6, s * 0.14); ctx.stroke(); ctx.setLineDash([]);
    if (ok) { ctx.fillStyle = 'rgba(125,255,170,.08)'; rr(px + 3, py + 3, s - 6, s - 6, s * 0.14); ctx.fill(); }
  }
  // shields: show what they cover
  C.each(sh, (c, x, y) => { if (c.t === 'shield') { ctx.fillStyle = 'rgba(120,230,255,.07)'; rr(L.ox + (x - 1) * s, L.oy + (y - 1) * s, s * 3, s * 3, s * 0.3); ctx.fill(); } });
  drawShip(ctx, sh, L.ox, L.oy, s, { t: clock, flame: 0.35 });
  if (info) { ctx.strokeStyle = '#ffe07a'; ctx.lineWidth = 3; rr(L.ox + info.x * s + 1, L.oy + info.y * s + 1, s - 2, s - 2, s * 0.16); ctx.stroke(); }
  for (const b of bolts) { b.t += dt; const k = b.t / 0.35, px = L.ox + (b.x + 0.5) * s, py = L.oy + (b.y + 0.5) * s; ctx.strokeStyle = `rgba(255,240,180,${1 - k})`; ctx.lineWidth = 3; ell(ctx, px, py, s * (0.4 + k * 0.5), s * (0.4 + k * 0.5)); ctx.stroke(); }
  bolts = bolts.filter((b) => b.t < 0.35);
  // stats
  const items = [['fire', st.fire, 'firepower'], ['thrust', st.thrust, 'thrust'], ['hold', st.hold, 'hold'], ['crew', st.crew, 'crew']].filter((it, i) => i < 2 || it[1] > 0 || i === 2);
  const iw = (W - 24) / items.length;
  items.forEach(([k, n, lab], i) => {
    ctx.font = `800 17px ${FONT}`; const nw = ctx.measureText(String(n)).width; ctx.font = `700 11px ${FONT}`; const lw = ctx.measureText(lab).width;
    const w = 22 + nw + 5 + lw, x = 12 + i * iw + iw / 2 - w / 2;
    icon(k, x + 8, L.statY + 12, 0.9); txt(String(n), x + 22, L.statY + 18, 17, '#fff', 800, 'left'); txt(lab, x + 27 + nw, L.statY + 17, 11, '#9fb0d0', 700, 'left');
  });
  // info panel: what's picked or tapped
  ctx.fillStyle = 'rgba(14,20,36,.85)'; rr(12, L.infoY, W - 24, 66, 14); ctx.fill();
  const showT = info ? sh[info.y] && sh[info.y][info.x] && sh[info.y][info.x].t : pickT;
  if (showT) {
    const P = C.PARTS[showT];
    txt(P.name, 24, L.infoY + 22, 15, '#fff', 800, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(12, L.infoY, W - 24 - (info ? 96 : 0), 66); ctx.clip();
    wrap(P.desc, 24, L.infoY + 40, W - 60 - (info ? 96 : 0), 12, '#c8d4ec', 15, 'left'); ctx.restore();
    if (info && showT !== 'cockpit') button(W - 106, L.infoY + 13, 84, 40, `SELL ${P.cost}`, '#ffb36b', () => sell(info.x, info.y), { size: 14, r: 12 });
  } else if (st.parts === 1) {
    txt('Pick a part below, then tap a glowing slot', W / 2, L.infoY + 30, 14, '#fff', 800);
    txt('Cargo bays carry crates to sell. Cannons fight.', W / 2, L.infoY + 50, 12, '#c8d4ec', 600);
  } else {
    txt('Tap a part on your ship to sell it back', W / 2, L.infoY + 30, 13, '#c8d4ec', 700);
    txt('Full price back. Parts that break off in flight are gone.', W / 2, L.infoY + 49, 11.5, '#9fb0d0', 600);
  }
  // the tray of parts
  const n = C.SHOP.length, tw = (W - 24) / n;
  C.SHOP.forEach((t, i) => {
    const x = 12 + i * tw, y = L.trayY, on = pickT === t, open = unlocked(t), afford = save.credits >= C.PARTS[t].cost;
    ctx.fillStyle = on ? 'rgba(255,224,122,.25)' : 'rgba(14,20,36,.85)'; rr(x + 2, y, tw - 4, 72, 12); ctx.fill();
    if (on) { ctx.strokeStyle = '#ffe07a'; ctx.lineWidth = 2.5; rr(x + 2, y, tw - 4, 72, 12); ctx.stroke(); }
    const ps = Math.min(36, tw - 14);
    if (open) {
      ctx.globalAlpha = afford ? 1 : 0.4; drawPart(ctx, { t, hp: C.PARTS[t].hp }, x + tw / 2 - ps / 2, y + 10, ps, { t: clock }); ctx.globalAlpha = 1;
      icon('credits', x + tw / 2 - 11, y + 60, 0.55); txt(String(C.PARTS[t].cost), x + tw / 2 - 4, y + 64.5, 12, afford ? '#ffe9a0' : '#ff8a7a', 800, 'left');
    } else {
      txt('🔒', x + tw / 2, y + 34, 16, '#fff', 800); txt(`S${C.PARTS[t].unlock}`, x + tw / 2, y + 60, 11, '#9fb0d0', 800);
    }
    btns.push({ x, y, w: tw, h: 72, fn: () => {
      if (!open) { say(`${C.PARTS[t].name}s unlock at sector ${C.PARTS[t].unlock}`); Arcade.buzz('nope'); return; }
      pickT = pickT === t ? null : t; info = null; Arcade.tone(600, 0.04, 'triangle', 0.05);
    } });
  });
  // launch
  button(12, L.launchY, W - 24, 58, `🚀 LAUNCH TO SECTOR ${sec}`, '#7dffb0', launch, { glow: st.hold > 0, size: 19 });
  if (toastMsg) {
    toastMsg.t += dt; const k = toastMsg.t; if (k > 2.2) toastMsg = null;
    else { ctx.globalAlpha = Math.min(1, (2.2 - k) * 3); ctx.font = `800 14px ${FONT}`; const w = ctx.measureText(toastMsg.s).width + 30; ctx.fillStyle = 'rgba(10,12,24,.92)'; rr(W / 2 - w / 2, L.statY - 46, w, 34, 17); ctx.fill(); txt(toastMsg.s, W / 2, L.statY - 24, 14, toastMsg.col); ctx.globalAlpha = 1; }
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
  ctx.save(); ctx.translate(x, y);
  const pir = kind === 'pirates', body = pir ? '#8a2a2a' : '#2a2a3a', trim = pir ? '#ff5a4a' : '#a07aff';
  ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(0, s * 0.7); ctx.lineTo(-s * 0.9, -s * 0.2); ctx.lineTo(-s * 0.5, -s * 0.5); ctx.lineTo(s * 0.5, -s * 0.5); ctx.lineTo(s * 0.9, -s * 0.2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = trim; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = trim; ell(ctx, 0, 0, s * 0.2, s * 0.16); ctx.fill();
  ctx.fillStyle = '#ffe07a'; ell(ctx, 0, -s * 0.02, s * 0.08, s * 0.05); ctx.fill();
  ctx.fillStyle = 'rgba(255,140,60,.8)'; for (const sx of [-0.45, 0.45]) { ell(ctx, s * sx, -s * 0.55 - Math.abs(Math.sin(t * 20)) * 6, 5, 9); ctx.fill(); }
  if (pir) icon('skull', 0, -s * 0.28, 0.9); else icon('mask', 0, -s * 0.28, 0.9);
  ctx.restore();
}
function drawScene(L) {
  const sc = V.scene; if (!sc) return;
  const t = sc.t, k = ease(t / 0.8), e = sc.e;
  if (sc.kind === 'planet') {
    const r = Math.min(W * 0.32, 130), x = W + r * 0.25 - k * r * 0.9, y = L.oy + L.s * 2;
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); g.addColorStop(0, '#8ae0a0'); g.addColorStop(1, '#2a6a4a');
    ctx.fillStyle = g; ell(ctx, x, y, r, r); ctx.fill();
    ctx.fillStyle = 'rgba(40,90,60,.6)'; ell(ctx, x - r * 0.2, y + r * 0.1, r * 0.35, r * 0.18); ctx.fill(); ell(ctx, x + r * 0.3, y - r * 0.4, r * 0.25, r * 0.12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,140,.6)'; ctx.lineWidth = 4; ell(ctx, x, y, r * 1.35, r * 0.3, -0.3); ctx.stroke();
    for (const f of V.flying) { const q = ease(f.t / 0.5), fx = mix(x - r * 0.6, W / 2, q), fy = mix(y, L.oy + L.s * 3.5, q) - Math.sin(q * Math.PI) * 50; crate(ctx, fx - 9, fy - 9, 18); }
  }
  if (sc.kind === 'pirates' || sc.kind === 'smugglers') {
    const s = 34, x = W / 2, y = mix(-80, L.top - 4, k) + Math.sin(t * 2) * 3;
    const op = V.cur && V.cur.t === 'outrun' ? V.cur : null, away = op ? ease(V.t / 1.2) : 0;
    if (!V.enemyBoom || V.enemyBoom < 0.15) drawEnemy(sc.kind, x, y - away * 200, s * (1 - away * 0.6), t);
    if (V.enemyBoom && !V.done.eb) { V.done.eb = 1; boom(x, y, ['#ffd070', '#ff6a3a', '#fff', '#8a2a2a'], 40, 240, 4); }
    for (const b of V.beams) { const [gx, gy] = b.from.split(',').map(Number), c = cellC(gx, gy); ctx.strokeStyle = `rgba(255,230,140,${1 - b.t / 0.25})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(c.x, c.y - L.s * 0.6); ctx.lineTo(x + rand(-20, 20), y); ctx.stroke(); }
    const f = V.cur && V.cur.t === 'fight' ? V.cur : null;
    if (f && V.t > 0.2) {
      const py = msgY() - 20, a = Math.min(1, (V.t - 0.2) * 4);
      ctx.globalAlpha = a; ctx.fillStyle = 'rgba(10,14,28,.9)'; rr(W / 2 - 120, py - 26, 240, 40, 20); ctx.fill();
      icon('fire', W / 2 - 92, py - 6, 1); txt(String(f.fire), W / 2 - 74, py + 1, 20, '#fff', 800, 'left');
      txt('vs', W / 2, py, 14, '#9fb0d0', 700); txt(String(f.power), W / 2 + 64, py + 1, 20, '#ff8a7a', 800, 'right'); icon(sc.kind === 'pirates' ? 'skull' : 'mask', W / 2 + 86, py - 6, 1);
      if (V.t > 1.0) txt(f.out === 'win' ? 'YOU WIN!' : f.out === 'draw' ? 'A DRAW: THEY LEAVE' : 'THEY WIN...', W / 2, py + 34, 18, f.out === 'win' ? '#9fffb0' : f.out === 'draw' ? '#ffe07a' : '#ff8a7a');
      ctx.globalAlpha = 1;
    }
    if (op && V.t > 0.3) txt('OUTRAN THEM!', W / 2, msgY(), 20, '#9fe0ff');
  }
  if (sc.kind === 'derelict') {
    const x = mix(-90, W * 0.18, k), y = L.oy + L.s * 1.5;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.4 + t * 0.05);
    ctx.fillStyle = '#5a6474'; ctx.fillRect(-50, -18, 70, 36); ctx.fillRect(20, -10, 26, 20); ctx.fillStyle = '#3a4250'; ctx.fillRect(-20, -18, 6, 36); ctx.fillRect(0, -18, 6, 36);
    ctx.fillStyle = '#1a1e28'; ctx.beginPath(); ctx.moveTo(-50, -18); ctx.lineTo(-38, 0); ctx.lineTo(-50, 18); ctx.fill();
    ctx.fillStyle = `rgba(255,180,100,${0.5 + 0.5 * Math.sin(t * 6)})`; ell(ctx, 30, 0, 4, 4); ctx.fill();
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
    ctx.fillStyle = 'rgba(10,12,24,.85)'; ell(ctx, ax, ay, 17, 17); ctx.fill(); ctx.strokeStyle = laser ? '#ff5a8a' : '#ffb36b'; ctx.lineWidth = 2; ell(ctx, ax, ay, 17, 17); ctx.stroke();
    if (laser) { ctx.fillStyle = op.shot.kind === 'heavy' ? '#ff5aff' : '#ff5a8a'; rr(ax - (op.shot.from === 'top' ? 2.5 : 9), ay - (op.shot.from === 'top' ? 9 : 2.5), op.shot.from === 'top' ? 5 : 18, op.shot.from === 'top' ? 18 : 5, 2); ctx.fill(); }
    else icon(big ? 'rock' : 'meteor', ax, ay, big ? 1.1 : 0.9);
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
    ctx.save(); ctx.translate(x, y); ctx.rotate(k * 6); ctx.fillStyle = big ? '#8a7866' : '#a89888'; ctx.beginPath();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, rr2 = r * (0.85 + ((i * 7) % 3) * 0.1); ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } ctx.fill();
    ctx.fillStyle = 'rgba(60,40,30,.5)'; ell(ctx, -r * 0.25, -r * 0.2, r * 0.25, r * 0.25); ctx.fill(); ctx.restore();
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
  // top: the route and what you're carrying
  const ty = safeTop() + 12, n = run.v.forks.length;
  const rx0 = 70, rx1 = W - 24;
  ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(rx0, ty + 18); ctx.lineTo(rx1, ty + 18); ctx.stroke();
  for (let i = 0; i <= n; i++) {
    const x = mix(rx0, rx1, i / n), done = i < run.leg || (i === run.leg && V.stage === 'event');
    if (i === n) { ctx.fillStyle = run.done ? '#9fffb0' : 'rgba(255,255,255,.4)'; ctx.fillRect(x - 1, ty + 4, 2, 16); ctx.beginPath(); ctx.moveTo(x + 1, ty + 4); ctx.lineTo(x + 13, ty + 8); ctx.lineTo(x + 1, ty + 12); ctx.fill(); continue; }
    ctx.fillStyle = done ? '#7dffb0' : 'rgba(255,255,255,.25)'; ell(ctx, x, ty + 18, i === run.leg ? 7 : 5, i === run.leg ? 7 : 5); ctx.fill();
  }
  const sx = mix(rx0, rx1, Math.min(n, run.leg - (V.stage === 'event' ? 1 - Math.min(1, V.cur ? 0.5 : 1) : 0)) / n);
  ctx.save(); ctx.translate(sx, ty + 18); ctx.fillStyle = '#ffe07a'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 6); ctx.lineTo(-6, 6); ctx.fill(); ctx.restore();
  const iy = ty + 52, st = C.stats(V.disp), goal = C.starGoals(run.s)[0], worth = V.earned + run.crates.slice(0, V.crates).reduce((a, b) => a + b, 0);
  ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(12, iy - 16, W - 24, 32, 16); ctx.fill();
  icon('credits', 30, iy, 0.85); txt(`${V.earned}`, 42, iy + 6, 15, '#ffe9a0', 800, 'left');
  icon('hold', 98, iy, 0.75); txt(`${V.crates}/${st.hold}`, 110, iy + 6, 15, '#fff', 800, 'left');
  if (C.count(V.disp, 'cabin') || V.crew) { icon('crew', 168, iy, 0.8); txt(`${V.crew}`, 180, iy + 6, 15, '#fff', 800, 'left'); }
  txt(`worth ${worth} / quota ${goal}`, W - 24, iy + 5, 12, worth >= goal ? '#9fffb0' : '#b8c8e8', 700, 'right');
  if (V.stage === 'fork') drawCards(L);
  else if (V.stage === 'event' && V.cur && V.cur.t !== 'outro' && clock % 1 < 0.6 && !V.fast) txt('tap to speed up', W / 2, H - safeBottom() - 24, 12, 'rgba(255,255,255,.45)', 700);
  if (V.banner) {
    const b = V.banner, k = b.t / b.life, a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1, y = L.top + 40;
    ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, y - 30, W, b.sub ? 58 : 44);
    txt(b.s, W / 2, y, 26, b.col || '#fff'); if (b.sub) txt(b.sub, W / 2, y + 21, 13, '#d8e0f0', 700); ctx.globalAlpha = 1;
  }
  if (V.stage === 'end') drawEnd(L);
}
function drawCards(L) {
  const run = V.run, pair = run.v.forks[run.leg], k = ease(V.cardT / 0.35), cw = (W - 36) / 2, ch = 168, y = L.cardsY + 14 + (1 - k) * 200;
  txt(run.leg === 0 ? 'Choose your route' : `Leg ${run.leg + 1} of ${run.v.forks.length}: choose`, 18, y - 12, 13, '#fff', 800, 'left');
  if (run.leg > 0) {
    const keep = V.earned + run.crates.reduce((a, b) => a + b, 0);
    ctx.font = `800 12px ${FONT}`; const label = `↩ Turn back (+${keep})`, w = ctx.measureText(label).width + 20;
    ctx.fillStyle = 'rgba(255,255,255,.1)'; rr(W - 12 - w, y - 30, w, 26, 13); ctx.fill(); txt(label, W - 12 - w / 2, y - 12.5, 12, '#c8d4ec', 800);
    if (V.cardT > 0.45) btns.push({ x: W - 12 - w, y: y - 34, w, h: 34, fn: turnBack });
  }
  pair.forEach((e, i) => {
    const x = 12 + i * (cw + 12), E = C.EVENTS[e.kind], lines = cardLines(e);
    const bad = e.kind === 'meteors' || e.kind === 'belt';
    ctx.fillStyle = 'rgba(16,22,40,.94)'; rr(x, y, cw, ch, 18); ctx.fill();
    ctx.strokeStyle = bad ? 'rgba(255,140,110,.5)' : 'rgba(140,200,255,.35)'; ctx.lineWidth = 2; rr(x, y, cw, ch, 18); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.06)'; ell(ctx, x + 32, y + 32, 22, 22); ctx.fill();
    icon(E.icon, x + 32, y + 32, 1.5);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, cw, ch); ctx.clip();
    wrap(E.name, x + 62, y + 28, cw - 70, 14.5, '#fff', 16, 'left', 800);
    let ly = y + 70;
    for (const [s, col] of lines) { ly += wrap(s, x + 12, ly, cw - 24, 12, col, 15, 'left', 700) * 15 + 4; }
    ctx.restore();
    txt('TAP TO GO', x + cw / 2, y + ch - 12, 11, 'rgba(255,255,255,.4)', 800);
    if (V.cardT > 0.45) btns.push({ x, y, w: cw, h: ch, fn: () => choose(i) });
  });
}
function drawEnd(L) {
  const r = V.res, k = ease(V.resT / 0.4), pw = Math.min(360, W - 28), px = W / 2 - pw / 2;
  ctx.fillStyle = `rgba(4,6,14,${0.7 * k})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k;
  let y = safeTop() + 90;
  const title = r.dead ? 'TOWED HOME' : !r.full ? 'TURNED BACK' : r.cleared ? 'DELIVERED!' : 'ARRIVED', col = r.dead ? '#ff8a7a' : r.cleared ? '#9fffb0' : '#ffe07a';
  txt(title, W / 2, y, 34, col); y += 24;
  txt(r.dead ? 'Your cockpit broke. Everything you carried is lost.' : !r.full ? 'You keep what you earned, but the contract needs the full trip.' : r.cleared ? `Sector ${V.run.s} contract complete` : 'Short of the quota. Build more cargo and try again!', W / 2, y, 12.5, '#d8e0f0', 700);
  y += 22;
  if (r.full && !r.dead) { for (let i = 0; i < 3; i++) { const sk = ease((V.resT - 0.4 - i * 0.25) / 0.25); star(W / 2 + (i - 1) * 46, y + 22 - (i === 1 ? 6 : 0), 1.9 * (sk > 0 ? 1 + 0.3 * (1 - sk) : 1), sk > 0.5 && i < r.stars); } y += 54; }
  ctx.fillStyle = 'rgba(20,28,48,.92)'; rr(px, y, pw, 172, 16); ctx.fill();
  const row = (label, n, yy, c = '#fff') => { txt(label, px + 16, yy, 14, '#c8d4ec', 700, 'left'); txt(String(n), px + pw - 16, yy, 15, c, 800, 'right'); };
  row('Bounties, salvage, speed', r.earned, y + 28); row(`Crates sold`, r.crates, y + 54); row('Arrival bonus', r.bonus, y + 80);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(px + 14, y + 94, pw - 28, 1.5);
  row('TOTAL', '+' + r.total, y + 120, '#ffe07a');
  // the quota bar with the star marks
  const g = r.goals || C.starGoals(V.run.s), bx = px + 16, bw = pw - 32, by = y + 140, top = g[2] * 1.08, kk = clamp(ease((V.resT - 0.3) / 1) * r.total / top, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(bx, by, bw, 10, 5); ctx.fill(); ctx.fillStyle = '#ffd34a'; rr(bx, by, bw * kk, 10, 5); ctx.fill();
  g.forEach((v, i) => { const x = bx + (bw * v) / top; ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, by - 3, 2, 16); txt(String(v), x, by + 26, 10, '#9fb0d0', 700); });
  y += 186;
  if (r.lost) { txt(`${r.lost} part${r.lost > 1 ? 's' : ''} lost on the way`, W / 2, y + 6, 13, '#ffb0a0', 700); y += 20; }
  if (r.first && V.run.s < C.SECTORS) { const nu = C.SHOP.filter((t) => C.PARTS[t].unlock === V.run.s + 1); txt(`Sector ${V.run.s + 1} unlocked${nu.length ? ` · new part: ${nu.map((t) => C.PARTS[t].name).join(', ')}` : ''}`, W / 2, y + 8, 13, '#9fe0ff', 800); y += 22; }
  if (V.resT > 0.8) button(px, Math.max(y + 14, H - safeBottom() - 90), pw, 58, 'BACK TO DOCK', '#7dffb0', toDock, { size: 19 });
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
