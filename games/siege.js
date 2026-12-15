// Neon Siege: a lane tower defense. Enemies walk the glowing path; every one you defeat pays
// cash (the only income), and every one that gets through costs health. Hold 40 waves.
'use strict';
Arcade.enter('siege');
const $ = (id) => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const COLS = 12, LAST_WAVE = 40, START_LIVES = 100;
const SAVE_KEY = 'siege-run-v2', SEEN_KEY = 'siege-seen-v1';
const PATH_W = 1.15;

// ---------------------------------------------------------------- the map
// Every run gets a fresh map that fills the screen: a winding lane from a portal to your core,
// rubble you can clear, and landmarks you can tap. `top`/`bot` are the rows the HUD leaves free.
const rnd = (a, b) => a + Math.random() * (b - a);
function genLane(top, bot) {
  const y0 = top + 0.9, y1 = bot - 0.9, h = y1 - y0;
  for (let tries = 0; tries < 40; tries++) {
    const pts = [];
    if (Math.random() < 0.55) {
      // rows: back and forth across the screen
      const k = Math.max(3, Math.min(5, Math.floor(h / 3.6) + 1)), gap = h / (k - 1), diag = Math.random() < 0.35;
      const ys = Array.from({ length: k }, (_, i) => y0 + i * gap + (i && i < k - 1 ? rnd(-0.4, 0.4) : 0));
      if (Math.random() < 0.35) ys.reverse();
      let left = Math.random() < 0.5, x = left ? 0.6 : COLS - 0.6;
      pts.push([x, ys[0]]);
      for (let i = 0; i < k; i++) {
        const last = i === k - 1;
        x = left ? (last ? COLS - 0.6 : rnd(8.4, 10.8)) : (last ? 0.6 : rnd(1.2, 3.6));
        pts.push([x, ys[i]]);
        if (!last) { if (diag) x += left ? -1.6 : 1.6; pts.push([x, ys[i + 1]]); }
        left = !left;
      }
    } else {
      // columns: up and down the screen
      const k = h > 13 ? 3 : 4, xs = k === 3 ? [2, 6, 10] : [1.6, 4.5, 7.5, 10.4];
      const flip = Math.random() < 0.5, down0 = Math.random() < 0.6;
      let down = down0;
      for (let i = 0; i < k; i++) {
        const x = xs[i] + rnd(-0.3, 0.3), far = down ? y1 - (i < k - 1 ? rnd(0, 2) : 0) : y0 + (i < k - 1 ? rnd(0, 2) : 0);
        const near = i === 0 ? (down ? y0 : y1) : pts[pts.length - 1][1];
        pts.push([x, near], [x, far]);
        down = !down;
      }
      if (flip) for (const p of pts) p[0] = COLS - p[0];
    }
    const len = buildPath(pts).len;
    if (len > 46 && len < 66) return pts.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  }
  return [[0.6, y0], [COLS - 0.6, y0], [COLS - 0.6, (y0 + y1) / 2], [0.6, (y0 + y1) / 2], [0.6, y1], [COLS - 0.6, y1]];
}
// Landmarks: neutral buildings on the map. Tap one when it glows to use it.
const LANDMARKS = {
  cryo: { name: 'Cryo Vent', col: '#9be7ff', cd: 30, range: 3, desc: 'Freezes enemies within 3 tiles for 2.5s.' },
  strike: { name: 'Strike Beacon', col: '#ff8a3d', cd: 40, desc: 'Three big blasts on the enemies nearest your core.' },
  pylon: { name: 'Overcharge Pylon', col: '#f0ff5a', cd: 45, range: 3.2, desc: 'Towers within 3 tiles fire 2x faster for 8s.' },
  storm: { name: 'Storm Spire', col: '#c58bff', cd: 35, desc: 'Lightning hits 12 enemies anywhere.' },
  idol: { name: 'Gold Idol', col: '#ffd23f', cd: 60, desc: 'Double cash from kills for 10s.' },
  medbay: { name: 'Med Bay', col: '#3dffa8', waves: 4, desc: '+10 health. Recharges every 4 waves.' },
};
const ROCK_COST = 60;
const LANDMARKS_ON = false;   // landmarks are switched off for now: maps get none, and old saves drop theirs
function genMap(top, bot, rows) {
  const pts = genLane(top, bot), p = buildPath(pts);
  const pathDist = (x, y) => Math.min(...p.segs.map((s) => segDist(x, y, s)));
  const things = [];
  const spot = (minP, maxP, gap) => {
    for (let i = 0; i < 300; i++) {
      const x = rnd(0.9, COLS - 0.9), y = rnd(top + 0.9, bot - 0.9), d = pathDist(x, y);
      if (d < minP || d > maxP) continue;
      if (Math.hypot(x - pts[0][0], y - pts[0][1]) < 2 || Math.hypot(x - pts[pts.length - 1][0], y - pts[pts.length - 1][1]) < 2) continue;
      if (things.some((t) => Math.hypot(t.x - x, t.y - y) < gap + t.r)) continue;
      return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
    }
    return null;
  };
  const kinds = LANDMARKS_ON ? Object.keys(LANDMARKS).sort(() => Math.random() - 0.5).slice(0, 3) : [];
  const landmarks = [];
  for (const kind of kinds) { const s = spot(PATH_W / 2 + 0.75, 2.6, 2.2); if (s) { const l = { kind, x: s.x, y: s.y, r: 0.62, cd: 0 }; landmarks.push(l); things.push(l); } }
  const rocks = [];
  const nRocks = 6 + Math.floor(Math.random() * 4);
  for (let i = 0; i < nRocks; i++) { const s = spot(PATH_W / 2 + 0.55, 99, 0.9); if (s) { const r = { x: s.x, y: s.y, r: rnd(0.42, 0.58), seed: Math.floor(Math.random() * 1000) }; rocks.push(r); things.push(r); } }
  return { pts, rows, top, bot, landmarks, rocks };
}
function buildPath(pts) {
  const segs = []; let L = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], len = Math.hypot(bx - ax, by - ay);
    segs.push({ ax, ay, bx, by, len, start: L }); L += len;
  }
  return { pts, segs, len: L };
}
function pointAt(p, d) {
  d = Math.max(0, Math.min(p.len, d));
  for (const s of p.segs) {
    if (d <= s.start + s.len) { const f = (d - s.start) / s.len; return { x: s.ax + (s.bx - s.ax) * f, y: s.ay + (s.by - s.ay) * f, a: Math.atan2(s.by - s.ay, s.bx - s.ax) }; }
  }
  const s = p.segs[p.segs.length - 1]; return { x: s.bx, y: s.by, a: 0 };
}
function segDist(x, y, s) {
  const dx = s.bx - s.ax, dy = s.by - s.ay, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / (s.len * s.len)));
  return Math.hypot(x - s.ax - dx * t, y - s.ay - dy * t);
}

// ---------------------------------------------------------------- towers
// Each tower has two upgrade paths of 3 tiers. You can buy up to 4 tiers in total (3+1 or 2+2).
const TOWERS = {
  bolt: { name: 'Bolt Tower', cost: 170, col: '#7dffb0', role: 'Fast · single target',
    base: { dmg: 3, rate: 2.2, range: 3.2, pierce: 1, multi: 1, air: true },
    paths: [
      [{ n: 'Double Shot', c: 160, d: '2 bolts', m: (s) => { s.multi = 2; } },
        { n: 'Piercing Bolts', c: 320, d: 'Pierce 3', m: (s) => { s.pierce = 3; } },
        { n: 'Bolt Storm', c: 1300, d: '5 bolts, +40% speed', m: (s) => { s.multi = 5; s.rate *= 1.4; } }],
      [{ n: 'Long Bow', c: 140, d: '+30% range', m: (s) => { s.range *= 1.3; } },
        { n: 'Keen Eyes', c: 300, d: 'See Phantoms, +2 dmg', m: (s) => { s.camo = true; s.dmg += 2; } },
        { n: 'Marksman', c: 1100, d: '+6 dmg, armor pierce 4', m: (s) => { s.dmg += 6; s.ap = 4; } }]] },
  cannon: { name: 'Cannon', cost: 320, col: '#ffd23f', role: 'Splash · ground only',
    base: { dmg: 6, rate: 0.9, range: 3.0, splash: 0.9, ground: true },
    paths: [
      [{ n: 'Heavy Shells', c: 250, d: '+4 dmg, bigger blast', m: (s) => { s.dmg += 4; s.splash = 1.2; } },
        { n: 'Shrapnel', c: 450, d: 'Armor pierce 4', m: (s) => { s.ap = 4; } },
        { n: 'Cluster Bombs', c: 1600, d: '+4 bomblets', m: (s) => { s.cluster = 4; s.dmg += 4; } }],
      [{ n: 'Fast Loader', c: 260, d: '+40% speed', m: (s) => { s.rate *= 1.4; } },
        { n: 'Twin Barrel', c: 500, d: '+50% speed', m: (s) => { s.rate *= 1.5; } },
        { n: 'Concussion', c: 1400, d: 'Stun 0.5s', m: (s) => { s.stun = 0.5; s.dmg += 3; } }]] },
  frost: { name: 'Frost Tower', cost: 280, col: '#9be7ff', role: 'Slows everything near',
    base: { dmg: 1, rate: 1, range: 2.3, slow: 0.4, slowDur: 1.5, air: true },
    paths: [
      [{ n: 'Deep Cold', c: 220, d: 'Slow 55%', m: (s) => { s.slow = 0.55; } },
        { n: 'Ice Shards', c: 400, d: '4 dmg a pulse', m: (s) => { s.dmg = 4; } },
        { n: 'Flash Freeze', c: 1500, d: 'Every 3rd pulse freezes', m: (s) => { s.freeze = 1.2; s.dmg = 6; } }],
      [{ n: 'Wide Chill', c: 200, d: '+30% range', m: (s) => { s.range *= 1.3; } },
        { n: 'Brittle', c: 450, d: 'Chilled take +25% dmg', m: (s) => { s.brittle = true; } },
        { n: 'Blizzard', c: 1200, d: 'See Phantoms, +30% range', m: (s) => { s.camo = true; s.range *= 1.3; s.rate *= 1.5; } }]] },
  mortar: { name: 'Mortar', cost: 480, col: '#ff8a3d', role: 'Long range splash',
    base: { dmg: 10, rate: 0.45, range: 6, splash: 1.4, ground: true, minRange: 1.2 },
    paths: [
      [{ n: 'Big Shells', c: 350, d: '+8 dmg, bigger blast', m: (s) => { s.dmg += 8; s.splash = 1.8; } },
        { n: 'Napalm', c: 550, d: 'Burn 5/s', m: (s) => { s.burn = 5; s.burnDur = 3; } },
        { n: 'Bombard', c: 1900, d: '2x dmg', m: (s) => { s.dmg *= 2; } }],
      [{ n: 'Quick Crew', c: 300, d: '+40% speed', m: (s) => { s.rate *= 1.4; } },
        { n: 'Shell Rain', c: 700, d: '3 shells', m: (s) => { s.multi = 3; } },
        { n: 'Artillery Grid', c: 1500, d: 'Whole map, +30% speed', m: (s) => { s.range = 99; s.rate *= 1.3; } }]] },
  tesla: { name: 'Tesla Coil', cost: 450, col: '#c58bff', role: 'Chains between enemies',
    base: { dmg: 4, rate: 0.9, range: 2.8, chain: 3, ap: 2, air: true },
    paths: [
      [{ n: 'More Arcs', c: 300, d: '5 jumps', m: (s) => { s.chain = 5; } },
        { n: 'Overcharge', c: 550, d: '+5 dmg', m: (s) => { s.dmg += 5; } },
        { n: 'Storm Core', c: 1700, d: '10 jumps', m: (s) => { s.chain = 10; s.dmg += 3; } }],
      [{ n: 'Stun Arc', c: 350, d: 'Stun 0.3s', m: (s) => { s.stun = 0.3; } },
        { n: 'Capacitor', c: 500, d: '+50% speed', m: (s) => { s.rate *= 1.5; } },
        { n: 'Thunderhead', c: 1300, d: 'See Phantoms, +40% range', m: (s) => { s.camo = true; s.range *= 1.4; } }]] },
  sniper: { name: 'Sniper Tower', cost: 400, col: '#7dd3ff', role: 'Hits anywhere',
    base: { dmg: 14, rate: 0.5, range: 99, camo: true, air: true, ap: 2 },
    paths: [
      [{ n: 'Full Metal', c: 350, d: '+12 dmg, armor pierce 6', m: (s) => { s.dmg += 12; s.ap = 6; } },
        { n: 'Deadly Aim', c: 700, d: '+80% dmg', m: (s) => { s.dmg *= 1.8; } },
        { n: 'Railgun', c: 2200, d: '3x dmg to bosses', m: (s) => { s.boss = 3; s.dmg *= 1.3; } }],
      [{ n: 'Fast Action', c: 300, d: '+50% speed', m: (s) => { s.rate *= 1.5; } },
        { n: 'Semi-Auto', c: 650, d: '+60% speed', m: (s) => { s.rate *= 1.6; } },
        { n: 'Spotter', c: 1000, d: 'Nearby towers see Phantoms', m: (s) => { s.spot = 3; s.rate *= 1.3; } }]] },
  flamer: { name: 'Flamethrower', cost: 380, col: '#ff6b3d', role: 'Fire cone · ignores armor',
    base: { dmg: 9, rate: 1, range: 2.0, cone: 0.7, burn: 2, burnDur: 2, ground: true },
    paths: [
      [{ n: 'Hotter Fuel', c: 300, d: '+7 dmg/s', m: (s) => { s.dmg += 7; } },
        { n: 'Inferno', c: 600, d: 'Burn 7/s', m: (s) => { s.burn = 7; } },
        { n: 'Dragon', c: 1700, d: '+40% range, +50% dmg', m: (s) => { s.range *= 1.4; s.dmg *= 1.5; } }],
      [{ n: 'Wide Nozzle', c: 250, d: 'Wider cone', m: (s) => { s.cone = 1.2; } },
        { n: 'Long Burn', c: 400, d: 'Burn lasts 4s', m: (s) => { s.burnDur = 4; } },
        { n: 'Sky Flames', c: 1100, d: 'Hits drones', m: (s) => { s.ground = false; s.air = true; s.dmg += 4; } }]] },
  laser: { name: 'Laser Turret', cost: 700, col: '#ff5fa2', role: 'Beam that heats up',
    base: { dmg: 6, rate: 1, range: 3.4, ramp: 3, rampTime: 2, beams: 1, air: true },
    paths: [
      [{ n: 'Focus Lens', c: 450, d: 'Heats to 5x', m: (s) => { s.ramp = 5; } },
        { n: 'Prism', c: 900, d: '2 beams', m: (s) => { s.beams = 2; } },
        { n: 'Death Ray', c: 2400, d: '2x dmg', m: (s) => { s.dmg *= 2; } }],
      [{ n: 'Long Lens', c: 350, d: '+30% range', m: (s) => { s.range *= 1.3; } },
        { n: 'Target AI', c: 500, d: 'See Phantoms', m: (s) => { s.camo = true; } },
        { n: 'Overdrive', c: 1500, d: '+50% dmg, heats 2x faster', m: (s) => { s.dmg *= 1.5; s.rampTime = 1; } }]] },
  rocket: { name: 'Rocket Tower', cost: 520, col: '#ff4fd8', role: 'Homing · anti-air',
    base: { dmg: 7, rate: 0.8, range: 4, splash: 0.7, multi: 1, air: true, airMul: 2 },
    paths: [
      [{ n: 'Twin Pods', c: 350, d: '2 rockets', m: (s) => { s.multi = 2; } },
        { n: 'Swarm', c: 750, d: '4 rockets', m: (s) => { s.multi = 4; } },
        { n: 'Hellfire', c: 1800, d: '+10 dmg', m: (s) => { s.dmg += 10; } }],
      [{ n: 'Warheads', c: 300, d: '+4 dmg, bigger blast', m: (s) => { s.dmg += 4; s.splash = 1.1; } },
        { n: 'Seekers', c: 500, d: 'See Phantoms, +25% range', m: (s) => { s.camo = true; s.range *= 1.25; } },
        { n: 'Bunker Buster', c: 1500, d: '3x dmg to bosses', m: (s) => { s.boss = 3; s.ap = 6; } }]] },
  mines: { name: 'Mine Layer', cost: 350, col: '#f5ff6b', role: 'Mines on the lane',
    base: { dmg: 18, rate: 0.5, range: 2.6, splash: 1, maxMines: 6, ground: true },
    paths: [
      [{ n: 'Bigger Blasts', c: 300, d: '+15 dmg, bigger blast', m: (s) => { s.dmg += 15; s.splash = 1.3; } },
        { n: 'Cluster Mines', c: 600, d: '+3 bomblets', m: (s) => { s.cluster = 3; } },
        { n: 'Nuke Mine', c: 1800, d: '2.5x dmg', m: (s) => { s.dmg *= 2.5; } }],
      [{ n: 'Faster Laying', c: 250, d: '+60% speed', m: (s) => { s.rate *= 1.6; } },
        { n: 'Stockpile', c: 400, d: '12 mines', m: (s) => { s.maxMines = 12; } },
        { n: 'Sticky Goo', c: 900, d: 'Blasts slow 50%', m: (s) => { s.slow = 0.5; s.slowDur = 2; s.rate *= 1.3; } }]] },
  amp: { name: 'Amplifier', cost: 600, col: '#f0ff5a', role: 'Buffs nearby towers',
    base: { range: 2.6, buffDmg: 0.2, buffRate: 0, support: true },
    paths: [
      [{ n: 'Overclock', c: 500, d: '+20% speed in field', m: (s) => { s.buffRate = 0.2; } },
        { n: 'Power Grid', c: 900, d: '+35% dmg in field', m: (s) => { s.buffDmg = 0.35; } },
        { n: 'Supercharge', c: 2500, d: '+50% dmg, +35% speed', m: (s) => { s.buffDmg = 0.5; s.buffRate = 0.35; } }],
      [{ n: 'Wide Field', c: 350, d: '+40% field', m: (s) => { s.range *= 1.4; } },
        { n: 'Optics', c: 600, d: '+15% range in field', m: (s) => { s.buffRange = 0.15; } },
        { n: 'Radar Link', c: 1200, d: 'Field sees Phantoms', m: (s) => { s.buffCamo = true; } }]] },
  bounty: { name: 'Bounty Beacon', cost: 650, col: '#ffb13d', role: 'Bonus cash nearby',
    base: { range: 3, bonus: 0.3, support: true },
    paths: [
      [{ n: 'Fat Bounty', c: 500, d: '+50% cash', m: (s) => { s.bonus = 0.5; } },
        { n: 'Big Bounty', c: 900, d: '+80% cash', m: (s) => { s.bonus = 0.8; } },
        { n: 'Jackpot', c: 2200, d: '+120% cash', m: (s) => { s.bonus = 1.2; } }],
      [{ n: 'Wide Beam', c: 300, d: '+40% field', m: (s) => { s.range *= 1.4; } },
        { n: 'Reveal', c: 550, d: 'Reveals Phantoms', m: (s) => { s.reveal = true; } },
        { n: 'Mark for Death', c: 1300, d: '+15% dmg taken', m: (s) => { s.mark = 0.15; } }]] },
  needle: { name: 'Needle', cost: 90, col: '#e8ecff', role: 'Cheap · quick darts',
    base: { dmg: 1.5, rate: 2.6, range: 2.4, pierce: 1, multi: 1, air: true },
    paths: [
      [{ n: 'Sharp Tips', c: 90, d: '+1 dmg', m: (s) => { s.dmg += 1; } },
        { n: 'Twin Darts', c: 200, d: '2 darts', m: (s) => { s.multi = 2; } },
        { n: 'Dart Fan', c: 800, d: '4 darts, pierce 2', m: (s) => { s.multi = 4; s.pierce = 2; } }],
      [{ n: 'Quick Hands', c: 80, d: '+30% speed', m: (s) => { s.rate *= 1.3; } },
        { n: 'Hawk Eye', c: 220, d: 'See Phantoms, +20% range', m: (s) => { s.camo = true; s.range *= 1.2; } },
        { n: 'Venom Tips', c: 700, d: 'Poison 4/s', m: (s) => { s.burn = 4; s.burnDur = 3; } }]] },
  venom: { name: 'Venom Spitter', short: 'Venom', cost: 260, col: '#9dff3d', role: 'Poison · ignores armor',
    base: { dmg: 2, rate: 0.8, range: 2.8, splash: 0.7, burn: 4, burnDur: 4, ground: true },
    paths: [
      [{ n: 'Potent', c: 220, d: 'Poison 8/s', m: (s) => { s.burn = 8; } },
        { n: 'Corrosion', c: 450, d: 'Poisoned take +25% dmg', m: (s) => { s.brittle = true; } },
        { n: 'Plague', c: 1400, d: 'Poison 18/s, bigger splash', m: (s) => { s.burn = 18; s.splash = 1.3; } }],
      [{ n: 'Rapid Spit', c: 200, d: '+40% speed', m: (s) => { s.rate *= 1.4; } },
        { n: 'Long Spit', c: 300, d: '+30% range', m: (s) => { s.range *= 1.3; } },
        { n: 'Acid Rain', c: 1100, d: '3 globs at once', m: (s) => { s.multi = 3; } }]] },
  grav: { name: 'Gravity Well', short: 'Gravity', cost: 1100, col: '#5a7dff', role: 'Drags enemies back',
    base: { dmg: 3, rate: 0.35, range: 2.4, push: 1.2, ground: true },
    paths: [
      [{ n: 'Deep Well', c: 800, d: 'Drag back further', m: (s) => { s.push = 2; } },
        { n: 'Crush', c: 1000, d: '+20 dmg a pulse', m: (s) => { s.dmg += 20; } },
        { n: 'Singularity', c: 2600, d: 'Huge drag, stuns', m: (s) => { s.push = 3.4; s.stun = 0.6; } }],
      [{ n: 'Quick Pulse', c: 700, d: '+40% speed', m: (s) => { s.rate *= 1.4; } },
        { n: 'Wide Well', c: 600, d: '+30% range', m: (s) => { s.range *= 1.3; } },
        { n: 'Event Horizon', c: 1800, d: 'Pulls drones too', m: (s) => { s.air = true; s.ground = undefined; s.range *= 1.2; } }]] },
  ion: { name: 'Ion Cannon', cost: 1500, col: '#3dffd8', role: 'Giant beam through a line',
    base: { dmg: 60, rate: 0.3, range: 5, ap: 8, air: true },
    paths: [
      [{ n: 'Overcharge', c: 1200, d: '+60 dmg', m: (s) => { s.dmg += 60; } },
        { n: 'Wide Beam', c: 1400, d: 'Thicker beam', m: (s) => { s.width = 0.8; } },
        { n: 'Annihilator', c: 4000, d: '3x dmg to bosses', m: (s) => { s.boss = 3; s.dmg *= 1.5; } }],
      [{ n: 'Long Barrel', c: 900, d: '+40% range', m: (s) => { s.range *= 1.4; } },
        { n: 'Targeting', c: 900, d: 'See Phantoms', m: (s) => { s.camo = true; } },
        { n: 'Rapid Cycle', c: 3000, d: '+80% speed', m: (s) => { s.rate *= 1.8; } }]] },
};
const TOWER_DESC = {
  needle: 'Cheap darts. Good for your first few waves.',
  bolt: 'Fires fast bolts at one enemy. Hits drones.',
  venom: 'Spits poison that eats through armor over time.',
  frost: 'Pulses cold that slows everything around it.',
  cannon: 'Shells that blow up groups on the ground.',
  mines: 'Drops mines on the lane that blast what steps on them.',
  flamer: 'Short-range fire cone. Burns through armor.',
  sniper: 'Hits anywhere on the map, and sees Phantoms.',
  tesla: 'Zaps one enemy, then arcs to the ones nearby.',
  mortar: 'Lobs big shells far away. Can\'t hit close.',
  rocket: 'Homing rockets. Double damage to drones.',
  amp: 'Doesn\'t shoot. Towers in its field hit harder.',
  bounty: 'Doesn\'t shoot. Kills in its field pay more.',
  laser: 'A beam that heats up the longer it holds on.',
  grav: 'Pulses that drag enemies back along the lane.',
  ion: 'A giant beam that hits everything in a line.',
};
const TOWER_ORDER = Object.keys(TOWERS).sort((a, b) => TOWERS[a].cost - TOWERS[b].cost);
const TOWER_R = 0.52;
// veterans: towers rank up as they rack up kills
const VET = [0, 20, 60, 150, 400];
const VET_NAMES = ['Rookie', 'Veteran', 'Elite', 'Ace', 'Legend'];
const vetRank = (k) => { let r = 0; while (r < VET.length - 1 && k >= VET[r + 1]) r++; return r; };
function towerStats(t) {
  const d = TOWERS[t.type], s = Object.assign({}, d.base);
  for (let i = 0; i < t.a; i++) d.paths[0][i].m(s);
  for (let i = 0; i < t.b; i++) d.paths[1][i].m(s);
  const r = vetRank(t.kills || 0);
  if (r && !s.support) {
    s.dmg *= 1 + 0.12 * r; s.rate *= 1 + 0.06 * r; if (s.range < 50) s.range *= 1 + 0.04 * r;
    if (s.burn) s.burn *= 1 + 0.12 * r;
  }
  return s;
}

