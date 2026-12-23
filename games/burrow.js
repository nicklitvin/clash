// Burrow Brigade: a turn-based party RPG for one thumb. Three woodland heroes (a hedgehog knight, a fox
// trickster and a rabbit healer) take back the meadow from the Gnawband, a gang of rats and weasels.
// Tap an enemy to attack with the glowing hero, tap a friend to use your support move, and fill the
// Spirit meter for a special. Win stars, spin the loot wheel, level up and forge better gear.
// The rules live in burrow-core.js; this file draws everything and handles the screens.
'use strict';
Arcade.enter('burrow');
const C = window.BurrowCore;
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
const SAVE_KEY = 'burrow-save-v1';
function fresh() {
  const h = {};
  for (const k of C.ORDER) h[k] = { lv: 1, xp: 0, weapon: 0, armor: 0 };
  return { coins: 0, wood: 0, iron: 0, gem: 0, cleared: 0, stars: {}, h, seen: {}, battles: 0, wins: 0 };
}
let save = (() => { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.h) return Object.assign(fresh(), s); } catch (e) { /* new game */ } return fresh(); })();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
// heroes who join later start at the party's level, so they're never dead weight
function catchUp() {
  const lead = save.h.bramble;
  for (const k of C.partyAt(save.cleared + 1)) {
    const h = save.h[k];
    if (h.lv < lead.lv && !h.joined) { h.lv = lead.lv; h.xp = 0; h.weapon = Math.max(h.weapon, lead.weapon - 1); h.armor = Math.max(h.armor, lead.armor - 1); }
    h.joined = true;
  }
}
const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- canvas
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  bgCache = {};
}
window.addEventListener('resize', resize);
function txt(s, x, y, size, col, weight = 800, align = 'center', g = ctx) {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align;
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(s, x, y + 1.5);
  g.fillStyle = col; g.fillText(s, x, y);
}
function rr(x, y, w, h, r, g = ctx) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); }
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (c) => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------------------------------------------------------------- the cast
// Every critter is drawn facing right with its feet at (0, 0), about 60 units tall, then scaled and
// mirrored as needed. `t` is time for the idle bob; `pose` has hit (0..1) and act (0..1) flashes.
function critter(g, s, t, pose = {}) {
  const bob = Math.sin(t * 2.6 + (s.ph || 0)) * 1.3, sq = 1 + Math.sin(t * 2.6 + (s.ph || 0)) * 0.025;
  g.save(); g.translate(0, bob);
  // shadow
  g.fillStyle = 'rgba(0,0,0,.25)'; ell(g, 0, -bob + 1, s.w * 0.62, 5); g.fill();
  g.scale(1 / sq, sq);
  const bw = s.w, bh = s.h, by = -bh * 0.5 - 6;
  // tail behind
  if (s.tail === 'thin') {
    g.strokeStyle = s.tailCol || '#e8a4b0'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
    g.moveTo(-bw * 0.45, by + bh * 0.25); g.bezierCurveTo(-bw * 1.1, by + bh * 0.4, -bw * 1.0, by - bh * 0.5 + Math.sin(t * 3) * 3, -bw * 0.7, by - bh * 0.6); g.stroke();
  } else if (s.tail === 'bushy') {
    g.save(); g.translate(-bw * 0.42, by + bh * 0.15); g.rotate(-0.7 + Math.sin(t * 2.2) * 0.12);
    g.fillStyle = s.col; ell(g, -14, -4, 20, 10); g.fill();
    g.fillStyle = s.tip || '#fff'; ell(g, -29, -5, 8, 7); g.fill(); g.restore();
  } else if (s.tail === 'puff') { g.fillStyle = s.belly; ell(g, -bw * 0.48, by + bh * 0.2, 7, 7); g.fill(); }
  // hedgehog spines
  if (s.spines) {
    g.fillStyle = s.spines;
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.62 + i * 0.075), r1 = bw * 0.48, r2 = bw * 0.72;
      const x0 = Math.cos(a) * r1, y0 = by + Math.sin(a) * bh * -0.55;
      g.beginPath(); g.moveTo(x0 - 5, y0); g.lineTo(Math.cos(a - 0.08) * r2, by + Math.sin(a - 0.08) * -bh * 0.82); g.lineTo(x0 + 5, y0 + 3); g.fill();
    }
  }
  // feet
  g.fillStyle = shade(s.col, -0.3);
  ell(g, -bw * 0.2, -3, 7, 4); g.fill(); ell(g, bw * 0.22, -3, 7, 4); g.fill();
  // back hand / item behind the body
  if (s.back) s.back(g, by, bw, bh, t, pose);
  // body
  const grd = g.createLinearGradient(0, by - bh / 2, 0, by + bh / 2);
  grd.addColorStop(0, shade(s.col, 0.12)); grd.addColorStop(1, shade(s.col, -0.18));
  g.fillStyle = grd; ell(g, 0, by, bw / 2, bh / 2); g.fill();
  g.fillStyle = s.belly; ell(g, bw * 0.12, by + bh * 0.1, bw * 0.3, bh * 0.34); g.fill();
  if (s.cloth) s.cloth(g, by, bw, bh, t);
  // head
  const hx = bw * (s.headX || 0.28), hy = by - bh * 0.42 - (s.neck || 0), hr = s.head || 14;
  if (s.ears === 'round') { for (const dx of [-hr * 0.55, hr * 0.35]) { g.fillStyle = s.col; ell(g, hx + dx, hy - hr * 0.8, hr * 0.48, hr * 0.48); g.fill(); g.fillStyle = s.earIn || '#f2a6b4'; ell(g, hx + dx, hy - hr * 0.8, hr * 0.28, hr * 0.28); g.fill(); } }
  if (s.ears === 'pointy') { for (const dx of [-hr * 0.55, hr * 0.3]) { g.fillStyle = s.col; g.beginPath(); g.moveTo(hx + dx - hr * 0.35, hy - hr * 0.5); g.lineTo(hx + dx + hr * 0.05, hy - hr * 1.55); g.lineTo(hx + dx + hr * 0.4, hy - hr * 0.45); g.fill(); g.fillStyle = s.earIn || '#3a2418'; g.beginPath(); g.moveTo(hx + dx - hr * 0.1, hy - hr * 1.0); g.lineTo(hx + dx + hr * 0.05, hy - hr * 1.5); g.lineTo(hx + dx + hr * 0.2, hy - hr * 1.0); g.fill(); } }
  if (s.ears === 'long') { const wig = Math.sin(t * 1.7) * 0.06; for (const [dx, r0] of [[-hr * 0.45, -0.18], [hr * 0.2, 0.08]]) { g.save(); g.translate(hx + dx, hy - hr * 0.6); g.rotate(r0 + wig); g.fillStyle = s.col; ell(g, 0, -hr * 1.05, hr * 0.32, hr * 1.05); g.fill(); g.fillStyle = s.earIn || '#f5b5c4'; ell(g, 0, -hr * 1.0, hr * 0.16, hr * 0.8); g.fill(); g.restore(); } }
  if (s.ears === 'small') { g.fillStyle = s.col; ell(g, hx - hr * 0.4, hy - hr * 0.85, hr * 0.3, hr * 0.3); g.fill(); }
  g.fillStyle = s.headCol || s.col; ell(g, hx, hy, hr, hr * 0.92); g.fill();
  // snout
  const sl = s.snout || 0.7;
  g.fillStyle = s.muzzle || s.belly; g.beginPath(); g.moveTo(hx + hr * 0.2, hy - hr * 0.35); g.quadraticCurveTo(hx + hr * (0.6 + sl), hy - hr * 0.05, hx + hr * (0.75 + sl), hy + hr * 0.15);
  g.quadraticCurveTo(hx + hr * 0.6, hy + hr * 0.75, hx + hr * 0.05, hy + hr * 0.5); g.fill();
  g.fillStyle = s.nose || '#1d1416'; ell(g, hx + hr * (0.74 + sl), hy + hr * 0.12, hr * 0.15, hr * 0.13); g.fill();
  if (s.whiskers) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.8; g.beginPath(); for (const dy of [-2, 2]) { g.moveTo(hx + hr * (0.5 + sl), hy + hr * 0.2); g.lineTo(hx + hr * (1.1 + sl), hy + hr * 0.2 + dy * 2); } g.stroke(); }
  // eye
  const blink = (Math.sin(t * 0.9 + (s.ph || 0) * 3) > 0.985) ? 0.15 : 1;
  g.fillStyle = s.eye || '#1d1416'; ell(g, hx + hr * 0.3, hy - hr * 0.2, hr * 0.15, hr * 0.19 * blink); g.fill();
  if (blink > 0.5) { g.fillStyle = '#fff'; ell(g, hx + hr * 0.34, hy - hr * 0.27, hr * 0.06, hr * 0.06); g.fill(); }
  if (s.brow) { g.strokeStyle = '#1d1416'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx + hr * 0.05, hy - hr * 0.5); g.lineTo(hx + hr * 0.5, hy - hr * 0.35); g.stroke(); }
  if (s.cheek) { g.fillStyle = 'rgba(255,120,140,.35)'; ell(g, hx + hr * 0.15, hy + hr * 0.25, hr * 0.2, hr * 0.13); g.fill(); }
  if (s.hat) s.hat(g, hx, hy, hr, t);
  // front hand / weapon
  if (s.front) s.front(g, by, bw, bh, t, pose);
  g.restore();
}
const blade = (g, x, y, len, ang, col = '#dfe6f0') => {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.fillStyle = '#6b4424'; g.fillRect(-2, -1, 7, 4);
  g.fillStyle = '#c9a14a'; g.fillRect(4, -3.5, 2.5, 9);
  g.fillStyle = col; g.beginPath(); g.moveTo(6.5, -1.8); g.lineTo(6.5 + len, 0.5); g.lineTo(6.5, 3); g.fill();
  g.restore();
};
const swing = (pose) => (pose.act || 0) * 1.3;
const CAST = {
  bramble: { w: 46, h: 40, col: '#a86b3c', belly: '#f2d6a8', spines: '#5c3a22', ears: 'small', head: 14, headX: 0.32, snout: 0.55, cheek: true, tail: null,
    cloth: (g, by, bw, bh) => { g.fillStyle = '#c63d3d'; g.beginPath(); g.moveTo(-bw * 0.05, by - bh * 0.42); g.quadraticCurveTo(bw * 0.25, by - bh * 0.22, bw * 0.5, by - bh * 0.38); g.lineTo(bw * 0.42, by - bh * 0.2); g.quadraticCurveTo(bw * 0.2, by - bh * 0.05, -bw * 0.05, by - bh * 0.25); g.fill(); },
    front: (g, by, bw, bh, t, pose) => {
      blade(g, bw * 0.38, by + 2, 26, -0.9 + swing(pose) + Math.sin(t * 2.6) * 0.04);
      g.fillStyle = '#7a8aa0'; ell(g, bw * 0.12, by + 6, 10, 12); g.fill(); g.fillStyle = '#c9a14a'; ell(g, bw * 0.12, by + 6, 4, 5); g.fill();
    } },
  juniper: { w: 38, h: 40, col: '#e8762e', belly: '#fff3e6', ears: 'pointy', head: 14, headX: 0.3, snout: 0.85, whiskers: true, tail: 'bushy', tip: '#fff6ea', earIn: '#3a2418', neck: 2,
    cloth: (g, by, bw, bh) => { g.fillStyle = '#2f8f86'; g.beginPath(); g.moveTo(-bw * 0.3, by - bh * 0.4); g.quadraticCurveTo(bw * 0.15, by - bh * 0.15, bw * 0.45, by - bh * 0.38); g.lineTo(bw * 0.38, by - bh * 0.18); g.quadraticCurveTo(0, by, -bw * 0.32, by - bh * 0.22); g.fill(); },
    back: (g, by, bw, bh, t, pose) => blade(g, -bw * 0.2, by + 4, 14, -1.9 + swing(pose) * 0.7, '#c8d2e0'),
    front: (g, by, bw, bh, t, pose) => blade(g, bw * 0.34, by + 4, 16, -0.5 + swing(pose), '#e8eef6') },
  clover: { w: 40, h: 40, col: '#eef0f4', belly: '#ffffff', ears: 'long', head: 14, headX: 0.25, snout: 0.35, nose: '#ff8fa8', tail: 'puff', cheek: true,
    cloth: (g, by, bw, bh, t) => { g.fillStyle = '#4fa35a'; g.beginPath(); g.moveTo(-bw * 0.5, by - bh * 0.25); g.quadraticCurveTo(-bw * 0.6, by + bh * 0.4, -bw * 0.2, by + bh * 0.45); g.lineTo(0, by - bh * 0.35); g.fill(); },
    front: (g, by, bw, bh, t, pose) => {
      const a = -0.15 + swing(pose) * 0.6;
      g.save(); g.translate(bw * 0.52, by + 10); g.rotate(a);
      g.fillStyle = '#7a5130'; g.fillRect(-1.6, -44, 3.2, 52);
      g.fillStyle = '#6fd46a'; ell(g, -5, -44, 6, 3.2, -0.6); g.fill(); ell(g, 5, -46, 6, 3.2, 0.6); g.fill();
      g.fillStyle = '#ffd1ec'; ell(g, 0, -49, 4, 4); g.fill(); g.fillStyle = '#ffe066'; ell(g, 0, -49, 1.8, 1.8); g.fill();
      g.restore();
    } },
  scrapper: { w: 40, h: 34, col: '#8a8f99', belly: '#c9ccd3', ears: 'round', head: 13, snout: 1.0, whiskers: true, tail: 'thin', brow: true, eye: '#c22',
    cloth: (g, by, bw, bh) => { g.fillStyle = '#b8322e'; g.fillRect(-bw * 0.2, by - bh * 0.45, bw * 0.55, 5); },
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.35, by + 4); g.rotate(-1.1 + swing(pose)); g.fillStyle = '#7a5130'; g.fillRect(0, -2.5, 26, 5); g.fillStyle = '#5c3a22'; ell(g, 26, 0, 5, 4.5); g.fill(); g.restore(); } },
  slinger: { w: 44, h: 28, col: '#b98a55', belly: '#f0dcc0', ears: 'small', head: 12, snout: 0.7, whiskers: true, tail: 'bushy', tip: '#6a4a2a', brow: true, neck: 4,
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.4, by - 2); g.rotate(-0.4 + swing(pose) * 0.4); g.strokeStyle = '#6b4424'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 8); g.lineTo(0, -2); g.lineTo(-5, -10); g.moveTo(0, -2); g.lineTo(5, -10); g.stroke(); g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(-5, -10); g.lineTo(-2, -4); g.lineTo(5, -10); g.stroke(); g.restore(); } },
  shieldrat: { w: 42, h: 36, col: '#7c818c', belly: '#c3c6cd', ears: 'round', head: 13, snout: 0.9, whiskers: true, tail: 'thin', brow: true, eye: '#c22',
    hat: (g, hx, hy, hr) => { g.fillStyle = '#8d97a6'; g.beginPath(); g.arc(hx - 1, hy - hr * 0.2, hr * 1.02, Math.PI, 0); g.fill(); g.fillStyle = '#6c7684'; g.fillRect(hx - hr, hy - hr * 0.25, hr * 2, 3); },
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.42 + (pose.act || 0) * 6, by); g.fillStyle = '#9a6a3a'; ell(g, 0, 0, 12, 20); g.fill(); g.strokeStyle = '#5a5f6a'; g.lineWidth = 3; ell(g, 0, 0, 12, 20); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-6, -17); g.lineTo(-6, 17); g.moveTo(0, -20); g.lineTo(0, 20); g.moveTo(6, -17); g.lineTo(6, 17); g.stroke(); g.fillStyle = '#c9ccd3'; ell(g, 0, 0, 3.5, 3.5); g.fill(); g.restore(); } },
  mossmancer: { w: 38, h: 36, col: '#7d8577', belly: '#b9c2a8', ears: 'round', head: 12, snout: 0.9, whiskers: true, tail: 'thin', eye: '#7dff9a',
    cloth: (g, by, bw, bh) => {
      g.fillStyle = '#3f6b3a'; ell(g, 0, by + 3, bw * 0.52, bh * 0.5); g.fill(); g.fillStyle = '#5c9a4c'; for (let i = 0; i < 5; i++) { ell(g, -bw * 0.4 + i * bw * 0.2, by + bh * 0.42, 4, 3); g.fill(); }
      // the hood, behind the head so the face shows
      const hx = bw * 0.28, hy = by - bh * 0.42, hr = 12;
      g.fillStyle = '#35592f'; ell(g, hx - 2, hy - 1, hr * 1.35, hr * 1.3); g.fill();
      g.beginPath(); g.moveTo(hx - hr * 1.1, hy - hr * 0.6); g.quadraticCurveTo(hx - hr * 1.6, hy - hr * 2.1, hx - hr * 2.2, hy - hr * 2.0); g.quadraticCurveTo(hx - hr * 0.8, hy - hr * 1.2, hx, hy - hr * 1.2); g.fill();
    },
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.4, by + 8); g.rotate(-0.1); g.fillStyle = '#5c3a22'; g.fillRect(-1.5, -40, 3, 48); const glow = 0.6 + 0.4 * Math.sin(t * 4) + (pose.act || 0); g.fillStyle = `rgba(125,255,154,${0.25 * glow})`; ell(g, 0, -42, 10, 10); g.fill(); g.fillStyle = '#7dff9a'; ell(g, 0, -42, 4.5, 4.5); g.fill(); g.restore(); } },
  brute: { w: 62, h: 54, col: '#5d6170', belly: '#9ea2ad', ears: 'round', head: 17, snout: 0.9, whiskers: true, tail: 'thin', brow: true, eye: '#ff3a2a', headX: 0.3,
    cloth: (g, by, bw, bh) => { g.fillStyle = '#6b3f8a'; g.fillRect(-bw * 0.22, by - bh * 0.48, bw * 0.6, 6); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bw * 0.05, by - bh * 0.15); g.lineTo(bw * 0.18, by - bh * 0.02); g.stroke(); },
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.38, by + 6); g.rotate(-1.2 + swing(pose) * 1.1 - (pose.wind || 0) * 0.9); g.fillStyle = '#6b4424'; g.fillRect(0, -3.5, 34, 7); g.fillStyle = '#4a2e18'; ell(g, 34, 0, 9, 8); g.fill(); g.fillStyle = '#c9ccd3'; for (const a of [0, 1.6, 3.2, 4.8]) { g.beginPath(); g.moveTo(34 + Math.cos(a) * 8, Math.sin(a) * 8); g.lineTo(34 + Math.cos(a) * 13, Math.sin(a) * 13); g.lineTo(34 + Math.cos(a + 0.4) * 8, Math.sin(a + 0.4) * 8); g.fill(); } g.restore(); } },
  sneak: { w: 42, h: 28, col: '#6a4a33', belly: '#d9c2a0', ears: 'small', head: 12, snout: 0.75, whiskers: true, tail: 'bushy', tip: '#2a1a10', brow: true, eye: '#ffcf4a', neck: 4,
    hat: (g, hx, hy, hr) => { g.fillStyle = '#1d1416'; rr(hx - hr * 0.35, hy - hr * 0.42, hr * 1.15, hr * 0.42, 3, g); g.fill(); g.fillStyle = '#ffcf4a'; ell(g, hx + hr * 0.3, hy - hr * 0.2, hr * 0.13, hr * 0.13); g.fill(); },
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.38, by + 2); g.rotate(-0.7 + swing(pose)); g.strokeStyle = '#cfd6e0'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(14, 0); g.arc(14, -6, 6, Math.PI / 2, -Math.PI / 2, true); g.stroke(); g.restore(); } },
  gristle: { w: 70, h: 62, col: '#7a7f8a', belly: '#c3c6cd', ears: 'round', head: 19, snout: 1.0, whiskers: true, tail: 'thin', brow: true, eye: '#ff3a2a',
    cloth: (g, by, bw, bh) => { g.fillStyle = '#8a2b2b'; g.beginPath(); g.moveTo(-bw * 0.5, by - bh * 0.1); g.lineTo(-bw * 0.1, by - bh * 0.48); g.lineTo(bw * 0.12, by - bh * 0.48); g.lineTo(bw * 0.02, by + bh * 0.48); g.lineTo(-bw * 0.42, by + bh * 0.4); g.fill(); g.fillStyle = '#e0b84a'; for (let i = 0; i < 3; i++) { ell(g, bw * 0.0, by - bh * 0.25 + i * 10, 2.2, 2.2); g.fill(); } },
    hat: (g, hx, hy, hr) => { g.fillStyle = '#1d1416'; g.beginPath(); g.moveTo(hx - hr * 1.5, hy - hr * 0.55); g.quadraticCurveTo(hx, hy - hr * 2.2, hx + hr * 1.4, hy - hr * 0.55); g.quadraticCurveTo(hx, hy - hr * 1.0, hx - hr * 1.5, hy - hr * 0.55); g.fill(); g.fillStyle = '#e0b84a'; ell(g, hx, hy - hr * 1.15, 3, 3); g.fill(); g.fillStyle = '#1d1416'; ell(g, hx + hr * 0.3, hy - hr * 0.2, hr * 0.26, hr * 0.24); g.fill(); g.strokeStyle = '#1d1416'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(hx - hr * 0.6, hy - hr * 0.7); g.lineTo(hx + hr * 0.6, hy + hr * 0.2); g.stroke(); },
    front: (g, by, bw, bh, t, pose) => blade(g, bw * 0.38, by + 6, 40, -1.0 + swing(pose), '#e6ecf4') },
  musk: { w: 54, h: 48, col: '#3a3340', belly: '#f2eef6', ears: 'small', head: 16, snout: 0.75, whiskers: true, tail: 'bushy', tip: '#f2eef6', eye: '#c88aff', neck: 3,
    cloth: (g, by, bw, bh) => { g.fillStyle = '#5b2f7a'; ell(g, 0, by + bh * 0.12, bw * 0.55, bh * 0.42); g.fill(); g.fillStyle = '#f2eef6'; g.fillRect(-2, by - bh * 0.48, 5, bh * 0.6); },
    hat: (g, hx, hy, hr) => { g.fillStyle = '#5b2f7a'; g.beginPath(); g.moveTo(hx - hr * 1.6, hy - hr * 0.6); g.lineTo(hx + hr * 1.3, hy - hr * 0.6); g.lineTo(hx - hr * 0.6, hy - hr * 2.9); g.fill(); g.fillStyle = '#c88aff'; g.fillRect(hx - hr * 1.1, hy - hr * 0.85, hr * 1.9, 3); },
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.45, by + 2 - (pose.act || 0) * 6); g.fillStyle = 'rgba(200,138,255,.5)'; ell(g, 0, 0, 8, 9); g.fill(); g.strokeStyle = '#e6d6f6'; g.lineWidth = 1.5; ell(g, 0, 0, 8, 9); g.stroke(); g.fillStyle = '#e6d6f6'; g.fillRect(-2.5, -14, 5, 6); g.restore(); } },
  gnash: { w: 78, h: 70, col: '#4e5160', belly: '#a3a6b2', ears: 'round', head: 21, snout: 1.0, whiskers: true, tail: 'thin', brow: true, eye: '#ffd23a',
    cloth: (g, by, bw, bh) => { g.fillStyle = '#7a1f4a'; g.beginPath(); g.moveTo(-bw * 0.55, by + bh * 0.48); g.lineTo(-bw * 0.4, by - bh * 0.45); g.lineTo(bw * 0.1, by - bh * 0.5); g.lineTo(-bw * 0.1, by + bh * 0.48); g.fill(); g.fillStyle = '#f2eef6'; g.fillRect(-bw * 0.4, by - bh * 0.5, bw * 0.5, 6); },
    hat: (g, hx, hy, hr) => { g.fillStyle = '#f2c43a'; g.beginPath(); g.moveTo(hx - hr * 0.8, hy - hr * 0.7); for (let i = 0; i <= 4; i++) { g.lineTo(hx - hr * 0.8 + i * hr * 0.4, hy - hr * (i % 2 ? 1.1 : 1.6)); } g.lineTo(hx + hr * 0.8, hy - hr * 0.7); g.fill(); g.fillStyle = '#ff4a6a'; ell(g, hx, hy - hr * 0.95, 2.5, 2.5); g.fill(); g.fillStyle = '#fff'; g.fillRect(hx + hr * 1.05, hy + hr * 0.28, 4, 6); },
    front: (g, by, bw, bh, t, pose) => { g.save(); g.translate(bw * 0.38, by + 8); g.rotate(-1.0 + swing(pose)); g.fillStyle = '#f2c43a'; g.fillRect(0, -2.5, 42, 5); g.fillStyle = '#ff4a6a'; ell(g, 44, 0, 6, 6); g.fill(); g.restore(); } },
};
for (const k in CAST) CAST[k].ph = Math.random() * 7;
// draw a unit: heroes face right, foes face left
function drawUnit(g, key, x, y, sc, t, pose = {}, face = 1) {
  g.save(); g.translate(x, y); g.scale(sc * face, sc);
  critter(g, CAST[key], t, pose);
  g.restore();
}

