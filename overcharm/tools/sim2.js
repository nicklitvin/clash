// Balance check for the dice and slot grid games: node tools/sim2.js dice|slots [runs]
// Add "all" to play with every charm unlocked: node tools/sim2.js dice 100 all
// MODE=avalanche node tools/sim2.js dice 50 plays a challenge.
// A casual player and a careful one play full runs; prints how far each gets.
const which = process.argv[2] || 'dice', N = +process.argv[3] || 300, A = require('./auto.js'), D = require(`../${which}/rules.js`), K = require('../shared/run.js');
const copy = (g) => { const o = Object.create(D.Game.prototype); Object.assign(o, g); o.charms = g.charms.map((c) => ({ ...c })); for (const k of ['vals', 'sel', 'grid']) if (g[k]) o[k] = g[k].slice(); o.levels = { ...g.levels }; o.stats = { ...g.stats }; o.rnd = Math.random; o.target = Infinity; return o; };
// charms and rules that can make a smaller hand the better one, so the careful player tries them all
const FUSSY = ['teddy', 'mouse', 'shell', 'duck', 'snail', 'ant', 'parrot', 'chameleon', 'record', 'passport'];
const choose = (g) => { if (which !== 'dice') return g; if (!g.charms.some((c) => FUSSY.includes(c.id)) && !['repeat', 'lock'].includes(g.rule) && !g.M.once && !g.M.lock) return A.auto(g); return A.put(g, A.options(g).map((o) => [o, raw(A.put(copy(g), o))]).sort((a, b) => b[1] - a[1])[0][0]); };
const now = (g) => raw(which === 'dice' ? choose(copy(g)) : g);
const raw = (g) => { const h = copy(g), s = h.score; h.hands = Math.max(2, h.hands); h.handsMax = g.hands === g.handsMax ? h.hands : 9; h.finish(); return h.score - s; };
const play = {
  dice: {
    casual(g) {   // keeps the biggest match, rolls everything else, scores when 3 match or two rerolls are used
      g.roll();
      for (let k = 0; g.rolls && k < 2; k++) { const b = A.auto(g).hand(), m = A.options(g).filter((o) => o.every((i) => g.vals[i] === g.vals[o[0]])).sort((x, y) => y.length - x.length)[0]; if (b && (b.on.length >= 4 && b.id.startsWith('row') || m.length >= 3)) break; g.sel = g.vals.map((_, i) => !(m.length > 1 ? m.includes(i) : g.vals[i] === 6)); if (!g.roll().length) break; }
      A.auto(g).finish();
    },
    careful(g) {   // tries keeping every set of dice and samples what a reroll brings
      g.roll(); const most = Math.ceil(g.rolls / g.hands) + 1, need = g.target - g.score;
      for (let used = 0; g.rolls && used < most && now(g) < need; used++) {
        const n = g.vals.length; let best = now(g), keep = null;
        for (let m = 0; m < (1 << n) - 1; m++) { let s = 0; const T = 14; for (let t = 0; t < T; t++) { const h = copy(g); h.sel = g.vals.map((_, i) => !(m >> i & 1)); h.roll(); s += now(h); } if (s / T > best * (used ? 1.15 : 1.05)) { best = s / T; keep = m; } }
        if (keep == null) break; g.sel = g.vals.map((_, i) => !(keep >> i & 1)); g.roll();
      }
      choose(g).finish();
    },
  },
  slots: {
    casual(g) { g.spin(); while (g.nudges) { const b = g.preview(); let c = -1, v = b.pts * b.mult * 1.05; for (let i = 0; i < 4; i++) { if (Math.random() < 0.4) continue; const h = copy(g); h.nudge(i); const p = h.preview(); if (p.pts * p.mult > v) { v = p.pts * p.mult; c = i; } } if (c < 0) break; g.nudge(c); } g.finish(); },
    careful(g) { g.spin(); let best = now(g), plan = []; const go = (h, from, path) => { for (let i = from; i < 4; i++) { const k = copy(h); k.nudge(i); const p = path.concat(i), v = now(k); if (v > best) { best = v; plan = p; } if (k.nudges) go(k, i, p); } }; go(g, 0, []); plan.forEach((c) => g.nudge(c)); g.finish(); },
  },
}[which];
const WORTH = { domino: 5, button: 5, campfire: 5.5, telescope: 4, caterpillar: 6, book: 6.5, toolbox: 5, suitcase: 7, rocket: 6, elephant: 6, whale: 8, volcano: 8, goose: 6, penny: 4.5, purse: 4.5, magpie: 5.5, safe: 5.5, tree: 6.5, parrot: 6, chameleon: 6, record: 5, passport: 6, teddy: 5, shell: 4.6, ant: 5, mouse: 6, snail: 6, duck: 7, crown: 9, bullseye: 7, starjar: 9, magnet: 9, elastic: 7, mirror: 7, rooster: 7, hourglass: 7, snowball: 7, centipede: 7, ribbon: 5, teapot: 5, cat: 4, candle: 4, ladybug: 5, dice: 5, piggy: 4, phoenix: 6, brick: 6, socks: 6, abacus: 7, chest: 5, mountain: 7, crystal: 9, net: 5, plane: 7, cactus: 7, octopus: 9, pins: 6, sprout: 6, train: 6, balloon: 7, beehive: 8, egg: 9, trophy: 9, anchor: 8, gem: 7, umbrella: 6, drum: 6, key: 5, mushroom: 7, kite: 5, medal: 5 };
if (which === 'slots') Object.assign(WORTH, { pcherry: 7, cat: 3 });
const W = (id) => WORTH[id] || 4.5;
function shop(g, smart) {
  for (let k = 0; k < 7; k++) {
    const o = g.offers.map((x, i) => [x, i]).filter(([x]) => g.canBuy(x)).map(([x, i]) => [x.kind === 'charm' ? (smart ? W(x.id) : 2 + Math.random() * 3) : x.kind === 'hand' ? (smart ? ({ three: 5, pairs: 5, full: 5, four: 5, pair: 4.6, row4: 4 }[x.id] || 3) - (g.charms.length < 4 ? 0.6 : 0) + 0.5 * (g.level(x.id) - 1) : 2 + Math.random() * 2) : x.kind === 'box' ? (smart ? 4.2 : 2 + Math.random() * 2) : ({ prism: 6, star: 6, charged: 4, bee: 4, clover: 4, wild: 4, six: 4, high: 4, plant: smart ? 5 : 2, ripen: smart ? 5 : 2, pluck: smart ? 4 : 2 }[x.id] || 2), i]).sort((a, b) => b[0] - a[0]);
    if (o.length && (!smart || o[0][0] >= 4)) { if (g.buy(o[0][1])) { if (g.pick) { const f = g.pick.from; if (!smart) { g.applyPick(f[Math.floor(Math.random() * f.length)]); continue; } if (g.pick.id === 'pluck') { g.applyPick(f[f.length - 1]); continue; } g.applyPick(smart && which === 'dice' ? f.slice().sort((a, b) => g.loses(g.pick.id, a).length - g.loses(g.pick.id, b).length || g.die(b).fx.length - g.die(a).fx.length)[0] : f[0]); } continue; } }
    if (smart && g.charms.length >= g.slots) { let w = 0; g.charms.forEach((c, i) => { if (W(c.id) < W(g.charms[w].id)) w = i; }); const up = g.offers.find((x) => !x.sold && x.kind === 'charm' && W(x.id) > W(g.charms[w].id) && g.coins + g.sellPrice(w) >= x.price); if (up) { g.sell(w); g.buy(g.offers.indexOf(up)); continue; } }
    if (smart && g.coins >= g.rerollCost + 6) { g.reroll(); continue; } break;
  }
}
for (const [name, smart, n] of [['casual', false, N * 3], ['careful', true, N]]) {
  const rs = [], t0 = Date.now();
  for (let i = 0; i < n; i++) { const g = new D.Game(null, Math.floor(Math.random() * 1e9), process.env.MODE), per = []; if (process.argv[4] === 'all') g.unlocked = Object.keys(D.CHARMS); while (g.phase !== 'over' && g.round < 25) { if (g.phase !== 'play') { per[g.round] = g.score / (g.handsMax - g.hands); shop(g, smart); g.leaveShop(); } else play[name](g); } rs.push({ round: g.round, per, charms: g.charms.map((c) => c.id) }); }
  const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  console.log(`\n${which} ${name}: ${n} runs, ${(rs.filter((r) => r.round > K.ROUNDS).length / n * 100).toFixed(1)}% win, median end round ${mid(rs.map((r) => r.round))} (${Date.now() - t0} ms)`);
  console.log(' reach round: ' + Array.from({ length: 16 }, (_, i) => `${i + 1}:${Math.round(rs.filter((r) => r.round > i).length / n * 100)}%`).join(' '));
  console.log(` typical ${D.hand}: ` + Array.from({ length: 13 }, (_, i) => { const a = rs.map((r) => r.per[i + 1]).filter((x) => x != null); return a.length ? Math.round(mid(a)) : '-'; }).join(' '));
  if (smart) { const w = {}; rs.forEach((r) => r.charms.forEach((c) => { (w[c] = w[c] || []).push(r.round); })); console.log(' average end round with: ' + Object.entries(w).filter((x) => x[1].length > n / 30).map(([k, v]) => [k, v.reduce((a, b) => a + b) / v.length]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); }
}