// ---------------------------------------------------------------- enemies
const ENEMIES = {
  grunt: { name: 'Grunt', hp: 12, speed: 1.1, dmg: 1, cash: 4, r: 0.3, col: '#ff3b5c', shape: 'circle', first: 1, desc: 'Plain and steady.' },
  runner: { name: 'Runner', hp: 8, speed: 2.0, dmg: 1, cash: 4, r: 0.25, col: '#ffd23f', shape: 'tri', first: 3, desc: 'Fast and fragile.' },
  swarm: { name: 'Swarmling', hp: 4, speed: 1.6, dmg: 1, cash: 1, r: 0.17, col: '#ff9de0', shape: 'circle', first: 5, pack: 6, desc: 'Comes in big packs. Splash damage shreds them.' },
  brute: { name: 'Brute', hp: 60, speed: 0.65, dmg: 4, cash: 10, r: 0.44, col: '#ff6b3d', shape: 'square', first: 7, desc: 'Slow and tough. Costs 4 health if it gets through.' },
  drone: { name: 'Drone', hp: 20, speed: 1.5, dmg: 2, cash: 6, r: 0.3, col: '#7dd3ff', shape: 'drone', air: true, first: 9, desc: 'Flies. Cannon, Mortar, Flamethrower and mines can\'t hit it.' },
  armored: { name: 'Armored', hp: 40, armor: 4, speed: 0.8, dmg: 3, cash: 9, r: 0.4, col: '#b8b8d8', shape: 'hex', first: 12, desc: 'Armor takes 4 off every hit. Fire and lasers ignore it; big hits and armor piercing work best.' },
  phantom: { name: 'Phantom', hp: 18, camo: true, speed: 1.4, dmg: 2, cash: 6, r: 0.3, col: '#b8c0ff', shape: 'ghost', first: 14, desc: 'Hidden. Only towers that see Phantoms can target it (Sniper, upgrades, Reveal, Radar Link). Mines still hit it.' },
  medic: { name: 'Medic', hp: 30, heal: 0.06, speed: 0.95, dmg: 2, cash: 8, r: 0.32, col: '#3dffa8', shape: 'plus', first: 16, desc: 'Heals enemies around it every second. Take it out first.' },
  splitter: { name: 'Splitter', hp: 30, split: 3, speed: 1.0, dmg: 2, cash: 6, r: 0.36, col: '#c58bff', shape: 'diamond', first: 18, desc: 'Bursts into 3 Runners when defeated.' },
  warden: { name: 'Warden', hp: 50, shield: 60, speed: 0.8, dmg: 4, cash: 12, r: 0.42, col: '#6bb8ff', shape: 'shield', first: 22, desc: 'A shield soaks up 60 damage before its health takes any.' },
  blinker: { name: 'Blinker', hp: 24, blink: 2.2, speed: 1.1, dmg: 2, cash: 7, r: 0.3, col: '#ff4fd8', shape: 'star', first: 25, desc: 'Teleports ahead every few seconds. Slow it down.' },
  gold: { name: 'Gilded Bug', hp: 26, speed: 2.3, dmg: 0, cash: 45, r: 0.27, col: '#ffd23f', shape: 'bug', special: true, first: 5, desc: 'Turns up now and then. Harmless and fast, but pays a fortune if you catch it.' },
  titan: { name: 'Titan', hp: 800, speed: 0.45, dmg: 30, cash: 150, r: 0.75, col: '#ff3b5c', shape: 'boss', boss: true, spawn: 'grunt', first: 10, desc: 'Boss. Drops Grunts as it walks. Costs 30 health if it gets through.' },
  behemoth: { name: 'Behemoth', hp: 4200, armor: 8, speed: 0.4, dmg: 50, cash: 300, r: 0.85, col: '#b8b8d8', shape: 'boss', boss: true, first: 20, desc: 'Boss with 8 armor. Costs 50 health.' },
  overlord: { name: 'Overlord', hp: 16000, shield: 5000, armor: 5, speed: 0.33, dmg: 100, cash: 0, r: 1.0, col: '#c58bff', shape: 'boss', boss: true, spawn: 'mixed', first: 40, desc: 'The last boss. Shielded, armored, and launches Phantoms and Drones.' },
};
const START_CASH = 650, BEST_KEY = 'siege';
// one best score now that difficulty levels are gone: carry over the best of the old ones
if (!Arcade.best(BEST_KEY)) Arcade.best(BEST_KEY, Math.max(...['easy', 'normal', 'hard'].map((k) => Arcade.best('siege-' + k))) || null);
const hpScale = (w) => 1 + 0.05 * (w - 1) + 0.0026 * (w - 1) * (w - 1);
let CASH_MUL = 2.4;   // every enemy pays its listed cash times this

// ---------------------------------------------------------------- mods
// Team-wide buffs, like jokers: up to 5 at once. Buy them in the shop between waves or pick
// one from a pack (a free pack every 5 waves). They work on every tower, all the time.
const MOD_SLOTS = 5, PACK_COST = 250;
const RARITY = { c: { name: 'Common', col: '#8fd3ff', price: 200, w: 62 }, r: { name: 'Rare', col: '#ff5fd0', price: 380, w: 30 }, l: { name: 'Legendary', col: '#ffd23f', price: 650, w: 8 } };
const MODS = {
  overclock: { n: 'Overclock', r: 'c', ico: 'bolt', d: '+15% fire rate' },
  hollow: { n: 'Hollow Points', r: 'c', ico: 'target', d: '+20% damage' },
  lens: { n: 'Wide Lens', r: 'c', ico: 'eye', d: '+15% range' },
  tax: { n: 'Tax Man', r: 'c', ico: 'coin', d: '+20% kill cash' },
  breaker: { n: 'Armor Breaker', r: 'c', ico: 'crack', d: '+3 armor pierce' },
  bargain: { n: 'Bargain Bin', r: 'c', ico: 'tag', d: 'Towers cost 20% less' },
  patch: { n: 'Patch Kit', r: 'c', ico: 'heart', d: '+3 health each wave' },
  salvo: { n: 'Opening Salvo', r: 'c', ico: 'clock', d: '2x fire rate for 6s each wave' },
  scav: { n: 'Scavenger', r: 'c', ico: 'bug', d: 'More bugs and supply drones' },
  stand: { n: 'Last Stand', r: 'c', ico: 'shield', d: '+50% fire rate under 30 health' },
  interest: { n: 'Interest', r: 'r', ico: 'bank', d: '+5% of your cash each wave' },
  blueprint: { n: 'Blueprint', r: 'r', ico: 'wrench', d: 'Upgrades cost 20% less' },
  radar: { n: 'Radar Net', r: 'r', ico: 'radar', d: 'Every tower sees Phantoms' },
  giant: { n: 'Giant Slayer', r: 'r', ico: 'crown', d: '2x damage to bosses' },
  chill: { n: 'Permafrost', r: 'r', ico: 'snow', d: '+30% damage to slowed enemies' },
  chain: { n: 'Chain Reaction', r: 'r', ico: 'burst', d: 'Defeated enemies explode' },
  lone: { n: 'Lone Wolf', r: 'r', ico: 'lone', d: '+40% damage to towers on their own' },
  pack: { n: 'Pack Tactics', r: 'r', ico: 'pack', d: '+8% damage per nearby tower' },
  glass: { n: 'Glass Cannon', r: 'r', ico: 'gem', d: '+50% damage, costs 25 health' },
  execute: { n: 'Executioner', r: 'l', ico: 'skull', d: 'Finish off enemies under 12% health' },
  synergy: { n: 'Synergy', r: 'l', ico: 'hex', d: '+6% damage per tower type' },
  momentum: { n: 'Momentum', r: 'l', ico: 'trend', d: '+3% damage per wave held' },
  hoard: { n: 'Dragon Hoard', r: 'l', ico: 'gold', d: '+1% damage per $100 held' },
};
const MOD_ICONS = {
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/>',
  target: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" stroke-width="2.2"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>',
  coin: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 6.5v11M9 9.5h4.5a1.7 1.7 0 0 1 0 3.4h-3a1.7 1.7 0 0 0 0 3.4H15" fill="none" stroke="currentColor" stroke-width="2"/>',
  crack: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 5l-3 6 4 2-3 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="7.5" cy="8.5" r="1.8" fill="currentColor"/>',
  heart: '<path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="currentColor"/>',
  clock: '<circle cx="12" cy="13" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 8v5l3.5 2M9 2h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  bug: '<ellipse cx="12" cy="13" rx="5.5" ry="7" fill="currentColor"/><path d="M12 6v14M4 9l3 2M20 9l-3 2M3 15h3.5M21 15h-3.5M8 4l2 2.5M16 4l-2 2.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 7v13" stroke="#0b0b1a" stroke-width="1.4"/>',
  shield: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="currentColor"/><path d="M12 7v6M12 16v1" stroke="#0b0b1a" stroke-width="2.4" stroke-linecap="round"/>',
  bank: '<path d="M3 9l9-6 9 6zM5 11v7M9.5 11v7M14.5 11v7M19 11v7M3 21h18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
  wrench: '<path d="M15 3a5 5 0 0 0-4.6 6.9L3 17.3 6.7 21l7.4-7.4A5 5 0 0 0 21 9l-3 3-3-3 3-3a5 5 0 0 0-3-3z" fill="currentColor"/>',
  radar: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2" opacity=".6"/><path d="M12 12l6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="15.5" cy="15" r="1.6" fill="currentColor"/>',
  crown: '<path d="M3 18l1.5-10 5 4.5L12 5l2.5 7.5 5-4.5L21 18z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 21h18" stroke="currentColor" stroke-width="2.2"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  burst: '<path d="M12 2l2 6 6-3-3 6 6 2-6 2 3 6-6-3-2 6-2-6-6 3 3-6-6-2 6-2-3-6 6 3z" fill="currentColor"/>',
  lone: '<circle cx="12" cy="12" r="4" fill="currentColor"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/>',
  pack: '<circle cx="7" cy="8" r="3.4" fill="currentColor"/><circle cx="17" cy="8" r="3.4" fill="currentColor"/><circle cx="12" cy="17" r="3.4" fill="currentColor"/><path d="M7 8l10 0-5 9z" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M2 9h20M9 3l-1.5 6L12 21l4.5-12L15 3" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  skull: '<path d="M12 2a8 8 0 0 0-8 8c0 3 1.5 5 3 6v4h10v-4c1.5-1 3-3 3-6a8 8 0 0 0-8-8z" fill="currentColor"/><circle cx="8.8" cy="10.5" r="2" fill="#0b0b1a"/><circle cx="15.2" cy="10.5" r="2" fill="#0b0b1a"/><path d="M10 17v3M14 17v3" stroke="#0b0b1a" stroke-width="1.5"/>',
  hex: '<path d="M7 3.5h5l2.5 4.3-2.5 4.4H7L4.5 7.8z M12 12.2h5l2.5 4.3-2.5 4.3h-5l-2.5-4.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14.5 7.8h5" stroke="currentColor" stroke-width="2"/>',
  trend: '<path d="M3 18l6-6 4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 6h6v6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  gold: '<ellipse cx="12" cy="18" rx="8" ry="3" fill="currentColor"/><ellipse cx="12" cy="13" rx="8" ry="3" fill="currentColor" opacity=".8"/><ellipse cx="12" cy="8" rx="8" ry="3" fill="currentColor" opacity=".6"/>',
};
let MF = {};   // the owned mods, boiled down to numbers
const modCount = (id) => (S ? S.mods.filter((m) => m.id === id).length : 0);
function refreshMods() {
  const h = modCount;
  MF = { dmg: 1 + 0.2 * h('hollow') + 0.5 * h('glass'), rate: 1 + 0.15 * h('overclock'), range: 1 + 0.15 * h('lens'), cash: 1 + 0.2 * h('tax'),
    ap: 3 * h('breaker'), cost: h('bargain') ? 0.8 : 1, up: h('blueprint') ? 0.8 : 1 };
  for (const k of ['patch', 'salvo', 'scav', 'stand', 'interest', 'radar', 'giant', 'chill', 'chain', 'lone', 'pack', 'execute', 'synergy', 'momentum', 'hoard']) MF[k] = h(k) > 0;
  if (typeof updateModsBtn === 'function') updateModsBtn();
  shownCash = -1; hudDirty = true;
}
const round5 = (n) => Math.round(n / 5) * 5;
const towerCost = (k) => round5(TOWERS[k].cost * (MF.cost || 1));
const upCost = (c) => round5(c * (MF.up || 1));
const modPrice = (id) => RARITY[MODS[id].r].price;
const modSell = (id) => Math.round(modPrice(id) / 2);
const rerollCost = () => 50 + 30 * (S.stock ? S.stock.rerolls : 0);
// the live number behind a growing mod, for its card
function modNow(m) {
  if (m.id === 'momentum') return `Now +${3 * (m.n || 0)}%`;
  if (m.id === 'synergy') return `Now +${6 * towerTypes()}%`;
  if (m.id === 'hoard') return `Now +${Math.min(40, Math.floor(S.cash / 100))}%`;
  return '';
}
function towerTypes() { return new Set(S.towers.filter((t) => !TOWERS[t.type].base.support).map((t) => t.type)).size; }
function drawMods(ids, n, avoid = []) {
  const pool = Object.keys(MODS).filter((k) => !avoid.includes(k)), out = [];
  while (out.length < n && pool.length) {
    const w = pool.map((k) => RARITY[MODS[k].r].w), tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot, i = 0;
    while (r > w[i]) { r -= w[i]; i++; }
    out.push(pool.splice(Math.min(i, pool.length - 1), 1)[0]);
  }
  return out;
}
const ownedIds = () => S.mods.map((m) => m.id);
function rollStock(rerolls = 0) { return { offers: drawMods(null, 3, ownedIds()), pack: true, rerolls }; }
function gainMod(id) {
  S.mods.push({ id, n: 0 });
  if (id === 'glass') { const n = Math.min(25, S.lives - 1); if (n > 0) loseLives(n); }
  refreshMods(); save();
  Arcade.tone(660, 0.08, 'triangle', 0.12); Arcade.tone(990, 0.1, 'triangle', 0.12, 0, 0.08); Arcade.tone(1320, 0.16, 'triangle', 0.12, 0, 0.16); Arcade.buzz('win');
}
function sellMod(i) {
  const m = S.mods[i]; if (!m) return;
  S.cash += modSell(m.id); S.mods.splice(i, 1); refreshMods(); save();
  Arcade.tone(300, 0.1, 'triangle', 0.12, 600); Arcade.buzz('build');
}

