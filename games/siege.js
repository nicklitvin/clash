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
  cryo: { name: 'Cryo Vent', col: '#9be7ff', cd: 30, range: 3, desc: 'Freezes every enemy within 3 tiles for 2.5 seconds (bosses less).' },
  strike: { name: 'Strike Beacon', col: '#ff8a3d', cd: 40, desc: 'Calls three big blasts down on the enemies closest to your core. Hits drones too.' },
  pylon: { name: 'Overcharge Pylon', col: '#f0ff5a', cd: 45, range: 3.2, desc: 'Towers within 3 tiles fire twice as fast for 8 seconds.' },
  storm: { name: 'Storm Spire', col: '#c58bff', cd: 35, desc: 'Lightning jumps through 12 enemies anywhere on the map, Phantoms included.' },
  idol: { name: 'Gold Idol', col: '#ffd23f', cd: 60, desc: 'For 10 seconds every enemy defeated pays double cash.' },
  medbay: { name: 'Med Bay', col: '#3dffa8', waves: 4, desc: 'Restores 10 health. Recharges after 4 waves.' },
};
const ROCK_COST = 60;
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
  const kinds = Object.keys(LANDMARKS).sort(() => Math.random() - 0.5).slice(0, 3);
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
  bolt: { name: 'Bolt Tower', cost: 170, col: '#7dffb0', desc: 'Cheap and quick. Fires bolts at one enemy at a time and can hit drones.',
    base: { dmg: 3, rate: 2.2, range: 3.2, pierce: 1, multi: 1, air: true },
    paths: [
      [{ n: 'Double Shot', c: 160, d: 'Fires 2 bolts at once.', m: (s) => { s.multi = 2; } },
        { n: 'Piercing Bolts', c: 320, d: 'Each bolt goes through 3 enemies.', m: (s) => { s.pierce = 3; } },
        { n: 'Bolt Storm', c: 1300, d: 'Fires 5 bolts, 40% faster.', m: (s) => { s.multi = 5; s.rate *= 1.4; } }],
      [{ n: 'Long Bow', c: 140, d: '+30% range.', m: (s) => { s.range *= 1.3; } },
        { n: 'Keen Eyes', c: 300, d: 'Sees Phantoms. +2 damage.', m: (s) => { s.camo = true; s.dmg += 2; } },
        { n: 'Marksman', c: 1100, d: '+6 damage and pierces 4 armor.', m: (s) => { s.dmg += 6; s.ap = 4; } }]] },
  cannon: { name: 'Cannon', cost: 320, col: '#ffd23f', desc: 'Shells explode and hit a small group. Can\'t hit drones.',
    base: { dmg: 6, rate: 0.9, range: 3.0, splash: 0.9, ground: true },
    paths: [
      [{ n: 'Heavy Shells', c: 250, d: '+4 damage, bigger blast.', m: (s) => { s.dmg += 4; s.splash = 1.2; } },
        { n: 'Shrapnel', c: 450, d: 'Pierces 4 armor.', m: (s) => { s.ap = 4; } },
        { n: 'Cluster Bombs', c: 1600, d: 'Each shell scatters 4 more bombs.', m: (s) => { s.cluster = 4; s.dmg += 4; } }],
      [{ n: 'Fast Loader', c: 260, d: '40% faster.', m: (s) => { s.rate *= 1.4; } },
        { n: 'Twin Barrel', c: 500, d: '50% faster again.', m: (s) => { s.rate *= 1.5; } },
        { n: 'Concussion', c: 1400, d: 'Blasts stun for 0.5s (bosses 0.1s).', m: (s) => { s.stun = 0.5; s.dmg += 3; } }]] },
  frost: { name: 'Frost Tower', cost: 280, col: '#9be7ff', desc: 'Pulses cold that slows everything nearby, drones too.',
    base: { dmg: 1, rate: 1, range: 2.3, slow: 0.4, slowDur: 1.5, air: true },
    paths: [
      [{ n: 'Deep Cold', c: 220, d: 'Slows by 55% instead of 40%.', m: (s) => { s.slow = 0.55; } },
        { n: 'Ice Shards', c: 400, d: 'Each pulse does 4 damage.', m: (s) => { s.dmg = 4; } },
        { n: 'Flash Freeze', c: 1500, d: 'Every 3rd pulse freezes enemies solid for 1.2s.', m: (s) => { s.freeze = 1.2; s.dmg = 6; } }],
      [{ n: 'Wide Chill', c: 200, d: '+30% range.', m: (s) => { s.range *= 1.3; } },
        { n: 'Brittle', c: 450, d: 'Chilled enemies take 25% more damage from everything.', m: (s) => { s.brittle = true; } },
        { n: 'Blizzard', c: 1200, d: 'Sees Phantoms, +30% range, pulses faster.', m: (s) => { s.camo = true; s.range *= 1.3; s.rate *= 1.5; } }]] },
  mortar: { name: 'Mortar', cost: 480, col: '#ff8a3d', desc: 'Lobs big shells far across the map. Slow, huge blasts. Can\'t hit drones.',
    base: { dmg: 10, rate: 0.45, range: 6, splash: 1.4, ground: true, minRange: 1.2 },
    paths: [
      [{ n: 'Big Shells', c: 350, d: '+8 damage, bigger blast.', m: (s) => { s.dmg += 8; s.splash = 1.8; } },
        { n: 'Napalm', c: 550, d: 'Leaves enemies burning: 5 damage a second.', m: (s) => { s.burn = 5; s.burnDur = 3; } },
        { n: 'Bombard', c: 1900, d: 'Double damage.', m: (s) => { s.dmg *= 2; } }],
      [{ n: 'Quick Crew', c: 300, d: '40% faster.', m: (s) => { s.rate *= 1.4; } },
        { n: 'Shell Rain', c: 700, d: 'Fires 3 shells at once.', m: (s) => { s.multi = 3; } },
        { n: 'Artillery Grid', c: 1500, d: 'Reaches the whole map, 30% faster.', m: (s) => { s.range = 99; s.rate *= 1.3; } }]] },
  tesla: { name: 'Tesla Coil', cost: 450, col: '#c58bff', desc: 'Lightning arcs from enemy to enemy. Hits drones and ignores some armor.',
    base: { dmg: 4, rate: 0.9, range: 2.8, chain: 3, ap: 2, air: true },
    paths: [
      [{ n: 'More Arcs', c: 300, d: 'Jumps to 5 enemies.', m: (s) => { s.chain = 5; } },
        { n: 'Overcharge', c: 550, d: '+5 damage.', m: (s) => { s.dmg += 5; } },
        { n: 'Storm Core', c: 1700, d: 'Jumps to 10 enemies.', m: (s) => { s.chain = 10; s.dmg += 3; } }],
      [{ n: 'Stun Arc', c: 350, d: 'Zaps stun for 0.3s.', m: (s) => { s.stun = 0.3; } },
        { n: 'Capacitor', c: 500, d: '50% faster.', m: (s) => { s.rate *= 1.5; } },
        { n: 'Thunderhead', c: 1300, d: 'Sees Phantoms, +40% range.', m: (s) => { s.camo = true; s.range *= 1.4; } }]] },
  sniper: { name: 'Sniper Tower', cost: 400, col: '#7dd3ff', desc: 'Hits anything anywhere on the map, Phantoms and drones included.',
    base: { dmg: 14, rate: 0.5, range: 99, camo: true, air: true, ap: 2 },
    paths: [
      [{ n: 'Full Metal', c: 350, d: '+12 damage, pierces 6 armor.', m: (s) => { s.dmg += 12; s.ap = 6; } },
        { n: 'Deadly Aim', c: 700, d: '80% more damage.', m: (s) => { s.dmg *= 1.8; } },
        { n: 'Railgun', c: 2200, d: 'Triple damage to bosses.', m: (s) => { s.boss = 3; s.dmg *= 1.3; } }],
      [{ n: 'Fast Action', c: 300, d: '50% faster.', m: (s) => { s.rate *= 1.5; } },
        { n: 'Semi-Auto', c: 650, d: '60% faster again.', m: (s) => { s.rate *= 1.6; } },
        { n: 'Spotter', c: 1000, d: 'Towers near it can see Phantoms. 30% faster.', m: (s) => { s.spot = 3; s.rate *= 1.3; } }]] },
  flamer: { name: 'Flamethrower', cost: 380, col: '#ff6b3d', desc: 'Short cone of fire that burns everything in it. Fire ignores armor.',
    base: { dmg: 9, rate: 1, range: 2.0, cone: 0.7, burn: 2, burnDur: 2, ground: true },
    paths: [
      [{ n: 'Hotter Fuel', c: 300, d: '+7 damage a second.', m: (s) => { s.dmg += 7; } },
        { n: 'Inferno', c: 600, d: 'Burns for 7 a second.', m: (s) => { s.burn = 7; } },
        { n: 'Dragon', c: 1700, d: '+40% range, 50% more damage.', m: (s) => { s.range *= 1.4; s.dmg *= 1.5; } }],
      [{ n: 'Wide Nozzle', c: 250, d: 'Wider cone.', m: (s) => { s.cone = 1.2; } },
        { n: 'Long Burn', c: 400, d: 'Burns last 4 seconds.', m: (s) => { s.burnDur = 4; } },
        { n: 'Sky Flames', c: 1100, d: 'Can hit drones.', m: (s) => { s.ground = false; s.air = true; s.dmg += 4; } }]] },
  laser: { name: 'Laser Turret', cost: 700, col: '#ff5fa2', desc: 'A beam that heats up the longer it stays on one enemy. Ignores armor, hits drones.',
    base: { dmg: 6, rate: 1, range: 3.4, ramp: 3, rampTime: 2, beams: 1, air: true },
    paths: [
      [{ n: 'Focus Lens', c: 450, d: 'Heats up to 5x instead of 3x.', m: (s) => { s.ramp = 5; } },
        { n: 'Prism', c: 900, d: 'Two beams.', m: (s) => { s.beams = 2; } },
        { n: 'Death Ray', c: 2400, d: 'Double damage.', m: (s) => { s.dmg *= 2; } }],
      [{ n: 'Long Lens', c: 350, d: '+30% range.', m: (s) => { s.range *= 1.3; } },
        { n: 'Target AI', c: 500, d: 'Sees Phantoms.', m: (s) => { s.camo = true; } },
        { n: 'Overdrive', c: 1500, d: '50% more damage, heats up twice as fast.', m: (s) => { s.dmg *= 1.5; s.rampTime = 1; } }]] },
  rocket: { name: 'Rocket Tower', cost: 520, col: '#ff4fd8', desc: 'Homing rockets with a small blast. Double damage to drones.',
    base: { dmg: 7, rate: 0.8, range: 4, splash: 0.7, multi: 1, air: true, airMul: 2 },
    paths: [
      [{ n: 'Twin Pods', c: 350, d: 'Fires 2 rockets.', m: (s) => { s.multi = 2; } },
        { n: 'Swarm', c: 750, d: 'Fires 4 rockets.', m: (s) => { s.multi = 4; } },
        { n: 'Hellfire', c: 1800, d: '+10 damage per rocket.', m: (s) => { s.dmg += 10; } }],
      [{ n: 'Warheads', c: 300, d: '+4 damage, bigger blast.', m: (s) => { s.dmg += 4; s.splash = 1.1; } },
        { n: 'Seekers', c: 500, d: 'Sees Phantoms, +25% range.', m: (s) => { s.camo = true; s.range *= 1.25; } },
        { n: 'Bunker Buster', c: 1500, d: 'Triple damage to bosses, pierces 6 armor.', m: (s) => { s.boss = 3; s.ap = 6; } }]] },
  mines: { name: 'Mine Layer', cost: 350, col: '#f5ff6b', desc: 'Drops mines on the lane nearby. They blow up whatever steps on them, Phantoms too.',
    base: { dmg: 18, rate: 0.5, range: 2.6, splash: 1, maxMines: 6, ground: true },
    paths: [
      [{ n: 'Bigger Blasts', c: 300, d: '+15 damage, bigger blast.', m: (s) => { s.dmg += 15; s.splash = 1.3; } },
        { n: 'Cluster Mines', c: 600, d: 'Each mine scatters 3 bomblets.', m: (s) => { s.cluster = 3; } },
        { n: 'Nuke Mine', c: 1800, d: '2.5x damage.', m: (s) => { s.dmg *= 2.5; } }],
      [{ n: 'Faster Laying', c: 250, d: '60% faster.', m: (s) => { s.rate *= 1.6; } },
        { n: 'Stockpile', c: 400, d: 'Up to 12 mines at once.', m: (s) => { s.maxMines = 12; } },
        { n: 'Sticky Goo', c: 900, d: 'Blasts slow enemies by 50% for 2s.', m: (s) => { s.slow = 0.5; s.slowDur = 2; s.rate *= 1.3; } }]] },
  amp: { name: 'Amplifier', cost: 600, col: '#f0ff5a', desc: 'Doesn\'t shoot. Towers in its field do 20% more damage.',
    base: { range: 2.6, buffDmg: 0.2, buffRate: 0, support: true },
    paths: [
      [{ n: 'Overclock', c: 500, d: 'Towers in the field fire 20% faster.', m: (s) => { s.buffRate = 0.2; } },
        { n: 'Power Grid', c: 900, d: '+35% damage instead of +20%.', m: (s) => { s.buffDmg = 0.35; } },
        { n: 'Supercharge', c: 2500, d: '+50% damage, 35% faster.', m: (s) => { s.buffDmg = 0.5; s.buffRate = 0.35; } }],
      [{ n: 'Wide Field', c: 350, d: '+40% field size.', m: (s) => { s.range *= 1.4; } },
        { n: 'Optics', c: 600, d: 'Towers in the field get +15% range.', m: (s) => { s.buffRange = 0.15; } },
        { n: 'Radar Link', c: 1200, d: 'Towers in the field see Phantoms.', m: (s) => { s.buffCamo = true; } }]] },
  bounty: { name: 'Bounty Beacon', cost: 650, col: '#ffb13d', desc: 'Doesn\'t shoot. Enemies defeated in its field pay 30% more cash.',
    base: { range: 3, bonus: 0.3, support: true },
    paths: [
      [{ n: 'Fat Bounty', c: 500, d: 'Pays +50% instead.', m: (s) => { s.bonus = 0.5; } },
        { n: 'Big Bounty', c: 900, d: 'Pays +80%.', m: (s) => { s.bonus = 0.8; } },
        { n: 'Jackpot', c: 2200, d: 'Pays +120%.', m: (s) => { s.bonus = 1.2; } }],
      [{ n: 'Wide Beam', c: 300, d: '+40% field size.', m: (s) => { s.range *= 1.4; } },
        { n: 'Reveal', c: 550, d: 'Phantoms in the field become visible to every tower.', m: (s) => { s.reveal = true; } },
        { n: 'Mark for Death', c: 1300, d: 'Enemies in the field take 15% more damage.', m: (s) => { s.mark = 0.15; } }]] },
};
const TOWER_ORDER = Object.keys(TOWERS);
const TOWER_R = 0.52;
function towerStats(t) {
  const d = TOWERS[t.type], s = Object.assign({}, d.base);
  for (let i = 0; i < t.a; i++) d.paths[0][i].m(s);
  for (let i = 0; i < t.b; i++) d.paths[1][i].m(s);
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
const DIFFS = { easy: { name: 'Easy', hp: 0.8, cash: 800, sub: 'Weaker enemies' }, normal: { name: 'Normal', hp: 1, cash: 650, sub: 'As designed' }, hard: { name: 'Hard', hp: 1.3, cash: 550, sub: 'Tougher enemies' } };
const hpScale = (w) => 1 + 0.05 * (w - 1) + 0.0026 * (w - 1) * (w - 1);
let CASH_MUL = 2.4;   // every enemy pays its listed cash times this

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
function newRun(diff, map) {
  if (!map) { const b = hudBand(); map = genMap(b.top, b.bot, b.rows); }
  S = { diff, map, paths: [buildPath(map.pts)], rows: map.rows, top: map.top, bot: map.bot,
    landmarks: map.landmarks.map((l) => Object.assign({ r: 0.62, cd: 0 }, l)), rocks: map.rocks.map((r) => Object.assign({}, r)),
    lives: START_LIVES, cash: DIFFS[diff].cash, wave: 0, running: false, timers: [], drone: null, droneAt: 0, idolT: 0, coreFlash: 0, shake: 0,
    towers: [], enemies: [], shots: [], fx: [], mines: [], spawnQ: [], t: 0, nextId: 1, over: false, won: false, kills: 0, freeplay: false };
  layout();
}
function save() {
  if (!S || S.over) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } return; }
  const map = { pts: S.map.pts, rows: S.rows, top: S.top, bot: S.bot, rocks: S.rocks, landmarks: S.landmarks.map((l) => ({ kind: l.kind, x: l.x, y: l.y, cd: l.cd })) };
  const data = { diff: S.diff, map, lives: S.lives, cash: S.cash, wave: S.wave, kills: S.kills, freeplay: S.freeplay, won: S.won,
    towers: S.towers.map((t) => ({ type: t.type, x: t.x, y: t.y, a: t.a, b: t.b, spent: t.spent, kills: t.kills })) };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
}
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
function resume(d) {
  newRun(d.diff, d.map);
  Object.assign(S, { lives: d.lives, cash: d.cash, wave: d.wave, kills: d.kills || 0, freeplay: !!d.freeplay, won: !!d.won });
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
  }
  // tier pips
  if (a || b) {
    for (let i = 0; i < a; i++) { g.fillStyle = '#35f0ff'; g.beginPath(); g.arc(-R * 0.75 + i * R * 0.22, R * 0.95, R * 0.09, 0, 7); g.fill(); }
    for (let i = 0; i < b; i++) { g.fillStyle = '#3dffa8'; g.beginPath(); g.arc(R * 0.75 - i * R * 0.22, R * 0.95, R * 0.09, 0, 7); g.fill(); }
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
  t.s = towerStats(t);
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
  const scale = (def.boss ? 1 + (S.wave - def.first) * 0.04 + Math.max(0, S.wave - LAST_WAVE) * 0.06 : hpScale(S.wave)) * DIFFS[S.diff].hp * hpMul;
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
  if (S.wave >= 5 && Math.random() < 0.3) S.spawnQ.push({ at: rnd(2, Math.max(3, t * 0.8)), type: 'gold', path: 0 });
  S.droneAt = S.wave >= 3 && Math.random() < 0.4 ? rnd(3, Math.max(4, Math.min(16, t))) : 0;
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
  if (S.wave === LAST_WAVE && !S.won) { S.won = true; save(); Arcade.best('siege-' + S.diff, S.wave); showWin(); return; }
  save();
  Arcade.best('siege-' + S.diff, S.wave);
  toast(`Wave ${S.wave} cleared`);
  Arcade.tone(523, 0.1, 'triangle', 0.15); Arcade.tone(784, 0.16, 'triangle', 0.15, 0, 0.1);
  if (autoStart) setTimeout(() => { if (S && !S.running && !S.over && !menuOpen()) startWave(); }, 900);
  updateHud();
}

