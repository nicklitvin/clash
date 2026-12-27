// Throws random play at the dice and slot grid rules with every charm, upgrade and house rule: node tools/check.js
const assert = require('assert'), pick = (a) => a[Math.floor(Math.random() * a.length)];
for (const which of ['dice', 'slots']) {
  const D = require(`../${which}/rules.js`), fired = new Set(), used = new Set(), rules = new Set(), C = Object.keys(D.CHARMS); let n = 0;
  for (let run = 0; run < 1500; run++) {
    let g = new D.Game(null, run);
    for (let step = 0; step < 60 && g.phase !== 'over'; step++) {
      if (g.phase !== 'play') {
        g.coins += 12; const o = pick(g.offers), i = g.offers.indexOf(o), c0 = g.coins; if (g.buy(i)) { assert.equal(g.coins, c0 - o.price); if (g.pick) { used.add(g.pick.id); assert(g.applyPick(pick(g.pick.from))); } else if (o.kind === 'tweak') used.add(o.id); }
        if (Math.random() < 0.5) { g.charms = C.slice().sort(() => Math.random() - 0.5).slice(0, 5).map((id) => ({ id, n: D.CHARMS[id].n || 0 })); g.leaveShop(); } continue;
      }
      rules.add(g.rule);
      if (which === 'dice') { g.roll(); while (g.rolls && Math.random() < 0.7) { g.vals.forEach((_, i) => { if (Math.random() < 0.5) g.toggle(i); }); const was = g.vals.slice(), sel = g.vals.map((_, i) => !!g.sel[i]), left = g.rolls, r = g.roll(); assert.deepEqual(r.length ? r[0].out : [], sel.flatMap((s, i) => (s ? [i] : []))); assert(g.vals.every((v, i) => sel[i] || v === was[i]), 'a die that was not picked changed'); assert.equal(g.rolls, left - (r.length ? 1 : 0)); } assert(g.vals.every((v) => v >= 1 && v <= 6)); } else { g.spin(); while (g.nudges && Math.random() < 0.7) g.nudge(pick([0, 1, 2, 3])); assert.equal(g.grid.length, 16); }
      if (which === 'slots') assert(g.bag.length >= 16);
      const before = JSON.stringify(g.save()); g.preview(); assert.equal(JSON.stringify(g.save()), before, 'the preview changed something');
      const twin = new D.Game(JSON.parse(before)), a = g.finish(), b = twin.finish(); assert.deepEqual(a, b, 'a saved game played differently');
      const own = JSON.parse(before).charms; let p = 0, m = 1, shown = null;
      for (const e of a) { if (e.slot >= 0 && own[e.slot]) fired.add(own[e.slot].id); if (e.t === 'pts') p += e.v; if (e.t === 'mult') m = Math.round((m + e.v) * 100) / 100; if (e.t === 'x') m = Math.round(m * e.v * 100) / 100; if (e.t === 'score') { shown = e; assert.equal(e.v, Math.round(p * m)); } }
      assert(shown && Number.isFinite(shown.v) && shown.v >= 0); if (g.score < g.target && g.hands > 0) assert.equal(g.phase, 'play'); n++;
    }
  }
  const quiet = C.filter((c) => !fired.has(c));
  console.log(`${which}: ${n} hands fine. upgrades used ${used.size}/${Object.keys(D.TWEAKS).length}, house rules ${rules.size - 1}/${Object.keys(D.RULES).length}. charms with no event of their own: ${quiet.join(', ')}`);
}
