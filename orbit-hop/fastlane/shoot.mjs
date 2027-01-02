// Makes the App Store pictures, in every language: node orbit-hop/fastlane/shoot.mjs FONTS [language ...]
// Six big close-ups, drawn with the game's own code, under a few big words. Needs Playwright.
// FONTS is a folder where this was run, for letters the game's own font doesn't have:
//   npm i @fontsource-variable/rubik @fontsource-variable/baloo-2 @fontsource-variable/noto-sans-{jp,kr,sc,tc,thai,arabic}
// The English words are below, the others in captions/<language>.json.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), fonts = join(process.argv[2] || '', 'node_modules'), only = process.argv.slice(3);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = createServer((q, r) => { try { const path = normalize(new URL(q.url, 'http://x').pathname), b = readFileSync(path.startsWith('/@fontsource') ? join(fonts, path) : join(root, path)); r.setHeader('Content-Type', TYPES[extname(path)] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0, '127.0.0.1');
await new Promise((d) => server.once('listening', d));
const site = `http://127.0.0.1:${server.address().port}`, W = 1320, H = 2868;
const ENGLISH = { launch: 'Tap to launch!', skip: 'Skip planets, score big', worlds: 'Explore wild worlds', skills: 'Unlock new skills', rockets: 'Pick your rocket', combo: 'Chase the x25 combo' };
const LANGS = { 'en-US': ENGLISH }; for (const f of readdirSync(join(here, 'captions'))) LANGS[f.replace('.json', '')] = JSON.parse(readFileSync(join(here, 'captions', f), 'utf8'));
const NOTO = { ja: 'JP', ko: 'KR', 'zh-Hans': 'SC', 'zh-Hant': 'TC', th: 'Thai', 'ar-SA': 'Arabic' };
const face = (l) => (NOTO[l] ? `Noto Sans ${NOTO[l]} Variable` : ['ru', 'uk'].includes(l) ? 'Rubik Variable' : ['pl', 'tr', 'vi'].includes(l) ? 'Baloo 2 Variable' : 'Londrina Solid');

