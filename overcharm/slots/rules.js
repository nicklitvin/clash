// Jumbleberry's rules: spin a 4x4 grid drawn from your basket, nudge columns down to line fruit up, then score.
// Every tile gives points. Three or more of the same fruit touching each other is a match, which gives mult.
(function (root) {
  'use strict';
  const { Run, COMMON, shuffle, r1 } = typeof require !== 'undefined' ? require('../shared/run.js') : root.RunKit;
  const N = 4, CELLS = N * N, SPARE = 1;   // cells are numbered down each column: column * 4 + row
  const FRUIT = { cherry: { name: 'Cherry', many: 'Cherries', pts: 3 }, lemon: { name: 'Lemon', many: 'Lemons', pts: 3 }, melon: { name: 'Melon', many: 'Melons', pts: 3 }, plum: { name: 'Plum', many: 'Plums', pts: 3 }, berry: { name: 'Blueberry', many: 'Blueberries', pts: 3 } };
  const KINDS = Object.keys(FRUIT);
  const MATCH = (n) => (n < 3 ? 1 : n < 8 ? [3, 6, 10, 15, 21][n - 3] : 21 + 7 * (n - 7));
  const TARGETS = [500, 800, 1200, 1900, 2900, 4100, 6200, 8500, 11500, 16000, 21000, 28000];

  // match: runs for each match. passive: changes what counts, so the preview shows it too.
  // e = { kind, size (this match), matches, big: biggest match, left: nudges not used, used, specials }
  const pin = (k) => ({ name: `${FRUIT[k].name} Pin`, rar: 0, text: `${FRUIT[k].many} in a match give +2 mult each`, match: (a, e) => e.kind === k && a.mult(2 * e.size) });
  const CHARMS = Object.assign(COMMON('spin'), {
    pcherry: pin('cherry'), plemon: pin('lemon'), pmelon: pin('melon'), pplum: pin('plum'), pberry: pin('berry'),
    boat: { name: 'Paper Boat', rar: 0, text: 'Every tile gives +2 points', add: (a) => a.pts(2 * CELLS) },
    cherries: { name: 'Twin Cherries', rar: 0, text: 'Two or more matches: +10 mult', add: (a, e) => e.matches >= 2 && a.mult(10) },
    acorn: { name: 'Acorn', rar: 0, text: 'Special tiles give +4 mult each', add: (a, e) => a.mult(4 * e.specials) },
    teapot: { name: 'Teapot', rar: 1, text: '+1 nudge every spin', nudges: 1 },
    cat: { name: 'Lucky Cat', rar: 1, text: 'Each nudge you don\'t use gives +6 mult more', add: (a, e) => a.mult(6 * e.left) },
    snowball: { name: 'Snowball', rar: 1, text: 'Grows by +2 mult each time you get a match of 5 or more', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (e.big >= 5) a.grow(2); a.mult(e.n()); } },
    ribbon: { name: 'Rainbow Ribbon', rar: 1, text: 'Three or more matches: ×2.5', times: (a, e) => e.matches >= 3 && a.x(2.5) },
    candle: { name: 'Candle', rar: 1, text: 'Score without nudging: ×3', times: (a, e) => !e.used && a.x(3) },
    centipede: { name: 'Centipede', rar: 1, text: 'A match of 5 or more: ×1.8', times: (a, e) => e.big >= 5 && a.x(1.8) },
    mirror: { name: 'Hand Mirror', rar: 1, text: 'Your biggest match counts twice', passive: true, twice: true },
    bullseye: { name: 'Bullseye', rar: 2, text: 'A match of 7 or more: ×3', times: (a, e) => e.big >= 7 && a.x(3) },
    magnet: { name: 'Magnet', rar: 2, text: 'Two touching is enough for a match', passive: true, pairs: true },
    elastic: { name: 'Rubber Band', rar: 2, text: 'Corners count as touching', passive: true, corners: true },
    starjar: { name: 'Star Jar', rar: 2, text: 'Grows by ×0.1 each time you get a match of 5 or more', n: 1, now: (n) => `×${n.toFixed(1)}`, times: (a, e) => { if (e.big >= 5) a.grow(0.1); if (e.n() > 1.01) a.x(r1(e.n())); } },
  });
  // special tiles go straight into the basket; the rest ask which fruit
  const TWEAKS = {
    bee: { name: 'Bee', text: '+2 mult for each fruit it touches', price: 4, tile: true },
    clover: { name: 'Clover', text: '+5 mult when it shows', price: 3, tile: true },
    wild: { name: 'Rainbow', text: 'Matches with any fruit', price: 5, tile: true },
    star: { name: 'Star', text: '×1.3 mult when it shows', price: 6, tile: true },
    sun: { name: 'Sunshine', text: 'Fruit it touches gives 4 times the points', price: 4, tile: true },
    coin: { name: 'Lucky Coin', text: '+1 coin when it shows', price: 4, tile: true },
    pluck: { name: 'Pluck', text: 'Take 2 of a fruit out of your basket', price: 3 },
    plant: { name: 'Plant', text: 'Put 2 more of a fruit in your basket', price: 3 },
    ripen: { name: 'Ripen', text: 'One kind of fruit gives +4 points each, for good', price: 4 },
  };
  const RULES = {
    three: { name: 'Short Shift', text: 'One spin fewer this round' },
    stuck: { name: 'Sticky Reels', text: 'One nudge fewer each spin' },
    picky: { name: 'Picky Eater', text: 'Matches need 4 touching' },
    frost: { name: 'Frost', text: 'Tiles outside a match give no points' },
    tall: { name: 'Tall Order', text: 'The target is 30% higher' },
  };
  const near = (corners) => Array.from({ length: CELLS }, (_, i) => { const c = Math.floor(i / N), r = i % N, out = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) if ((x || y) && (corners || !x || !y) && c + x >= 0 && c + x < N && r + y >= 0 && r + y < N) out.push((c + x) * N + r + y); return out; });
  const NEAR = [near(false), near(true)];

  class Jumble extends Run {
    get D() { return api; }
    setup() { this.bag = []; this.ripe = {}; for (const k of KINDS) for (let i = 0; i < 4; i++) this.bag.push(k); }
    newHand() { this.grid = []; this.used = 0; this.nudges = 3 + this.sum('nudges') - (this.rule === 'stuck' ? 1 : 0); }
    get ready() { return this.grid.length > 0; }
    spin() { if (this.phase !== 'play' || this.ready) return []; this.grid = shuffle(this.bag.slice(), this.rnd).slice(0, CELLS); return [{ t: 'spin', grid: this.grid.slice() }]; }
    nudge(c) {
      if (this.phase !== 'play' || !this.ready || this.nudges < 1) return [];
      this.nudges--; this.used++; const col = this.grid.splice(c * N, N); col.unshift(col.pop()); this.grid.splice(c * N, 0, ...col);
      return [{ t: 'nudge', c, grid: this.grid.slice() }];
    }
    worth(k) { return FRUIT[k] ? FRUIT[k].pts + (this.ripe[k] || 0) : 0; }
    groups() {
      const nb = NEAR[this.has('corners') ? 1 : 0], min = this.has('pairs') ? 2 : this.rule === 'picky' ? 4 : 3, out = [], g = this.grid;
      for (const k of KINDS) {
        const seen = new Set();
        g.forEach((x, i) => { if (x !== k || seen.has(i)) return; const q = [i], on = []; seen.add(i); while (q.length) { const j = q.pop(); on.push(j); for (const m of nb[j]) if (!seen.has(m) && (g[m] === k || g[m] === 'wild')) { seen.add(m); q.push(m); } } if (on.length >= min) out.push({ kind: k, on }); });
      }
      return out.sort((a, b) => a.on.length - b.on.length);
    }
    tally(ev) {
      const g = this.grid, nb = NEAR[this.has('corners') ? 1 : 0], ms = this.groups(), a = this.api(ev), inM = new Set(ms.flatMap((m) => m.on)), big = ms.length ? ms[ms.length - 1].on.length : 0;
      const val = (i) => this.worth(g[i]) * (nb[i].some((j) => g[j] === 'sun') ? 4 : 1), sum = (on) => on.reduce((x, i) => x + val(i), 0);
      const e = { matches: ms.length, big, left: this.nudges, used: this.used, specials: g.filter((k) => !FRUIT[k]).length };
      const loose = g.map((_, i) => i).filter((i) => FRUIT[g[i]] && !inM.has(i));
      if (this.rule !== 'frost') a.pts(sum(loose), '', loose);
      g.forEach((k, i) => { if (k === 'coin') a.coin([i]); if (k === 'clover') a.mult(5, '', [i]); if (k === 'bee') a.mult(2 * nb[i].filter((j) => FRUIT[g[j]]).length, '', [i]); });
      const again = this.has('twice') && ms.length ? [ms[ms.length - 1]] : [];
      for (const m of ms.concat(again)) {
        a.pts(sum(m.on), '', m.on); a.mult(MATCH(m.on.length), `${m.on.length} ${FRUIT[m.kind].many.toLowerCase()}`, m.on);
        this.fire(ev, 'match', Object.assign({ kind: m.kind, size: m.on.length }, e), m.on);
      }
      if (this.nudges) a.mult(SPARE * this.nudges, this.nudges === 1 ? '1 nudge unused' : `${this.nudges} nudges unused`);
      g.forEach((k, i) => { if (k === 'star') a.x(1.3, '', [i]); });
      if (big >= 5) this.stats.a++; if (big > this.stats.b) this.stats.b = big;
      return e;
    }
    inBag(k) { return this.bag.filter((x) => x === k).length; }
    choices(id) {
      if (TWEAKS[id].tile) return null;
      if (id === 'pluck') return this.bag.length - 2 < CELLS ? [] : KINDS.filter((k) => this.inBag(k) >= 2);
      return KINDS.slice();
    }
    apply(id, k) {
      if (TWEAKS[id].tile) this.bag.push(id);
      else if (id === 'ripen') this.ripe[k] = (this.ripe[k] || 0) + 4;
      else for (let i = 0; i < 2; i++) { if (id === 'plant') this.bag.push(k); else this.bag.splice(this.bag.indexOf(k), 1); }
    }
  }
  const api = { Game: Jumble, CHARMS, TWEAKS, RULES, TARGETS, hand: 'spin', FRUIT, KINDS, MATCH, N, CELLS, SPARE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rules = api;
})(this);