// ---------------------------------------------------------------- landmarks and supply drops
function landmarkReady(l) { return l.cd <= 0; }
function landmarkUsable(l) {
  if (l.kind === 'medbay') return S.lives < START_LIVES;
  return S.running && S.enemies.some((e) => !e.dead);
}
const strikeDmg = () => 90 * hpScale(S.wave) * DIFFS[S.diff].hp;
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
  if (!o.fire && e.armor) { const arm = Math.max(0, e.armor - (o.ap || 0)); a = Math.max(a * 0.15, a - arm); }
  if (e.shield > 0) { const s = Math.min(e.shield, a); e.shield -= s; a -= s; }
  e.hp -= a; e.hitT = 0.08;
  if (o.stun) e.stunT = Math.max(e.stunT, e.def.boss ? o.stun * 0.2 : o.stun);
  if (o.slow) { e.slow = Math.max(e.slowT > 0 ? e.slow : 0, e.def.boss ? o.slow * 0.5 : o.slow); e.slowT = Math.max(e.slowT, o.slowDur || 1); }
  if (o.burn) { e.burn = Math.max(e.burnT > 0 ? e.burn : 0, o.burn * (src ? src.buff.dmg : 1)); e.burnT = Math.max(e.burnT, o.burnDur || 2); e.burnSrc = src; }
  if (e.hp <= 0) kill(e, src);
}
function kill(e, src) {
  e.dead = true; S.kills++;
  if (src) src.kills++;
  let bonus = 0;
  for (const t of S.towers) if (t.type === 'bounty' && Math.hypot(t.x - e.x, t.y - e.y) <= t.s.range) bonus = Math.max(bonus, t.s.bonus);
  const pay = Math.round(e.def.cash * CASH_MUL * (1 + bonus) * (S.idolT > 0 ? 2 : 1));
  if (pay) { S.cash += pay; if (e.def.boss || bonus || S.idolT > 0 || e.def.special) S.fx.push({ kind: 'text', x: e.x, y: e.y, text: '+$' + pay, col: '#ffd23f', t: 0, life: 0.9, big: !!(e.def.boss || e.def.special) }); }
  if (e.def.special) { Arcade.tone(1200, 0.08, 'square', 0.1); Arcade.tone(1800, 0.14, 'square', 0.1, 0, 0.08); }
  for (let i = 0; i < (e.def.boss ? 24 : 6); i++) { const a = Math.random() * 7, v = 1 + Math.random() * 2.5; S.fx.push({ kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: e.def.col, t: 0, life: 0.35 + Math.random() * 0.3 }); }
  if (e.def.split) for (let i = 0; i < e.def.split; i++) { const c = spawnEnemy('runner', e.path, Math.max(0, e.d - i * 0.35)); c.hp = c.maxHp = c.maxHp * 0.8; }
  if (e.def.boss) { Arcade.noise(0.5, 0.3, 120); Arcade.buzz('boom'); } else popSound();
  hudDirty = true;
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
  for (const t of S.towers) { t.buff.dmg = 1; t.buff.rate = 1; t.buff.range = 1; t.buff.camo = false; }
  for (const a of S.towers) {
    if (a.type !== 'amp' && !(a.type === 'sniper' && a.s.spot)) continue;
    for (const t of S.towers) {
      if (t === a) continue;
      const d = Math.hypot(t.x - a.x, t.y - a.y);
      if (a.type === 'sniper') { if (d <= a.s.spot) t.buff.camo = true; continue; }
      if (d > a.s.range || TOWERS[t.type].base.support) continue;
      t.buff.dmg = Math.max(t.buff.dmg, 1 + a.s.buffDmg); t.buff.rate = Math.max(t.buff.rate, 1 + (a.s.buffRate || 0));
      t.buff.range = Math.max(t.buff.range, 1 + (a.s.buffRange || 0)); if (a.s.buffCamo) t.buff.camo = true;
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
  if (t.cd > 0) return;
  const e = pickTarget(t, range, s.minRange ? (x) => Math.hypot(x.x - t.x, x.y - t.y) >= s.minRange : null);
  if (!e) return;
  t.cd = 1 / rate; t.kick = 1;
  t.rot = Math.atan2(e.y - t.y, e.x - t.x);
  const o = { ap: s.ap, boss: s.boss, airMul: s.airMul, stun: s.stun, burn: s.burn, burnDur: s.burnDur };
  switch (t.type) {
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
  if (S.running) { $('playIco').innerHTML = '<path d="M3 5l8 7-8 7zM12 5l8 7-8 7z" fill="currentColor"/>'; $('playLabel').textContent = 'x' + speed; }
  else { $('playIco').innerHTML = '<path d="M7 4l13 8-13 8z" fill="currentColor"/>'; $('playLabel').textContent = autoStart ? 'Auto' : 'Start'; }
  if (shownCash !== Math.floor(S.cash)) {
    shownCash = Math.floor(S.cash);
    document.querySelectorAll('.card').forEach((c) => c.classList.toggle('poor', TOWERS[c.dataset.type].cost > S.cash));
    if (sheet && selected) refreshSheetCash();
  }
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
    c.innerHTML = `<canvas width="80" height="80"></canvas><b>${d.name.replace(' Tower', '')}</b><i>$${d.cost}</i>`;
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
  if (type) { $('placeText').textContent = `${TOWERS[type].name} · $${TOWERS[type].cost} · drag onto the map`; closeSheet(); }
}
function ghostAt(cx, cy, touch) {
  const w = toWorld(cx, cy - (touch ? Math.max(44, view.T * 1.5) : 0));
  placing.x = w.x; placing.y = w.y; placing.show = overMap(cx, cy);
  placing.valid = placing.show && canPlace(w.x, w.y) && S.cash >= TOWERS[placing.type].cost;
}
function tryPlace() {
  if (!placing || !placing.show) return false;
  const d = TOWERS[placing.type];
  if (S.cash < d.cost) { toast('Not enough cash'); Arcade.buzz('nope'); return false; }
  if (!placing.valid) { toast('Can\'t build there'); Arcade.buzz('nope'); placing.show = false; return false; }
  S.cash -= d.cost; const t = addTower(placing.type, placing.x, placing.y);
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
    if (!st.drag && st.y - e.clientY > 18 && Math.abs(e.clientX - st.x) < Math.abs(st.y - e.clientY)) {
      st.drag = true; setPlacing(type); try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    if (st.drag) ghostAt(e.clientX, e.clientY, st.touch);
  });
  c.addEventListener('pointerup', (e) => {
    if (!st) return;
    const s = st; st = null;
    if (s.drag) { tryPlace(); return; }
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) return;   // it was a scroll
    Arcade.buzz('click'); Arcade.tone(700, 0.04);
    setPlacing(placing && placing.type === type ? null : type);
  });
  c.addEventListener('pointercancel', () => { st = null; });
}
let mapPtr = null;
cv.addEventListener('pointerdown', (e) => {
  if (!S || S.over) return;
  mapPtr = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (placing) { ghostAt(e.clientX, e.clientY, mapPtr.touch); return; }
  // the supply drone is caught on touch, so it can't slip away
  const w = toWorld(e.clientX, e.clientY);
  if (S.drone && Math.hypot(S.drone.x - w.x, S.drone.y - w.y) < 1.1) { mapPtr = null; catchDrone(); }
});
cv.addEventListener('pointermove', (e) => {
  if (placing && (!mapPtr || mapPtr.id === e.pointerId)) { if (mapPtr || e.pointerType === 'mouse') ghostAt(e.clientX, e.clientY, e.pointerType !== 'mouse'); }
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
  const s = Arcade.sheet('', `<div class="tw-head"><canvas width="92" height="92"></canvas><div><b style="color:${d.col}">${d.name}</b><span>Landmark · ${d.desc}</span></div></div>
    <p class="lm-state ${ready ? 'ready' : ''}">${why}</p>`, { clear: true });
  drawLandmark(s.el.querySelector('canvas').getContext('2d'), Object.assign({}, l), 46, 46, 30, S.t);
}
function openRock(k) {
  closeSheet();
  const s = Arcade.sheet('', `<div class="tw-head"><canvas width="92" height="92"></canvas><div><b>Rubble</b><span>Blocks building. Clear it to make room for a tower.</span></div></div>
    <div class="tw-foot"><span>Drag down to close</span><button class="buy" id="clearBtn">Clear $${ROCK_COST}</button></div>`, { clear: true });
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
function closeSheet() { if (sheet) sheet.close(); else if (Arcade.openSheet && !menuOpen()) Arcade.openSheet.close(); }
function statsLine(t) {
  const s = t.s, out = [];
  const f = (n) => (Math.round(n * 10) / 10).toString();
  if (s.support) {
    if (t.type === 'amp') { out.push(`<span><em>Damage</em>+${Math.round(s.buffDmg * 100)}%</span>`); if (s.buffRate) out.push(`<span><em>Speed</em>+${Math.round(s.buffRate * 100)}%</span>`); if (s.buffRange) out.push(`<span><em>Range</em>+${Math.round(s.buffRange * 100)}%</span>`); if (s.buffCamo) out.push('<span class="tag">Radar</span>'); }
    else { out.push(`<span><em>Cash</em>+${Math.round(s.bonus * 100)}%</span>`); if (s.reveal) out.push('<span class="tag">Reveals Phantoms</span>'); if (s.mark) out.push(`<span class="tag">+${Math.round(s.mark * 100)}% damage taken</span>`); }
    out.push(`<span><em>Field</em>${f(s.range)}</span>`);
    return out.join('');
  }
  const dps = t.type === 'flamer' || t.type === 'laser';
  out.push(`<span><em>${dps ? 'Dmg/s' : 'Damage'}</em>${f(s.dmg * t.buff.dmg)}${s.multi > 1 ? ' ×' + s.multi : ''}</span>`);
  if (!dps) out.push(`<span><em>Per sec</em>${f(s.rate * t.buff.rate)}</span>`);
  out.push(`<span><em>Range</em>${s.range > 50 ? 'Map' : f(s.range * t.buff.range)}</span>`);
  if (s.splash) out.push(`<span><em>Blast</em>${f(s.splash)}</span>`);
  if (s.chain) out.push(`<span><em>Jumps</em>${s.chain}</span>`);
  if (s.pierce > 1) out.push(`<span><em>Pierce</em>${s.pierce}</span>`);
  if (s.slow) out.push(`<span><em>Slow</em>${Math.round(s.slow * 100)}%</span>`);
  if (s.burn) out.push(`<span><em>Burn</em>${f(s.burn)}/s</span>`);
  if (s.ap) out.push(`<span><em>Armor pierce</em>${s.ap}</span>`);
  if (s.air) out.push('<span class="tag">Hits drones</span>');
  if (s.camo || t.buff.camo) out.push('<span class="tag">Sees Phantoms</span>');
  if (t.buff.dmg > 1 || t.buff.rate > 1) out.push('<span class="tag">Amplified</span>');
  if (t.frenzyT > 0) out.push('<span class="tag">Overcharged</span>');
  return out.join('');
}
function renderSheet() {
  if (!sheet || !selected) return;
  const t = selected, d = TOWERS[t.type], body = sheet.el.querySelector('#twBody');
  if (!body) return;
  const pathHTML = (pi) => {
    const lvl = pi ? t.b : t.a, other = pi ? t.a : t.b, up = d.paths[pi][lvl];
    const locked = lvl >= 3 || lvl + other >= 4;
    const col = pi ? '#3dffa8' : '#35f0ff';
    let btn;
    if (lvl >= 3) btn = '<button disabled>Maxed</button>';
    else if (locked) btn = '<button disabled>Path closed</button>';
    else btn = `<button data-up="${pi}" class="${S.cash < up.c ? 'poor' : ''}">$${up.c}</button>`;
    return `<div class="path" style="--c:${col}"><div class="pips">${[0, 1, 2].map((i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div>
      <b>${lvl >= 3 ? d.paths[pi][2].n : locked ? 'Closed' : up.n}</b><p>${lvl >= 3 ? 'Fully upgraded.' : locked ? 'You can buy 4 upgrades in total, and only one path can reach tier 3.' : up.d}</p>${btn}</div>`;
  };
  const sell = Math.round(t.spent * 0.7);
  body.innerHTML = `<div class="tw-head"><canvas width="92" height="92"></canvas><div><b>${d.name}</b><span>${t.kills} defeated · ${d.desc}</span></div></div>
    <div class="tw-stats">${statsLine(t)}</div>
    <div class="paths">${pathHTML(0)}${pathHTML(1)}</div>
    <div class="tw-foot"><span>Drag down to close</span><button class="sell" id="sellBtn">Sell $${sell}</button></div>`;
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
  sheet.el.querySelectorAll('[data-up]').forEach((b) => { const pi = +b.dataset.up, up = d.paths[pi][pi ? t.b : t.a]; if (up) b.classList.toggle('poor', S.cash < up.c); });
}
function upgrade(t, pi) {
  const d = TOWERS[t.type], lvl = pi ? t.b : t.a, up = d.paths[pi][lvl];
  if (!up) return;
  if (S.cash < up.c) { toast('Not enough cash'); Arcade.buzz('nope'); return; }
  S.cash -= up.c; t.spent += up.c;
  if (pi) t.b++; else t.a++;
  t.s = towerStats(t); t.born = S.t - 0.12;
  if (t.type === 'mines') t.spots = mineSpots(t);
  S.fx.push({ kind: 'ring', x: t.x, y: t.y, r: 1.2, col: d.col, t: 0, life: 0.5, w: 3 });
  for (let i = 0; i < 8; i++) S.fx.push({ kind: 'spark', x: t.x + rnd(-0.4, 0.4), y: t.y, vx: 0, vy: -rnd(1.5, 3), col: pi ? '#3dffa8' : '#35f0ff', t: 0, life: 0.5 });
  Arcade.tone(523, 0.08, 'square', 0.1); Arcade.tone(784, 0.12, 'square', 0.1, 0, 0.08); Arcade.buzz('win');
  save(); hudDirty = true; renderSheet();
}

// ---------------------------------------------------------------- play button, menu, screens
$('playBtn').onclick = () => {
  if (!S || S.over) return;
  Arcade.buzz('click');
  if (!S.running) { if (placing) setPlacing(null); startWave(); return; }
  speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; Arcade.tone(600 + speed * 100, 0.05); updateHud();
};
let menuSheet = null;
const menuOpen = () => !!menuSheet;
$('menuBtn').onclick = () => {
  Arcade.buzz('click'); closeSheet();
  menuSheet = Arcade.menu(`<div class="arc-group">
      <button class="arc-row" data-set2="auto"><b>Auto-start waves</b><span class="arc-switch${autoStart ? ' on' : ''}"><i></i></span></button>
      <button class="arc-row link" id="mGuide"><b>Enemy guide</b></button>
      <button class="arc-row link" id="mLand"><b>Landmarks and surprises</b></button>
      <button class="arc-row danger" id="mRestart"><b>New game on a new map</b></button></div>`, (s) => {
    s.el.querySelector('[data-set2]').onclick = (ev) => { autoStart = !autoStart; try { localStorage.setItem('siege-auto', autoStart ? '1' : ''); } catch (e) { /* ignore */ } ev.currentTarget.querySelector('.arc-switch').classList.toggle('on', autoStart); Arcade.buzz('click'); updateHud(); };
    s.el.querySelector('#mGuide').onclick = () => { s.close(); openGuide(); };
    s.el.querySelector('#mLand').onclick = () => { s.close(); openMapGuide(); };
    const r = s.el.querySelector('#mRestart');
    r.onclick = () => {
      if (!r.dataset.sure) { r.dataset.sure = '1'; r.querySelector('b').textContent = 'Tap again: this run will be lost'; Arcade.buzz('nope'); return; }
      s.close(); startRun(S.diff);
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
  const s = Arcade.sheet('LANDMARKS', `<p class="guide-note">Every map is new: a different lane, rubble to clear, and 3 of these landmarks. Tap a landmark when it says TAP. Recharge time only counts during waves.</p>${rows}
    <div class="guide-row"><canvas width="80" height="80" data-x="drone"></canvas><div><b style="color:#3dffa8">Supply drone</b><p>Sometimes flies across during a wave. Tap it for a free air strike, freeze, health, frenzy or recharge.</p></div></div>
    <div class="guide-row"><canvas width="80" height="80" data-x="gold"></canvas><div><b style="color:#ffd23f">Gilded Bug</b><p>Sometimes scuttles down the lane. Harmless, fast, and pays $${Math.round(ENEMIES.gold.cash * CASH_MUL)} if you catch it.</p></div></div>
    <div class="guide-row"><canvas width="80" height="80" data-x="rock"></canvas><div><b>Rubble</b><p>Blocks building. Tap it to clear it for $${ROCK_COST}.</p></div></div>`);
  s.el.querySelectorAll('canvas[data-l]').forEach((c) => drawLandmark(c.getContext('2d'), { kind: c.dataset.l, cd: 0 }, 40, 40, 24, 0));
  const g = (x) => s.el.querySelector(`canvas[data-x="${x}"]`).getContext('2d');
  drawEnemyShape(g('gold'), ENEMIES.gold, 40, 40, 18, 0, 1, 0);
  drawRock(g('rock'), 40, 40, 24, 7);
  const d = g('drone'); d.strokeStyle = '#3dffa8'; d.lineWidth = 3; d.strokeRect(24, 30, 32, 28); d.beginPath(); d.moveTo(24, 44); d.lineTo(56, 44); d.moveTo(40, 30); d.lineTo(40, 58); d.moveTo(28, 30); d.lineTo(18, 20); d.moveTo(52, 30); d.lineTo(62, 20); d.stroke();
}
let selDiff = 'normal';
function showStart() {
  const scr = $('screen'), saved = loadSave();
  scr.hidden = false;
  const bestTxt = (k) => { const b = Arcade.best('siege-' + k); return b ? `best wave ${b}` : DIFFS[k].sub; };
  scr.innerHTML = `<div class="start"><div class="logo"><svg viewBox="0 0 64 64" width="64" height="64"><path d="M6 50C20 50 16 18 32 18s12 32 26 32" fill="none" stroke="#ff8a3d" stroke-width="4" stroke-linecap="round"/><circle cx="18" cy="22" r="5" fill="#35f0ff"/><circle cx="46" cy="28" r="5" fill="#ff4fd8"/><circle cx="32" cy="46" r="5" fill="#3dffa8"/></svg></div>
    <h1>NEON SIEGE</h1><p class="sub">Hold the lane for ${LAST_WAVE} waves. Cash only comes from defeating enemies, and you have ${START_LIVES} health. Every game is a new map.</p>
    ${saved ? `<button class="go" id="contBtn">Continue · wave ${saved.wave + 1}<small>${DIFFS[saved.diff].name} · ${saved.lives} health · $${Math.floor(saved.cash)}</small></button>` : ''}
    <h2>DIFFICULTY</h2><div class="chips">${Object.entries(DIFFS).map(([k, d]) => `<button data-diff="${k}" class="${k === selDiff ? 'on' : ''}">${d.name}<small>${bestTxt(k)}</small></button>`).join('')}</div>
    <button class="go${saved ? ' alt' : ''}" id="newBtn">${saved ? 'New game (replaces your save)' : 'Play'}</button></div>`;
  scr.querySelectorAll('[data-diff]').forEach((b) => { b.onclick = () => { selDiff = b.dataset.diff; Arcade.buzz('click'); scr.querySelectorAll('[data-diff]').forEach((x) => x.classList.toggle('on', x === b)); }; });
  if (saved) $('contBtn').onclick = () => { Arcade.buzz('click'); scr.hidden = true; if (!S || S.over || S.map.pts !== saved.map.pts) resume(saved); afterStart(); };
  $('newBtn').onclick = () => { Arcade.buzz('click'); startRun(selDiff); };
}
function startRun(d) { $('screen').hidden = true; newRun(d); save(); afterStart(); }
function afterStart() {
  speed = 1; selected = null; setPlacing(null); shownCash = -1; bossShown = null; $('bossBar').hidden = true; layout(); updateHud();
  if (markSeen('tip-landmarks') && S.landmarks.length) { const l = S.landmarks[0]; showTip('Landmarks', `Glowing buildings on the map are yours to use, like this ${LANDMARKS[l.kind].name}. Tap one when it says TAP.`, LANDMARKS[l.kind].col, l.kind); }
}
function gameOver() {
  S.over = true; S.running = false; save();
  Arcade.best('siege-' + S.diff, S.wave - 1);
  Arcade.tone(300, 0.5, 'sawtooth', 0.15, 60); Arcade.buzz('lose');
  closeSheet(); setPlacing(null);
  const scr = $('screen'); scr.hidden = false;
  scr.innerHTML = `<div class="end"><h1 class="lose">OVERRUN</h1><p class="sub">${DIFFS[S.diff].name}</p><div class="big">${S.wave}</div><p class="sub">waves reached · ${S.kills} enemies defeated<br>best: wave ${Arcade.best('siege-' + S.diff)}</p>
    <button class="go" id="retryBtn">Try again on a new map</button><button class="go alt" id="homeBtn">Main screen</button></div>`;
  $('retryBtn').onclick = () => { Arcade.buzz('click'); startRun(S.diff); };
  $('homeBtn').onclick = () => { Arcade.buzz('click'); showStart(); };
}
function showWin() {
  Arcade.tone(523, 0.15, 'triangle', 0.15); Arcade.tone(659, 0.15, 'triangle', 0.15, 0, 0.15); Arcade.tone(784, 0.3, 'triangle', 0.15, 0, 0.3); Arcade.buzz('win');
  const scr = $('screen'); scr.hidden = false;
  scr.innerHTML = `<div class="end"><h1 class="win">VICTORY</h1><p class="sub">You held all ${LAST_WAVE} waves on ${DIFFS[S.diff].name} with ${S.lives} health left.</p>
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
    while (acc >= 1 / 60 && n < 12) { step(1 / 60); acc -= 1 / 60; n++; }
    if (n >= 12) acc = 0;
  } else if (!$('screen').hidden && !S.over) S.t += dt;   // keep the map gently animated behind the start screen
  if (hudDirty || Math.floor(S.cash) !== shownCash) updateHud();
  updateBossBar();
  render();
}
autoStart = (() => { try { return !!localStorage.getItem('siege-auto'); } catch (e) { return false; } })();
buildTray();
window.onArcadeSettings = () => { layout(); };
document.fonts && document.fonts.ready.then(() => { buildTray(); shownCash = -1; bgCanvas = null; });
{ const saved = loadSave(); if (saved) { selDiff = saved.diff; resume(saved); } else newRun(selDiff); showStart(); }
requestAnimationFrame(frame);

// for testing
window.SiegeDebug = { get S() { return S; }, step, startWave, addTower, canPlace, waveGroups, TOWERS, ENEMIES, LANDMARKS, upgrade, useLandmark, catchDrone, genMap, setSpeed: (v) => { speed = v; }, setCashMul: (v) => { CASH_MUL = v; } };
