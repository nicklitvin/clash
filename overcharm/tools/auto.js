// Picks the dice to score in Clatter, for the checks and simulated players: the game itself never picks for you.
// every set of dice worth scoring: each hand the table can make, and the highest die alone
const options = (g) => [[g.vals.indexOf(Math.max(...g.vals))], ...g.options().map((h) => h.on)];
const put = (g, o) => { g.sel = g.vals.map((_, i) => o.includes(i)); return g; };
// the hand with the most mult, or the most score when a house rule bends the mults
function auto(g) {
  const bent = g.rule === 'encore' || g.rule === 'fresh', worth = (o) => { const h = g.fits(o); return !h ? 0 : bent ? (1 + h.mult) * o.reduce((n, i) => n + g.vals[i], 0) : h.mult; };
  return put(g, options(g).map((o) => [o, worth(o)]).sort((a, b) => b[1] - a[1])[0][0]);
}
module.exports = { auto, options, put };
