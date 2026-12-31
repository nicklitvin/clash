// Makes the App Store screenshots, in every language: node clatter/listing/shoot.mjs FONTS [language ...]
// Six big close-ups: pieces of the real game, enlarged on the colours of its table, under a few big words.
// Needs Playwright. FONTS is a folder where this was run, for letters the game's own fonts don't have:
//   npm i @fontsource/lilita-one @fontsource-variable/nunito @fontsource-variable/noto-sans-{jp,kr,sc,tc,thai,arabic}
// The English words are below, the others in captions/<language>.json (en-GB, en-AU and en-CA use the English pictures).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../../overcharm'), fonts = join(process.argv[2] || '', 'node_modules'), only = process.argv.slice(3);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }, shots = {};
const server = createServer((q, r) => { try { const path = normalize(new URL(q.url, 'http://x').pathname), f = path.startsWith('/@fontsource') ? join(fonts, path) : join(root, path); r.setHeader('Access-Control-Allow-Origin', '*'); const b = path.startsWith('/shot/') ? shots[path.slice(6)] : readFileSync(f); r.setHeader('Content-Type', path.startsWith('/shot/') ? 'image/png' : TYPES[extname(f)] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0, '127.0.0.1');
await new Promise((d) => server.once('listening', d));
const site = `http://127.0.0.1:${server.address().port}`, url = `${site}/dice/index.html`;
const NOTO = { ja: 'JP', ko: 'KR', 'zh-Hans': 'SC', 'zh-Hant': 'TC', th: 'Thai', 'ar-SA': 'Arabic' };
const ENGLISH = { dice: 'Roll a run!', dice_end: 'Every number counts.', charms: 'Collect charms', score: 'Chase huge scores', wheel: 'Spin for a perk', challenges: 'Try new challenges', shop: 'Spend your coins' };
const LANGS = { 'en-US': ENGLISH }; for (const f of readdirSync(join(here, 'captions'))) LANGS[f.replace('.json', '')] = JSON.parse(readFileSync(join(here, 'captions', f), 'utf8'));

// The screens that pieces are cut from.
const table = (o) => { const g = KitDebug.g; Object.assign(g, o); if (o.charms) g.charms = o.charms.map(([id, n]) => ({ id, n: n || 0 })); KitDebug.drawAll(); };
const SHOTS = {
  shop: async (p) => {
    await p.evaluate(table, { round: 6, coins: 23, charms: [['cat'], ['bell'], ['egg', 1.8], ['mirror']] });
    await p.evaluate(() => {
      const g = KitDebug.g; g.score = g.target; g.endRound([]); ['crystal', 'teapot', 'parrot'].forEach((id, i) => { g.offers[i].id = id; g.offers[i].price = [9, 6, 6][i]; });
      const small = [{ kind: 'box', id: 'box', price: 4 }, { kind: 'hand', id: 'high', price: 3 }, { kind: 'hand', id: 'full', price: 3 }]; small.forEach((o, i) => { g.offers[3 + i] = { ...g.offers[3 + i], ...o, sold: false }; });
      KitDebug.openShop();
    }); await p.waitForTimeout(900); },
  wheel: async (p) => {
    await p.evaluate(table, { round: 5, coins: 30, charms: [['cat'], ['bell']] });
    await p.evaluate(() => { const g = KitDebug.g; g.score = g.target; g.endRound([]); g.offers[5] = Object.assign({}, g.offers[5], { kind: 'box', id: 'box', price: 4, sold: false }); KitDebug.openShop(); }); await p.waitForTimeout(600);
    await p.click('[data-o="5"]'); await p.click('#tbuy'); await p.waitForSelector('#wheel button:not([disabled])', { timeout: 15000 }); await p.waitForTimeout(500); },
  challenges: async (p) => { await p.reload(); await p.waitForTimeout(900); await p.click('#modes'); await p.waitForTimeout(700); },
};

// The pictures, drawn at the App Store's size for a 6.9" iPhone.
const W = 1320, H = 2868, INK = '#231433', BLUE = '#d3ebff', PINK = '#ffdcf0', CREAM = '#fff6df';
globalThis.window = globalThis; globalThis.document = {}; new Function(readFileSync(join(root, 'game/art.js'), 'utf8'))();
const at = (x, y, w, h, r, css, inner = '') => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:rotate(${r}deg);${css}">${inner}</div>`;
// A piece of a screen, enlarged: c is [x, y, width, height] in the screenshot's pixels.
const cut = (shot, c, x, y, w, r, css) => { const k = w / c[2]; return at(x, y, w, c[3] * k, r, `overflow:hidden;${css}`, `<img src="${site}/shot/${shot}" style="position:absolute;width:${W * k}px;left:${-c[0] * k}px;top:${-c[1] * k}px">`); };
// Words can say where to break (\n), and shrink until they fit in `max` pixels of height, at most as wide as the picture.
const words = (t, y, size, max, color = '#fff') => `<h1 dir="auto" data-max="${max}" style="top:${y}px;font-size:${size}px;color:${color}">${t.replace(/\S+-\S+/g, '<span>$&</span>')}</h1>`;
const PIPS = [0, [[50, 50]], [[27, 27], [73, 73]], [[27, 27], [50, 50], [73, 73]], [[27, 27], [73, 27], [27, 73], [73, 73]], [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], [[27, 24], [73, 24], [27, 50], [73, 50], [27, 76], [73, 76]]];
const die = (v, x, y, s, r) => at(x, y, s, s, r, `border-radius:${s * 0.22}px;background:${CREAM};box-shadow:inset 0 ${-s * 0.07}px 0 rgba(120,70,20,.22),0 ${s * 0.07}px 0 rgba(20,8,32,.45),0 ${s * 0.16}px ${s * 0.2}px rgba(20,8,32,.3)`, PIPS[v].map(([a, b]) => `<i style="position:absolute;left:${a}%;top:${b}%;width:19%;height:19%;border-radius:50%;background:#dc2414;transform:translate(-50%,-50%)"></i>`).join(''));
const charm = (id, x, y, s, r, bg) => at(x, y, s, s, r, `border-radius:${s * 0.24}px;background:${bg};display:grid;place-items:center;box-shadow:0 ${s * 0.06}px 0 rgba(20,8,32,.45),0 ${s * 0.14}px ${s * 0.2}px rgba(20,8,32,.3)`, `<div class="charm">${Art.charm(id)}</div>`);
const table2 = (a, b) => at(0, 0, W, H, 0, `background:radial-gradient(1200px 1300px at 50% 60%,#ffffff2e,transparent),linear-gradient(#0000 65%,#12082a88),repeating-conic-gradient(from 4deg at 50% 62%,${a} 0 9deg,${b} 9deg 18deg)`);
const under = (n) => `box-shadow:0 ${n}px 0 ${INK}66;`;
const CHARMS = ['cat', 'bell', 'cherries', 'crown', 'trophy', 'teapot', 'parrot', 'mirror', 'egg', 'crystal', 'fish', 'acorn', 'ladybug', 'piggy', 'cookie', 'boat', 'dice', 'fire', 'phoenix', 'leaf'];
// The shop's three small cards: [left edge of the card, left edge and width of the price tag that stands above it].
const SMALL = [[45, 260, 158], [465, 684, 154], [885, 1104, 154]], K = 1240 / 1230;
const PICTURES = {
  dice: (t) => table2('#2c67ad', '#1b4581') + words(t.dice, 140, 250, 480) + die(2, 60, 720, 560, -9) + die(3, 700, 650, 560, 7) + die(4, 380, 1240, 560, -3) + die(5, 50, 1790, 480, 8) + die(6, 790, 1770, 480, -8) + words(t.dice_end, 2420, 180, 390, '#ffc93c'),
  charms: (t) => table2('#4a2f92', '#38227a') + CHARMS.map((id, i) => { const n = Math.floor(i / 4); return charm(id, -110 + (i % 4) * 400 - (n % 2) * 90, 830 + n * 415, 350, [-7, 5, -4, 8, 3][i % 5], [BLUE, CREAM, PINK][i % 3]); }).join('') + words(t.charms, 150, 250, 590),
  score: (t) => table2('#e8512c', '#c4311d') + words(t.score, 150, 250, 590) + [['84', 'points', '#35a7ff', '#fff', 800, -2], ['×154', 'mult', '#ff3b2a', '#fff', 1364, 2], ['12,936', '', '#ffc93c', INK, 1928, -2]].map(([v, l, bg, c, y, r]) => at(70, y, 1180, 520, r, `display:grid;place-content:center;text-align:center;background:${bg};color:${c};border-radius:90px;border:14px solid ${INK};box-shadow:0 26px 0 ${INK}80;font:400 330px/1 'Lilita One'`, v + (l && `<div style="font:800 76px/1.2 'Nunito Variable'">${l}</div>`))).join('') + die(6, -60, 2500, 380, -14) + die(6, 470, 2560, 380, 6) + die(6, 1000, 2490, 380, 12),
  wheel: (t) => table2('#5b2f8f', '#45217a') + words(t.wheel, 150, 250, 590) + at(-170, 870, 1660, 1660, 0, `border-radius:50%;background:${INK}`) + cut('wheel', [175, 638, 966, 966], -130, 910, 1580, 0, 'border-radius:50%') + `<div style="position:absolute;left:560px;top:800px;border:100px solid transparent;border-top:180px solid #fff;filter:drop-shadow(0 10px 0 ${INK})"></div>`,
  challenges: (t) => table2('#2c67ad', '#1b4581') + words(t.challenges, 150, 250, 590) + [[602, 268], [901, 201], [1133, 269], [1430, 200], [1662, 266]].map(([y, h], i) => cut('challenges', [68, y, 1182, h], 40 + (i % 2) * 40, 790 + i * 395, 1200, i % 2 ? 2.5 : -2.5, `border-radius:60px;background:#371c50;${under(24)}`)).join(''),
  shop: (t) => table2('#8a2f86', '#6f2270') + words(t.shop, 150, 225, 560) + [[1522, 230], [1780, 226], [2038, 242]].map(([y, h], i) => cut('shop', [44, y, 1232, h], 40, 760 + i * 330, 1240, i % 2 ? 2 : -2, `border-radius:62px;${under(24)}`)).join('')
    + SMALL.map(([x, tag, w]) => { const left = 40 + (x - 45) * K; return cut('shop', [x, 2309, 390, 291], left, 1850, 390 * K, 0, `border-radius:52px;${under(24)}`) + cut('shop', [tag, 2286, w, 85], left + (tag - x) * K, 1850 - 23 * K, w * K, 0, 'border-radius:43px'); }).join('')
    + charm('cat', 60, 2280, 470, -10, BLUE) + charm('crown', 760, 2250, 480, 9, PINK),
};

const browser = await chromium.launch();
try {
  await Promise.all(Object.entries(SHOTS).map(async ([name, play]) => {
    const p = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3.36 }); p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => { console.error(name, e.message); process.exitCode = 1; });
    // like the app before an ad has loaded, so no grey box stands in for one
    await p.addInitScript(() => { const seen = new Proxy({}, { get: () => ({ postMessage() {} }) }); window.webkit = { messageHandlers: seen }; localStorage.setItem('clatter-taught', '1'); });
    await p.goto(url); await p.waitForTimeout(500);
    if (await p.$('#sheet.in')) { await p.click('#sheet [data-x]'); await p.waitForTimeout(400); }   // what's new
    await p.click('#new'); await p.waitForTimeout(400); if (name !== 'challenges') { await p.click('#swap'); await p.waitForTimeout(1600); }
    await play(p); await p.addStyleTag({ content: '.offer .art > svg { overflow: visible }' }); shots[name] = await p.screenshot(); await p.close();
  }));
  const todo = Object.entries(LANGS).filter(([l]) => !only.length || only.includes(l));
  await Promise.all([0, 1, 2].map(async () => {
    const f = await browser.newPage({ viewport: { width: W, height: H } });
    for (let next; (next = todo.shift());) {
      const [lang, t] = next, noto = NOTO[lang], out = join(here, 'screenshots', lang); mkdirSync(out, { recursive: true });
      const face = noto ? `"Noto Sans ${noto} Variable"` : ['ru', 'vi', 'tr'].includes(lang) ? '"Nunito Variable"' : '"Lilita One"';
      for (const [i, [name, draw]] of Object.entries(PICTURES).entries()) {
        await f.setContent(`<html lang="${lang}">${['@fontsource/lilita-one', '@fontsource-variable/nunito', noto && `@fontsource-variable/noto-sans-${noto.toLowerCase()}`].filter(Boolean).map((x) => `<link rel="stylesheet" href="${site}/${x}/index.css">`).join('')}<style>
          * { margin: 0; box-sizing: border-box } body { width: ${W}px; height: ${H}px; overflow: hidden; position: relative }
          h1 { position: absolute; left: 50px; width: ${W - 100}px; text-align: center; text-wrap: balance; white-space: pre-line; word-break: auto-phrase; font-family: ${face}, "Nunito Variable"; font-weight: ${face === '"Lilita One"' ? 400 : 900}; line-height: ${noto || face.includes('Nunito') ? 1.16 : 1}; paint-order: stroke fill; -webkit-text-stroke: .13em ${INK}; filter: drop-shadow(0 .07em 0 ${INK}) }
          h1 span { white-space: nowrap } :lang(ko) h1 { word-break: keep-all } .charm { width: 72%; height: 72% } .charm svg { width: 100%; height: 100%; display: block }
        </style>${draw(t)}</html>`);
        const small = await f.evaluate(async () => {
          document.querySelectorAll('.charm svg').forEach((s) => { const b = s.getBBox(); s.setAttribute('viewBox', `${b.x + b.width / 2 - 25} ${b.y + b.height / 2 - 25} 50 50`); });
          await document.fonts.ready; await Promise.all([...document.images].map((x) => x.decode()));
          return Math.min(1, ...[...document.querySelectorAll('h1')].map((e) => { const full = parseFloat(e.style.fontSize); let s = full; while (s > 40 && (e.scrollWidth > e.clientWidth || e.offsetHeight > e.dataset.max)) e.style.fontSize = `${s -= 2}px`; return s / full; }));
        });
        if (small < 0.5) throw new Error(`${lang}/${name}: the words are too long`);
        await f.screenshot({ path: join(out, `${i + 1}_${name}.jpg`), type: 'jpeg', quality: 82 });
      }
      console.log(lang);
    }
    await f.close();
  }));
} finally { await browser.close(); server.close(); }