// Waves are built from the wave number, so wave 17 is always the same wave 17.
function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function waveGroups(w) {
  const r = rng(w * 7 + 3), groups = [];
  if (w === 10) return [{ type: 'grunt', n: 14, gap: 0.6 }, { type: 'titan', n: 1, gap: 1 }];
  if (w === 20) return [{ type: 'armored', n: 10, gap: 0.8 }, { type: 'behemoth', n: 1, gap: 1 }, { type: 'drone', n: 10, gap: 0.6 }];
  if (w === 30) return [{ type: 'titan', n: 2, gap: 5 }, { type: 'warden', n: 10, gap: 0.8 }, { type: 'behemoth', n: 1, gap: 1 }];
  if (w === LAST_WAVE) return [{ type: 'splitter', n: 16, gap: 0.5 }, { type: 'overlord', n: 1, gap: 1 }, { type: 'blinker', n: 16, gap: 0.5 }];
  const pool = Object.keys(ENEMIES).filter((k) => !ENEMIES[k].boss && !ENEMIES[k].special && ENEMIES[k].first <= w);
  const fresh = pool.find((k) => ENEMIES[k].first === w);
  let budget = 34 + w * 17 + Math.pow(w, 1.6) * 2;
  if (w > LAST_WAVE) budget *= 1 + (w - LAST_WAVE) * 0.08;
  const nGroups = Math.min(4, 1 + Math.floor(w / 6) + (r() < 0.4 ? 1 : 0));
  const used = new Set();
  for (let g = 0; g < nGroups; g++) {
    let type, tries = 0;
    do {
      type = g === 0 && fresh ? fresh : (r() < 0.45 ? pool[pool.length - 1 - Math.floor(r() * Math.min(3, pool.length))] : pool[Math.floor(r() * pool.length)]);
    } while (used.has(type) && ++tries < 12);
    used.add(type);
    const e = ENEMIES[type];
    let share = budget / nGroups;
    if (type === fresh) share *= 0.6;                                   // a new enemy shows up in small numbers first
    if ((e.camo || e.air) && w - e.first < 5) share *= 0.6;            // give time to get towers that can hit it
    const n = Math.max(e.pack ? 6 : 2, Math.round(share / (e.pack ? e.cash * 2.5 : e.cash)));
    groups.push({ type, n, gap: Math.max(0.18, (e.pack ? 0.25 : 0.9) / Math.sqrt(1 + w / 12) * (1.1 / e.speed)) });
  }
  if (w > LAST_WAVE && (w % 5 === 0)) groups.push({ type: w % 10 === 0 ? 'behemoth' : 'titan', n: 1 + Math.floor((w - LAST_WAVE) / 10), gap: 4 });
  return groups;
}
function waveTypes(w) { return [...new Set(waveGroups(w).map((g) => g.type))]; }

// ---------------------------------------------------------------- state
let S = null;   // the run
let view = { T: 30, ox: 0, oy: 0, W: 0, H: 0, dpr: 1 };
let bgCanvas = null;
let speed = 1, autoStart = false;
let selected = null, sheet = null, placing = null;   // placing: { type, x, y, valid, show }
const seen = new Set((() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch (e) { return []; } })());
function markSeen(k) { if (seen.has(k)) return false; seen.add(k); try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen])); } catch (e) { /* ignore */ } return true; }

// The screen in tiles of a full-width grid, and the rows the HUD leaves free.
function hudBand() {
  const T = innerWidth / COLS, top = $('top').getBoundingClientRect().bottom, bot = $('bottom').getBoundingClientRect().top;
  return { rows: innerHeight / T, top: top / T + 0.1, bot: bot / T - 0.1 };
}
function newRun(map) {
  if (!map) { const b = hudBand(); map = genMap(b.top, b.bot, b.rows); }
  S = { map, paths: [buildPath(map.pts)], rows: map.rows, top: map.top, bot: map.bot,
    landmarks: LANDMARKS_ON ? (map.landmarks || []).map((l) => Object.assign({ r: 0.62, cd: 0 }, l)) : [], rocks: map.rocks.map((r) => Object.assign({}, r)),
    lives: START_LIVES, cash: START_CASH, wave: 0, mods: [], packs: 0, stock: null, running: false, timers: [], drone: null, droneAt: 0, idolT: 0, coreFlash: 0, shake: 0,
    towers: [], enemies: [], shots: [], fx: [], mines: [], spawnQ: [], t: 0, nextId: 1, over: false, won: false, kills: 0, freeplay: false };
  refreshMods(); S.stock = rollStock();
  layout();
}
function save() {
  if (!S || S.over) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } return; }
  const map = { pts: S.map.pts, rows: S.rows, top: S.top, bot: S.bot, rocks: S.rocks, landmarks: S.landmarks.map((l) => ({ kind: l.kind, x: l.x, y: l.y, cd: l.cd })) };
  const data = { map, mods: S.mods, packs: S.packs, stock: S.stock, lives: S.lives, cash: S.cash, wave: S.wave, kills: S.kills, freeplay: S.freeplay, won: S.won,
    towers: S.towers.map((t) => ({ type: t.type, x: t.x, y: t.y, a: t.a, b: t.b, spent: t.spent, kills: t.kills })) };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
}
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
function resume(d) {
  newRun(d.map);
  Object.assign(S, { lives: d.lives, cash: d.cash, wave: d.wave, kills: d.kills || 0, freeplay: !!d.freeplay, won: !!d.won, packs: d.packs || 0 });
  S.mods = (d.mods || []).filter((m) => MODS[m.id]); if (d.stock && d.stock.offers) S.stock = d.stock;
  refreshMods();
  for (const t of d.towers) addTower(t.type, t.x, t.y, Object.assign({ born: -1 }, t));
}

// ---------------------------------------------------------------- layout and drawing
function layout() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5), W = innerWidth, H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const rows = S ? S.rows : H / (W / COLS), T = Math.min(W / COLS, H / rows);
  view = { T, ox: (W - COLS * T) / 2, oy: (H - rows * T) / 2, W, H, dpr };
  bgCanvas = null;
}
window.addEventListener('resize', () => { if (S) layout(); });
const sx = (x) => view.ox + x * view.T, sy = (y) => view.oy + y * view.T;

function lanePath(g, p) { g.beginPath(); p.pts.forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y)))); }
function drawBackground() {
  const { T, W, H, dpr } = view;
  bgCanvas = document.createElement('canvas'); bgCanvas.width = cv.width; bgCanvas.height = cv.height;
  const g = bgCanvas.getContext('2d'); g.scale(dpr, dpr);
  const grd = g.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.8);
  grd.addColorStop(0, '#13132e'); grd.addColorStop(0.6, '#0b0b1c'); grd.addColorStop(1, '#05050c');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // dots on every tile corner, edge to edge
  g.fillStyle = 'rgba(140,150,255,.17)';
  for (let x = view.ox % T; x <= W + 1; x += T) for (let y = view.oy % T; y <= H + 1; y += T) g.fillRect(x - 1, y - 1, 2, 2);
  // circuit traces and glowing specks, the same for the same map
  const seed = Math.round(S.map.pts.reduce((a, [x, y]) => a + x * 13 + y * 7, 0) * 10), r = rng(seed);
  g.lineWidth = 1.5; g.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    let x = Math.floor(r() * COLS), y = Math.floor(r() * S.rows);
    g.strokeStyle = 'rgba(110,120,255,.12)'; g.beginPath(); g.moveTo(sx(x), sy(y));
    for (let k = 0; k < 3; k++) { if (r() < 0.5) x += r() < 0.5 ? -1 : 1; else y += r() < 0.5 ? -1 : 1; g.lineTo(sx(x), sy(y)); }
    g.stroke(); g.fillStyle = 'rgba(110,120,255,.22)'; g.beginPath(); g.arc(sx(x), sy(y), 2.5, 0, 7); g.fill();
  }
  const specks = ['#35f0ff', '#c58bff', '#3dffa8', '#ff4fd8'];
  for (let i = 0; i < 22; i++) {
    const x = sx(r() * COLS), y = sy(r() * S.rows), c = specks[Math.floor(r() * specks.length)], s = T * (0.06 + r() * 0.08);
    g.fillStyle = hexA(c, 0.12); g.beginPath(); g.arc(x, y, s * 3, 0, 7); g.fill();
    g.fillStyle = hexA(c, 0.55); g.beginPath(); g.moveTo(x, y - s * 1.4); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.4); g.lineTo(x - s, y); g.closePath(); g.fill();
  }
  // the lane
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const p of S.paths) {
    lanePath(g, p);
    g.strokeStyle = 'rgba(255,138,61,.07)'; g.lineWidth = PATH_W * T + 22; g.stroke();
    g.strokeStyle = 'rgba(255,138,61,.12)'; g.lineWidth = PATH_W * T + 10; g.stroke();
    g.strokeStyle = 'rgba(255,150,80,.6)'; g.lineWidth = PATH_W * T + 3; g.stroke();
    g.strokeStyle = '#17112a'; g.lineWidth = PATH_W * T - 1; g.stroke();
    g.strokeStyle = 'rgba(255,138,61,.06)'; g.lineWidth = PATH_W * T * 0.45; g.stroke();
  }
  for (const k of S.rocks) drawRock(g, sx(k.x), sy(k.y), k.r * T, k.seed);
  // soft vignette
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}
function drawRock(g, x, y, R, seed) {
  const r = rng(seed + 11), n = 7;
  const pts = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 + r() * 0.4, rr = R * (0.72 + r() * 0.35); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85]; });
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + R * 0.55, R * 1.05, R * 0.4, 0, 0, 7); g.fill();
  g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath();
  const f = g.createLinearGradient(x, y - R, x, y + R); f.addColorStop(0, '#3a3558'); f.addColorStop(1, '#1a1730');
  g.fillStyle = f; g.fill(); g.strokeStyle = 'rgba(190,180,255,.45)'; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(pts[5][0] * 0.5 + x * 0.5, pts[5][1] * 0.5 + y * 0.5); g.lineTo(x + R * 0.1, y - R * 0.05); g.lineTo(pts[1][0] * 0.6 + x * 0.4, pts[1][1] * 0.6 + y * 0.4); g.stroke();
}

