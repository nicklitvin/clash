// Makes the App Store screenshots from the real game, with captions in every language: node clatter/listing/shoot.mjs FONTS
// Needs Playwright. FONTS is a folder where this was run, for letters the game's own fonts don't have:
//   npm i @fontsource/lilita-one @fontsource-variable/nunito @fontsource-variable/noto-sans-{jp,kr,sc,tc,thai,arabic}
// English captions are below, the others in captions/<language>.json (en-GB, en-AU and en-CA use the English pictures).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../../overcharm'), fonts = join(process.argv[2] || '', 'node_modules');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = createServer((q, r) => { try { const path = normalize(new URL(q.url, 'http://x').pathname), f = path.startsWith('/@fontsource') ? join(fonts, path) : join(root, path); r.setHeader('Access-Control-Allow-Origin', '*'); const b = readFileSync(f); r.setHeader('Content-Type', TYPES[extname(f)] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0, '127.0.0.1');
await new Promise((d) => server.once('listening', d));
const site = `http://127.0.0.1:${server.address().port}`, url = `${site}/dice/index.html`;
const NOTO = { ja: 'JP', ko: 'KR', 'zh-Hans': 'SC', 'zh-Hant': 'TC', th: 'Thai', 'ar-SA': 'Arabic' };
const LANGS = { 'en-US': null }; for (const f of readdirSync(join(here, 'captions'))) LANGS[f.replace('.json', '')] = JSON.parse(readFileSync(join(here, 'captions', f), 'utf8'));