// Runs inside the game's page: draws picture `name` on a canvas of its own, with the game's drawing functions.
const picture = (name) => {
  const W = 1320, H = 2868, YEL = '#f7b92f', CREAM = '#fbf1da', LIFT = '#323b78';
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  const r = rng(name.length * 77 + 5), tr = (x, y, k, fn) => { g.save(); g.translate(x, y); g.scale(k, k); fn(); g.restore(); };
  const sky = { launch: '#151a3a', skip: '#23877f', worlds: '#2a2260', skills: '#151a3a', rockets: '#e2432a', combo: '#232b5e' }[name], dark = { skip: '#1b6f69', rockets: '#c93620' }[name];
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // paper stars
  for (let i = 0; i < 70; i++) { const s = 4 + r() * 13, x = r() * W, y = r() * H; g.fillStyle = dark || (i % 4 ? '#4a5596' : '#b4bbe0'); g.beginPath(); if (i % 3) g.arc(x, y, s * 0.6, 0, 7); else for (let k = 0; k < 8; k++) g.lineTo(x + Math.cos(k * Math.PI / 4) * s * (k % 2 ? 0.3 : 1.6), y + Math.sin(k * Math.PI / 4) * s * (k % 2 ? 0.3 : 1.6)); g.fill(); }
  const planet = (type, x, y, R, o = {}) => tr(x, y, R / 30, () => drawPlanet(g, Object.assign({}, fakePlanet(name + type, type, 30), { rot: 0.4, well: 400 }, o), 2, false, R / 30 * 1.2));
  const rocket = (pt, x, y, k, ang, thrust = 1) => tr(x, y, k, () => drawRocket(g, 0, 0, ang, pt, thrust, 2));
  const trail = (pt, x, y, k, ang, len = 130) => tr(x, y, k, () => { const fx = []; for (let i = 0; i < 70; i++) { trailEmit(fx, pt.fx, -Math.cos(ang) * 15, -Math.sin(ang) * 15, ang); trailStep(fx, 1 / 60, -Math.cos(ang) * len, -Math.sin(ang) * len); } trailDraw(g, fx, 2); });
  const text = (s, x, y, size, col, font = '900') => { g.font = `${font} ${size}px "Londrina Solid"`; g.textAlign = 'center'; g.fillStyle = col; g.fillText(s, x, y); };
  const ring = (x, y, R, col = CREAM) => { g.strokeStyle = col; g.lineWidth = 9; g.setLineDash([26, 40]); g.lineCap = 'round'; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); g.setLineDash([]); };
  const P = PAINTS;
  if (name === 'launch') { planet('terra', W / 2, 2680, 900); g.fillStyle = CREAM; g.fillRect(W / 2 - 200, 1765, 400, 46); rocket(P[0], W / 2, 1270, 31, -Math.PI / 2, 1); }
  if (name === 'skip') {
    planet('ice', 1060, 1010, 180, { ring: { tilt: -0.3, w: 1.6 } }); ring(1060, 1010, 290); planet('rock', 860, 1790, 190); ring(860, 1790, 330); planet('gas', 260, 2560, 300); ring(260, 2560, 460);
    g.strokeStyle = CREAM; g.lineWidth = 22; g.lineCap = 'round'; g.setLineDash([2, 58]); g.beginPath(); g.moveTo(300, 2120); g.quadraticCurveTo(250, 1560, 470, 1290); g.stroke(); g.setLineDash([]);
    rocket(P[0], 560, 1210, 15, -0.92); text('SKIP!', 340, 1010, 215, YEL); text('+39', 1040, 2440, 260, CREAM);
  }
  if (name === 'worlds') { planet('lava', 310, 1110, 290); planet('ice', 1010, 1190, 260, { ring: { tilt: -0.35, w: 1.55 } }); planet('crystal', 350, 1690, 270); planet('toxic', 1030, 1840, 320); planet('gas', 360, 2420, 380, { ring: { tilt: 0.25, w: 1.5 } }); planet('terra', 1090, 2560, 270); planet('dwarf', 690, 2020, 100); rocket(P[0], 690, 1440, 8, -0.9); }
  if (name === 'rockets') [[0, 400, 960], [6, 930, 1230], [3, 400, 1500], [7, 930, 1770], [5, 400, 2040], [1, 930, 2310], [11, 400, 2580]].forEach(([i, x, y]) => { const px = x + 90; g.fillStyle = '#1b2145'; g.save(); g.translate(x, y); g.rotate(i % 2 ? 0.03 : -0.03); g.beginPath(); g.moveTo(-430, -100); g.lineTo(440, -122); g.lineTo(425, 118); g.lineTo(-425, 128); g.fill(); g.restore(); g.save(); g.beginPath(); g.rect(x - 420, y - 130, 850, 270); g.clip(); trail(P[i], px, y, 11, 0, 90); rocket(P[i], px, y, 11, 0); g.restore(); });
  if (name === 'combo') {
    g.fillStyle = LIFT; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(W / 2, 1520); g.arc(W / 2, 1520, 2400, i * Math.PI / 8, i * Math.PI / 8 + Math.PI / 16); g.fill(); }
    g.fillStyle = '#e2432a'; g.beginPath(); for (let i = 0; i < 32; i++) { const R = i % 2 ? 500 : 590; g.lineTo(W / 2 + Math.cos(i * Math.PI / 16) * R, 1480 + Math.sin(i * Math.PI / 16) * R); } g.fill();
    g.fillStyle = '#1b2145'; g.beginPath(); g.arc(W / 2, 1480, 440, 0, 7); g.fill(); g.strokeStyle = YEL; g.lineWidth = 34; g.lineCap = 'round'; g.beginPath(); g.arc(W / 2, 1480, 400, -1.57, 3.5); g.stroke(); text('x25', W / 2, 1605, 400, CREAM);
    planet('toxic', 190, 2500, 260); planet('lava', 1120, 2600, 300); rocket(P[0], 660, 2450, 15, -Math.PI / 2 + 0.25);
  }
  if (name === 'skills') {
    const nodes = [['boost', 0, 0, 2], ['o2', 1, 0, 2], ['scoop', 2, 0, 1], ['grav', 0.5, 1, 2], ['tank', 1.5, 1, 1], ['magnet', 0, 2, 1], ['shield', 1, 2, 2], ['luck', 2, 2, 1], ['warp', 0.5, 3, 1], ['hot', 1.5, 3, 1]], R = 238;
    const COLS = ['#f7b92f', '#58a660', '#6fc7e8', '#e2432a', '#f4a08c', '#8d6fdb', '#4d74c9'];
    nodes.forEach(([id, cx, cy, own], i) => {
      const x = 222 + cx * 438, y = 1090 + cy * 412, col = COLS[(i * 3) % 7], hex = (k) => { g.beginPath(); for (let a = 0; a < 6; a++) g.lineTo(x + Math.cos(a * Math.PI / 3 + Math.PI / 6) * k, y + Math.sin(a * Math.PI / 3 + Math.PI / 6) * k); g.closePath(); };
      hex(R); g.fillStyle = own > 1 ? col : LIFT; g.fill(); if (own < 2) { hex(R - 9); g.strokeStyle = col; g.lineWidth = 16; g.lineJoin = 'round'; g.stroke(); }
      window.ICONS = window.ICONS || []; window.ICONS.push({ x, y, col: own > 1 ? '#1b2145' : col, svg: SKILLS[id].svg });
    });
  }
  return c;
};

