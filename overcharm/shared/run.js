// The rules Clatter (dice) and Jumbleberry (slot grid) share: rounds, targets, coins, charms and the shop. No drawing.
// Each game extends Run in its own rules.js. Actions return a list of events, which shared/kit.js plays back.
(function (root) {
  'use strict';
  const MAX_CHARMS = 5, ROUNDS = 12, PRICE = [4, 6, 9];
  function rng(seed) {   // mulberry32, kept as a number so a run can be saved
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.state = () => a;
    return f;
  }
  const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const r1 = (v) => Math.round(v * 10) / 10;

  // Charms that work the same in both games. add runs before any "times"; e = { first, last, run, rnd, n, ...the game's own }
  const COMMON = (hand) => ({
    ladybug: { name: 'Ladybug', rar: 0, text: `+5 mult every ${hand}`, add: (a) => a.mult(5) },
    dice: { name: 'Fuzzy Dice', rar: 0, text: 'Between +0 and +14 mult, at random', add: (a, e) => a.mult(Math.floor(e.rnd() * 15)) },
    piggy: { name: 'Piggy Bank', rar: 0, text: '+1 mult for every 2 coins you hold, up to +15', add: (a, e) => a.mult(Math.min(15, Math.floor(e.run.coins / 2))) },
    rooster: { name: 'Rooster', rar: 1, text: `First ${hand} of the round: ×2.5`, times: (a, e) => e.first && a.x(2.5) },
    hourglass: { name: 'Hourglass', rar: 1, text: `Last ${hand} of the round: ×3`, times: (a, e) => e.last && a.x(3) },
    crown: { name: 'Crown', rar: 2, text: '×0.3 more for each charm you own', now: (n, run) => `×${(1 + 0.3 * run.charms.length).toFixed(1)}`, times: (a, e) => a.x(r1(1 + 0.3 * e.run.charms.length)) },
    phoenix: { name: 'Phoenix Feather', rar: 2, text: 'Lose a round and you go on anyway. Then it burns up', phoenix: true },
  });

  // A charm with locked: true only shows up in the shop once its id is in run.unlocked, which the screen fills in.
  // D, set by each game: { CHARMS, TWEAKS, RULES, TARGETS, hand: 'throw' }
  class Run {
    constructor(saved, seed, mode) {
      if (saved) { Object.assign(this, JSON.parse(JSON.stringify(saved))); this.rnd = rng(this.rngState); delete this.rngState; return; }
      this.rnd = rng(seed == null ? Math.floor(Math.random() * 4294967296) : seed);
      this.mode = mode || null;   // a challenge: one of D.MODES, which changes the whole run
      this.round = 0; this.coins = this.M.coins || 4; this.charms = []; this.stats = { best: 0, hands: 0, a: 0, b: 0 }; this.lastRule = null;
      this.setup(); this.startRound();
    }
    save() { const o = Object.assign({}, this); delete o.rnd; o.rngState = this.rnd.state(); return o; }
    has(k) { return this.charms.some((c) => !c.off && this.D.CHARMS[c.id][k]); }
    sum(k) { return this.charms.reduce((n, c) => n + (c.off ? 0 : this.D.CHARMS[c.id][k] || 0), 0); }
    get M() { return (this.D.MODES && this.D.MODES[this.mode]) || {}; }
    get slots() { return this.M.slots || MAX_CHARMS; }
    get isRule() { return !!this.M.everyRule || this.round % 3 === 0; }
    targetFor(r) {
      const T = this.D.TARGETS; if (r <= ROUNDS) return T[r - 1];
      const k = r - ROUNDS, v = T[ROUNDS - 1] * Math.pow(1.7, k) * Math.pow(1.06, k * k), m = Math.pow(10, Math.floor(Math.log10(v)) - 1);
      return Math.round(v / m) * m;
    }
    // what a round asks for, before house rules and discounts
    goal(r) { return this.M.target ? Math.round(this.targetFor(r) * this.M.target / 10) * 10 : this.targetFor(r); }
    startRound() {
      this.round++; this.phase = 'play'; this.rule = null; for (const c of this.charms) delete c.off;
      if (this.isRule) { const pool = Object.keys(this.D.RULES).filter((k) => k !== this.lastRule && (!this.D.RULES[k].ok || this.D.RULES[k].ok(this))); this.rule = pool[Math.floor(this.rnd() * pool.length)]; this.lastRule = this.rule; if (this.rule === 'sleep') this.charms[0].off = true; }
      const t = this.goal(this.round); this.full = null; this.target = this.rule === 'tall' ? Math.round(t * 1.3 / 10) * 10 : t;
      this.score = 0; this.handsMax = this.hands = (this.M.throws || 4) - (this.rule === 'three' ? 1 : 0);
      this.newHand();
    }
    api(ev, src) {
      const g = this, slot = src && this.charms.indexOf(src);
      const push = (t, v, label, on) => ev.push({ t, v, slot, label, on, pts: g.pts, mult: g.mult });
      return {
        pts: (v, label, on) => { if (v) { g.pts += v; push('pts', v, label, on); } },
        mult: (v, label, on) => { if (v) { g.mult = Math.round((g.mult + v) * 100) / 100; push('mult', v, label, on); } },
        x: (v, label, on) => { g.mult = Math.round(g.mult * v * 100) / 100; push('x', v, label, on); },
        coin: (on, v = 1) => { g.coins += v; ev.push({ t: 'coin', on, v, slot }); },
        grow: (v) => { src.n = Math.round((src.n + v) * 100) / 100; ev.push({ t: 'grow', v: src.n, slot }); },
      };
    }
    // runs one kind of charm effect for every charm that has it, in the order you own them
    fire(ev, k, e, on) {
      for (const ch of this.charms) { if (ch.off) continue; const f = this.D.CHARMS[ch.id][k]; if (!f) continue; const a = this.api(ev, ch); f(on ? { ...a, pts: (v) => a.pts(v, '', on), mult: (v) => a.mult(v, '', on), coin: (v) => a.coin(on, v) } : a, Object.assign({ run: this, rnd: this.rnd, n: () => ch.n }, e)); }
    }
    // what the table is worth before charms, for the live preview
    preview() {
      const s = { pts: this.pts, mult: this.mult, coins: this.coins, charms: this.charms, stats: this.stats };
      this.pts = 0; this.mult = 1; this.stats = { ...s.stats };
      this.charms = s.charms.filter((c) => !c.off && this.D.CHARMS[c.id].passive);   // charms that change what counts still count
      this.tally([]); const out = { pts: this.pts, mult: this.mult }; Object.assign(this, s); return out;
    }
    finish() {
      if (this.phase !== 'play' || !this.ready) return [];
      const ev = [{ t: 'cash' }]; this.pts = 0; this.mult = 1;
      const e = Object.assign(this.tally(ev), { first: this.hands === this.handsMax, last: this.hands === 1 });
      this.fire(ev, 'add', e); this.fire(ev, 'times', e);
      const got = Math.round(this.pts * this.mult), best = got > this.stats.best;
      this.score += got; this.hands--; this.stats.hands++; if (best) this.stats.best = got;
      ev.push({ t: 'score', v: got, pts: this.pts, mult: this.mult, score: this.score, best, alone: got >= this.target });
      if (this.score >= this.target) this.endRound(ev);
      else if (this.hands < 1) {
        const i = this.charms.findIndex((c) => !c.off && this.D.CHARMS[c.id].phoenix);
        if (i >= 0) { ev.push({ t: 'phoenix', slot: i }); this.charms.splice(i, 1); this.endRound(ev); } else { this.phase = 'over'; ev.push({ t: 'over' }); }
      }
      this.newHand();
      return ev;
    }
    endRound(ev) {
      for (const c of this.charms) delete c.off;   // wakes a charm that a house rule put to sleep
      this.fire(ev, 'clear', {});
      const h = this.D.hand, pay = [['Round cleared', this.isRule ? 7 : 4]];
      if (this.hands) pay.push([this.hands === 1 ? `1 ${h} left over` : `${this.hands} ${h}s left over`, this.hands]);
      if (this.M.nopay) pay.splice(0, 9, ['This challenge pays nothing', 0]);
      // charms that pay when a round is cleared: pay(run, n) says how many coins
      const held = this.coins; this.charms.forEach((c, slot) => { const d = this.D.CHARMS[c.id], v = d.pay ? d.pay(this, c.n, held) : 0; if (v) { pay.push([d.name, v]); ev.push({ t: 'paid', slot, v }); } if (d.after) d.after(c); });
      const sum = pay.reduce((n, p) => n + p[1], 0);
      this.coins += sum; this.phase = this.round === ROUNDS ? 'won' : 'shop'; ev.push({ t: 'clear', pay, sum }); this.openShop();
    }
    // ---- shop ----
    openShop() { this.rerollCost = 2; this.offers = this.rollOffers(); this.pick = null; }
    rollOffers() {
      const out = [];
      while (out.length < 3) out.push(this.charmOffer(out));
      out.push(...this.smallOffers());
      return this.priced(out);
    }
    // a charm that is not owned or on sale yet
    charmOffer(out) {
      const C = this.D.CHARMS, own = new Set(this.charms.map((c) => c.id));
      for (;;) {
        const x = this.rnd(), rar = x < 0.56 ? 0 : x < 0.88 ? 1 : 2, pool = Object.keys(C).filter((k) => C[k].rar === rar && (!C[k].locked || (this.unlocked || []).includes(k)) && !own.has(k) && !out.some((o) => o.id === k));
        if (pool.length) return { kind: 'charm', id: pool[Math.floor(this.rnd() * pool.length)] };
      }
    }
    priced(out) {
      for (const o of out) if (!o.price) o.price = o.kind === 'charm' ? PRICE[this.D.CHARMS[o.id].rar] : this.D.TWEAKS[o.id].price;
      return out;
    }
    // what sits below the charms. A game can add its own kinds, which gain() then handles
    smallOffers() { return shuffle(Object.keys(this.D.TWEAKS), this.rnd).slice(0, 2).map((id) => ({ kind: 'tweak', id })); }
    canBuy(o) { return o && !o.sold && this.coins >= o.price && (o.kind !== 'charm' || this.charms.length < this.slots); }
    buy(i) {
      const o = this.offers[i]; if (!this.canBuy(o) || this.pick) return false;
      if (o.kind === 'charm') this.charms.push({ id: o.id, n: this.D.CHARMS[o.id].n || 0 });
      else if (o.kind !== 'tweak') this.gain(o);
      else { const from = this.choices(o.id); if (from) { if (!from.length) return false; this.pick = { id: o.id, from }; } else this.apply(o.id); }
      this.coins -= o.price; o.sold = true; return true;
    }
    applyPick(x) { const p = this.pick; if (!p || !p.from.includes(x)) return false; this.apply(p.id, x); this.pick = null; return true; }
    reroll() { if (this.coins < this.rerollCost || this.pick) return false; this.coins -= this.rerollCost; this.rerollCost++; this.fire([], 'restock', {}); this.offers = this.rollOffers(); return true; }
    sellPrice(i) { return Math.floor(PRICE[this.D.CHARMS[this.charms[i].id].rar] / 2); }
    sell(i) { if (!this.charms[i]) return 0; const v = this.sellPrice(i); this.coins += v; this.charms.splice(i, 1); return v; }
    leaveShop() { this.offers = null; this.startRound(); }
  }
  const api = { Run, COMMON, MAX_CHARMS, ROUNDS, PRICE, shuffle, rng, r1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RunKit = api;
})(this);
