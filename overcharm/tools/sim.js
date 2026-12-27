// Plays many runs with two kinds of player and prints how far each gets: node tools/sim.js [runs]
const E = require('../game/engine.js');
const N = +process.argv[2] || 200;
const clone = (g) => { const o = Object.create(E.Game.prototype); Object.assign(o, g); o.charms = g.charms.map((c) => ({ ...c })); o.hand = g.hand.slice(); o.stack = g.stack.slice(); o.pile = g.pile.slice(); o.used = []; o.stats = { ...g.stats }; o.rnd = () => 0.5; return o; };
const gain = (before, g) => g.score - before;
// score if cashed now
const now = (g) => { if (!g.stack.length) return 0; const h = clone(g); h.cash(); return gain(g.score, h); };
// best result using only the cards in hand (no refills), up to `d` more cards
function best(g, d) {
  let v = now(g); if (!d) return v;
  for (let i = 0; i < g.hand.length; i++) {
    const h = clone(g), id = h.hand.splice(i, 1)[0], st = h.stacks; h.land(id, false);
    v = Math.max(v, h.stacks < st || h.phase !== 'play' ? gain(g.score, h) : best(h, d - 1));
  }
  return v;
}
// careful: looks 3 cards ahead and weighs a blind hit against what is left in the deck
function careful(g) {
  const stay = now(g); let act = ['cash'], v = stay;
  for (let i = 0; i < g.hand.length; i++) {
    const h = clone(g), id = h.hand.splice(i, 1)[0], st = h.stacks; h.land(id, false);
    const x = h.stacks < st || h.phase !== 'play' ? gain(g.score, h) : Math.max(best(h, 2), g.stack.length ? 0 : 1);
    if (x > v) { v = x; act = ['play', i]; }
  }
  const pool = g.pile, t = Math.min(10, pool.length); let sum = 0;
  for (let k = 0; k < t; k++) { const h = clone(g), id = pool[Math.floor(k * pool.length / t)], st = h.stacks; h.land(id, true); sum += h.stacks < st || h.phase !== 'play' ? gain(g.score, h) : best(h, 1); }
  if (t && sum / t > v * 1.02) { v = sum / t; act = ['hit']; }
  const need = (g.target - g.score) / g.stacks;
  if (g.swaps > 0 && v < need && g.count().total !== 0) act = ['swap'];
  return act;
}
// casual: adds the biggest card that fits, cashes at 17+, sometimes hits blind when low
function casual(g) {
  const t = g.count().total;
  if (t >= 17) return ['cash'];
  let bi = -1, bv = -1; g.hand.forEach((id, i) => { const n = g.count(g.card(id)); if (!n.bust && n.total > bv) { bv = n.total; bi = i; } });
  if (bi < 0) return g.swaps ? ['swap'] : ['cash'];
  if (t > 0 && t < 11 && Math.random() < 0.3) return ['hit'];
  return ['play', bi];
}
const WORTH = { crown: 9, bullseye: 9, starjar: 7, rooster: 7, hourglass: 7, elastic: 7, magnet: 7, ribbon: 6, snowball: 7, centipede: 5, ladybug: 5, fish: 5, dice: 5, piggy: 4, cat: 5, boat: 4, mirror: 3, candle: 3 };
function shop(g, smart) {
  for (let k = 0; k < 6; k++) {
    const o = g.offers.map((x, i) => [x, i]).filter(([x]) => g.canBuy(x)).map(([x, i]) => [x.kind === 'charm' ? (smart ? WORTH[x.id] || 3 : 2 + Math.random() * 3) : (x.id === 'prism' || x.id === 'charged' ? 2.5 : 1.5), i]).sort((a, b) => b[0] - a[0]);
    if (o.length && (o[0][0] >= 3 || g.charms.length >= 5 || !smart)) { g.buy(o[0][1]); if (g.pick) g.applyPick(g.pick.cards[0]); continue; }
    if (smart && g.charms.length >= 5) { let w = 0; g.charms.forEach((c, i) => { if ((WORTH[c.id] || 3) < (WORTH[g.charms[w].id] || 3)) w = i; }); const up = g.offers.find((x) => !x.sold && x.kind === 'charm' && (WORTH[x.id] || 3) > (WORTH[g.charms[w].id] || 3) && g.coins + g.sellPrice(w) >= x.price); if (up) { g.sell(w); g.buy(g.offers.indexOf(up)); continue; } }
    if (smart && g.coins >= g.rerollCost + 6) { g.reroll(); continue; }
    break;
  }
}
function run(bot, smart, cap) {
  const g = new E.Game(null, Math.floor(Math.random() * 1e9)), per = [];
  while (g.phase !== 'over' && g.round <= cap) {
    if (g.phase === 'shop' || g.phase === 'won') { per[g.round] = g.score / (g.stacksMax - g.stacks); shop(g, smart); g.leaveShop(); continue; }
    const [a, i] = bot(g); if (a === 'play') g.play(i); else g[a]();
  }
  return { round: g.round, per, stats: g.stats, charms: g.charms.map((c) => c.id) };
}
for (const [name, bot, smart, n] of [['casual', casual, false, N * 4], ['careful', careful, true, N]]) {
  const t0 = Date.now(), rs = Array.from({ length: n }, () => run(bot, smart, 30)), won = rs.filter((r) => r.round > E.ROUNDS).length;
  console.log(`\n${name}: ${n} runs, ${(won / n * 100).toFixed(1)}% win, median end round ${rs.map((r) => r.round).sort((a, b) => a - b)[n >> 1]}  (${Date.now() - t0} ms)`);
  console.log(' reach round: ' + Array.from({ length: 16 }, (_, i) => `${i + 1}:${Math.round(rs.filter((r) => r.round > i).length / n * 100)}%`).join(' '));
  const med = (r) => { const a = rs.map((x) => x.per[r]).filter((x) => x != null).sort((x, y) => x - y); return a.length ? Math.round(a[a.length >> 1]) : '-'; };
  console.log(' typical stack: ' + Array.from({ length: 14 }, (_, i) => med(i + 1)).join(' '));
  const S = (k) => rs.reduce((x, r) => x + r.stats[k], 0); console.log(` per stack: 21s ${(S('twentyones') / S('stacks')).toFixed(2)}, busts ${(S('busts') / S('stacks')).toFixed(2)}, blind hits ${(S('blind') / S('stacks')).toFixed(2)}`);
  if (smart) { const w = {}; rs.forEach((r) => r.charms.forEach((c) => { w[c] = w[c] || [0, 0]; w[c][0]++; w[c][1] += r.round; })); console.log(' average end round with: ' + Object.entries(w).filter((x) => x[1][0] > n / 25).map(([k, v]) => [k, v[1] / v[0]]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); }
}
