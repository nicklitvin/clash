// Burrow Brigade: the rules. Heroes, foes, stages, battles, rewards and gear. No drawing here, so the
// balance can be simulated outside the browser (node: require('./burrow-core.js')).
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- heroes
  // Each hero has an attack (tap an enemy), a support move (tap an ally) and a special that uses up the
  // party's full Spirit meter. Stats are at level 1 with no gear.
  const HEROES = {
    bramble: { name: 'Bramble', role: 'Hedgehog knight', hp: 165, atk: 15, joins: 1, col: '#d08a4a',
      attack: 'Sword strike. Thick hide: takes 15% less damage.',
      support: { name: 'Guard', self: false, desc: 'Stands in front of an ally: they take half damage until your next turn.' },
      special: { name: 'Spine Storm', desc: 'Spines rain down on every enemy.' } },
    juniper: { name: 'Juniper', role: 'Fox trickster', hp: 112, atk: 22, joins: 3, col: '#ff8a3d',
      attack: 'Twin daggers. Finisher: +50% damage on enemies below half health.',
      support: { name: 'Sharpen', self: false, desc: "An ally's next attack hits 60% harder." },
      special: { name: 'Fox Fire', desc: 'Five spirit flames strike random enemies.' } },
    clover: { name: 'Clover', role: 'Rabbit healer', hp: 128, atk: 11, joins: 6, col: '#9fe07a',
      attack: 'Staff bonk.',
      support: { name: 'Mend', self: true, desc: 'Heals an ally, or herself, and clears bleeding.' },
      special: { name: 'Bloom', desc: 'Heals the whole party a lot and clears stuns and bleeding.' } },
  };
  const ORDER = ['bramble', 'juniper', 'clover'];

  // ---------------------------------------------------------------- foes (the Gnawband: rats and weasels)
  // Stats at stage 1; every stage multiplies them by scale(stage).
  const FOES = {
    scrapper: { name: 'Scrapper', hp: 70, atk: 19, ai: 'basic', tip: 'A rat with a stick. Hits whoever is in reach.' },
    slinger: { name: 'Slinger', hp: 51, atk: 23, ai: 'weakest', tip: 'A weasel with a sling. Always aims for the weakest hero.' },
    shieldrat: { name: 'Shieldrat', hp: 96, atk: 15, ai: 'basic', armor: 0.45, tip: 'Takes 45% less from attacks. Specials go round the shield.' },
    mossmancer: { name: 'Mossmancer', hp: 64, atk: 13, ai: 'healer', tip: 'Heals the most hurt rat instead of fighting. Take it out first.' },
    brute: { name: 'Brute', hp: 208, atk: 27, ai: 'windup', tip: 'Winds up for a turn, then smashes the hero it is glaring at. Guard that hero.' },
    sneak: { name: 'Sneak', hp: 61, atk: 19, ai: 'bleed', tip: 'A weasel with a hook. Its cuts keep bleeding for 3 turns.' },
    gristle: { name: 'Captain Gristle', hp: 528, atk: 25, ai: 'gristle', boss: true, tip: 'Every 3rd turn his tail sweeps the whole party. Calls for help when hurt.' },
    musk: { name: 'Madame Musk', hp: 480, atk: 25, ai: 'musk', boss: true, tip: 'Her stink cloud weakens everyone. She drinks a potion every 4th turn.' },
    gnash: { name: 'King Gnash', hp: 430, atk: 21, ai: 'gnash', boss: true, tip: 'Hits very hard, summons brutes, and gets angry below a third of his health.' },
  };

  // ---------------------------------------------------------------- growth
  const MAX_LV = 40, MAX_TIER = 12;
  const lvMul = (lv) => Math.pow(1.088, lv - 1);
  // how much of a wave's budget each foe uses up
  const THREAT = { scrapper: 1, slinger: 1.1, shieldrat: 1.2, mossmancer: 1.35, brute: 2.3, sneak: 1.2 };
  const gearMul = (t) => 1 + 0.11 * t;
  const scale = (s) => Math.pow(1.098, s - 1) * (1 + 0.03 * (s - 1));
  // XP a hero needs to go from level lv to lv + 1
  const xpNeed = (lv) => Math.round(50 * Math.pow(1.17, lv - 1));
  function heroStats(key, h) {
    const d = HEROES[key];
    return { hp: Math.round(d.hp * lvMul(h.lv) * gearMul(h.armor)), atk: Math.round(d.atk * lvMul(h.lv) * gearMul(h.weapon)) };
  }
  // what one step of gear costs: coins, and wood, iron and gems as the tiers go up
  function gearCost(t) {
    return { coins: Math.round(45 * Math.pow(1.47, t)), wood: t < 6 ? 2 + t : 0, iron: t >= 3 ? t - 2 : 0, gem: t >= 8 ? t - 7 : 0 };
  }
  const TIER_NAMES = ['Twig', 'Oak', 'Copper', 'Bronze', 'Iron', 'Steel', 'Silver', 'Moonsilver', 'Gold', 'Sunsteel', 'Starmetal', 'Heartwood', 'Legend'];

  // ---------------------------------------------------------------- stages
  const CHAPTERS = [
    { name: 'Bramble Meadow', first: 1, last: 10, boss: 'gristle', pool: ['scrapper', 'slinger', 'shieldrat', 'mossmancer', 'brute'] },
    { name: 'Millpond', first: 11, last: 20, boss: 'musk', guards: ['scrapper', 'musk', 'sneak'], pool: ['scrapper', 'slinger', 'shieldrat', 'mossmancer', 'brute', 'sneak', 'sneak'] },
    { name: 'The Deep Warren', first: 21, last: 30, boss: 'gnash', guards: ['shieldrat', 'gnash', 'slinger'], pool: ['scrapper', 'slinger', 'shieldrat', 'mossmancer', 'brute', 'sneak', 'brute'] },
  ];
  const STAGES = 30;
  // the first chapter is made by hand, to teach one new foe at a time
  const HAND = {
    1: [['scrapper'], ['scrapper', 'scrapper']],
    2: [['scrapper', 'scrapper'], ['slinger']],
    3: [['scrapper', 'slinger'], ['scrapper', 'scrapper', 'slinger']],
    4: [['shieldrat', 'scrapper'], ['slinger', 'shieldrat', 'scrapper']],
    5: [['scrapper', 'slinger'], ['shieldrat', 'shieldrat'], ['slinger', 'scrapper']],
    6: [['scrapper', 'slinger', 'scrapper'], ['mossmancer', 'shieldrat', 'scrapper']],
    7: [['slinger', 'slinger', 'scrapper'], ['mossmancer', 'scrapper', 'shieldrat'], ['brute']],
    8: [['shieldrat', 'mossmancer', 'shieldrat'], ['scrapper', 'brute', 'slinger']],
    9: [['brute', 'mossmancer'], ['slinger', 'scrapper', 'slinger', 'scrapper'], ['brute', 'shieldrat', 'mossmancer']],
    10: [['scrapper', 'slinger', 'scrapper'], ['gristle', 'scrapper']],
  };
  function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function chapterOf(s) { return CHAPTERS.find((c) => s >= c.first && s <= c.last); }
  function stageWaves(s) {
    if (HAND[s]) return HAND[s].map((w) => w.slice());
    // each wave gets a threat budget that grows through the chapter, so every stage is a step harder
    const ch = chapterOf(s), k = s - ch.first, r = seeded(s * 7919), pick = () => ch.pool[Math.floor(r() * ch.pool.length)];
    const waves = [];
    const n = s === ch.last ? 2 : 3, budgets = [2.9 + k * 0.06, 3.3 + k * 0.07, 3.7 + k * 0.09];
    for (let w = 0; w < n; w++) {
      const wave = []; let left = budgets[w], tries = 0;
      while (left > 0.6 && wave.length < 4 && tries++ < 60) {
        const f = pick(), c = THREAT[f];
        if (c > left + 0.35) continue;
        if (f === 'brute' && wave.includes('brute')) continue;
        if (f === 'mossmancer' && wave.includes('mossmancer')) continue;
        wave.push(f); left -= c;
      }
      waves.push(wave);
    }
    if (s === ch.last) waves[1] = ch.guards.slice();   // the boss and its two guards, set by hand
    return waves;
  }
  const isBoss = (s) => CHAPTERS.some((c) => c.last === s);
  const partyAt = (s) => ORDER.filter((k) => HEROES[k].joins <= s);
  // first clear: about one level's worth of XP for a party at the stage's level; replays give a share
  const stageXp = (s) => Math.round(xpNeed(Math.max(1, s)) * (isBoss(s) ? 1.4 : 1.0));
  const stageCoins = (s) => Math.round(16 + 7 * s + (isBoss(s) ? 40 + 6 * s : 0));

  // ---------------------------------------------------------------- battle
  let uid = 0;
  function makeHero(key, h) {
    const st = heroStats(key, h);
    return { id: ++uid, side: 'hero', key, name: HEROES[key].name, maxHp: st.hp, hp: st.hp, atk: st.atk, guard: 0, sharpen: 0, stun: 0, bleed: 0, bleedDmg: 0, weak: 0, alive: true };
  }
  // foes are tuned for a full party of three; while you have fewer heroes they are weaker
  const PARTY_K = [0.62, 0.8, 1];
  function makeFoe(key, s) {
    const d = FOES[key], k = scale(s) * PARTY_K[partyAt(s).length - 1];
    return { id: ++uid, side: 'foe', key, name: d.name, maxHp: Math.round(d.hp * k), hp: Math.round(d.hp * k), atk: Math.round(d.atk * k * 10) / 10,
      armor: d.armor || 0, boss: !!d.boss, stun: 0, bleed: 0, bleedDmg: 0, weak: 0, windup: null, turn: 0, called: false, angry: false, alive: true };
  }
  // party: { key: {lv, weapon, armor} }
  function createBattle(s, party, rnd = Math.random) {
    const B = { stage: s, rnd, waves: stageWaves(s), wave: 0, round: 1, spirit: 0, turns: 0, over: null, falls: 0,
      heroes: partyAt(s).map((k) => makeHero(k, party[k])), foes: [] };
    B.foes = B.waves[0].map((k) => makeFoe(k, s));
    B.acted = B.heroes.map(() => false);
    return B;
  }
  const alive = (list) => list.filter((u) => u.alive);
  const SPIRIT_MAX = 100;
  function gainSpirit(B, n) { B.spirit = Math.min(SPIRIT_MAX, B.spirit + n); }

  function hit(B, src, dst, mult, ev, opt = {}) {
    if (!dst.alive) return 0;
    let dmg = src.atk * mult * (0.9 + B.rnd() * 0.2);
    if (src.sharpen && !opt.noSharpen) { dmg *= 1.6; src.sharpen = 0; }
    if (src.weak > 0) dmg *= 0.7;
    if (src.side === 'hero' && src.key === 'juniper' && opt.basic && dst.hp < dst.maxHp / 2) dmg *= 1.5;
    if (dst.armor && opt.basic) dmg *= 1 - dst.armor;
    if (dst.side === 'hero') { if (dst.guard > 0) dmg *= 0.5; if (dst.key === 'bramble') dmg *= 0.85; }
    let crit = false;
    if (src.side === 'hero' && B.rnd() < 0.1) { crit = true; dmg *= 1.5; }
    dmg = Math.max(1, Math.round(dmg));
    dst.hp = Math.max(0, dst.hp - dmg);
    ev.push({ t: 'hit', src, dst, n: dmg, crit, how: opt.how || 'melee', blocked: dst.side === 'hero' && dst.guard > 0, armor: !!(dst.armor && opt.basic) });
    gainSpirit(B, dst.side === 'hero' ? 6 : 3);
    if (opt.bleed && dst.hp > 0) { dst.bleed = 3; dst.bleedDmg = Math.max(2, Math.round(src.atk * 0.45)); ev.push({ t: 'status', dst, s: 'bleed' }); }
    if (opt.stun && dst.hp > 0) { dst.stun = 1; ev.push({ t: 'status', dst, s: 'stun' }); }
    if (dst.hp <= 0) kill(B, dst, ev);
    return dmg;
  }
  function heal(B, src, dst, amount, ev) {
    if (!dst.alive) return;
    const n = Math.min(dst.maxHp - dst.hp, Math.round(amount));
    dst.hp += n; dst.bleed = 0;
    ev.push({ t: 'heal', src, dst, n });
  }
  function kill(B, u, ev) {
    u.alive = false; u.hp = 0; u.windup = null;
    if (u.side === 'hero') B.falls++;
    ev.push({ t: 'die', dst: u });
  }

  // can hero i do this to that target?
  function canAct(B, i, kind, target) {
    const h = B.heroes[i];
    if (!h || !h.alive || B.acted[i] || h.stun > 0 || B.over) return false;
    if (kind === 'attack') return !!target && target.side === 'foe' && target.alive;
    if (kind === 'support') return !!target && target.side === 'hero' && target.alive && (target !== h || HEROES[h.key].support.self);
    if (kind === 'special') return B.spirit >= SPIRIT_MAX;
    return false;
  }
  function heroAct(B, i, kind, target) {
    const ev = [];
    if (!canAct(B, i, kind, target)) return null;
    const h = B.heroes[i];
    B.acted[i] = true; B.turns++;
    if (kind === 'attack') {
      ev.push({ t: 'act', src: h, kind, dst: target });
      hit(B, h, target, 1, ev, { basic: true, how: h.key === 'clover' ? 'bonk' : 'melee' });
      gainSpirit(B, 8);
    } else if (kind === 'support') {
      ev.push({ t: 'act', src: h, kind, dst: target });
      if (h.key === 'bramble') { target.guard = 1; ev.push({ t: 'status', dst: target, s: 'guard', src: h }); }
      else if (h.key === 'juniper') { target.sharpen = 1; ev.push({ t: 'status', dst: target, s: 'sharpen', src: h }); }
      else heal(B, h, target, target.maxHp * 0.22 + h.atk * 0.6, ev);
      gainSpirit(B, 10);
    } else {
      B.spirit = 0;
      ev.push({ t: 'special', src: h, name: HEROES[h.key].special.name });
      if (h.key === 'bramble') for (const f of alive(B.foes)) hit(B, h, f, 1.6, ev, { how: 'spines', noSharpen: true });
      else if (h.key === 'juniper') { for (let n = 0; n < 5; n++) { const a = alive(B.foes); if (!a.length) break; hit(B, h, a[Math.floor(B.rnd() * a.length)], 1.05, ev, { how: 'fire', noSharpen: true }); } h.sharpen = 0; }
      else for (const x of alive(B.heroes)) { heal(B, h, x, x.maxHp * 0.38 + h.atk, ev); x.stun = 0; }
    }
    after(B, ev);
    return ev;
  }
  // a stunned hero loses this turn
  function heroesLeft(B) { return B.heroes.some((h, i) => h.alive && !B.acted[i] && !(h.stun > 0)); }

  function after(B, ev) {
    if (!alive(B.heroes).length) { B.over = 'lose'; ev.push({ t: 'lose' }); return; }
    if (!alive(B.foes).length) {
      if (B.wave + 1 < B.waves.length) {
        B.wave++;
        B.foes = B.waves[B.wave].map((k) => makeFoe(k, B.stage));
        B.acted = B.heroes.map(() => false);
        for (const h of B.heroes) { h.guard = 0; h.stun = 0; }
        ev.push({ t: 'wave', n: B.wave });
      } else { B.over = 'win'; ev.push({ t: 'win' }); }
    }
  }

  function target(B, f) {
    const hs = alive(B.heroes);
    if (!hs.length) return null;
    if (FOES[f.key].ai === 'weakest') return hs.reduce((a, b) => (b.hp < a.hp ? b : a));
    return hs[Math.floor(B.rnd() * hs.length)];
  }
  // the foes' turn. Returns the events, in order.
  function foePhase(B) {
    const ev = [];
    if (B.over) return ev;
    // your guards last until the foes have acted; bleeding ticks at the start of their turn
    for (const f of alive(B.foes)) {
      if (B.over) break;
      if (f.bleed > 0) { f.bleed--; f.hp = Math.max(0, f.hp - f.bleedDmg); ev.push({ t: 'hit', src: null, dst: f, n: f.bleedDmg, how: 'bleed' }); if (f.hp <= 0) { kill(B, f, ev); continue; } }
      if (f.stun > 0) { f.stun--; ev.push({ t: 'status', dst: f, s: 'dizzy' }); continue; }
      f.turn++;
      const ai = FOES[f.key].ai;
      if (ai === 'healer') {
        const hurt = alive(B.foes).filter((x) => x.hp < x.maxHp * 0.8).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (hurt) { ev.push({ t: 'act', src: f, kind: 'heal', dst: hurt }); heal(B, f, hurt, hurt.maxHp * 0.28, ev); continue; }
      }
      if (ai === 'windup') {
        if (!f.windup || !f.windup.alive) { f.windup = target(B, f); ev.push({ t: 'windup', src: f, dst: f.windup }); continue; }
        const t = f.windup; f.windup = null;
        ev.push({ t: 'act', src: f, kind: 'smash', dst: t });
        hit(B, f, t, 2.3, ev, { how: 'smash', stun: true });
      } else if (ai === 'gristle' && f.turn % 3 === 0) {
        ev.push({ t: 'act', src: f, kind: 'sweep', name: 'Tail Sweep' });
        for (const h of alive(B.heroes)) hit(B, f, h, 0.75, ev, { how: 'sweep' });
      } else if (ai === 'musk' && f.turn % 4 === 0) {
        ev.push({ t: 'act', src: f, kind: 'potion', name: 'Potion' });
        heal(B, f, f, f.maxHp * 0.15, ev);
      } else if (ai === 'musk' && f.turn % 4 === 2) {
        ev.push({ t: 'act', src: f, kind: 'cloud', name: 'Stink Cloud' });
        for (const h of alive(B.heroes)) { hit(B, f, h, 0.55, ev, { how: 'cloud' }); if (h.alive) { h.weak = 2; ev.push({ t: 'status', dst: h, s: 'weak' }); } }
      } else if (ai === 'gnash' && f.turn % 3 === 0 && (f.summons || 0) < 1 && alive(B.foes).length < 4) {
        f.summons = (f.summons || 0) + 1;
        ev.push({ t: 'act', src: f, kind: 'decree', name: 'Royal Decree' });
        const b = makeFoe('brute', B.stage); B.foes.push(b); ev.push({ t: 'summon', dst: b });
      } else {
        const t = target(B, f);
        if (!t) break;
        const mult = f.boss ? (f.angry ? 1.45 : 1.2) : 1;
        ev.push({ t: 'act', src: f, kind: 'attack', dst: t });
        hit(B, f, t, mult, ev, { how: ai === 'weakest' ? 'sling' : 'melee', bleed: ai === 'bleed' });
      }
      // bosses react to getting hurt
      if (f.key === 'gristle' && !f.called && f.hp < f.maxHp / 2) {
        f.called = true; ev.push({ t: 'act', src: f, kind: 'call', name: 'Help, lads!' });
        for (let n = 0; n < 2 && alive(B.foes).length < 4; n++) { const s = makeFoe('scrapper', B.stage); B.foes.push(s); ev.push({ t: 'summon', dst: s }); }
      }
      if (f.key === 'gnash' && !f.angry && f.hp < f.maxHp / 3) { f.angry = true; ev.push({ t: 'status', dst: f, s: 'angry' }); }
      if (B.over) return ev;
    }
    // end of round: heroes bleed, statuses tick down, a new round starts
    for (const h of alive(B.heroes)) {
      if (h.bleed > 0) { h.bleed--; h.hp = Math.max(0, h.hp - h.bleedDmg); ev.push({ t: 'hit', src: null, dst: h, n: h.bleedDmg, how: 'bleed' }); if (h.hp <= 0) kill(B, h, ev); }
    }
    for (const h of B.heroes) { h.guard = 0; if (h.weak > 0) h.weak--; }
    for (const f of B.foes) if (f.weak > 0) f.weak--;
    after(B, ev);
    if (!B.over) {
      B.round++;
      B.acted = B.heroes.map((h) => !h.alive);
      // a stunned hero sits this round out, then shakes it off
      B.heroes.forEach((h, i) => { if (h.alive && h.stun > 0) { B.acted[i] = true; h.stun--; ev.push({ t: 'status', dst: h, s: 'dizzy' }); } });
      ev.push({ t: 'round', n: B.round });
    }
    return ev;
  }
  // stars: 3 if nobody fell, 2 if one did, 1 otherwise
  const stars = (B) => (B.over !== 'win' ? 0 : B.falls === 0 ? 3 : B.falls === 1 ? 2 : 1);

  // ---------------------------------------------------------------- rewards
  // after a win you spin the wheel; 3 stars makes it a golden wheel with bigger prizes
  function wheel(s, golden) {
    const ch = CHAPTERS.indexOf(chapterOf(s)), k = golden ? 1.6 : 1, c = stageCoins(s);
    return [
      { kind: 'coins', n: Math.round(c * 0.5 * k), w: 3 },
      { kind: 'wood', n: Math.round((2 + ch) * k), w: 3 },
      { kind: 'coins', n: Math.round(c * 1.2 * k), w: 2 },
      { kind: 'iron', n: Math.max(1, Math.round((ch + (s >= 6 ? 1 : 0)) * k)), w: 2 },
      { kind: 'coins', n: Math.round(c * 0.8 * k), w: 3 },
      { kind: 'wood', n: Math.round((4 + 2 * ch) * k), w: 2 },
      { kind: 'gem', n: golden ? 2 : 1, w: 1 },
      { kind: 'coins', n: Math.round(c * 2.5 * k), w: 1 },
    ];
  }
  function spin(slices, rnd = Math.random) {
    const total = slices.reduce((a, s) => a + s.w, 0);
    let r = rnd() * total;
    for (let i = 0; i < slices.length; i++) { r -= slices[i].w; if (r < 0) return i; }
    return slices.length - 1;
  }
  // a stage always drops a little of its chapter's material too
  function drops(s, first) {
    const ch = CHAPTERS.indexOf(chapterOf(s));
    const d = { coins: Math.round(stageCoins(s) * (first ? 1 : 0.6)), wood: 1 + (s % 2), iron: ch >= 1 || s >= 7 ? 1 + ch : 0, gem: (ch >= 2 && s % 2 === 0) || (ch === 1 && s % 5 === 0) ? 1 : 0 };
    return d;
  }

  const Core = { HEROES, ORDER, FOES, CHAPTERS, STAGES, MAX_LV, MAX_TIER, TIER_NAMES, SPIRIT_MAX, lvMul, gearMul, scale, xpNeed, heroStats, gearCost,
    stageWaves, chapterOf, isBoss, partyAt, stageXp, stageCoins, createBattle, canAct, heroAct, heroesLeft, foePhase, stars, alive, wheel, spin, drops, seeded };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.BurrowCore = Core;
})(typeof window !== 'undefined' ? window : globalThis);
