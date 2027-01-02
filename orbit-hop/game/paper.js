// Cut paper: a 1950s album sleeve at night. Flat shapes cut with scissors, a plain atomic-age rocket, no glow anywhere.
// Loaded after orbit.js, whose drawing functions it replaces.
{
const RED = '#e2432a', INK = '#1b2145', CREAM = '#fbf1da', YEL = '#f7b92f', TEAL = '#23877f', PINK = '#f4a08c', BLUE = '#4d74c9', LIFT = '#323b78';   // LIFT: cards and buttons that sit on the night sky
Object.assign(PAINTS[0], { body: CREAM, acc: RED });
const MAP = { '#7dffb2': YEL, '#8fe8ff': CREAM, '#ffd166': YEL, '#ffb13d': YEL, '#ff6a3d': YEL, '#ff4af0': PINK, '#7dfcff': CREAM, '#8ff0ff': CREAM, '#ff8a6a': YEL, '#8d97b3': '#b4bbe0', '#7f89a6': '#b4bbe0', '#c9d2e6': CREAM, '#fff': CREAM, '#ffffff': CREAM };
Object.assign(T, {
  tint: (c) => MAP[c] || c, ink: INK,
  title() {
    ctx.save(); ctx.translate(W / 2, H * 0.17); ctx.rotate(-0.045); txt('ORBIT', -22, -18, 68, CREAM, 900); ctx.rotate(0.075); txt('HOP', 42, 38, 68, YEL, 900); ctx.restore();
  },
});
txt = function (s, x, y, size, col, weight = 900, align = 'center') {
  ctx.shadowBlur = 0; ctx.font = `${weight > 600 ? 900 : 400} ${Math.round(size * 1.16)}px "Londrina Solid", sans-serif`; ctx.textAlign = align; ctx.fillStyle = MAP[col] || col; ctx.fillText(s, x, y);
};
panel = function (x, y, w, h) { ctx.fillStyle = LIFT; ctx.beginPath(); ctx.moveTo(x - 3, y + 5); ctx.lineTo(x + w * 0.6, y - 3); ctx.lineTo(x + w + 4, y + 3); ctx.lineTo(x + w - 2, y + h + 3); ctx.lineTo(x + 4, y + h - 2); ctx.fill(); };
function star(g, R) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? R * 0.2 : R; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); }
// one night sky, always the same: a single flat colour with small paper stars
let sky = null;
background = function () {
  stars.length = 0;
  if (!sky || sky.width !== cv.width || sky.height !== cv.height * 2) {
    sky = document.createElement('canvas'); sky.width = cv.width; sky.height = cv.height * 2;
    const g = sky.getContext('2d'), w = sky.width, h = sky.height, r = rng(11);
    g.fillStyle = '#151a3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const s = scale * dpr * (0.8 + r() * r() * 4); g.save(); g.translate(r() * w, h * 0.01 + r() * h * 0.98); g.fillStyle = i % 5 ? '#4a5596' : '#b4bbe0'; if (i % 3) { g.beginPath(); g.arc(0, 0, s * 0.45, 0, 7); } else star(g, s * 1.3); g.fill(); g.restore(); }
  }
  const h = sky.height, o = (((-(G ? G.camY : 0) * 0.12 * scale * dpr) % h) + h) % h;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(sky, 0, o - h); ctx.drawImage(sky, 0, o);
};
// the planets: the same eight worlds as the original, in two or three flat colours each
const dots = (g, R, col, list) => { g.fillStyle = col; for (const [x, y, k] of list) { g.beginPath(); g.arc(x * R, y * R, k * R, 0, 7); g.fill(); } };
const fillAll = (g, R, col) => { g.fillStyle = col; g.fillRect(-R, -R, R * 2, R * 2); };
const line = (g, R, col, w, pts) => { g.strokeStyle = col; g.lineWidth = w * R; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x * R, y * R)); g.stroke(); };
const land = (g, R, x, y, k, q) => { g.save(); g.translate(x * R, y * R); g.rotate(q); g.scale(k * R, k * R); g.beginPath(); g.moveTo(-1, -0.1); g.bezierCurveTo(-0.9, -0.8, -0.1, -0.5, 0.3, -0.7); g.bezierCurveTo(1, -0.9, 1.2, 0, 0.7, 0.2); g.bezierCurveTo(0.3, 0.4, 0.4, 0.8, -0.1, 0.8); g.bezierCurveTo(-0.5, 0.8, -0.3, 0.3, -0.6, 0.3); g.bezierCurveTo(-0.9, 0.3, -1, 0.1, -1, -0.1); g.fill(); g.restore(); };
const spin = (g, r) => g.rotate(r() * 7);   // each planet starts turned a different way
Object.assign(PAINT, {
  terra(g, R, r) { spin(g, r); g.fillStyle = '#3f86d6'; g.fillRect(-R * 2, -R * 2, R * 4, R * 4); g.fillStyle = '#58a660'; land(g, R, -0.35, -0.3, 0.55, 0.2); land(g, R, 0.45, 0.4, 0.5, 2.4); land(g, R, -0.5, 0.65, 0.25, 1); },
  rock(g, R, r) { fillAll(g, R, '#c9a27e'); spin(g, r); dots(g, R, '#a47d5b', [[-0.35, -0.4, 0.24], [0.42, -0.1, 0.17], [-0.2, 0.42, 0.19], [0.35, 0.58, 0.11], [0.2, -0.66, 0.1], [-0.7, 0.1, 0.1]]); },
  gas(g, R) { fillAll(g, R, '#e9b877'); for (const [y, h, c] of [[-0.68, 0.2, '#f6ddb0'], [-0.22, 0.3, '#cf8a53'], [0.34, 0.2, '#f6ddb0'], [0.74, 0.3, '#cf8a53']]) { g.fillStyle = c; g.fillRect(-R, y * R, R * 2, h * R); } },
  ice(g, R, r) { spin(g, r); g.fillStyle = '#cfeaf8'; g.fillRect(-R * 2, -R * 2, R * 4, R * 4); line(g, R, '#8dbfdc', 0.07, [[-1, -0.3], [-0.45, -0.15], [-0.1, -0.45], [0.35, -0.3], [0.6, -0.9]]); line(g, R, '#8dbfdc', 0.07, [[-0.45, -0.15], [-0.2, 0.4], [0.3, 0.45], [0.55, 0.95]]); line(g, R, '#8dbfdc', 0.07, [[0.3, 0.45], [0.95, 0.15]]); },
  toxic(g, R, r) { fillAll(g, R, '#b9cf45'); spin(g, r); dots(g, R, '#8ea52d', [[-0.35, 0.3, 0.3], [0.4, -0.35, 0.24], [0.45, 0.5, 0.13], [-0.4, -0.5, 0.12]]); dots(g, R, '#dcea85', [[-0.35, 0.3, 0.13], [0.4, -0.35, 0.1]]); },
  crystal(g, R, r) { spin(g, r); g.fillStyle = '#8d6fdb'; g.fillRect(-R * 2, -R * 2, R * 4, R * 4); for (const [c, pts] of [['#b7a0f5', [[-1, -0.4], [-0.15, -0.1], [-0.3, -1]]], ['#6c4fb8', [[-0.15, -0.1], [0.3, 1], [-0.7, 0.9]]], ['#b7a0f5', [[-0.15, -0.1], [0.5, 0.15], [0.3, 1]]], ['#6c4fb8', [[0.5, 0.15], [1, -0.7], [0.2, -1]]]]) { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x * R, y * R)); g.fill(); } },
  lava(g, R, r) { spin(g, r); g.fillStyle = '#4a2b2b'; g.fillRect(-R * 2, -R * 2, R * 4, R * 4); line(g, R, '#ff6a2a', 0.12, [[-1, 0.1], [-0.5, -0.1], [-0.15, 0.2], [0.4, 0], [0.6, -0.4], [1, -0.5]]); line(g, R, '#ff6a2a', 0.12, [[-0.5, -0.1], [-0.35, -0.6], [0, -1]]); line(g, R, '#ff6a2a', 0.12, [[-0.15, 0.2], [0, 0.6], [-0.2, 1]]); },
  dwarf(g, R, r) { fillAll(g, R, '#a3abba'); spin(g, r); dots(g, R, '#7f8797', [[-0.3, -0.3, 0.26], [0.4, 0.25, 0.2], [-0.25, 0.5, 0.14]]); },
});
drawPlanet = function (g, p, t, onIt, px) {
  let x = p.x, y = p.y; const R = p.r, k = Math.min(1, (p.fuse || 0) / 2.2);
  if (p.kind === 'unstable' && k > 0) { x += rand(-1, 1) * k * 2.5; y += rand(-1, 1) * k * 2.5; }
  // the catch zone: the original thin dashed circle
  g.strokeStyle = p.col; g.globalAlpha = onIt ? 0.6 : 0.36; g.lineWidth = 1.1; g.setLineDash([3, 6]); g.beginPath(); g.arc(x, y, wellOf(p), t * 0.15, t * 0.15 + Math.PI * 2); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  const ring = (back) => { if (!p.ring) return; g.save(); g.translate(x, y); g.rotate(p.ring.tilt); g.strokeStyle = p.type === 'ice' ? '#a9cfe6' : '#f0d9b0'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, R * (p.ring.w + 0.1), R * 0.36, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI); g.stroke(); g.restore(); };
  ring(true);
  const sp = planetSprite(p, px);
  g.save(); g.translate(x, y); g.rotate(p.rot); g.imageSmoothingQuality = 'high'; g.drawImage(sp.c, -sp.s / 2, -sp.s / 2, sp.s, sp.s); g.restore();
  // one flat shadow, always on the side away from the light
  g.fillStyle = 'rgba(16,18,50,.26)'; g.beginPath(); g.arc(x, y, R, -0.85, 2.42); g.quadraticCurveTo(x + R * 0.62, y + R * 0.7, x + Math.cos(-0.85) * R, y + Math.sin(-0.85) * R); g.fill();
  if (p.type === 'lava') {
    if (k > 0) { g.fillStyle = `rgba(255,106,42,${k * 0.5})`; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); }
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(x, y, R + 6, 0, 7); g.stroke();
    g.strokeStyle = '#ff6a2a'; g.beginPath(); g.arc(x, y, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); g.stroke();
  }
  ring(false);
  // speed-up, slow-down and moving arrows: exactly as in the original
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
    if (!p.visited) { g.font = '400 12px "Londrina Solid", sans-serif'; g.textAlign = 'center'; g.fillStyle = col; g.fillText(fast ? 'FAST' : 'SLOW', x, y + wr + 13); }
  }
  if (p.kind === 'moving') {
    g.strokeStyle = p.col; g.globalAlpha = 0.55; g.lineWidth = 1.4; g.lineJoin = 'round';
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(x + sd * (R + 11), y - 4.5); g.lineTo(x + sd * (R + 16), y); g.lineTo(x + sd * (R + 11), y + 4.5); g.stroke(); }
    g.globalAlpha = 1;
  }
};
// the rocket: the original shape in flat colours
drawRocket = function (g, x, y, ang, pt, thrust, t, hatch = 0) {
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(RS, RS);
  if (thrust > 0.02) {
    const fl = (5 + 11 * thrust) * (0.9 + 0.1 * Math.sin(t * 40));
    for (const [c, w, k] of [['#ff7a1f', 3.4, 1], ['#ffe3a1', 1.9, 0.6]]) { g.fillStyle = c; g.beginPath(); g.moveTo(-10.5, -w); g.quadraticCurveTo(-10.5 - fl * k * 0.55, -w * 0.8, -11.5 - fl * k, 0); g.quadraticCurveTo(-10.5 - fl * k * 0.55, w * 0.8, -10.5, w); g.fill(); }
  }
  g.fillStyle = pt.acc; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(-2.5, d * 4); g.lineTo(-11, d * 9); g.lineTo(-10.5, d * 4); g.fill(); }
  const body = new Path2D(); body.moveTo(-10.5, -4.6); body.lineTo(3, -4.6); body.quadraticCurveTo(10, -4.4, 13.5, 0); body.quadraticCurveTo(10, 4.4, 3, 4.6); body.lineTo(-10.5, 4.6); body.closePath();
  g.fillStyle = pt.body; g.fill(body);
  g.save(); g.clip(body); g.fillStyle = pt.acc; g.fillRect(6.2, -6, 9, 12); drawDecal(g, pt); g.fillStyle = 'rgba(27,33,69,.16)'; g.fillRect(-11, 1.8, 26, 3); g.restore();
  g.fillStyle = hatch ? '#0d1024' : INK; g.beginPath(); g.arc(0.5, 0, 2.5, 0, 7); g.fill();
  if (!hatch) { g.fillStyle = '#9cc4ee'; g.beginPath(); g.arc(0.5, 0, 1.6, 0, 7); g.fill(); }
  g.restore();
};
// the magnet a planet holds out while it pulls you in. a: which way the rocket is, k: how far out it is, 0 to 1
drawMagnet = function (g, p, a, k) {
  const r = p.r - 4 + 11 * k; g.save(); g.translate(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); g.rotate(a); g.scale(k, k);
  g.strokeStyle = RED; g.lineWidth = 5.5; g.lineCap = 'butt'; g.beginPath(); g.moveTo(5, -6.5); g.lineTo(0, -6.5); g.arc(0, 0, 6.5, -Math.PI / 2, Math.PI / 2, true); g.lineTo(5, 6.5); g.stroke();
  g.fillStyle = CREAM; g.fillRect(4.5, -9.25, 4.5, 5.5); g.fillRect(4.5, 3.75, 4.5, 5.5); g.restore();
};
drawPad = function (g, p) { g.save(); g.translate(p.x, p.y - p.r); g.fillStyle = CREAM; g.fillRect(-9, -1.5, 18, 3); g.restore(); };
// the ad, or a tip, on a plain paper card
drawTV = function (x, y, w, h, scr) {
  panel(x, y, w, h); ctx.fillStyle = INK; ctx.fillRect(scr.x, scr.y, scr.w, scr.h);
  txt(window.Ads && Ads.mode === 'ad' ? 'SPONSORED' : 'TIP', x + w / 2, scr.y + scr.h + 21, 12, '#b4bbe0', 400);
};
drawO2 = function (m) {
  const k = clamp(m.o2 / o2Max(), 0, 1), low = k < 0.3; ctx.globalAlpha = m.o2Show; ctx.lineWidth = 4; ctx.strokeStyle = LIFT; ctx.beginPath(); ctx.arc(m.x, m.y, 27, 0, 7); ctx.stroke();
  ctx.strokeStyle = low ? YEL : CREAM; ctx.beginPath(); ctx.arc(m.x, m.y, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke(); ctx.globalAlpha = 1;
};
crystal = function (g, x, y, s, rot) { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = CREAM; g.beginPath(); g.moveTo(0, -s * 1.15); g.lineTo(s * 0.75, 0); g.lineTo(0, s * 1.15); g.lineTo(-s * 0.75, 0); g.fill(); g.fillStyle = TEAL; g.beginPath(); g.moveTo(0, -s * 1.15); g.lineTo(s * 0.75, 0); g.lineTo(0, s * 1.15); g.fill(); g.restore(); };
newGame(); showButtons(); requestAnimationFrame(frame);
}