const table = (o) => { const g = KitDebug.g; Object.assign(g, o); if (o.charms) g.charms = o.charms.map(([id, n]) => ({ id, n: n || 0 })); KitDebug.drawAll(); };
const pick = async (p, on) => { for (const i of on) await p.click(`#board .dieb:nth-child(${i})`); await p.waitForTimeout(400); };
const SHOTS = [
  ['combo', 'Pick your best hand', 'Pairs, runs and full houses multiply your points', async (p) => {
    await p.evaluate(table, { round: 4, target: 900, score: 312, coins: 9, vals: [6, 6, 6, 2, 2], charms: [['cat'], ['cherries'], ['crown']] }); await pick(p, [1, 2, 3, 4, 5]); }],
  ['shop', 'Stack lucky charms', 'More than 60, and they all work together', async (p) => {
    await p.evaluate(table, { round: 6, coins: 23, charms: [['cat'], ['bell'], ['egg', 1.8], ['mirror']] });
    await p.evaluate(() => { const g = KitDebug.g; g.score = g.target; g.endRound([]); ['crystal', 'teapot', 'parrot'].forEach((id, i) => { g.offers[i].id = id; g.offers[i].price = [9, 6, 6][i]; }); KitDebug.openShop(); }); await p.waitForTimeout(900); }],
  ['score', 'Watch the numbers fly', 'Every charm adds to the combo', async (p) => {
    await p.evaluate(table, { round: 9, target: 5200, score: 1140, coins: 14, vals: [6, 6, 6, 6, 3], charms: [['cat'], ['bell'], ['egg', 2.2], ['mirror'], ['trophy']] }); await pick(p, [1, 2, 3, 4]);
    await p.click('#cash'); await p.waitForFunction(() => +document.querySelector('#mult').textContent.replace(/,/g, '') > 60, null, { timeout: 15000 }); await p.waitForTimeout(250); }],
  ['wheel', 'Spin the Lucky Wheel', 'Whatever it lands on is yours', async (p) => {
    await p.evaluate(table, { round: 5, coins: 30, charms: [['cat'], ['bell']] });
    await p.evaluate(() => { const g = KitDebug.g; g.score = g.target; g.endRound([]); g.offers[5] = Object.assign({}, g.offers[5], { kind: 'box', id: 'box', price: 4, sold: false }); KitDebug.openShop(); }); await p.waitForTimeout(600);
    await p.click('[data-o="5"]'); await p.click('#tbuy'); await p.waitForSelector('#wheel button:not([disabled])', { timeout: 15000 }); await p.waitForTimeout(500); }],
  ['challenges', 'Take on challenges', 'Each one changes the whole run', async (p) => { await p.evaluate(() => { KitDebug.g = null; }).catch(() => {}); await p.reload(); await p.waitForTimeout(900); await p.click('#modes'); await p.waitForTimeout(700); }],
  ['charms', 'Collect them all', 'Achievements add new charms to the shop', async (p) => { await p.reload(); await p.waitForTimeout(900); await p.click('#all'); await p.waitForTimeout(700); }],
];
const browser = await chromium.launch(), shots = [];
try {
  await Promise.all([0, 1].map(async (lane) => {
    for (const [i, [name, title, sub, play]] of SHOTS.entries()) {
      if (i % 2 !== lane) continue;
      const p = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 }); p.setDefaultTimeout(9000);
      p.on('pageerror', (e) => { console.error(name, e.message); process.exitCode = 1; });
      // like the app before an ad has loaded, so no grey box stands in for one
      await p.addInitScript(() => { const seen = new Proxy({}, { get: () => ({ postMessage() {} }) }); window.webkit = { messageHandlers: seen }; localStorage.setItem('clatter-taught', '1'); });
      await p.goto(url); await p.waitForTimeout(500);
      if (await p.$('#sheet.in')) { await p.click('#sheet [data-x]'); await p.waitForTimeout(400); }   // what's new
      await p.click('#new'); await p.waitForTimeout(400); if (i < 4) { await p.click('#swap'); await p.waitForTimeout(1600); }
      await play(p); const shot = (await p.screenshot()).toString('base64'); await p.close();
      shots.push([i, name, title, sub, shot]); console.log(name);
    }
  }));
  const todo = Object.entries(LANGS);
  await Promise.all([0, 1, 2].map(async () => {
    const f = await browser.newPage({ viewport: { width: 1320, height: 2868 } });
    for (let next; (next = todo.shift());) {
      const [lang, captions] = next, noto = NOTO[lang], out = join(here, 'screenshots', lang); mkdirSync(out, { recursive: true });
      const face = noto ? `"Noto Sans ${noto} Variable"` : ['ru', 'vi', 'tr'].includes(lang) ? '"Nunito Variable"' : '"Lilita One"';
      for (const [i, name, title, sub, shot] of shots) {
        const [head, line] = captions ? captions[name] : [title, sub];
        await f.setContent(`<html lang="${lang}"><link rel="stylesheet" href="${site}/@fontsource/lilita-one/index.css"><link rel="stylesheet" href="${site}/@fontsource-variable/nunito/index.css">${noto ? `<link rel="stylesheet" href="${site}/@fontsource-variable/noto-sans-${noto.toLowerCase()}/index.css">` : ''}<style>
          * { margin: 0; box-sizing: border-box }
          body { width: 1320px; height: 2868px; overflow: hidden; text-align: center; color: #fff; background: radial-gradient(1200px 1000px at 50% 30%, #4a86de, transparent), ${['#1f4d94', '#4a2a7a'][i % 2]} }
          h1, p { white-space: nowrap; width: max-content; position: absolute; left: 50%; transform: translate(-50%, -50%) }
          h1 { font: ${face === '"Lilita One"' ? 400 : 900} 124px/1.2 ${face}, "Nunito Variable"; top: 205px } p { font: 800 50px/1.4 ${noto ? face + ', ' : ''}"Nunito Variable"; color: #e3edff; top: 330px }
          div { position: absolute; top: 435px; left: 115px; width: 1090px; border-radius: 120px; overflow: hidden; border: 14px solid #14162b; box-shadow: 0 40px 120px #0008 } img { width: 100%; display: block }
        </style><h1 dir="auto">${head}</h1><p dir="auto">${line}</p><div><img src="data:image/png;base64,${shot}"></div></html>`);
        const small = await f.evaluate(async () => {   // long captions shrink to fit
          await document.fonts.ready; const size = {};
          for (const t of ['h1', 'p']) { const e = document.querySelector(t); let s = parseFloat(getComputedStyle(e).fontSize); const full = s; while (e.offsetWidth > 1210) e.style.fontSize = `${s -= 1}px`; size[t] = s / full; }
          return size;
        });
        if (small.h1 < 0.6 || small.p < 0.6) throw new Error(`${lang}/${name}: the caption is too long`);
        await f.screenshot({ path: join(out, `${i + 1}_${name}.jpg`), type: 'jpeg', quality: 78 });
      }
    }
    await f.close();
  }));
} finally { await browser.close(); server.close(); }