// ---------------------------------------------------------------- backgrounds (painted once per size and chapter)
// Each chapter is a dusk diorama: a deep sky, a low sun, ridges that fade into the haze, and a ground that
// darkens toward the bottom so the hero cards sit on shadow.
let bgCache = {};
function mixC(a, b, k) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), m = (s) => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k);
  return `rgb(${m(16)},${m(8)},${m(0)})`;
}
function softGlow(g, x, y, r, col, a) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function ridge(g, r, y, amp, col, step = 5) {
  const p1 = r() * 7, p2 = r() * 7, p3 = r() * 7, f1 = 0.7 + r() * 0.8, f2 = 2.2 + r() * 1.6;
  g.fillStyle = col; g.beginPath(); g.moveTo(0, H + 2);
  for (let x = 0; x <= W + step; x += step) { const u = (x / W) * TAU; g.lineTo(x, y - amp * (0.55 * Math.sin(u * f1 * 0.5 + p1) + 0.3 * Math.sin(u * f2 * 0.5 + p2) + 0.15 * Math.sin(u * 3.7 + p3))); }
  g.lineTo(W, H + 2); g.closePath(); g.fill();
}
function treeSil(g, x, y, s, col) {
  g.fillStyle = col; g.fillRect(x - s * 0.05, y - s * 0.55, s * 0.1, s * 0.56);
  ell(g, x, y - s * 0.78, s * 0.34, s * 0.3); g.fill(); ell(g, x - s * 0.22, y - s * 0.6, s * 0.25, s * 0.2); g.fill(); ell(g, x + s * 0.23, y - s * 0.63, s * 0.26, s * 0.21); g.fill();
}
function grass(g, r, y0, y1, n, cols) {
  for (let i = 0; i < n; i++) {
    const k = r(), y = y0 + (y1 - y0) * k * k, x = r() * W, h = 3 + k * 9;
    g.strokeStyle = cols[Math.floor(r() * cols.length)]; g.lineWidth = 0.8 + k * 1.2;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rand(-2, 2), y - h * 0.6, x + rand(-4, 4), y - h); g.stroke();
  }
}
function background(ch) {
  const key = ch + ':' + W + 'x' + H;
  if (bgCache[key]) return bgCache[key];
  const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const r = C.seeded(ch * 97 + 5), gy = H * 0.34;
  if (ch === 0) {        // Bramble Meadow at golden hour
    const sky = g.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, '#1c2747'); sky.addColorStop(0.55, '#5a5277'); sky.addColorStop(1, '#e8a878');
    g.fillStyle = sky; g.fillRect(0, 0, W, gy + 40);
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.4})`; g.fillRect(r() * W, r() * gy * 0.4, 1.2, 1.2); }
    softGlow(g, W * 0.72, gy - 34, 170, 'rgba(255,214,150,A)', 0.55);
    g.fillStyle = '#fff1d0'; ell(g, W * 0.72, gy - 34, 15, 15); g.fill();
    for (let i = 0; i < 3; i++) { const x = r() * W, y = 40 + r() * gy * 0.45, w = 60 + r() * 70; g.fillStyle = 'rgba(255,190,160,.16)'; ell(g, x, y, w, 5); g.fill(); g.fillStyle = 'rgba(255,220,190,.12)'; ell(g, x + 14, y - 3, w * 0.6, 3.5); g.fill(); }
    const hz = '#e8a878', layers = ['#8a7590', '#62607e', '#44506a', '#2f4250'];
    layers.forEach((col, i) => ridge(g, r, gy - 18 + i * 9, 18 - i * 3, mixC(col, hz, 0.35 - i * 0.08)));
    for (let i = 0; i < 9; i++) treeSil(g, r() * W, gy - 4 + r() * 8, 20 + r() * 18, mixC('#26343c', hz, 0.12));
    const gr = g.createLinearGradient(0, gy, 0, H); gr.addColorStop(0, '#5e7444'); gr.addColorStop(0.3, '#3c5232'); gr.addColorStop(0.7, '#1f2e1e'); gr.addColorStop(1, '#0b120c');
    g.fillStyle = gr; g.fillRect(0, gy + 6, W, H); ridge(g, r, gy + 10, 4, '#56703f');
    g.save(); g.globalCompositeOperation = 'lighter'; softGlow(g, W * 0.72, gy + 10, W * 0.7, 'rgba(255,180,110,A)', 0.16); g.restore();
    grass(g, r, gy + 14, H * 0.9, 340, ['rgba(20,40,18,.55)', 'rgba(120,150,80,.35)', 'rgba(40,64,30,.5)']);
    for (let i = 0; i < 26; i++) { const y = gy + 20 + r() * (H * 0.5 - gy), x = r() * W; g.fillStyle = ['#f2d38a', '#e8a0b8', '#f4efe0'][Math.floor(r() * 3)]; g.globalAlpha = 0.75; ell(g, x, y, 1.6, 1.3); g.fill(); g.globalAlpha = 1; }
  } else if (ch === 1) { // Millpond at dusk
    const sky = g.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, '#161a3a'); sky.addColorStop(0.5, '#56406e'); sky.addColorStop(1, '#ee8a66');
    g.fillStyle = sky; g.fillRect(0, 0, W, gy + 40);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.5})`; g.fillRect(r() * W, r() * gy * 0.5, 1.2, 1.2); }
    softGlow(g, W * 0.26, gy - 10, 190, 'rgba(255,170,120,A)', 0.6);
    g.fillStyle = '#ffe0b8'; ell(g, W * 0.26, gy - 10, 22, 22); g.fill();
    ridge(g, r, gy - 6, 10, '#5a3e62'); ridge(g, r, gy + 1, 6, '#3a2c4a');
    for (let i = 0; i < 14; i++) treeSil(g, r() * W, gy + 2, 18 + r() * 16, '#2c2238');
    // the mill, a dark shape with one lit window
    const mx = W * 0.7, my = gy + 2;
    g.fillStyle = '#1c1628'; g.fillRect(mx, my - 62, 46, 62); g.beginPath(); g.moveTo(mx - 8, my - 62); g.lineTo(mx + 23, my - 92); g.lineTo(mx + 54, my - 62); g.fill();
    g.fillStyle = '#ffc070'; g.fillRect(mx + 26, my - 46, 9, 11); softGlow(g, mx + 30, my - 40, 26, 'rgba(255,190,110,A)', 0.4);
    g.strokeStyle = '#1c1628'; g.lineWidth = 3; ell(g, mx - 4, my - 24, 24, 24); g.stroke(); for (let a = 0; a < 8; a++) { g.beginPath(); g.moveTo(mx - 4, my - 24); g.lineTo(mx - 4 + Math.cos(a * 0.785) * 24, my - 24 + Math.sin(a * 0.785) * 24); g.stroke(); }
    // the pond holds the sky
    const wt = g.createLinearGradient(0, gy + 2, 0, gy + 62); wt.addColorStop(0, '#c87a6a'); wt.addColorStop(0.4, '#5a4470'); wt.addColorStop(1, '#22203e');
    g.fillStyle = wt; g.fillRect(0, gy + 2, W, 60);
    g.fillStyle = 'rgba(28,22,40,.55)'; g.fillRect(mx - 30, gy + 2, 84, 22);
    for (let i = 0; i < 22; i++) { const y = gy + 6 + i * 2.5, w = 40 - i * 1.4 + r() * 10; g.fillStyle = `rgba(255,214,170,${0.5 - i * 0.02})`; g.fillRect(W * 0.26 - w / 2 + rand(-4, 4), y, w, 1); }
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; for (let i = 0; i < 14; i++) { const x = r() * W, y = gy + 8 + r() * 50; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10 + r() * 14, y); g.stroke(); }
    const gr = g.createLinearGradient(0, gy + 58, 0, H); gr.addColorStop(0, '#4a4c36'); gr.addColorStop(0.4, '#2c3024'); gr.addColorStop(1, '#0c0d0a');
    g.fillStyle = gr; g.fillRect(0, gy + 60, W, H); ridge(g, r, gy + 62, 4, '#4a4c36');
    for (let i = 0; i < 34; i++) { const x = r() * W, y = gy + 56 + r() * 16, h = 14 + r() * 16; g.strokeStyle = '#1a1a18'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y + 6); g.quadraticCurveTo(x + 2, y - h * 0.5, x + rand(-3, 3), y - h); g.stroke(); if (r() < 0.4) { g.fillStyle = '#1a1a18'; ell(g, x + rand(-1, 1), y - h + 4, 1.8, 4.5); g.fill(); } }
    grass(g, r, gy + 72, H * 0.9, 260, ['rgba(16,20,12,.55)', 'rgba(130,120,80,.25)', 'rgba(40,46,30,.5)']);
  } else {               // The Deep Warren: roots, a far opening, glowing caps
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0c0a12'); bg.addColorStop(0.35, '#1e1620'); bg.addColorStop(1, '#0a0809');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    softGlow(g, W * 0.5, gy - 6, W * 0.55, 'rgba(90,130,150,A)', 0.28);
    ridge(g, r, gy - 4, 26, '#1a1520'); ridge(g, r, gy + 8, 16, '#161118');
    for (let i = 0; i < 11; i++) {
      const x = r() * W, len = 50 + r() * 110, w = 2 + r() * 4;
      g.strokeStyle = '#120d0c'; g.lineWidth = w + 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, -4); g.bezierCurveTo(x + rand(-30, 30), len * 0.4, x + rand(-30, 30), len * 0.7, x + rand(-18, 18), len); g.stroke();
      g.strokeStyle = '#3a2a22'; g.lineWidth = w; g.stroke();
    }
    const gr = g.createLinearGradient(0, gy + 14, 0, H); gr.addColorStop(0, '#2c221e'); gr.addColorStop(0.5, '#1a1412'); gr.addColorStop(1, '#070505');
    g.fillStyle = gr; g.fillRect(0, gy + 16, W, H); ridge(g, r, gy + 20, 5, '#2c221e');
    for (let i = 0; i < 18; i++) {
      const k = r(), x = r() * W, y = gy + 26 + k * (H * 0.62 - gy), s = 2.5 + k * 4, col = r() < 0.3 ? '#b08aff' : '#6fe8c0';
      g.save(); g.globalCompositeOperation = 'lighter'; softGlow(g, x, y - s, s * 6, col === '#6fe8c0' ? 'rgba(111,232,192,A)' : 'rgba(176,138,255,A)', 0.35); g.restore();
      for (let j = 0; j < 3; j++) { const xx = x + (j - 1) * s * 1.6, ss = s * (j === 1 ? 1 : 0.65); g.fillStyle = '#d8e4dc'; g.fillRect(xx - 0.8, y - ss * 1.2, 1.6, ss * 1.2); g.fillStyle = col; ell(g, xx, y - ss * 1.2, ss, ss * 0.55); g.fill(); }
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(140,240,200,${0.1 + r() * 0.3})`; g.fillRect(r() * W, r() * H * 0.8, 1.2, 1.2); }
  }
  // vignette: dark corners, and shadow under the cards
  const v = g.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.35, W / 2, H * 0.42, Math.max(W, H) * 0.8);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  bgCache[key] = c;
  return c;
}

// ---------------------------------------------------------------- battle view
let screen = 'map';      // 'map' | 'battle'
let B = null, V = null;  // the battle (rules) and its view
let clock = 0, menu = null;
function lay() {
  const top = safeTop() + 58, bot = H - safeBottom();
  const cardsH = 112, cardsY = bot - cardsH - 10, spiritY = cardsY - 26;
  const fTop = top + 14, fBot = spiritY - 16, rowH = (fBot - fTop) / 3;
  return { top, bot, cardsH, cardsY, spiritY, fTop, fBot, rowH, sc: clamp(rowH / 78, 0.78, 1.3) };
}
function heroSlots(n) {
  const L = lay(), xs = [0.27, 0.19, 0.27];
  return Array.from({ length: n }, (_, i) => ({ x: W * xs[i], y: L.fTop + L.rowH * (i + 0.88) }));
}
function foeSlots(list) {
  const L = lay(), n = list.length;
  if (n <= 3) {
    const start = (3 - n) / 2;
    const boss = list.some((f) => f.boss);
    return list.map((f, i) => ({ x: W * (f.boss ? 0.66 : boss ? 0.86 : [0.73, 0.81, 0.73][i]), y: L.fTop + L.rowH * (start + i + 0.88) }));
  }
  const rh = (L.fBot - L.fTop) / n;
  return list.map((f, i) => ({ x: W * (f.boss ? 0.7 : i % 2 ? 0.86 : 0.68), y: L.fTop + rh * (i + 0.9) }));
}
const unitScale = (u) => lay().sc * (u.boss ? 1.12 : u.key === 'brute' ? 0.95 : 1);
function startBattle(s) {
  catchUp();
  B = C.createBattle(s, save.h);
  V = { s, ch: C.CHAPTERS.indexOf(C.chapterOf(s)), foes: B.foes.slice(), q: [], cur: null, curT: 0, curDur: 0, fx: [], floats: [], banner: null, shake: 0,
    sel: 0, spirit: 0, result: null, resultT: 0, waveIntro: 1.4, intro: 0, newFoes: [] };
  for (const u of B.heroes) prepUnit(u, true);
  for (const f of V.foes) prepUnit(f, false);
  layoutUnits(true);
  V.banner = { text: `Stage ${s}`, sub: C.chapterOf(s).name, t: 0, life: 1.5, col: '#fff' };
  screen = 'battle'; save.battles++; persist();
  pickSel();
  introduceFoes();
  Arcade.track('burrow_stage_start', { stage: s, first: s > save.cleared, party: C.partyAt(s), levels: C.partyAt(s).map((k) => save.h[k].lv) });
  Arcade.tone(392, 0.12, 'triangle', 0.1); Arcade.tone(523, 0.16, 'triangle', 0.1, 0, 0.12);
}
function prepUnit(u, hero) { u.disp = u.hp; u.ghost = u.hp; u.flash = 0; u.dead = !u.alive; u.fade = u.alive ? 1 : 0; u.anim = null; u.pop = 0; u.enter = hero ? 0 : 1; }
function layoutUnits(snap) {
  const hs = heroSlots(B.heroes.length), fs = foeSlots(V.foes);
  B.heroes.forEach((u, i) => { u.tx = hs[i].x; u.ty = hs[i].y; if (snap || u.px == null) { u.px = u.tx; u.py = u.ty; } });
  V.foes.forEach((u, i) => { u.tx = fs[i].x; u.ty = fs[i].y; if (snap || u.px == null) { u.px = u.tx + W * 0.5 * u.enter; u.py = u.ty; } });
}
// a "new foe" card the first time you meet each kind
function introduceFoes() {
  for (const f of V.foes) if (!save.seen[f.key]) { save.seen[f.key] = 1; V.newFoes.push(f.key); }
  if (V.newFoes.length) persist();
}
function pickSel() {
  if (!B || B.over) return;
  const ok = (i) => B.heroes[i] && B.heroes[i].alive && !B.acted[i] && !(B.heroes[i].stun > 0);
  if (!ok(V.sel)) { V.sel = B.heroes.findIndex((h, i) => ok(i)); }
}
const busy = () => !!(V && (V.cur || V.q.length || V.waveIntro > 0));

// play the rules' events one after another, each with its own little animation
function queue(evs) { if (evs) V.q.push(...evs); }
function stepEvents(dt) {
  if (V.cur) { V.curT += dt; if (V.curT < V.curDur) return; V.cur = null; }
  while (!V.cur && V.q.length) {
    const e = V.q.shift(), d = startEv(e);
    if (d > 0) { V.cur = e; V.curT = 0; V.curDur = d; }
  }
}
const center = (u) => ({ x: u.px, y: u.py - 30 * unitScale(u) });
function float(u, s, col, size = 20) { const c = center(u); V.floats.push({ x: c.x + rand(-8, 8), y: c.y - 18, t: 0, life: 1.0, s, col, size }); }
function burst(x, y, cols, n, sp = 120, r = 2.5) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = rand(sp * 0.3, sp); V.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 260, t: 0, life: rand(0.35, 0.8), col: cols[i % cols.length], r: r * rand(0.6, 1.3) }); } }
function shot(a, b, col, life = 0.22, r = 3) { const p = center(a), q = center(b); V.fx.push({ shot: true, x0: p.x, y0: p.y, x1: q.x, y1: q.y, t: 0, life, col, r }); }
function lunge(u, dst, dur = 0.5) { const k = u.side === 'hero' ? 1 : -1; const dx = dst ? (dst.px - u.px) * 0.55 : 40 * k, dy = dst ? (dst.py - u.py) * 0.55 : 0; u.anim = { t: 0, dur, dx, dy }; }
const SFX = {
  hit: () => { Arcade.noise(0.08, 0.1, 1400); Arcade.tone(180, 0.08, 'square', 0.05, 90); },
  crit: () => { Arcade.noise(0.12, 0.14, 2200); Arcade.tone(240, 0.12, 'sawtooth', 0.07, 80); },
  heal: () => { Arcade.tone(660, 0.1, 'sine', 0.08); Arcade.tone(990, 0.14, 'sine', 0.06, 0, 0.06); },
  buff: () => Arcade.tone(520, 0.12, 'triangle', 0.08, 780),
  die: () => { Arcade.noise(0.25, 0.12, 500); Arcade.tone(220, 0.25, 'triangle', 0.08, 70); },
};
function startEv(e) {
  switch (e.t) {
    case 'act': {
      const u = e.src;
      if (e.kind === 'attack' || e.kind === 'smash') {
        if (u.key === 'slinger') { u.anim = { t: 0, dur: 0.35, dx: -10, dy: 0 }; shot(u, e.dst, '#e8d6b0', 0.24, 3); Arcade.tone(700, 0.06, 'triangle', 0.05, 300); return 0.26; }
        lunge(u, e.dst, e.kind === 'smash' ? 0.6 : 0.5); u.windupT = 0;
        Arcade.noise(0.1, 0.05, 900);
        return e.kind === 'smash' ? 0.32 : 0.26;
      }
      if (e.kind === 'support') {
        u.anim = { t: 0, dur: 0.35, dx: 0, dy: -10 };
        const col = u.key === 'bramble' ? '#9fd4ff' : u.key === 'juniper' ? '#ffb36b' : '#8fff9a';
        if (e.dst !== u) shot(u, e.dst, col, 0.25, 5);
        SFX.buff(); return 0.28;
      }
      if (e.kind === 'heal') { u.anim = { t: 0, dur: 0.35, dx: 0, dy: -8 }; shot(u, e.dst, '#7dff9a', 0.25, 5); return 0.28; }
      // a boss move: say its name
      u.anim = { t: 0, dur: 0.6, dx: -20, dy: -14 };
      V.banner = { text: e.name.toUpperCase(), t: 0, life: 1.0, col: '#ffb0a0', small: true };
      Arcade.tone(150, 0.3, 'sawtooth', 0.07, 60);
      return 0.55;
    }
    case 'special': {
      const u = e.src; V.spirit = 0;
      u.anim = { t: 0, dur: 0.7, dx: 18, dy: -24 };
      V.banner = { text: e.name.toUpperCase() + '!', t: 0, life: 1.1, col: '#ffe07a' };
      V.flash = 0.5; V.shake = 6;
      const c = center(u); burst(c.x, c.y, ['#ffe07a', '#fff', HEROESCOL[u.key]], 30, 220, 3);
      Arcade.buzz('win'); [523, 659, 784, 1047].forEach((f, i) => Arcade.tone(f, 0.12, 'triangle', 0.09, 0, i * 0.05));
      return 0.6;
    }
    case 'hit': {
      const u = e.dst;
      u.disp = Math.max(0, u.disp - e.n); u.flash = 1;
      if (e.src) {
        const k = u.side === 'hero' ? -1 : 1;
        u.anim = u.anim && u.anim.t < u.anim.dur ? u.anim : { t: 0, dur: 0.25, dx: 10 * k, dy: 0, recoil: true };
        if (e.how === 'spines') shot(e.src, u, '#5c3a22', 0.14, 3);
        if (e.how === 'fire') shot(e.src, u, '#7dd8ff', 0.16, 6);
      }
      const c = center(u);
      const col = e.how === 'bleed' ? '#ff6a7a' : u.side === 'hero' ? '#ff8a7a' : e.crit ? '#ffe07a' : '#fff';
      float(u, (e.crit ? 'CRIT ' : '') + e.n, col, e.crit ? 24 : 20);
      if (e.blocked) float(u, 'GUARDED', '#9fd4ff', 12);
      if (e.armor) float(u, 'ARMOR', '#c9ccd3', 12);
      burst(c.x, c.y, e.how === 'fire' ? ['#7dd8ff', '#fff'] : e.how === 'bleed' ? ['#ff4a5a'] : ['#fff', '#ffd08a'], e.crit ? 14 : 7, 140, 2.2);
      V.shake = Math.max(V.shake, e.how === 'smash' ? 8 : e.crit ? 5 : 2.5);
      if (u.side === 'hero') Arcade.buzz('build');
      (e.crit ? SFX.crit : SFX.hit)();
      return e.how === 'spines' || e.how === 'fire' || e.how === 'sweep' || e.how === 'cloud' ? 0.13 : 0.24;
    }
    case 'heal': { e.dst.disp = Math.min(e.dst.maxHp, e.dst.disp + e.n); e.dst.pop = 1; float(e.dst, '+' + e.n, '#7dff9a'); const c = center(e.dst); burst(c.x, c.y, ['#7dff9a', '#fff'], 8, 90, 2); SFX.heal(); return 0.2; }
    case 'die': { const u = e.dst; u.dead = true; const c = center(u); burst(c.x, c.y, ['#fff', '#c9ccd3', '#8a8f99'], 18, 160, 3); SFX.die(); if (u.side === 'hero') Arcade.buzz('lose'); return 0.32; }
    case 'status': {
      const u = e.dst, names = { guard: ['GUARD', '#9fd4ff'], sharpen: ['SHARPENED', '#ffb36b'], stun: ['STUNNED', '#ffe07a'], bleed: ['BLEEDING', '#ff6a7a'], weak: ['WEAKENED', '#c88aff'], dizzy: ['DIZZY', '#ffe07a'], angry: ['ENRAGED!', '#ff5a4a'] };
      const [s, col] = names[e.s] || [e.s, '#fff']; float(u, s, col, 13);
      return e.s === 'dizzy' ? 0.45 : e.s === 'angry' ? 0.6 : 0.1;
    }
    case 'windup': { e.src.windupT = 0.001; float(e.src, 'WINDING UP', '#ff8a5a', 13); Arcade.tone(110, 0.35, 'sawtooth', 0.06, 160); return 0.5; }
    case 'summon': { const u = e.dst; prepUnit(u, false); u.enter = 1; V.foes.push(u); layoutUnits(false); introduceFoes(); Arcade.tone(300, 0.15, 'square', 0.05, 500); return 0.4; }
    case 'wave': {
      V.foes = B.foes.slice(); for (const f of V.foes) prepUnit(f, false);
      layoutUnits(false); for (const f of V.foes) { f.px = f.tx + W * 0.6; }
      V.banner = { text: `WAVE ${e.n + 1} OF ${B.waves.length}`, t: 0, life: 1.4, col: '#fff' };
      V.waveIntro = 1.1; introduceFoes();
      Arcade.tone(392, 0.12, 'triangle', 0.08); Arcade.tone(587, 0.16, 'triangle', 0.08, 0, 0.12);
      return 0.2;
    }
    case 'round': pickSel(); return 0.05;
    case 'win': finish(true); return 0.1;
    case 'lose': finish(false); return 0.1;
  }
  return 0;
}
const HEROESCOL = { bramble: '#d08a4a', juniper: '#ff8a3d', clover: '#9fe07a' };

// the player's move: a hero does something to a target
function doAct(i, kind, target) {
  if (busy() || !B || B.over) return false;
  const ev = C.heroAct(B, i, kind, target);
  if (!ev) { Arcade.buzz('nope'); return false; }
  Arcade.buzz('click');
  queue(ev);
  return true;
}
function updateBattle(dt) {
  if (V.waveIntro > 0) { V.waveIntro -= dt; }
  stepEvents(dt);
  // after your heroes have all acted, the foes take their turn
  if (!busy() && !B.over && !V.result && !C.heroesLeft(B)) queue(C.foePhase(B));
  if (!busy()) pickSel();
  V.spirit += (B.spirit - V.spirit) * Math.min(1, dt * 6);
  for (const u of [...B.heroes, ...V.foes]) {
    u.px += (u.tx - u.px) * Math.min(1, dt * 7); u.py += (u.ty - u.py) * Math.min(1, dt * 7);
    u.enter = Math.max(0, u.enter - dt * 2);
    u.ghost += (u.disp - u.ghost) * Math.min(1, dt * 3);
    u.flash = Math.max(0, u.flash - dt * 5); u.pop = Math.max(0, u.pop - dt * 3);
    if (u.dead) u.fade = Math.max(0, u.fade - dt * 2.2);
    if (u.anim) { u.anim.t += dt; if (u.anim.t >= u.anim.dur) u.anim = null; }
    if (u.windupT) u.windupT += dt;
  }
  for (const f of V.fx) { f.t += dt; if (!f.shot) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; } }
  V.fx = V.fx.filter((f) => f.t < f.life);
  for (const f of V.floats) { f.t += dt; f.y -= 34 * dt; }
  V.floats = V.floats.filter((f) => f.t < f.life);
  if (V.banner && (V.banner.t += dt) > V.banner.life) V.banner = null;
  V.shake *= Math.pow(0.02, dt); V.flash = Math.max(0, (V.flash || 0) - dt * 2);
  if (V.result) V.resultT += dt;
}

// ---------------------------------------------------------------- results and rewards
function finish(win) {
  const s = V.s, first = win && s > save.cleared, st = C.stars(B), party = C.partyAt(s);
  const xp = Math.round(C.stageXp(s) * (win ? (s > save.cleared ? 1 : 0.4) : 0.25));
  const res = { win, stars: st, first, xp, ups: {}, drops: null, wheel: null, spin: null, angle: 0 };
  for (const k of party) {
    const h = save.h[k], from = h.lv;
    h.xp += xp; while (h.lv < C.MAX_LV && h.xp >= C.xpNeed(h.lv)) { h.xp -= C.xpNeed(h.lv); h.lv++; }
    if (h.lv >= C.MAX_LV) h.xp = 0;
    res.ups[k] = { from, to: h.lv };
  }
  if (win) {
    res.drops = C.drops(s, first);
    for (const k in res.drops) save[k] += res.drops[k];
    save.stars[s] = Math.max(save.stars[s] || 0, st);
    if (first) save.cleared = s;
    save.wins++;
    res.wheel = C.wheel(s, st === 3);
  }
  persist();
  V.result = res; V.resultT = 0;
  Arcade.track('burrow_stage_end', { stage: s, win, stars: st, first, rounds: B.round, actions: B.turns, falls: B.falls, xp, levels: party.map((k) => save.h[k].lv), wave: B.wave + 1 });
  if (win) { Arcade.buzz('win'); [523, 659, 784, 1047].forEach((f, i) => Arcade.tone(f, 0.16, 'triangle', 0.1, 0, i * 0.12)); }
  else { Arcade.buzz('lose'); [392, 330, 262].forEach((f, i) => Arcade.tone(f, 0.25, 'triangle', 0.09, 0, i * 0.18)); }
}
function spinWheel() {
  const R = V.result;
  if (!R || !R.wheel || R.spin) return;
  const i = C.spin(R.wheel), n = R.wheel.length;
  R.spin = { i, t: 0, dur: 2.8, from: R.angle, to: R.angle + TAU * 5 + (TAU - ((i + 0.5) / n) * TAU) - (R.angle % TAU), done: false, tick: -1 };
  Arcade.buzz('click');
}
function stepSpin(dt) {
  const S = V.result && V.result.spin;
  if (!S || S.done) return;
  S.t += dt;
  const k = ease(S.t / S.dur);
  V.result.angle = mix(S.from, S.to, k);
  const n = V.result.wheel.length, tick = Math.floor(V.result.angle / (TAU / n));
  if (tick !== S.tick) { S.tick = tick; Arcade.tone(900, 0.03, 'square', 0.04); }
  if (S.t >= S.dur) {
    S.done = true;
    const prize = V.result.wheel[S.i];
    save[prize.kind] += prize.n; persist();
    Arcade.track('burrow_spin', { stage: V.s, golden: V.result.stars === 3, prize: prize.kind, amount: prize.n });
    Arcade.buzz('win'); Arcade.tone(784, 0.1, 'triangle', 0.1); Arcade.tone(1175, 0.2, 'triangle', 0.1, 0, 0.1);
    const L = lay(); burst(W / 2, L.top + 230, ['#ffe07a', '#fff', '#7dd8ff'], 40, 260, 3);
  }
}

// ---------------------------------------------------------------- drawing helpers
// The UI follows Orbit Hop: dark translucent panels with a hairline edge, outline pills, small muted labels.
let btns = [];
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function panel(x, y, w, h, r = 18) {
  ctx.fillStyle = 'rgba(8,11,20,.9)'; ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1;
  rr(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function button(x, y, w, h, label, col, fn, opts = {}) {
  const R = opts.r || 16;
  ctx.save();
  if (opts.glow) { ctx.shadowColor = col; ctx.shadowBlur = 12 + 6 * Math.sin(clock * 4); }
  ctx.fillStyle = 'rgba(8,11,20,.9)'; rr(x, y, w, h, R); ctx.fill(); ctx.restore();
  ctx.strokeStyle = opts.dim ? 'rgba(255,255,255,.18)' : hexA(col, 0.85); ctx.lineWidth = 1.5; rr(x + 0.75, y + 0.75, w - 1.5, h - 1.5, R - 0.5); ctx.stroke();
  txt(label, x + w / 2, y + h / 2 + (opts.size || 16) * 0.36, opts.size || 16, opts.dim ? 'rgba(255,255,255,.4)' : '#fff', 800);
  btns.push({ x, y, w, h, fn });
}
function pulse(s, x, y, size = 16) { const a = ctx.globalAlpha; ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(clock * 4)); txt(s, x, y, size, '#fff'); ctx.globalAlpha = a; }
function icon(kind, x, y, s = 1, g = ctx) {
  g.save(); g.translate(x, y); g.scale(s, s);
  if (kind === 'coins') {
    g.fillStyle = '#7a4e0c'; ell(g, 0, 1, 8, 8); g.fill();
    const gr = g.createLinearGradient(0, -8, 0, 8); gr.addColorStop(0, '#ffe9a0'); gr.addColorStop(1, '#d4941c'); g.fillStyle = gr; ell(g, 0, 0, 8, 8); g.fill();
    g.strokeStyle = 'rgba(122,78,12,.7)'; g.lineWidth = 1.2; ell(g, 0, 0, 5, 5); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.55)'; ell(g, -3, -4, 2.4, 1.2, -0.5); g.fill();
  } else if (kind === 'wood') {
    g.fillStyle = '#5a3418'; rr(-9, -4.5, 16, 10, 4, g); g.fill(); g.fillStyle = '#8a5a30'; rr(-9, -5, 16, 9, 4, g); g.fill();
    g.fillStyle = '#e8c088'; ell(g, 7, -0.5, 3.4, 4.6); g.fill(); g.strokeStyle = '#a06a38'; g.lineWidth = 0.9; ell(g, 7, -0.5, 1.6, 2.4); g.stroke();
  } else if (kind === 'iron') {
    g.fillStyle = '#3c4450'; g.beginPath(); g.moveTo(-9, 6); g.lineTo(-6, -3); g.lineTo(6, -3); g.lineTo(9, 6); g.fill();
    const gr = g.createLinearGradient(0, -4, 0, 5); gr.addColorStop(0, '#d0d8e4'); gr.addColorStop(1, '#6c7684'); g.fillStyle = gr; g.beginPath(); g.moveTo(-8, 5); g.lineTo(-5.5, -3.5); g.lineTo(5.5, -3.5); g.lineTo(8, 5); g.fill();
  } else if (kind === 'gem') {
    g.fillStyle = '#7a3ad0'; g.beginPath(); g.moveTo(0, -8); g.lineTo(7, -2); g.lineTo(0, 8); g.lineTo(-7, -2); g.fill();
    g.fillStyle = '#c89aff'; g.beginPath(); g.moveTo(0, -8); g.lineTo(7, -2); g.lineTo(0, -0.5); g.lineTo(-7, -2); g.fill();
    g.fillStyle = '#f2e6ff'; g.beginPath(); g.moveTo(0, -8); g.lineTo(2.6, -2.3); g.lineTo(-2.6, -2.3); g.fill();
  } else if (kind === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 9.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
  g.restore();
}
// small line-art glyphs for statuses and buttons
function glyph(kind, x, y, s, col) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (kind === 'guard') { ctx.moveTo(0, -6); ctx.lineTo(5, -4); ctx.lineTo(5, 0); ctx.bezierCurveTo(5, 3.5, 2.5, 5.5, 0, 6.5); ctx.bezierCurveTo(-2.5, 5.5, -5, 3.5, -5, 0); ctx.lineTo(-5, -4); ctx.closePath(); ctx.fill(); }
  else if (kind === 'sharpen') { ctx.moveTo(-3.5, 3.5); ctx.lineTo(5, -5); ctx.moveTo(-5.5, 0.5); ctx.lineTo(-0.5, 5.5); ctx.moveTo(-3.5, 3.5); ctx.lineTo(-6, 6); ctx.stroke(); }
  else if (kind === 'stun' || kind === 'spark') { const R = kind === 'spark' ? 6.5 : 6, q = kind === 'spark' ? 1.6 : 2.2; for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 4, rr2 = i % 2 ? q : R; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } ctx.closePath(); ctx.fill(); }
  else if (kind === 'bleed') { ctx.moveTo(0, -6.5); ctx.bezierCurveTo(2.5, -2.5, 4.6, 0, 4.6, 2.2); ctx.arc(0, 2.2, 4.6, 0, Math.PI); ctx.bezierCurveTo(-4.6, 0, -2.5, -2.5, 0, -6.5); ctx.fill(); }
  else if (kind === 'weak') { ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.moveTo(-4, 1); ctx.lineTo(0, 5); ctx.lineTo(4, 1); ctx.stroke(); }
  else if (kind === 'windup') { ctx.fillRect(-1.3, -6, 2.6, 8); ctx.arc(0, 5, 1.6, 0, TAU); ctx.fill(); }
  else if (kind === 'lock') { ctx.arc(0, -2.5, 4, Math.PI, 0); ctx.stroke(); ctx.beginPath(); rr(-6, -2.5, 12, 9, 2.2); ctx.fill(); }
  ctx.restore();
}
function star(x, y, s, on) { ctx.fillStyle = on ? '#ffd34a' : 'rgba(255,255,255,.16)'; if (on) { ctx.save(); ctx.shadowColor = '#ffb020'; ctx.shadowBlur = 10; } icon('star', x, y, s); if (on) ctx.restore(); }
function hpBar(x, y, w, u, hero) {
  const k = clamp(u.disp / u.maxHp, 0, 1), gk = clamp(u.ghost / u.maxHp, 0, 1), h = 5;
  ctx.fillStyle = 'rgba(4,6,12,.75)'; rr(x - 1.5, y - 1.5, w + 3, h + 3, (h + 3) / 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.6)'; rr(x, y, w * gk, h, h / 2); ctx.fill();
  ctx.fillStyle = hero ? (k > 0.5 ? '#7dffb0' : k > 0.25 ? '#ffd166' : '#ff6a5a') : '#ff6a6a'; rr(x, y, w * k, h, h / 2); ctx.fill();
}

// ---------------------------------------------------------------- battle drawing
function drawBattle() {
  const L = lay(), t = clock;
  ctx.drawImage(background(V.ch), 0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    const mx = ((i * 97.3 + t * (6 + (i % 4) * 3)) % (W + 20)) - 10, my = L.fTop + ((i * 53.7) % (L.fBot - L.fTop)) + Math.sin(t * 0.8 + i) * 12;
    ctx.fillStyle = V.ch === 2 ? `rgba(140,240,200,${0.25 + 0.25 * Math.sin(t * 2 + i)})` : `rgba(255,230,170,${0.2 + 0.2 * Math.sin(t * 2 + i)})`; ell(ctx, mx, my, 1.3, 1.3); ctx.fill();
  }
  ctx.save();
  if (V.shake > 0.3) ctx.translate(rand(-V.shake, V.shake), rand(-V.shake, V.shake));
  const idle = !busy() && !B.over && !V.result && !V.newFoes.length, sel = B.heroes[V.sel];
  // a brute glaring at its next victim
  for (const f of V.foes) if (f.windup && f.alive && f.windup.alive) {
    const a = center(f), b = center(f.windup);
    ctx.save(); ctx.setLineDash([6, 7]); ctx.lineDashOffset = -t * 30; ctx.strokeStyle = 'rgba(255,90,70,.75)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, Math.min(a.y, b.y) - 50, b.x, b.y); ctx.stroke(); ctx.restore();
  }
  const units = [...B.heroes, ...V.foes].filter((u) => u.fade > 0).sort((a, b) => a.py - b.py);
  for (const u of units) {
    const sc = unitScale(u), hero = u.side === 'hero', i = hero ? B.heroes.indexOf(u) : -1;
    let ox = 0, oy = 0, act = 0;
    if (u.anim) { const k = Math.sin(Math.PI * clamp(u.anim.t / u.anim.dur, 0, 1)); ox = u.anim.dx * k; oy = u.anim.dy * k; act = u.anim.recoil ? 0 : k; }
    const x = u.px + ox, y = u.py + oy;
    // rings under the feet: who's up, and what you can tap
    if (idle && sel && u.alive) {
      let ring = null;
      if (u === sel) ring = HEROESCOL[u.key];
      else if (!hero) ring = 'rgba(255,90,70,.8)';
      else if (C.canAct(B, V.sel, 'support', u)) ring = 'rgba(140,220,255,.7)';
      if (ring) { ctx.save(); ctx.strokeStyle = ring; ctx.lineWidth = u === sel ? 3.5 : 2; ctx.globalAlpha = u === sel ? 0.9 : 0.45 + 0.25 * Math.sin(t * 5); ell(ctx, x, y + 1, 30 * sc, 9 * sc); ctx.stroke(); ctx.restore(); }
    }
    ctx.globalAlpha = u.fade * (hero && u.alive && B.acted[i] && !B.over ? 0.72 : 1);
    if (u.dead) { ctx.save(); ctx.translate(x, y); ctx.rotate((1 - u.fade) * (hero ? -0.9 : 0.9)); ctx.translate(-x, -y); }
    drawUnit(ctx, u.key, x, y, sc, t, { act, wind: u.windupT ? Math.min(1, u.windupT * 3) : 0 }, hero ? 1 : -1);
    if (u.dead) ctx.restore();
    if (u.flash > 0) { ctx.globalAlpha = u.flash * 0.55; ctx.fillStyle = '#fff'; ell(ctx, x, y - 26 * sc, 26 * sc, 24 * sc); ctx.fill(); }
    if (u.pop > 0) { ctx.globalAlpha = u.pop * 0.5; ctx.fillStyle = '#7dff9a'; ell(ctx, x, y - 26 * sc, 30 * sc, 28 * sc); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (!u.alive && u.fade < 1) continue;
    // health bar and status icons
    const bw = (u.boss ? 74 : 54) * sc, top = y - (u.boss ? 92 : u.key === 'brute' ? 80 : 66) * sc;
    hpBar(x - bw / 2, top, bw, u, hero);
    if (u.boss) txt(u.name.toUpperCase(), x, top - 7, 10, '#ffb0a0', 800);
    const ic = [];
    if (u.guard > 0) ic.push(['guard', '#9fd4ff']);
    if (u.sharpen) ic.push(['sharpen', '#ffb36b']);
    if (u.stun > 0) ic.push(['stun', '#ffe07a']);
    if (u.bleed > 0) ic.push(['bleed', '#ff6a7a']);
    if (u.weak > 0) ic.push(['weak', '#c88aff']);
    if (u.windup && u.alive) ic.push(['windup', '#ff5a4a']);
    ic.forEach(([s, col], k) => { const ix = x + bw / 2 + 10 + k * 16; ctx.fillStyle = 'rgba(8,11,20,.9)'; ell(ctx, ix, top + 2.5, 7.5, 7.5); ctx.fill(); ctx.strokeStyle = hexA(col, 0.5); ctx.lineWidth = 1; ell(ctx, ix, top + 2.5, 7.5, 7.5); ctx.stroke(); glyph(s, ix, top + 2.5, 0.75, col); });
  }
  // effects
  for (const f of V.fx) {
    const k = f.t / f.life;
    if (f.shot) { const x = mix(f.x0, f.x1, ease(k)), y = mix(f.y0, f.y1, ease(k)) - Math.sin(Math.PI * k) * 24; ctx.globalAlpha = 1; ctx.fillStyle = f.col; ctx.shadowColor = f.col; ctx.shadowBlur = 10; ell(ctx, x, y, f.r, f.r); ctx.fill(); ctx.shadowBlur = 0; continue; }
    ctx.globalAlpha = 1 - k; ctx.fillStyle = f.col; ell(ctx, f.x, f.y, f.r * (1 - k * 0.5), f.r * (1 - k * 0.5)); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of V.floats) { const k = f.t / f.life; ctx.globalAlpha = 1 - k * k; txt(f.s, f.x, f.y, f.size * (1 + 0.3 * Math.max(0, 0.15 - f.t) / 0.15), f.col); }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (V.flash > 0) { ctx.fillStyle = `rgba(255,240,200,${V.flash * 0.35})`; ctx.fillRect(0, 0, W, H); }

  // top: stage, wave and what to do
  const tp = safeTop() + 30;
  if (!V.result) txt(`STAGE ${V.s} · WAVE ${B.wave + 1} OF ${B.waves.length}`, W / 2 + 18, tp - 2, 11, 'rgba(255,255,255,.6)', 800);
  let hint = '';
  if (idle && sel) {
    const sp = C.HEROES[sel.key].support;
    hint = `${sel.name}: tap a foe, or a friend to ${sp.name}`;
    if (B.round === 1 && V.s === 1 && B.wave === 0) hint = 'Tap a rat to attack it!';
  } else if (!B.over && busy() && !C.heroesLeft(B) && V.q.length) hint = "The Gnawband's turn";
  if (hint) txt(hint, W / 2 + 18, tp + 20, 12.5, '#fff', 700);

  drawSpirit(L); drawCards(L);
  if (V.banner) {
    const b = V.banner, k = b.t / b.life, a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
    ctx.globalAlpha = a; const y = L.fTop + (L.fBot - L.fTop) * 0.42;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 18; txt(b.small ? b.text : b.text.toUpperCase(), W / 2, y, b.small ? 20 : 30, b.col); ctx.restore();
    if (b.sub) txt(b.sub.toUpperCase(), W / 2, y + 22, 11, 'rgba(255,255,255,.7)', 800);
    ctx.globalAlpha = 1;
  }
  if (V.newFoes.length && !V.result && V.waveIntro <= 0) drawNewFoe(L);
  if (V.result) drawResult(L);
}
function drawSpirit(L) {
  const x = 16, w = W - 32, y = L.spiritY, k = clamp(V.spirit / C.SPIRIT_MAX, 0, 1), full = B.spirit >= C.SPIRIT_MAX;
  txt(full ? 'SPIRIT FULL · TAP A SPECIAL' : 'SPIRIT', x, y + 6, 9.5, full ? '#ffe07a' : '#8d97b3', 800, 'left');
  if (!full) txt(`${Math.round(k * 100)}%`, x + w, y + 6, 9.5, '#8d97b3', 800, 'right');
  ctx.fillStyle = 'rgba(4,6,12,.7)'; rr(x, y + 11, w, 5, 2.5); ctx.fill();
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#ff9a3d'); g.addColorStop(1, '#ffe07a');
  ctx.save(); if (full) { ctx.shadowColor = '#ffd060'; ctx.shadowBlur = 10 + 5 * Math.sin(clock * 6); } ctx.fillStyle = g; rr(x, y + 11, w * k, 5, 2.5); ctx.fill(); ctx.restore();
}
function cardRect(i, L) { const n = B.heroes.length, gap = 8, w = (W - 24 - gap * (n - 1)) / n; return { x: 12 + i * (w + gap), y: L.cardsY, w, h: L.cardsH }; }
function drawCards(L) {
  const full = B.spirit >= C.SPIRIT_MAX, idle = !busy() && !B.over && !V.result;
  B.heroes.forEach((h, i) => {
    const r = cardRect(i, L), ready = h.alive && !B.acted[i] && !(h.stun > 0), isSel = idle && i === V.sel, col = HEROESCOL[h.key];
    ctx.save();
    if (isSel) { ctx.shadowColor = col; ctx.shadowBlur = 16; }
    ctx.fillStyle = 'rgba(8,11,20,.9)'; rr(r.x, r.y, r.w, r.h, 16); ctx.fill(); ctx.restore();
    ctx.strokeStyle = isSel ? col : ready ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.07)'; ctx.lineWidth = isSel ? 1.8 : 1; rr(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 16); ctx.stroke();
    ctx.save(); rr(r.x, r.y, r.w, r.h, 16); ctx.clip();
    const gl = ctx.createRadialGradient(r.x + 26, r.y + 52, 0, r.x + 26, r.y + 52, 40); gl.addColorStop(0, hexA(col, h.alive ? 0.22 : 0.06)); gl.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = gl; ctx.fillRect(r.x, r.y, 80, r.h);
    ctx.globalAlpha = h.alive ? (B.acted[i] && !B.over ? 0.55 : 1) : 0.3; drawUnit(ctx, h.key, r.x + 26, r.y + 66, 0.62, clock, {}, 1); ctx.globalAlpha = 1; ctx.restore();
    txt(h.name.toUpperCase(), r.x + r.w - 10, r.y + 21, 12, '#fff', 800, 'right');
    const state = !h.alive ? ['FALLEN', '#ff8a7a'] : h.stun > 0 ? ['STUNNED', '#ffe07a'] : B.acted[i] ? ['DONE', '#6f7896'] : ['READY', '#7dffb0'];
    txt(state[0], r.x + r.w - 10, r.y + 35, 9, state[1], 800, 'right');
    txt(String(Math.ceil(h.disp)), r.x + r.w - 10, r.y + 61, 16, '#fff', 800, 'right');
    hpBar(r.x + 52, r.y + 68, r.w - 62, h, true);
    if (full && ready) {
      const by = r.y + r.h - 30;
      ctx.save(); ctx.shadowColor = '#ffd060'; ctx.shadowBlur = 10 + 5 * Math.sin(clock * 6);
      ctx.fillStyle = 'rgba(40,28,8,.95)'; rr(r.x + 6, by, r.w - 12, 24, 12); ctx.fill(); ctx.restore();
      ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 1.5; rr(r.x + 6.75, by + 0.75, r.w - 13.5, 22.5, 11.5); ctx.stroke();
      const nm = C.HEROES[h.key].special.name.toUpperCase(), fs = r.w < 115 ? 9.5 : 10.5; ctx.font = `800 ${fs}px ${FONT}`; const tw = ctx.measureText(nm).width;
      glyph('spark', r.x + r.w / 2 - tw / 2 - 7, by + 12, 0.85, '#ffd34a'); txt(nm, r.x + r.w / 2 + 6, by + 16, fs, '#ffe9b0', 800);
    } else txt(C.HEROES[h.key].support.name.toUpperCase() + ' A FRIEND', r.x + r.w / 2, r.y + r.h - 13, 8.5, 'rgba(255,255,255,.32)', 800);
  });
}
function drawNewFoe(L) {
  const key = V.newFoes[0], d = C.FOES[key], pw = Math.min(330, W - 40), ph = 230, px = W / 2 - pw / 2, py = L.fTop + 20;
  ctx.fillStyle = 'rgba(3,5,10,.65)'; ctx.fillRect(0, 0, W, H);
  panel(px, py, pw, ph, 22);
  const gl = ctx.createRadialGradient(W / 2, py + 110, 0, W / 2, py + 110, 90); gl.addColorStop(0, 'rgba(255,140,90,.18)'); gl.addColorStop(1, 'rgba(255,140,90,0)'); ctx.fillStyle = gl; ctx.fillRect(px, py, pw, ph);
  txt(d.boss ? 'BOSS' : 'NEW FOE', W / 2, py + 28, 11, '#ff9a6a', 800);
  drawUnit(ctx, key, W / 2, py + 136, d.boss ? 0.95 : 1.3, clock, {}, -1);
  txt(d.name.toUpperCase(), W / 2, py + 160, 20, '#fff');
  wrap(d.tip, W / 2, py + 182, pw - 40, 12.5, '#a6b0c8');
  pulse('TAP TO FIGHT', W / 2, py + ph + 34, 16);
}
function wrap(s, x, y, w, size, col, lh = size * 1.35) {
  ctx.font = `600 ${size}px ${FONT}`;
  const words = s.split(' '); let line = '', n = 0;
  for (const wd of words) { const tst = line ? line + ' ' + wd : wd; if (ctx.measureText(tst).width > w && line) { txt(line, x, y + n * lh, size, col, 600); n++; line = wd; } else line = tst; }
  if (line) txt(line, x, y + n * lh, size, col, 600);
  return n + 1;
}
function drawResult(L) {
  const R = V.result, k = ease(V.resultT / 0.4), pw = Math.min(350, W - 28), px = W / 2 - pw / 2;
  ctx.fillStyle = `rgba(3,5,10,${0.72 * k})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k;
  let y = safeTop() + 70;
  txt(`STAGE ${V.s}`, W / 2, y - 30, 11, '#8d97b3', 800);
  ctx.save(); ctx.shadowColor = R.win ? 'rgba(255,200,90,.55)' : 'rgba(255,100,80,.45)'; ctx.shadowBlur = 22;
  txt(R.win ? 'VICTORY' : 'DEFEATED', W / 2, y + 4, 38, R.win ? '#fff' : '#ff9a8a'); ctx.restore();
  y += 18;
  if (R.win) {
    for (let i = 0; i < 3; i++) { const sk = ease((V.resultT - 0.35 - i * 0.28) / 0.25); if (sk <= 0) { star(W / 2 + (i - 1) * 44, y + 26, 1.7, false); continue; } const s = 1.7 * (1 + 0.4 * (1 - sk)); star(W / 2 + (i - 1) * 44, y + 26 - (i === 1 ? 6 : 0), s, i < R.stars); if (sk < 1 && sk > 0.9 && i < R.stars && !R['ding' + i]) { R['ding' + i] = 1; Arcade.tone(880 + i * 220, 0.12, 'triangle', 0.1); } }
    y += 58;
  } else { y += 14; wrap(loseTip(), W / 2, y, pw - 30, 13, '#a6b0c8'); y += 52; }
  // XP for each hero
  const rows = Object.keys(R.ups), boxH = 30 + rows.length * 34; panel(px, y, pw, boxH, 18);
  txt(`+${R.xp} XP`, px + pw - 16, y + 21, 12, '#9fd4ff', 800, 'right'); txt('HEROES', px + 16, y + 21, 10, '#7f89a6', 800, 'left');
  rows.forEach((key, i) => {
    const u = R.ups[key], h = save.h[key], ry = y + 32 + i * 34;
    drawUnit(ctx, key, px + 28, ry + 28, 0.42, clock, {}, 1);
    txt(C.HEROES[key].name, px + 54, ry + 14, 13, '#fff', 800, 'left');
    const bx = px + 54, bw = pw - 134, fk = clamp(ease((V.resultT - 0.6) / 0.8), 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(bx, ry + 21, bw, 4, 2); ctx.fill();
    ctx.fillStyle = '#7dc8ff'; rr(bx, ry + 21, bw * (h.lv >= C.MAX_LV ? 1 : clamp(h.xp / C.xpNeed(h.lv), 0, 1)) * fk, 4, 2); ctx.fill();
    txt(`LV ${h.lv}`, px + pw - 16, ry + 19, 14, '#fff', 800, 'right');
    if (u.to > u.from && fk >= 1) txt('LEVEL UP', px + pw - 16, ry + 32, 9, '#7dffb0', 800, 'right');
  });
  y += boxH + 14;
  if (R.win) {
    const items = Object.entries(R.drops).filter(([, n]) => n > 0);
    let x = W / 2 - (items.length * 70) / 2 + 35;
    for (const [kind, n] of items) { icon(kind, x - 14, y + 12, 1.05); txt(`+${n}`, x + 2, y + 17, 15, '#fff', 800, 'left'); x += 70; }
    y += 34;
    if (V.resultT > 1.4) drawWheel(L, y);
  } else if (V.resultT > 0.8) {
    const bw = (pw - 20) / 3;
    button(px, y + 6, bw, 50, 'RETRY', '#ffb36b', () => startBattle(V.s), { size: 15 });
    button(px + bw + 10, y + 6, bw, 50, 'HEROES', '#9fd4ff', () => openHeroes(), { size: 15 });
    button(px + 2 * (bw + 10), y + 6, bw, 50, 'MAP', '#8d97b3', () => toMap(), { size: 15 });
  }
  ctx.globalAlpha = 1;
}
function loseTip() {
  const tips = ['Upgrade weapons and armor in Heroes. Coins, wood and iron come from every win.', 'Replay an earlier stage for XP and loot, then come back stronger.',
    'Guard the hero a Brute is glaring at, and take out Mossmancers first.', 'Save your Spirit for a big moment: Bloom heals everyone at once.'];
  return tips[(save.battles + V.s) % tips.length];
}
function drawWheel(L, y0) {
  const R = V.result, n = R.wheel.length, golden = R.stars === 3, r = Math.min(112, (L.bot - y0 - 110) / 2), cx = W / 2, cy = y0 + 20 + r;
  if (r < 50) return;
  txt(golden ? '3 STARS · GOLDEN WHEEL' : 'LOOT WHEEL', cx, y0 + 6, 11, golden ? '#ffd34a' : '#8d97b3', 800);
  const cols = golden ? ['#f0c25a', '#d9a23e'] : ['#1d2538', '#161d2e'];
  ctx.save(); if (golden) { ctx.shadowColor = 'rgba(255,190,60,.55)'; ctx.shadowBlur = 26; }
  ctx.fillStyle = '#0a0d16'; ell(ctx, cx, cy, r + 6, r + 6); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(R.angle);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU - Math.PI / 2, a1 = ((i + 1) / n) * TAU - Math.PI / 2;
    ctx.fillStyle = R.wheel[i].kind === 'gem' ? (golden ? '#9a5ae0' : '#2e2050') : cols[i % 2];
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = golden ? 'rgba(110,64,8,.45)' : 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r); ctx.stroke();
    ctx.save(); ctx.rotate((a0 + a1) / 2); ctx.translate(r * 0.66, 0); ctx.rotate(Math.PI / 2);
    icon(R.wheel[i].kind, 0, -8, 0.95); txt(String(R.wheel[i].n), 0, 14, 12, golden && R.wheel[i].kind !== 'gem' ? '#3a2206' : '#fff', 800);
    ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle = golden ? '#fff0b8' : 'rgba(255,255,255,.3)'; ctx.lineWidth = golden ? 2.5 : 1.5; ell(ctx, cx, cy, r, r); ctx.stroke();
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU - Math.PI / 2 + R.angle; ctx.fillStyle = golden ? '#fff6d8' : 'rgba(255,255,255,.5)'; ell(ctx, cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3), 1.6, 1.6); ctx.fill(); }
  ctx.fillStyle = '#0a0d16'; ell(ctx, cx, cy, 15, 15); ctx.fill(); ctx.strokeStyle = golden ? '#ffd34a' : 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.5; ell(ctx, cx, cy, 15, 15); ctx.stroke();
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx - 10, cy - r - 13); ctx.lineTo(cx + 10, cy - r - 13); ctx.lineTo(cx, cy - r + 9); ctx.closePath(); ctx.fill(); ctx.restore();
  const by = cy + r + 16, bw = Math.min(260, W - 60);
  if (!R.spin) button(cx - bw / 2, by, bw, 52, 'SPIN', '#ffd34a', spinWheel, { glow: true, size: 19 });
  else if (R.spin.done) {
    const p = R.wheel[R.spin.i];
    ctx.fillStyle = 'rgba(8,11,20,.85)'; ell(ctx, cx, cy, 52, 52); ctx.fill();
    icon(p.kind, cx - 22, cy, 1.4); txt(`+${p.n}`, cx - 6, cy + 8, 24, '#fff', 800, 'left');
    const next = V.s + 1 <= C.STAGES && V.s + 1 <= save.cleared + 1;
    if (next) { const hw = (bw - 10) / 2; button(cx - bw / 2, by, hw, 52, 'MAP', '#8d97b3', toMap, { size: 15 }); button(cx - bw / 2 + hw + 10, by, hw, 52, 'NEXT STAGE', '#7dffb0', () => openStage(V.s + 1), { size: 15, glow: true }); }
    else button(cx - bw / 2, by, bw, 52, 'CONTINUE', '#7dffb0', toMap, { size: 15 });
  }
}
function toMap() { screen = 'map'; B = null; V = null; scrollToNext(); }