function glowCircle(g, x, y, r, col, fill) {
  g.beginPath(); g.arc(x, y, r, 0, 7);
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.strokeStyle = col; g.lineWidth = Math.max(1.5, r * 0.14); g.stroke();
}
// Draws a tower centred on x,y with radius R (pixels). rot: turret angle.
function drawTower(g, type, x, y, R, rot = -Math.PI / 2, a = 0, b = 0) {
  const d = TOWERS[type], c = d.col;
  g.save();
  g.shadowColor = c; g.shadowBlur = R * 0.5;
  glowCircle(g, x, y, R, c, '#10102a');
  g.shadowBlur = 0;
  g.translate(x, y);
  g.strokeStyle = c; g.fillStyle = c; g.lineCap = 'round'; g.lineJoin = 'round';
  const lw = Math.max(1.5, R * 0.16); g.lineWidth = lw;
  const turret = (fn) => { g.save(); g.rotate(rot); fn(); g.restore(); };
  switch (type) {
    case 'bolt': turret(() => { g.beginPath(); g.moveTo(-R * 0.3, 0); g.lineTo(R * 0.85, 0); g.stroke(); g.beginPath(); g.moveTo(R * 0.15, -R * 0.35); g.lineTo(R * 0.55, 0); g.lineTo(R * 0.15, R * 0.35); g.stroke(); }); break;
    case 'cannon': turret(() => { g.lineWidth = R * 0.42; g.beginPath(); g.moveTo(0, 0); g.lineTo(R * 0.85, 0); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.4, 0, 7); g.fill(); }); break;
    case 'frost': for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(R * 0.7, 0); g.moveTo(R * 0.45, 0); g.lineTo(R * 0.6, -R * 0.15); g.moveTo(R * 0.45, 0); g.lineTo(R * 0.6, R * 0.15); g.stroke(); g.restore(); } break;
    case 'mortar': g.beginPath(); g.arc(0, 0, R * 0.55, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.28, 0, 7); g.fill(); break;
    case 'tesla': g.beginPath(); g.moveTo(-R * 0.15, -R * 0.65); g.lineTo(R * 0.25, -R * 0.1); g.lineTo(-R * 0.2, 0.05 * R); g.lineTo(R * 0.15, R * 0.65); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.7, 0, 7); g.globalAlpha = 0.4; g.stroke(); g.globalAlpha = 1; break;
    case 'sniper': turret(() => { g.lineWidth = lw * 0.8; g.beginPath(); g.moveTo(-R * 0.3, 0); g.lineTo(R * 1.15, 0); g.stroke(); }); g.beginPath(); g.arc(0, 0, R * 0.32, 0, 7); g.stroke(); break;
    case 'flamer': turret(() => { g.beginPath(); g.moveTo(-R * 0.2, -R * 0.2); g.lineTo(R * 0.85, -R * 0.42); g.lineTo(R * 0.85, R * 0.42); g.lineTo(-R * 0.2, R * 0.2); g.closePath(); g.fill(); }); break;
    case 'laser': turret(() => { g.beginPath(); g.moveTo(0, 0); g.lineTo(R * 0.95, 0); g.stroke(); }); g.beginPath(); g.moveTo(0, -R * 0.4); g.lineTo(R * 0.4, 0); g.lineTo(0, R * 0.4); g.lineTo(-R * 0.4, 0); g.closePath(); g.fill(); break;
    case 'rocket': turret(() => { g.lineWidth = R * 0.26; g.beginPath(); g.moveTo(-R * 0.2, -R * 0.28); g.lineTo(R * 0.75, -R * 0.28); g.moveTo(-R * 0.2, R * 0.28); g.lineTo(R * 0.75, R * 0.28); g.stroke(); }); break;
    case 'mines': for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(px * R * 0.32, py * R * 0.32, R * 0.17, 0, 7); g.fill(); } break;
    case 'amp': for (const k of [0.25, 0.5, 0.75]) { g.beginPath(); g.arc(0, R * 0.3, R * k, -Math.PI * 0.8, -Math.PI * 0.2); g.stroke(); } g.beginPath(); g.arc(0, R * 0.3, R * 0.1, 0, 7); g.fill(); break;
    case 'bounty': g.beginPath(); g.arc(0, 0, R * 0.5, 0, 7); g.stroke(); g.font = `800 ${Math.round(R * 0.8)}px "Exo 2", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 0, R * 0.04); break;
    case 'needle': turret(() => { g.lineWidth = lw * 0.7; g.beginPath(); g.moveTo(-R * 0.35, 0); g.lineTo(R * 0.9, 0); g.stroke(); g.beginPath(); g.moveTo(R * 0.9, 0); g.lineTo(R * 0.6, -R * 0.14); g.lineTo(R * 0.6, R * 0.14); g.closePath(); g.fill(); }); g.beginPath(); g.arc(0, 0, R * 0.18, 0, 7); g.fill(); break;
    case 'venom': turret(() => { g.beginPath(); g.ellipse(R * 0.05, 0, R * 0.42, R * 0.3, 0, 0, 7); g.fill(); g.lineWidth = R * 0.2; g.beginPath(); g.moveTo(R * 0.3, 0); g.lineTo(R * 0.85, 0); g.stroke(); });
      g.fillStyle = '#10102a'; g.beginPath(); g.arc(-R * 0.08, -R * 0.08, R * 0.08, 0, 7); g.arc(R * 0.12, R * 0.1, R * 0.06, 0, 7); g.fill(); break;
    case 'grav': for (let i = 0; i < 3; i++) { g.globalAlpha = 1 - i * 0.28; g.beginPath(); g.arc(0, 0, R * (0.22 + i * 0.2), i * 1.4, i * 1.4 + Math.PI * 1.4); g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#05050c'; g.beginPath(); g.arc(0, 0, R * 0.16, 0, 7); g.fill(); g.stroke(); break;
    case 'ion': turret(() => { g.lineWidth = R * 0.18; g.beginPath(); g.moveTo(-R * 0.1, -R * 0.24); g.lineTo(R * 1.0, -R * 0.24); g.moveTo(-R * 0.1, R * 0.24); g.lineTo(R * 1.0, R * 0.24); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.36, 0, 7); g.fill(); });
      g.fillStyle = '#10102a'; g.beginPath(); g.arc(0, 0, R * 0.14, 0, 7); g.fill(); break;
  }
  // tier pips
  if (a || b) {
    for (let i = 0; i < a; i++) { g.fillStyle = '#35f0ff'; g.beginPath(); g.arc(-R * 0.75 + i * R * 0.22, R * 0.95, R * 0.09, 0, 7); g.fill(); }
    for (let i = 0; i < b; i++) { g.fillStyle = '#3dffa8'; g.beginPath(); g.arc(R * 0.75 - i * R * 0.22, R * 0.95, R * 0.09, 0, 7); g.fill(); }
  }
  g.restore();
}
// rank chevrons above the tower and a gold ring that fills up toward the next rank
function drawVet(g, t, x, y, R, now) {
  const k = t.kills || 0, r = vetRank(k);
  const next = VET[r + 1], prev = VET[r];
  const p = next ? (k - prev) / (next - prev) : 1;
  g.save(); g.lineCap = 'round';
  if (k > 0) {
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(2, R * 0.13);
    g.beginPath(); g.arc(x, y, R * 1.16, 0, 7); g.stroke();
    g.strokeStyle = r >= VET.length - 1 ? '#ffd23f' : hexA('#ffd23f', 0.9); g.lineWidth = Math.max(2, R * 0.13);
    g.beginPath(); g.arc(x, y, R * 1.16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, p)); g.stroke();
  }
  if (r) {
    const w = R * 0.46, h = R * 0.24, top = y - R * 1.32;
    g.shadowColor = '#ffd23f'; g.shadowBlur = r >= 3 ? 8 + 3 * Math.sin(now * 5) : 4;
    g.strokeStyle = '#ffd23f'; g.lineWidth = Math.max(1.8, R * 0.13); g.lineJoin = 'round';
    for (let i = 0; i < r; i++) {
      const cy = top - i * h * 0.95;
      g.beginPath(); g.moveTo(x - w, cy); g.lineTo(x, cy - h); g.lineTo(x + w, cy); g.stroke();
    }
  }
  g.restore();
}
function drawEnemyShape(g, def, x, y, r, t = 0, alpha = 1, ang = null) {
  g.save(); g.globalAlpha = alpha; g.translate(x, y);
  const c = def.col; g.strokeStyle = c; g.fillStyle = c + '44'; g.lineWidth = Math.max(1.5, r * 0.22); g.lineJoin = 'round';
  const poly = (n, rr, rot = 0) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); };
  switch (def.shape) {
    case 'tri': poly(3, r * 1.15, t); break;
    case 'square': poly(4, r * 1.2, Math.PI / 4); break;
    case 'hex': poly(6, r * 1.1); g.beginPath(); g.arc(0, 0, r * 0.45, 0, 7); g.stroke(); break;
    case 'diamond': poly(4, r * 1.2); break;
    case 'star': g.beginPath(); for (let i = 0; i < 10; i++) { const a = t * 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.5 : r * 1.2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); break;
    case 'plus': g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke(); g.lineWidth *= 1.2; g.beginPath(); g.moveTo(-r * 0.5, 0); g.lineTo(r * 0.5, 0); g.moveTo(0, -r * 0.5); g.lineTo(0, r * 0.5); g.stroke(); break;
    case 'drone': g.beginPath(); g.moveTo(-r, -r); g.lineTo(r, r); g.moveTo(r, -r); g.lineTo(-r, r); g.stroke();
      for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.ellipse(px * r, py * r, r * 0.45, r * 0.18, t * 20 + px, 0, 7); g.stroke(); }
      g.beginPath(); g.arc(0, 0, r * 0.4, 0, 7); g.fill(); g.stroke(); break;
    case 'ghost': g.beginPath(); g.arc(0, -r * 0.15, r * 0.85, Math.PI, 0); g.lineTo(r * 0.85, r * 0.9);
      for (let i = 0; i < 3; i++) { g.lineTo(r * (0.55 - i * 0.57), r * (0.6 + (i % 2) * 0.3)); } g.lineTo(-r * 0.85, r * 0.9); g.closePath(); g.fill(); g.stroke(); break;
    case 'shield': g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.fill(); g.stroke(); break;
    case 'boss': g.beginPath(); for (let i = 0; i < 16; i++) { const a = t * 0.6 + i * Math.PI / 8, rr = i % 2 ? r * 0.8 : r * 1.05; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, 0, r * 0.4, 0, 7); g.fillStyle = c; g.fill(); break;
    case 'bug': g.shadowColor = c; g.shadowBlur = r * 1.5; g.fillStyle = c + 'aa';
      g.beginPath(); g.ellipse(0, 0, r * 1.1, r * 0.8, 0, 0, 7); g.fill(); g.stroke(); g.shadowBlur = 0;
      g.strokeStyle = '#fff8d0'; g.lineWidth *= 0.6; g.beginPath(); g.moveTo(0, -r * 0.8); g.lineTo(0, r * 0.8); g.stroke();
      g.fillStyle = '#fff'; for (let i = 0; i < 2; i++) { const a = t * 5 + i * 3; g.beginPath(); g.arc(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5, r * 0.15, 0, 7); g.fill(); } break;
    default: g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
  }
  // little eyes looking where it walks
  if (ang != null && def.shape !== 'drone' && def.shape !== 'boss') {
    const fx = Math.cos(ang), fy = Math.sin(ang), ex = -fy, ey = fx, er = Math.max(1.2, r * 0.2);
    for (const side of [-1, 1]) {
      const px = fx * r * 0.3 + ex * side * r * 0.32, py = fy * r * 0.3 + ey * side * r * 0.32;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py, er, 0, 7); g.fill();
      g.fillStyle = '#0b0b1a'; g.beginPath(); g.arc(px + fx * er * 0.4, py + fy * er * 0.4, er * 0.55, 0, 7); g.fill();
    }
  } else if (ang != null && def.shape === 'boss') {
    g.fillStyle = '#fff'; for (const side of [-1, 1]) { g.beginPath(); g.arc(side * r * 0.16 + Math.cos(ang) * r * 0.12, Math.sin(ang) * r * 0.12, r * 0.09, 0, 7); g.fill(); }
  }
  g.restore();
}

function drawLandmark(g, l, x, y, R, now) {
  const d = LANDMARKS[l.kind], c = d.col, ready = landmarkReady(l);
  const total = d.waves ? d.waves : d.cd, left = d.waves ? l.cd : l.cd, k = total ? 1 - Math.min(1, left / total) : 1;
  g.save(); g.translate(x, y);
  // shadow and base pad
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(0, R * 0.7, R * 1.1, R * 0.38, 0, 0, 7); g.fill();
  if (ready) { g.shadowColor = c; g.shadowBlur = R * (0.9 + 0.5 * Math.sin(now * 4)); }
  g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.closePath();
  g.fillStyle = ready ? '#1d1838' : '#121024'; g.fill(); g.strokeStyle = ready ? c : hexA(c, 0.45); g.lineWidth = Math.max(1.5, R * 0.12); g.stroke();
  g.shadowBlur = 0;
  g.globalAlpha = ready ? 1 : 0.5; g.strokeStyle = c; g.fillStyle = c; g.lineWidth = Math.max(1.5, R * 0.13); g.lineCap = 'round'; g.lineJoin = 'round';
  const bob = ready ? Math.sin(now * 3) * R * 0.06 : 0;
  g.translate(0, bob);
  switch (l.kind) {
    case 'cryo': for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(-R * 0.55, 0); g.lineTo(R * 0.55, 0); g.stroke(); g.restore(); } g.beginPath(); g.arc(0, 0, R * 0.16, 0, 7); g.fill(); break;
    case 'strike': g.beginPath(); g.arc(0, 0, R * 0.42, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -R * 0.62); g.lineTo(0, R * 0.62); g.moveTo(-R * 0.62, 0); g.lineTo(R * 0.62, 0); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.12, 0, 7); g.fill(); break;
    case 'pylon': g.beginPath(); g.moveTo(-R * 0.3, R * 0.5); g.lineTo(0, -R * 0.6); g.lineTo(R * 0.3, R * 0.5); g.stroke(); g.beginPath(); g.moveTo(-R * 0.18, R * 0.05); g.lineTo(R * 0.18, R * 0.05); g.stroke(); g.beginPath(); g.arc(0, -R * 0.6, R * 0.13, 0, 7); g.fill(); break;
    case 'storm': g.beginPath(); g.moveTo(R * 0.1, -R * 0.6); g.lineTo(-R * 0.25, R * 0.05); g.lineTo(R * 0.1, R * 0.05); g.lineTo(-R * 0.1, R * 0.6); g.stroke(); break;
    case 'idol': g.beginPath(); g.arc(0, -R * 0.22, R * 0.26, 0, 7); g.fill(); g.beginPath(); g.moveTo(-R * 0.4, R * 0.5); g.lineTo(-R * 0.22, R * 0.02); g.lineTo(R * 0.22, R * 0.02); g.lineTo(R * 0.4, R * 0.5); g.closePath(); g.fill(); break;
    case 'medbay': g.lineWidth = R * 0.24; g.beginPath(); g.moveTo(-R * 0.42, 0); g.lineTo(R * 0.42, 0); g.moveTo(0, -R * 0.42); g.lineTo(0, R * 0.42); g.stroke(); break;
  }
  g.globalAlpha = 1; g.translate(0, -bob);
  // recharge ring
  if (!ready && k < 1) { g.strokeStyle = c; g.lineWidth = Math.max(2, R * 0.13); g.beginPath(); g.arc(0, 0, R * 1.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke(); }
  if (l.kind === 'idol' && S.idolT > 0) { g.strokeStyle = hexA('#ffd23f', 0.6); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, R * (1.3 + 0.2 * Math.sin(now * 10)), 0, 7); g.stroke(); }
  g.restore();
}
function render() {
  const { T, dpr } = view;
  if (!bgCanvas) drawBackground();
  const shx = S.shake > 0.3 ? (Math.random() - 0.5) * S.shake : 0, shy = S.shake > 0.3 ? (Math.random() - 0.5) * S.shake : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#05050c'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(bgCanvas, shx * dpr, shy * dpr); ctx.setTransform(dpr, 0, 0, dpr, shx * dpr, shy * dpr);
  const now = S.t;
  // the lane flows toward your core
  for (const p of S.paths) {
    ctx.strokeStyle = 'rgba(255,170,110,.32)'; ctx.lineWidth = Math.max(1.5, T * 0.07); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let d = (now * 0.9) % 1.5; d < p.len; d += 1.5) {
      const q = pointAt(p, d), c = Math.cos(q.a), s = Math.sin(q.a), a = T * 0.16;
      ctx.beginPath(); ctx.moveTo(sx(q.x) - c * a - s * a, sy(q.y) - s * a + c * a); ctx.lineTo(sx(q.x) + c * a * 0.6, sy(q.y) + s * a * 0.6); ctx.lineTo(sx(q.x) - c * a + s * a, sy(q.y) - s * a - c * a); ctx.stroke();
    }
    // portal where enemies come from
    const [px, py] = p.pts[0];
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = hexA('#ff4fd8', 0.75 - i * 0.2); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(sx(px), sy(py), T * (0.32 + i * 0.16), now * (2 + i) + i, now * (2 + i) + i + 4.2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,79,216,.25)'; ctx.beginPath(); ctx.arc(sx(px), sy(py), T * 0.3, 0, 7); ctx.fill();
    // your core
    const [cx, cy] = p.pts[p.pts.length - 1], hurt = S.coreFlash, pulse = 1 + 0.06 * Math.sin(now * 3);
    const col = hurt > 0 ? '#ff3b5c' : '#35f0ff';
    ctx.save(); ctx.translate(sx(cx), sy(cy)); ctx.shadowColor = col; ctx.shadowBlur = T * (0.6 + hurt);
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = now * 0.5 + i * Math.PI / 3; ctx.lineTo(Math.cos(a) * T * 0.62 * pulse, Math.sin(a) * T * 0.62 * pulse); } ctx.closePath();
    ctx.fillStyle = '#0f1430'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, T * 0.26, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.restore();
  }
  // landmarks
  for (const l of S.landmarks) {
    drawLandmark(ctx, l, sx(l.x), sy(l.y), l.r * T, now);
    ctx.font = `700 ${Math.max(9, Math.round(T * 0.3))}px Inter, sans-serif`; ctx.textAlign = 'center'; const go = landmarkReady(l) && landmarkUsable(l);
    ctx.fillStyle = go ? hexA(LANDMARKS[l.kind].col, 0.95) : 'rgba(170,177,214,.7)';
    ctx.fillText(go ? 'TAP' : LANDMARKS[l.kind].name.split(' ').pop(), sx(l.x), sy(l.y) + l.r * T + T * 0.5);
  }
  // mines
  for (const m of S.mines) { ctx.fillStyle = '#f5ff6b'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 6 + m.x); ctx.beginPath(); ctx.arc(sx(m.x), sy(m.y), T * 0.13, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // range of selected tower / ghost
  const showRange = (x, y, r, ok, col) => {
    ctx.beginPath(); ctx.arc(sx(x), sy(y), Math.min(r, 40) * T, 0, 7);
    ctx.fillStyle = ok ? hexA(col, 0.1) : 'rgba(255,59,92,.14)'; ctx.fill();
    ctx.strokeStyle = ok ? hexA(col, 0.7) : 'rgba(255,59,92,.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
  };
  if (selected) { const s = selected.s; if (s.range < 50) showRange(selected.x, selected.y, s.range * selected.buff.range, true, TOWERS[selected.type].col); }
  // towers: pop in when built, kick back when they fire
  for (const t of S.towers) {
    const age = t.born < 0 ? 1 : Math.min(1, (now - t.born) / 0.3), pop = age < 1 ? 1 + Math.sin(age * Math.PI) * 0.25 - (1 - age) * 0.6 : 1;
    const R = TOWER_R * T * Math.max(0.2, pop), kick = (t.kick || 0) * T * 0.08;
    const x = sx(t.x) - Math.cos(t.rot) * kick, y = sy(t.y) - Math.sin(t.rot) * kick;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(sx(t.x), sy(t.y) + R * 0.75, R * 1.0, R * 0.38, 0, 0, 7); ctx.fill();
    drawTower(ctx, t.type, x, y, R, t.rot, t.a, t.b);
    if (t.frenzyT > 0) { ctx.strokeStyle = hexA('#f0ff5a', 0.5 + 0.4 * Math.sin(now * 16)); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, R * 1.25, 0, 7); ctx.stroke(); }
    if (!TOWERS[t.type].base.support) drawVet(ctx, t, sx(t.x), sy(t.y), R, now);
  }
  // enemies: ground first, drones on top
  for (const pass of [false, true]) {
    for (const e of S.enemies) {
      if (!!e.def.air !== pass) continue;
      const hidden = e.def.camo && !e.revealed, x = sx(e.x), y = sy(e.y), r = e.def.r * T;
      const hop = e.def.air ? -T * 0.35 : -Math.abs(Math.sin(now * 9 * e.def.speed + e.id)) * r * 0.18;
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.7, r * (e.def.air ? 0.7 : 0.95), r * 0.32, 0, 0, 7); ctx.fill();
      drawEnemyShape(ctx, e.def, x, y + hop, r, now + e.id, hidden ? 0.4 : 1, e.a);
      if (e.hitT > 0) { ctx.globalAlpha = e.hitT / 0.08 * 0.7; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y + hop, r * 0.9, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      if (e.slowT > 0) { ctx.strokeStyle = 'rgba(155,231,255,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y + hop, r * 1.3, 0, 7); ctx.stroke(); }
      if (e.stunT > 0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y + hop, r * 1.35, now * 8, now * 8 + 2); ctx.stroke(); }
      if (e.burnT > 0) { ctx.fillStyle = 'rgba(255,138,61,.8)'; ctx.beginPath(); ctx.arc(x + Math.sin(now * 13 + e.id) * r * 0.5, y + hop - r * 0.9, r * 0.25, 0, 7); ctx.fill(); }
      if (e.shield > 0) { ctx.strokeStyle = 'rgba(107,184,255,.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y + hop, r * 1.25, 0, 7); ctx.stroke(); }
      if ((e.hp < e.maxHp || e.def.boss) && !e.def.boss) {
        const w = Math.max(T * 0.7, r * 2), h = 3, by = y + hop - r - 8;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2, by, w, h);
        ctx.fillStyle = '#3dffa8'; ctx.fillRect(x - w / 2, by, w * Math.max(0, e.hp / e.maxHp), h);
      }
    }
  }
  // shots
  for (const p of S.shots) {
    const x = sx(p.x), y = sy(p.y);
    ctx.fillStyle = p.col;
    if (p.kind === 'shell' || p.kind === 'mortar') {
      const lift = p.kind === 'mortar' ? Math.sin(Math.PI * Math.min(1, p.t / p.dur)) * T * 1.4 : 0;
      ctx.save(); ctx.shadowColor = p.col; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(x, y - lift, T * (p.kind === 'mortar' ? 0.2 : 0.14), 0, 7); ctx.fill(); ctx.restore();
    } else if (p.kind === 'rocket') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.fillRect(-T * 0.18, -T * 0.05, T * 0.36, T * 0.1); ctx.restore();
    } else { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.shadowColor = p.col; ctx.shadowBlur = 6; ctx.fillRect(-T * 0.2, -1.5, T * 0.4, 3); ctx.restore(); }
  }
  // effects
  for (const f of S.fx) {
    const k = f.t / f.life;
    ctx.globalAlpha = Math.max(0, 1 - k);
    if (f.kind === 'ring') { ctx.strokeStyle = f.col; ctx.lineWidth = f.w || 2; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), Math.max(0.1, f.r * (0.3 + 0.7 * k)) * T, 0, 7); ctx.stroke(); }
    else if (f.kind === 'blast') { ctx.fillStyle = f.col; ctx.globalAlpha *= 0.5; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), Math.max(0.1, f.r * (0.5 + 0.5 * k)) * T, 0, 7); ctx.fill(); ctx.globalAlpha = Math.max(0, 1 - k) * 0.9; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), Math.max(0.05, f.r * 0.35 * (1 - k)) * T, 0, 7); ctx.fill(); }
    else if (f.kind === 'line') { ctx.strokeStyle = f.col; ctx.lineWidth = f.w || 2; ctx.beginPath(); f.pts.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y)))); ctx.stroke(); }
    else if (f.kind === 'spark') { ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(sx(f.x + f.vx * f.t), sy(f.y + f.vy * f.t), T * 0.07, 0, 7); ctx.fill(); }
    else if (f.kind === 'flame') { ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(sx(f.x + f.vx * f.t), sy(f.y + f.vy * f.t), T * (0.1 + 0.18 * k), 0, 7); ctx.fill(); }
    else if (f.kind === 'text') { ctx.fillStyle = f.col; ctx.font = `800 ${Math.round(T * (f.big ? 0.6 : 0.42))}px "Exo 2", sans-serif`; ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeText(f.text, sx(f.x), sy(f.y) - k * T * 0.8); ctx.fillText(f.text, sx(f.x), sy(f.y) - k * T * 0.8); }
  }
  ctx.globalAlpha = 1;
  // laser beams
  for (const t of S.towers) {
    if (!t.beams) continue;
    for (const e of t.beams) {
      const heat = Math.min(1, t.rampT / t.s.rampTime);
      ctx.strokeStyle = hexA('#ff5fa2', 0.35); ctx.lineWidth = 4 + heat * 6; ctx.beginPath(); ctx.moveTo(sx(t.x), sy(t.y)); ctx.lineTo(sx(e.x), sy(e.y)); ctx.stroke();
      ctx.strokeStyle = '#ffd6ea'; ctx.lineWidth = 1.5 + heat * 1.5; ctx.stroke();
    }
  }
  // supply drone
  if (S.drone) {
    const d = S.drone, x = sx(d.x), y = sy(d.y), R = T * 0.42;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + T * 0.9, R, R * 0.35, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.shadowColor = '#3dffa8'; ctx.shadowBlur = 14;
    ctx.strokeStyle = '#3dffa8'; ctx.lineWidth = 2;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * R * 0.5, -R * 0.55); ctx.lineTo(s * R * 1.1, -R * 0.9); ctx.stroke(); ctx.beginPath(); ctx.ellipse(s * R * 1.1, -R * 0.95, R * 0.55 * Math.abs(Math.sin(now * 30)), R * 0.12, 0, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#123a2c'; ctx.fillRect(-R * 0.6, -R * 0.55, R * 1.2, R * 1.1); ctx.strokeRect(-R * 0.6, -R * 0.55, R * 1.2, R * 1.1);
    ctx.beginPath(); ctx.moveTo(-R * 0.6, 0); ctx.lineTo(R * 0.6, 0); ctx.moveTo(0, -R * 0.55); ctx.lineTo(0, R * 0.55); ctx.stroke();
    ctx.shadowBlur = 0; const b = 1 + 0.15 * Math.sin(now * 8);
    ctx.fillStyle = '#3dffa8'; ctx.beginPath(); ctx.arc(0, -R * 1.9, R * 0.42 * b, 0, 7); ctx.fill();
    ctx.fillStyle = '#05140e'; ctx.font = `800 ${Math.round(R * 0.7 * b)}px "Exo 2", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, -R * 1.86); ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }
  // ion beams
  for (const t of S.towers) if (t.ionFx && now - t.ionFx.t < 0.35) {
    const k = (now - t.ionFx.t) / 0.35, f = t.ionFx;
    ctx.save(); ctx.lineCap = 'round'; ctx.shadowColor = '#3dffd8'; ctx.shadowBlur = 18;
    ctx.strokeStyle = hexA('#3dffd8', 0.6 * (1 - k)); ctx.lineWidth = T * f.w * 2 * (1 - k * 0.5);
    ctx.beginPath(); ctx.moveTo(sx(t.x), sy(t.y)); ctx.lineTo(sx(f.x), sy(f.y)); ctx.stroke();
    ctx.strokeStyle = hexA('#ffffff', 1 - k); ctx.lineWidth = T * 0.12 * (1 - k); ctx.stroke(); ctx.restore();
  }
  // placing ghost
  if (placing && placing.show) {
    const d = TOWERS[placing.type];
    showRange(placing.x, placing.y, d.base.range, placing.valid, d.col);
    ctx.globalAlpha = 0.85; drawTower(ctx, placing.type, sx(placing.x), sy(placing.y), TOWER_R * T); ctx.globalAlpha = 1;
  }
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

// ---------------------------------------------------------------- simulation
function addTower(type, x, y, extra = {}) {
  const t = { id: S.nextId++, type, x, y, a: extra.a || 0, b: extra.b || 0, cd: 0.2, rot: -Math.PI / 2, born: extra.born != null ? extra.born : S.t, kick: 0, frenzyT: 0,
    spent: extra.spent || TOWERS[type].cost, kills: extra.kills || 0, pulses: 0, rampT: 0, beams: null, buff: { dmg: 1, rate: 1, range: 1, camo: false } };
  t.rank = vetRank(t.kills); t.s = towerStats(t);
  if (type === 'mines') t.spots = mineSpots(t);
  S.towers.push(t);
  return t;
}
function mineSpots(t) {
  const spots = [];
  for (const p of S.paths) for (let d = 0; d < p.len; d += 0.3) { const q = pointAt(p, d); if (q.x > 0 && q.x < COLS && q.y > S.top && q.y < S.bot && Math.hypot(q.x - t.x, q.y - t.y) <= t.s.range) spots.push(q); }
  return spots;
}
function canPlace(x, y, ignore) {
  if (x < TOWER_R || x > COLS - TOWER_R || y < S.top + TOWER_R * 0.6 || y > S.bot - TOWER_R * 0.6) return false;
  for (const p of S.paths) {
    for (const s of p.segs) if (segDist(x, y, s) < PATH_W / 2 + TOWER_R * 0.85) return false;
    for (const q of [p.pts[0], p.pts[p.pts.length - 1]]) if (Math.hypot(q[0] - x, q[1] - y) < 0.65 + TOWER_R) return false;
  }
  for (const k of S.rocks) if (Math.hypot(k.x - x, k.y - y) < k.r * 0.9 + TOWER_R) return false;
  for (const l of S.landmarks) if (Math.hypot(l.x - x, l.y - y) < l.r + TOWER_R) return false;
  for (const t of S.towers) if (t !== ignore && Math.hypot(t.x - x, t.y - y) < TOWER_R * 2) return false;
  return true;
}

