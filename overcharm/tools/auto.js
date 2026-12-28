// Picks the dice to score in Clatter, for the checks and simulated players: the game itself never picks for you.
const cards = (g) => { const at = {}; g.vals.forEach((v, i) => { (at[v] = at[v] || []).push(i); }); for (const v in at) at[v].sort((a, b) => (g.die(b).mod ? 1 : 0) - (g.die(a).mod ? 1 : 0)); return at; };
// every set of dice worth scoring: each hand the table can make, and the highest die alone
function options(g) {
  const at = cards(g), vs = Object.keys(at).map(Number), out = [[g.vals.indexOf(Math.max(...g.vals))]], take = (v, n) => at[v].slice(0, n);
  for (const v of vs) for (let n = 2; n <= at[v].length; n++) out.push(take(v, n));
  for (const v of vs) for (const w of vs) if (v !== w && at[w].length > 1) { if (v < w && at[v].length > 1) out.push([...take(v, 2), ...take(w, 2)]); if (at[v].length > 2) { out.push([...take(v, 3), ...take(w, 2)]); if (v < w && at[w].length > 2) out.push([...take(v, 3), ...take(w, 3)]); } for (const x of vs) if (v < w && w < x && at[v].length > 1 && at[x].length > 1) out.push([...take(v, 2), ...take(w, 2), ...take(x, 2)]); }
  for (let m = 0; m < 1 << vs.length; m++) { const r = vs.filter((_, i) => m >> i & 1); if (r.length > 2) out.push(r.map((v) => at[v][0])); }
  return out.filter((o) => o.length === 1 || g.fits(o));
}
const put = (g, o) => { g.sel = g.vals.map((_, i) => o.includes(i)); return g; };
// the hand with the most mult, or the most score when a house rule bends the mults
function auto(g) {
  const bent = g.rule === 'encore' || g.rule === 'fresh', worth = (o) => { const h = g.fits(o); return !h ? 0 : bent ? (1 + h.mult) * o.reduce((n, i) => n + g.vals[i], 0) : h.mult; };
  return put(g, options(g).map((o) => [o, worth(o)]).sort((a, b) => b[1] - a[1])[0][0]);
}
module.exports = { auto, options, put };
