// Clatter's rules: roll five dice, pick the ones to roll again, then score.
// Points are the dice added up. Mult comes from the best hand the dice make, like in poker.
// The first roll of a throw is free. Rerolls are shared by the whole round, and one covers any number of dice.
(function (root) {
  'use strict';
  const { Run, COMMON, r1 } = typeof require !== 'undefined' ? require('../shared/run.js') : root.RunKit;
  const REROLLS = 5, HAND_PRICE = 3, BOX_PRICE = 4;
  // every hand: its mult and dice that show it. rare: needs more than five dice, so only the Magnet makes it possible
  const HANDS = {
    pair: { name: 'Pair', mult: 3, up: 6, eg: [6, 6] },
    row3: { name: 'Run of 3', mult: 5, up: 7, eg: [2, 3, 4] },
    pairs: { name: 'Two pair', mult: 7, up: 8, eg: [5, 5, 3, 3] },
    three: { name: 'Three of a kind', mult: 9, up: 9, eg: [4, 4, 4] },
    row4: { name: 'Run of 4', mult: 12, up: 10, eg: [2, 3, 4, 5] },
    full: { name: 'Full house', mult: 16, up: 12, eg: [6, 6, 6, 2, 2] },
    four: { name: 'Four of a kind', mult: 20, up: 14, eg: [5, 5, 5, 5] },
    row5: { name: 'Run of 5', mult: 24, up: 16, eg: [2, 3, 4, 5, 6] },
    five: { name: 'Five of a kind', mult: 40, up: 25, eg: [6, 6, 6, 6, 6] },
    pairs3: { name: 'Three pair', mult: 14, up: 12, eg: [6, 6, 4, 4, 1, 1], rare: true },
    trips: { name: 'Two triples', mult: 28, up: 18, eg: [5, 5, 5, 2, 2, 2], rare: true },
    row6: { name: 'Run of 6', mult: 34, up: 20, eg: [1, 2, 3, 4, 5, 6], rare: true },
    six: { name: 'Six of a kind', mult: 60, up: 35, eg: [6, 6, 6, 6, 6, 6], rare: true },
  };
  const TARGETS = [250, 450, 750, 1200, 1750, 2600, 3700, 5000, 6700, 8800, 12000, 16000];

  // die: runs for each die as it scores. passive: changes what counts, so the preview shows it too.
  // e = { v: this die, vals, same: biggest match, row: longest run, left: rolls not used, total }
  const CHARMS = Object.assign(COMMON('throw'), {
    boat: { name: 'Paper Boat', rar: 0, text: 'Every die gives +4 points', die: (a) => a.pts(4) },
    bell: { name: 'Brass Bell', rar: 0, text: '6s give +8 points and +1 mult', die: (a, e) => { if (e.v === 6) { a.pts(8); a.mult(1); } } },
    fish: { name: 'Goldfish', rar: 0, text: '1s and 2s give +4 mult', die: (a, e) => e.v <= 2 && a.mult(4) },
    sun: { name: 'Sun Pin', rar: 0, text: 'Even dice give +2 mult', die: (a, e) => e.v % 2 === 0 && a.mult(2) },
    moon: { name: 'Moon Pin', rar: 0, text: 'Odd dice give +2 mult', die: (a, e) => e.v % 2 === 1 && a.mult(2) },
    cherries: { name: 'Twin Cherries', rar: 0, text: 'Any dice that match: +7 mult', add: (a, e) => e.same >= 2 && a.mult(7) },
    leaf: { name: 'Leaf Pin', rar: 0, text: 'Any run of 3 or more: +10 mult', add: (a, e) => e.row >= 3 && a.mult(10) },
    cat: { name: 'Lucky Cat', rar: 1, text: '+4 mult for each reroll you have left', add: (a, e) => a.mult(4 * e.left) },
    teapot: { name: 'Teapot', rar: 1, text: '+2 rerolls every round', rolls: 2 },
    snowball: { name: 'Snowball', rar: 1, text: 'Grows by +2 mult each time 3 or more dice match', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (e.same >= 3) a.grow(2); a.mult(e.n()); } },
    ribbon: { name: 'Rainbow Ribbon', rar: 1, text: 'No two dice the same: ×3.5', times: (a, e) => e.same < 2 && a.x(3.5) },
    candle: { name: 'Candle', rar: 1, text: 'Dice add up to exactly 17: ×4', times: (a, e) => e.total === 17 && a.x(4) },
    centipede: { name: 'Centipede', rar: 1, text: 'A run of 4 or more: ×2.5', times: (a, e) => e.row >= 4 && a.x(2.5) },
    mirror: { name: 'Hand Mirror', rar: 1, text: 'Your 2 highest dice score twice', passive: true, twice: true },
    elastic: { name: 'Rubber Band', rar: 1, text: 'Runs may skip a number once', passive: true, skip: true },
    bullseye: { name: 'Bullseye', rar: 2, text: '4 or more dice match: ×2.5', times: (a, e) => e.same >= 4 && a.x(2.5) },
    magnet: { name: 'Magnet', rar: 2, text: 'Throw 1 more die', dice: 1 },
    starjar: { name: 'Star Jar', rar: 2, text: 'Grows by ×0.1 each time 3 or more dice match', n: 1, now: (n) => `×${n.toFixed(1)}`, times: (a, e) => { if (e.same >= 3) a.grow(0.1); if (e.n() > 1.01) a.x(r1(e.n())); } },
  });
  // a die can hold one scoring upgrade (mod) and one rolling upgrade (kind)
  const TWEAKS = {
    gold: { name: 'Gilded', text: 'The die gives +1 coin when it scores', price: 4, mod: true },
    bright: { name: 'Shining', text: 'The die gives +12 points', price: 3, mod: true },
    charged: { name: 'Charged', text: 'The die gives +5 mult', price: 4, mod: true },
    prism: { name: 'Prism', text: 'The die gives ×1.4 mult', price: 6, mod: true },
    high: { name: 'High Die', text: 'Only rolls 4, 5 or 6', price: 4, faces: [4, 5, 6] },
    low: { name: 'Low Die', text: 'Only rolls 1, 2 or 3', price: 3, faces: [1, 2, 3] },
    six: { name: 'Loaded Die', text: 'Rolls a 6 half of the time', price: 5, faces: [1, 2, 3, 4, 5, 6, 6, 6, 6, 6] },
    echo: { name: 'Copycat', text: 'Half of the time, copies the die before it', price: 5, echo: true },
  };
  // the mystery box: one of these at random, all equally likely
  const BOX = {
    hand: { name: 'Two free levels for a random hand' },
    die: { name: 'A random upgrade on a random die' },
    coins: { name: '9 coins', n: 9 },
    rolls: { name: '+3 rerolls next round' },
    hands: { name: '+1 throw next round' },
    target: { name: 'Next target is 25% lower' },
  };
  const RULES = {
    three: { name: 'Short Shift', text: 'One throw fewer this round' },
    stiff: { name: 'Stiff Wrist', text: 'Two rerolls fewer this round' },
    ones: { name: 'Blank Ones', text: '1s give no points and never match' },
    norow: { name: 'No Runs', text: 'Runs don\'t count this round' },
    tall: { name: 'Tall Order', text: 'The target is 30% higher' },
  };

  class Clatter extends Run {
    get D() { return api; }
    setup() { this.set = Array.from({ length: 5 }, (_, i) => ({ id: i, mod: null, kind: null })); this.levels = {}; this.next = null; }
    get count() { return 5 + this.sum('dice'); }
    die(i) { return this.set[i] || { id: i, mod: null, kind: null }; }
    newHand() { this.vals = []; this.sel = []; }
    startRound() {
      const b = this.next || {}; this.next = null; super.startRound();
      this.rolls = this.rollsMax = REROLLS + this.sum('rolls') - (this.rule === 'stiff' ? 2 : 0) + (b.rolls ? 3 : 0);
      if (b.hands) this.handsMax = ++this.hands;
      if (b.target) this.target = Math.round(this.target * 0.75 / 10) * 10;
    }
    // hands level up in the shop; each level adds the same mult again
    level(id) { return 1 + ((this.levels && this.levels[id]) || 0); }
    multOf(id) { return HANDS[id].mult + HANDS[id].up * (this.level(id) - 1); }
    levelUp(id, n = 1) { if (!this.levels) this.levels = {}; this.levels[id] = (this.levels[id] || 0) + n; }
    pickHand() { const pool = Object.keys(HANDS).filter((k) => !HANDS[k].rare || this.count > 5); return pool[Math.floor(this.rnd() * pool.length)]; }
    smallOffers() { return super.smallOffers().slice(0, 1).concat({ kind: 'hand', id: this.pickHand(), price: HAND_PRICE }, { kind: 'box', id: 'box', price: BOX_PRICE }); }
    gain(o) {   // sets gift, which the screen shows and clears
      if (o.kind === 'hand') { this.levelUp(o.id); this.gift = { hand: o.id }; return; }
      const k = Object.keys(BOX), what = k[Math.floor(this.rnd() * k.length)], g = this.gift = { box: what };
      if (what === 'hand') { g.hand = this.pickHand(); this.levelUp(g.hand, 2); }
      else if (what === 'die') { const t = Object.keys(TWEAKS); let from; do { g.tweak = t[Math.floor(this.rnd() * t.length)]; from = this.choices(g.tweak); } while (!from.length); g.die = from[Math.floor(this.rnd() * from.length)]; this.apply(g.tweak, g.die); }
      else if (what === 'coins') this.coins += BOX.coins.n;
      else this.next = Object.assign({}, this.next, { [what]: true });
    }
    get ready() { return this.vals.length > 0; }
    face(i) {
      const k = this.die(i).kind, t = k && TWEAKS[k];
      if (t && t.echo && i && this.rnd() < 0.5) return this.vals[i - 1];
      const f = t && t.faces; return f ? f[Math.floor(this.rnd() * f.length)] : 1 + Math.floor(this.rnd() * 6);
    }
    roll() {
      if (this.phase !== 'play' || (this.ready && this.rolls < 1)) return [];
      const n = this.ready ? this.vals.length : this.count, out = []; for (let i = 0; i < n; i++) if (!this.ready || (this.sel && this.sel[i])) out.push(i);   // the first roll throws them all
      if (!out.length) return [];
      if (this.ready) this.rolls--;
      for (const i of out) this.vals[i] = this.face(i);
      this.sel = [];
      return [{ t: 'roll', out, vals: this.vals.slice() }];
    }
    toggle(i) { if (this.phase !== 'play' || !this.ready || !this.rolls) return false; if (!this.sel) this.sel = []; this.sel[i] = !this.sel[i]; return true; }
    // which dice match and which run
    groups() {
      const at = {}, same = [], blank = this.rule === 'ones'; this.vals.forEach((v, i) => { (at[v] = at[v] || []).push(i); });
      for (const v in at) if (at[v].length > 1 && !(blank && v === '1')) same.push(at[v]);
      let row = [];
      if (this.rule !== 'norow') {
        for (let s = 1; s <= 6; s++) { if (!at[s]) continue; let skip = this.has('skip') ? 1 : 0; const r = [s]; for (let v = s + 1; v <= 6; v++) { if (at[v]) r.push(v); else if (skip && at[v + 1]) skip = 0; else break; } if (r.length > row.length) row = r; }
      }
      return { same: same.sort((a, b) => a.length - b.length), row: row.length >= 3 ? row.map((v) => at[v][0]) : [] };
    }
    // the best hand on the table: { id, name, mult, on: its dice }
    hand() {
      const { same, row } = this.groups(), top = same.slice().reverse(), all = [], add = (id, on) => all.push({ id, name: HANDS[id].name, mult: this.multOf(id), on });
      const [a, b, c] = top;
      if (a) { add(['pair', 'three', 'four', 'five', 'six', 'six'][Math.min(a.length, 7) - 2], a); if (b) { add('pairs', a.slice(0, 2).concat(b.slice(0, 2))); if (a.length >= 3) add('full', a.slice(0, 3).concat(b.slice(0, 2))); if (b.length >= 3) add('trips', a.slice(0, 3).concat(b.slice(0, 3))); if (c) add('pairs3', a.slice(0, 2).concat(b.slice(0, 2), c.slice(0, 2))); } }
      if (row.length) add('row' + row.length, row);
      return all.sort((x, y) => y.mult - x.mult)[0] || null;
    }
    tally(ev) {
      const { same, row } = this.groups(), a = this.api(ev), big = same.length ? same[same.length - 1].length : 1, total = this.vals.reduce((x, y) => x + y, 0);
      const e = { vals: this.vals, same: big, row: row.length, left: this.rolls, total };
      const all = this.vals.map((_, i) => i), again = this.has('twice') ? all.slice().sort((x, y) => this.vals[y] - this.vals[x]).slice(0, 2) : [];
      all.concat(again).forEach((i, n) => {
        const v = this.vals[i], k = n >= all.length;
        const m = this.die(i).mod, on = [i]; if (!(v === 1 && this.rule === 'ones')) a.pts(v, '', on);
        if (m === 'bright') a.pts(12, '', on); if (m === 'charged') a.mult(5, '', on); if (m === 'gold' && !k) a.coin(on);
        this.fire(ev, 'die', Object.assign({ v }, e), on);
      });
      const best = this.hand(); if (best) a.mult(best.mult, best.name, best.on);
      this.vals.forEach((v, i) => { if (this.die(i).mod === 'prism') a.x(1.4, '', [i]); });
      if (big >= 4) this.stats.a++; if (row.length >= 5) this.stats.b++;
      return e;
    }
    choices(id) { const t = TWEAKS[id]; return this.set.filter((d) => (t.mod ? d.mod !== id : d.kind !== id && !(t.echo && d.id === 0))).map((d) => d.id); }
    apply(id, i) { this.set[i][TWEAKS[id].mod ? 'mod' : 'kind'] = id; }
  }
  const api = { Game: Clatter, CHARMS, TWEAKS, RULES, TARGETS, hand: 'throw', HANDS, BOX, REROLLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rules = api;
})(this);