function spawnEnemy(type, pathIdx, d = 0, hpMul = 1) {
  const def = ENEMIES[type], p = S.paths[pathIdx];
  const scale = (def.boss ? 1 + (S.wave - def.first) * 0.04 + Math.max(0, S.wave - LAST_WAVE) * 0.06 : hpScale(S.wave)) * hpMul;
  const q = pointAt(p, d);
  const e = { id: S.nextId++, type, def, path: pathIdx, d, x: q.x, y: q.y, a: q.a, hp: def.hp * scale, maxHp: def.hp * scale,
    shield: (def.shield || 0) * scale, armor: def.armor || 0, slowT: 0, slow: 0, stunT: 0, burnT: 0, burn: 0, brittleT: 0, hitT: 0,
    spawnT: 3, blinkT: 2 + Math.random() * 2, healT: 1, revealed: false, marked: 0 };
  S.enemies.push(e);
  if (type === 'gold' && markSeen('gold')) showBanner('gold');
  return e;
}
function startWave() {
  if (S.running || S.over) return;
  S.wave++; S.running = true;
  const groups = waveGroups(S.wave);
  let t = 0.5, pi = 0;
  for (const g of groups) {
    for (let i = 0; i < g.n; i++) { S.spawnQ.push({ at: t + i * g.gap, type: g.type, path: pi++ % S.paths.length }); }
    t += g.n * g.gap * 0.65 + 1.2;
  }
  // random encounters: a Gilded Bug worth a fortune, or a supply drone to tap
  if (S.wave >= 5 && Math.random() < (MF.scav ? 0.6 : 0.3)) S.spawnQ.push({ at: rnd(2, Math.max(3, t * 0.8)), type: 'gold', path: 0 });
  S.droneAt = S.wave >= 3 && Math.random() < (MF.scav ? 0.75 : 0.4) ? rnd(3, Math.max(4, Math.min(16, t))) : 0;
  S.spawnQ.sort((a, b) => a.at - b.at);
  S.waveT = 0;
  const fresh = groups.map((g) => g.type).filter((k, i, arr) => arr.indexOf(k) === i && !seen.has(k));
  if (fresh.length) { for (const k of fresh) markSeen(k); showBanner(fresh[0]); }
  wavePop(S.wave, groups.some((g) => ENEMIES[g.type].boss));
  Arcade.tone(330, 0.12, 'sawtooth', 0.12, 660); Arcade.buzz('build');
  updateHud();
}
function endWave() {
  S.running = false; S.mines.length = 0; S.drone = null; S.droneAt = 0; S.idolT = 0; S.timers.length = 0;
  for (const t of S.towers) { t.beams = null; t.rampT = 0; t.frenzyT = 0; }
  for (const l of S.landmarks) if (LANDMARKS[l.kind].waves && l.cd > 0) l.cd--;
  // mods that pay out between waves
  const extra = [];
  for (const m of S.mods) if (m.id === 'momentum') m.n = (m.n || 0) + 1;
  if (MF.interest) { const g = Math.min(150, Math.floor(S.cash * 0.05)); if (g > 0) { S.cash += g; extra.push(`+$${g} interest`); } }
  if (MF.patch && S.lives < START_LIVES) { const h = Math.min(3, START_LIVES - S.lives); S.lives += h; extra.push(`+${h} health`); }
  S.stock = rollStock();
  if (S.wave % 5 === 0) S.packs++;
  if (S.wave === LAST_WAVE && !S.won) { S.won = true; save(); Arcade.best(BEST_KEY, S.wave); showWin(); return; }
  save();
  Arcade.best(BEST_KEY, S.wave);
  toast(`Wave ${S.wave} cleared${extra.length ? '\n' + extra.join(' · ') : ''}`);
  Arcade.tone(523, 0.1, 'triangle', 0.15); Arcade.tone(784, 0.16, 'triangle', 0.15, 0, 0.1);
  if (S.packs > 0) setTimeout(() => { if (S && !S.running && !S.over && !menuOpen() && !(Arcade.openSheet && Arcade.openSheet !== sheet)) openPack(true); }, 700);
  else if (S.wave === 1 && markSeen('tip-mods')) showTip('Mods', 'Team-wide buffs for every tower. Tap Mods to shop between waves. Free pack every 5 waves.', '#ff5fd0');
  maybeAuto();
  updateHud();
}

// ---------------------------------------------------------------- landmarks and supply drops
function landmarkReady(l) { return l.cd <= 0; }
function landmarkUsable(l) {
  if (l.kind === 'medbay') return S.lives < START_LIVES;
  return S.running && S.enemies.some((e) => !e.dead);
}
const strikeDmg = () => 90 * hpScale(S.wave);
function blastAll(x, y, r, dmg, col) {
  S.fx.push({ kind: 'blast', x, y, r, col, t: 0, life: 0.4 }, { kind: 'ring', x, y, r: r * 1.4, col, t: 0, life: 0.4, w: 3 });
  for (const e of S.enemies) if (!e.dead && Math.hypot(e.x - x, e.y - y) <= r + e.def.r * 0.6) damage(e, dmg, null, { ap: 6 });
  Arcade.noise(0.3, 0.2, 120); S.shake = Math.max(S.shake, 5);
}
function airStrike(n) {
  const targets = S.enemies.filter((e) => !e.dead).sort((a, b) => progress(b) - progress(a)).slice(0, n);
  targets.forEach((e, i) => {
    const x = e.x, y = e.y;
    S.timers.push({ at: S.t + i * 0.22, fn: () => { S.fx.push({ kind: 'line', pts: [[x + 1.5, y - 7], [x, y]], col: '#ffd23f', w: 3, t: 0, life: 0.15 }); blastAll(x, y, 1.3, strikeDmg(), '#ff8a3d'); } });
  });
}
function freezeAll(x, y, r, dur) {
  for (const e of S.enemies) if (!e.dead && (r == null || Math.hypot(e.x - x, e.y - y) <= r)) { e.stunT = Math.max(e.stunT, e.def.boss ? dur * 0.3 : dur); e.slow = Math.max(e.slow, 0.3); e.slowT = Math.max(e.slowT, dur + 1.5); }
}
function useLandmark(l) {
  const d = LANDMARKS[l.kind];
  l.cd = d.waves || d.cd;
  S.fx.push({ kind: 'ring', x: l.x, y: l.y, r: 1.6, col: d.col, t: 0, life: 0.5, w: 3 });
  switch (l.kind) {
    case 'cryo':
      freezeAll(l.x, l.y, d.range, 2.5);
      S.fx.push({ kind: 'ring', x: l.x, y: l.y, r: d.range, col: '#ffffff', t: 0, life: 0.6, w: 4 }, { kind: 'blast', x: l.x, y: l.y, r: d.range, col: '#9be7ff', t: 0, life: 0.5 });
      Arcade.tone(2000, 0.3, 'sine', 0.08, 500); break;
    case 'strike': airStrike(3); Arcade.tone(900, 0.4, 'sawtooth', 0.06, 100); break;
    case 'pylon':
      for (const t of S.towers) if (Math.hypot(t.x - l.x, t.y - l.y) <= d.range) { t.frenzyT = 8; S.fx.push({ kind: 'line', pts: [[l.x, l.y], [t.x, t.y]], col: '#f0ff5a', w: 2, t: 0, life: 0.3 }); }
      S.fx.push({ kind: 'ring', x: l.x, y: l.y, r: d.range, col: '#f0ff5a', t: 0, life: 0.5, w: 3 });
      Arcade.tone(300, 0.3, 'square', 0.08, 1200); break;
    case 'storm': {
      const pool = S.enemies.filter((e) => !e.dead);
      let cur = pool.sort((a, b) => progress(b) - progress(a))[0];
      const hit = [], pts = [[l.x, l.y]];
      while (cur && hit.length < 12) {
        hit.push(cur); pts.push([(pts[pts.length - 1][0] + cur.x) / 2 + rnd(-0.4, 0.4), (pts[pts.length - 1][1] + cur.y) / 2 + rnd(-0.4, 0.4)], [cur.x, cur.y]);
        let nx = null, nd = Infinity;
        for (const e of pool) { if (hit.includes(e)) continue; const dd = Math.hypot(e.x - cur.x, e.y - cur.y); if (dd < nd) { nd = dd; nx = e; } }
        cur = nx;
      }
      for (const e of hit) damage(e, strikeDmg() * 0.5, null, { ap: 4 });
      S.fx.push({ kind: 'line', pts, col: '#e0c4ff', w: 3, t: 0, life: 0.35 });
      Arcade.tone(1400, 0.25, 'sawtooth', 0.07, 200); S.shake = Math.max(S.shake, 3); break;
    }
    case 'idol': S.idolT = 10; Arcade.tone(880, 0.1, 'triangle', 0.12); Arcade.tone(1320, 0.2, 'triangle', 0.12, 0, 0.1); toast('Double cash for 10 seconds'); break;
    case 'medbay': S.lives = Math.min(START_LIVES, S.lives + 10); S.fx.push({ kind: 'text', x: l.x, y: l.y - 0.8, text: '+10 health', col: '#3dffa8', t: 0, life: 1.2, big: true }); Arcade.tone(660, 0.2, 'triangle', 0.12, 990); break;
  }
  Arcade.buzz('win'); hudDirty = true; save();
}
const DROPS = [
  { n: 'Air strike!', f: () => airStrike(5) },
  { n: 'Deep freeze!', f: () => { freezeAll(0, 0, null, 2.2); S.fx.push({ kind: 'blast', x: COLS / 2, y: (S.top + S.bot) / 2, r: 14, col: '#9be7ff', t: 0, life: 0.5 }); } },
  { n: '+8 health', f: () => { S.lives = Math.min(START_LIVES, S.lives + 8); } },
  { n: 'Landmarks recharged!', f: () => { for (const l of S.landmarks) l.cd = 0; } },
  { n: 'Tower frenzy!', f: () => { for (const t of S.towers) t.frenzyT = 8; } },
];
function catchDrone() {
  const d = S.drone; S.drone = null;
  let pool = DROPS;
  if (S.lives >= START_LIVES) pool = pool.filter((x) => x.n !== '+8 health');
  if (S.landmarks.every((l) => l.cd <= 0)) pool = pool.filter((x) => x.n !== 'Landmarks recharged!');
  const drop = pool[Math.floor(Math.random() * pool.length)];
  drop.f();
  for (let i = 0; i < 16; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 3; S.fx.push({ kind: 'spark', x: d.x, y: d.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: '#3dffa8', t: 0, life: 0.5 }); }
  S.fx.push({ kind: 'text', x: d.x, y: d.y - 0.6, text: drop.n, col: '#3dffa8', t: 0, life: 1.3, big: true });
  Arcade.tone(990, 0.08, 'square', 0.1); Arcade.tone(1480, 0.15, 'square', 0.1, 0, 0.08); Arcade.buzz('win'); hudDirty = true;
}

function canTarget(t, e) {
  if (e.dead) return false;
  if (e.def.air ? !t.s.air : t.s.ground === false) return false;
  if (e.def.camo && !e.revealed && !t.s.camo && !t.buff.camo) return false;
  return true;
}
function inRange(t, e, r) { return Math.hypot(e.x - t.x, e.y - t.y) <= r + e.def.r * 0.5; }
function progress(e) { return e.d - S.paths[e.path].len; }  // higher = closer to the exit
function pickTarget(t, range, filter) {
  let best = null, bv = -Infinity;
  for (const e of S.enemies) {
    if (!canTarget(t, e) || !inRange(t, e, range) || (filter && !filter(e))) continue;
    const v = progress(e);   // always the enemy closest to your core
    if (v > bv) { bv = v; best = e; }
  }
  return best;
}
function damage(e, amt, src, o = {}) {
  if (e.dead || amt <= 0) return;
  let a = amt * (src ? src.buff.dmg : 1);
  if (e.marked) a *= 1 + e.marked;
  if (e.brittleT > 0) a *= 1.25;
  if (o.boss && e.def.boss) a *= o.boss;
  if (o.airMul && e.def.air) a *= o.airMul;
  if (e.def.boss && MF.giant) a *= 2;
  if (MF.chill && e.slowT > 0) a *= 1.3;
  if (!o.fire && e.armor) { const arm = Math.max(0, e.armor - (o.ap || 0) - (src ? MF.ap : 0)); a = Math.max(a * 0.15, a - arm); }
  if (e.shield > 0) { const s = Math.min(e.shield, a); e.shield -= s; a -= s; }
  e.hp -= a; e.hitT = 0.08;
  if (MF.execute && !e.def.boss && e.hp > 0 && e.hp < e.maxHp * 0.12) e.hp = 0;
  if (o.stun) e.stunT = Math.max(e.stunT, e.def.boss ? o.stun * 0.2 : o.stun);
  if (o.slow) { e.slow = Math.max(e.slowT > 0 ? e.slow : 0, e.def.boss ? o.slow * 0.5 : o.slow); e.slowT = Math.max(e.slowT, o.slowDur || 1); }
  if (o.burn) { e.burn = Math.max(e.burnT > 0 ? e.burn : 0, o.burn * (src ? src.buff.dmg : 1)); e.burnT = Math.max(e.burnT, o.burnDur || 2); e.burnSrc = src; }
  if (o.brittle) e.brittleT = Math.max(e.brittleT, 3);
  if (e.hp <= 0) kill(e, src);
}
function kill(e, src) {
  e.dead = true; S.kills++;
  if (src) {
    src.kills++;
    const r = vetRank(src.kills);
    if (r > (src.rank || 0)) rankUp(src, r);
  }
  let bonus = 0;
  for (const t of S.towers) if (t.type === 'bounty' && Math.hypot(t.x - e.x, t.y - e.y) <= t.s.range) bonus = Math.max(bonus, t.s.bonus);
  const pay = Math.round(e.def.cash * CASH_MUL * (1 + bonus) * (S.idolT > 0 ? 2 : 1) * MF.cash);
  if (pay) { S.cash += pay; if (e.def.boss || bonus || S.idolT > 0 || e.def.special) S.fx.push({ kind: 'text', x: e.x, y: e.y, text: '+$' + pay, col: '#ffd23f', t: 0, life: 0.9, big: !!(e.def.boss || e.def.special) }); }
  if (e.def.special) { Arcade.tone(1200, 0.08, 'square', 0.1); Arcade.tone(1800, 0.14, 'square', 0.1, 0, 0.08); }
  for (let i = 0; i < (e.def.boss ? 24 : 6); i++) { const a = Math.random() * 7, v = 1 + Math.random() * 2.5; S.fx.push({ kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: e.def.col, t: 0, life: 0.35 + Math.random() * 0.3 }); }
  if (MF.chain && !e.leaked) {
    const x = e.x, y = e.y, dmg = 5 * hpScale(S.wave);
    S.timers.push({ at: S.t + 0.06, fn: () => {
      S.fx.push({ kind: 'blast', x, y, r: 1, col: '#ff5fd0', t: 0, life: 0.25 });
      for (const o of S.enemies) if (!o.dead && Math.hypot(o.x - x, o.y - y) <= 1 + o.def.r * 0.5) damage(o, dmg, null, { ap: 2 });
    } });
  }
  if (e.def.split) for (let i = 0; i < e.def.split; i++) { const c = spawnEnemy('runner', e.path, Math.max(0, e.d - i * 0.35)); c.hp = c.maxHp = c.maxHp * 0.8; }
  if (e.def.boss) { Arcade.noise(0.5, 0.3, 120); Arcade.buzz('boom'); } else popSound();
  hudDirty = true;
}
function rankUp(t, r) {
  t.rank = r; t.s = towerStats(t);
  if (t.type === 'mines') t.spots = mineSpots(t);
  S.fx.push({ kind: 'ring', x: t.x, y: t.y, r: 1.6, col: '#ffd23f', t: 0, life: 0.6, w: 4 });
  S.fx.push({ kind: 'text', x: t.x, y: t.y - 0.9, text: VET_NAMES[r].toUpperCase() + '!', col: '#ffd23f', t: 0, life: 1.4, big: true });
  for (let i = 0; i < 14; i++) { const a = i / 14 * 7; S.fx.push({ kind: 'spark', x: t.x, y: t.y, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 2.6, col: '#ffd23f', t: 0, life: 0.5 }); }
  Arcade.tone(660, 0.08, 'square', 0.08); Arcade.tone(990, 0.16, 'square', 0.08, 0, 0.09); Arcade.buzz('win');
  if (sheet && selected === t) renderSheet();
}
let lastPop = 0;
function popSound() { const n = performance.now(); if (n - lastPop < 45) return; lastPop = n; Arcade.tone(500 + Math.random() * 400, 0.05, 'square', 0.05, 200); }
let lastShot = {};
function shotSound(kind) {
  const n = performance.now(); if (n - (lastShot[kind] || 0) < 70) return; lastShot[kind] = n;
  switch (kind) {
    case 'bolt': Arcade.tone(900, 0.03, 'square', 0.03, 600); break;
    case 'boom': Arcade.noise(0.18, 0.12, 200); break;
    case 'zap': Arcade.tone(1400, 0.07, 'sawtooth', 0.04, 300); break;
    case 'snipe': Arcade.tone(200, 0.1, 'square', 0.07, 60); break;
    case 'thump': Arcade.tone(120, 0.12, 'sine', 0.12, 60); break;
    case 'frost': Arcade.tone(1800, 0.08, 'sine', 0.03, 1200); break;
  }
}
function explode(x, y, r, dmg, src, o) {
  S.fx.push({ kind: 'blast', x, y, r, col: o.col || '#ffd23f', t: 0, life: 0.3 });
  for (const e of S.enemies) if (!e.dead && !e.def.air && Math.hypot(e.x - x, e.y - y) <= r + e.def.r * 0.6) damage(e, dmg, src, o);
  shotSound('boom');
}

