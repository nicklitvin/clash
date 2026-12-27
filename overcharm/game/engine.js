// Overcharm's rules, with no drawing in it. The screen (ui.js) calls play/hit/cash/swap and shop functions; each
// returns a list of events in the order they happened, which the screen plays back as animation.
// tools/sim.js plays thousands of runs through this same file to set the round targets.
(function (root) {
  'use strict';

  const SUITS = ['sun', 'moon', 'leaf', 'fire'];
  const ROUNDS = 12;             // clear these to win; after that it goes on until you lose
  const MAX_CHARMS = 5;
  const HIT_MULT = 2, SUIT_MULT = 1, PAIR_MULT = 3;
  const TARGETS = [200, 400, 700, 1000, 1500, 2200, 3000, 4000, 5500, 7500, 10000, 15000];
  const target = (r) => {
    if (r <= ROUNDS) return TARGETS[r - 1];
    const k = r - ROUNDS, v = TARGETS[ROUNDS - 1] * Math.pow(1.7, k) * Math.pow(1.06, k * k);
    const m = Math.pow(10, Math.floor(Math.log10(v)) - 1);
    return Math.round(v / m) * m;
  };
  // what a finished total adds to the multiplier
  const tier = (t) => (t >= 21 ? 10 : t === 20 ? 6 : t === 19 ? 4 : t === 18 ? 3 : t === 17 ? 2 : t >= 15 ? 1 : 0);

  // ---- charms ----
  // card: runs as each card lands. add: runs on cashing in, before any "times". times: runs last.
  // e = { c: card, blind, first, last (the last stack), prev, stack, total, run, round, n: this charm's own counter }
  const CHARMS = {
    ladybug: { name: 'Ladybug', rar: 0, text: '+5 mult every stack', add: (a) => a.mult(5) },
    boat: { name: 'Paper Boat', rar: 0, text: 'Every card gives +6 points', card: (a) => a.pts(6) },
    sun: { name: 'Sun Pin', rar: 0, text: 'Sun cards give +3 mult', suit: 'sun', card: (a, e) => e.c.s === 'sun' && a.mult(3) },
    moon: { name: 'Moon Pin', rar: 0, text: 'Moon cards give +3 mult', suit: 'moon', card: (a, e) => e.c.s === 'moon' && a.mult(3) },
    leaf: { name: 'Leaf Pin', rar: 0, text: 'Leaf cards give +3 mult', suit: 'leaf', card: (a, e) => e.c.s === 'leaf' && a.mult(3) },
    fire: { name: 'Fire Pin', rar: 0, text: 'Fire cards give +3 mult', suit: 'fire', card: (a, e) => e.c.s === 'fire' && a.mult(3) },
    cherries: { name: 'Twin Cherries', rar: 0, text: 'Two equal numbers in a row: +10 mult', card: (a, e) => e.prev && e.prev.r === e.c.r && a.mult(10) },
    bell: { name: 'Brass Bell', rar: 0, text: '9s and 10s give +15 points', card: (a, e) => e.c.r >= 9 && a.pts(15) },
    fish: { name: 'Goldfish', rar: 0, text: '2s, 3s, 4s and 5s give +3 mult', card: (a, e) => e.c.r >= 2 && e.c.r <= 5 && a.mult(3) },
    acorn: { name: 'Acorn', rar: 0, text: 'Aces give +20 points and +6 mult', card: (a, e) => { if (e.c.r === 1) { a.pts(20); a.mult(6); } } },
    dice: { name: 'Fuzzy Dice', rar: 0, text: 'Between +0 and +14 mult, at random', add: (a, e) => a.mult(Math.floor(e.rnd() * 15)) },
    teapot: { name: 'Teapot', rar: 0, text: '+2 swaps every round', swaps: 2 },
    piggy: { name: 'Piggy Bank', rar: 0, text: '+1 mult for every 2 coins you hold', add: (a, e) => a.mult(Math.min(15, Math.floor(e.run.coins / 2))) },
    cat: { name: 'Lucky Cat', rar: 1, text: 'Blind hits give +6 mult more', card: (a, e) => e.blind && a.mult(6) },
    cookie: { name: 'Fortune Cookie', rar: 1, text: 'Shows the next card in the deck', peek: true },
    snowball: { name: 'Snowball', rar: 1, text: 'Every 21 makes it grow by +2 mult', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (e.total === 21) a.grow(2); a.mult(e.n()); } },
    ribbon: { name: 'Rainbow Ribbon', rar: 1, text: 'All 4 suits in the stack: ×3', times: (a, e) => new Set(e.stack.map((c) => c.s)).size === 4 && a.x(3) },
    candle: { name: 'Candle', rar: 1, text: 'Cash in on exactly 17: ×4', times: (a, e) => e.total === 17 && a.x(4) },
    centipede: { name: 'Centipede', rar: 1, text: '5 or more cards in the stack: ×2.5', times: (a, e) => e.stack.length >= 5 && a.x(2.5) },
    rooster: { name: 'Rooster', rar: 1, text: 'First stack of the round: ×2.5', times: (a, e) => e.first && a.x(2.5) },
    hourglass: { name: 'Hourglass', rar: 1, text: 'Last stack of the round: ×3', times: (a, e) => e.last && a.x(3) },
    mirror: { name: 'Hand Mirror', rar: 1, text: 'The first card of a stack scores twice', twice: true },
    umbrella: { name: 'Umbrella', rar: 1, text: 'Saves you from the first bust each round', save: true },
    bullseye: { name: 'Bullseye', rar: 2, text: 'Hit exactly 21: ×2', times: (a, e) => e.total === 21 && a.x(2) },
    magnet: { name: 'Magnet', rar: 2, text: 'Hold 1 more card in your hand', hand: 1 },
    elastic: { name: 'Rubber Band', rar: 2, text: 'You only bust at 23. A 22 counts as 21', limit: 22 },
    starjar: { name: 'Star Jar', rar: 2, text: 'Grows by ×0.1 for each blind hit you survive', n: 1, now: (n) => `×${n.toFixed(1)}`, card: (a, e) => e.blind && a.grow(0.1), times: (a, e) => e.n() > 1.01 && a.x(Math.round(e.n() * 10) / 10) },
    crown: { name: 'Crown', rar: 2, text: '×0.3 more for each charm you own', now: (n, run) => `×${(1 + 0.3 * run.charms.length).toFixed(1)}`, times: (a, e) => a.x(Math.round((1 + 0.3 * e.run.charms.length) * 10) / 10) },
    phoenix: { name: 'Phoenix Feather', rar: 2, text: 'Lose a round and you go on anyway. Then it burns up', phoenix: true },
  };
  const PRICE = [4, 6, 9];

  // ---- card upgrades: buy one, then pick which of 4 cards gets it ----
  const TWEAKS = {
    gold: { name: 'Gilded', text: '+1 coin each time you play it', price: 3 },
    bright: { name: 'Shining', text: '+20 points when played', price: 3 },
    charged: { name: 'Charged', text: '+5 mult when played', price: 4 },
    prism: { name: 'Prism', text: '×1.5 mult when played', price: 5 },
    feather: { name: 'Feather', text: 'Scores, but adds nothing to your total', price: 5 },
    snip: { name: 'Scissors', text: 'Cut a card out of your deck', price: 2, act: true },
    clone: { name: 'Copycat', text: 'Add a copy of a card to your deck', price: 3, act: true },
  };

  // ---- every third round has a house rule ----
  const RULES = {
    noswap: { name: 'No Swaps', text: 'You can\'t swap cards this round' },
    three: { name: 'Short Shift', text: 'One stack fewer this round' },
    small: { name: 'Small Pockets', text: 'You hold one card fewer' },
    dim: { name: 'Lights Out', text: 'Blind hits give no mult' },
    strict: { name: 'High Standards', text: 'Stacks under 18 score nothing' },
    tall: { name: 'Tall Order', text: 'The target is 30% higher' },
  };

  function rng(seed) {   // mulberry32, kept as a number so a run can be saved
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.state = () => a;
    return f;
  }
  const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // total of a stack; aces are 11 when that fits. A 22 with the Rubber Band reads as 21.
  function count(stack, limit = 21) {
    let t = 0, aces = 0;
    for (const c of stack) { if (c.mod === 'feather') continue; t += c.r; if (c.r === 1) aces++; }
    if (aces && t + 10 <= 21) t += 10;
    else if (aces && t + 10 <= limit) t += 10;
    return { raw: t, bust: t > limit, total: t > 21 && t <= limit ? 21 : t };
  }

  class Game {
    constructor(saved, seed) {
      if (saved) { Object.assign(this, JSON.parse(JSON.stringify(saved))); this.rnd = rng(this.rngState); delete this.rngState; return; }
      this.rnd = rng(seed == null ? Math.floor(Math.random() * 4294967296) : seed);
      this.round = 0; this.coins = 4; this.charms = []; this.nextId = 1; this.deck = [];
      for (const s of SUITS) for (let r = 1; r <= 10; r++) this.deck.push({ id: this.nextId++, r, s, mod: null });
      this.stats = { best: 0, stacks: 0, twentyones: 0, busts: 0, blind: 0 };
      this.lastRule = null;
      this.startRound();
    }
    save() { const o = Object.assign({}, this); delete o.rnd; o.rngState = this.rnd.state(); return o; }

    has(k) { return this.charms.some((c) => CHARMS[c.id][k]); }
    sum(k) { return this.charms.reduce((n, c) => n + (CHARMS[c.id][k] || 0), 0); }
    get limit() { return this.has('limit') ? 22 : 21; }
    get isRule() { return this.round % 3 === 0; }

    startRound() {
      this.round++; this.phase = 'play'; this.rule = null;
      if (this.isRule) {
        const pool = Object.keys(RULES).filter((k) => k !== this.lastRule && !(k === 'noswap' && this.has('swaps')));
        this.rule = pool[Math.floor(this.rnd() * pool.length)]; this.lastRule = this.rule;
      }
      this.target = this.rule === 'tall' ? Math.round(target(this.round) * 1.3 / 10) * 10 : target(this.round);
      this.score = 0; this.stacks = this.rule === 'three' ? 3 : 4; this.stacksMax = this.stacks;
      this.swaps = this.rule === 'noswap' ? 0 : 3 + this.sum('swaps');
      this.handSize = 3 + this.sum('hand') - (this.rule === 'small' ? 1 : 0);
      this.saved = false; this.pile = shuffle(this.deck.map((c) => c.id), this.rnd); this.used = [];
      this.hand = []; this.newStack(); this.fill();
    }
    newStack() { this.stack = []; this.pts = 0; this.mult = 1; }
    card(id) { return this.deck.find((c) => c.id === id); }
    draw() {
      if (!this.pile.length) { const out = new Set(this.hand.concat(this.stack)); this.pile = shuffle(this.deck.map((c) => c.id).filter((id) => !out.has(id)), this.rnd); }
      return this.pile.pop();
    }
    fill() { const got = []; while (this.hand.length < this.handSize) { const id = this.draw(); if (id == null) break; this.hand.push(id); got.push(id); } return got; }
    cards() { return this.stack.map((id) => this.card(id)); }
    count(extra) { return count(extra ? this.cards().concat(extra) : this.cards(), this.limit); }
    peek() { return this.has('peek') && this.pile.length ? this.card(this.pile[this.pile.length - 1]) : null; }

    api(ev, src) {
      const g = this, slot = src && this.charms.indexOf(src);
      const push = (t, v, label) => ev.push({ t, v, slot, label, pts: g.pts, mult: g.mult });
      return {
        pts: (v, label) => { if (v) { g.pts += v; push('pts', v, label); } },
        mult: (v, label) => { if (v) { g.mult = Math.round((g.mult + v) * 100) / 100; push('mult', v, label); } },
        x: (v, label) => { g.mult = Math.round(g.mult * v * 100) / 100; push('x', v, label); },
        grow: (v) => { src.n = Math.round((src.n + v) * 100) / 100; push('grow', src.n); },
      };
    }
    // puts a card on the stack and scores it
    land(id, blind) {
      const c = this.card(id), prevId = this.stack[this.stack.length - 1], prev = prevId == null ? null : this.card(prevId);
      const ev = [{ t: 'land', id, blind }];
      this.stack.push(id); this.used.push(id);
      const n = this.count();
      ev.push({ t: 'total', total: n.total, raw: n.raw, bust: n.bust });
      if (n.bust) {
        if (!this.saved && this.has('save')) {
          this.saved = true; this.stack.pop(); const b = this.count();
          ev.push({ t: 'saved', id, slot: this.charms.findIndex((x) => CHARMS[x.id].save), total: b.total });
          return ev;
        }
        this.stats.busts++; ev.push({ t: 'bust', total: n.raw }); this.endStack(ev, 0); return ev;
      }
      if (blind) this.stats.blind++;
      const a = this.api(ev), times = !prev && this.has('twice') ? 2 : 1;
      for (let i = 0; i < times; i++) {
        if (i) ev.push({ t: 'again', slot: this.charms.findIndex((x) => CHARMS[x.id].twice), id });
        a.pts(c.r === 1 ? 11 : c.r);
        if (c.mod === 'bright') a.pts(20);
        if (c.mod === 'gold') { this.coins++; ev.push({ t: 'coin', v: 1, id }); }
        if (blind && !i && this.rule !== 'dim') a.mult(HIT_MULT, 'Blind');
        if (prev && prev.s === c.s) a.mult(SUIT_MULT, 'Match');
        if (prev && prev.r === c.r) a.mult(PAIR_MULT, 'Pair');
        if (c.mod === 'charged') a.mult(5);
        for (const ch of this.charms) if (CHARMS[ch.id].card) CHARMS[ch.id].card(this.api(ev, ch), { c, blind, prev, run: this, rnd: this.rnd });
        if (c.mod === 'prism') a.x(1.5);
      }
      if (n.total === 21) ev.push(...this.cash());
      return ev;
    }
    play(i) {
      if (this.phase !== 'play' || this.hand[i] == null) return [];
      const id = this.hand.splice(i, 1)[0], ev = this.land(id, false);
      if (this.phase === 'play') { const got = []; while (this.hand.length < this.handSize) { const d = this.draw(); if (d == null) break; this.hand.splice(i, 0, d); got.push(d); } ev.push({ t: 'fill', ids: got }); }
      return ev;
    }
    hit() {
      if (this.phase !== 'play') return [];
      const id = this.draw(); return id == null ? [] : this.land(id, true);
    }
    swap() {
      if (this.phase !== 'play' || this.swaps < 1) return [];
      this.swaps--; const old = this.hand; this.hand = [];
      const got = this.fill();
      return [{ t: 'swap', old, ids: got }];
    }
    cash() {
      if (this.phase !== 'play' || !this.stack.length) return [];
      const ev = [], total = this.count().total, stack = this.cards(), first = this.stacks === this.stacksMax, last = this.stacks === 1;
      ev.push({ t: 'cash', total });
      if (this.rule === 'strict' && total < 18) { ev.push({ t: 'void' }); this.endStack(ev, 0); return ev; }
      if (total === 21) this.stats.twentyones++;
      this.api(ev).mult(tier(total), String(total));
      for (const k of ['add', 'times']) for (const ch of this.charms) {
        if (CHARMS[ch.id][k]) CHARMS[ch.id][k](this.api(ev, ch), { stack, total, first, last, run: this, rnd: this.rnd, n: () => ch.n });
      }
      this.endStack(ev, Math.round(this.pts * this.mult));
      return ev;
    }
    endStack(ev, got) {
      this.score += got; this.stacks--; this.stats.stacks++;
      const best = got > this.stats.best; if (best) this.stats.best = got;
      ev.push({ t: 'score', v: got, pts: this.pts, mult: this.mult, score: this.score, best, alone: got >= this.target });
      this.newStack();
      if (this.score >= this.target) this.endRound(ev);
      else if (this.stacks < 1) {
        const i = this.charms.findIndex((c) => CHARMS[c.id].phoenix);
        if (i >= 0) { ev.push({ t: 'phoenix', slot: i }); this.charms.splice(i, 1); this.endRound(ev); }
        else { this.phase = 'over'; ev.push({ t: 'over' }); }
      } else ev.push({ t: 'next' });
    }
    endRound(ev) {
      const pay = [['Round cleared', this.isRule ? 7 : 4]];
      if (this.stacks) pay.push([this.stacks === 1 ? '1 stack left over' : `${this.stacks} stacks left over`, this.stacks]);
      const sum = pay.reduce((n, p) => n + p[1], 0);
      this.coins += sum; this.phase = this.round === ROUNDS ? 'won' : 'shop';
      ev.push({ t: 'clear', pay, sum }); this.openShop();
    }

    // ---- shop ----
    openShop() { this.rerollCost = 2; this.offers = this.rollOffers(); this.pick = null; }
    rollOffers() {
      const own = new Set(this.charms.map((c) => c.id)), out = [];
      while (out.length < 3) {
        const x = this.rnd(), rar = x < 0.56 ? 0 : x < 0.88 ? 1 : 2;
        const pool = Object.keys(CHARMS).filter((k) => CHARMS[k].rar === rar && !own.has(k) && !out.some((o) => o.id === k));
        if (!pool.length) continue;
        out.push({ kind: 'charm', id: pool[Math.floor(this.rnd() * pool.length)] });
      }
      const tw = shuffle(Object.keys(TWEAKS), this.rnd).slice(0, 2);
      for (const id of tw) out.push({ kind: 'tweak', id });
      for (const o of out) o.price = o.kind === 'charm' ? PRICE[CHARMS[o.id].rar] : TWEAKS[o.id].price;
      return out;
    }
    canBuy(o) { return o && !o.sold && this.coins >= o.price && (o.kind !== 'charm' || this.charms.length < MAX_CHARMS); }
    buy(i) {
      const o = this.offers[i]; if (!this.canBuy(o) || this.pick) return false;
      this.coins -= o.price; o.sold = true;
      if (o.kind === 'charm') this.charms.push({ id: o.id, n: CHARMS[o.id].n || 0 });
      else this.pick = { id: o.id, cards: shuffle(this.deck.filter((c) => TWEAKS[o.id].act || !c.mod).map((c) => c.id), this.rnd).slice(0, 4) };
      return true;
    }
    applyPick(cardId) {
      const p = this.pick, c = this.card(cardId); if (!p || !p.cards.includes(cardId)) return false;
      if (p.id === 'snip') this.deck = this.deck.filter((x) => x.id !== cardId);
      else if (p.id === 'clone') this.deck.push({ id: this.nextId++, r: c.r, s: c.s, mod: c.mod });
      else c.mod = p.id;
      this.pick = null; return true;
    }
    reroll() { if (this.coins < this.rerollCost || this.pick) return false; this.coins -= this.rerollCost; this.rerollCost++; this.offers = this.rollOffers(); return true; }
    sellPrice(i) { return Math.floor(PRICE[CHARMS[this.charms[i].id].rar] / 2); }
    sell(i) { if (!this.charms[i]) return 0; const v = this.sellPrice(i); this.coins += v; this.charms.splice(i, 1); return v; }
    leaveShop() { this.offers = null; this.startRound(); }
  }

  const api = { Game, CHARMS, TWEAKS, RULES, SUITS, ROUNDS, MAX_CHARMS, PRICE, tier, target, count, TARGETS, HIT_MULT, SUIT_MULT, PAIR_MULT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(this);
