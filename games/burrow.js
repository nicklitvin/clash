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
let bgCache = {};
function background(ch) {
  const key = ch + ':' + W + 'x' + H;
  if (bgCache[key]) return bgCache[key];
  const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const r = C.seeded(ch * 97 + 5), gy = H * 0.34;
  if (ch === 0) {        // Bramble Meadow: a sunny morning
    let sky = g.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, '#7cc8f2'); sky.addColorStop(1, '#d8f1ff'); g.fillStyle = sky; g.fillRect(0, 0, W, gy + 40);
    g.fillStyle = 'rgba(255,248,214,.9)'; ell(g, W * 0.8, gy * 0.35, 26, 26); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,255,255,.85)'; const x = r() * W, y = r() * gy * 0.6 + 20; ell(g, x, y, 30, 10); g.fill(); ell(g, x + 18, y - 6, 18, 10); g.fill(); }
    g.fillStyle = '#9ad08a'; g.beginPath(); g.moveTo(0, gy); for (let x = 0; x <= W; x += 20) g.lineTo(x, gy - 30 - Math.sin(x / 70) * 18); g.lineTo(W, gy + 20); g.lineTo(0, gy + 20); g.fill();
    let gr = g.createLinearGradient(0, gy, 0, H); gr.addColorStop(0, '#7fbf5c'); gr.addColorStop(1, '#4e8f3c'); g.fillStyle = gr; g.fillRect(0, gy, W, H - gy);
    for (let i = 0; i < 70; i++) { const x = r() * W, y = gy + r() * (H - gy); g.fillStyle = r() < 0.15 ? ['#ffe066', '#ff9ec7', '#ffffff'][Math.floor(r() * 3)] : 'rgba(40,90,30,.35)'; ell(g, x, y, 2.2, 1.6); g.fill(); }
  } else if (ch === 1) { // Millpond: a warm evening by the water
    let sky = g.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, '#f29a6b'); sky.addColorStop(1, '#ffe0b8'); g.fillStyle = sky; g.fillRect(0, 0, W, gy + 40);
    g.fillStyle = 'rgba(255,236,190,.95)'; ell(g, W * 0.25, gy * 0.6, 30, 30); g.fill();
    g.fillStyle = '#7a4a3a'; g.fillRect(W * 0.66, gy - 70, 50, 70); g.beginPath(); g.moveTo(W * 0.66 - 8, gy - 70); g.lineTo(W * 0.66 + 25, gy - 100); g.lineTo(W * 0.66 + 58, gy - 70); g.fill();
    g.strokeStyle = '#5a3426'; g.lineWidth = 4; ell(g, W * 0.66 - 6, gy - 28, 26, 26); g.stroke(); for (let a = 0; a < 6; a++) { g.beginPath(); g.moveTo(W * 0.66 - 6, gy - 28); g.lineTo(W * 0.66 - 6 + Math.cos(a) * 26, gy - 28 + Math.sin(a) * 26); g.stroke(); }
    let w = g.createLinearGradient(0, gy, 0, gy + 60); w.addColorStop(0, '#5a9ac0'); w.addColorStop(1, '#3d7aa0'); g.fillStyle = w; g.fillRect(0, gy, W, 60);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; for (let i = 0; i < 12; i++) { const x = r() * W, y = gy + 8 + r() * 46; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14, y); g.stroke(); }
    let gr = g.createLinearGradient(0, gy + 60, 0, H); gr.addColorStop(0, '#8aa25a'); gr.addColorStop(1, '#5d7a3a'); g.fillStyle = gr; g.fillRect(0, gy + 60, W, H);
    for (let i = 0; i < 26; i++) { const x = r() * W, y = gy + 50 + r() * 20; g.strokeStyle = '#4f6a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x + rand(-3, 3), y - 6); g.stroke(); g.fillStyle = '#6a3a22'; ell(g, x, y - 8, 2.2, 5); g.fill(); }
  } else {               // The Deep Warren: tunnels, roots and glowing mushrooms
    let bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#20151a'); bg.addColorStop(0.4, '#3a2620'); bg.addColorStop(1, '#2a1c16'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) { const x = r() * W; g.strokeStyle = '#5a3a26'; g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + rand(-30, 30), 40, x + rand(-20, 20), 70 + r() * 80); g.stroke(); }
    g.fillStyle = '#4a3326'; g.fillRect(0, gy + 20, W, H);
    for (let i = 0; i < 16; i++) { const x = r() * W, y = gy + 30 + r() * (H - gy - 40), s = 3 + r() * 5; g.fillStyle = 'rgba(120,255,200,.18)'; ell(g, x, y - s, s * 2.4, s * 2); g.fill(); g.fillStyle = '#e8f6ee'; g.fillRect(x - 1, y - s, 2, s); g.fillStyle = '#6fe8c0'; ell(g, x, y - s, s, s * 0.6); g.fill(); }
  }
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
let btns = [];
function button(x, y, w, h, label, col, fn, opts = {}) {
  ctx.save();
  if (opts.glow) { ctx.shadowColor = col; ctx.shadowBlur = 16 + 6 * Math.sin(clock * 5); }
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(col, 0.18)); g.addColorStop(1, shade(col, -0.12));
  ctx.fillStyle = opts.dim ? 'rgba(255,255,255,.12)' : g; rr(x, y, w, h, opts.r || 16); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(x, y + h - 4, w, 4, 2); ctx.fill();
  txt(label, x + w / 2, y + h / 2 + (opts.size || 18) * 0.36, opts.size || 18, opts.dim ? 'rgba(255,255,255,.5)' : opts.ink || '#1a1206', 800);
  btns.push({ x, y, w, h, fn });
}
function icon(kind, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (kind === 'coins') { ctx.fillStyle = '#c98a1a'; ell(ctx, 0, 1, 8, 8); ctx.fill(); ctx.fillStyle = '#ffd34a'; ell(ctx, 0, 0, 8, 8); ctx.fill(); ctx.fillStyle = '#c98a1a'; ctx.font = `800 10px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('A', 0, 3.5); }
  else if (kind === 'wood') { ctx.fillStyle = '#8a5a30'; rr(-9, -5, 18, 10, 5); ctx.fill(); ctx.fillStyle = '#e0b070'; ell(ctx, 7, 0, 3.5, 5); ctx.fill(); ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 1; ell(ctx, 7, 0, 1.8, 2.6); ctx.stroke(); }
  else if (kind === 'iron') { ctx.fillStyle = '#6c7684'; ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(9, 5); ctx.fill(); ctx.fillStyle = '#b8c2d0'; ctx.fillRect(-5, -4, 10, 3); }
  else if (kind === 'gem') { ctx.fillStyle = '#b06aff'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, -2); ctx.lineTo(0, 8); ctx.lineTo(-7, -2); ctx.fill(); ctx.fillStyle = '#e6ccff'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(3, -2); ctx.lineTo(-3, -2); ctx.fill(); }
  else if (kind === 'star') { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 9.5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
function star(x, y, s, on) { ctx.fillStyle = on ? '#ffd34a' : 'rgba(255,255,255,.18)'; if (on) { ctx.save(); ctx.shadowColor = '#ffb020'; ctx.shadowBlur = 10; } icon('star', x, y, s); if (on) ctx.restore(); }
function hpBar(x, y, w, u, hero) {
  const k = clamp(u.disp / u.maxHp, 0, 1), gk = clamp(u.ghost / u.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(x - 1.5, y - 1.5, w + 3, 9, 4.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.7)'; rr(x, y, w * gk, 6, 3); ctx.fill();
  ctx.fillStyle = hero ? (k > 0.5 ? '#6fe06a' : k > 0.25 ? '#ffd34a' : '#ff5a4a') : '#ff5a5a'; rr(x, y, w * k, 6, 3); ctx.fill();
}

// ---------------------------------------------------------------- battle drawing
function drawBattle() {
  const L = lay(), t = clock;
  ctx.drawImage(background(V.ch), 0, 0, W, H);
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
    if (u.boss) txt(u.name, x, top - 6, 11, '#ffd0c0', 800);
    const ic = [];
    if (u.guard > 0) ic.push(['🛡', '#9fd4ff']);
    if (u.sharpen) ic.push(['⚔', '#ffb36b']);
    if (u.stun > 0) ic.push(['✶', '#ffe07a']);
    if (u.bleed > 0) ic.push(['💧', '#ff6a7a']);
    if (u.weak > 0) ic.push(['☁', '#c88aff']);
    if (u.windup && u.alive) ic.push(['!', '#ff5a4a']);
    ic.forEach(([s, col], k) => { const ix = x + bw / 2 + 9 + k * 15; ctx.fillStyle = 'rgba(0,0,0,.55)'; ell(ctx, ix, top + 3, 7.5, 7.5); ctx.fill(); txt(s, ix, top + 7.5, 11, col, 800); });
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
  txt(`STAGE ${V.s}  ·  WAVE ${B.wave + 1}/${B.waves.length}`, W / 2 + 18, tp, 14, '#fff', 800);
  let hint = '';
  if (idle && sel) {
    const sp = C.HEROES[sel.key].support;
    hint = `${sel.name}: tap a foe to attack, or a friend to ${sp.name}`;
    if (B.round === 1 && V.s === 1 && B.wave === 0) hint = 'Tap a rat to attack it!';
  } else if (!B.over && busy() && !C.heroesLeft(B) && V.q.length) hint = "The Gnawband's turn";
  if (hint) { ctx.font = `700 13px ${FONT}`; const w = ctx.measureText(hint).width + 24; ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(W / 2 - w / 2, tp + 10, w, 24, 12); ctx.fill(); txt(hint, W / 2, tp + 27, 13, '#fff', 700); }

  drawSpirit(L); drawCards(L);
  if (V.banner) {
    const b = V.banner, k = b.t / b.life, a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
    ctx.globalAlpha = a; const y = L.fTop + (L.fBot - L.fTop) * 0.42;
    if (!b.small) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, y - 34, W, b.sub ? 62 : 48); }
    txt(b.text, W / 2, y, b.small ? 20 : 30, b.col); if (b.sub) txt(b.sub, W / 2, y + 22, 14, '#ffe9c0', 700);
    ctx.globalAlpha = 1;
  }
  if (V.newFoes.length && !V.result && V.waveIntro <= 0) drawNewFoe(L);
  if (V.result) drawResult(L);
}
function drawSpirit(L) {
  const x = 14, w = W - 28, y = L.spiritY, k = clamp(V.spirit / C.SPIRIT_MAX, 0, 1), full = B.spirit >= C.SPIRIT_MAX;
  ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(x, y, w, 16, 8); ctx.fill();
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#ff9a3d'); g.addColorStop(1, '#ffe07a');
  ctx.save(); if (full) { ctx.shadowColor = '#ffe07a'; ctx.shadowBlur = 12 + 6 * Math.sin(clock * 6); } ctx.fillStyle = g; rr(x + 2, y + 2, (w - 4) * k, 12, 6); ctx.fill(); ctx.restore();
  txt(full ? '✦ SPIRIT FULL: TAP ✦ ON A HERO' : 'SPIRIT', W / 2, y + 12.5, 10.5, full ? '#2a1606' : '#fff', 800);
}
function cardRect(i, L) { const n = B.heroes.length, gap = 8, w = (W - 24 - gap * (n - 1)) / n; return { x: 12 + i * (w + gap), y: L.cardsY, w, h: L.cardsH }; }
function drawCards(L) {
  const full = B.spirit >= C.SPIRIT_MAX, idle = !busy() && !B.over && !V.result;
  B.heroes.forEach((h, i) => {
    const r = cardRect(i, L), ready = h.alive && !B.acted[i] && !(h.stun > 0), isSel = idle && i === V.sel, col = HEROESCOL[h.key];
    ctx.save();
    if (isSel) { ctx.shadowColor = col; ctx.shadowBlur = 14; }
    ctx.fillStyle = h.alive ? 'rgba(24,18,14,.88)' : 'rgba(24,18,14,.6)'; rr(r.x, r.y, r.w, r.h, 16); ctx.fill(); ctx.restore();
    ctx.strokeStyle = isSel ? col : ready ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.1)'; ctx.lineWidth = isSel ? 3 : 1.5; rr(r.x, r.y, r.w, r.h, 16); ctx.stroke();
    ctx.save(); rr(r.x, r.y, r.w, r.h, 16); ctx.clip();
    ctx.globalAlpha = h.alive ? 1 : 0.35; drawUnit(ctx, h.key, r.x + 26, r.y + 64, 0.62, clock, {}, 1); ctx.globalAlpha = 1; ctx.restore();
    txt(h.name, r.x + r.w - 8, r.y + 20, 13.5, '#fff', 800, 'right');
    txt(`${Math.ceil(h.disp)}`, r.x + r.w - 8, r.y + 38, 12, '#cfe8c0', 700, 'right');
    hpBar(r.x + 48, r.y + 46, r.w - 56, h, true);
    const state = !h.alive ? ['FALLEN', '#ff8a7a'] : h.stun > 0 ? ['STUNNED', '#ffe07a'] : B.acted[i] ? ['DONE', 'rgba(255,255,255,.45)'] : ['READY', '#9fffa0'];
    txt(state[0], r.x + r.w - 8, r.y + 70, 11, state[1], 800, 'right');
    // the bottom of the card: your special when the Spirit meter is full
    if (full && ready) {
      const by = r.y + r.h - 30;
      ctx.save(); ctx.shadowColor = '#ffe07a'; ctx.shadowBlur = 10 + 5 * Math.sin(clock * 6);
      const g = ctx.createLinearGradient(0, by, 0, by + 26); g.addColorStop(0, '#ffe98a'); g.addColorStop(1, '#ffb43d'); ctx.fillStyle = g; rr(r.x + 5, by, r.w - 10, 25, 10); ctx.fill(); ctx.restore();
      txt('✦ ' + C.HEROES[h.key].special.name, r.x + r.w / 2, by + 17, r.w < 115 ? 10.5 : 12, '#2a1606', 800);
    } else txt(C.HEROES[h.key].support.name.toUpperCase() + ' A FRIEND', r.x + r.w / 2, r.y + r.h - 12, 9.5, 'rgba(255,255,255,.45)', 700);
  });
}
function drawNewFoe(L) {
  const key = V.newFoes[0], d = C.FOES[key], pw = Math.min(330, W - 40), ph = 220, px = W / 2 - pw / 2, py = L.fTop + 20;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2a2018'; rr(px, py, pw, ph, 20); ctx.fill(); ctx.strokeStyle = '#ffb36b'; ctx.lineWidth = 2; rr(px, py, pw, ph, 20); ctx.stroke();
  txt('NEW FOE', W / 2, py + 26, 12, '#ffb36b', 800);
  drawUnit(ctx, key, W / 2, py + 132, d.boss ? 0.95 : 1.3, clock, {}, -1);
  txt(d.name, W / 2, py + 150, 20, '#fff');
  wrap(d.tip, W / 2, py + 172, pw - 36, 13, '#e8dccb');
  ctx.globalAlpha = 0.6 + 0.4 * Math.sin(clock * 4); txt('tap to fight', W / 2, py + ph + 24, 13, '#fff', 700); ctx.globalAlpha = 1;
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
  ctx.fillStyle = `rgba(10,6,4,${0.6 * k})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k;
  let y = safeTop() + 70;
  txt(R.win ? 'VICTORY!' : 'DEFEATED', W / 2, y, 36, R.win ? '#ffe07a' : '#ff8a7a');
  y += 18;
  if (R.win) {
    for (let i = 0; i < 3; i++) { const sk = ease((V.resultT - 0.35 - i * 0.28) / 0.25); if (sk <= 0) { star(W / 2 + (i - 1) * 48, y + 30, 2, false); continue; } const s = 2 * (1 + 0.4 * (1 - sk)); star(W / 2 + (i - 1) * 48, y + 30 - (i === 1 ? 8 : 0), s, i < R.stars); if (sk < 1 && sk > 0.9 && i < R.stars && !R['ding' + i]) { R['ding' + i] = 1; Arcade.tone(880 + i * 220, 0.12, 'triangle', 0.1); } }
    y += 62;
  } else { y += 14; wrap(loseTip(), W / 2, y, pw - 30, 14, '#ffe0d0'); y += 52; }
  // XP for each hero
  ctx.fillStyle = 'rgba(30,22,16,.92)'; const rows = Object.keys(R.ups), boxH = 26 + rows.length * 34; rr(px, y, pw, boxH, 16); ctx.fill();
  txt(`+${R.xp} XP`, px + pw - 14, y + 20, 13, '#9fd4ff', 800, 'right'); txt('HEROES', px + 14, y + 20, 12, '#cbb8a0', 800, 'left');
  rows.forEach((key, i) => {
    const u = R.ups[key], h = save.h[key], ry = y + 30 + i * 34;
    drawUnit(ctx, key, px + 26, ry + 28, 0.42, clock, {}, 1);
    txt(C.HEROES[key].name, px + 52, ry + 15, 13, '#fff', 800, 'left');
    const bx = px + 52, bw = pw - 130, fk = clamp(ease((V.resultT - 0.6) / 0.8), 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(bx, ry + 21, bw, 6, 3); ctx.fill();
    ctx.fillStyle = '#7dc8ff'; rr(bx, ry + 21, bw * (h.lv >= C.MAX_LV ? 1 : clamp(h.xp / C.xpNeed(h.lv), 0, 1)) * fk, 6, 3); ctx.fill();
    txt(`Lv ${h.lv}`, px + pw - 14, ry + 20, 14, '#fff', 800, 'right');
    if (u.to > u.from && fk >= 1) txt('LEVEL UP!', px + pw - 14, ry + 34, 10, '#7dff9a', 800, 'right');
  });
  y += boxH + 12;
  if (R.win) {
    // the stage's drops
    const items = Object.entries(R.drops).filter(([, n]) => n > 0);
    let x = W / 2 - (items.length * 70) / 2 + 35;
    for (const [kind, n] of items) { icon(kind, x - 14, y + 12, 1.1); txt(`+${n}`, x + 2, y + 17, 15, '#fff', 800, 'left'); x += 70; }
    y += 34;
    if (V.resultT > 1.4) drawWheel(L, y);
  } else if (V.resultT > 0.8) {
    const bw = (pw - 20) / 3;
    button(px, y + 6, bw, 52, 'RETRY', '#ffb36b', () => startBattle(V.s));
    button(px + bw + 10, y + 6, bw, 52, 'HEROES', '#9fd4ff', () => openHeroes());
    button(px + 2 * (bw + 10), y + 6, bw, 52, 'MAP', '#c9b8a0', () => toMap());
  }
  ctx.globalAlpha = 1;
}
function loseTip() {
  const tips = ['Upgrade weapons and armor in Heroes. Coins, wood and iron come from every win.', 'Replay an earlier stage for XP and loot, then come back stronger.',
    'Guard the hero a Brute is glaring at, and take out Mossmancers first.', 'Save your Spirit for a big moment: Bloom heals everyone at once.'];
  return tips[(save.battles + V.s) % tips.length];
}
function drawWheel(L, y0) {
  const R = V.result, n = R.wheel.length, golden = R.stars === 3, r = Math.min(112, (L.bot - y0 - 110) / 2), cx = W / 2, cy = y0 + 18 + r;
  if (r < 50) return;
  txt(golden ? '3 STARS: GOLDEN WHEEL!' : 'LOOT WHEEL', cx, y0 + 6, 13, golden ? '#ffe07a' : '#cbb8a0', 800);
  const cols = golden ? ['#ffd34a', '#ffb43d'] : ['#7a5a3a', '#5e4430'];
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(R.angle);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU - Math.PI / 2, a1 = ((i + 1) / n) * TAU - Math.PI / 2;
    ctx.fillStyle = R.wheel[i].kind === 'gem' ? '#8a4ad0' : cols[i % 2];
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.rotate((a0 + a1) / 2); ctx.translate(r * 0.66, 0); ctx.rotate(Math.PI / 2);
    icon(R.wheel[i].kind, 0, -8, 1); txt(String(R.wheel[i].n), 0, 14, 12, golden ? '#3a2206' : '#fff', 800);
    ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle = golden ? '#fff2b0' : '#c9a070'; ctx.lineWidth = 5; ell(ctx, cx, cy, r, r); ctx.stroke();
  ctx.fillStyle = '#2a1a10'; ell(ctx, cx, cy, 16, 16); ctx.fill();
  ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.moveTo(cx - 11, cy - r - 12); ctx.lineTo(cx + 11, cy - r - 12); ctx.lineTo(cx, cy - r + 10); ctx.fill();
  const by = cy + r + 14, bw = Math.min(260, W - 60);
  if (!R.spin) button(cx - bw / 2, by, bw, 54, 'SPIN!', '#ffd34a', spinWheel, { glow: true, size: 22 });
  else if (R.spin.done) {
    const p = R.wheel[R.spin.i];
    icon(p.kind, cx - 40, cy, 1.6); txt(`+${p.n}`, cx - 18, cy + 8, 26, '#fff', 800, 'left');
    const next = V.s + 1 <= C.STAGES && V.s + 1 <= save.cleared + 1;
    if (next) { const hw = (bw - 10) / 2; button(cx - bw / 2, by, hw, 54, 'MAP', '#c9b8a0', toMap); button(cx - bw / 2 + hw + 10, by, hw, 54, 'NEXT ▶', '#7dff9a', () => openStage(V.s + 1)); }
    else button(cx - bw / 2, by, bw, 54, 'CONTINUE', '#7dff9a', toMap);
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
const MAPCOL = [['#78b85a', '#5f9e46'], ['#5d9aa6', '#467f8c'], ['#4a3428', '#33241c']];
const canUpgrade = () => C.partyAt(save.cleared + 1).some((k) => ['weapon', 'armor'].some((sl) => { const t = save.h[k][sl]; if (t >= C.MAX_TIER) return false; const c = C.gearCost(t); return save.coins >= c.coins && save.wood >= c.wood && save.iron >= c.iron && save.gem >= c.gem; }));
function drawMap() {
  const t = clock;
  ctx.fillStyle = '#2a1c16'; ctx.fillRect(0, 0, W, H);
  // the three chapters, bottom to top
  C.CHAPTERS.forEach((ch, ci) => {
    const y0 = nodePos(ch.first).y + GAP / 2, y1 = nodePos(ch.last).y - GAP / 2 - (ci === 2 ? 400 : 0);
    if (y0 < 0 || y1 > H) { if (!(y0 >= 0 || y1 <= H)) return; }
    const g = ctx.createLinearGradient(0, y1, 0, y0); g.addColorStop(0, MAPCOL[ci][1]); g.addColorStop(1, MAPCOL[ci][0]);
    ctx.fillStyle = g; ctx.fillRect(0, y1, W, y0 - y1);
    const r = C.seeded(ci * 31 + 7);
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = y1 + r() * (y0 - y1), side = Math.abs(x - W / 2) > W * 0.3;
      if (!side || y < -40 || y > H + 40) continue;
      if (ci === 0) { ctx.fillStyle = '#4a7a34'; ell(ctx, x, y, 16, 14); ctx.fill(); ctx.fillStyle = '#3d6a2c'; ell(ctx, x + 6, y + 4, 12, 10); ctx.fill(); ctx.fillStyle = '#6b4424'; ctx.fillRect(x - 2, y + 10, 4, 10); }
      else if (ci === 1) { ctx.fillStyle = 'rgba(150,210,230,.5)'; ell(ctx, x, y, 26, 9); ctx.fill(); ctx.strokeStyle = '#3f6a3a'; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x + 18 + k * 4, y); ctx.lineTo(x + 16 + k * 4, y - 16); ctx.stroke(); } }
      else { ctx.fillStyle = 'rgba(120,255,200,.15)'; ell(ctx, x, y - 6, 14, 12); ctx.fill(); ctx.fillStyle = '#e8f6ee'; ctx.fillRect(x - 1.5, y - 6, 3, 8); ctx.fillStyle = '#6fe8c0'; ell(ctx, x, y - 7, 7, 4); ctx.fill(); }
    }
    const ly = nodePos(ch.first).y + 52;
    if (ly > -20 && ly < H + 20) { ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(W / 2 - 110, ly - 15, 220, 26, 13); ctx.fill(); txt(`CHAPTER ${ci + 1} · ${ch.name.toUpperCase()}`, W / 2, ly + 3, 12, '#fff', 800); }
  });
  // the trail
  for (let s = 1; s < C.STAGES; s++) {
    const a = nodePos(s), b = nodePos(s + 1);
    if (Math.max(a.y, b.y) < -40 || Math.min(a.y, b.y) > H + 40) continue;
    ctx.save(); ctx.setLineDash([3, 9]); ctx.lineCap = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = s < save.cleared + 1 ? 'rgba(255,236,170,.9)' : 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + (s % 2 ? 30 : -30), (a.y + b.y) / 2, b.x, b.y); ctx.stroke(); ctx.restore();
  }
  const next = Math.min(C.STAGES, save.cleared + 1);
  for (let s = 1; s <= C.STAGES; s++) {
    const p = nodePos(s); if (p.y < -50 || p.y > H + 50) continue;
    const boss = C.isBoss(s), open = s <= save.cleared + 1, r = boss ? 31 : 25, st = save.stars[s] || 0;
    if (s === next) { ctx.strokeStyle = `rgba(255,236,140,${0.5 + 0.4 * Math.sin(t * 4)})`; ctx.lineWidth = 4; ell(ctx, p.x, p.y, r + 7 + Math.sin(t * 4) * 2, r + 7 + Math.sin(t * 4) * 2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ell(ctx, p.x, p.y + 5, r, r * 0.9); ctx.fill();
    const g = ctx.createLinearGradient(0, p.y - r, 0, p.y + r);
    if (!open) { g.addColorStop(0, '#8a8478'); g.addColorStop(1, '#5e594f'); }
    else if (boss) { g.addColorStop(0, '#ff8a6a'); g.addColorStop(1, '#c23a2a'); }
    else { g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#e0a83a'); }
    ctx.fillStyle = g; ell(ctx, p.x, p.y, r, r); ctx.fill();
    ctx.strokeStyle = open ? '#fff6d8' : '#4a463e'; ctx.lineWidth = 3; ell(ctx, p.x, p.y, r, r); ctx.stroke();
    if (!open) txt('🔒', p.x, p.y + 6, 16, '#2a2a2a', 800);
    else if (boss) { drawUnit(ctx, C.chapterOf(s).boss, p.x, p.y + 20, 0.38, t, {}, -1); }
    else txt(String(s), p.x, p.y + 8, 21, '#5a3606', 800);
    if (st || (open && s < next)) for (let i = 0; i < 3; i++) star(p.x + (i - 1) * 17, p.y + r + 12 - (i === 1 ? 3 : 0), 0.85, i < st);
    if (boss && open) txt('BOSS', p.x, p.y - r - 8, 11, '#ffd0c0', 800);
  }
  // your party, waiting at the next stage
  const np = nodePos(next);
  if (save.cleared < C.STAGES) drawUnit(ctx, 'bramble', np.x - 46, np.y + 16, 0.72, t, {}, 1);
  else txt('THE MEADOW IS SAFE!', W / 2, safeTop() + 120, 22, '#ffe07a');
  // top: what you own
  const ty = safeTop() + 14, items = [['coins', save.coins], ['wood', save.wood], ['iron', save.iron], ['gem', save.gem]];
  let x = 62;
  const pillW = (W - 62 - 10 - 3 * 6) / 4;
  for (const [k, n] of items) { ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(x, ty, pillW, 34, 17); ctx.fill(); icon(k, x + 16, ty + 17, 0.9); txt(fmt(n), x + pillW - 10, ty + 23, 14, '#fff', 800, 'right'); x += pillW + 6; }
  // bottom: heroes and fight
  const by = H - safeBottom() - 76, bw = (W - 36) / 2;
  ctx.fillStyle = 'rgba(20,12,8,.6)'; ctx.fillRect(0, by - 14, W, H - by + 14);
  button(12, by, bw, 62, 'HEROES', '#9fd4ff', () => openHeroes(), { size: 19 });
  if (canUpgrade()) { ctx.fillStyle = '#ff4a5a'; ell(ctx, 12 + bw - 8, by + 8, 7, 7); ctx.fill(); }
  if (save.cleared < C.STAGES) button(24 + bw, by, bw, 62, `▶ STAGE ${next}`, '#7dff9a', () => openStage(next), { glow: true, size: 19 });
  else button(24 + bw, by, bw, 62, '★ ' + totalStars() + ' / 90', '#ffd34a', () => openStage(C.STAGES), { size: 19 });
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
    <div class="bb-stars">${[0, 1, 2].map((i) => `<i class="${i < (save.stars[s] || 0) ? 'on' : ''}">★</i>`).join('')}</div>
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
      <div class="bb-tabs">${C.ORDER.map((x) => party.includes(x) ? `<button data-h="${x}" class="${x === k ? 'on' : ''}">${C.HEROES[x].name}</button>` : `<button disabled>🔒 Stage ${C.HEROES[x].joins}</button>`).join('')}</div>
      <div class="bb-hero"><canvas data-unit="${k}" width="200" height="200"></canvas><div class="bb-ht"><b>${d.name}</b><span>${d.role}</span>
        <div class="bb-lv">Level ${h.lv}<i><u style="width:${h.lv >= C.MAX_LV ? 100 : Math.round((h.xp / need) * 100)}%"></u></i><small>${h.lv >= C.MAX_LV ? 'max level' : `${h.xp} / ${need} XP`}</small></div>
        <div class="bb-sts"><span>❤ ${st.hp}</span><span>⚔ ${st.atk}</span></div></div></div>
      <div class="bb-moves"><div><b>Attack</b><span>${d.attack}</span></div><div><b>${d.support.name}</b><span>${d.support.desc}</span></div><div class="sp"><b>✦ ${d.special.name}</b><span>${d.special.desc}</span></div></div>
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
    <p><b>Spirit.</b> Fighting fills the Spirit meter. When it's full, tap ✦ on a card for that hero's special: Spine Storm, Fox Fire or Bloom.</p>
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