function step(dt) {
  S.t += dt;
  S.coreFlash = Math.max(0, S.coreFlash - dt * 2); S.shake *= Math.pow(0.02, dt);
  if (S.idolT > 0) S.idolT -= dt;
  for (let i = S.timers.length - 1; i >= 0; i--) if (S.timers[i].at <= S.t) { const tm = S.timers.splice(i, 1)[0]; tm.fn(); }
  if (S.running) for (const l of S.landmarks) if (!LANDMARKS[l.kind].waves && l.cd > 0) l.cd = Math.max(0, l.cd - dt);
  // the supply drone drifts across; tap it before it leaves
  if (S.running && S.droneAt && S.waveT >= S.droneAt) {
    const left = Math.random() < 0.5, y = rnd(S.top + 1.5, S.bot - 2.5);
    S.drone = { x: left ? -1 : COLS + 1, y, y0: y, vx: left ? 1.6 : -1.6, t: 0 }; S.droneAt = 0;
    Arcade.tone(700, 0.08, 'triangle', 0.1, 1000);
    if (markSeen('tip-drone')) showTip('Supply drone', 'Tap it before it flies away for a free bonus.', '#3dffa8');
  }
  if (S.drone) { const d = S.drone; d.t += dt; d.x += d.vx * dt; d.y = d.y0 + Math.sin(d.t * 2.2) * 0.5; if (d.t > 2 && (d.x < -1.5 || d.x > COLS + 1.5)) S.drone = null; }
  // buffs from Amplifiers and Sniper spotters
  for (const t of S.towers) { t.buff.dmg = 1; t.buff.rate = 1; t.buff.range = 1; t.buff.camo = false; t.buff.amp = false; }
  for (const a of S.towers) {
    if (a.type !== 'amp' && !(a.type === 'sniper' && a.s.spot)) continue;
    for (const t of S.towers) {
      if (t === a) continue;
      const d = Math.hypot(t.x - a.x, t.y - a.y);
      if (a.type === 'sniper') { if (d <= a.s.spot) t.buff.camo = true; continue; }
      if (d > a.s.range || TOWERS[t.type].base.support) continue;
      t.buff.amp = true; t.buff.dmg = Math.max(t.buff.dmg, 1 + a.s.buffDmg); t.buff.rate = Math.max(t.buff.rate, 1 + (a.s.buffRate || 0));
      t.buff.range = Math.max(t.buff.range, 1 + (a.s.buffRange || 0)); if (a.s.buffCamo) t.buff.camo = true;
    }
  }
  // team-wide mods
  {
    let gd = MF.dmg, gr = MF.rate;
    if (MF.synergy) gd += 0.06 * towerTypes();
    if (MF.momentum) gd += 0.03 * S.mods.filter((m) => m.id === 'momentum').reduce((a, m) => a + (m.n || 0), 0);
    if (MF.hoard) gd += Math.min(0.4, Math.floor(S.cash / 100) * 0.01);
    if (MF.stand && S.lives <= 30) gr += 0.5;
    if (MF.salvo && S.running && S.waveT < 6) gr *= 2;
    for (const t of S.towers) {
      let d = gd;
      if (MF.lone || MF.pack) {
        let n = 0; for (const o of S.towers) if (o !== t && Math.hypot(o.x - t.x, o.y - t.y) <= 2) n++;
        if (MF.lone && !n) d += 0.4;
        if (MF.pack) d += 0.08 * Math.min(5, n);
      }
      t.buff.dmg *= d; t.buff.rate *= gr; t.buff.range *= MF.range; if (MF.radar) t.buff.camo = true;
    }
  }
  // reveal and mark from Bounty Beacons
  for (const e of S.enemies) { e.revealed = false; e.marked = 0; }
  for (const b of S.towers) {
    if (b.type !== 'bounty' || !(b.s.reveal || b.s.mark)) continue;
    for (const e of S.enemies) if (Math.hypot(e.x - b.x, e.y - b.y) <= b.s.range) { if (b.s.reveal) e.revealed = true; if (b.s.mark) e.marked = Math.max(e.marked, b.s.mark); }
  }
  // spawning
  if (S.running) {
    S.waveT += dt;
    while (S.spawnQ.length && S.spawnQ[0].at <= S.waveT) { const q = S.spawnQ.shift(); spawnEnemy(q.type, q.path); }
  }
  // enemies
  for (const e of S.enemies) {
    if (e.dead) continue;
    if (e.hitT > 0) e.hitT -= dt;
    if (e.burnT > 0) { e.burnT -= dt; damage(e, e.burn * dt / (e.burnSrc ? e.burnSrc.buff.dmg : 1), e.burnSrc, { fire: true }); if (e.dead) continue; }
    if (e.slowT > 0) e.slowT -= dt;
    if (e.brittleT > 0) e.brittleT -= dt;
    let v = e.def.speed * (e.slowT > 0 ? 1 - e.slow : 1);
    if (e.stunT > 0) { e.stunT -= dt; v = 0; }
    e.d += v * dt;
    if (e.def.blink && e.stunT <= 0) { e.blinkT -= dt; if (e.blinkT <= 0) { e.blinkT = 3; S.fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.6, col: e.def.col, t: 0, life: 0.3 }); e.d += e.def.blink * (e.slowT > 0 ? 1 - e.slow : 1); } }
    if (e.def.heal) { e.healT -= dt; if (e.healT <= 0) { e.healT = 1; S.fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.8, col: '#3dffa8', t: 0, life: 0.5 });
      for (const o of S.enemies) if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) <= 1.8) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * e.def.heal); } }
    if (e.def.spawn) { e.spawnT -= dt; if (e.spawnT <= 0) {
      e.spawnT = e.def.spawn === 'mixed' ? 5 : 4;
      const kinds = e.def.spawn === 'mixed' ? ['phantom', 'drone', 'phantom'] : ['grunt', 'grunt'];
      kinds.forEach((k, i) => spawnEnemy(k, e.path, Math.max(0, e.d - 0.3 - i * 0.3), e.def.spawn === 'mixed' ? 1.5 : 1));
    } }
    const p = S.paths[e.path];
    if (e.d >= p.len) { e.dead = true; e.leaked = true; loseLives(e.def.dmg); continue; }
    const q = pointAt(p, e.d); e.x = q.x; e.y = q.y; e.a = q.a;
  }
  // towers
  for (const t of S.towers) towerAct(t, dt);
  // mines
  for (const m of S.mines) {
    if (m.gone) continue;
    for (const e of S.enemies) if (!e.dead && !e.def.air && Math.hypot(e.x - m.x, e.y - m.y) < 0.35 + e.def.r) {
      m.gone = true; const s = m.src.s;
      explode(m.x, m.y, s.splash, s.dmg, m.src, { slow: s.slow, slowDur: s.slowDur, col: '#f5ff6b', camoOk: true });
      if (s.cluster) for (let i = 0; i < s.cluster; i++) { const a = Math.random() * 7; explode(m.x + Math.cos(a) * 0.9, m.y + Math.sin(a) * 0.9, 0.7, s.dmg * 0.4, m.src, { col: '#f5ff6b' }); }
      break;
    }
  }
  S.mines = S.mines.filter((m) => !m.gone);
  // shots
  for (const p of S.shots) moveShot(p, dt);
  S.shots = S.shots.filter((p) => !p.done);
  for (const f of S.fx) f.t += dt;
  S.fx = S.fx.filter((f) => f.t < f.life);
  S.enemies = S.enemies.filter((e) => !e.dead);
  if (S.running && !S.spawnQ.length && !S.enemies.length && !S.over) endWave();
}
function loseLives(n) {
  S.lives = Math.max(0, S.lives - n); hudDirty = true;
  const el = document.querySelector('.lives'); el.classList.remove('hurt'); void el.offsetWidth; el.classList.add('hurt');
  const hf = $('hurtFlash'); hf.classList.remove('on'); void hf.offsetWidth; hf.classList.add('on');
  S.coreFlash = 1; S.shake = Math.max(S.shake, n >= 20 ? 14 : 4);
  Arcade.tone(160, 0.2, 'sawtooth', 0.12, 80); Arcade.buzz('nope');
  if (S.lives <= 0 && !S.over) gameOver();
}

function towerAct(t, dt) {
  const s = t.s, d = TOWERS[t.type];
  if (s.support) return;
  const range = s.range * t.buff.range, rate = s.rate * t.buff.rate * (t.frenzyT > 0 ? 2 : 1);
  if (t.frenzyT > 0) t.frenzyT -= dt;
  t.kick = Math.max(0, (t.kick || 0) - dt * 6);
  t.cd -= dt;
  if (t.type === 'laser') {
    const n = S.running ? s.beams : 0;
    const keep = (t.beams || []).filter((e) => !e.dead && canTarget(t, e) && inRange(t, e, range));
    while (keep.length < n) { const e = pickTarget(t, range, (x) => !keep.includes(x)); if (!e) break; keep.push(e); t.rampT = 0; }
    t.beams = keep.length ? keep : null;
    if (!t.beams) { t.rampT = 0; return; }
    t.rampT += dt;
    const mul = 1 + (s.ramp - 1) * Math.min(1, t.rampT / s.rampTime);
    for (const e of t.beams) damage(e, s.dmg * mul * dt, t, { fire: true });
    t.rot = Math.atan2(t.beams[0].y - t.y, t.beams[0].x - t.x);
    return;
  }
  if (t.type === 'flamer') {
    const e = pickTarget(t, range);
    if (!e) return;
    t.rot = Math.atan2(e.y - t.y, e.x - t.x);
    for (const o of S.enemies) {
      if (!canTarget(t, o) || !inRange(t, o, range)) continue;
      let da = Math.atan2(o.y - t.y, o.x - t.x) - t.rot; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) <= s.cone / 2 + 0.15) damage(o, s.dmg * dt, t, { fire: true, burn: s.burn, burnDur: s.burnDur });
    }
    if (Math.random() < dt * 30) { const a = t.rot + (Math.random() - 0.5) * s.cone, v = range * (1.6 + Math.random()); S.fx.push({ kind: 'flame', x: t.x, y: t.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: Math.random() < 0.5 ? '#ff8a3d' : '#ffd23f', t: 0, life: 0.4 }); }
    if (t.cd <= 0) { t.cd = 0.25; Arcade.noise(0.06, 0.03, 1200); }
    return;
  }
  if (t.type === 'mines') {
    if (!S.running || t.cd > 0) return;
    t.cd = 1 / rate;
    if (!t.spots.length || S.mines.filter((m) => m.src === t).length >= s.maxMines) return;
    const q = t.spots[Math.floor(Math.random() * t.spots.length)];
    S.mines.push({ x: q.x + (Math.random() - 0.5) * 0.3, y: q.y + (Math.random() - 0.5) * 0.3, src: t });
    return;
  }
  if (t.type === 'frost') {
    if (t.cd > 0) return;
    const any = S.enemies.some((e) => canTarget(t, e) && inRange(t, e, range));
    if (!any) return;
    t.cd = 1 / rate; t.pulses++;
    const freeze = s.freeze && t.pulses % 3 === 0;
    S.fx.push({ kind: 'ring', x: t.x, y: t.y, r: range, col: freeze ? '#ffffff' : '#9be7ff', t: 0, life: 0.45 });
    for (const e of S.enemies) {
      if (!canTarget(t, e) || !inRange(t, e, range)) continue;
      damage(e, s.dmg, t, { slow: s.slow, slowDur: s.slowDur, stun: freeze ? s.freeze : 0, ap: 1 });
      if (s.brittle) e.brittleT = Math.max(e.brittleT, s.slowDur);
    }
    shotSound('frost');
    return;
  }
  if (t.type === 'grav') {
    if (t.cd > 0) return;
    const hits = S.enemies.filter((e) => canTarget(t, e) && inRange(t, e, range));
    if (!hits.length) return;
    t.cd = 1 / rate; t.kick = 1;
    S.fx.push({ kind: 'ring', x: t.x, y: t.y, r: range, col: '#5a7dff', t: 0, life: 0.5, w: 3 });
    S.fx.push({ kind: 'blast', x: t.x, y: t.y, r: range * 0.5, col: '#5a7dff', t: 0, life: 0.35 });
    for (const e of hits) {
      e.d = Math.max(0, e.d - s.push * (e.def.boss ? 0.2 : 1));
      const q = pointAt(S.paths[e.path], e.d); e.x = q.x; e.y = q.y;
      damage(e, s.dmg, t, { stun: s.stun, ap: 2 });
    }
    Arcade.tone(110, 0.3, 'sine', 0.14, 40);
    return;
  }
  if (t.cd > 0) return;
  const e = pickTarget(t, range, s.minRange ? (x) => Math.hypot(x.x - t.x, x.y - t.y) >= s.minRange : null);
  if (!e) return;
  t.cd = 1 / rate; t.kick = 1;
  t.rot = Math.atan2(e.y - t.y, e.x - t.x);
  const o = { ap: s.ap, boss: s.boss, airMul: s.airMul, stun: s.stun, burn: s.burn, burnDur: s.burnDur, brittle: s.brittle };
  switch (t.type) {
    case 'venom': {
      o.col = d.col;
      const pool = S.enemies.filter((x) => x !== e && canTarget(t, x) && inRange(t, x, range));
      for (let i = 0; i < (s.multi || 1); i++) {
        const tg = i ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0] || e : e;
        S.shots.push({ kind: 'shell', x: t.x, y: t.y, vx: 0, vy: 0, target: tg, tx: tg.x, ty: tg.y, speed: 9, dmg: s.dmg, src: t, o, splash: s.splash, col: d.col, t: 0 });
      }
      Arcade.tone(260, 0.06, 'sine', 0.06, 520); break;
    }
    case 'ion': {
      const len = Math.min(range, 12) + 0.6, ca = Math.cos(t.rot), sa = Math.sin(t.rot), w = s.width || 0.45;
      for (const x of S.enemies) {
        if (!canTarget(t, x)) continue;
        const rx = x.x - t.x, ry = x.y - t.y, along = rx * ca + ry * sa;
        if (along < 0 || along > len) continue;
        if (Math.abs(-rx * sa + ry * ca) <= w + x.def.r * 0.6) damage(x, s.dmg, t, o);
      }
      t.ionFx = { t: S.t, x: t.x + ca * len, y: t.y + sa * len, w };
      S.shake = Math.max(S.shake, 3);
      Arcade.tone(180, 0.35, 'sawtooth', 0.1, 1400); Arcade.noise(0.25, 0.1, 600); break;
    }
    case 'needle':
    case 'bolt': {
      const n = s.multi;
      for (let i = 0; i < n; i++) {
        const a = t.rot + (i - (n - 1) / 2) * 0.12;
        S.shots.push({ kind: 'bolt', x: t.x, y: t.y, vx: Math.cos(a) * 15, vy: Math.sin(a) * 15, dmg: s.dmg, pierce: s.pierce, hit: new Set(), src: t, o, col: d.col, life: range / 15 + 0.15, t: 0 });
      }
      shotSound('bolt'); break;
    }
    case 'cannon':
      S.shots.push({ kind: 'shell', x: t.x, y: t.y, vx: 0, vy: 0, target: e, tx: e.x, ty: e.y, speed: 11, dmg: s.dmg, src: t, o, splash: s.splash, cluster: s.cluster, col: d.col, t: 0 });
      shotSound('thump'); break;
    case 'mortar':
      for (let i = 0; i < (s.multi || 1); i++) {
        const tx = e.x + (i ? (Math.random() - 0.5) * 1.6 : 0), ty = e.y + (i ? (Math.random() - 0.5) * 1.6 : 0);
        S.shots.push({ kind: 'mortar', x: t.x, y: t.y, sx: t.x, sy: t.y, tx, ty, dur: 0.75, dmg: s.dmg, src: t, o, splash: s.splash, col: d.col, t: 0, vx: 0, vy: 0 });
      }
      shotSound('thump'); break;
    case 'rocket':
      for (let i = 0; i < s.multi; i++) {
        const a = t.rot + (i - (s.multi - 1) / 2) * 0.5;
        S.shots.push({ kind: 'rocket', x: t.x, y: t.y, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, target: e, dmg: s.dmg, src: t, o, splash: s.splash, col: d.col, t: 0, life: 3 });
      }
      shotSound('thump'); break;
    case 'sniper':
      damage(e, s.dmg, t, o);
      S.fx.push({ kind: 'line', pts: [[t.x, t.y], [e.x, e.y]], col: '#c9f1ff', w: 2, t: 0, life: 0.12 });
      shotSound('snipe'); break;
    case 'tesla': {
      const hit = [e]; let cur = e;
      while (hit.length < s.chain) {
        let nx = null, nd = 1.9;
        for (const x of S.enemies) { if (hit.includes(x) || !canTarget(t, x)) continue; const dd = Math.hypot(x.x - cur.x, x.y - cur.y); if (dd < nd) { nd = dd; nx = x; } }
        if (!nx) break; hit.push(nx); cur = nx;
      }
      const pts = [[t.x, t.y]];
      for (const x of hit) { pts.push([(pts[pts.length - 1][0] + x.x) / 2 + (Math.random() - 0.5) * 0.4, (pts[pts.length - 1][1] + x.y) / 2 + (Math.random() - 0.5) * 0.4]); pts.push([x.x, x.y]); }
      for (const x of hit) damage(x, s.dmg, t, o);
      S.fx.push({ kind: 'line', pts, col: '#e0c4ff', w: 2.2, t: 0, life: 0.14 });
      shotSound('zap'); break;
    }
  }
}
function moveShot(p, dt) {
  p.t += dt;
  if (p.kind === 'bolt') {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t > p.life) { p.done = true; return; }
    for (const e of S.enemies) {
      if (e.dead || p.hit.has(e) || !canTarget(p.src, e)) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.def.r + 0.12) { p.hit.add(e); damage(e, p.dmg, p.src, p.o); if (--p.pierce <= 0) { p.done = true; return; } }
    }
  } else if (p.kind === 'shell') {
    if (p.target && !p.target.dead) { p.tx = p.target.x; p.ty = p.target.y; }
    const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy), mv = p.speed * dt;
    if (dd <= mv) {
      p.done = true; explode(p.tx, p.ty, p.splash, p.dmg, p.src, Object.assign({ col: '#ffd23f' }, p.o));
      if (p.cluster) for (let i = 0; i < p.cluster; i++) { const a = i * Math.PI / 2 + Math.random(); explode(p.tx + Math.cos(a) * 0.8, p.ty + Math.sin(a) * 0.8, 0.7, p.dmg * 0.5, p.src, Object.assign({ col: '#ffd23f' }, p.o)); }
    } else { p.vx = dx / dd * p.speed; p.vy = dy / dd * p.speed; p.x += p.vx * dt; p.y += p.vy * dt; }
  } else if (p.kind === 'mortar') {
    const k = Math.min(1, p.t / p.dur); p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k;
    if (k >= 1) { p.done = true; explode(p.tx, p.ty, p.splash, p.dmg, p.src, Object.assign({ col: '#ff8a3d' }, p.o)); }
  } else if (p.kind === 'rocket') {
    if (!p.target || p.target.dead) p.target = pickTarget(p.src, 99);
    if (p.t > p.life || !p.target) { p.done = true; return; }
    const sp = Math.min(12, 4 + p.t * 20), dx = p.target.x - p.x, dy = p.target.y - p.y, dd = Math.hypot(dx, dy);
    const turn = Math.min(1, dt * 9);
    p.vx += (dx / dd * sp - p.vx) * turn; p.vy += (dy / dd * sp - p.vy) * turn;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (Math.random() < 0.5) S.fx.push({ kind: 'spark', x: p.x, y: p.y, vx: 0, vy: 0, col: 'rgba(255,79,216,.6)', t: 0, life: 0.25 });
    if (dd < p.target.def.r + 0.15) {
      p.done = true;
      // rockets can hit drones: their blast hurts whatever is right there, ground or air
      const tgt = p.target;
      S.fx.push({ kind: 'blast', x: p.x, y: p.y, r: p.splash, col: '#ff4fd8', t: 0, life: 0.25 });
      for (const e of S.enemies) if (!e.dead && (e === tgt || (!!e.def.air === !!tgt.def.air && canTarget(p.src, e))) && Math.hypot(e.x - p.x, e.y - p.y) <= p.splash + e.def.r * 0.5) damage(e, p.dmg, p.src, p.o);
      shotSound('boom');
    }
  }
}