const browser = await chromium.launch();
try {
  const todo = Object.entries(LANGS).filter(([l]) => !only.length || only.includes(l));
  await Promise.all([0, 1, 2].map(async () => {
    const p = await browser.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
    await p.goto(`${site}/index.html`); await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
    const extra = ['rubik', 'baloo-2', 'noto-sans-jp', 'noto-sans-kr', 'noto-sans-sc', 'noto-sans-tc', 'noto-sans-thai', 'noto-sans-arabic'];
    await p.evaluate(([all, src]) => Promise.all(all.map((x) => new Promise((ok, no) => { const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `/@fontsource-variable/${x}/index.css`, onload: ok, onerror: () => no(new Error(`no font ${x}`)) }); document.head.append(l); })).concat(document.fonts.load('900 20px "Londrina Solid"'))).then(() => {
      window.picture = (0, eval)(`(${src})`);
      document.head.insertAdjacentHTML('beforeend', `<style>#pic{position:fixed;inset:0;z-index:999;overflow:hidden;background:#151a3a}#pic canvas{position:absolute;left:0;top:0}#pic h1{position:absolute;margin:0;left:60px;width:1200px;top:170px;height:520px;display:flex;align-items:center;justify-content:center;text-align:center;color:#fbf1da;text-wrap:balance;white-space:pre-line;word-break:auto-phrase;transform:rotate(-1.5deg)}#pic :lang(ko){word-break:keep-all}#pic span{display:block}#pic svg{position:absolute;width:220px;height:220px}</style>`);
    }), [extra, picture.toString()]);
    for (let next; (next = todo.shift());) {
      const [lang, t] = next, out = join(here, 'screenshots', lang); mkdirSync(out, { recursive: true });
      for (const [i, name] of Object.keys(ENGLISH).entries()) {
        const small = await p.evaluate(async ([name, t, lang, face]) => {
          document.getElementById('pic')?.remove(); window.ICONS = [];
          const d = Object.assign(document.createElement('div'), { id: 'pic', lang }); d.append(window.picture(name));
          const h = document.createElement('h1'), s = document.createElement('span'); h.dir = 'auto'; s.textContent = t; h.append(s); d.append(h);
          for (const k of window.ICONS) { const b = document.createElement('div'); b.innerHTML = `<svg viewBox="0 0 24 24" style="left:${k.x - 110}px;top:${k.y - 110}px;color:${k.col}">${k.svg}</svg>`; d.append(b.firstChild); }
          document.body.append(d);
          h.style.fontFamily = `"${face}"`; h.style.fontWeight = face.startsWith('Baloo') ? 800 : 900; h.style.lineHeight = face.startsWith('Londrina') ? 1 : 1.18;
          await document.fonts.load(`900 100px "${face}"`, t); await document.fonts.ready;
          let z = 280; do h.style.fontSize = `${z -= 4}px`; while (z > 60 && (s.scrollWidth > 1200 || s.offsetHeight > 520 || s.offsetWidth > 1200)); return z;
        }, [name, t[name], lang, face(lang)]);
        if (small < 110) throw new Error(`${lang}/${name}: the words are too long (${small})`);
        await p.screenshot({ path: join(out, `${i + 1}_${name}.jpg`), type: 'jpeg', quality: 86 });
      }
      console.log(lang);
    }
  }));
} finally { await browser.close(); server.close(); }
