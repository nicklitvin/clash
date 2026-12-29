// Throws random play at the dice and slot grid rules with every charm, upgrade and house rule: node tools/check.js
const assert = require('assert'), A = require('./auto.js'), pick = (a) => a[Math.floor(Math.random() * a.length)];
for (const which of ['dice', 'slots']) {
  const D = require(`../${which}/rules.js`), fired = new Set(), used = new Set(), rules = new Set(), C = Object.keys(D.CHARMS); let n = 0;
  for (let run = 0; run < 1500; run++) {
    let g = new D.Game(null, run);
    for (let step = 0; step < 60 && g.phase !== 'over'; step++) {
      if (g.phase !== 'play') {
        g.coins += 12; const o = pick(g.offers), i = g.offers.indexOf(o), c0 = g.coins; if (g.buy(i)) { assert.equal(g.coins, c0 - o.price + (g.gift && g.gift.box === 'coins' ? D.BOX.coins.n : 0)); if (g.pick) { used.add(g.pick.id); assert(g.applyPick(pick(g.pick.from))); } else if (o.kind === 'tweak') used.add(o.id); else if (o.kind !== 'charm') { used.add(o.kind + (g.gift.box || '')); assert(g.gift); delete g.gift; } }
        if (Math.random() < 0.5) { g.charms = C.slice().sort(() => Math.random() - 0.5).slice(0, 5).map((id) => ({ id, n: D.CHARMS[id].n || 0 })); g.leaveShop(); } continue;
      }
      rules.add(g.rule);
      if (which === 'dice') { g.roll(); if (g.rule === 'toll') g.coins += 20; if (g.rule === 'sleep') assert(g.charms.filter((c) => c.off).length <= 1); while (g.rolls && Math.random() < 0.7) { g.vals.forEach((_, i) => { if (Math.random() < 0.5) g.toggle(i); }); const was = g.vals.slice(), sel = g.vals.map((_, i) => !!g.sel[i]), left = g.rolls, r = g.roll(); assert.deepEqual(r.length ? r[0].out : [], sel.flatMap((s, i) => (s ? [i] : []))); assert(g.vals.every((v, i) => sel[i] || v === was[i]), 'a die that was not picked changed'); assert.equal(g.rolls, left - (r.length ? 1 : 0)); } assert(g.vals.every((v) => v >= 1 && v <= 6)); g.sel = []; assert.deepEqual(g.finish(), [], 'scored without picking'); assert.equal(g.preview().pts, 0); if (Math.random() < 0.6) A.put(g, pick(A.options(g))); else { g.sel = g.vals.map(() => Math.random() < 0.5); g.sel[0] = true; } } else { g.spin(); while (g.nudges && Math.random() < 0.7) g.nudge(pick([0, 1, 2, 3])); assert.equal(g.grid.length, 16); }
      if (which === 'slots') assert(g.bag.length >= 16);
      const before = JSON.stringify(g.save()); g.preview(); assert.equal(JSON.stringify(g.save()), before, 'the preview changed something');
      const twin = new D.Game(JSON.parse(before)), a = g.finish(), b = twin.finish(); assert.deepEqual(a, b, 'a saved game played differently');
      const own = JSON.parse(before).charms; let p = 0, m = 1, shown = null;
      for (const e of a) { if (e.slot >= 0 && own[e.slot]) fired.add(own[e.slot].id); if (e.t === 'pts') p += e.v; if (e.t === 'mult') m = Math.round((m + e.v) * 100) / 100; if (e.t === 'x') m = Math.round(m * e.v * 100) / 100; if (e.t === 'score') { shown = e; assert.equal(e.v, Math.round(p * m)); } }
      assert(shown && Number.isFinite(shown.v) && shown.v >= 0); if (g.score < g.target && g.hands > 0) assert.equal(g.phase, 'play'); n++;
    }
  }
  const quiet = C.filter((c) => !fired.has(c));
  console.log(`${which}: ${n} hands fine. upgrades used ${used.size}/${Object.keys(D.TWEAKS).length + (D.BOX ? 1 + Object.keys(D.BOX).length : 0)}, house rules ${rules.size - 1}/${Object.keys(D.RULES).length}. charms with no event of their own: ${quiet.join(', ')}`);
}
{ // every hand is named right, and rerolls are shared by the round
  const D = require('../dice/rules.js');
  // a player that picks the best hand by itself
  class P extends D.Game { fresh() { if (this.ready && !this.picked.length) A.auto(this); return this; } finish() { if (this.phase === 'play') this.fresh(); return super.finish(); } preview() { A.auto(this); return super.preview(); } }
  const top1 = (s) => A.auto(s).hand(), g = new P(null, 1), id = (v, rule = null) => { g.vals = v; g.rule = rule; const h = top1(g); if (h) assert.equal(new Set(h.on).size, h.on.length); return h && h.id; };
  for (const k in D.HANDS) assert.equal(id(D.HANDS[k].eg), k);
  const seen = {}; for (let n = 0; n < 7776; n++) { const v = [1, 6, 36, 216, 1296].map((p) => 1 + Math.floor(n / p) % 6), h = id(v); seen[h] = (seen[h] || 0) + 1; }
  assert.equal(seen.five, 6); assert.equal(seen.four, 150); assert.equal(seen.full, 300); assert.equal(seen.row5, 240); assert.equal(seen.three, 1200 - 0);
  assert.equal(id([1, 1, 4, 6, 3], 'ones'), 'high'); { const pts = (v, rule = null) => { g.vals = v; g.rule = rule; return g.preview().pts; }; assert.equal(pts([3, 3, 1, 5, 6]), 6, 'only the pair scores'); assert.equal(pts([1, 1, 4, 6, 3]), 2, '1s in the hand score'); assert.equal(pts([1, 2, 3, 4, 6], 'ones'), 10, '1s score in a run'); assert.equal(pts([1, 2, 4, 6, 4]), 8); assert.equal(pts([1, 2, 4, 5, 6], 'norow'), 6, 'no hand: the highest die'); assert.equal(pts([1, 1, 4, 6, 3], 'ones'), 6); } assert.equal(id([1, 2, 3, 4, 5], 'norow'), 'high');
  const r = new P(null, 5); r.target = 1e9; r.roll(); assert.equal(r.rolls, D.REROLLS); assert.deepEqual(r.roll(), []);
  r.toggle(0); r.toggle(3); r.roll(); assert.equal(r.rolls, D.REROLLS - 1); r.finish(); r.roll(); assert.equal(r.rolls, D.REROLLS - 1);
  while (r.rolls) { r.toggle(1); assert(r.roll().length); } r.finish(); assert.equal(r.roll().length, 1, 'the first roll of a throw is always free'); assert(!r.canReroll);
  const u = new P(null, 9), t0 = u.targetFor(2); u.levelUp('pair'); u.vals = [6, 6, 1, 2, 4]; assert.equal(top1(u).mult, D.HANDS.pair.mult + D.HANDS.pair.up);
  u.phase = 'shop'; u.next = { rolls: true, hands: true, target: true }; u.leaveShop(); assert.equal(u.rolls, D.REROLLS + 3); assert.equal(u.hands, 5); assert.equal(u.target, Math.round(t0 * 0.75 / 10) * 10);
  u.phase = 'shop'; u.leaveShop(); assert(u.rolls <= D.REROLLS && u.hands <= 4, 'a box buff lasted two rounds');
  for (let n = 0; n < 300; n++) {   // the copycat always copies, and there is only one
    const s = new D.Game(null, n); s.rule = null; s.apply('echo', 1 + n % 4); const i = 1 + n % 4; s.roll(); assert.equal(s.vals[i], s.vals[i - 1]); s.toggle(i - 1); s.toggle(i); const e = s.roll()[0]; assert.equal(s.vals[i], s.vals[i - 1]); assert.deepEqual(e.copies, [i]);
    assert.deepEqual(s.choices('echo'), []); s.phase = 'shop'; assert(!s.rollOffers().some((o) => o.id === 'echo'));
  }
  { // only the picked dice count, and the best hand among them
    const s = new D.Game(null, 1), on = (v, ...o) => { s.vals = v; s.sel = v.map((_, i) => o.includes(i)); const b = s.hand(), p = s.preview(); return [b && b.id, p.pts]; }; s.rule = null;
    assert.deepEqual(on([6, 6, 6, 1, 2], 0, 1), ['pair', 12]); assert.deepEqual(on([6, 6, 6, 1, 2], 0, 1, 2), ['three', 18]); assert.deepEqual(on([6, 6, 6, 1, 2], 0, 1, 2, 3), ['three', 18]); assert.deepEqual(on([6, 4, 6, 1, 2], 0, 1, 2), ['pair', 12]); assert.deepEqual(s.scoring(), [0, 2]); assert.deepEqual(on([6, 6, 6, 1, 2], 3, 4), ['high', 2]); { s.levelUp('high', 9); assert.deepEqual(on([6, 6, 4, 1, 2], 0, 1, 2), ['pair', 12], 'never instead of another hand'); assert.deepEqual(on([6, 6, 4, 1, 2], 2), ['high', 4]); assert.equal(s.hand().mult, D.HANDS.high.mult + 9 * D.HANDS.high.up); s.levels = {}; }
    assert.deepEqual(on([1, 2, 3, 5, 5], 0, 1, 2), ['row3', 6]); assert.deepEqual(on([1, 2, 3, 5, 5], 0, 1, 2, 3), ['row3', 6]); assert.deepEqual(on([5, 3, 5, 3, 5], 0, 1, 2, 3, 4), ['full', 21]); assert.deepEqual(on([5, 3, 5, 3, 5], 0, 1, 2, 3), ['pairs', 16]); assert.deepEqual(on([4, 1, 2, 6, 6]), [null, 0]);
    s.charms = [{ id: 'elastic', n: 0 }]; assert.equal(on([1, 2, 4, 6, 6], 0, 1, 2)[0], 'row3'); assert.equal(on([1, 2, 4, 6, 6], 0, 1, 2, 3)[0], 'row3');
    s.charms = []; s.rolls = 0; s.vals = [3, 3, 1, 5, 6]; s.sel = []; s.target = 1e9; assert(s.toggle(0) && s.toggle(1), 'dice can be picked with no rerolls left'); assert.deepEqual(s.roll(), []); assert.equal(s.finish().find((e) => e.t === 'score').pts, 6);
    // the dice that didn't score stay, and the next roll throws only the others, for free
    assert.deepEqual(s.vals, [0, 0, 1, 5, 6]); assert(!s.ready); assert(!s.toggle(3)); assert.deepEqual(s.finish(), []); const back = new D.Game(JSON.parse(JSON.stringify(s.save())));
    for (const q of [s, back]) { const e = q.roll()[0]; assert.deepEqual(e.out, [0, 1]); assert.equal(q.rolls, 0); assert(q.ready && q.vals[0] && q.vals[1]); assert.deepEqual(q.vals.slice(2), [1, 5, 6]); }
    s.vals = [6, 6, 4, 1, 2]; s.sel = [1, 1, 1]; s.finish(); assert.deepEqual(s.vals, [0, 0, 4, 1, 2], 'a picked die that sat out stays'); s.charms = [{ id: 'octopus', n: 0 }]; s.roll(); assert.equal(s.vals.length, s.count);
    s.target = 1; s.sel = [1]; s.finish(); assert.deepEqual(s.vals, [], 'a new round starts with nothing on the table');
  }
  { // hands that need more than five dice still score, but never come up as an upgrade
    const s = new P(null, 6, 'avalanche'), got = new Set(); assert.equal(s.count, 8); for (let i = 0; i < 3000; i++) got.add(s.pickHand()); assert.deepEqual([...got].sort(), Object.keys(D.HANDS).filter((k) => D.HANDS[k].eg.length < 6).sort());
    s.rule = null; s.vals = [6, 6, 6, 6, 6, 6, 1, 2]; assert.equal(top1(s).id, 'six');
  }
  { // die upgrades only go on dice you still throw
    for (const [ids, n] of [[[], 5], [['plane'], 4], [['cactus'], 3], [['plane', 'cactus'], 2], [['magnet'], 5]]) {
      const s = new D.Game(null, 7); s.phase = 'shop'; s.charms = ids.map((id) => ({ id, n: 0 })); assert.deepEqual(s.choices('gold'), [0, 1, 2, 3, 4].slice(0, n)); s.coins = 99; s.offers = [{ kind: 'tweak', id: 'gold', price: 4 }]; assert(s.buy(0)); assert.equal(s.pick.from.length, n); s.pick = null;
      for (let i = 0; i < 300; i++) { s.gain({ kind: 'box' }); if (s.gift.box === 'die') assert(s.gift.die < n, 'the wheel upgraded a missing die'); }
    }
  }
  { // a die holds two upgrades, and a third pushes out the oldest
    const s = new D.Game(null, 3), put = (...ids) => { s.set[1].fx = []; ids.forEach((id) => s.apply(id, 1)); return s.set[1].fx.join(); }; s.rule = null; s.charms = [];
    assert.equal(put('gold', 'prism'), 'gold,prism'); assert.equal(put('gold', 'prism', 'charged'), 'prism,charged'); assert.equal(put('gold', 'high', 'bright'), 'high,bright'); assert.equal(put('high', 'six'), 'high,six'); assert.equal(put('high', 'low'), 'low'); assert.equal(put('high', 'six', 'echo'), 'echo'); assert.equal(put('gold', 'low', 'high'), 'gold,high'); assert(!s.choices('gold').includes(1));
    const odds = (...ids) => { put(...ids); const n = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < 6000; i++) n[s.face(1)]++; return n.map((q) => q / 6000); }, near = (a, b) => assert(Math.abs(a - b) < 0.04, a + ' not ' + b); let o = odds('six'); near(o[6], 0.5); near(o[1], 0.1); o = odds('high', 'six'); near(o[6], 0.5); near(o[4], 0.25); assert.equal(o[3], 0); o = odds('low'); near(o[1], 1 / 3); assert.equal(o[4], 0); near(odds()[6], 1 / 6);
    put('charged', 'prism'); s.vals = [1, 6, 2, 3, 5]; s.sel = [0, 1]; s.target = 1e9; const e = s.finish(); assert(e.some((q) => q.t === 'mult' && q.v === 5) && e.some((q) => q.t === 'x' && q.v === 1.4), 'both work');
    const old = s.save(); old.set = [{ id: 0, mod: 'gold', kind: 'six' }, { id: 1, mod: null, kind: 'low' }, { id: 2, mod: null, kind: null }]; assert.deepEqual(new D.Game(old).set.map((d) => d.fx.join()), ['gold,six', 'low', '']);
  }
  { // house rules
    const h = (rule, v, x = {}) => { const s = new P(null, 4); s.rule = rule; s.vals = v; Object.assign(s, x); return s; }, hid = (s) => (top1(s) || {}).id;
    assert.equal(hid(h('nopair', [3, 3, 5, 5, 1])), 'high'); assert.equal(hid(h('nopair', [3, 3, 3, 5, 5])), 'full');
    const e = h('repeat', [4, 4, 4, 1, 6], { target: 1e9 }); e.finish(); e.vals = [4, 4, 4, 1, 6]; assert.equal(hid(e), 'pair'); e.finish(); e.vals = [4, 4, 4, 1, 6]; assert.equal(hid(e), 'high'); e.hands = 9; e.finish(); e.vals = [4, 4, 4, 1, 6]; assert.equal(hid(e), undefined); assert.equal(e.scoring().length, 1);
    assert.equal(top1(h('flat', [6, 6, 6, 6, 1])).mult, D.HANDS.four.mult / 2);
    const t = h('toll', [1, 2, 3, 4, 6], { coins: 1 }); assert(t.toggle(0)); t.roll(); assert.equal(t.coins, 0); assert(!t.canReroll); assert.deepEqual(t.roll(), []);
    const n = h('nosix', []); for (let i = 0; i < 300; i++) { n.set[0].fx = ['six']; n.vals = []; n.roll(); assert(n.vals.every((v) => v < 6)); }
    const l = h('lost', []); l.roll(); assert.equal(l.vals.length, 4);
    const z = h('sleep', [1, 2, 4, 6, 6], { charms: [{ id: 'trophy', n: 0, off: true }], target: 1 }); assert.equal(z.finish().filter((q) => q.t === 'x').length, 0); assert(!z.charms[0].off, 'the charm stayed asleep');
    const w = h('', [6, 6, 1, 2, 4], { charms: [{ id: 'ribbon', n: 0 }], target: 1e9 }), xs = () => w.finish().filter((q) => q.t === 'x').map((q) => q.v);
    assert.deepEqual(xs(), []); w.vals = [5, 5, 1, 2, 6]; assert.deepEqual(xs(), [2], 'one hand so far'); w.vals = [4, 4, 4, 1, 6]; assert.deepEqual(xs(), [2], 'a repeated hand adds nothing'); w.vals = [1, 2, 3, 6, 6]; assert.deepEqual(xs(), [3]);
    const many = (...ids) => { const s = new P(null, 2); s.phase = 'shop'; s.charms = ids.map((id) => ({ id, n: 0 })); s.leaveShop(); s.rule = null; s.roll(); return [s.vals.length, s.rollsMax]; };
    assert.deepEqual(many('plane'), [4, D.REROLLS]); assert.deepEqual(many('cactus'), [3, D.REROLLS]); assert.deepEqual(many('plane', 'cactus'), [2, D.REROLLS]); assert.deepEqual(many('octopus'), [7, D.REROLLS - 1]); assert.deepEqual(many('octopus', 'pins', 'magnet'), [9, D.REROLLS - 1]);
    const pts = (id, v, x) => { const s = h('', v, Object.assign({ charms: [{ id, n: D.CHARMS[id].n || 0 }], target: 1e9 }, x)); return s.finish().find((q) => q.t === 'score').pts; };
    assert.equal(pts('brick', [6, 6, 1, 2, 4]), 27); assert.equal(pts('net', [6, 6, 1, 2, 4]), 19); assert.equal(pts('abacus', [6, 6, 1, 2, 4]), 24); assert.equal(pts('ladder', [1, 2, 3, 6, 6]), 31); assert.equal(pts('chest', [6, 6, 1, 2, 4], { coins: 100 }), 62); assert.equal(pts('crystal', [6, 6, 1, 2, 4]), 24);
    const P1 = [6, 6, 1, 2, 4]; assert.equal(pts('domino', P1), 24); assert.equal(pts('domino', [5, 5, 1, 2, 4]), 10); assert.equal(pts('button', [5, 5, 1, 2, 4]), 22); assert.equal(pts('telescope', [1, 2, 4, 5, 6], { rule: 'norow' }), 56); assert.equal(pts('telescope', P1), 12);
    assert.equal(pts('campfire', P1), 12); assert.equal(pts('campfire', P1, { hands: 2 }), 32); assert.equal(pts('caterpillar', [1, 2, 3, 6, 6]), 11); assert.equal(pts('caterpillar', P1), 12); assert.equal(pts('book', P1), 22); assert.equal(pts('book', P1, { levels: { pair: 2 } }), 42);
    { const s = h('', P1, { charms: [{ id: 'toolbox', n: 0 }], target: 1e9 }); s.apply('high', 2); s.apply('low', 3); s.apply('gold', 3); assert.equal(s.finish().find((q) => q.t === 'score').pts, 30); }
    assert.equal(pts('suitcase', P1), 20); assert.equal(pts('rocket', P1), 36); assert.equal(pts('rocket', P1, { hands: 2 }), 12); assert.equal(pts('elephant', [6, 6, 4, 4, 1]), 60); assert.equal(pts('elephant', P1), 12); assert.equal(pts('whale', P1), 36); assert.equal(pts('volcano', P1), 14);
    // the same hand again, or another one: rules, challenges and charms
    const mults = (g, ...vs) => vs.map((v) => { g.vals = v; const b = top1(g); g.finish(); return b ? [b.id, b.mult] : null; }), PP = [6, 6, 1, 2, 4], TT = [4, 4, 4, 1, 6], M = (id) => D.HANDS[id].mult, wide = { target: 1e9, hands: 9, handsMax: 9 };
    assert.deepEqual(mults(h('lock', [], wide), TT, PP, [4, 4, 4, 4, 1], TT), [['three', M('three')], null, ['three', M('three')], ['three', M('three')]]);
    assert.deepEqual(mults(h('encore', [], wide), PP, PP, TT, PP), [['pair', 3], ['pair', 6], ['three', Math.ceil(M('three') / 2)], ['pair', 2]]);
    assert.deepEqual(mults(h('fresh', [], wide), PP, PP, TT), [['pair', 6], ['pair', 2], ['three', M('three') * 2]]);
    assert.deepEqual(mults(h('', [], { ...wide, mode: 'loyal' }), PP, TT), [['pair', 9], ['pair', 9]]); assert.deepEqual(mults(h('', [], { ...wide, mode: 'once' }), PP, PP, TT), [['pair', 6], ['high', 2], ['three', M('three') * 2]]);
    const run4 = (id) => { const s = h('', [], { ...wide, charms: [{ id, n: 0 }] }); return [PP, PP, TT, TT, PP].map((v) => { s.vals = v; const ev = s.finish(), i = ev.findIndex((q) => q.t === 'score'); return ev.slice(0, i).filter((q) => q.slot === 0 && (q.t === 'mult' || q.t === 'x')).map((q) => q.v)[0] || 0; }); };
    assert.deepEqual(run4('parrot'), [0, 2.5, 0, 2.5, 0]); assert.deepEqual(run4('chameleon'), [0, 0, 2, 0, 2]); assert.deepEqual(run4('record'), [0, 7, 0, 7, 0]); assert.deepEqual(run4('passport'), [8, 8, 16, 16, 16]);
    // the small hand charms: only the hand they name, not a better one that contains it
    const ups = (id, v) => { const s = h('', v, { charms: [{ id, n: 0 }], target: 1e9 }); const ev = s.finish(), i = ev.findIndex((q) => q.t === 'score'); return ev.slice(0, i).filter((q) => q.slot === 0 && (q.t === 'mult' || q.t === 'x')).map((q) => q.v); }, P2 = [6, 6, 4, 4, 1], P3 = [6, 6, 6, 1, 2], L3 = [1, 2, 3, 6, 6], L4 = [1, 2, 3, 4, 4];
    for (const [id, yes, no, v] of [['teddy', [P1], [P2, P3, L3], 20], ['mouse', [P1], [P2, P3, L3], 4], ['shell', [L3], [P1, L4], 20], ['duck', [P1, P2, L3], [P3, L4], 3], ['snail', [P1, P2], [P3, L3], 5], ['ant', [L3, L4, [1, 1, 1, 6, 5]], [P1, P2], 3]]) { yes.forEach((q) => assert.deepEqual(ups(id, q), [v], id)); no.forEach((q) => assert.deepEqual(ups(id, q).filter(Boolean), [], id + ' on ' + q)); }
    // charms that earn coins
    const earn = (id, v, x = {}) => { const s = h('', v, Object.assign({ charms: [{ id, n: D.CHARMS[id].n || 0 }], target: 1, hands: 1, rolls: 0, coins: 10 }, x)), e = s.finish(), c = e.find((q) => q.t === 'clear'), got = e.reduce((n, q) => n + (q.t === 'coin' || q.t === 'paid' ? q.v : 0), 0); assert.equal(s.coins, s.phase === 'shop' ? 14 + got + (x.coins ? x.coins - 10 : 0) : 10 + got); if (c) assert.equal(c.sum, c.pay.reduce((n, q) => n + q[1], 0)); return [got, s]; };
    assert.equal(earn('goose', P1)[0], 3); assert.equal(earn('goose', P1, { target: 1e9, hands: 3 })[0], 0, 'only when cleared'); assert.equal(earn('purse', P1, { rolls: 2 })[0], 4); assert.equal(earn('purse', P1)[0], 0); assert.equal(earn('penny', [1, 1, 3, 5, 6])[0], 2); assert.equal(earn('penny', P1)[0], 0, 'a 1 that sits out');
    assert.equal(earn('magpie', P3)[0], 2); assert.equal(earn('magpie', P1)[0], 0); assert.equal(earn('safe', P1)[0], 2); assert.equal(earn('safe', P1, { coins: 60 })[0], 6); { const [a, s] = earn('tree', P1); assert.equal(a, 2); assert.equal(s.charms[0].n, 3); for (let i = 0; i < 9; i++) { s.leaveShop(); s.rule = null; s.target = 1; s.vals = P1.slice(); s.sel = []; s.finish(); } assert.equal(s.charms[0].n, 8); }
    const shop = new P(null, 8), seen = {}; for (let i = 0; i < 4000; i++) { const o = shop.rollOffers(); assert.equal(o.length, 6); o.forEach((q, j) => assert.equal(q.kind === 'charm', j < 3, 'charms on top, the rest below')); assert.equal(new Set(o.map((q) => q.kind + q.id)).size, 6, 'the same thing twice'); o.forEach((q, j) => { assert(q.price > 0); (seen[q.kind] = seen[q.kind] || [0, 0, 0, 0, 0, 0])[j]++; }); }
    for (const k of ['hand', 'tweak', 'box']) assert(seen[k].slice(3).every((n) => n > 100), k + ' is missing from a slot'); const all = (k) => seen[k].reduce((a, b) => a + b); assert(all('hand') > all('tweak') && all('hand') > all('box')); console.log('shop slots, % of each kind:', Object.keys(seen).map((k) => `${k} ${Math.round(all(k) / 240)}`).join(', '));
    const q = h('', [6, 6, 6, 1, 2], { charms: [{ id: 'brick', n: 0 }, { id: 'plane', n: 0 }], target: 1e9, used: 2 }); assert.equal(q.recap().hand, undefined); q.finish(); q.vals = [5, 5, 1, 2, 4]; q.finish(); q.vals = [6, 6, 6, 1, 3]; const top = q.stats.best; q.finish(); const rc = q.recap();
    assert.deepEqual([rc.hand.id, rc.hand.n, rc.best.id, rc.best.v, rc.face.v, rc.face.n], ['three', 2, 'three', top, 6, 6]); assert.deepEqual(rc.best.vals, [6, 6, 6]); assert.equal(rc.best.pts * rc.best.mult, top); assert.equal(rc.charm.id, 'plane' in q.stats.worth && q.stats.worth.plane > q.stats.worth.brick ? 'plane' : 'brick'); assert.equal(q.stats.worth.brick, 15 * 2 * (2 * (1 + D.HANDS.three.mult) + 1 + D.HANDS.pair.mult));
    JSON.parse(JSON.stringify(q.save()));
    for (const id in D.MODES) for (let i = 0; i < 25; i++) {   // random play of every challenge, saved and loaded on the way
      let m = new P(null, 50 + i, id); const M = D.MODES[id]; assert.equal(m.coins, M.coins || 4);
      while (m.phase !== 'over' && m.round < 9) {
        if (m.phase === 'shop') { const c0 = m.coins; if (M.nopay) assert(m.score < m.target || c0 <= 200); for (let j = 0; j < 6; j++) { if (m.buy(j) && m.pick) m.applyPick(m.pick.from[0]); delete m.gift; } assert(m.charms.length <= (M.slots || 5)); m = new P(m.save()); assert.equal(m.mode, id); m.leaveShop(); continue; }
        assert(m.hands <= 5); if (M.everyRule) assert(m.rule); m.target = Math.min(m.target, 60); m.roll(); assert(m.vals.length <= 10); if (M.max) assert(m.vals.every((v) => v <= M.max)); if (m.canReroll) { m.toggle(0); m.roll(); }
        const b = top1(m); if (M.runs && b) assert(b.id.startsWith('row')); const c0 = m.coins, e = m.finish(); if (M.nopay && m.phase === 'shop') assert.equal(m.coins, c0 + e.reduce((n, q) => n + (q.t === 'coin' || q.t === 'paid' ? q.v : 0), 0));
      }
    }
    const none = new P(null, 1); assert(!D.RULES.sleep.ok(none));
  }
  // every achievement unlocks its own charm, and a locked charm stays out of the shop until then
  const locked = Object.keys(D.CHARMS).filter((k) => D.CHARMS[k].locked), seenIn = (open) => { const s = new D.Game(null, 3), got = new Set(); s.unlocked = open; for (let i = 0; i < 3000; i++) s.rollOffers().forEach((o) => got.add(o.id)); return locked.filter((k) => got.has(k)); };
  assert.deepEqual(D.GOALS.map((a) => a.charm).sort(), locked.slice().sort()); assert.deepEqual(seenIn(undefined), []); assert.deepEqual(seenIn(['gem']), ['gem']); assert.equal(seenIn(locked).length, locked.length);
  const none = { round: 0, best: 0, wins: 0, hands: 0 }; assert(D.GOALS.every((a) => a.at(none) < a.of));
  console.log('dice hands, levels, box and shared rerolls fine');
}
