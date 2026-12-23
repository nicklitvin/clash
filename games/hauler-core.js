// Scrap Hauler rules: the ship grid, parts, hits and voyages. No drawing here,
// so the same code runs in the browser and in node for balance simulations.
(function (root) {
  'use strict';
  const GW = 5, GH = 7, CX = 2, CY = 3;   // grid size and the cockpit's cell

  // every part you can bolt on. hp: hits it takes before it breaks.
  const PARTS = {
    cockpit: { name: 'Cockpit', cost: 0, hp: 3, unlock: 1, desc: 'Your pilot. If it breaks, the voyage is over and you get towed home.' },
    frame: { name: 'Hull', cost: 8, hp: 1, unlock: 1, desc: 'A cheap plate. Holds the ship together and soaks up a hit.' },
    cargo: { name: 'Cargo bay', cost: 18, hp: 1, unlock: 1, desc: 'Holds 2 crates. Crates sell when you arrive.' },
    cannon: { name: 'Cannon', cost: 30, hp: 1, unlock: 1, desc: 'Shoots big meteors coming down its column, and adds 1 firepower against pirates. Needs open space above it.' },
    engine: { name: 'Engine', cost: 24, hp: 1, unlock: 2, desc: 'Adds 1 thrust: open space pays more and you can outrun some pirates. Needs open space below it.' },
    armor: { name: 'Armor', cost: 22, hp: 2, unlock: 3, desc: 'A thick plate that takes 2 hits.' },
    shield: { name: 'Shield', cost: 45, hp: 1, unlock: 4, desc: 'Blocks small meteors and light lasers on itself and every part around it.' },
    cabin: { name: 'Crew cabin', cost: 22, hp: 1, unlock: 5, desc: 'Holds 2 crew. Derelicts need crew to salvage.' },
  };
  const SHOP = ['frame', 'cargo', 'cannon', 'engine', 'armor', 'shield', 'cabin'];
  const SECTORS = 12;
  const SECTOR_NAMES = ['The Scrapyard', 'Dusty Lanes', 'Rockfall Reach', 'Pirate Shoals', 'The Glimmer', 'Smugglers\' Run', 'Ironfall', 'The Drift', 'Redline Belt', 'Corsair Hollow', 'The Furnace', 'Far Market'];

  function seeded(s) { let a = s >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  // ---------------------------------------------------------------- the ship
  function newShip() {
    const g = Array.from({ length: GH }, () => Array(GW).fill(null));
    g[CY][CX] = { t: 'cockpit', hp: PARTS.cockpit.hp };
    return g;
  }
  const inside = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH;
  const at = (g, x, y) => (inside(x, y) ? g[y][x] : null);
  function cloneShip(g) { return g.map((row) => row.map((c) => (c ? { ...c } : null))); }
  function each(g, fn) { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (g[y][x]) fn(g[y][x], x, y); }
  function count(g, t) { let n = 0; each(g, (c) => { if (c.t === t) n++; }); return n; }
  // why a part can't go here, or '' if it can
  function placeProblem(g, x, y, t) {
    if (!inside(x, y)) return 'Off the grid';
    if (g[y][x]) return 'Something is already here';
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(g, x + dx, y + dy))) return 'Must touch the ship';
    if (t === 'cannon' && at(g, x, y - 1)) return 'A cannon needs open space above it';
    if (t === 'engine' && at(g, x, y + 1)) return 'An engine needs open space below it';
    const up = at(g, x, y + 1), dn = at(g, x, y - 1);
    if (up && up.t === 'cannon') return 'That would block a cannon';
    if (dn && dn.t === 'engine') return 'That would block an engine';
    return '';
  }
  // the parts still joined to the cockpit; everything else breaks off
  function attached(g) {
    const seen = new Set(), st = [[CX, CY]];
    if (!g[CY][CX]) return seen;
    while (st.length) {
      const [x, y] = st.pop(), k = x + ',' + y;
      if (seen.has(k) || !at(g, x, y)) continue;
      seen.add(k);
      st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return seen;
  }
  // can this part be sold without cutting other parts loose?
  function removeProblem(g, x, y) {
    const c = at(g, x, y);
    if (!c) return 'Nothing here';
    if (c.t === 'cockpit') return 'The cockpit stays';
    const h = cloneShip(g); h[y][x] = null;
    return attached(h).size === countAll(g) - 1 ? '' : 'Other parts hang off this one';
  }
  function countAll(g) { let n = 0; each(g, () => n++); return n; }
  function stats(g) {
    return { fire: count(g, 'cannon'), thrust: count(g, 'engine'), hold: count(g, 'cargo') * 2, crew: count(g, 'cabin') * 2, parts: countAll(g),
      value: (() => { let v = 0; each(g, (c) => { v += PARTS[c.t].cost; }); return v; })() };
  }
  function shielded(g, x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = at(g, x + dx, y + dy); if (c && c.t === 'shield') return true; }
    return false;
  }

  // ---------------------------------------------------------------- hits
  // shot: { from: 'top'|'left'|'right', line, kind: 'small'|'big'|'laser'|'heavy' }
  // small meteors and lasers are stopped by shields; big meteors only by a cannon
  // in their column (from the top); heavy lasers by nothing.
  function cellsAlong(shot) {
    const out = [];
    if (shot.from === 'top') for (let y = 0; y < GH; y++) out.push([shot.line, y]);
    else if (shot.from === 'left') for (let x = 0; x < GW; x++) out.push([x, shot.line]);
    else for (let x = GW - 1; x >= 0; x--) out.push([x, shot.line]);
    return out;
  }
  function resolveShot(g, shot) {
    const path = cellsAlong(shot), hit = path.find(([x, y]) => g[y][x]);
    if (!hit) return { res: 'miss' };
    const [x, y] = hit, c = g[y][x];
    if (shot.kind === 'big' && shot.from === 'top') {
      for (let yy = 0; yy < GH; yy++) { const cc = g[yy][shot.line]; if (cc && cc.t === 'cannon') return { res: 'shot', x, y, gx: shot.line, gy: yy }; }
    }
    if ((shot.kind === 'small' || shot.kind === 'laser') && shielded(g, x, y)) return { res: 'blocked', x, y };
    c.hp -= shot.kind === 'big' || shot.kind === 'heavy' ? 2 : 1;
    if (c.hp > 0) return { res: 'dent', x, y, part: c.t, hp: c.hp };
    g[y][x] = null;
    const keep = attached(g), lost = [];
    each(g, (cc, xx, yy) => { if (!keep.has(xx + ',' + yy)) { lost.push({ x: xx, y: yy, t: cc.t }); g[yy][xx] = null; } });
    return { res: 'broke', x, y, part: c.t, lost, cockpit: c.t === 'cockpit' };
  }
  // a roll along the ship: middle lines come up more often (two dice, like a board game)
  function rollLine(r, n) { const a = r() * n, b = r() * n; return Math.min(n - 1, Math.floor((a + b) / 2)); }
  function rollShot(r, kind, fromTopBias = 0.6) {
    const top = r() < fromTopBias, from = top ? 'top' : r() < 0.5 ? 'left' : 'right';
    return { from, line: top ? rollLine(r, GW) : rollLine(r, GH), kind };
  }

  // ---------------------------------------------------------------- voyages
  const EVENTS = {
    meteors: { name: 'Meteor shower', icon: 'meteor', desc: 'Small rocks. Shields stop them.' },
    belt: { name: 'Asteroid belt', icon: 'rock', desc: 'Big rocks. Cannons shoot down the ones in their column.' },
    planet: { name: 'Market planet', icon: 'planet', desc: 'Load crates to sell when you arrive.' },
    pirates: { name: 'Pirates', icon: 'skull', desc: 'Beat their power with cannons for a bounty, or take fire.' },
    smugglers: { name: 'Smugglers', icon: 'mask', desc: 'Beat them or they steal your 2 best crates.' },
    derelict: { name: 'Derelict ship', icon: 'wreck', desc: 'Send crew aboard to strip it for credits. One stays behind.' },
    open: { name: 'Open space', icon: 'stars', desc: 'Clear flying. Each engine earns a speed bonus.' },
  };
  const unlockedEvents = (s) => ['meteors', 'planet', 'open', ...(s >= 2 ? ['pirates'] : []), ...(s >= 3 ? ['belt'] : []), ...(s >= 5 ? ['derelict'] : []), ...(s >= 6 ? ['smugglers'] : [])];
  const legs = (s) => 4 + Math.min(4, Math.floor((s + 1) / 3));
  function makeEvent(kind, s, r) {
    const e = { kind };
    if (kind === 'meteors') { const n = 3 + Math.floor(s * 0.6) + Math.floor(r() * 2); e.shots = Array.from({ length: n }, () => rollShot(r, 'small', 0.55)); if (s >= 4) for (let i = 0; i < Math.floor((s - 2) / 3); i++) e.shots.push(rollShot(r, 'big', 1)); }
    if (kind === 'belt') { const n = 1 + Math.floor(s * 0.35) + Math.floor(r() * 2); e.shots = Array.from({ length: n }, () => rollShot(r, 'big', 1)); for (let i = 0; i < 2; i++) e.shots.push(rollShot(r, 'small', 0.5)); }
    if (kind === 'planet') { e.crates = Array.from({ length: 2 + Math.floor(r() * 3) + Math.floor(s / 3) }, () => Math.round((5 + 1.6 * s) * (0.7 + r() * 0.7))).sort((a, b) => b - a); }
    if (kind === 'pirates' || kind === 'smugglers') {
      e.power = Math.max(1, Math.round((kind === 'pirates' ? 0.55 : 0.45) * s + 0.4 + r() * 1.5));
      e.reward = Math.round((kind === 'pirates' ? 18 : 12) + (kind === 'pirates' ? 8 : 6) * s);
      e.outrun = kind === 'pirates' && s >= 3 ? e.power + 1 : 0;   // this much thrust slips away (no bounty, no fire)
      if (kind === 'pirates') { const n = 2 + Math.floor(s / 3); e.shots = Array.from({ length: n }, (_, i) => rollShot(r, i < Math.floor(s / 4) ? 'heavy' : 'laser', 0.3)); }
    }
    if (kind === 'derelict') { e.need = 2 + Math.floor(r() * 2) + Math.floor(s / 5); e.reward = Math.round(30 + 11 * s * (0.8 + r() * 0.4)); }
    if (kind === 'open') { e.rate = 4 + Math.round(s * 1.6); }
    return e;
  }
  // a voyage is a row of forks: two choices each, then the arrival bonus
  function voyage(s, seed) {
    const r = seeded(seed), pool = unlockedEvents(s), forks = [];
    for (let i = 0; i < legs(s); i++) {
      let a = pick(r, pool), b = pick(r, pool), tries = 0;
      while (b === a && tries++ < 6) b = pick(r, pool);
      // the danger grows on later legs
      const k = s + i * 0.25;
      forks.push([makeEvent(a, k, r), makeEvent(b, k, r)]);
    }
    return { s, forks, bonus: arrivalBonus(s), seed };
  }
  const arrivalBonus = (s) => 20 + 9 * s;
  // a sector's contract: earn the quota on one voyage to clear it. more earns stars.
  const starGoals = (s) => { const q = Math.round(35 + 30 * s + 1.6 * s * s); return [q, Math.round(q * 1.45), Math.round(q * 1.95)]; };

  // the run state while flying
  function startRun(g, s, seed) {
    const st = stats(g);
    return { s, ship: cloneShip(g), v: voyage(s, seed), leg: 0, crates: [], crew: st.crew, earned: 0, log: [], dead: false, done: false, lostParts: [], fired: 0 };
  }
  function holdOf(run) { return stats(run.ship).hold; }
  function trimCrates(run) { const cap = holdOf(run); const lost = run.crates.length > cap ? run.crates.splice(cap) : []; return lost; }
  // apply one chosen event. returns ops for the screen to animate, in order.
  function play(run, e, r) {
    const ops = [];
    const fire = (shots) => {
      for (const sh of shots) {
        if (run.dead) break;
        const h = resolveShot(run.ship, sh);
        const op = { t: 'shot', shot: sh, ...h };
        if (h.res === 'broke') { run.lostParts.push({ t: h.part }, ...h.lost); op.cratesLost = trimCrates(run); if (run.crew > stats(run.ship).crew) run.crew = stats(run.ship).crew; }
        ops.push(op);
        if (h.cockpit) { run.dead = true; ops.push({ t: 'wreck' }); }
      }
    };
    const st = stats(run.ship);
    switch (e.kind) {
      case 'meteors': case 'belt': fire(e.shots); break;
      case 'planet': {
        const room = st.hold - run.crates.length, take = e.crates.slice(0, Math.max(0, room));
        run.crates.push(...take); run.crates.sort((a, b) => b - a);
        ops.push({ t: 'load', crates: take, left: e.crates.length - take.length });
        break;
      }
      case 'pirates': case 'smugglers': {
        if (e.outrun && st.thrust >= e.outrun) { ops.push({ t: 'outrun', thrust: st.thrust, need: e.outrun }); break; }
        const out = st.fire > e.power ? 'win' : st.fire === e.power ? 'draw' : 'lose';
        ops.push({ t: 'fight', fire: st.fire, power: e.power, out });
        if (out === 'win') { run.earned += e.reward; ops.push({ t: 'gain', n: e.reward, why: 'Bounty' }); }
        if (out === 'lose') {
          if (e.kind === 'pirates') fire(e.shots);
          else { const gone = run.crates.splice(0, 2); ops.push({ t: 'steal', crates: gone }); }
        }
        break;
      }
      case 'derelict': {
        if (run.crew >= e.need) { run.crew--; run.earned += e.reward; ops.push({ t: 'salvage', ok: true, need: e.need, crew: run.crew }); ops.push({ t: 'gain', n: e.reward, why: 'Salvage' }); }
        else ops.push({ t: 'salvage', ok: false, need: e.need, crew: run.crew });
        break;
      }
      case 'open': { const n = st.thrust * e.rate; if (n) { run.earned += n; ops.push({ t: 'gain', n, why: `Speed bonus (${st.thrust} × ${e.rate})` }); } else ops.push({ t: 'idle' }); break; }
    }
    run.leg++;
    if (!run.dead && run.leg >= run.v.forks.length) run.done = true;
    return ops;
  }
  // landing: crates sell, the arrival bonus pays (only if you went all the way)
  function settle(run, full) {
    if (run.dead) return { total: 0, crates: 0, bonus: 0, earned: 0, cleared: false };
    const crates = run.crates.reduce((a, b) => a + b, 0), bonus = full ? run.v.bonus : 0;
    const total = run.earned + crates + bonus;
    const goals = starGoals(run.s), stars = full ? (total >= goals[2] ? 3 : total >= goals[1] ? 2 : total >= goals[0] ? 1 : 0) : 0;
    return { total, crates, bonus, earned: run.earned, cleared: stars > 0, stars, goals };
  }
  // fix dents at the dock (broken parts stay gone)
  function repair(g) { each(g, (c) => { c.hp = PARTS[c.t].hp; }); return g; }

  const Core = { GW, GH, CX, CY, PARTS, SHOP, SECTORS, SECTOR_NAMES, EVENTS, seeded, newShip, cloneShip, each, count, at, placeProblem, removeProblem, attached, stats, shielded,
    resolveShot, rollShot, voyage, legs, arrivalBonus, starGoals, startRun, play, settle, repair, unlockedEvents, countAll };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.HaulerCore = Core;
})(typeof window !== 'undefined' ? window : this);