// ---------------------------------------------------------------- HUD
let hudDirty = true, shownCash = -1;
function updateHud() {
  $('lives').textContent = S.lives;
  $('cash').textContent = Math.floor(S.cash);
  $('wave').textContent = Math.max(1, S.wave + (S.running ? 0 : 1));
  $('waveOf').textContent = S.wave >= LAST_WAVE ? '' : '/' + LAST_WAVE;
  const play = $('playBtn');
  play.classList.toggle('speed', S.running);
  if (S.running) { $('playIco').innerHTML = '<path d="M3 5l8 7-8 7zM12 5l8 7-8 7z" fill="currentColor"/>'; $('playLabel').textContent = fmtSpeed(speed); }
  else { $('playIco').innerHTML = '<path d="M7 4l13 8-13 8z" fill="currentColor"/>'; $('playLabel').textContent = autoStart ? 'Auto' : 'Start'; }
  if (shownCash !== Math.floor(S.cash)) {
    shownCash = Math.floor(S.cash);
    document.querySelectorAll('.card').forEach((c) => { const k = towerCost(c.dataset.type); c.classList.toggle('poor', k > S.cash); const i = c.querySelector('i'); if (i.textContent !== '$' + k) i.textContent = '$' + k; });
    if (sheet && selected) refreshSheetCash();
  }
  updateModsBtn();
  hudDirty = false;
}
let bossShown = null;
function updateBossBar() {
  const b = S.enemies.find((e) => e.def.boss && !e.dead), el = $('bossBar');
  if (!b) { if (bossShown) { el.hidden = true; bossShown = null; } return; }
  if (bossShown !== b) { bossShown = b; el.hidden = false; $('bossName').textContent = b.def.name; }
  $('bossFill').style.width = (Math.max(0, b.hp / b.maxHp) * 100).toFixed(1) + '%';
  $('bossShield').style.width = b.shield > 0 ? (Math.min(1, b.shield / ((b.def.shield || 1) * b.maxHp / b.def.hp)) * 100).toFixed(1) + '%' : '0%';
}
function buildTray() {
  const tray = $('tray'); tray.innerHTML = '';
  for (const k of TOWER_ORDER) {
    const d = TOWERS[k], c = document.createElement('button');
    c.className = 'card'; c.dataset.type = k; c.style.setProperty('--c', d.col);
    c.innerHTML = `<canvas width="80" height="80"></canvas><b>${d.short || d.name.replace(' Tower', '')}</b><i>$${d.cost}</i>`;
    const g = c.querySelector('canvas').getContext('2d'); drawTower(g, k, 40, 40, 28);
    tray.appendChild(c);
    wireCard(c, k);
  }
}
let toastT = 0;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1300); }
let bannerT = 0;
function bannerShow(col, html, draw) {
  const el = $('banner');
  el.style.setProperty('--c', col);
  el.innerHTML = `<canvas width="80" height="80"></canvas><div>${html}</div>`;
  draw(el.querySelector('canvas').getContext('2d'));
  el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  clearTimeout(bannerT); bannerT = setTimeout(() => { el.hidden = true; }, 6500);
  el.onclick = () => { el.hidden = true; };
}
function showBanner(type) {
  const def = ENEMIES[type];
  bannerShow(def.col, `<b>NEW: ${def.name}</b>${def.desc}`, (g) => drawEnemyShape(g, def, 40, 40, def.boss ? 26 : 20, 0, 1, 0));
}
function showTip(title, text, col, kind) {
  bannerShow(col, `<b>${title}</b>${text}`, (g) => {
    if (kind) drawLandmark(g, { kind, cd: 0 }, 40, 40, 26, 0);
    else { g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.arc(40, 40, 24, 0, 7); g.stroke(); g.fillStyle = col; g.font = '800 34px "Exo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 40, 42); }
  });
}
function wavePop(n, boss) {
  const el = $('wavePop');
  el.innerHTML = boss ? `<small>BOSS WAVE</small>WAVE ${n}` : `WAVE ${n}`;
  el.classList.toggle('boss', !!boss);
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}

// ---------------------------------------------------------------- input: placing and selecting
function toWorld(cx, cy) { return { x: (cx - view.ox) / view.T, y: (cy - view.oy) / view.T }; }
function overMap(cx, cy) { const top = $('top').getBoundingClientRect().bottom, bot = $('bottom').getBoundingClientRect().top; return cy > top && cy < bot; }
function setPlacing(type) {
  placing = type ? { type, x: 0, y: 0, valid: false, show: false } : null;
  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('on', !!type && c.dataset.type === type));
  $('placeChip').hidden = !type;
  if (type) { $('placeText').innerHTML = `<b style="color:${TOWERS[type].col}">${TOWERS[type].name}</b> · tap or drag on the map`; closeSheet(); }
}
// the ghost sits right under your finger
function ghostAt(cx, cy) {
  const w = toWorld(cx, cy);
  placing.x = w.x; placing.y = w.y; placing.show = overMap(cx, cy);
  placing.valid = placing.show && canPlace(w.x, w.y) && S.cash >= towerCost(placing.type);
}
function tryPlace() {
  if (!placing || !placing.show) return false;
  const d = TOWERS[placing.type], cost = towerCost(placing.type);
  if (S.cash < cost) { toast('Not enough cash'); Arcade.buzz('nope'); return false; }
  if (!placing.valid) { toast('Can\'t build there'); Arcade.buzz('nope'); placing.show = false; return false; }
  S.cash -= cost; const t = addTower(placing.type, placing.x, placing.y, { spent: cost });
  S.fx.push({ kind: 'ring', x: t.x, y: t.y, r: 1, col: d.col, t: 0, life: 0.4, w: 3 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * 7; S.fx.push({ kind: 'spark', x: t.x, y: t.y, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2, col: d.col, t: 0, life: 0.3 }); }
  Arcade.tone(440, 0.06, 'square', 0.1, 880); Arcade.buzz('build');
  save(); setPlacing(null); hudDirty = true;
  return true;
}
function wireCard(c, type) {
  let st = null;
  c.addEventListener('pointerdown', (e) => { st = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: false, touch: e.pointerType !== 'mouse' }; });
  c.addEventListener('pointermove', (e) => {
    if (!st || st.id !== e.pointerId) return;
    if (!st.drag && st.y - e.clientY > 10 && Math.abs(e.clientX - st.x) < Math.abs(st.y - e.clientY) * 1.2) {
      st.drag = true; setPlacing(type); try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    if (st.drag) ghostAt(e.clientX, e.clientY);
  });
  c.addEventListener('pointerup', (e) => {
    if (!st) return;
    const s = st; st = null;
    if (s.drag) { tryPlace(); return; }
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) return;   // it was a scroll
    Arcade.buzz('click'); Arcade.tone(700, 0.04);
    if (placing && placing.type === type) { setPlacing(null); return; }
    openTowerInfo(type);
  });
  c.addEventListener('pointercancel', () => { st = null; });
}
let mapPtr = null;
cv.addEventListener('pointerdown', (e) => {
  if (!S || S.over) return;
  mapPtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (placing) { ghostAt(e.clientX, e.clientY); return; }
  // the supply drone is caught on touch, so it can't slip away
  const w = toWorld(e.clientX, e.clientY);
  if (S.drone && Math.hypot(S.drone.x - w.x, S.drone.y - w.y) < 1.1) { mapPtr = null; catchDrone(); }
});
cv.addEventListener('pointermove', (e) => {
  if (placing && (!mapPtr || mapPtr.id === e.pointerId)) { if (mapPtr || e.pointerType === 'mouse') ghostAt(e.clientX, e.clientY); }
});
cv.addEventListener('pointerup', (e) => {
  if (!mapPtr || mapPtr.id !== e.pointerId) return;
  const m = mapPtr; mapPtr = null;
  if (placing) { tryPlace(); return; }
  if (Math.hypot(e.clientX - m.x, e.clientY - m.y) > 12) return;
  const w = toWorld(e.clientX, e.clientY);
  const near = (list, pad) => { let hit = null, hd = Infinity; for (const o of list) { const d = Math.hypot(o.x - w.x, o.y - w.y); if (d < (o.r || 0) + pad && d < hd) { hd = d; hit = o; } } return hit; };
  const l = near(S.landmarks, 0.4);
  if (l) {
    if (landmarkReady(l) && landmarkUsable(l)) { closeSheet(); useLandmark(l); } else { Arcade.buzz('click'); Arcade.tone(600, 0.04); openLandmark(l); }
    return;
  }
  const t = near(S.towers, 0.75);
  if (t) { Arcade.buzz('click'); Arcade.tone(600, 0.04); openTower(t); return; }
  const k = near(S.rocks, 0.3);
  if (k) { Arcade.buzz('click'); Arcade.tone(500, 0.04); openRock(k); return; }
  closeSheet();
});
cv.addEventListener('pointercancel', () => { mapPtr = null; });
$('placeCancel').onclick = () => { Arcade.buzz('click'); setPlacing(null); };

// ---------------------------------------------------------------- landmark and rubble sheets
function openLandmark(l) {
  closeSheet();
  const d = LANDMARKS[l.kind], ready = landmarkReady(l);
  const why = !ready ? (d.waves ? `Recharges in ${l.cd} wave${l.cd === 1 ? '' : 's'}.` : `Recharges in ${Math.ceil(l.cd)}s of wave time.`)
    : l.kind === 'medbay' ? 'You\'re at full health.' : 'Ready. Use it during a wave.';
  const s = Arcade.sheet('', `<div class="tw-head"><canvas width="92" height="92"></canvas><div><b style="color:${d.col}">${d.name}</b><span>${d.desc}</span></div></div>
    <p class="lm-state ${ready ? 'ready' : ''}">${why}</p>`, { clear: true });
  drawLandmark(s.el.querySelector('canvas').getContext('2d'), Object.assign({}, l), 46, 46, 30, S.t);
}
function openRock(k) {
  closeSheet();
  const s = Arcade.sheet('', `<div class="tw-head"><canvas width="92" height="92"></canvas><div><b>Rubble</b><span>Blocks building</span></div>
    <button class="buy" id="clearBtn">Clear $${ROCK_COST}</button></div>`, { clear: true });
  drawRock(s.el.querySelector('canvas').getContext('2d'), 46, 46, 30, k.seed);
  const b = s.el.querySelector('#clearBtn');
  if (S.cash < ROCK_COST) b.classList.add('poor');
  b.onclick = () => {
    if (S.cash < ROCK_COST) { toast('Not enough cash'); Arcade.buzz('nope'); return; }
    S.cash -= ROCK_COST; S.rocks = S.rocks.filter((r) => r !== k); bgCanvas = null;
    for (let i = 0; i < 14; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 2; S.fx.push({ kind: 'spark', x: k.x, y: k.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: '#9a92c8', t: 0, life: 0.45 }); }
    Arcade.noise(0.2, 0.15, 300); Arcade.buzz('build'); hudDirty = true; save(); s.close();
  };
}

// ---------------------------------------------------------------- tower sheet
function openTower(t) {
  selected = t;
  if (sheet) { renderSheet(); return; }
  if (Arcade.openSheet) Arcade.openSheet.close(true);
  sheet = Arcade.sheet('', '<div id="twBody"></div>', { clear: true, cls: 'tw-sheet', onClose: () => { sheet = null; selected = null; } });
  renderSheet();
}
// tap a card in the build bar: what the tower does, then build it
function openTowerInfo(type) {
  closeSheet();
  const d = TOWERS[type], cost = towerCost(type);
  const fake = { type, a: 0, b: 0, kills: 0, buff: { dmg: 1, rate: 1, range: 1, camo: false } }; fake.s = towerStats(fake);
  const tops = d.paths.map((p, i) => `<span style="--c:${i ? '#3dffa8' : '#35f0ff'}">${p[2].n}</span>`).join('');
  const s = Arcade.sheet('', `<div class="tw-head"><canvas width="92" height="92"></canvas><div><b style="color:${d.col}">${d.name}</b><span>${d.role}</span></div>
      <button class="buy${S.cash < cost ? ' poor' : ''}" id="buildBtn">Build $${cost}</button></div>
    <div class="tw-stats">${statsLine(fake)}</div>
    <p class="tw-desc">${TOWER_DESC[type] || ''}</p>
    <div class="tw-tops"><em>Best upgrades</em>${tops}</div>`, { clear: true, cls: 'tw-info' });
  drawTower(s.el.querySelector('canvas').getContext('2d'), type, 46, 46, 32);
  s.el.querySelector('#buildBtn').onclick = () => {
    if (S.cash < towerCost(type)) { toast('Not enough cash'); Arcade.buzz('nope'); return; }
    Arcade.buzz('click'); s.close(); setPlacing(type);
  };
}
function closeSheet() { if (sheet) sheet.close(); else if (Arcade.openSheet && !menuOpen()) Arcade.openSheet.close(); }
function statsLine(t) {
  const s = t.s, out = [], f = (n) => (Math.round(n * 10) / 10).toString();
  const chip = (k, v) => out.push(`<span><em>${k}</em>${v}</span>`);
  if (s.support) {
    if (t.type === 'amp') { chip('DMG', '+' + Math.round(s.buffDmg * 100) + '%'); if (s.buffRate) chip('RATE', '+' + Math.round(s.buffRate * 100) + '%'); }
    else chip('CASH', '+' + Math.round(s.bonus * 100) + '%');
    chip('FIELD', f(s.range));
    return out.join('');
  }
  const dps = t.type === 'flamer' || t.type === 'laser';
  chip(dps ? 'DPS' : 'DMG', f(s.dmg * t.buff.dmg) + (s.multi > 1 ? '×' + s.multi : ''));
  if (!dps) chip('RATE', f(s.rate * t.buff.rate) + '/s');
  chip('RANGE', s.range > 50 ? 'Map' : f(s.range * t.buff.range));
  const tags = [];
  if (s.air) tags.push('Air'); if (s.camo || t.buff.camo) tags.push('Camo');
  if (tags.length) out.push(`<span class="tag">${tags.join(' · ')}</span>`);
  return out.join('');
}
function renderSheet() {
  if (!sheet || !selected) return;
  const t = selected, d = TOWERS[t.type], body = sheet.el.querySelector('#twBody');
  if (!body) return;
  const pathHTML = (pi) => {
    const lvl = pi ? t.b : t.a, other = pi ? t.a : t.b, up = d.paths[pi][lvl];
    const locked = lvl < 3 && lvl + other >= 4;
    const col = pi ? '#3dffa8' : '#35f0ff';
    const name = lvl >= 3 ? d.paths[pi][2].n : up.n, what = lvl >= 3 ? 'Maxed' : locked ? 'Locked' : up.d;
    const btn = lvl >= 3 || locked ? '<button disabled>—</button>' : `<button data-up="${pi}" class="${S.cash < upCost(up.c) ? 'poor' : ''}">$${upCost(up.c)}</button>`;
    return `<div class="path${lvl >= 3 || locked ? ' done' : ''}" style="--c:${col}"><div class="pips">${[0, 1, 2].map((i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div>
      <b>${name}</b><p>${what}</p>${btn}</div>`;
  };
  const sell = Math.round(t.spent * 0.7);
  const r = vetRank(t.kills), next = VET[r + 1], k = t.kills;
  const vet = d.base.support ? '' : `<div class="vet"><div class="vet-top"><b>${'<i></i>'.repeat(r) || ''}${VET_NAMES[r]}</b><span>${k} kill${k === 1 ? '' : 's'}${next ? ' · ' + (next - k) + ' to ' + VET_NAMES[r + 1] : ''}</span></div>
      <div class="vet-bar"><i style="width:${next ? Math.min(100, (k - VET[r]) / (next - VET[r]) * 100).toFixed(1) : 100}%"></i></div>
      <p>${r ? `+${12 * r}% dmg, +${6 * r}% speed${next ? '. ' : ''}` : ''}${next ? 'Next rank: more damage and speed' : 'Top rank'}</p></div>`;
  body.innerHTML = `<div class="tw-head"><canvas width="92" height="92"></canvas><div><b>${d.name}</b><span>${d.role}</span></div>
    <button class="sell" id="sellBtn">Sell $${sell}</button></div>
    <div class="tw-stats">${statsLine(t)}</div>
    ${vet}
    <div class="paths">${pathHTML(0)}${pathHTML(1)}</div>`;
  drawTower(body.querySelector('canvas').getContext('2d'), t.type, 46, 46, 32, t.rot, t.a, t.b);
  body.querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => upgrade(t, +b.dataset.up); });
  $('sellBtn').onclick = () => {
    S.cash += sell; S.towers = S.towers.filter((x) => x !== t); S.mines = S.mines.filter((m) => m.src !== t);
    for (let i = 0; i < 10; i++) { const a = Math.random() * 7; S.fx.push({ kind: 'spark', x: t.x, y: t.y, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, col: '#ffd23f', t: 0, life: 0.4 }); }
    S.fx.push({ kind: 'text', x: t.x, y: t.y, text: '+$' + sell, col: '#ffd23f', t: 0, life: 0.9 });
    Arcade.tone(300, 0.1, 'triangle', 0.12, 600); Arcade.buzz('build'); closeSheet(); save(); hudDirty = true;
  };
}
// while the sheet is open, cash changes only recolour the buttons (re-rendering would eat taps)
function refreshSheetCash() {
  const t = selected, d = TOWERS[t.type];
  sheet.el.querySelectorAll('[data-up]').forEach((b) => { const pi = +b.dataset.up, up = d.paths[pi][pi ? t.b : t.a]; if (up) b.classList.toggle('poor', S.cash < upCost(up.c)); });
}
function upgrade(t, pi) {
  const d = TOWERS[t.type], lvl = pi ? t.b : t.a, up = d.paths[pi][lvl];
  if (!up || lvl >= 3 || t.a + t.b >= 4) return;
  const c = upCost(up.c);
  if (S.cash < c) { toast('Not enough cash'); Arcade.buzz('nope'); return; }
  S.cash -= c; t.spent += c;
  if (pi) t.b++; else t.a++;
  t.s = towerStats(t); t.born = S.t - 0.12;
  if (t.type === 'mines') t.spots = mineSpots(t);
  S.fx.push({ kind: 'ring', x: t.x, y: t.y, r: 1.2, col: d.col, t: 0, life: 0.5, w: 3 });
  for (let i = 0; i < 8; i++) S.fx.push({ kind: 'spark', x: t.x + rnd(-0.4, 0.4), y: t.y, vx: 0, vy: -rnd(1.5, 3), col: pi ? '#3dffa8' : '#35f0ff', t: 0, life: 0.5 });
  Arcade.tone(523, 0.08, 'square', 0.1); Arcade.tone(784, 0.12, 'square', 0.1, 0, 0.08); Arcade.buzz('win');
  save(); hudDirty = true; renderSheet();
}