// ---------------------------------------------------------------- the map
let mapScroll = 0, mapVel = 0, drag = null;
const GAP = 100;
const mapBase = () => H - safeBottom() - 170;
const maxScroll = () => Math.max(0, (C.STAGES - 1) * GAP - (mapBase() - safeTop() - 130));
const nodePos = (s) => ({ x: W / 2 + Math.sin(s * 1.15) * W * 0.25, y: mapBase() - (s - 1) * GAP + mapScroll });
function scrollToNext() { const n = Math.min(C.STAGES, save.cleared + 1); mapScroll = clamp((n - 1) * GAP - (mapBase() - H * 0.5), 0, maxScroll()); }
const MAPCOL = [['#22301f', '#16201a', '#ffd166'], ['#1a2436', '#121a2a', '#8fd4ff'], ['#1c1418', '#0e0a0e', '#6fe8c0']];
const canUpgrade = () => C.partyAt(save.cleared + 1).some((k) => ['weapon', 'armor'].some((sl) => { const t = save.h[k][sl]; if (t >= C.MAX_TIER) return false; const c = C.gearCost(t); return save.coins >= c.coins && save.wood >= c.wood && save.iron >= c.iron && save.gem >= c.gem; }));
function drawMap() {
  const t = clock;
  ctx.fillStyle = '#0a0d14'; ctx.fillRect(0, 0, W, H);
  // the three chapters, bottom to top, each a dusky band with its own scenery down the sides
  C.CHAPTERS.forEach((ch, ci) => {
    const y0 = nodePos(ch.first).y + GAP / 2 + (ci === 0 ? 400 : 0), y1 = nodePos(ch.last).y - GAP / 2 - (ci === 2 ? 400 : 0);
    if (y0 < -10 || y1 > H + 10) return;
    const g = ctx.createLinearGradient(0, y1, 0, y0); g.addColorStop(0, MAPCOL[ci][1]); g.addColorStop(1, MAPCOL[ci][0]);
    ctx.fillStyle = g; ctx.fillRect(0, y1, W, y0 - y1 + 1);
    const r = C.seeded(ci * 31 + 7);
    for (let i = 0; i < 34; i++) {
      const x = r() * W, y = y1 + r() * (y0 - y1), side = Math.abs(x - W / 2) > W * 0.3, s = 0.7 + r() * 0.6;
      if (!side || y < -40 || y > H + 40) continue;
      if (ci === 0) {
        ctx.fillStyle = '#0f1810'; ctx.fillRect(x - 1.5 * s, y - 2, 3 * s, 12 * s);
        ell(ctx, x, y - 8 * s, 14 * s, 12 * s); ctx.fill(); ell(ctx, x - 8 * s, y - 2 * s, 9 * s, 8 * s); ctx.fill(); ell(ctx, x + 8 * s, y - 3 * s, 10 * s, 8 * s); ctx.fill();
        ctx.strokeStyle = 'rgba(255,200,120,.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y - 8 * s, 13 * s, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
      } else if (ci === 1) {
        ctx.fillStyle = 'rgba(120,180,230,.08)'; ell(ctx, x, y, 26 * s, 7 * s); ctx.fill();
        ctx.strokeStyle = 'rgba(160,210,255,.14)'; ctx.lineWidth = 1; ell(ctx, x, y, 18 * s, 4.5 * s); ctx.stroke();
        ctx.strokeStyle = '#0a1018'; ctx.lineWidth = 1.6; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x + 20 + k * 4, y + 2); ctx.quadraticCurveTo(x + 21 + k * 4, y - 8, x + 18 + k * 4, y - 18 * s); ctx.stroke(); }
      } else {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gl = ctx.createRadialGradient(x, y - 6, 0, x, y - 6, 20 * s); gl.addColorStop(0, 'rgba(111,232,192,.3)'); gl.addColorStop(1, 'rgba(111,232,192,0)'); ctx.fillStyle = gl; ctx.fillRect(x - 20 * s, y - 26 * s, 40 * s, 40 * s); ctx.restore();
        ctx.fillStyle = '#d8e4dc'; ctx.fillRect(x - 1, y - 6 * s, 2, 7 * s); ctx.fillStyle = '#6fe8c0'; ell(ctx, x, y - 6 * s, 6 * s, 3.4 * s); ctx.fill();
      }
    }
    // drifting motes: pollen, fireflies, spores
    for (let i = 0; i < 10; i++) {
      const bx = (r() * W + Math.sin(t * 0.4 + i) * 14), by = y1 + r() * (y0 - y1) + Math.cos(t * 0.5 + i * 2) * 10;
      if (by < -10 || by > H + 10) continue;
      ctx.fillStyle = hexA(MAPCOL[ci][2], 0.35 + 0.35 * Math.sin(t * 2 + i * 3)); ell(ctx, bx, by, 1.4, 1.4); ctx.fill();
    }
    const ly = nodePos(ch.first).y + 54;
    if (ly > -20 && ly < H + 20) {
      const label = `CHAPTER ${ci + 1} · ${ch.name.toUpperCase()}`; ctx.font = `800 11px ${FONT}`; const lw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(W / 2 - lw / 2 - 46, ly - 4, 32, 1); ctx.fillRect(W / 2 + lw / 2 + 14, ly - 4, 32, 1);
      txt(label, W / 2, ly, 11, '#a6b0c8', 800);
    }
  });
  // the trail
  for (let s = 1; s < C.STAGES; s++) {
    const a = nodePos(s), b = nodePos(s + 1);
    if (Math.max(a.y, b.y) < -40 || Math.min(a.y, b.y) > H + 40) continue;
    ctx.save(); ctx.setLineDash([2, 8]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = s < save.cleared + 1 ? 'rgba(255,214,140,.75)' : 'rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + (s % 2 ? 30 : -30), (a.y + b.y) / 2, b.x, b.y); ctx.stroke(); ctx.restore();
  }
  const next = Math.min(C.STAGES, save.cleared + 1);
  for (let s = 1; s <= C.STAGES; s++) {
    const p = nodePos(s); if (p.y < -50 || p.y > H + 50) continue;
    const boss = C.isBoss(s), open = s <= save.cleared + 1, r = boss ? 30 : 23, st = save.stars[s] || 0, done = s < next || save.cleared >= C.STAGES;
    const acc = boss ? '#ff7a6a' : done ? '#ffd166' : '#ffffff';
    if (s === next && save.cleared < C.STAGES) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 2.2); gl.addColorStop(0, hexA(boss ? '#ff7a6a' : '#ffd166', 0.3 + 0.12 * Math.sin(t * 3))); gl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gl; ctx.fillRect(p.x - r * 2.2, p.y - r * 2.2, r * 4.4, r * 4.4); ctx.restore();
      ctx.strokeStyle = hexA(boss ? '#ff7a6a' : '#ffd166', 0.5 + 0.3 * Math.sin(t * 3)); ctx.lineWidth = 1.5; ell(ctx, p.x, p.y, r + 7, r + 7); ctx.stroke();
    }
    ctx.fillStyle = open ? 'rgba(8,11,20,.94)' : 'rgba(8,11,20,.7)'; ell(ctx, p.x, p.y, r, r); ctx.fill();
    ctx.strokeStyle = open ? hexA(acc, done || boss ? 0.9 : 0.75) : 'rgba(255,255,255,.12)'; ctx.lineWidth = open ? 2 : 1; ell(ctx, p.x, p.y, r, r); ctx.stroke();
    if (!open) glyph('lock', p.x, p.y + 1, 1, 'rgba(255,255,255,.28)');
    else if (boss) { ctx.save(); ell(ctx, p.x, p.y, r - 2, r - 2); ctx.clip(); drawUnit(ctx, C.chapterOf(s).boss, p.x, p.y + 22, 0.4, t, {}, -1); ctx.restore(); }
    else txt(String(s), p.x, p.y + 7, 19, '#fff', 800);
    if (st || (open && done)) for (let i = 0; i < 3; i++) star(p.x + (i - 1) * 15, p.y + r + 11 - (i === 1 ? 2 : 0), 0.7, i < st);
    if (boss && open) txt('BOSS', p.x, p.y - r - 9, 10, '#ff9a8a', 800);
  }
  // your party, waiting at the next stage
  const np = nodePos(next);
  if (save.cleared < C.STAGES) drawUnit(ctx, 'bramble', np.x - 48, np.y + 16, 0.72, t, {}, 1);
  else txt('THE MEADOW IS SAFE', W / 2, safeTop() + 120, 20, '#ffd166');
  // top: what you own, fading out the trail behind it
  const tg = ctx.createLinearGradient(0, 0, 0, safeTop() + 70); tg.addColorStop(0, 'rgba(10,13,20,.95)'); tg.addColorStop(1, 'rgba(10,13,20,0)'); ctx.fillStyle = tg; ctx.fillRect(0, 0, W, safeTop() + 70);
  const ty = safeTop() + 14, items = [['coins', save.coins], ['wood', save.wood], ['iron', save.iron], ['gem', save.gem]];
  const cw = (W - 70) / 4;
  items.forEach(([k, n], i) => { const x = 66 + cw * i; icon(k, x + 10, ty + 17, 0.85); txt(fmt(n), x + 24, ty + 23, 15, '#fff', 800, 'left'); });
  // bottom: heroes and fight
  const by = H - safeBottom() - 72, bw = (W - 36) / 2;
  const bg = ctx.createLinearGradient(0, by - 60, 0, H); bg.addColorStop(0, 'rgba(10,13,20,0)'); bg.addColorStop(0.45, 'rgba(10,13,20,.92)'); bg.addColorStop(1, 'rgba(10,13,20,1)'); ctx.fillStyle = bg; ctx.fillRect(0, by - 60, W, H - by + 60);
  button(12, by, bw, 56, 'HEROES', '#9fd4ff', () => openHeroes(), { size: 17 });
  if (canUpgrade()) { ctx.fillStyle = '#ff5a6a'; ell(ctx, 12 + bw - 10, by + 10, 4.5, 4.5); ctx.fill(); }
  if (save.cleared < C.STAGES) button(24 + bw, by, bw, 56, `STAGE ${next}`, '#7dffb0', () => openStage(next), { glow: true, size: 17 });
  else button(24 + bw, by, bw, 56, `${totalStars()} / 90 STARS`, '#ffd34a', () => openStage(C.STAGES), { size: 15 });
}
const fmt = (n) => (n >= 10000 ? (n / 1000).toFixed(0) + 'k' : String(n));

// ---------------------------------------------------------------- sheets: a stage, and your heroes
const ICONS = {
  coins: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10.6" r="8" fill="#c98a1a"/><circle cx="10" cy="9.6" r="8" fill="#ffd34a"/></svg>',
  wood: '<svg viewBox="0 0 20 20"><rect x="1" y="5" width="18" height="10" rx="5" fill="#8a5a30"/><ellipse cx="16" cy="10" rx="3.5" ry="5" fill="#e0b070"/></svg>',
  iron: '<svg viewBox="0 0 20 20"><path d="M1 15l3-9h12l3 9z" fill="#6c7684"/><rect x="5" y="6" width="10" height="3" fill="#b8c2d0"/></svg>',
  gem: '<svg viewBox="0 0 20 20"><path d="M10 2l7 6-7 10-7-10z" fill="#b06aff"/><path d="M10 2l3 6H7z" fill="#e6ccff"/></svg>',
};
const cost = (c) => ['coins', 'wood', 'iron', 'gem'].filter((k) => c[k]).map((k) => `<span class="bb-c${save[k] < c[k] ? ' short' : ''}">${ICONS[k]}${c[k]}</span>`).join('');
function paintCanvases(root) {
  root.querySelectorAll('canvas[data-unit]').forEach((cn) => {
    const g = cn.getContext('2d'), w = cn.width, h = cn.height, key = cn.dataset.unit, foe = !C.HEROES[key];
    g.clearRect(0, 0, w, h);
    const sc = (h / 80) * (C.FOES[key] && C.FOES[key].boss ? 0.78 : key === 'brute' ? 0.9 : 1.05);
    drawUnit(g, key, w / 2 + (foe ? -4 : 4) * sc, h - 6 * (h / 80), sc, 1.2, {}, foe ? -1 : 1);
  });
}
function openStage(s) {
  if (screen === 'battle' && V && V.result) toMap();
  catchUp();
  const ch = C.chapterOf(s), waves = C.stageWaves(s), first = s > save.cleared, party = C.partyAt(s);
  const keys = [...new Set(waves.flat())], lv = Math.round(party.reduce((a, k) => a + save.h[k].lv, 0) / party.length), sug = Math.max(1, Math.round(s * 0.95));
  const newHero = C.ORDER.find((k) => C.HEROES[k].joins === s);
  const html = `<div class="bb-st">
    <div class="bb-sub">${ch.name}${C.isBoss(s) ? ' · <b>BOSS</b>' : ''} · ${waves.length} waves</div>
    <div class="bb-stars">${[0, 1, 2].map((i) => `<i class="${i < (save.stars[s] || 0) ? 'on' : ''}"><svg viewBox="0 0 20 20"><path d="M10 .5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L10 15.2l-5.9 3.3 1.3-6.6L.5 7.4l6.6-.8z" fill="currentColor"/></svg></i>`).join('')}</div>
    ${newHero ? `<div class="bb-join"><canvas data-unit="${newHero}" width="120" height="120"></canvas><div><b>${C.HEROES[newHero].name} joins you!</b><span>${C.HEROES[newHero].role}</span></div></div>` : ''}
    <div class="bb-waves">${waves.map((w, i) => `<div class="bb-wave"><em>${i + 1}</em>${w.map((k) => `<canvas data-unit="${k}" width="132" height="132"></canvas>`).join('')}</div>`).join('')}</div>
    <div class="bb-foes">${keys.filter((k) => !save.seen[k] || C.FOES[k].boss).map((k) => `<div class="bb-foe"><b>${C.FOES[k].name}${save.seen[k] ? '' : ' <em>NEW</em>'}</b><span>${C.FOES[k].tip}</span></div>`).join('')}</div>
    <div class="bb-info"><span>Your level <b class="${lv < sug - 2 ? 'low' : ''}">${lv}</b></span><span>Suggested <b>${sug}</b></span><span>XP <b>+${Math.round(C.stageXp(s) * (first ? 1 : 0.4))}</b></span></div>
    <button class="bb-go">FIGHT</button></div>`;
  const sh = Arcade.sheet(`STAGE ${s}`, html, { cls: 'bb-sheet', onClose: () => { if (menu === sh) menu = null; } });
  menu = sh;
  paintCanvases(sh.el);
  sh.el.querySelector('.bb-go').onclick = () => { Arcade.buzz('click'); sh.close(true); menu = null; startBattle(s); };
}
let heroTab = 'bramble';
function openHeroes(from) {
  catchUp();
  const party = C.partyAt(save.cleared + 1);
  if (!party.includes(heroTab)) heroTab = party[0];
  Arcade.track('burrow_heroes_open', { from: screen });
  const body = () => {
    const k = heroTab, d = C.HEROES[k], h = save.h[k], st = C.heroStats(k, h), need = C.xpNeed(h.lv);
    const gear = (slot, label, stat) => {
      const t = h[slot], max = t >= C.MAX_TIER, c = max ? null : C.gearCost(t);
      const ok = c && ['coins', 'wood', 'iron', 'gem'].every((r) => save[r] >= c[r]);
      return `<div class="bb-g"><div class="bb-gi ${slot}"></div><div class="bb-gt"><b>${C.TIER_NAMES[t]} ${label}</b><span>+${Math.round((C.gearMul(t) - 1) * 100)}% ${stat}${max ? '' : ` → +${Math.round((C.gearMul(t + 1) - 1) * 100)}%`}</span>${max ? '' : `<div class="bb-cost">${cost(c)}</div>`}</div>
        ${max ? '<em class="bb-max">MAX</em>' : `<button class="bb-up${ok ? '' : ' off'}" data-up="${slot}">FORGE</button>`}</div>`;
    };
    return `<div class="bb-res">${['coins', 'wood', 'iron', 'gem'].map((r) => `<span>${ICONS[r]}${save[r]}</span>`).join('')}</div>
      <div class="bb-tabs">${C.ORDER.map((x) => party.includes(x) ? `<button data-h="${x}" class="${x === k ? 'on' : ''}">${C.HEROES[x].name}</button>` : `<button disabled><svg class="bb-i" viewBox="0 0 16 16"><path d="M4.5 7V5.5a3.5 3.5 0 0 1 7 0V7" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3" y="7" width="10" height="7.5" rx="2" fill="currentColor"/></svg> Stage ${C.HEROES[x].joins}</button>`).join('')}</div>
      <div class="bb-hero"><canvas data-unit="${k}" width="200" height="200"></canvas><div class="bb-ht"><b>${d.name}</b><span>${d.role}</span>
        <div class="bb-lv">Level ${h.lv}<i><u style="width:${h.lv >= C.MAX_LV ? 100 : Math.round((h.xp / need) * 100)}%"></u></i><small>${h.lv >= C.MAX_LV ? 'max level' : `${h.xp} / ${need} XP`}</small></div>
        <div class="bb-sts"><span><svg class="bb-i" viewBox="0 0 16 16"><path d="M8 14S1.5 10 1.5 5.6A3.3 3.3 0 0 1 8 4a3.3 3.3 0 0 1 6.5 1.6C14.5 10 8 14 8 14z" fill="#ff7a8a"/></svg> ${st.hp}</span><span><svg class="bb-i" viewBox="0 0 16 16"><path d="M5.5 10.5L14 2M2.5 7.5l6 6M5 11l-3 3" fill="none" stroke="#ffb36b" stroke-width="1.9" stroke-linecap="round"/></svg> ${st.atk}</span></div></div></div>
      <div class="bb-moves"><div><b>Attack</b><span>${d.attack}</span></div><div><b>${d.support.name}</b><span>${d.support.desc}</span></div><div class="sp"><b><svg class="bb-i" viewBox="0 0 16 16"><path d="M8 1l1.6 5.4L15 8l-5.4 1.6L8 15l-1.6-5.4L1 8l5.4-1.6z" fill="currentColor"/></svg> ${d.special.name}</b><span>${d.special.desc}</span></div></div>
      <div class="bb-label">FORGE</div>${gear('weapon', 'weapon', 'attack')}${gear('armor', 'armor', 'health')}`;
  };
  const sh = Arcade.sheet('HEROES', body(), { cls: 'bb-sheet', back: from === 'menu' ? () => openMenu() : null, onClose: () => { if (menu === sh) menu = null; } });
  menu = sh;
  const wire = () => {
    paintCanvases(sh.el);
    sh.el.querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => { heroTab = b.dataset.h; Arcade.buzz('click'); refresh(); }; });
    sh.el.querySelectorAll('[data-up]').forEach((b) => {
      b.onclick = () => {
        const h = save.h[heroTab], slot = b.dataset.up, c = C.gearCost(h[slot]);
        if (!['coins', 'wood', 'iron', 'gem'].every((r) => save[r] >= c[r])) { Arcade.buzz('nope'); b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); return; }
        for (const r of ['coins', 'wood', 'iron', 'gem']) save[r] -= c[r];
        h[slot]++; persist();
        Arcade.track('burrow_upgrade', { hero: heroTab, slot, tier: h[slot], coins: c.coins });
        Arcade.buzz('win'); Arcade.noise(0.15, 0.1, 3000); Arcade.tone(660, 0.08, 'square', 0.06); Arcade.tone(990, 0.14, 'triangle', 0.08, 0, 0.08);
        refresh(); const g = sh.el.querySelector(`[data-up="${slot}"]`) || sh.el.querySelector('.bb-max'); if (g) g.closest('.bb-g').classList.add('pop');
      };
    });
  };
  const refresh = () => { const sc = sh.el.querySelector('.arc-body').scrollTop; sh.el.querySelector('.arc-body').innerHTML = body(); sh.el.querySelector('.arc-body').scrollTop = sc; wire(); };
  wire();
}
function openGuide(from) {
  const sh = Arcade.sheet('HOW TO PLAY', `<div class="bb-guide">
    <p><b>Your turn.</b> Each hero acts once. The glowing card is up next: tap a foe to attack it, or tap a friend to use the hero's support move. Tap a card to pick a different hero.</p>
    <p><b>Spirit.</b> Fighting fills the Spirit meter. When it's full, tap the glowing special on a card for that hero's special: Spine Storm, Fox Fire or Bloom.</p>
    <p><b>Their turn.</b> Then every foe acts. Watch for a Brute winding up and Guard the hero it's glaring at.</p>
    <p><b>Stars.</b> 3 stars if nobody falls. 3 stars also turns the loot wheel gold.</p>
    <p><b>Getting stronger.</b> Heroes level up from XP. In Heroes, forge better weapons and armor with coins, wood, iron and gems. Stuck? Replay an earlier stage.</p></div>`,
  { cls: 'bb-sheet', back: from === 'menu' ? () => openMenu() : null, onClose: () => { if (menu === sh) menu = null; } });
  menu = sh;
}
function openMenu() {
  const row = (id, label, sub, svg) => `<button class="arc-row" data-row="${id}"><span class="arc-ico"><svg viewBox="0 0 24 24">${svg}</svg></span><span class="arc-rt"><b>${label}</b><i>${sub}</i></span><em class="arc-go">›</em></button>`;
  const extra = `<div class="arc-group">${row('heroes', 'Heroes', 'Levels, moves and the forge', '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" fill="currentColor"/>')}
    ${row('guide', 'How to play', 'Turns, Spirit, stars and gear', '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14M12 17.2v.3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>')}
    ${screen === 'battle' && B && !B.over ? row('flee', 'Retreat', 'Leave this battle (no rewards)', '<path d="M14 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>') : ''}</div>`;
  const sh = Arcade.menu(extra, (s) => {
    s.el.querySelectorAll('[data-row]').forEach((b) => {
      b.onclick = () => {
        Arcade.buzz('click');
        if (b.dataset.row === 'heroes') openHeroes('menu');
        else if (b.dataset.row === 'guide') openGuide('menu');
        else { s.close(); Arcade.track('burrow_retreat', { stage: V.s, wave: B.wave + 1, round: B.round }); toMap(); }
      };
    });
  });
  menu = sh; const c = sh.close; sh.close = (i) => { if (menu === sh) menu = null; c(i); };
}
document.getElementById('menuBtn').onclick = () => { Arcade.buzz('click'); openMenu(); };

// ---------------------------------------------------------------- input
function hitBtn(x, y) { for (let i = btns.length - 1; i >= 0; i--) { const b = btns[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { Arcade.buzz('click'); b.fn(); return true; } } return false; }
function unitAt(x, y) {
  let best = null, bd = Infinity;
  for (const u of [...B.heroes, ...V.foes]) {
    if (!u.alive) continue;
    const c = center(u), sc = unitScale(u), d = Math.hypot(x - c.x, (y - c.y) * 0.85);
    if (d < 46 * sc * (u.boss ? 1.3 : 1) && d < bd) { best = u; bd = d; }
  }
  return best;
}
function battleTap(x, y) {
  if (V.result) return;
  if (V.newFoes.length && V.waveIntro <= 0) { V.newFoes.shift(); Arcade.buzz('click'); return; }
  if (busy() || B.over) return;
  const L = lay();
  if (y >= L.cardsY - 4) {
    const i = B.heroes.findIndex((h, j) => { const r = cardRect(j, L); return x >= r.x && x <= r.x + r.w; });
    if (i < 0) return;
    const r = cardRect(i, L);
    if (B.spirit >= C.SPIRIT_MAX && y >= r.y + r.h - 34 && C.canAct(B, i, 'special')) { doAct(i, 'special'); return; }
    const h = B.heroes[i];
    if (h.alive && !B.acted[i] && !(h.stun > 0)) { V.sel = i; Arcade.buzz('click'); Arcade.tone(520, 0.05, 'triangle', 0.06); }
    else Arcade.buzz('nope');
    return;
  }
  const u = unitAt(x, y);
  if (!u || V.sel < 0) return;
  if (u.side === 'foe') { doAct(V.sel, 'attack', u); return; }
  const me = B.heroes[V.sel];
  if (u === me && !C.HEROES[me.key].support.self) { float(u, `${C.HEROES[me.key].support.name} a friend`, '#fff', 13); Arcade.buzz('nope'); return; }
  doAct(V.sel, 'support', u);
}
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); Arcade.unlock();
  if (menu || Arcade.openSheet) return;
  const x = e.clientX, y = e.clientY;
  if (hitBtn(x, y)) return;
  if (screen === 'battle') battleTap(x, y);
  else { drag = { y, s: mapScroll, moved: false, t: performance.now(), last: y }; mapVel = 0; }
});
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dy = e.clientY - drag.y;
  if (Math.abs(dy) > 8) drag.moved = true;
  if (drag.moved) { const now = performance.now(); mapVel = (e.clientY - drag.last) / Math.max(1, now - drag.t) * 1000; drag.t = now; drag.last = e.clientY; mapScroll = clamp(drag.s + dy, -60, maxScroll() + 60); }
});
const endDrag = (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.moved) return;
  mapVel = 0;
  for (let s = 1; s <= C.STAGES; s++) {
    const p = nodePos(s);
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 36) { if (s <= save.cleared + 1) { Arcade.buzz('click'); openStage(s); } else { Arcade.buzz('nope'); } return; }
  }
};
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', () => { drag = null; });
cv.addEventListener('wheel', (e) => { if (screen === 'map') { mapScroll = clamp(mapScroll - e.deltaY, 0, maxScroll()); } }, { passive: true });

// ---------------------------------------------------------------- loop
resize(); scrollToNext();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (document.hidden) return;
  clock += dt;
  if (screen === 'battle' && V) { updateBattle(dt); stepSpin(dt); }
  if (screen === 'map' && !drag) { mapScroll = clamp(mapScroll + mapVel * dt, 0, maxScroll()); mapVel *= Math.pow(0.05, dt); if (mapScroll < 0 || mapScroll > maxScroll()) mapScroll = clamp(mapScroll, 0, maxScroll()); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  btns = [];
  if (screen === 'battle' && V) drawBattle(); else drawMap();
}
requestAnimationFrame(frame);
window.BurrowDebug = { get B() { return B; }, get V() { return V; }, get save() { return save; }, get screen() { return screen; }, startBattle, doAct, toMap, openStage, openHeroes, persist, busy,
  reset() { save = fresh(); persist(); } };