// ---------------------------------------------------------------- mod shop and packs
function maybeAuto() {
  if (autoStart) setTimeout(() => { if (S && !S.running && !S.over && !menuOpen() && !S.packs && !(Arcade.openSheet && Arcade.openSheet !== sheet)) startWave(); }, 900);
}
function modCard(id, foot, extra = '') {
  const m = MODS[id], r = RARITY[m.r];
  return `<div class="mod" style="--c:${r.col}"><i class="mod-r">${r.name}</i><svg viewBox="0 0 24 24">${MOD_ICONS[m.ico]}</svg><b>${m.n}</b><p>${m.d}</p>${extra}${foot}</div>`;
}
function slotsHTML(sellable) {
  let h = '';
  for (let i = 0; i < MOD_SLOTS; i++) {
    const m = S.mods[i];
    if (!m) { h += '<div class="slot empty"></div>'; continue; }
    const d = MODS[m.id];
    h += `<button class="slot" data-slot="${i}" style="--c:${RARITY[d.r].col}"><svg viewBox="0 0 24 24">${MOD_ICONS[d.ico]}</svg><b>${d.n}</b></button>`;
  }
  return `<div class="slots">${h}</div><div class="slot-info" id="slotInfo">${S.mods.length ? 'Tap a mod to see it or sell it' : 'Empty: buy mods below or win packs'}</div>`;
}
function wireSlots(root, rerender) {
  root.querySelectorAll('[data-slot]').forEach((b) => {
    b.onclick = () => {
      const i = +b.dataset.slot, m = S.mods[i], d = MODS[m.id], now = modNow(m);
      root.querySelectorAll('[data-slot]').forEach((x) => x.classList.toggle('on', x === b));
      const info = root.querySelector('#slotInfo');
      info.innerHTML = `<span><b style="color:${RARITY[d.r].col}">${d.n}</b> ${d.d}${now ? ` <em>${now}</em>` : ''}</span><button class="sell" id="modSell">Sell $${modSell(m.id)}</button>`;
      info.querySelector('#modSell').onclick = () => { sellMod(i); rerender(); };
      Arcade.buzz('click');
    };
  });
}
let shopSheet = null;
function openShop() {
  closeSheet();
  shopSheet = Arcade.sheet('MODS', '<div id="shopBody"></div>', { cls: 'shop-sheet', onClose: () => { shopSheet = null; maybeAuto(); } });
  renderShop();
}
function renderShop() {
  if (!shopSheet) return;
  const body = shopSheet.el.querySelector('#shopBody'), st = S.stock, full = S.mods.length >= MOD_SLOTS;
  let shop;
  if (S.running) shop = '<p class="shop-closed">The shop opens between waves</p>';
  else {
    const offers = st.offers.map((id, i) => id ? modCard(id, `<button class="buy${S.cash < modPrice(id) || full ? ' poor' : ''}" data-buy="${i}">$${modPrice(id)}</button>`)
      : '<div class="mod sold"><b>Sold</b></div>').join('');
    const pack = st.pack ? `<button class="pack-offer${S.cash < PACK_COST ? ' poor' : ''}" id="buyPack"><span class="pk"><i></i><i></i><i></i></span><span><b>Mod pack</b><small>Pick 1 of 3</small></span><em>$${PACK_COST}</em></button>` : '';
    shop = `<div class="mods3">${offers}</div>${pack}<div class="shop-row"><span>${full ? 'Slots full: sell a mod to buy' : 'New stock every wave'}</span><button class="reroll${S.cash < rerollCost() ? ' poor' : ''}" id="reroll">Reroll $${rerollCost()}</button></div>`;
  }
  const free = S.packs > 0 && !S.running ? `<button class="go free-pack" id="freePack">Open free pack${S.packs > 1 ? ' ×' + S.packs : ''}</button>` : '';
  body.innerHTML = `${free}<h3>YOUR MODS <small>${S.mods.length}/${MOD_SLOTS}</small></h3>${slotsHTML(true)}<h3>SHOP <small class="cashy">$${Math.floor(S.cash)}</small></h3>${shop}`;
  wireSlots(body, renderShop);
  body.querySelectorAll('[data-buy]').forEach((b) => {
    b.onclick = () => {
      const i = +b.dataset.buy, id = st.offers[i];
      if (S.mods.length >= MOD_SLOTS) { toast('Slots full: sell a mod first'); Arcade.buzz('nope'); return; }
      if (S.cash < modPrice(id)) { toast('Not enough cash'); Arcade.buzz('nope'); return; }
      S.cash -= modPrice(id); st.offers[i] = null; gainMod(id); renderShop();
    };
  });
  const bp = body.querySelector('#buyPack');
  if (bp) bp.onclick = () => {
    if (S.cash < PACK_COST) { toast('Not enough cash'); Arcade.buzz('nope'); return; }
    S.cash -= PACK_COST; st.pack = false; hudDirty = true; save(); openPack(false);
  };
  const rr = body.querySelector('#reroll');
  if (rr) rr.onclick = () => {
    const c = rerollCost();
    if (S.cash < c) { toast('Not enough cash'); Arcade.buzz('nope'); return; }
    S.cash -= c; S.stock = Object.assign(rollStock(st.rerolls + 1), { pack: st.pack }); hudDirty = true; save();
    Arcade.tone(700, 0.05, 'square', 0.06, 1000); Arcade.buzz('click'); renderShop();
  };
  const fp = body.querySelector('#freePack');
  if (fp) fp.onclick = () => openPack(true);
}
// A pack: three mods, take one (or skip). Free packs come every 5 waves; you can also buy one.
function openPack(free) {
  if (free && S.packs <= 0) return;
  const picks = drawMods(null, 3, ownedIds());
  if (free) { S.packs--; save(); }
  closeSheet();
  Arcade.tone(400, 0.08, 'triangle', 0.1, 800); Arcade.tone(800, 0.15, 'triangle', 0.1, 1200, 0.08); Arcade.buzz('win');
  const s = Arcade.sheet(free ? 'FREE MOD PACK' : 'MOD PACK', '<div id="packBody"></div>', { cls: 'shop-sheet', onClose: () => {
    updateModsBtn();
    if (!free) setTimeout(() => { if (!Arcade.openSheet && !S.over) openShop(); }, 250);   // bought in the shop: back to it
    else if (S.packs > 0 && !S.running) setTimeout(() => { if (!Arcade.openSheet) openPack(true); }, 300); else maybeAuto();
  } });
  const render = () => {
    const full = S.mods.length >= MOD_SLOTS, body = s.el.querySelector('#packBody');
    body.innerHTML = `<p class="pack-note">${full ? 'Slots full: sell a mod below to make room' : 'Pick one. It powers up every tower.'}</p>
      <div class="mods3 pack">${picks.map((id, i) => modCard(id, `<button class="buy${full ? ' poor' : ''}" data-take="${i}">Take</button>`)).join('')}</div>
      <h3>YOUR MODS <small>${S.mods.length}/${MOD_SLOTS}</small></h3>${slotsHTML(true)}
      <button class="go alt" id="skipPack">Skip</button>`;
    body.querySelectorAll('.mods3 .mod').forEach((el, i) => { el.style.animationDelay = (i * 0.08) + 's'; });
    wireSlots(body, render);
    body.querySelectorAll('[data-take]').forEach((b) => {
      b.onclick = () => {
        if (S.mods.length >= MOD_SLOTS) { toast('Slots full: sell a mod first'); Arcade.buzz('nope'); return; }
        gainMod(picks[+b.dataset.take]); s.close();
      };
    });
    body.querySelector('#skipPack').onclick = () => { Arcade.buzz('click'); s.close(); };
  };
  render();
}
function updateModsBtn() {
  const el = $('modSlots'); if (!el || !S) return;
  el.innerHTML = Array.from({ length: MOD_SLOTS }, (_, i) => { const m = S.mods[i]; return `<i${m ? ` style="--c:${RARITY[MODS[m.id].r].col}" class="on"` : ''}></i>`; }).join('');
  const fresh = S.packs > 0 && !S.running;
  $('modsBtn').classList.toggle('glow', fresh);
  $('modBadge').hidden = !fresh;
}
$('modsBtn').onclick = () => { if (!S || S.over) return; Arcade.buzz('click'); Arcade.tone(700, 0.04); if (placing) setPlacing(null); openShop(); };

// ---------------------------------------------------------------- play button, menu, screens
// The play button: tap to start a wave (or, mid-wave, to flip between x1 and your fast speed).
// Press and drag up or down on it to dial the speed anywhere from x0.25 to x8.
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
const SPEED_STEP = 20;   // px of drag per notch
let fastSpeed = 2;
const fmtSpeed = (v) => 'x' + ({ 0.25: '¼', 0.5: '½', 0.75: '¾' }[v] || v);
function setSpeed(v, quiet) {
  if (v === speed) return;
  speed = v; if (v > 1) fastSpeed = v;
  if (!quiet) { Arcade.tone(360 + SPEEDS.indexOf(v) * 70, 0.03, 'square', 0.05); Arcade.buzz('click'); }
  updateHud(); drawSpeedPop();
}
function drawSpeedPop() {
  const el = $('speedPop'); if (el.hidden) return;
  const i = SPEEDS.indexOf(speed), n = SPEEDS.length;
  el.querySelector('b').textContent = fmtSpeed(speed);
  el.querySelector('.sp-fill').style.height = ((i + 0.5) / n * 100).toFixed(1) + '%';
  el.querySelectorAll('.sp-tick').forEach((t, k) => t.classList.toggle('on', k <= i));
}
{
  const btn = $('playBtn'), pop = $('speedPop');
  pop.querySelector('.sp-track').innerHTML = '<i class="sp-fill"></i>' + SPEEDS.map((v, k) => `<span class="sp-tick" style="bottom:${((k + 0.5) / SPEEDS.length * 100).toFixed(1)}%">${[0.25, 1, 2, 4, 8].includes(v) ? fmtSpeed(v) : ''}</span>`).join('');
  let st = null;
  btn.addEventListener('pointerdown', (e) => {
    if (!S || S.over) return;
    st = { id: e.pointerId, y: e.clientY, i0: Math.max(0, SPEEDS.indexOf(speed)), drag: false };
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  btn.addEventListener('pointermove', (e) => {
    if (!st || st.id !== e.pointerId) return;
    const dy = st.y - e.clientY;
    if (!st.drag && Math.abs(dy) > 8) { st.drag = true; st.y = e.clientY; pop.hidden = false; drawSpeedPop(); return; }
    if (!st.drag) return;
    const i = Math.max(0, Math.min(SPEEDS.length - 1, st.i0 + Math.round(dy / SPEED_STEP)));
    setSpeed(SPEEDS[i]);
  });
  const end = (e) => {
    if (!st || st.id !== e.pointerId) return;
    const s0 = st; st = null;
    if (s0.drag) { setTimeout(() => { pop.hidden = true; }, 350); return; }
    if (e.type === 'pointercancel') return;
    Arcade.buzz('click');
    if (!S.running) { if (placing) setPlacing(null); startWave(); return; }
    setSpeed(speed === 1 ? fastSpeed : 1);
  };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
}
let menuSheet = null;
const menuOpen = () => !!menuSheet;
$('menuBtn').onclick = () => {
  Arcade.buzz('click'); closeSheet();
  menuSheet = Arcade.menu(`<div class="arc-group">
      <button class="arc-row" data-set2="auto"><b>Auto-start waves</b><span class="arc-switch${autoStart ? ' on' : ''}"><i></i></span></button>
      <button class="arc-row link" id="mGuide"><b>Enemy guide</b></button>
      <button class="arc-row link" id="mLand"><b>${LANDMARKS_ON ? 'Landmarks and surprises' : 'Surprises'}</b></button>
      <button class="arc-row danger" id="mRestart"><b>New game on a new map</b></button></div>`, (s) => {
    s.el.querySelector('[data-set2]').onclick = (ev) => { autoStart = !autoStart; try { localStorage.setItem('siege-auto', autoStart ? '1' : ''); } catch (e) { /* ignore */ } ev.currentTarget.querySelector('.arc-switch').classList.toggle('on', autoStart); Arcade.buzz('click'); updateHud(); };
    s.el.querySelector('#mGuide').onclick = () => { s.close(); openGuide(); };
    s.el.querySelector('#mLand').onclick = () => { s.close(); openMapGuide(); };
    const r = s.el.querySelector('#mRestart');
    r.onclick = () => {
      if (!r.dataset.sure) { r.dataset.sure = '1'; r.querySelector('b').textContent = 'Tap again: this run will be lost'; Arcade.buzz('nope'); return; }
      s.close(); startRun();
    };
  });
  const orig = menuSheet.close; menuSheet.close = (i) => { menuSheet = null; orig(i); };
};
$('waveBtn').onclick = () => { Arcade.buzz('click'); openGuide(); };
function openGuide() {
  const rows = Object.keys(ENEMIES).map((k) => {
    const e = ENEMIES[k], known = seen.has(k);
    return `<div class="guide-row"><canvas width="80" height="80" data-e="${k}" class="${known ? '' : 'lock'}"></canvas><div><b>${known ? e.name : '???'}</b> <span style="color:#aab1d6;font-size:12px">${e.special ? 'now and then' : 'from wave ' + e.first}</span>
      <p>${known ? `${e.desc} Pays $${Math.round(e.cash * CASH_MUL)}.` : 'You haven\'t met this one yet.'}</p></div></div>`;
  }).join('');
  const s = Arcade.sheet('ENEMIES', rows);
  s.el.querySelectorAll('canvas[data-e]').forEach((c) => { const d = ENEMIES[c.dataset.e]; drawEnemyShape(c.getContext('2d'), d, 40, 40, d.boss ? 26 : 20, 0, 1, 0); });
}
function openMapGuide() {
  const rows = Object.entries(LANDMARKS).map(([k, d]) => `<div class="guide-row"><canvas width="80" height="80" data-l="${k}"></canvas><div><b style="color:${d.col}">${d.name}</b>
      <span style="color:#aab1d6;font-size:12px">${d.waves ? 'every ' + d.waves + ' waves' : 'recharge ' + d.cd + 's'}</span><p>${d.desc}</p></div></div>`).join('');
  const s = Arcade.sheet(LANDMARKS_ON ? 'LANDMARKS' : 'SURPRISES', `${LANDMARKS_ON ? `<p class="guide-note">Every map is new: a different lane, rubble to clear, and 3 of these landmarks. Tap a landmark when it says TAP. Recharge time only counts during waves.</p>${rows}` : '<p class="guide-note">Every map is new: a different lane and rubble to clear.</p>'}
    <div class="guide-row"><canvas width="80" height="80" data-x="drone"></canvas><div><b style="color:#3dffa8">Supply drone</b><p>Sometimes flies across during a wave. Tap it for a free air strike, freeze, health, frenzy or recharge.</p></div></div>
    <div class="guide-row"><canvas width="80" height="80" data-x="gold"></canvas><div><b style="color:#ffd23f">Gilded Bug</b><p>Sometimes scuttles down the lane. Harmless, fast, and pays $${Math.round(ENEMIES.gold.cash * CASH_MUL)} if you catch it.</p></div></div>
    <div class="guide-row"><canvas width="80" height="80" data-x="rock"></canvas><div><b>Rubble</b><p>Blocks building. Tap it to clear it for $${ROCK_COST}.</p></div></div>`);
  s.el.querySelectorAll('canvas[data-l]').forEach((c) => drawLandmark(c.getContext('2d'), { kind: c.dataset.l, cd: 0 }, 40, 40, 24, 0));
  const g = (x) => s.el.querySelector(`canvas[data-x="${x}"]`).getContext('2d');
  drawEnemyShape(g('gold'), ENEMIES.gold, 40, 40, 18, 0, 1, 0);
  drawRock(g('rock'), 40, 40, 24, 7);
  const d = g('drone'); d.strokeStyle = '#3dffa8'; d.lineWidth = 3; d.strokeRect(24, 30, 32, 28); d.beginPath(); d.moveTo(24, 44); d.lineTo(56, 44); d.moveTo(40, 30); d.lineTo(40, 58); d.moveTo(28, 30); d.lineTo(18, 20); d.moveTo(52, 30); d.lineTo(62, 20); d.stroke();
}
function showStart() {
  const scr = $('screen'), saved = loadSave(), best = Arcade.best(BEST_KEY);
  scr.hidden = false;
  scr.innerHTML = `<div class="start"><div class="logo"><svg viewBox="0 0 64 64" width="64" height="64"><path d="M6 50C20 50 16 18 32 18s12 32 26 32" fill="none" stroke="#ff8a3d" stroke-width="4" stroke-linecap="round"/><circle cx="18" cy="22" r="5" fill="#35f0ff"/><circle cx="46" cy="28" r="5" fill="#ff4fd8"/><circle cx="32" cy="46" r="5" fill="#3dffa8"/></svg></div>
    <h1>NEON SIEGE</h1><p class="sub">Hold the lane for ${LAST_WAVE} waves.<br>Every game is a new map.${best ? `<br><b class="best">Best: wave ${best}</b>` : ''}</p>
    ${saved ? `<button class="go" id="contBtn">Continue · wave ${saved.wave + 1}<small>${saved.lives} health · $${Math.floor(saved.cash)}${saved.mods && saved.mods.length ? ' · ' + saved.mods.length + ' mod' + (saved.mods.length > 1 ? 's' : '') : ''}</small></button>` : ''}
    <button class="go${saved ? ' alt' : ''}" id="newBtn">New game</button></div>`;
  if (saved) $('contBtn').onclick = () => { Arcade.buzz('click'); scr.hidden = true; if (!S || S.over || S.map.pts !== saved.map.pts) resume(saved); afterStart(); };
  const nb = $('newBtn');
  nb.onclick = () => {
    if (saved && !nb.dataset.sure) { nb.dataset.sure = '1'; nb.textContent = 'Tap again to replace your save'; Arcade.buzz('nope'); return; }
    Arcade.buzz('click'); startRun();
  };
}
function startRun() { $('screen').hidden = true; newRun(); save(); afterStart(); }
function afterStart() {
  speed = 1; selected = null; setPlacing(null); shownCash = -1; bossShown = null; $('bossBar').hidden = true; layout(); updateHud();
  if (markSeen('tip-landmarks') && S.landmarks.length) { const l = S.landmarks[0]; showTip('Landmarks', `Glowing buildings on the map are yours to use, like this ${LANDMARKS[l.kind].name}. Tap one when it says TAP.`, LANDMARKS[l.kind].col, l.kind); }
}
function gameOver() {
  S.over = true; S.running = false; save();
  Arcade.best(BEST_KEY, S.wave - 1);
  Arcade.tone(300, 0.5, 'sawtooth', 0.15, 60); Arcade.buzz('lose');
  closeSheet(); setPlacing(null);
  const scr = $('screen'); scr.hidden = false;
  scr.innerHTML = `<div class="end"><h1 class="lose">OVERRUN</h1><div class="big">${S.wave}</div><p class="sub">waves reached · ${S.kills} enemies defeated<br>best: wave ${Arcade.best(BEST_KEY)}</p>
    <button class="go" id="retryBtn">Try again on a new map</button><button class="go alt" id="homeBtn">Main screen</button></div>`;
  $('retryBtn').onclick = () => { Arcade.buzz('click'); startRun(); };
  $('homeBtn').onclick = () => { Arcade.buzz('click'); showStart(); };
}
function showWin() {
  Arcade.tone(523, 0.15, 'triangle', 0.15); Arcade.tone(659, 0.15, 'triangle', 0.15, 0, 0.15); Arcade.tone(784, 0.3, 'triangle', 0.15, 0, 0.3); Arcade.buzz('win');
  const scr = $('screen'); scr.hidden = false;
  scr.innerHTML = `<div class="end"><h1 class="win">VICTORY</h1><p class="sub">You held all ${LAST_WAVE} waves with ${S.lives} health left.</p>
    <button class="go" id="freeBtn">Keep going (freeplay)</button><button class="go alt" id="homeBtn">Main screen</button></div>`;
  $('freeBtn').onclick = () => { scr.hidden = true; S.freeplay = true; save(); updateHud(); };
  $('homeBtn').onclick = () => { S.over = true; save(); showStart(); };
}

// ---------------------------------------------------------------- loop
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!S) return;
  const paused = menuOpen() || (Arcade.openSheet && Arcade.openSheet !== sheet) || !$('screen').hidden || document.hidden;
  if (!paused && !S.over) {
    acc += dt * speed;
    let n = 0;
    while (acc >= 1 / 60 && n < 20) { step(1 / 60); acc -= 1 / 60; n++; }
    if (n >= 20) acc = 0;
  } else if (!$('screen').hidden && !S.over) S.t += dt;   // keep the map gently animated behind the start screen
  if (hudDirty || Math.floor(S.cash) !== shownCash) updateHud();
  updateBossBar();
  render();
}
autoStart = (() => { try { return !!localStorage.getItem('siege-auto'); } catch (e) { return false; } })();
buildTray();
window.onArcadeSettings = () => { layout(); };
document.fonts && document.fonts.ready.then(() => { buildTray(); shownCash = -1; bgCanvas = null; });
{ const saved = loadSave(); if (saved) resume(saved); else newRun(); showStart(); }
requestAnimationFrame(frame);

// for testing
window.SiegeDebug = { get S() { return S; }, get view() { return view; }, get speed() { return speed; }, MODS, gainMod, openShop, openPack, refreshMods, towerCost, get MF() { return MF; }, vetRank, openTowerInfo, step, startWave, addTower, canPlace, waveGroups, TOWERS, ENEMIES, LANDMARKS, upgrade, useLandmark, catchDrone, genMap, setSpeed: (v) => { speed = v; }, SPEEDS, setCashMul: (v) => { CASH_MUL = v; } };
