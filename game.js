'use strict';
/* =====================================================================
   CLASH: a single-player, defense-only village game.
   Day: build and upgrade. Night: a wave attacks. Survive as many nights
   as you can. Everything in the world is drawn on a low-resolution
   canvas with integer rectangles, then scaled up, so it stays 8-bit.
   ===================================================================== */

// ---------- config ----------
const GRID = 30;          // buildable tiles per side
const MARGIN = 4;         // grass ring outside the grid where enemies arrive
const N = GRID + MARGIN * 2;
const SAVE_KEY = 'clash-save-v1';
const BEST_KEY = 'clash-best-v1';

// costs are [gold, elixir, days] to reach each level (index 0 = level 1). 'elixir' is shown as Energy.
const TYPES = {
  townhall: { name: 'Town Hall', size: 4, cat: 'other', max: 8,
    hp: [2200, 3000, 4000, 5200, 6600, 8200, 10000, 12000],
    cost: [null, [700, 300, 1], [2000, 1500, 2], [4500, 3500, 2], [9000, 7000, 3], [16000, 12000, 3], [25000, 20000, 4], [38000, 30000, 4]],   // gold + energy; each fits in what the level before can hold
    cap: [2000, 4000, 8000, 15000, 25000, 40000, 60000, 90000],
    desc: 'The heart of your village. Upgrade it to unlock more buildings and higher levels. If it falls, the village is lost.' },
  // --- defenses
  cannon: { name: 'Cannon', size: 3, cat: 'defense', max: 7,
    hp: [450, 560, 680, 820, 980, 1150, 1350], dmg: [12, 16, 21, 27, 34, 42, 52], rate: 0.8, range: 8.5,
    cost: [[250, 0, 1], [1000, 0, 1], [3000, 0, 1], [8000, 0, 2], [16000, 0, 2], [30000, 0, 3], [50000, 0, 3]],
    desc: 'Fires heavy shots at raiders. Reliable and cheap.' },
  archer: { name: 'Archer Tower', size: 3, cat: 'defense', max: 7,
    hp: [400, 480, 580, 700, 840, 1000, 1180], dmg: [8, 11, 14, 18, 23, 29, 36], rate: 0.55, range: 10,
    cost: [[0, 1000, 1], [0, 2000, 1], [0, 5000, 2], [0, 10000, 2], [0, 20000, 2], [0, 35000, 3], [0, 55000, 3]],
    desc: 'Long range, quick shots.' },
  mortar: { name: 'Mortar', size: 3, cat: 'defense', max: 6,
    hp: [400, 480, 580, 700, 840, 1000], dmg: [22, 30, 40, 52, 66, 82], rate: 4.5, range: 11, minRange: 4, splash: 1.6,
    cost: [[4000, 0, 1], [8000, 0, 2], [16000, 0, 3], [28000, 0, 3], [45000, 0, 3], [70000, 0, 4]],
    desc: 'Lobs exploding shells that hit groups. Has a blind spot up close.' },
  airdef: { name: 'Rocket Tower', size: 3, cat: 'defense', max: 5,
    hp: [600, 700, 820, 960, 1120], dmg: [60, 85, 115, 150, 190], rate: 2.2, range: 10,
    cost: [[0, 6000, 2], [0, 12000, 2], [0, 24000, 3], [0, 40000, 3], [0, 65000, 4]],
    desc: 'Slow, heavy rockets. Great against Giants, Brutes and Dragons.' },
  frost: { name: 'Frost Tower', size: 3, cat: 'defense', max: 5,
    hp: [500, 600, 720, 860, 1020], dmg: [4, 5, 7, 9, 12], slow: [0.35, 0.4, 0.45, 0.5, 0.55], rate: 1, range: 6, aura: true,
    cost: [[0, 2500, 1], [0, 6000, 2], [0, 12000, 2], [0, 22000, 3], [0, 38000, 3]],
    desc: 'Chills every raider around it: they move much slower and take a little damage each second.' },
  tesla: { name: 'Tesla Coil', size: 2, cat: 'defense', max: 5,
    hp: [500, 620, 760, 920, 1100], dmg: [20, 27, 36, 47, 60], chain: [2, 2, 3, 3, 4], rate: 1.3, range: 6,
    cost: [[6000, 0, 2], [12000, 0, 2], [22000, 0, 3], [38000, 0, 3], [60000, 0, 4]],
    desc: 'Short range lightning that jumps from raider to raider. Deadly against crowds.' },
  beacon: { name: 'Decoy Beacon', size: 2, cat: 'defense', max: 5,
    hp: [1200, 1700, 2300, 3000, 3800], taunt: [4, 4.5, 5, 5.5, 6],
    cost: [[400, 0, 1], [1500, 0, 1], [5000, 0, 2], [14000, 0, 2], [30000, 0, 3]],
    desc: 'A tough decoy that lures every raider that comes near it. Put it where your defenses can hit whatever it pulls in.' },
  sniper: { name: 'Sniper Tower', size: 2, cat: 'defense', max: 5,
    hp: [380, 460, 560, 680, 820], dmg: [70, 95, 125, 160, 200], rate: 3.2, range: 14,
    cost: [[3000, 0, 1], [7000, 0, 2], [15000, 0, 2], [30000, 0, 3], [52000, 0, 3]],
    desc: 'Huge range and one heavy, slow shot. Always aims at the toughest raider it can see.' },
  flamer: { name: 'Flamethrower', size: 2, cat: 'defense', max: 5,
    hp: [520, 640, 780, 940, 1120], dmg: [7, 9, 12, 16, 21], rate: 0.3, range: 3.6, cone: 0.7,
    cost: [[0, 2000, 1], [0, 5000, 1], [0, 11000, 2], [0, 22000, 3], [0, 40000, 3]],
    desc: 'Very short range, but scorches every raider in front of it several times a second.' },
  laser: { name: 'Laser Turret', size: 2, cat: 'defense', max: 5,
    hp: [450, 550, 670, 810, 970], dmg: [5, 7, 9, 12, 15], rate: 0.2, range: 7, ramp: 3,
    cost: [[0, 8000, 2], [0, 15000, 2], [0, 26000, 3], [0, 42000, 3], [0, 65000, 4]],
    desc: 'A steady beam that burns hotter the longer it stays on one raider, up to three times as hot.' },
  landmine: { name: 'Land Mine', size: 1, cat: 'defense', max: 4, trap: true, trigger: 0.7,
    hp: [100, 100, 100, 100], dmg: [120, 170, 230, 300], splash: 1.6,
    cost: [[500, 0, 0], [1500, 0, 1], [4000, 0, 1], [9000, 0, 2]],
    desc: 'Hidden in the ground: raiders walk right over it. It blows up under the first one to step close, hurting everything nearby, and is re-armed every morning.' },
  // --- economy
  goldmine: { name: 'Gold Mine', size: 3, cat: 'resource', res: 'gold', max: 6,
    hp: [400, 480, 560, 640, 720, 800], prod: [800, 1200, 1700, 2300, 3000, 3800],
    cost: [[0, 150, 1], [0, 500, 1], [0, 1500, 1], [0, 4000, 2], [0, 9000, 2], [0, 18000, 3]],
    desc: 'Digs up gold every night it is working.' },
  elixir: { name: 'Elixir Collector', size: 3, cat: 'resource', res: 'elixir', max: 6,
    hp: [400, 480, 560, 640, 720, 800], prod: [800, 1200, 1700, 2300, 3000, 3800],
    cost: [[150, 0, 1], [500, 0, 1], [1500, 0, 1], [4000, 0, 2], [9000, 0, 2], [18000, 0, 3]],
    desc: 'Pumps elixir every night it is working.' },
  goldstore: { name: 'Gold Storage', size: 3, cat: 'resource', res: 'gold', max: 6,
    hp: [600, 800, 1000, 1300, 1600, 2000], store: [1500, 3500, 7000, 15000, 25000, 40000],
    cost: [[0, 300, 1], [0, 1200, 1], [0, 3500, 1], [0, 8000, 2], [0, 16000, 2], [0, 30000, 3]],
    desc: 'Holds gold once the Town Hall is full. Goblins go straight for it.' },
  elixstore: { name: 'Elixir Storage', size: 3, cat: 'resource', res: 'elixir', max: 6,
    hp: [600, 800, 1000, 1300, 1600, 2000], store: [1500, 3500, 7000, 15000, 25000, 40000],
    cost: [[300, 0, 1], [1200, 0, 1], [3500, 0, 1], [8000, 0, 2], [16000, 0, 2], [30000, 0, 3]],
    desc: 'Holds elixir once the Town Hall is full. Goblins go straight for it.' },
  generator: { name: 'Generator', size: 2, cat: 'resource', res: 'both', max: 5,
    hp: [400, 480, 560, 640, 720], prod: [400, 650, 950, 1300, 1700],
    cost: [[1500, 1500, 1], [3000, 3000, 1], [6000, 6000, 2], [11000, 11000, 2], [18000, 18000, 3]],
    desc: 'Produces a little gold and a little energy every night it is working.' },
  market: { name: 'Exchange', size: 2, cat: 'special', max: 3,
    hp: [500, 600, 720], rateEx: [0.5, 0.6, 0.7],
    cost: [[1500, 0, 1], [6000, 0, 2], [18000, 0, 2]],
    desc: 'Trade gold for energy and back. Prices change every day, and higher levels get better prices on average.' },
  // --- advanced
  lab: { name: 'Research Lab', size: 3, cat: 'special', max: 4,
    hp: [700, 850, 1000, 1200], resCap: [2, 3, 5, 6],
    cost: [[2000, 0, 1], [8000, 0, 2], [25000, 0, 3], [60000, 0, 4]],
    desc: 'Researches upgrades for whole groups of buildings: more damage, more health, more output and more. One study at a time.' },
  medbay: { name: 'Med Bay', size: 3, cat: 'special', max: 4,
    hp: [700, 820, 960, 1120], heal: [4, 6, 8, 11], healTargets: 2, range: 5,
    cost: [[0, 8000, 2], [0, 16000, 3], [0, 30000, 3], [0, 50000, 4]],
    desc: 'Patches up the two most damaged buildings near it during a raid, a little every second. It cannot bring back buildings that are already destroyed.' },
  amplifier: { name: 'Amplifier', size: 2, cat: 'special', max: 4,
    hp: [600, 720, 860, 1020], boost: [0.15, 0.2, 0.25, 0.3], range: 4.5,
    cost: [[0, 5000, 1], [0, 12000, 2], [0, 25000, 3], [0, 45000, 3]],
    desc: 'Defenses near it hit harder. Several Amplifiers do not stack: the strongest one counts.' },
  dome: { name: 'Shield Dome', size: 2, cat: 'special', max: 4,
    hp: [800, 950, 1120, 1300], shield: [0.2, 0.25, 0.3, 0.35], range: 4,
    cost: [[4000, 0, 1], [10000, 0, 2], [22000, 0, 3], [40000, 0, 3]],
    desc: 'Buildings near it take less damage from raiders. Several Domes do not stack: the strongest one counts.' },
  spellfactory: { name: 'Spell Factory', size: 3, cat: 'special', max: 4,
    hp: [900, 1050, 1200, 1400], slots: [2, 3, 4, 5],
    cost: [[0, 12000, 2], [0, 24000, 3], [0, 40000, 3], [0, 60000, 4]],
    desc: 'Brews spells during the day. Cast them at night to protect your village.' },
};
// how many of each a Town Hall level allows (index = TH level - 1)
const LIMITS = {
  townhall: [1, 1, 1, 1, 1, 1, 1, 1],
  cannon: [1, 2, 2, 3, 3, 4, 4, 5], archer: [1, 1, 2, 2, 3, 3, 4, 4], mortar: [0, 1, 1, 2, 2, 2, 3, 3], airdef: [0, 0, 1, 1, 2, 2, 2, 3],
  frost: [0, 1, 1, 1, 2, 2, 2, 3], tesla: [0, 0, 1, 1, 2, 2, 3, 3], beacon: [1, 1, 2, 2, 2, 3, 3, 4],
  sniper: [0, 0, 1, 1, 1, 2, 2, 2], flamer: [0, 1, 1, 2, 2, 2, 3, 3], laser: [0, 0, 0, 1, 1, 2, 2, 2], landmine: [2, 3, 4, 5, 6, 7, 8, 8],
  goldmine: [1, 2, 3, 3, 4, 4, 5, 5], elixir: [1, 2, 3, 3, 4, 4, 5, 5], generator: [0, 1, 1, 1, 2, 2, 2, 3],
  goldstore: [0, 1, 1, 2, 2, 3, 3, 3], elixstore: [0, 1, 1, 2, 2, 3, 3, 3],
  market: [0, 1, 1, 1, 1, 1, 1, 1],
  lab: [0, 1, 1, 1, 1, 1, 1, 1], medbay: [0, 0, 0, 1, 1, 1, 2, 2], spellfactory: [0, 0, 0, 1, 1, 1, 1, 1],
  amplifier: [0, 0, 1, 1, 1, 2, 2, 2], dome: [0, 0, 0, 1, 1, 1, 2, 2],
};
const SHOP_TABS = [
  ['defense', 'DEFENSE', ['cannon', 'archer', 'beacon', 'landmine', 'mortar', 'frost', 'flamer', 'sniper', 'airdef', 'tesla', 'laser']],
  ['resource', 'ECONOMY', ['goldmine', 'elixir', 'generator', 'goldstore', 'elixstore', 'market']],
  ['special', 'ADVANCED', ['lab', 'amplifier', 'dome', 'medbay', 'spellfactory']],
];

// ---------- obstacles: rocks, trees and the like that sit on the grid until you pay to clear them ----------
// cost is [gold, energy]; raiders walk over them, but you can't build on them
const OBSTACLES = {
  rock: { name: 'Boulder', size: 2, cost: [600, 0], col: '#9a9ab8', desc: 'A big chunk of rock. Clear it to free up the space.' },
  tree: { name: 'Glow Tree', size: 2, cost: [0, 500], col: '#5dff9b', desc: 'An old glowing tree. New ones sprout now and then.' },
  crystal: { name: 'Crystal', size: 1, cost: [0, 250], col: '#c58bff', desc: 'A small crystal growing out of the ground.' },
  wreck: { name: 'Old Wreck', size: 3, cost: [1500, 0], col: '#ff8a3d', desc: 'The remains of an old machine. Expensive to haul away.' },
};

// ---------- research: the Research Lab improves whole groups of buildings, one study at a time ----------
// per = bonus per level; res = what it costs; base = price of level 1 (later levels cost more and take longer)
const RESEARCH = {
  dmg: { name: 'Firepower', icon: 'sword', per: 0.08, res: 'gold', base: 2000, what: 'defense damage' },
  range: { name: 'Optics', icon: 'zoom', per: 0.04, res: 'gold', base: 3000, what: 'defense range' },
  hp: { name: 'Plating', icon: 'shield', per: 0.08, res: 'gold', base: 2500, what: 'building health' },
  prod: { name: 'Efficiency', icon: 'gold', per: 0.10, res: 'elixir', base: 2000, what: 'mine and pump output' },
  cap: { name: 'Compression', icon: 'elixir', per: 0.10, res: 'elixir', base: 2500, what: 'storage space' },
  spell: { name: 'Arcana', icon: 'bolt', per: 0.12, res: 'elixir', base: 3000, what: 'spell strength' },
};
const RESEARCH_MAX = 6;
const nice = (n) => { const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.round(n / m) * m; };   // 2 significant digits
function researchCost(key, toLvl) {
  const r = RESEARCH[key], p = [0, 0, 1 + Math.floor((toLvl - 1) / 2)];
  p[r.res === 'gold' ? 0 : 1] = nice(r.base * Math.pow(toLvl, 1.7));
  return p;
}
const rlvl = (key) => (S && S.research && S.research[key]) || 0;
const bonus = (key) => 1 + RESEARCH[key].per * rlvl(key);   // multiplier from research, e.g. 1.16 at level 2

// raiders. first = the first night they can show up; goes = what they head for; desc = for the Raider guide
const UNITS = {
  barbarian: { name: 'Barbarian', hp: 45, dmg: 8, rate: 1, range: 0.6, speed: 1.6, space: 1, first: 1, goes: 'Nearest building',
    desc: 'The basic raider. Walks to the closest building and hacks at it. Weak alone, dangerous in a crowd.' },
  archer: { name: 'Archer', hp: 22, dmg: 7, rate: 1, range: 3.4, speed: 1.8, space: 1, ranged: true, first: 2, goes: 'Nearest building',
    desc: 'Fragile, but shoots from a few tiles away.' },
  goblin: { name: 'Goblin', hp: 28, dmg: 11, rate: 1, range: 0.6, speed: 2.6, space: 1, pref: 'resource', first: 3, goes: 'Town Hall and storages',
    desc: 'Fast and greedy. Runs for your Town Hall and storages, hits them twice as hard and steals what they hold.' },
  giant: { name: 'Giant', hp: 330, dmg: 14, rate: 1.6, range: 0.8, speed: 1.0, space: 5, pref: 'defense', first: 5, goes: 'Defenses',
    desc: 'Slow and very tough. Ignores everything but your defenses, so a Decoy Beacon keeps it busy.' },
  sapper: { name: 'Sapper', hp: 30, dmg: 250, rate: 1, range: 0.6, speed: 2.4, space: 2, bomb: true, pref: 'defense', first: 5, goes: 'Defenses',
    desc: 'A running bomb. Sprints at your defenses and blows up, hurting everything close by.' },
  brute: { name: 'Brute', hp: 160, dmg: 20, rate: 1.2, range: 0.7, speed: 1.3, space: 3, first: 7, goes: 'Nearest building',
    desc: 'A heavy hitter: tougher than a Barbarian and smashes buildings fast.' },
  shaman: { name: 'Shaman', hp: 60, dmg: 4, rate: 1, range: 3, speed: 1.5, space: 3, ranged: true, healer: 12, first: 9, goes: 'Stays behind the others',
    desc: 'Heals every raider near it a little each second. Take it out first.' },
  dragon: { name: 'Dragon', hp: 800, dmg: 55, rate: 1.4, range: 2.4, speed: 1.15, space: 20, ranged: true, fire: true, splash: 1.1, first: 10, goes: 'Nearest building',
    desc: 'A boss that leads every fourth night from night 10. Huge health, and its fire splashes onto nearby buildings.' },
};

// ---------- version and patch notes (newest first) ----------
const GAME_VERSION = '0.41.0';
const PATCH_NOTES = [
  { v: '0.41.0', date: 'Dec 26, 2026', notes: [
    'The app is now all about Scrap Hauler: it opens straight into it, and the other games are put away.',
    'Sharp from the moment it opens on iPhone. Sometimes a game started out blurry and stayed that way.',
  ] },
  { v: '0.40.0', date: 'Dec 23, 2026', notes: [
    'Scrap Hauler has a new look: ship parts are now detailed metal hardware with glowing engines, shields and cabin lights, flying past painted nebulas and planets.',
    'Burrow Brigade has a new look: painted dusk meadows, a sunset millpond and a glowing warren, with cleaner hero cards, status icons, map and loot wheel.',
    'Scrap Hauler and Burrow Brigade: cleaner results screens. In Scrap Hauler, tap anywhere on the results to go back to the dock.',
  ] },
  { v: '0.39.0', date: 'Dec 23, 2026', notes: [
    'Canopy Dash has a new look: a glowing night wood drawn as pixel art, with mushroom-cap platforms, waterfalls, hanging vines and fireflies.',
    'Canopy Dash: Kip is now a little white forest spirit, and the worlds are Glowcap Hollow, Driftwind Ridge, Moonwater Falls and Thornlight.',
    'Canopy Dash: a cleaner score, results card and level map. Tap anywhere on the results card to go to the next level.',
  ] },
  { v: '0.38.0', date: 'Dec 23, 2026', notes: [
    'New game: Canopy Dash. Kip the seed sprite runs on his own through 24 jungle levels in 4 worlds: tap to jump and hold to jump higher.',
    'Canopy Dash: each world adds a trick: gliding under a leaf and riding the wind, running up mossy walls, and dashing through crates and critters.',
    'Canopy Dash: every level has 100 glowberries along the best path (get them all in one run for a gold leaf) and 3 sun seeds hidden above the trail.',
  ] },
  { v: '0.37.0', date: 'Dec 23, 2026', notes: [
    'New game: Scrap Hauler. Bolt a cargo ship together from scrap (hull, cargo bays, cannons, engines, armor, shields and crew cabins), then fly it through a sector.',
    'Scrap Hauler: at each fork, pick your next encounter: market planets, meteor showers, asteroid belts, pirates, smugglers, derelicts or open space. Rocks and lasers hit the first part in their row or column, and anything cut off from the cockpit floats away.',
    'Scrap Hauler: earn each sector\'s quota on a full trip to clear it, with up to 3 stars per sector across 12 sectors. Parts sell back for full price at the dock, so try different builds.',
  ] },
  { v: '0.36.0', date: 'Dec 23, 2026', notes: [
    'New game: Burrow Brigade. A turn-based party RPG: lead Bramble the hedgehog knight, Juniper the fox rogue and Clover the rabbit healer through 30 stages and three bosses to win back the meadow from the Gnawband.',
    'Burrow Brigade: each turn, tap a foe to attack or tap a friend to Guard, Sharpen or Mend them. Fighting fills the Spirit meter for specials: Spine Storm, Fox Fire and Bloom.',
    'Burrow Brigade: earn stars and spin the loot wheel after every win (3 stars makes it golden), then forge better weapons and armor in Heroes with coins, wood, iron and gems.',
  ] },
  { v: '0.35.0', date: 'Dec 22, 2026', notes: [
    'Anonymous play statistics (such as games opened and Orbit Hop scores) are now sent, to help improve the games.',
    'Orbit Hop: the ad on the game-over TV is ready for the App Store.',
  ] },
  { v: '0.34.0', date: 'Dec 22, 2026', notes: [
    'Orbit Hop: every paint job now leaves its own trail when you fly: fire, snowflakes, bubbles, gold glitter, stardust, a neon ribbon, a rainbow and more. Most have their own markings too, and the Paint tab shows each one flying.',
    'Orbit Hop: Reset skills asks first and shows the sums: what you spent, the fee, and what you get back.',
    'Orbit Hop: learning a skill keeps it selected instead of jumping to another one.',
  ] },
  { v: '0.33.0', date: 'Dec 22, 2026', notes: [
    'Orbit Hop: achievements now wait for you to claim them. Finish one and the trophy button lights up; open it and tap Claim (or Claim all) to collect the crystals.',
    'Orbit Hop: six new paint jobs (Arctic, Bubblegum, Toxic, Royal, Neon and Chrome), shown bigger in the Paint tab.',
    'Orbit Hop: a cleaner skill tree with no glow and no "Start here" label, Reset shows its cost, and the game-over screen shows just your crystals.',
  ] },
  { v: '0.32.0', date: 'Dec 22, 2026', notes: [
    'Sharper games on iPhone: when the app opened straight into a game, it could draw at a third of your screen\'s resolution. Every game now redraws at full sharpness once the screen is ready.',
    'Orbit Hop: skills are simpler. Hex cells show just an icon and a price, the card under the tree is shorter, and Reset is a small button by the count.',
    'Orbit Hop: Skills, Achievements and How to play have a back arrow to the menu. Left-hand mode is gone from Orbit Hop.',
  ] },
  { v: '0.31.0', date: 'Dec 22, 2026', notes: [
    'New game: Emberglass. You are a glassblower. Hold anywhere to blow, slide your thumb up or down to choose where the glass swells, and fill the dotted outline before it goes cold.',
    'Push too far past the line and the glass bursts. Close fits build a streak, three flawless pieces win back a heart, and later orders bring trickier shapes, hot and cold bands, and a draught.',
  ] },
  { v: '0.30.0', date: 'Dec 22, 2026', notes: [
    'Orbit Hop: no more score ranks (Space Cadet, Ace and the rest). The game-over card shows your score and stats.',
  ] },
  { v: '0.29.0', date: 'Dec 22, 2026', notes: [
    'Orbit Hop: the skill tree is now a honeycomb, with no lines. Learn a skill to open the ones touching it; what you own lights up as one patch. Crystals spent on the old tree are refunded.',
    'Orbit Hop: sharper planets. Their surfaces are painted at twice the screen resolution, so they stay crisp as they turn.',
    'Orbit Hop: no menu button while you fly. On the game-over screen it sits in the bottom corner.',
  ] },
  { v: '0.28.0', date: 'Dec 22, 2026', notes: [
    'Orbit Hop: a new skill tree. Every skill is bought once and opens the skills below it. Stronger versions of a skill (Afterburner II, III) sit further down the tree, sometimes on another branch. Every crystal you spent on the old tree has been refunded.',
    'Orbit Hop: tougher achievements, plus new odd ones: hop from one collapsing lava planet onto another, chain two FAST planets, skip onto a tiny moon, land on your last breath, and more.',
    'Orbit Hop: the title screen is just the name and "Tap to launch". How to play is in the menu now, as a picture guide: tap any planet, hazard or combo to see what it does.',
  ] },
  { v: '0.27.0', date: 'Dec 22, 2026', notes: [
    'Orbit Hop: the shop is now a skill tree. Spend crystals on Flight, Survival and Fortune skills. Power-ups are no longer bought one at a time: learn Afterburner, Shield, Oxygen tank, Time warp or Tractor beam and every run starts with them.',
    'Orbit Hop: new skills. Crystal scoop now adds up to +100% crystals from every run, Skip bounty pays crystals for skipped planets, Treasure hunter puts more crystals in space, and Hot start begins every run on a combo.',
    'Orbit Hop: changed your mind? Reset skills gets back every crystal you spent, minus a small fee. Your old upgrades carried over, and unused power-ups were refunded as crystals.',
    'Orbit Hop: 26 achievements, each paying crystals, plus your lifetime stats. Tap the trophy button on the title or game-over screen.',
    'A cleaner menu in every game, with icons, a better volume slider, and each game\'s own options at the top.',
  ] },
  { v: '0.26.0', date: 'Dec 21, 2026', notes: [
    'New game: Muster. You are a sheepdog. Drag anywhere on the screen to steer your dog, tap to bark, and drive the whole flock through the gate of the pen before the clock runs out.',
    'Every sheep you pen adds time, quick pens build a combo, and each cleared field brings more sheep, a narrower gate, stubborn black sheep and wolves you can bark away.',
  ] },
  { v: '0.25.0', date: 'Dec 17, 2026', notes: [
    'Orbit Hop: no more freeze-frame on a big skip. A hot streak keeps flowing; the banner, flash and shake are still there.',
    'Orbit Hop: a cleaner game-over screen: your score, a rank badge, one row of stats, and crystals and best along the bottom.',
    'Orbit Hop: a little TV sits at the top of the game-over screen. In the iPhone app it shows a small ad; otherwise it shows one of the other games here. It never covers anything and goes away when you fly again.',
  ] },
  { v: '0.24.0', date: 'Dec 15, 2026', notes: [
    'Orbit Hop: skipping planets pays much more. Each planet skipped adds +2 to your combo, and skipping 2 or 3 at once is worth 7 or 13 points before the multiplier. The multiplier now goes up to x25.',
    'Orbit Hop: combos look the part. A glowing badge heats up through HOT, BLAZING, INFERNO and COSMIC, your exhaust takes on its colour, big skips freeze the screen with a DOUBLE or TRIPLE SKIP banner, and a lost combo shatters.',
    'Orbit Hop: some planets change your speed. FAST planets whip you round and fling you off quicker, SLOW ones drag.',
    'Orbit Hop: the Gravity sensor upgrade is now a Magnetic hull that pulls your rocket in when you pass close to a planet.',
    'Orbit Hop: a new game-over screen with a counting score, a rank medal, your best combo and biggest skip, and confetti for a new best.',
    'Wanderblade: the skill tree is one big map you drag around. Blade (shaped like a sword), Guard (a shield) and Arcane (a ring of stars) grow from one root, with bridges between them. Tiers are gone, and costs vary from trait to trait.',
    'Wanderblade: more healing traits: Vampiric Edge, Troll Blood, Renewal, Siphon, Blood Oath and Sanctuary.',
    'Wanderblade: your knight always fights the nearest enemy.',
    'Wanderblade: at most one shop, forge or spring a floor. Swipe toward one and once inside its ring your knight walks in, even mid-fight.',
    'Wanderblade: the merchant, blacksmith, camp and Fallen screens are all redrawn. The Fallen screen shows what killed you and your run.',
  ] },
  { v: '0.23.0', date: 'Dec 15, 2026', notes: [
    'Wanderblade: the skill tree is much bigger. Blade, Guard and Arcane each have 12 traits on six tiers, shown one branch at a time. Traits link to more than one trait above them, so you pick your own path.',
    'Wanderblade: the deeper tiers open only once you have spent enough points in that branch.',
    'Wanderblade: 12 special abilities to unlock in the tree, including Riposte, Execute, Blade Dance, Shockwave, Aegis, Wrath, Spellblade, Static Field and Spell Echo.',
    'Wanderblade: bosses give a skill point too.',
    'Wanderblade: spells are harder to get and to upgrade. Scrolls turn up less often and only teach spells up to rank 3. Past that it takes the forge, which costs more, and spells, gear and gold drops are all pricier or smaller.',
    'Wanderblade: runs from the old tree get their skill points back to spend on the new one.',
  ] },
  { v: '0.22.0', date: 'Dec 15, 2026', notes: [
    'Wanderblade: a skill tree replaces the random level-up blessings. Each level gives a point; spend them at camp on Blade, Guard and Arcane traits. Deeper traits cost more and need the one above them.',
    'Wanderblade: the merchant sells an Elixir of Forgetting that resets your skill tree.',
    'Wanderblade: it is harder now. Foes hit harder, come in bigger packs with more elites, and camp and springs heal less.',
    'Wanderblade: each floor ends at a great door. Your knight swings it open, walks through, and it shuts behind him. Boss floors keep it chained until the boss falls.',
    'Wanderblade: the dungeon feels more alive, with banners, cobwebs, barrels, crates, mushrooms, crystals, drifting dust and embers, and the odd rat.',
    'Orbit Hop: build a combo multiplier by leaving a planet quickly or skipping a planet. Skips count extra.',
    'Orbit Hop: the dotted aim line and the O₂ label are gone. The shop is a big button in the middle of the title and game-over screens.',
    'Neon Siege: tap a tower in the build bar to see what it does, then build it. Placement now lands right under your finger.',
    'Neon Siege: drag up and down on the speed button to pick any speed from ¼ to 8x. Tap still flips between 1x and your fast speed.',
    'Neon Siege: four new towers: the $90 Needle, the poison Venom Spitter, the Gravity Well that drags enemies back, and the $1500 Ion Cannon.',
    'Neon Siege: towers rank up as they rack up kills, from Rookie to Legend, getting stronger each rank. Gold chevrons and a ring around each tower show their progress.',
    'Neon Siege: built towers can no longer be moved.',
  ] },
  { v: '0.21.1', date: 'Dec 15, 2026', notes: [
    'Wanderblade: dashes recharge almost twice as fast, so you can chain them back to back.',
  ] },
  { v: '0.21.0', date: 'Dec 14, 2026', notes: [
    'Wanderblade: shops, blacksmiths and healing springs now sit beside the path on each floor. Swipe your knight onto one as he walks by to buy spells and potions, temper your spells, or heal. Camp between floors is just a rest now.',
    'Wanderblade: swipe up to dash forward and down to dash back, as well as left and right.',
    'Wanderblade: level-up blessings wait for camp between floors instead of stopping the fight. The purple bar under your health is gone.',
    'Wanderblade: your 3 spells sit together in the bottom corner, and the potion is its own red button in the other corner.',
    'Orbit Hop: the launch is just the rocket lighting up and lifting off. Planets sit further apart, have smaller pull zones and drift faster, so your power-ups matter more. Crystals turn up a bit more often.',
    'Neon Siege: the landmarks on the map are gone for now.',
  ] },
  { v: '0.20.0', date: 'Dec 14, 2026', notes: [
    'Wanderblade: swipe left or right anywhere to make your knight sidestep. He can\'t be hit mid-step, so use it on red circles, arrows and big swings. Dash is gone; the swipe replaces it.',
    'Wanderblade: you now start with no spells and carry at most 3. The first floors always have a chest with a spell scroll. Find a 4th and you choose which one to swap out, or keep yours for gold.',
    'Wanderblade: a cleaner screen. A single health bar up top and a row of 3 spell buttons plus a potion along the bottom.',
  ] },
  { v: '0.19.0', date: 'Dec 13, 2026', notes: [
    'New game: Wanderblade, a one thumb RPG. Your knight walks the dungeon and fights on his own. You only cast his abilities from the buttons under your thumb.',
    'Red circles warn of big hits. Dash or Guard in time to avoid them.',
    'Find ability scrolls on elites and in chests, pick a blessing every level, and spend gold at camp between floors to upgrade, buy and swap abilities.',
    'A boss guards every 5th floor. How deep can you go?',
  ] },
  { v: '0.18.0', date: 'Dec 13, 2026', notes: [
    'Neon Siege has mods: team-wide buffs for every tower, like +20% damage, faster fire, interest on your cash or exploding enemies. Hold up to 5 at once.',
    'Neon Siege: buy mods in the shop between waves (new stock every wave, or reroll), buy a mod pack and pick 1 of 3, and get a free pack every 5 waves.',
    'Neon Siege: drag a tower you have built to move it somewhere else. Dragging from the tray onto the map is easier too.',
    'Neon Siege: the tower panel is cleaner, with short stats and one-line upgrades.',
    'Neon Siege has no difficulty levels any more: just New game or Continue.',
  ] },
  { v: '0.17.0', date: 'Dec 13, 2026', notes: [
    'Orbit Hop now has a rocket instead of Blip, and a raccoon pilot who runs over and jumps into it at the start of every flight.',
    'Orbit Hop has a new look: ocean worlds, cratered rock, ringed gas giants, cracked ice, sulfur haze, crystal worlds and molten lava planets that collapse if you stay too long.',
    'Orbit Hop: a ring around your rocket shows how much oxygen is left between planets. Run out and the flight is over.',
    'Orbit Hop has a shop. Spend crystals on power-ups (Afterburner, Tractor beam, Shield, Oxygen tank, Time warp), permanent upgrades and paint jobs. Power-ups sit in the bottom right corner during a flight.',
    'Orbit Hop is sharper: it now draws at your screen\'s full resolution.',
  ] },
  { v: '0.16.0', date: 'Dec 10, 2026', notes: [
    'Neon Drift is gone, so the app now holds three games.',
    'Neon Siege is now full screen, and every game is played on a new map with a different lane. Map selection is gone.',
    'Neon Siege maps have rubble you can clear and 3 landmarks you can tap during a wave: Cryo Vent, Strike Beacon, Overcharge Pylon, Storm Spire, Gold Idol and Med Bay.',
    'Neon Siege surprises: a supply drone sometimes flies over (tap it for a free bonus), and a Gilded Bug sometimes runs the lane and pays a fortune.',
    'Neon Siege towers always aim at the enemy closest to your core; the First/Last/Strong/Close buttons are gone.',
    'Neon Siege polish: animated lane, portal and core, enemies with eyes, wave and boss banners, a boss health bar, build and upgrade effects.',
    'Orbit Hop got cute: you are Blip, the planets have sleepy faces, and star candies you collect unlock new looks.',
  ] },
  { v: '0.15.0', date: 'Dec 9, 2026', notes: [
    'The app now holds four games. Switch between them from Settings > Switch game (or the menu button in the other games). It reopens the one you played last.',
    'New: Neon Siege, a tower defense. Hold the lane for 40 waves with 12 towers (each with two upgrade paths) against 14 kinds of enemies and 3 bosses. Cash only comes from defeating enemies, and you have 100 health.',
    'New: Orbit Hop, a one-tap game. Tap to let go of your planet and get caught by the next one.',
    'New: Neon Drift, a one-tap game. Your car always drifts one way; tap to flip it and stay on the road.',
  ] },
  { v: '0.14.0', date: 'Dec 9, 2026', notes: [
    'No more builders: if you have the resources, you can build or upgrade as much as you like at once. Builder\'s Huts are gone and were refunded.',
    'New buildings: Sniper Tower, Flamethrower, Laser Turret, Land Mine (a hidden trap), Generator (gold and energy), Amplifier (nearby defenses hit harder) and Shield Dome (nearby buildings take less damage).',
    'Obstacles: boulders, trees, crystals and old wrecks now sit around the village. Tap one to pay to clear it. New trees sprout now and then.',
    'Easy moving: press and hold any building, then drag it somewhere else. The Arrange button and "pick up all buildings" are gone; any stored buildings were placed back on the map.',
    'One-thumb controls: every button now sits in one column in the bottom corner, with a zoom slider (0.5x to 8x) right next to it.',
    'New Settings (gear button): sound, volume, vibration and left-hand mode (moves the buttons to the left), plus the raider guide, village stats and patch notes.',
    'Research has its own button instead of living in the Build menu.',
    'Tap a building in the Build menu to preview it, just like tapping one on the map. Tap a raider in the Raider guide, or on the map during a raid, to see it in action.',
    'Health bars only show during a raid.',
    'The Exchange has a slider: choose how much to trade. Prices change every day and differ in each direction.',
    'The Med Bay heals much less: only the two most damaged buildings near it, and more slowly.',
    'Nights no longer run on a timer: a raid ends when every raider is beaten.',
    'Building windows no longer have an X: swipe them down to close. Starting an upgrade no longer makes the Build menu bounce.',
  ] },
  { v: '0.13.1', date: 'Dec 7, 2026', notes: [
    'Mines and pumps produce about a third more at every level.',
    'Raids grow a little more slowly in later nights.',
    'Smoother raids: raiders re-plan their routes without creating garbage that could cause stutters.',
  ] },
  { v: '0.13.0', date: 'Dec 7, 2026', notes: [
    'Walls are gone. Any walls you had were refunded as gold.',
    'New: Decoy Beacon. A tough decoy that pulls every raider near it, so you choose where the fight happens.',
    'New: Research Lab (Town Hall 2). Spend resources over a few days to make whole groups stronger: Firepower (damage), Optics (range), Plating (health), Efficiency (mine and pump output), Compression (storage) and Arcana (spells). Each has 6 levels; a higher-level lab unlocks more.',
    'New defenses: Frost Tower (slows and chills everything around it) and Tesla Coil (lightning that jumps between raiders).',
    'New: Med Bay (Town Hall 4) patches up nearby buildings during a raid.',
    'New: Exchange (Town Hall 2) trades gold for energy and back.',
    'The Town Hall now goes up to level 8, and most buildings got 1 to 3 extra levels.',
    'New raiders: the Sapper (replaces the Wall Breaker; runs at your defenses and explodes), the Brute (from night 7) and the Shaman (heals other raiders, from night 9).',
    'Dragons now arrive on nights 10, 14, 18 and so on, with a little less health.',
    'Dawn: two minutes after the last raider arrives, any left run away and the night ends.',
    'Balance: Town Hall upgrades cost gold and energy, and each fits in what your current Town Hall can hold. Mines and pumps produce more, and raids grow a little more gently.',
  ] },
  { v: '0.12.0', date: 'Dec 3, 2026', notes: [
    'Upgrades no longer switch a building off: it keeps working at its current level until the upgrade finishes. A small ring in its corner shows the progress.',
    'Rebalanced the early game: fewer buildings at Town Hall 1 (one Cannon, one Archer Tower, one mine, one pump, 10 walls, no storages yet). More unlock with each Town Hall level.',
    'Raids grow a little more gently over the first nights.',
    'New Raider guide: what every raider does, when it first shows up, what it goes for and its stats. Open it from the Day/Night box, or tap the raider counter during a fight.',
    'Swipe up on Build or Arrange to pull up its menu.',
  ] },
  { v: '0.11.0', date: 'Nov 30, 2026', notes: [
    'Tap a building for an info sheet with a little animation of what it does, its description and its stats.',
    'New buildings in the Build menu are rows, just like upgrades.',
    'No more repairing: every building is rebuilt for free each morning.',
    'Instead, damage costs you: hits on the Town Hall or a storage spill part of what it holds (about half if a full one is destroyed), and damaged mines and pumps earn less that night.',
    'The end-of-night summary shows what the raid cost you.',
    'Smarter raiders: they weigh how long a wall takes them to break against walking around it, so Giants go round when there is a way.',
    'When a wall falls, raiders already hitting other walls notice the opening and use it.',
    'Fixed: raiders could treat a wall as a shortcut when picking their next step.',
  ] },
  { v: '0.10.0', date: 'Nov 20, 2026', notes: [
    'One Build menu for repairs, upgrades and new buildings (replaces Shop and Upgrade).',
    'Every menu now slides up from the bottom. Swipe it down, or tap outside, to close it. The building panel closes with a swipe down too.',
    'A destroyed Builder\'s Hut gives no builder until you repair it.',
    'Raiders now appear right at the edge of the grid, arrive within a few seconds, and only attack from inside the grid.',
    'The Wall Breaker no longer hunts walls only: it heads for your buildings and blows up any wall in its way.',
    'Starting a new village now clears everything from the last game.',
    'Resources are Gold and Energy only.',
    'New neon app icon.',
    'There is now an iOS app (see ios/ in the project).',
  ] },
  { v: '0.9.0', date: 'Nov 20, 2026', notes: [
    'The shop is one scrolling list with sections. Locked items sit at the bottom, sorted by the Town Hall level they need.',
    'New Arrange button (replaces Walls and Move): move buildings, pick up all walls, or pick up all buildings.',
    'Picked-up buildings go into an inventory bar so you can place them back one by one. Anything you leave is stored and can be placed later from the shop.',
    'Shorter tips while placing, and the confirm/cancel buttons now sit at the bottom of the screen.',
    'New Zoom button: press and drag left or right to zoom, tap to reset. Zooming is now smooth, and the mouse wheel zooms toward the cursor.',
    'Double-tap the map to zoom in on that spot (double-tap again when close to zoom back out).',
    'The number of raiders left is shown in the bottom row during a fight.',
    'The Repair button is now Upgrade: it lists repairs and every building you can upgrade, with a button for each. Walls upgrade a whole level at once.',
    'Fixed: raiders could get stuck outside the map when the building they wanted was completely surrounded by walls. Now they break in.',
  ] },
  { v: '0.8.0', date: 'Nov 11, 2026', notes: [
    'Building info now uses round gauges for health, level, damage, range, output and storage, with the next-level value underneath.',
    'New Move button: drag any building to a new spot, then confirm. The Move button on each building is gone.',
    'Buildings under construction or upgrading show their progress as a ring in the middle of the icon.',
    'You now start with one builder. Extra Builder\'s Huts cost 750, 1,500, 3,000 and 6,000.',
    'Fight sits alone on the left; Repair, Walls, Move and Shop are together on the right.',
    'The end-of-night window just shows resources earned and what finished building or upgrading.',
    'No more big DAY / NIGHT banners.',
    'Raiders now respect walls: they walk around them, or stop and break through when going around is too far. Anything else in the way gets smashed too.',
    'No more flying units. Dragons walk, and the Air Defense is now a Rocket Tower that hits every raider.',
    'Less text in the building panel. Buttons you cannot use yet look disabled; tap one to see why.',
    'The confirm and cancel buttons are bright and solid.',
  ] },
  { v: '0.7.0', date: 'Nov 10, 2026', notes: [
    'Neon is now the only look: glowing outlines on a dark grid. The other themes and the Theme button are gone.',
    'New fonts: Inter for everything you read, Exo 2 for headings. Much easier to read.',
    'Clearer building icons: a castle, a bow and arrow, a rocket, a pickaxe, a pump, vaults that fill up, a hammer and a potion flask.',
    'The dots under each building are now a health bar that turns yellow and red as it takes damage.',
    'Raiders turn to face the way they are walking.',
    'A selected building glows brighter instead of flashing a border.',
    'Fight, Repair and Walls now sit side by side along the bottom.',
    'Repair opens a list of every damaged building, with a button for each one and one for all of them.',
    'The building panel and every window got the neon treatment.',
    'Tap the Day/Night box for your village stats. The version number lives at the bottom of that window now.',
    'Resources: tap a resource bar to cycle through four styles (Gold & Energy, Gold & Plasma, Gold & Crystal, Credits & Fuel).',
  ] },
  { v: '0.6.0', date: 'Nov 10, 2026', notes: [
    'New: themes! Tap Theme in the top left to switch between Toy, Emoji, Blueprint, Neon and the old Pixel look.',
    'Toy (the new default): soft flat shapes and round little critters with googly eyes.',
    'Emoji: every building and raider is an emoji. Blueprint: white line drawings on grid paper. Neon: glowing outlines in the dark.',
    'Easier-to-read text: new clean fonts and no more heavy outlines. Fixed letters like "fi" turning into odd shapes.',
    'New: Rearrange walls. Tap the Walls button (or Rearrange in a wall\'s panel) to pick up every wall and lay them out again.',
    'Walls you do not place are stored, and you can put them down later from the shop for free.',
  ] },
  { v: '0.5.0', date: 'Nov 6, 2026', notes: [
    'A cuter look: bigger tiles, soft colours, grass with flowers, puffy trees and a forest around the map.',
    'Buildings redrawn as little houses with big roofs, and raiders are now cute chibi characters.',
    'Lighter, friendlier menus and panels.',
    'Zoom out much further with the mouse wheel, a pinch or the + and - keys. The zoom buttons are gone.',
    'No more bonus resources after a night. Only your mines and collectors earn.',
    'The Town Hall now stores resources first; anything over its limit is split across your storages.',
    'Tap the Town Hall or a storage to see exactly how much it holds. Storages fill up visibly as they get fuller.',
    'Goblins can only steal what the building they hit is actually holding.',
  ] },
  { v: '0.4.0', date: 'Nov 2, 2026', notes: [
    'Day and night swapped: build by day, fight by night. Night is dark so you always know which is which.',
    'After each night, a summary shows what your Gold Mines and Elixir Collectors earned before the next day starts.',
    'Buildings are now drawn from the side instead of from above.',
    'New font: easier to read, same pixel style.',
    'Everything except walls takes at least a day to build and needs a free builder.',
    'Walls: tap or drag to lay many at once, then confirm to buy them all together.',
    'A tip bar at the bottom shows what you are placing, its price and how to place it.',
    'Zoom in and out with the + and - buttons, the mouse wheel or a pinch.',
    'Spells are now brewed by day at the new Spell Factory (Town Hall 4), then cast at night.',
    'Smaller building panel and corner buttons, so they no longer cover the village.',
    'Version numbers now start at 0.',
  ] },
  { v: '0.3.0', date: 'Nov 2, 2026', notes: [
    'Flat 2D look with no shading, shadows or raised buttons.',
    'Tap any building to see its health, stats and what the next level gives.',
    'New: Repair and Repair All. Damage stays after a raid until you repair it.',
    'Fixed: buttons in the building panel could ignore taps during a raid.',
    'Removed the sound button and the pause menu.',
  ] },
  { v: '0.2.0', date: 'Nov 2, 2026', notes: [
    'The game is now 2D, seen straight from above.',
    'New: Lightning, Freeze and Heal spells during raids.',
    'No more star rating after a raid.',
    'The run ends the moment your Town Hall is destroyed.',
    'Tap the version number to read these notes.',
  ] },
  { v: '0.1.0', date: 'Oct 2026', notes: [
    'First release: build your village and survive a raid every round.',
    'Cannons, Archer Towers, Mortars, Air Defenses and Walls.',
    'Barbarians, Archers, Goblins, Giants, Wall Breakers and Dragons.',
  ] },
];

// ---------- spells: brewed by day at the Spell Factory, cast at night ----------
// cost is elixir to brew one; lvl is the Spell Factory level that unlocks it
const SPELLS = {
  lightning: { name: 'Lightning', icon: 'bolt', cost: 1200, lvl: 1, cd: 1.5, radius: 2, color: '#a8e0ff',
    dmg: () => 90 + (thLevel() - 1) * 45, desc: 'Strikes every raider in the area.' },
  heal: { name: 'Heal', icon: 'heart', cost: 1500, lvl: 1, cd: 1.5, radius: 3, color: '#6fe03a',
    desc: 'Restores 40% health to standing buildings in the area.' },
  freeze: { name: 'Freeze', icon: 'snow', cost: 2000, lvl: 2, cd: 1.5, radius: 2.5, color: '#7cd8f8', dur: 4,
    desc: 'Raiders in the area stop moving and attacking for 4 seconds.' },
};

// ---------- tiny helpers ----------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const T = 16;              // pixels per tile on the low-res canvas

// ---------- state ----------
let S = null;            // persistent village state
let units = [], shots = [], fx = [], texts = [], spawnQueue = [], flags = [];
let raidTime = 0, raidStats = null, speed = 1;
let buildTimer = 0, lastSpawnAt = 0;
const STUCK_LIMIT = 600;   // hidden safety net only: a raid that somehow can't finish ends after 10 quiet minutes
let selectedId = null, placing = null;  // placing: {type, x, y, moveId, ok}
let lifted = null;        // a building being moved by press-and-hold: {b, x, y, ok}
let fieldCache = new Map(), fieldVersion = 0;
let blocked = new Int32Array(N * N);   // 0 free, building id otherwise
let spellArmed = null, hover = null, spellCd = { lightning: 0, freeze: 0, heal: 0 };

// start over cleanly: no leftover raiders, shots, effects, selection or placement from the last game
function startNewVillage() {
  units = []; shots = []; fx = []; texts = []; spawnQueue = []; flags = [];
  raidTime = 0; buildTimer = 0; speed = 1;
  selectedId = null; placing = null; spellArmed = null; hover = null; lifted = null;
  for (const k in spellCd) spellCd[k] = 0;
  canvas.classList.remove('aiming');
  stopInfoAnim();
  newGame();
  rebuildBlocked();
  centerOn(15, 15);
  refreshUI();
}
function newGame() {
  S = { day: 1, phase: 'build', gold: 1000, elixir: 1000, nextId: 1, buildings: [], over: false, spells: { lightning: 0, heal: 0, freeze: 0 }, research: {}, researching: null, obstacles: [] };
  add('townhall', 13, 13, 1);
  add('cannon', 9, 14, 1);
  add('archer', 18, 11, 1);
  add('goldmine', 13, 8, 1);
  add('elixir', 8, 9, 1);
  scatterObstacles(14);
  rollMarket();
  save();
}
// ----- obstacles -----
const obstacleSize = (o) => OBSTACLES[o.kind].size;
function obstacleAt(tx, ty) {
  for (const o of S.obstacles || []) { const s = obstacleSize(o); if (tx >= o.x && tx < o.x + s && ty >= o.y && ty < o.y + s) return o; }
  return null;
}
// drop n obstacles on random free spots, keeping a tile of space around buildings
function scatterObstacles(n, kinds) {
  S.obstacles = S.obstacles || [];
  kinds = kinds || ['rock', 'rock', 'tree', 'tree', 'tree', 'crystal', 'crystal', 'wreck'];
  for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
    const kind = pick(kinds), s = OBSTACLES[kind].size;
    const x = Math.floor(rnd(0, GRID - s + 1)), y = Math.floor(rnd(0, GRID - s + 1));
    if (!areaClear(x - 1, y - 1, s + 2)) continue;
    S.obstacles.push({ id: 'o' + (S.nextObs = (S.nextObs || 0) + 1), kind, x, y });
    i++;
  }
}
// is a square of side s at (x, y) clear of buildings and obstacles? (the grid edge doesn't count against it)
function areaClear(x, y, side) {
  for (const b of S.buildings) { const t = def(b).size; if (x < b.x + t && x + side > b.x && y < b.y + t && y + side > b.y) return false; }
  for (const o of S.obstacles || []) { const t = obstacleSize(o); if (x < o.x + t && x + side > o.x && y < o.y + t && y + side > o.y) return false; }
  return true;
}
function clearObstacle(o) {
  const ob = OBSTACLES[o.kind];
  if (S.phase !== 'build') { toast('Clear obstacles during the day'); sfx('nope'); return; }
  if (!canAfford(ob.cost)) { toast(`Not enough ${resName(S.gold < ob.cost[0] ? 'gold' : 'elixir').toLowerCase()}`); sfx('nope'); return; }
  S.gold -= ob.cost[0]; S.elixir -= ob.cost[1];
  S.obstacles = S.obstacles.filter((x) => x !== o);
  const s = ob.size; burst(o.x + s / 2, o.y + s / 2, 10 + s * 5, [ob.col, '#ffffff', '#5f5f75']);
  sfx('build'); save(); refreshUI();
  toast(`${ob.name} cleared`);
}
// ----- the Exchange's prices: new every morning, different in each direction -----
function rollMarket() {
  const r = () => +rnd(-0.25, 0.25).toFixed(2);
  S.market = { day: S.day, g2e: r(), e2g: r() };   // offsets added to the Exchange's level rate
}
function marketRate(from, lvl) {
  if (!S.market || S.market.day !== S.day) rollMarket();
  const base = TYPES.market.rateEx[Math.max(1, lvl) - 1];
  return clamp(base + (from === 'gold' ? S.market.g2e : S.market.e2g), 0.2, 1);
}
function add(type, x, y, lvl, cons) {
  const b = { id: S.nextId++, type, x, y, lvl, hp: 0, destroyed: false, cons: cons || null, angle: 0.6, cd: 0 };
  b.hp = maxHp(b);
  S.buildings.push(b);
  return b;
}
const def = (b) => TYPES[b.type];
function maxHp(b) { const t = def(b); return Math.round(t.hp[Math.max(0, b.lvl - 1)] * bonus('hp')); }   // Plating research adds health
const thLevel = () => (S.buildings.find((b) => b.type === 'townhall') || { lvl: 1 }).lvl;
// a building works once it is built; while it is being upgraded it keeps working at its current level
const active = (b) => b.lvl >= 1 && !b.destroyed;
const countOf = (type) => S.buildings.filter((b) => b.type === type).length;
const limitOf = (type) => LIMITS[type][thLevel() - 1];
function levelCap(type) {
  if (type === 'townhall') return TYPES.townhall.max;
  return Math.min(TYPES[type].max, thLevel() + 1);
}
// storage space (Compression research adds to all of it)
const thCap = () => Math.round(TYPES.townhall.cap[thLevel() - 1] * bonus('cap'));
const storeCap = (b) => Math.round(def(b).store[b.lvl - 1] * bonus('cap'));
function capOf(res) {
  let cap = thCap();
  for (const b of S.buildings) {
    if (b.lvl < 1) continue;
    if ((res === 'gold' && b.type === 'goldstore') || (res === 'elixir' && b.type === 'elixstore')) cap += storeCap(b);
  }
  return cap;
}
// Where resources live: the Town Hall fills first, the rest is split evenly across that resource's storages
// (a storage that is full passes its share on to the others).
function storageSplit(res) {
  const total = S[res];
  const out = new Map([['th', Math.min(total, thCap())]]);
  let rest = total - out.get('th');
  const kind = res === 'gold' ? 'goldstore' : 'elixstore';
  const stores = S.buildings.filter((b) => b.type === kind && b.lvl >= 1).sort((a, b) => storeCap(a) - storeCap(b));
  stores.forEach((b, i) => { const give = Math.min(storeCap(b), rest / (stores.length - i)); out.set(b.id, give); rest -= give; });
  return out;
}
function storedIn(b, res) {
  if (b.type === 'townhall') return storageSplit(res).get('th');
  if ((b.type === 'goldstore' && res === 'gold') || (b.type === 'elixstore' && res === 'elixir')) return storageSplit(res).get(b.id) || 0;
  return 0;
}
function storedFrac(b) {
  if (!b.id || !S) return 0.6;   // shop pictures
  const res = b.type === 'goldstore' ? 'gold' : 'elixir';
  return b.lvl >= 1 ? clamp(storedIn(b, res) / storeCap(b), 0, 1) : 0;
}
function gain(res, amount) { S[res] = clamp(S[res] + amount, 0, capOf(res)); }
function priceOf(type, lvl) { return TYPES[type].cost[lvl - 1]; }
function canAfford(p) { return S.gold >= p[0] && S.elixir >= p[1]; }

function save() {
  if (!S) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ }
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.buildings) || s.over) return false;
    s.phase = 'build';   // saves are only made while building (older saves called it 'night')
    s.spells = Object.assign({ lightning: 0, heal: 0, freeze: 0 }, s.spells || {});
    // walls were removed from the game: refund them (and any stored ones) as gold
    const oldWalls = s.buildings.filter((b) => b.type === 'wall').length + (Array.isArray(s.wallStash) ? s.wallStash.length : 0);
    // builders were removed from the game too: refund each Builder's Hut (placed or stored) as gold
    const huts = s.buildings.filter((b) => b.type === 'builder').length + (Array.isArray(s.inventory) ? s.inventory.filter((b) => b.type === 'builder').length : 0);
    s.buildings = s.buildings.filter((b) => TYPES[b.type]);
    if (oldWalls) s.gold = (s.gold || 0) + oldWalls * 50;
    if (huts) s.gold = (s.gold || 0) + huts * 1000;
    delete s.wallStash;
    s.research = s.research || {}; s.researching = s.researching || null;
    for (const b of s.buildings) b.destroyed = false;   // older saves could hold damage
    const stored = (Array.isArray(s.inventory) ? s.inventory : []).filter((b) => TYPES[b.type]);
    delete s.inventory;   // the pick-up inventory is gone: stored buildings go back on the map below
    S = s;
    const hadObstacles = Array.isArray(S.obstacles);
    S.obstacles = hadObstacles ? S.obstacles.filter((o) => OBSTACLES[o.kind]) : [];
    for (const b of stored) {
      const spot = freeSpotFor(b.type, { x: 13, y: 13 });
      if (spot) { b.x = spot.x; b.y = spot.y; S.buildings.push(b); }
      else { const p = TYPES[b.type].cost[0]; S.gold += p[0]; S.elixir += p[1]; }   // no room at all: refund it
    }
    if (!hadObstacles) scatterObstacles(10);
    for (const b of S.buildings) b.hp = maxHp(b);   // whole again, including any Plating research bonus
    return true;
  } catch (e) { return false; }
}
function bestDay() { try { return +localStorage.getItem(BEST_KEY) || 0; } catch (e) { return 0; } }
function setBest(d) { try { if (d > bestDay()) localStorage.setItem(BEST_KEY, String(d)); } catch (e) { /* ignore */ } }

// ---------- grid occupancy ----------
const cellIndex = (x, y) => (y + MARGIN) * N + (x + MARGIN);
const inField = (x, y) => x >= -MARGIN && y >= -MARGIN && x < GRID + MARGIN && y < GRID + MARGIN;
function rebuildBlocked() {
  blocked.fill(0);
  for (const b of S.buildings) {
    if (b.destroyed || def(b).trap) continue;   // traps lie flat: raiders walk right over them
    const s = def(b).size;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) blocked[cellIndex(b.x + dx, b.y + dy)] = b.id;
  }
  fieldVersion++;
  fieldCache.clear();
}
const byId = (id) => S.buildings.find((b) => b.id === id);
function fits(type, x, y, ignoreId) {
  const s = TYPES[type].size;
  if (x < 0 || y < 0 || x + s > GRID || y + s > GRID) return false;
  for (const b of S.buildings) {
    if (b.id === ignoreId) continue;
    const t = def(b).size;
    if (x < b.x + t && x + s > b.x && y < b.y + t && y + s > b.y) return false;
  }
  for (const o of S.obstacles || []) {
    const t = obstacleSize(o);
    if (x < o.x + t && x + s > o.x && y < o.y + t && y + s > o.y) return false;
  }
  return true;
}

// ---------- pathfinding: one distance field per (target, range) ----------
function distToRect(px, py, b) {
  const s = def(b).size;
  const dx = Math.max(b.x - px, 0, px - (b.x + s));
  const dy = Math.max(b.y - py, 0, py - (b.y + s));
  return Math.hypot(dx, dy);
}
const HEAP_D = new Float64Array(N * N * 9), HEAP_I = new Int32Array(N * N * 9);   // scratch space for getField
const BUILDING_COST = 90;  // raiders walk around buildings; they break through one only when there is no other route
function getField(b, range, d) {
  d = d || UNITS.barbarian;
  const key = b.id + ':' + range + ':' + (d.name || '');
  const hit = fieldCache.get(key);
  if (hit) return hit;
  const dist = new Float32Array(N * N).fill(Infinity);
  // binary heap on two reusable typed arrays (no per-entry allocations: this runs whenever the map changes mid-raid)
  let hn = 0;
  const push = (i, d) => {
    let k = hn++;
    while (k > 0) { const p = (k - 1) >> 1; if (HEAP_D[p] <= d) break; HEAP_D[k] = HEAP_D[p]; HEAP_I[k] = HEAP_I[p]; k = p; }
    HEAP_D[k] = d; HEAP_I[k] = i;
  };
  const pop = () => {   // leaves the smallest entry in popD / popI
    popD = HEAP_D[0]; popI = HEAP_I[0];
    const d = HEAP_D[--hn], i = HEAP_I[hn];
    let k = 0;
    for (;;) {
      const l = 2 * k + 1, r = l + 1; let m = -1, md = d;
      if (l < hn && HEAP_D[l] < md) { m = l; md = HEAP_D[l]; }
      if (r < hn && HEAP_D[r] < md) m = r;
      if (m < 0) break;
      HEAP_D[k] = HEAP_D[m]; HEAP_I[k] = HEAP_I[m]; k = m;
    }
    HEAP_D[k] = d; HEAP_I[k] = i;
  };
  let popD = 0, popI = 0;
  // goals: cells within attack range of the target's footprint. Buildings sitting on those cells
  // count too (entering them means breaking them), so a target hemmed in on every side is still reachable.
  for (let y = -MARGIN; y < GRID + MARGIN; y++) for (let x = -MARGIN; x < GRID + MARGIN; x++) {
    const i = cellIndex(x, y);
    if (blocked[i] === b.id || x < 0 || y < 0 || x >= GRID || y >= GRID) continue;   // raiders attack from inside the grid only
    if (distToRect(x + 0.5, y + 0.5, b) <= range + 0.45) { dist[i] = 0; push(i, 0); }
  }
  const cost = (i) => {
    const id = blocked[i];
    if (!id) return 1;
    const o = byId(id);
    if (!o) return 1;
    return o === b ? Infinity : BUILDING_COST;
  };
  while (hn > 0) {
    pop();
    const d = popD, i = popI;
    if (d > dist[i]) continue;
    const x = (i % N) - MARGIN, y = Math.floor(i / N) - MARGIN;
    // cost to step from neighbour n into i is paid by n (we search backwards from the goals)
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const nx = x + ox, ny = y + oy;
      if (!inField(nx, ny)) continue;
      const n = cellIndex(nx, ny);
      if (blocked[n] && cost(n) === Infinity) continue;
      if (ox && oy && (blocked[cellIndex(x + ox, y)] || blocked[cellIndex(x, y + oy)])) continue;
      const step = (ox && oy ? 1.414 : 1) * cost(i);
      if (step === Infinity) continue;
      const nd = d + step;
      if (nd < dist[n]) { dist[n] = nd; push(n, nd); }
    }
  }
  const f = { dist, cost };
  fieldCache.set(key, f);
  return f;
}

// ---------- waves ----------
function waveFor(day) {
  let budget = Math.round(2 + day * 1.1 + day * day * 0.08);
  const pool = [['barbarian', 6]];
  if (day >= 2) pool.push(['archer', 5]);
  if (day >= 3) pool.push(['goblin', 3]);
  if (day >= 5) pool.push(['giant', 3], ['sapper', 2]);
  if (day >= 7) pool.push(['brute', 3]);
  if (day >= 9) pool.push(['shaman', 2]);
  const list = [];
  // boss days bring dragons
  if (day >= 10 && day % 4 === 2) {
    const dragons = Math.min(4, 1 + Math.floor((day - 10) / 8));
    for (let i = 0; i < dragons; i++) { list.push('dragon'); budget -= 14; }
  }
  const total = pool.reduce((a, p) => a + p[1], 0);
  let guard = 400;
  while (budget > 0 && guard--) {
    let r = Math.random() * total, type = pool[0][0];
    for (const [t, w] of pool) { if ((r -= w) <= 0) { type = t; break; } }
    const sp = UNITS[type].space;
    if (sp > budget && budget >= 1) { list.push('barbarian'); budget -= 1; continue; }
    list.push(type); budget -= sp;
  }
  return list;
}
function edgePoint() {
  const side = Math.floor(Math.random() * 4), t = rnd(3, GRID - 3), o = -0.8;   // just outside the grid edge
  if (side === 0) return { x: t, y: o };
  if (side === 1) return { x: GRID - o, y: t };
  if (side === 2) return { x: t, y: GRID - o };
  return { x: o, y: t };
}

// ---------- day / night ----------
function startRaid() {
  if (S.phase !== 'build' || placing) return;
  deselect();
  S.phase = 'raid';
  units = []; shots = []; fx = []; texts = []; spawnQueue = []; flags = [];
  raidTime = 0; lastSpawnAt = 0;
  spellArmed = null; for (const k in spellCd) spellCd[k] = 0;
  raidStats = { stolenGold: 0, stolenElixir: 0, lostGold: 0, lostElixir: 0, kills: 0, total: 0, startCount: S.buildings.length };
  rebuildBlocked();
  const list = waveFor(S.day);
  raidStats.total = list.length;
  const groups = clamp(1 + Math.floor(S.day / 4), 1, 3);
  const points = Array.from({ length: groups }, edgePoint);
  flags = points.map((p) => ({ ...p }));
  list.forEach((type, i) => {
    const g = i % groups, p = points[g];
    const along = rnd(-1.5, 1.5), out = rnd(0, 0.5);   // spread along the edge, never deeper than a tile outside
    const horiz = p.y < 0 || p.y > GRID;
    spawnQueue.push({ type, at: 0.8 + Math.floor(i / groups) * 0.4 + g * 1 + rnd(0, 0.2),
      x: horiz ? clamp(p.x + along, 1, GRID - 1) : p.x + (p.x < 0 ? -out : out), y: horiz ? p.y + (p.y < 0 ? -out : out) : clamp(p.y + along, 1, GRID - 1) });
  });
  spawnQueue.sort((a, b) => a.at - b.at);
  sfx('horn');
  refreshUI();
}
function spawnUnit(q) {
  const d = UNITS[q.type];
  const hpMul = 1 + Math.max(0, S.day - 8) * 0.06;
  units.push({ type: q.type, d, x: q.x, y: q.y, hp: d.hp * hpMul, maxhp: d.hp * hpMul, target: null, wall: null,
    next: null, cd: rnd(0, 0.4), dir: 1, walk: Math.random() * 6, flash: 0, ox: rnd(-0.15, 0.15), oy: rnd(-0.15, 0.15), z: 0 });
}
function endRaid(victory) {
  if (S.phase !== 'raid') return;
  spellArmed = null;
  canvas.classList.remove('aiming');
  if (!victory) {
    // the Town Hall fell: the run is over, right now
    S.phase = 'lost';
    S.over = true;
    setBest(S.day - 1);
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    sfx('lose');
    showGameOver(S.day - 1);
    refreshUI();
    return;
  }
  // survived: after a short beat, show what the mines and collectors earned, then the player starts the day
  S.phase = 'won';
  setBest(S.day);
  sfx('win');
  buildTimer = 1.2;
  refreshUI();
}
function nightIncome() {
  const r = { mines: 0, mineGold: 0, pumps: 0, pumpElixir: 0, idle: 0 };
  for (const b of S.buildings) {
    if (!def(b).prod) continue;
    if (!active(b)) { r.idle++; continue; }
    const amount = Math.round(def(b).prod[b.lvl - 1] * bonus('prod') * clamp(b.hp / maxHp(b), 0, 1));   // damaged mines earn less; Efficiency research earns more
    if (def(b).res === 'both') { r.mineGold += amount; r.pumpElixir += amount; }
    else if (def(b).res === 'gold') { r.mines++; r.mineGold += amount; } else { r.pumps++; r.pumpElixir += amount; }
  }
  return r;
}
// end of night: the builders finish their work and the mines pay out; show just that
function showNightSummary() {
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  const r = nightIncome();
  const before = { g: S.gold, e: S.elixir };
  gain('gold', r.mineGold); gain('elixir', r.pumpElixir);
  const done = [];
  for (const b of S.buildings) {
    if (!b.cons) continue;
    b.cons.days -= 1;
    if (b.cons.days <= 0) {   // a finished project comes back brand new
      const isNew = b.lvl < 1;
      b.lvl = b.cons.to; b.cons = null; b.destroyed = false; b.hp = maxHp(b);
      done.push({ b, isNew });
    }
  }
  if (done.length) rebuildBlocked();
  // research also moves on overnight (as long as you still have a lab)
  let studied = '';
  if (S.researching && S.buildings.some((x) => x.type === 'lab' && x.lvl >= 1)) {
    S.researching.days -= 1;
    if (S.researching.days <= 0) {
      const k = S.researching.key;
      S.research[k] = rlvl(k) + 1;
      studied = `${RESEARCH[k].name} → Lv ${S.research[k]}`;
      S.researching = null;
    }
  }
  // what the raid cost: spilled from damaged storages plus what goblins stole
  const lostG = raidStats.lostGold + raidStats.stolenGold, lostE = raidStats.lostElixir + raidStats.stolenElixir;
  const row = (ico, label, val) => `<div class="sum-row"><span data-ico="${ico}" data-px="18"></span><span class="sum-label">${label}</span><b>${val}</b></div>`;
  const merged = new Map();   // "Wall built x3" instead of three rows
  for (const { b, isNew } of done) {
    const key = def(b).name + (isNew ? ' built' : ` → Lv ${b.lvl}`);
    merged.set(key, (merged.get(key) || 0) + 1);
  }
  const doneRows = [...merged].map(([k, n]) => `<div class="sum-row"><span data-ico="hammer" data-px="18"></span><span class="sum-label">${k}</span><b>${n > 1 ? '×' + n : '✔'}</b></div>`).join('')
    + (studied ? `<div class="sum-row"><span data-ico="stats" data-px="18"></span><span class="sum-label">${studied}</span><b>✔</b></div>` : '');
  popup(`NIGHT ${S.day} SURVIVED`, `
    <div class="summary">
      ${row('gold', resName('gold'), '+' + fmt(Math.max(0, S.gold - before.g)))}
      ${row('elixir', resName('elixir'), '+' + fmt(Math.max(0, S.elixir - before.e)))}
      ${lostG + lostE ? `<div class="sum-row bad"><span data-ico="sword" data-px="18"></span><span class="sum-label">Lost in the raid</span><b>${[lostG && '-' + fmt(lostG) + ' ' + resName('gold').toLowerCase(), lostE && '-' + fmt(lostE) + ' ' + resName('elixir').toLowerCase()].filter(Boolean).join(' · ')}</b></div>` : ''}
      ${doneRows}
    </div>`, [[`Start day ${S.day + 1}`, 'go', () => { closeModal(); startBuild(); }]], '', { dismiss: () => { closeModal(); startBuild(); } });
}
function startBuild() {
  S.day++;
  S.phase = 'build';
  units = []; shots = []; texts = []; spawnQueue = []; flags = [];
  for (const b of S.buildings) {   // every morning the village is whole again (no repairs needed), and mines are re-armed
    b.destroyed = false; b.hp = maxHp(b);
    b.cd = 0; b.flash = 0; b.target = null; b.spillAcc = null; b.spent = false; b.beamT = 0;
  }
  rollMarket();
  // now and then something new grows in a free spot
  if ((S.obstacles || []).length < 18 && Math.random() < 0.35) scatterObstacles(1, ['tree', 'tree', 'crystal']);
  rebuildBlocked();
  save();
  refreshUI();
}

// ---------- simulation ----------
function step(dt) {
  if (S.phase === 'won') {
    updateFx(dt);
    if (buildTimer > 0) { buildTimer -= dt; if (buildTimer <= 0) showNightSummary(); }
    return;
  }
  if (S.phase !== 'raid') { updateFx(dt); return; }
  raidTime += dt;
  for (const k in spellCd) spellCd[k] = Math.max(0, spellCd[k] - dt);
  while (spawnQueue.length && spawnQueue[0].at <= raidTime) { spawnUnit(spawnQueue.shift()); lastSpawnAt = raidTime; }
  for (const b of S.buildings) if (active(b) && def(b).cat === 'defense') updateDefense(b, dt);
  for (const b of S.buildings) if (b.type === 'medbay' && active(b)) updateMedbay(b, dt);
  for (const u of units) updateUnit(u, dt);
  for (const u of units) if (u.d.healer && u.hp > 0) updateHealer(u, dt);
  if (S.phase !== 'raid') return;   // the Town Hall fell during this step
  units = units.filter((u) => u.hp > 0);
  updateShots(dt);
  updateFx(dt);
  if (S.phase !== 'raid') return;
  if (!spawnQueue.length && !units.length && raidTime > 3) endRaid(true);
  else if (!spawnQueue.length && raidTime - lastSpawnAt > STUCK_LIMIT) {   // safety net for a raider that got stuck somewhere
    for (const u of units) fx.push({ kind: 'ghost', x: u.x, y: u.y, t: 0, life: 0.9 });
    units = [];
    endRaid(true);
  }
}

// Damage to the Town Hall or a storage spills part of what it holds: about half if a full one is destroyed.
const SPILL = 0.5;
function spill(b, dmg) {
  const res = b.type === 'townhall' ? ['gold', 'elixir'] : def(b).cat === 'resource' && def(b).store ? [def(b).res] : [];
  for (const r of res) {
    b.spillAcc = b.spillAcc || {};
    b.spillAcc[r] = (b.spillAcc[r] || 0) + storedIn(b, r) * SPILL * Math.min(dmg, Math.max(0, b.hp + dmg)) / maxHp(b);
    const n = Math.floor(b.spillAcc[r]);
    if (n < 1) continue;
    b.spillAcc[r] -= n;
    const lost = Math.min(S[r], n);
    S[r] -= lost;
    if (r === 'gold') raidStats.lostGold += lost; else raidStats.lostElixir += lost;
    if (lost >= 5 || b.hp <= 0) { const c = center(b); floatText(c.x + rnd(-0.6, 0.6), c.y, '-' + lost, resCol(r)); }
  }
}
function hurtBuilding(b, dmg, attacker) {
  if (b.destroyed || def(b).trap) return;   // traps are in the ground: nothing hits them
  dmg *= 1 - shieldFor(b);                  // a Shield Dome nearby soaks part of it
  b.hp -= dmg;
  b.flash = 0.12;
  if (attacker && attacker.type === 'goblin') steal(b, dmg);
  if (S.phase === 'raid') spill(b, dmg);
  if (b.hp <= 0) {
    b.hp = 0; b.destroyed = true;
    const s = def(b).size, c = center(b);
    burst(c.x, c.y, 8 + s * 6, ['#5f5f75', '#8f8fa3', '#3a2a18', '#f8a830']);
    fx.push({ kind: 'boom', x: c.x, y: c.y, r: s * 0.9, t: 0, life: 0.45 });
    sfx('boom');
    rebuildBlocked();
    if (b.type === 'townhall') endRaid(false);
  }
}
function steal(b, dmg) {
  const t = def(b);
  const take = (res) => {
    const amount = Math.min(Math.floor(storedIn(b, res)), Math.round(dmg * 1.6));   // only what this building holds
    if (amount <= 0) return;
    S[res] -= amount;
    if (res === 'gold') raidStats.stolenGold += amount; else raidStats.stolenElixir += amount;
    const c = center(b);
    floatText(c.x, c.y, '-' + amount, res === 'gold' ? '#f8c830' : '#e04ce8');
  };
  if (b.type === 'townhall') { take('gold'); take('elixir'); }
  else if (t.cat === 'resource') take(t.res);
}
function center(b) { const s = def(b).size; return { x: b.x + s / 2, y: b.y + s / 2 }; }

function chooseTarget(u) {
  const alive = S.buildings.filter((b) => !b.destroyed && !def(b).trap);
  const nonWall = alive;
  let pool = nonWall;
  if (u.d.pref === 'resource') {
    const r = nonWall.filter((b) => def(b).cat === 'resource' || b.type === 'townhall');
    if (r.length) pool = r;
  } else if (u.d.pref === 'defense') {
    const r = nonWall.filter((b) => def(b).cat === 'defense');
    if (r.length) pool = r;
  }
  let best = null, bd = Infinity;
  for (const b of pool) { const d = distToRect(u.x, u.y, b); if (d < bd) { bd = d; best = b; } }
  return best;
}

function updateUnit(u, dt) {
  u.flash = Math.max(0, u.flash - dt);
  if (S.phase !== 'raid') return;
  if (u.frozen > 0) { u.frozen -= dt; return; }
  if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slowAmt = 0; }
  // Decoy Beacons pull in every raider that comes close enough (checked a few times a second)
  u.tauntCd = (u.tauntCd || 0) - dt;
  if (u.tauntCd <= 0) {
    u.tauntCd = 0.3;
    let lure = null, ld = Infinity;
    for (const b of S.buildings) {
      if (b.type !== 'beacon' || !active(b)) continue;
      const dd = distToRect(u.x, u.y, b);
      if (dd <= TYPES.beacon.taunt[b.lvl - 1] && dd < ld) { ld = dd; lure = b; }
    }
    if (lure && u.target !== lure) { u.target = lure; u.next = null; u.wall = null; }
  }
  u.cd -= dt;
  if (!u.target || u.target.destroyed) { u.target = chooseTarget(u); u.next = null; u.wall = null; }
  if (!u.target) return;
  const d = u.d;
  // breaking through a building that stands in the way
  if (u.wall) {
    if (u.wall.destroyed || u.wallVer !== fieldVersion) { u.wall = null; u.next = null; }
    else { attack(u, u.wall); return; }
  }
  const range = d.range;
  // close enough to hit (matches the goal cells of the path field, so no one walks over anything)
  const inside = u.x >= 0 && u.y >= 0 && u.x < GRID && u.y < GRID;
  if (inside && distToRect(u.x, u.y, u.target) <= range + 0.45) { attack(u, u.target); return; }
  u.chkT = (u.chkT || 0) + dt;
  if (u.chkT > 2.5) {
    if (Math.hypot(u.x - (u.cx0 ?? u.x + 9), u.y - (u.cy0 ?? 0)) < 0.3) { unstick(u); if (u.wall) return; }
    u.chkT = 0; u.cx0 = u.x; u.cy0 = u.y;
  }
  if (u.pathVer !== fieldVersion) { u.next = null; u.pathVer = fieldVersion; }   // the map changed: re-plan
  if (!u.next || Math.hypot(u.next.x - u.x, u.next.y - u.y) < 0.12) {
    const f = getField(u.target, range, d);
    const cx = Math.floor(u.x), cy = Math.floor(u.y);
    // the best next step is the neighbour with the lowest "cost to step onto it + cost from there",
    // so a building that is cheap to path *from* but expensive to break is not mistaken for a shortcut
    let best = null, bd = Infinity;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const nx = cx + ox, ny = cy + oy;
      if (!inField(nx, ny)) continue;
      if (ox && oy && (blocked[cellIndex(cx + ox, cy)] || blocked[cellIndex(cx, cy + oy)])) continue;   // no squeezing past corners
      const i = cellIndex(nx, ny), v = f.dist[i] + (ox && oy ? 1.414 : 1) * f.cost(i);
      if (v < bd - 0.01) { bd = v; best = { x: nx, y: ny }; }
    }
    if (bd === Infinity) best = null;
    if (!best) {
      // nowhere better to step: break the nearest building touching us, if any; otherwise step to the cell centre
      let nb = null, nd = Infinity;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const id = inField(cx + ox, cy + oy) && blocked[cellIndex(cx + ox, cy + oy)];
        const o = id && byId(id);
        if (o && !o.destroyed) { const dd = distToRect(u.x, u.y, o); if (dd < nd) { nd = dd; nb = o; } }
      }
      if (nb) { u.wall = nb; u.wallVer = fieldVersion; return; }
      u.next = { x: cx + 0.5, y: cy + 0.5 };
    } else {
      const occ = blocked[cellIndex(best.x, best.y)];
      if (occ) { const o = byId(occ); if (o && !o.destroyed) { u.wall = o; u.wallVer = fieldVersion; return; } }   // a building is in the way: break it
      u.next = { x: best.x + 0.5 + u.ox, y: best.y + 0.5 + u.oy };
    }
  }
  const tx = u.next.x, ty = u.next.y;
  const dx = tx - u.x, dy = ty - u.y, len = Math.hypot(dx, dy) || 1;
  const v = d.speed * (u.slowT > 0 ? 1 - u.slowAmt : 1) * dt;   // Frost Towers slow raiders down
  u.x += (dx / len) * Math.min(v, len);
  u.y += (dy / len) * Math.min(v, len);
  if (Math.abs(dx) > 0.01) u.dir = dx > 0 ? 1 : -1;
  if (Math.hypot(dx, dy) > 0.01) u.heading = Math.atan2(dy, dx);
  u.walk += dt * 10;
}

// last resort for a raider that can't make progress: break the first thing between it and its target
function unstick(u) {
  const c = center(u.target), d = Math.hypot(c.x - u.x, c.y - u.y);
  for (let k = 0.3; k < d; k += 0.25) {
    const x = Math.floor(u.x + ((c.x - u.x) * k) / d), y = Math.floor(u.y + ((c.y - u.y) * k) / d);
    const id = inField(x, y) && blocked[cellIndex(x, y)];
    const o = id && byId(id);
    if (o && !o.destroyed && o !== u.target) { u.wall = o; u.wallVer = fieldVersion; u.next = null; return; }
  }
  u.next = { x: c.x, y: c.y };
}
function attack(u, b) {
  u.chkT = 0; u.cx0 = u.x; u.cy0 = u.y;
  const c = center(b);
  const ddx = c.x - u.x;
  if (Math.abs(ddx) > 0.01) u.dir = ddx > 0 ? 1 : -1;
  u.heading = Math.atan2(c.y - u.y, c.x - u.x);
  if (u.cd > 0) return;
  u.cd = u.d.rate;
  u.swing = 0.18;
  const d = u.d;
  if (d.bomb) {
    for (const o of S.buildings) {
      if (o.destroyed || def(o).trap) continue;
      if (distToRect(u.x, u.y, o) <= 1.2) hurtBuilding(o, d.dmg, u);   // a Sapper's blast hurts everything close by
    }
    fx.push({ kind: 'boom', x: u.x, y: u.y, r: 1.4, t: 0, life: 0.4 });
    burst(u.x, u.y, 14, ['#f8a830', '#f8e070', '#5f5f75']);
    sfx('boom');
    u.hp = 0;
    return;
  }
  let dmg = d.dmg;
  if (d.ranged) {
    shots.push({ kind: d.fire ? 'fire' : 'enemyArrow', x: u.x, y: u.y, z: 4, tx: c.x + rnd(-0.4, 0.4), ty: c.y + rnd(-0.4, 0.4), b, dmg, from: u, speed: d.fire ? 7 : 11, splash: d.splash || 0 });
  } else {
    if (u.type === 'goblin' && (def(b).cat === 'resource' || b.type === 'townhall')) dmg *= 2;
    hurtBuilding(b, dmg, u);
    sparks(u.x + (c.x - u.x) * 0.3, u.y + (c.y - u.y) * 0.3);
    sfx('hit');
  }
}

// a defense's reach and hit, with research bonuses (Optics: range, Firepower: damage)
const defRange = (t) => t.range * bonus('range');
const defDmg = (b) => def(b).dmg[b.lvl - 1] * bonus('dmg') * (1 + ampFor(b));
// the strongest working aura of one kind that reaches building b (Amplifier: boost, Shield Dome: shield)
function auraFor(b, type, key) {
  let best = 0;
  const c = center(b);
  for (const o of S.buildings) {
    if (o.type !== type || !active(o)) continue;
    const t = def(o);
    if (distToRect(c.x, c.y, o) <= t.range) best = Math.max(best, t[key][o.lvl - 1]);
  }
  return best;
}
const ampFor = (b) => (S.phase === 'raid' || S.phase === 'won' ? auraFor(b, 'amplifier', 'boost') : 0);
const shieldFor = (b) => auraFor(b, 'dome', 'shield');
function updateDefense(b, dt) {
  const t = def(b), lvl = b.lvl;
  if (b.type === 'beacon') return;   // the Decoy Beacon doesn't shoot: it pulls raiders in (see updateUnit)
  const c = center(b);
  if (t.trap) {   // Land Mine: goes off under the first raider to come close, once a night
    if (b.spent) return;
    if (!units.some((u) => u.hp > 0 && distToRect(u.x, u.y, b) <= t.trigger)) return;
    b.spent = true;
    const dmg = defDmg(b);
    for (const u of units) if (u.hp > 0 && Math.hypot(u.x - c.x, u.y - c.y) <= t.splash) hurtUnit(u, dmg);
    fx.push({ kind: 'boom', x: c.x, y: c.y, r: t.splash, t: 0, life: 0.45, fire: true });
    burst(c.x, c.y, 16, ['#f8a830', '#f8e070', '#ff3b5c']);
    sfx('boom');
    return;
  }
  const range = defRange(t);
  b.cd -= dt;
  if (t.aura) {   // Frost Tower: everything in range is slowed, and takes a little damage each second
    let any = false;
    for (const u of units) {
      if (u.hp <= 0 || Math.hypot(u.x - c.x, u.y - c.y) > range) continue;
      any = true;
      u.slowT = 0.25; u.slowAmt = Math.max(u.slowAmt || 0, t.slow[lvl - 1]);
      if (b.cd <= 0) hurtUnit(u, defDmg(b));
    }
    if (b.cd <= 0 && any) { b.cd = t.rate; fx.push({ kind: 'pulse', x: c.x, y: c.y, r: range, c: '#9be7ff', t: 0, life: 0.8 }); }
    else if (b.cd <= 0) b.cd = 0;
    return;
  }
  const valid = (u) => u && u.hp > 0 && (() => {
    const dd = Math.hypot(u.x - c.x, u.y - c.y);
    return dd <= range && (!t.minRange || dd >= t.minRange);
  })();
  if (b.type === 'sniper' && b.cd <= 0) b.target = null;   // the Sniper re-picks the toughest raider before every shot
  if (!valid(b.target)) {
    b.target = null; b.beamT = 0; let bd = Infinity;
    for (const u of units) {
      if (!valid(u)) continue;
      const dd = b.type === 'sniper' ? -u.hp : Math.hypot(u.x - c.x, u.y - c.y);
      if (dd < bd) { bd = dd; b.target = u; }
    }
  }
  const u = b.target;
  if (!u) { b.beamT = 0; return; }
  if (t.ramp) b.beamT = (b.beamT || 0) + dt;
  const goal = Math.atan2(u.y - c.y, u.x - c.x);
  let da = goal - b.angle;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  b.angle += clamp(da, -dt * 9, dt * 9);
  if (b.cd > 0) return;
  b.cd = t.rate;
  const dmg = defDmg(b);
  if (b.type === 'cannon') {
    shots.push({ kind: 'ball', x: c.x, y: c.y, z: 7, target: u, dmg, speed: 13 });
    b.recoil = 0.12; sfx('cannon');
  } else if (b.type === 'archer') {
    shots.push({ kind: 'arrow', x: c.x, y: c.y, z: 22, target: u, dmg, speed: 17 });
    sfx('arrow');
  } else if (b.type === 'mortar') {
    shots.push({ kind: 'shell', x: c.x, y: c.y, z: 10, sx: c.x, sy: c.y, tx: u.x, ty: u.y, t: 0, life: 1.3, dmg, splash: t.splash });
    b.recoil = 0.2; sfx('mortar');
  } else if (b.type === 'airdef') {
    shots.push({ kind: 'rocket', x: c.x, y: c.y, z: 16, target: u, dmg, speed: 9 });
    sfx('rocket');
  } else if (b.type === 'sniper') {
    shots.push({ kind: 'snipe', x: c.x, y: c.y, z: 12, target: u, dmg, speed: 32 });
    b.recoil = 0.15; sfx('snipe');
  } else if (b.type === 'flamer') {   // scorches everything in a cone in front of it
    for (const o of units) {
      if (o.hp <= 0) continue;
      const dd = Math.hypot(o.x - c.x, o.y - c.y);
      if (dd > range) continue;
      let da2 = Math.atan2(o.y - c.y, o.x - c.x) - b.angle;
      while (da2 > Math.PI) da2 -= TAU; while (da2 < -Math.PI) da2 += TAU;
      if (Math.abs(da2) <= t.cone || dd < 0.8) hurtUnit(o, dmg);
    }
    for (let i = 0; i < 4; i++) {
      const a = b.angle + rnd(-t.cone, t.cone) * 0.8, sp = rnd(4, 7);
      fx.push({ kind: 'bit', x: c.x + Math.cos(b.angle) * 0.6, y: c.y + Math.sin(b.angle) * 0.6, z: 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: rnd(0.25, 0.45), c: pick(['#ff8a3d', '#ffd23f', '#ff3b5c']) });
    }
    sfx('flame');
  } else if (b.type === 'laser') {   // a beam that gets hotter the longer it stays on one raider
    hurtUnit(u, dmg * Math.min(t.ramp, 1 + b.beamT * 0.6));
    fx.push({ kind: 'beam', x: c.x, y: c.y, tx: u.x, ty: u.y, heat: Math.min(1, b.beamT / ((t.ramp - 1) / 0.6)), t: 0, life: 0.2 });
    sfx('laser');
  } else if (b.type === 'tesla') {   // instant lightning that jumps to more raiders, a little weaker each jump
    const hit = [u], pts = [[c.x, c.y], [u.x, u.y]];
    let cur = u, d = dmg;
    hurtUnit(u, d);
    for (let k = 0; k < t.chain[lvl - 1]; k++) {
      let nx = null, nd = 2.6;
      for (const o of units) { if (o.hp <= 0 || hit.includes(o)) continue; const dd = Math.hypot(o.x - cur.x, o.y - cur.y); if (dd < nd) { nd = dd; nx = o; } }
      if (!nx) break;
      d *= 0.85; hurtUnit(nx, d); hit.push(nx); pts.push([nx.x, nx.y]); cur = nx;
    }
    fx.push({ kind: 'chain', pts, t: 0, life: 0.22 });
    sfx('zap');
  }
}
// Med Bay: patches up the most damaged buildings around it during a raid (it can't bring back destroyed ones)
function updateMedbay(b, dt) {
  const t = def(b), c = center(b), heal = t.heal[b.lvl - 1] * dt;
  b.pulse = (b.pulse || 0) - dt;
  const hurt = S.buildings.filter((o) => !o.destroyed && !def(o).trap && o.hp < maxHp(o) && distToRect(c.x, c.y, o) <= t.range)
    .sort((a, o) => a.hp / maxHp(a) - o.hp / maxHp(o)).slice(0, t.healTargets);
  const any = hurt.length > 0;
  for (const o of hurt) o.hp = Math.min(maxHp(o), o.hp + heal);
  if (any && b.pulse <= 0) { b.pulse = 1.2; fx.push({ kind: 'pulse', x: c.x, y: c.y, r: t.range, c: '#ff7ab8', t: 0, life: 0.9 }); }
}
// Shaman: heals raiders near it a little each second
function updateHealer(u, dt) {
  u.healCd = (u.healCd || 0) - dt;
  if (u.healCd > 0) return;
  u.healCd = 1;
  let any = false;
  for (const o of units) {
    if (o.hp <= 0 || o.hp >= o.maxhp || Math.hypot(o.x - u.x, o.y - u.y) > 2.5) continue;
    o.hp = Math.min(o.maxhp, o.hp + u.d.healer); any = true;
  }
  if (any) fx.push({ kind: 'pulse', x: u.x, y: u.y, r: 2.5, c: '#3dffa8', t: 0, life: 0.6 });
}

function hurtUnit(u, dmg) {
  if (u.hp <= 0) return;
  u.hp -= dmg; u.flash = 0.1;
  if (u.hp <= 0) {
    raidStats.kills++;
    burst(u.x, u.y, u.d.space > 4 ? 12 : 6, u.type === 'goblin' ? ['#58b838', '#2f7a1e'] : ['#f2b880', '#c03030', '#e8e8f0']);
    fx.push({ kind: 'ghost', x: u.x, y: u.y, t: 0, life: 0.9, z: u.z });
  }
}

// ---------- spells ----------
function castSpell(type, x, y) {
  const sp = SPELLS[type];
  if (!sp || S.phase !== 'raid') return false;
  if (spellCd[type] > 0) return false;
  if (!(S.spells[type] > 0)) { toast(`No ${sp.name} spells. Brew them by day at the Spell Factory.`); sfx('nope'); return false; }
  S.spells[type]--;
  spellCd[type] = sp.cd;
  const inside = (u) => u.hp > 0 && Math.hypot(u.x - x, u.y - y) <= sp.radius;
  if (type === 'lightning') {
    const dmg = sp.dmg() * bonus('spell');
    for (const u of units) if (inside(u)) hurtUnit(u, dmg);
    // a jagged bolt from the top of the screen down to the target, in pixel offsets
    const pts = [[0, 0]];
    let px = 0, py = 0;
    while (py > -90) { py -= 8 + Math.random() * 6; px += rnd(-6, 6); pts.unshift([Math.round(px), Math.round(py)]); }
    fx.push({ kind: 'bolt', x, y, pts, t: 0, life: 0.35 });
    fx.push({ kind: 'boom', x, y, r: sp.radius * 0.6, t: 0, life: 0.35 });
    burst(x, y, 12, ['#ffffff', '#a8e0ff', '#f8e070']);
    sfx('zap');
  } else if (type === 'freeze') {
    for (const u of units) if (inside(u)) u.frozen = sp.dur * bonus('spell');
    fx.push({ kind: 'pulse', x, y, r: sp.radius, c: sp.color, t: 0, life: 0.6 });
    burst(x, y, 10, ['#ffffff', '#c8f0ff', '#7cd8f8']);
    sfx('freeze');
  } else if (type === 'heal') {
    for (const b of S.buildings) {
      if (b.destroyed || distToRect(x, y, b) > sp.radius) continue;
      const before = b.hp;
      b.hp = Math.min(maxHp(b), b.hp + maxHp(b) * 0.4 * bonus('spell'));
      const healed = Math.round(b.hp - before);
      if (healed > 0) { const c = center(b); floatText(c.x, c.y, '+' + healed, '#6fe03a'); }
    }
    fx.push({ kind: 'pulse', x, y, r: sp.radius, c: sp.color, t: 0, life: 0.7 });
    sfx('heal');
  }
  disarmSpell();
  refreshUI();
  return true;
}
function armSpell(type) {
  if (S.phase !== 'raid') return;
  const sp = SPELLS[type];
  if (spellArmed === type) { disarmSpell(); return; }
  if (!(S.spells[type] > 0)) { toast(`No ${sp.name} spells left`); sfx('nope'); return; }
  spellArmed = type;
  canvas.classList.add('aiming');
  deselect();
  sfx('click');
  toast(`Tap the map to cast ${sp.name}`);
  updateSpells();
}
function disarmSpell() { spellArmed = null; canvas.classList.remove('aiming'); updateSpells(); }

function updateShots(dt) {
  for (const s of shots) {
    if (s.kind === 'shell') {
      s.t += dt;
      const k = Math.min(1, s.t / s.life);
      s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k; s.z = 10 + Math.sin(k * Math.PI) * 46;
      if (k >= 1) {
        s.dead = true;
        for (const u of units) if (!u.d.air && Math.hypot(u.x - s.tx, u.y - s.ty) <= s.splash) hurtUnit(u, s.dmg);
        fx.push({ kind: 'boom', x: s.tx, y: s.ty, r: s.splash, t: 0, life: 0.4 });
        burst(s.tx, s.ty, 10, ['#f8a830', '#f8e070', '#6a4a2a']);
        sfx('boom');
      }
      continue;
    }
    if (s.kind === 'enemyArrow' || s.kind === 'fire') {
      const dx = s.tx - s.x, dy = s.ty - s.y, len = Math.hypot(dx, dy);
      const v = s.speed * dt;
      if (len <= v) {
        s.dead = true;
        if (s.splash) {
          for (const o of S.buildings) if (!o.destroyed && distToRect(s.tx, s.ty, o) <= s.splash) hurtBuilding(o, s.dmg * (o === s.b ? 1 : 0.5), s.from);
          fx.push({ kind: 'boom', x: s.tx, y: s.ty, r: 0.8, t: 0, life: 0.3, fire: true });
        } else hurtBuilding(s.b, s.dmg, s.from);
      } else { s.x += (dx / len) * v; s.y += (dy / len) * v; s.z = Math.max(3, s.z - dt * 6); }
      continue;
    }
    // homing defensive shots
    const u = s.target;
    if (!u || u.hp <= 0) { s.dead = true; continue; }
    const dx = u.x - s.x, dy = u.y - s.y, len = Math.hypot(dx, dy);
    const v = s.speed * dt;
    const tz = u.z + 4;
    if (len <= v) {
      s.dead = true;
      hurtUnit(u, s.dmg);
      if (s.kind === 'rocket') fx.push({ kind: 'boom', x: u.x, y: u.y, r: 0.5, t: 0, life: 0.25, air: u.z });
      if (s.kind === 'snipe') sparks(u.x, u.y);
    } else {
      s.x += (dx / len) * v; s.y += (dy / len) * v;
      s.z += (tz - s.z) * Math.min(1, v / Math.max(len, 0.001));
      if (s.kind === 'rocket') fx.push({ kind: 'smoke', x: s.x, y: s.y, z: s.z, t: 0, life: 0.35 });
    }
  }
  shots = shots.filter((s) => !s.dead);
}

// effects live in tile space too
function burst(x, y, n, colors) {
  for (let i = 0; i < n; i++) fx.push({ kind: 'bit', x, y, z: rnd(2, 8), vx: rnd(-2.5, 2.5), vy: rnd(-2.5, 2.5), vz: rnd(10, 30), t: 0, life: rnd(0.4, 0.8), c: pick(colors) });
}
function sparks(x, y) { for (let i = 0; i < 3; i++) fx.push({ kind: 'bit', x, y, z: 6, vx: rnd(-1, 1), vy: rnd(-1, 1), vz: rnd(8, 16), t: 0, life: 0.25, c: '#fff4a0' }); }
function floatText(x, y, text, color) { texts.push({ x, y, text, color, t: 0, life: 1.2 }); }
function updateFx(dt) {
  for (const e of fx) {
    e.t += dt;
    if (e.kind === 'bit') { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.92; e.vy *= 0.92; }
  }
  fx = fx.filter((e) => e.t < e.life);
  for (const t of texts) t.t += dt;
  texts = texts.filter((t) => t.t < t.life);
  for (const b of S.buildings) if (b.flash) b.flash = Math.max(0, b.flash - dt);
  for (const b of S.buildings) if (b.recoil) b.recoil = Math.max(0, b.recoil - dt);
  for (const u of units) if (u.swing) u.swing = Math.max(0, u.swing - dt);
}

/* =====================================================================
   RENDERING: neon line art on a dark grid, drawn at full screen resolution
   (world units are scaled up with a transform, so every line stays sharp)
   ===================================================================== */
const canvas = $('game');
let g = canvas.getContext('2d');
let scale = 2, W = 0, H = 0;                  // W, H: visible size in world units
const cam = { x: 0, y: 0 };                   // world point at the centre of the screen
const TAU = Math.PI * 2;
const FONT_STACK = '"Exo 2", system-ui, sans-serif';

function mixHex(a, b, k) {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - k) + p(b, i) * k).toString(16).padStart(2, '0')).join('');
}

// --- drawing primitives ---
function rect(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function sq(cx, cy, n, col) { const w = n * T; rect(cx - w / 2, cy - w / 2, w, w, col); }
function circ(cx, cy, r, col) { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, Math.max(0, r), 0, TAU); g.fill(); }
function ring(cx, cy, rx, ry, col, dash) {
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  g.strokeStyle = col; g.lineWidth = 1; g.setLineDash(dash ? [3, 3] : []); g.stroke(); g.setLineDash([]);
}
function line(x0, y0, x1, y1, col, t) {
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
  g.strokeStyle = col; g.lineWidth = t || 1; g.lineCap = 'round'; g.stroke();
}
function rrect(x, y, w, h, r, fill, stroke, lw) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); }
}
function disc(cx, cy, r, fill, stroke, lw) {
  g.beginPath(); g.arc(cx, cy, Math.max(0, r), 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); }
}
function poly(pts, fill, stroke, lw, open) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (!open) g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }
}
function turned(cx, cy, a, fn) { g.save(); g.translate(cx, cy); g.rotate(a); fn(); g.restore(); }
function glow(col, blur, fn) { g.save(); g.shadowColor = col; g.shadowBlur = blur; fn(); g.restore(); }
// text in the world (floating numbers, badges)
function worldText(str, cx, y, col, size) {
  g.font = `700 ${size || 8}px ${FONT_STACK}`;
  g.textAlign = 'center'; g.textBaseline = 'top';
  g.lineJoin = 'round'; g.lineWidth = 2.4; g.strokeStyle = '#000000';
  g.strokeText(str, cx, y); g.fillStyle = col; g.fillText(str, cx, y);
}
// world (tile) → screen (world units on the scaled canvas)
const sx = (x) => x * T - cam.x + W / 2;
const sy = (x, y) => y * T - cam.y + H / 2;

// ---------- resources: Gold (a coin) and Energy (a green lightning bolt) ----------
// Internally the two resources are still called 'gold' and 'elixir'.
const RES_STYLE = { gold: { name: 'Gold', icon: 'coin', col: '#ffd23f' }, elixir: { name: 'Energy', icon: 'bolt', col: '#3dffa8' },
  names: { goldmine: 'Gold Mine', goldstore: 'Gold Vault', elixir: 'Energy Pump', elixstore: 'Battery' } };
const RS = () => RES_STYLE;
const resName = (key) => RS()[key].name;
const resCol = (key) => RS()[key].col;
function applyResStyle() {
  const st = RS();
  for (const [type, name] of Object.entries(st.names)) TYPES[type].name = name;
  TYPES.goldmine.desc = `Produces ${st.gold.name.toLowerCase()} every night it is working.`;
  TYPES.elixir.desc = `Produces ${st.elixir.name.toLowerCase()} every night it is working.`;
  TYPES.goldstore.desc = `Holds ${st.gold.name.toLowerCase()} once the Town Hall is full. Goblins go straight for it.`;
  TYPES.elixstore.desc = `Holds ${st.elixir.name.toLowerCase()} once the Town Hall is full. Goblins go straight for it.`;
  document.documentElement.style.setProperty('--res1', st.gold.col);
  document.documentElement.style.setProperty('--res2', st.elixir.col);
  for (const k in SPELLS) SPELLS[k].res = st.elixir.name;
}
// the icon for a resource, centred at (x, y) with radius r
function resIcon(key, x, y, r, col, lw) {
  const kind = RS()[key].icon;
  col = col || resCol(key); lw = lw || 1.2;
  switch (kind) {
    case 'coin': disc(x, y, r, null, col, lw); disc(x, y, r * 0.55, null, col, lw * 0.8); break;
    case 'hexcoin': {
      const p = Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * Math.PI / 3 + Math.PI / 6) * r, y + Math.sin(i * Math.PI / 3 + Math.PI / 6) * r]);
      poly(p, null, col, lw);
      g.beginPath(); g.arc(x, y, r * 0.45, 0.8, TAU - 0.8); g.strokeStyle = col; g.lineWidth = lw * 0.8; g.stroke();
      break;
    }
    case 'bolt': poly([[x + r * 0.25, y - r], [x - r * 0.55, y + r * 0.15], [x, y + r * 0.15], [x - r * 0.25, y + r], [x + r * 0.55, y - r * 0.15], [x, y - r * 0.15]], null, col, lw); break;
    case 'orb':
      disc(x, y, r * 0.5, col);
      g.beginPath(); g.ellipse(x, y, r, r * 0.42, -0.5, 0, TAU); g.strokeStyle = col; g.lineWidth = lw * 0.8; g.stroke();
      break;
    case 'gem': poly([[x - r, y - r * 0.3], [x - r * 0.5, y - r * 0.85], [x + r * 0.5, y - r * 0.85], [x + r, y - r * 0.3], [x, y + r]], null, col, lw);
      line(x - r, y - r * 0.3, x + r, y - r * 0.3, col, lw * 0.7); break;
    case 'drop':
      g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x + r * 1.05, y + r * 0.2, x, y + r); g.quadraticCurveTo(x - r * 1.05, y + r * 0.2, x, y - r);
      g.strokeStyle = col; g.lineWidth = lw; g.stroke(); break;
  }
}

// ---------- palette ----------
const NEON = { bg: '#07070f', grid: 'rgba(80,80,200,0.12)', major: 'rgba(80,80,220,0.24)', edge: 'rgba(53,240,255,0.55)',
  th: '#ffffff', defense: '#35f0ff', builder: '#c8c8e8', special: '#ff8a3d', enemy: '#ff3b5c', dim: 'rgba(130,130,190,0.55)' };
// buildings with a colour of their own
const TYPE_COL = { beacon: '#ff4fd8', frost: '#9be7ff', tesla: '#c58bff', medbay: '#ff7ab8', lab: '#8f8fff', market: '#ffb13d', spellfactory: '#ff8a3d',
  sniper: '#7dd3ff', flamer: '#ff8a3d', laser: '#ff5fa2', landmine: '#ffd23f', generator: '#c8ff5a', amplifier: '#f5ff6b', dome: '#6bb8ff' };
function buildingColor(b) {
  if (b.type === 'townhall') return NEON.th;
  if (TYPE_COL[b.type]) return TYPE_COL[b.type];
  const t = TYPES[b.type];
  if (t.cat === 'resource') return resCol(t.res);
  return NEON.defense;
}
const hpColor = (f) => (f > 0.6 ? '#3dffa8' : f > 0.3 ? '#ffd23f' : '#ff3b5c');

// ---------- buildings: an outlined pad with a clear symbol, and a health bar along the bottom ----------
function drawBuilding(b, cx, cy, opts) {
  opts = opts || {};
  const t = def(b), s = t.size, half = (s * T) / 2 - 2.5;
  let col = buildingColor(b);
  if (b.flash > 0) col = '#ffffff';
  const sel = opts.selected;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (b.destroyed) {
    g.setLineDash([3, 3]); rrect(cx - half, cy - half, half * 2, half * 2, 3, null, NEON.dim, 1); g.setLineDash([]);
    line(cx - half * 0.5, cy - half * 0.5, cx + half * 0.5, cy + half * 0.5, NEON.dim, 1.2);
    line(cx + half * 0.5, cy - half * 0.5, cx - half * 0.5, cy + half * 0.5, NEON.dim, 1.2);
    if (sel) rrect(cx - half, cy - half, half * 2, half * 2, 3, 'rgba(255,255,255,0.08)');
    g.restore(); return;
  }
  if (b.cons && b.lvl < 1 && !opts.preview) {   // being built: dimmed icon with a progress ring in the middle
    g.setLineDash([2, 3]); rrect(cx - half, cy - half, half * 2, half * 2, 3, sel ? 'rgba(255,255,255,0.08)' : null, col, 1); g.setLineDash([]);
    g.globalAlpha = 0.28; buildingIcon(b, cx, cy, half, col, 1.1); g.globalAlpha = 1;
    drawProgressRing(cx, cy, Math.min(11, half * 0.62), consProgress(b), b.cons.days + 'd');
    g.restore(); return;
  }
  const blur = sel ? 18 : 8;
  if (b.spent) g.globalAlpha *= 0.3;   // a Land Mine that already went off tonight
  glow(col, blur, () => {
    rrect(cx - half, cy - half, half * 2, half * 2, 3, sel ? hexA(col, 0.16) : 'rgba(255,255,255,0.025)', col, sel ? 2 : 1.2);
    buildingIcon(b, cx, cy, half, col, sel ? 1.7 : 1.4);
  });
  // health status along the bottom of the pad: only during a fight
  if (!opts.ghost && !opts.preview && b.hp != null && b.id && S && S.phase === 'raid' && !def(b).trap) {
    const f = clamp(b.hp / maxHp(b), 0, 1), bw = half * 2 - 8, by = cy + half - 4;
    rect(cx - bw / 2, by, bw, 1.6, 'rgba(255,255,255,0.12)');
    glow(hpColor(f), 6, () => rect(cx - bw / 2, by, bw * f, 1.6, hpColor(f)));
  }
  // being upgraded: it keeps working, so it stays lit, with a small progress ring in its corner
  if (b.cons && !opts.preview) drawProgressRing(cx + half - 6.5, cy - half + 6.5, 5.2, consProgress(b), b.cons.days + 'd');
  g.restore();
}
// how far along a building project is (0..1)
function consProgress(b) {
  if (!b.cons) return 1;
  const total = b.cons.total || (TYPES[b.type].cost[b.cons.to - 1] || [0, 0, 1])[2] || 1;
  return clamp(1 - b.cons.days / total, 0, 1);
}
function drawProgressRing(cx, cy, r, f, label) {
  disc(cx, cy, r + 1.5, 'rgba(7,7,15,0.85)');
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.strokeStyle = 'rgba(255,210,63,0.22)'; g.lineWidth = 2.2; g.stroke();
  if (f > 0) glow('#ffd23f', 8, () => { g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * f); g.strokeStyle = '#ffd23f'; g.lineWidth = 2.2; g.lineCap = 'round'; g.stroke(); });
  g.font = `700 ${Math.max(6, r * 0.75)}px ${FONT_STACK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd23f';
  g.fillText(label, cx, cy + 0.5);
}
function hexA(hex, a) { const p = (i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16); return `rgba(${p(0)},${p(1)},${p(2)},${a})`; }
// the symbol in the middle of each building, drawn in a box about ±20 units (scaled to the building's size)
function buildingIcon(b, cx, cy, half, col, lw) {
  const k = half / 21.5;
  g.save(); g.translate(cx, cy); g.scale(k, k);
  g.strokeStyle = col; g.lineWidth = lw / k * 1.1; g.lineJoin = 'round'; g.lineCap = 'round';
  const L = g.lineWidth;
  const ang = b.angle || 0;
  switch (b.type) {
    case 'townhall': {   // a castle with two towers and a door
      poly([[-13, 12], [-13, -12], [-11, -12], [-11, -9], [-9, -9], [-9, -12], [-7, -12], [-7, -4], [-3, -4], [-3, -7], [3, -7], [3, -4], [7, -4], [7, -12], [9, -12], [9, -9], [11, -9], [11, -12], [13, -12], [13, 12]], null, col, L);
      g.beginPath(); g.moveTo(-3.5, 12); g.lineTo(-3.5, 6); g.arc(0, 6, 3.5, Math.PI, 0); g.lineTo(3.5, 12); g.stroke();
      disc(-10, -1, 1.2, col); disc(10, -1, 1.2, col);
      break;
    }
    case 'cannon':       // round body with a thick barrel aimed at the target
      disc(0, 0, 6.5, null, col, L);
      turned(0, 0, ang, () => { rrect(5, -2.6, 9 - (b.recoil ? 2 : 0), 5.2, 1.5, null, col, L); });
      disc(0, 0, 2, col);
      break;
    case 'archer':       // a bow with an arrow, aimed at the target
      turned(0, 0, ang, () => {
        g.beginPath(); g.arc(-4, 0, 10, -1.15, 1.15); g.stroke();
        const ex = -4 + Math.cos(1.15) * 10, ey = Math.sin(1.15) * 10;
        line(ex, -ey, ex, ey, col, L * 0.6);                 // string
        line(-9, 0, 11, 0, col, L);                           // arrow
        poly([[13, 0], [9, -3], [9, 3]], col);
        line(-9, 0, -12, -3, col, L * 0.8); line(-9, 0, -12, 3, col, L * 0.8);
      });
      break;
    case 'mortar':       // a wide pot, with the dotted arc of a lobbed shell
      disc(0, 3, 8, null, col, L); disc(0, 3, 4 + (b.recoil ? 1 : 0), col);
      g.setLineDash([2, 3]); g.beginPath(); g.moveTo(-12, -2); g.quadraticCurveTo(0, -22, 12, -2); g.stroke(); g.setLineDash([]);
      break;
    case 'airdef':       // a rocket pointing at the target
      turned(0, 0, ang, () => {
        poly([[13, 0], [7, -4], [-8, -4], [-8, 4], [7, 4]], null, col, L);
        poly([[-6, -4], [-11, -9], [-11, -4]], null, col, L); poly([[-6, 4], [-11, 9], [-11, 4]], null, col, L);
        disc(3, 0, 1.8, col);
      });
      break;
    case 'goldmine': {   // a pickaxe, with the resource it digs
      line(-10, 10, 6, -6, col, L);
      g.beginPath(); g.moveTo(-3, -12); g.quadraticCurveTo(8, -10, 12, 1); g.stroke();
      resIcon('gold', 8, 9, 4.5, col, L * 0.9);
      break;
    }
    case 'elixir': {     // a pump: a tank with a lever and a pipe, holding the resource
      rrect(-6, -9, 12, 19, 3, null, col, L);
      line(0, -9, 0, -13, col, L); line(0, -13, 10, -16, col, L);   // lever
      line(6, 6, 12, 6, col, L); line(12, 6, 12, 11, col, L);       // spout
      resIcon('elixir', 0, 1, 4, col, L * 0.9);
      break;
    }
    case 'goldstore':
    case 'elixstore': {  // a vault that fills up
      const res = b.type === 'goldstore' ? 'gold' : 'elixir', f = storedFrac(b);
      rrect(-12, -12, 24, 24, 3, null, col, L);
      for (let y = 10; y > 12 - 24 * f; y -= 3) line(-10, y, 10, y, hexA(col, 0.55), L * 0.6);
      disc(0, 0, 6.5, NEON.bg);
      resIcon(res, 0, 0, 5, col, L);
      break;
    }
    case 'spellfactory': // a potion flask with a sparkle
      g.beginPath(); g.moveTo(-3, -12); g.lineTo(-3, -5); g.lineTo(-10, 9); g.quadraticCurveTo(0, 13, 10, 9); g.lineTo(3, -5); g.lineTo(3, -12); g.stroke();
      line(-5, -12, 5, -12, col, L);
      line(-7, 4, 7, 4, col, L * 0.7);
      line(10, -12, 10, -6, col, L * 0.7); line(7, -9, 13, -9, col, L * 0.7);
      break;
    case 'beacon': {     // a pulsing lure: rings spreading out from a bright core
      const ph = (performance.now() / 900) % 1;
      disc(0, 0, 3.5, col);
      disc(0, 0, 8, null, col, L);
      g.globalAlpha *= 1 - ph; disc(0, 0, 9 + ph * 8, null, col, L * 0.8); g.globalAlpha = 1;
      line(0, -13, 0, -9.5, col, L); line(0, 9.5, 0, 13, col, L); line(-13, 0, -9.5, 0, col, L); line(9.5, 0, 13, 0, col, L);
      break;
    }
    case 'frost':        // a snowflake
      for (let i = 0; i < 3; i++) turned(0, 0, (i * Math.PI) / 3, () => {
        line(-12, 0, 12, 0, col, L);
        for (const e of [-1, 1]) { line(e * 8, 0, e * 11, -3, col, L * 0.8); line(e * 8, 0, e * 11, 3, col, L * 0.8); }
      });
      break;
    case 'tesla':        // a coil with a charged ball on top
      disc(0, -9, 4, null, col, L);
      poly([[-5, -4], [5, -1], [-5, 2], [5, 5], [-5, 8], [5, 11]], null, col, L, true);
      line(-8, 13, 8, 13, col, L);
      line(4, -12, 9, -15, col, L * 0.7); line(-4, -12, -9, -15, col, L * 0.7);
      break;
    case 'medbay':       // a medical cross in a ring
      disc(0, 0, 12, null, col, L);
      poly([[-3, -8], [3, -8], [3, -3], [8, -3], [8, 3], [3, 3], [3, 8], [-3, 8], [-3, 3], [-8, 3], [-8, -3], [-3, -3]], null, col, L);
      break;
    case 'lab':          // an atom
      for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(0, 0, 12, 4.5, (i * Math.PI) / 3, 0, TAU); g.strokeStyle = col; g.lineWidth = L * 0.9; g.stroke(); }
      disc(0, 0, 2.6, col);
      break;
    case 'sniper':       // a scope's crosshair with a long barrel aimed at the target
      disc(0, 0, 7, null, col, L);
      line(0, -11, 0, -4, col, L * 0.8); line(0, 4, 0, 11, col, L * 0.8); line(-11, 0, -4, 0, col, L * 0.8);
      turned(0, 0, ang, () => { line(2, 0, 16 - (b.recoil ? 3 : 0), 0, col, L * 1.3); });
      disc(0, 0, 1.6, col);
      break;
    case 'flamer':       // a fuel tank with a nozzle and a flame
      rrect(-11, -6, 10, 12, 3, null, col, L);
      turned(0, 0, ang, () => {
        line(-1, 0, 6, 0, col, L * 1.2);
        poly([[6, 0], [10, -5], [15, -2], [13, 0], [15, 2], [10, 5]], null, col, L * 0.9);
      });
      break;
    case 'laser':        // a crystal prism firing a beam
      poly([[0, -10], [8, 0], [0, 10], [-8, 0]], null, col, L);
      turned(0, 0, ang, () => { line(4, 0, 15, 0, col, L * 0.8); });
      disc(0, 0, 2.2, col);
      break;
    case 'landmine':     // a flat disc with spikes
      disc(0, 0, 9, null, col, L);
      disc(0, 0, 3, col);
      for (let i = 0; i < 4; i++) turned(0, 0, i * Math.PI / 2 + Math.PI / 4, () => line(9, 0, 13, 0, col, L));
      break;
    case 'generator': {  // a gear with gold and energy inside
      for (let i = 0; i < 8; i++) turned(0, 0, i * Math.PI / 4, () => rrect(9, -2.5, 4, 5, 1, null, col, L * 0.8));
      disc(0, 0, 10, null, col, L);
      resIcon('gold', -4, 0, 3.4, resCol('gold'), L * 0.7); resIcon('elixir', 4, 0, 3.4, resCol('elixir'), L * 0.7);
      break;
    }
    case 'amplifier':    // a core sending out waves to both sides
      disc(0, 0, 3.5, col);
      for (const r of [7, 12]) {
        g.beginPath(); g.arc(0, 0, r, -0.7, 0.7); g.stroke();
        g.beginPath(); g.arc(0, 0, r, Math.PI - 0.7, Math.PI + 0.7); g.stroke();
      }
      line(0, -13, 0, -7, col, L * 0.8); line(-2.5, -10, 2.5, -10, col, L * 0.8);   // a little "+"
      break;
    case 'dome':         // a shield dome over the ground
      g.beginPath(); g.arc(0, 7, 13, Math.PI, 0); g.stroke();
      line(-15, 7, 15, 7, col, L);
      g.setLineDash([2, 3]); g.beginPath(); g.arc(0, 7, 7.5, Math.PI, 0); g.stroke(); g.setLineDash([]);
      break;
    case 'market':       // two arrows trading places, gold for energy
      line(-10, -5, 9, -5, col, L); poly([[9, -9], [13, -5], [9, -1]], null, col, L, true);
      line(10, 5, -9, 5, col, L); poly([[-9, 1], [-13, 5], [-9, 9]], null, col, L, true);
      resIcon('gold', -6, -11, 3, resCol('gold'), L * 0.7); resIcon('elixir', 6, 11, 3, resCol('elixir'), L * 0.7);
      break;
  }
  g.restore();
}
function drawHpBar(cx, y, w, frac) {
  rect(cx - w / 2, y, w, 1.6, 'rgba(255,255,255,0.15)');
  rect(cx - w / 2, y, w * clamp(frac, 0, 1), 1.6, hpColor(frac));
}

// ---------- raiders: red outlined shapes that turn to face where they are going ----------
const UNIT_R = { barbarian: 4.2, archer: 3.9, goblin: 3.6, giant: 6.8, sapper: 4, brute: 5.6, shaman: 4.4, dragon: 7.4 };
function drawUnitShape(u, cx, cy, now) {
  let col = NEON.enemy;
  if (u.slowT > 0) col = '#c79bff';   // chilled by a Frost Tower
  if (u.frozen > 0) col = '#a8e0ff';
  if (u.flash > 0) col = '#ffffff';
  const r = UNIT_R[u.type] || 4, a = u.heading || 0, y = cy - (u.d.air ? 3 : 0);
  glow(col, 8, () => turned(cx, y, a, () => {
    switch (u.type) {
      case 'barbarian': poly([[r * 1.15, 0], [-r * 0.8, -r * 0.85], [-r * 0.4, 0], [-r * 0.8, r * 0.85]], null, col, 1.2); break;
      case 'archer': poly([[r * 1.2, 0], [0, -r * 0.7], [-r * 0.9, 0], [0, r * 0.7]], null, col, 1.2); line(r * 0.2, 0, r * 1.6, 0, col, 0.8); break;
      case 'goblin': disc(0, 0, r * 0.8, null, col, 1.2); poly([[r * 0.7, -r * 0.45], [r * 1.5, 0], [r * 0.7, r * 0.45]], col); break;
      case 'giant': rrect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7, 1.5, null, col, 1.6); poly([[r * 0.85, -r * 0.4], [r * 1.35, 0], [r * 0.85, r * 0.4]], col); break;
      case 'sapper': disc(0, 0, r * 0.8, null, col, 1.2); line(-r * 0.5, -r * 0.6, -r * 1.1, -r * 1.3, '#ffd23f', 1); disc(r * 0.45, 0, 1, col); break;
      case 'brute': { const h = Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r]); poly(h, null, col, 1.6); poly([[r * 0.5, -r * 0.35], [r * 1.25, 0], [r * 0.5, r * 0.35]], col); break; }
      case 'shaman': disc(0, 0, r * 0.75, null, col, 1.2); line(-r * 0.4, 0, r * 0.4, 0, '#3dffa8', 1.2); line(0, -r * 0.4, 0, r * 0.4, '#3dffa8', 1.2); poly([[r * 0.75, -r * 0.3], [r * 1.3, 0], [r * 0.75, r * 0.3]], col); break;
      case 'dragon': poly([[r * 1.2, 0], [-r * 0.6, -r * 1.25], [-r * 0.15, 0], [-r * 0.6, r * 1.25]], hexA(col === NEON.enemy ? '#ff3b5c' : '#ffffff', 0.15), col, 1.4); break;
    }
  }));
}

// ---------- the ground: a dark grid, with the village edge dashed ----------
function drawGroundNeon() {
  rect(0, 0, W, H, NEON.bg);
  const x0 = sx(-MARGIN), y0 = sy(0, -MARGIN);
  g.fillStyle = NEON.grid;
  for (let i = 0; i <= N; i++) { g.fillRect(x0 + i * T, y0, 0.4, N * T); g.fillRect(x0, y0 + i * T, N * T, 0.4); }
  g.fillStyle = NEON.major;
  for (let i = 0; i <= N; i += 5) { g.fillRect(x0 + i * T, y0, 0.6, N * T); g.fillRect(x0, y0 + i * T, N * T, 0.6); }
  g.save(); g.setLineDash([4, 3]); rrect(sx(0), sy(0, 0), GRID * T, GRID * T, 2, null, NEON.edge, 1); g.restore();
}
// faint dots scattered outside the village
let decor = [];
function makeDecor() {
  decor = [];
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const side = Math.floor(r() * 4), t = -MARGIN + r() * (GRID + MARGIN * 2), d = -MARGIN + r() * (MARGIN - 1.5);
    let x, y;
    if (side === 0) { x = t; y = d; } else if (side === 1) { x = GRID - d; y = t; } else if (side === 2) { x = t; y = GRID - d; } else { x = d; y = t; }
    decor.push({ x, y, v: r() });
  }
}

// ---------- the frame ----------
function render(now) {
  const night = S.phase === 'raid' || S.phase === 'won' || S.phase === 'lost';
  drawGroundNeon();
  for (const d of decor) disc(sx(d.x), sy(0, d.y), 0.8 + d.v, 'rgba(93,255,155,0.22)');
  const sel = selectedId && byId(selectedId);
  for (const o of S.obstacles || []) drawObstacle(o);
  for (const p of placingSpots()) {
    const s = TYPES[p.type].size;
    sq(sx(p.x + s / 2), sy(0, p.y + s / 2), s, p.ok ? 'rgba(61,255,168,0.18)' : 'rgba(255,59,92,0.25)');
  }
  const hi = !placing ? sel : null;
  // traps first, so anything standing on them is drawn on top
  for (const b of S.buildings) {
    if (!def(b).trap || (placing && placing.moveId === b.id) || (lifted && lifted.b === b)) continue;
    drawBuildingAt(b, hi === b);
  }
  for (const b of S.buildings) {
    if (def(b).trap || (placing && placing.moveId === b.id) || (lifted && lifted.b === b)) continue;
    drawBuildingAt(b, hi === b);
  }
  for (const p of placingSpots()) {
    const s = TYPES[p.type].size;
    g.globalAlpha = 0.85;
    drawBuilding({ type: p.type, lvl: p.lvl || 1, x: p.x, y: p.y, angle: 0.6, cons: null }, sx(p.x + s / 2), sy(0, p.y + s / 2), { ghost: true, join: {} });
    g.globalAlpha = 1;
  }
  for (const f of flags) drawFlag(f, now);
  const order = units.slice().sort((a, b) => (a.d.air ? 1 : 0) - (b.d.air ? 1 : 0));
  for (const u of order) drawUnit(u, now);
  if (sel && !placing && !lifted) drawReach(sel.type, center(sel), sel.lvl);
  for (const p of placingSpots()) {
    const s = TYPES[p.type].size;
    drawReach(p.type, { x: p.x + s / 2, y: p.y + s / 2 }, p.lvl || 1);
  }
  for (const s of shots) drawShot(s);
  for (const e of fx) drawFx(e);
  for (const t of texts) {
    const k = t.t / t.life;
    worldText(t.text, sx(t.x), sy(0, t.y) - 14 - k * 14, t.color, 8);
  }
  if (spellArmed && hover && S.phase === 'raid') {
    const sp = SPELLS[spellArmed], x = sx(hover.x), y = sy(0, hover.y), r = sp.radius * T;
    g.globalAlpha = 0.15; circ(x, y, r, sp.color); g.globalAlpha = 1;
    ring(x, y, r, r, sp.color, true);
  }
  if (night) rect(0, 0, W, H, 'rgba(0,0,0,0.3)');
}
// the dashed ring showing how far a building reaches: range, a Decoy Beacon's pull, a Med Bay's healing
function drawReach(type, c, lvl) {
  const t = TYPES[type], x = sx(c.x), y = sy(0, c.y), L = Math.max(1, lvl);
  if (type === 'beacon') { const r = t.taunt[L - 1] * T + (t.size * T) / 2; ring(x, y, r, r, 'rgba(255,79,216,0.7)', true); return; }
  if (type === 'medbay' || type === 'amplifier' || type === 'dome') { const r = t.range * T + (t.size * T) / 2; ring(x, y, r, r, hexA(TYPE_COL[type], 0.7), true); return; }
  if (t.trap) { const r = t.splash * T; ring(x, y, r, r, 'rgba(255,210,63,0.7)', true); return; }
  if (!t.range) return;
  const r = defRange(t) * T;
  ring(x, y, r, r, type === 'frost' ? 'rgba(155,231,255,0.7)' : 'rgba(53,240,255,0.6)', true);
  if (t.minRange) ring(x, y, t.minRange * T, t.minRange * T, 'rgba(255,59,92,0.6)', true);
}
function drawBuildingAt(b, selected) {
  const c = center(b);
  const cx = sx(c.x), cy = sy(0, c.y);
  if (cx < -50 || cx > W + 50 || cy < -40 || cy > H + 40) return;
  drawBuilding(b, cx, cy, { selected });
}
// obstacles: dim, dashed outlines so they read as scenery, not buildings
function drawObstacle(o, cx, cy) {
  const ob = OBSTACLES[o.kind], s = ob.size, half = (s * T) / 2 - 2;
  if (cx == null) { cx = sx(o.x + s / 2); cy = sy(0, o.y + s / 2); }
  if (cx < -60 || cx > W + 60 || cy < -60 || cy > H + 60) return;
  const col = hexA(ob.col, 0.75), k = half / 21.5;
  g.save(); g.translate(cx, cy);
  g.setLineDash([2, 3]); rrect(-half, -half, half * 2, half * 2, 4, 'rgba(255,255,255,0.02)', hexA(ob.col, 0.3), 1); g.setLineDash([]);
  g.scale(k, k); g.lineJoin = 'round'; g.lineCap = 'round';
  const L = 1.3 / k;
  glow(ob.col, 4, () => {
    switch (o.kind) {
      case 'rock': poly([[-14, 8], [-11, -5], [-3, -12], [8, -10], [14, -1], [12, 9]], null, col, L); line(-3, -12, 0, -2, col, L * 0.7); line(0, -2, 12, 9, col, L * 0.7); break;
      case 'tree': disc(0, -5, 10, null, col, L); disc(-5, -7, 3, null, col, L * 0.6); line(0, 5, 0, 14, col, L); line(-5, 14, 5, 14, col, L); break;
      case 'crystal': poly([[0, -15], [6, -3], [3, 13], [-3, 13], [-6, -3]], null, col, L); line(0, -15, 0, 13, col, L * 0.6); break;
      case 'wreck': rrect(-14, -6, 22, 12, 2, null, col, L); disc(-9, 9, 4, null, col, L); disc(4, 9, 4, null, col, L); line(8, -6, 15, -13, col, L); line(-4, -6, -1, -12, col, L * 0.7); break;
    }
  });
  g.restore();
}
function drawUnit(u, now) {
  const cx = sx(u.x), cy = sy(0, u.y);
  if (cx < -30 || cx > W + 30 || cy < -40 || cy > H + 30) return;
  drawUnitShape(u, cx, cy, now);
  if (u.hp < u.maxhp) drawHpBar(cx, cy - (UNIT_R[u.type] || 4) - (u.d.air ? 3 : 0) - 5, 9, u.hp / u.maxhp);
}
function drawFlag(f, now) {
  const cx = sx(f.x), cy = sy(0, f.y);
  if (raidTime > 8) return;
  glow(NEON.enemy, 8, () => {
    line(cx, cy, cx, cy - 14, NEON.enemy, 1);
    poly([[cx, cy - 14], [cx + 8, cy - 11 + Math.sin(now / 150)], [cx, cy - 8]], null, NEON.enemy, 1);
  });
}
function drawShot(s) {
  const x = sx(s.x), y = sy(0, s.y);
  if (s.kind === 'ball') glow('#35f0ff', 6, () => circ(x, y, 1.4, '#bff9ff'));
  else if (s.kind === 'arrow' || s.kind === 'enemyArrow') {
    const tx = s.target ? s.target.x : s.tx, ty = s.target ? s.target.y : s.ty;
    const a = Math.atan2(ty - s.y, tx - s.x), c = s.kind === 'arrow' ? '#bff9ff' : '#ff8aa0';
    glow(c, 4, () => line(x - Math.cos(a) * 5, y - Math.sin(a) * 5, x, y, c, 1));
  } else if (s.kind === 'shell') glow('#35f0ff', 8, () => circ(x, y, 2.4, '#bff9ff'));
  else if (s.kind === 'rocket') glow('#ffd23f', 6, () => circ(x, y, 1.6, '#fff3b0'));
  else if (s.kind === 'snipe') { const a = Math.atan2(s.target.y - s.y, s.target.x - s.x); glow('#7dd3ff', 6, () => line(x - Math.cos(a) * 9, y - Math.sin(a) * 9, x, y, '#e8f7ff', 1.4)); }
  else if (s.kind === 'fire') glow('#ff8a3d', 8, () => circ(x, y, 2.6, '#ffb070'));
}
function drawFx(e) {
  const k = e.t / e.life;
  const x = sx(e.x), y = sy(0, e.y);
  if (e.kind === 'bit') rect(x - 0.8, y - 0.8, 1.6, 1.6, e.c);
  else if (e.kind === 'boom') {
    const r = Math.max(1, (2 + e.r * T * 0.6) * (0.4 + k));
    g.globalAlpha = 1 - k;
    glow(e.fire ? '#ff8a3d' : '#35f0ff', 10, () => disc(x, y, r, null, e.fire ? '#ffb070' : '#bff9ff', 1.5));
    g.globalAlpha = 1;
  } else if (e.kind === 'smoke') rect(x - 0.8, y - 0.8, 1.6, 1.6, 'rgba(200,200,255,' + (0.5 - k * 0.5).toFixed(2) + ')');
  else if (e.kind === 'ghost') {
    g.globalAlpha = 1 - k;
    glow(NEON.enemy, 6, () => disc(x, y - 4 - k * 12, 2, null, NEON.enemy, 1));
    g.globalAlpha = 1;
  } else if (e.kind === 'bolt') {
    if (k < 0.15) { g.globalAlpha = 0.25; rect(0, 0, W, H, '#ffffff'); g.globalAlpha = 1; }
    g.globalAlpha = 1 - k;
    glow('#a8e0ff', 12, () => {
      for (let i = 1; i < e.pts.length; i++) {
        const a = e.pts[i - 1], b = e.pts[i];
        line(x + a[0], y + a[1], x + b[0], y + b[1], '#ffffff', 1.5);
      }
    });
    g.globalAlpha = 1;
  } else if (e.kind === 'chain') {   // Tesla lightning jumping between raiders
    g.globalAlpha = 1 - k;
    glow('#c58bff', 10, () => {
      for (let i = 1; i < e.pts.length; i++) {
        const [ax, ay] = e.pts[i - 1], [bx, by] = e.pts[i];
        const x0 = sx(ax), y0 = sy(0, ay), x1 = sx(bx), y1 = sy(0, by);
        const mx = (x0 + x1) / 2 + rnd(-4, 4), my = (y0 + y1) / 2 + rnd(-4, 4);
        line(x0, y0, mx, my, '#f0e0ff', 1.3); line(mx, my, x1, y1, '#f0e0ff', 1.3);
      }
    });
    g.globalAlpha = 1;
  } else if (e.kind === 'beam') {   // Laser Turret: pink, turning white-hot
    const c = mixHex('#ff5fa2', '#ffffff', e.heat || 0);
    g.globalAlpha = 1 - k;
    glow(c, 10, () => line(x, y, sx(e.tx), sy(0, e.ty), c, 1.2 + (e.heat || 0) * 1.2));
    g.globalAlpha = 1;
  } else if (e.kind === 'pulse') {
    const r = e.r * T * Math.min(1, k * 1.6);
    g.globalAlpha = 0.2 * (1 - k); circ(x, y, r, e.c); g.globalAlpha = 1;
    glow(e.c, 10, () => disc(x, y, r, null, e.c, 1.4));
  }
}
// a building picture for the shop (and other menus)
function previewCanvas(type) {
  const w = 72, h = 60, k = 3;
  const c = document.createElement('canvas');
  c.width = w * k; c.height = h * k;
  const prev = g; g = c.getContext('2d'); g.scale(k, k);
  drawBuilding({ type, lvl: 1, x: 0, y: 0, angle: -0.5, cons: null }, w / 2, h / 2, { preview: true, join: { l: true, r: true } });
  g = prev;
  c.style.width = '144px'; c.style.height = '120px';
  return c;
}
function buildingThumb(b, px) {   // a small picture of one real building (repair list)
  const k = 3, size = 40, c = document.createElement('canvas');
  c.width = c.height = size * k;
  const prev = g; g = c.getContext('2d'); g.scale(k, k);
  const s = def(b).size, z = Math.min(1, (size - 4) / (s * T));
  g.translate(size / 2, size / 2); g.scale(z, z);
  drawBuilding(Object.assign({}, b, { flash: 0, cons: null }), 0, 0, { preview: true, join: { l: true, r: true } });
  g = prev;
  c.style.width = c.style.height = (px || 40) + 'px';
  c.className = 'thumb';
  return c;
}

/* =====================================================================
   INPUT
   ===================================================================== */
function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  W = vw / scale; H = vh / scale;
  canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
  canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
  g = canvas.getContext('2d');
  g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  g.imageSmoothingEnabled = true;
}
// zoom is continuous, from 0.5x to 8x (1x = one tile is 16 screen pixels)
const MIN_ZOOM = 0.5, MAX_ZOOM = 8;
function clampZoom(z) { return clamp(z, MIN_ZOOM, MAX_ZOOM); }
function autoScale() {
  const vw = window.innerWidth, vh = window.innerHeight;
  return clampZoom(Math.min(vw / 480, vh / 360));
}
// zoom while keeping the map point under (clientX, clientY) in place
function zoomAt(clientX, clientY, z) {
  const before = screenToTile(clientX, clientY);
  setScale(clampZoom(z));
  const after = screenToTile(clientX, clientY);
  cam.x += (before.x - after.x) * T; cam.y += (before.y - after.y) * T;
  clampCam();
}
let lastTap = { t: 0, x: 0, y: 0 };
function screenToTile(clientX, clientY) {
  return { x: (clientX / scale - W / 2 + cam.x) / T, y: (clientY / scale - H / 2 + cam.y) / T };
}
function buildingAt(tx, ty) {
  for (const b of S.buildings) {
    const s = def(b).size;
    if (tx >= b.x && tx < b.x + s && ty >= b.y && ty < b.y + s) return b;
  }
  return null;
}
function unitAt(tx, ty) {
  let best = null, bd = 0.9;
  for (const u of units) { if (u.hp <= 0) continue; const d = Math.hypot(u.x - tx, u.y - ty); if (d < bd) { bd = d; best = u; } }
  return best;
}
function clampCam() {
  // keep the village on screen; when zoomed far out, the whole map just sits in the middle
  const mid = (GRID * T) / 2;
  const slackX = Math.max(0, (N * T - W) / 2 + T), slackY = Math.max(0, (N * T - H) / 2 + T * 2);
  cam.x = clamp(cam.x, mid - slackX, mid + slackX);
  cam.y = clamp(cam.y, mid - slackY, mid + slackY);
}
function centerOn(x, y) { cam.x = x * T; cam.y = y * T; clampCam(); }

const pointers = new Map();
let drag = null, pinch = null;
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already-ended pointer */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [p1, p2] = [...pointers.values()];
    pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), scale };
    if (drag && drag.hold) clearTimeout(drag.hold);
    lifted = null; drag = null; return;
  }
  const t = screenToTile(e.clientX, e.clientY);
  let mode = 'pan';
  if (placing) {
    const s = TYPES[placing.type].size;
    if (t.x >= placing.x - 0.5 && t.x < placing.x + s + 0.5 && t.y >= placing.y - 0.5 && t.y < placing.y + s + 0.5) mode = 'ghost';
  }
  drag = { mode, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false, gx: placing ? placing.x : 0, gy: placing ? placing.y : 0, tx: t.x, ty: t.y, hold: 0 };
  // press and hold a building (by day) to pick it up and drag it somewhere else
  const b = !placing && !spellArmed && S.phase === 'build' ? buildingAt(t.x, t.y) : null;
  if (b) drag.hold = setTimeout(() => liftBuilding(b), 330);
  canvas.classList.add('dragging');
});
function liftBuilding(b) {
  if (!drag || drag.moved || pinch || placing || S.phase !== 'build') return;
  drag.hold = 0; drag.mode = 'lift';
  deselect();
  lifted = { b, x: b.x, y: b.y, ok: true, bx: b.x, by: b.y };
  drag.tx0 = drag.tx; drag.ty0 = drag.ty;
  sfx('click'); buzz(12);
}
function dropLifted() {
  const l = lifted; lifted = null;
  if (!l) return;
  if (l.x === l.b.x && l.y === l.b.y) return;
  if (!l.ok) { toast("Can't go there: it overlaps something"); sfx('nope'); return; }
  l.b.x = l.x; l.b.y = l.y;
  rebuildBlocked(); save(); sfx('build');
}
canvas.addEventListener('pointermove', (e) => {
  hover = screenToTile(e.clientX, e.clientY);
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [p1, p2] = [...pointers.values()];
    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    const want = clampZoom(pinch.scale * d / pinch.d);
    if (Math.abs(want - scale) > 0.001) setScale(want);
    return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (Math.hypot(dx, dy) > 6) { drag.moved = true; if (drag.hold) { clearTimeout(drag.hold); drag.hold = 0; } }
  if (drag.mode === 'lift' && lifted) {
    const t = screenToTile(e.clientX, e.clientY), b = lifted.b, sz = def(b).size;
    lifted.x = clamp(Math.round(lifted.bx + (t.x - drag.tx0)), 0, GRID - sz);
    lifted.y = clamp(Math.round(lifted.by + (t.y - drag.ty0)), 0, GRID - sz);
    lifted.ok = fits(b.type, lifted.x, lifted.y, b.id);
  } else if (drag.mode === 'ghost') {
    const t = screenToTile(e.clientX, e.clientY);
    placing.x = clamp(Math.round(drag.gx + (t.x - drag.tx)), 0, GRID - TYPES[placing.type].size);
    placing.y = clamp(Math.round(drag.gy + (t.y - drag.ty)), 0, GRID - TYPES[placing.type].size);
    placing.ok = fits(placing.type, placing.x, placing.y, placing.moveId);
    updatePlaceTip();
  } else {
    cam.x = drag.cx - dx / scale; cam.y = drag.cy - dy / scale; clampCam();
  }
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (!drag) return;
  const d = drag; drag = null;
  if (d.hold) clearTimeout(d.hold);
  canvas.classList.remove('dragging');
  if (d.mode === 'lift') { if (e.type === 'pointercancel') lifted = null; else dropLifted(); return; }
  if (d.moved || e.type === 'pointercancel') return;
  // a tap; two quick taps in the same spot zoom in there (or back out when already close)
  const t = screenToTile(e.clientX, e.clientY);
  const now = performance.now();
  if (!placing && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
    lastTap.t = 0;
    zoomAt(e.clientX, e.clientY, scale < autoScale() * 2.5 ? scale * 1.8 : autoScale());
    return;
  }
  lastTap = { t: now, x: e.clientX, y: e.clientY };
  if (spellArmed && S.phase === 'raid') { castSpell(spellArmed, t.x, t.y); return; }
  if (placing) {
    const s = TYPES[placing.type].size;
    placing.x = clamp(Math.floor(t.x - s / 2 + 0.5), 0, GRID - s);
    placing.y = clamp(Math.floor(t.y - s / 2 + 0.5), 0, GRID - s);
    placing.ok = fits(placing.type, placing.x, placing.y, placing.moveId);
    updatePlaceTip();
    return;
  }
  const u = S.phase === 'raid' ? unitAt(t.x, t.y) : null;
  if (u) { sfx('click'); showRaiderInfo(u.type); return; }
  const b = buildingAt(t.x, t.y);
  if (b) { select(b.id); sfx('click'); return; }
  const o = obstacleAt(t.x, t.y);
  if (o) { sfx('click'); showObstacle(o); return; }
  deselect();
};
canvas.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
window.addEventListener('resize', () => { resize(); });
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => resize());
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
// save whenever the app goes to the background (phones may kill it there)
document.addEventListener('visibilitychange', () => { if (document.hidden && S && S.phase === 'build') save(); });
window.addEventListener('pagehide', () => { if (S && S.phase === 'build') save(); });
// no long-press menus or pinch-zooming the page itself
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('modal').hidden) { if (sheetDismiss) dismissSheet(sheetDismiss); } else if (spellArmed) disarmSpell(); else if (placing) cancelPlace(); else deselect(); }
  if ((e.key === '+' || e.key === '=') && $('modal').hidden) zoomBy(1);
  if ((e.key === '-' || e.key === '_') && $('modal').hidden) zoomBy(-1);
  if (S && S.phase === 'raid' && !e.repeat && $('modal').hidden) { const k = ['1', '2', '3'].indexOf(e.key); if (k >= 0) armSpell(Object.keys(SPELLS)[k]); }
});
function setScale(s) { scale = s; resize(); clampCam(); updateZoomSlider(); }
function zoomBy(d) { zoomAt(window.innerWidth / 2, window.innerHeight / 2, scale * (d > 0 ? 1.25 : 0.8)); }
// the zoom slider: a vertical track from 0.5x (bottom) to 8x (top), on a log scale. Double-tap it to reset.
const zoomFrac = (z) => Math.log(z / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM);
function updateZoomSlider() {
  const el = $('zoomSlider');
  if (!el) return;
  const f = zoomFrac(scale);
  el.style.setProperty('--zf', f.toFixed(4));
  $('zoomLabel').textContent = (scale < 1 ? scale.toFixed(2).replace(/0$/, '') : scale < 10 ? scale.toFixed(1) : Math.round(scale)) + 'x';
  el.setAttribute('aria-valuenow', scale.toFixed(2));
}
(function zoomSlider() {
  const el = $('zoomSlider'), track = el.querySelector('.zs-track');
  let active = false, lastTap = 0;
  const set = (clientY) => {
    const r = track.getBoundingClientRect();
    const f = clamp(1 - (clientY - r.top) / r.height, 0, 1);
    zoomAt(window.innerWidth / 2, window.innerHeight / 2, MIN_ZOOM * Math.pow(MAX_ZOOM / MIN_ZOOM, f));
  };
  el.addEventListener('pointerdown', (e) => {
    unlockAudio();
    const now = performance.now();
    if (now - lastTap < 320) { lastTap = 0; zoomAt(window.innerWidth / 2, window.innerHeight / 2, autoScale()); sfx('click'); return; }
    lastTap = now;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    active = true; el.classList.add('dragging'); set(e.clientY);
  });
  el.addEventListener('pointermove', (e) => { if (active) set(e.clientY); });
  const end = () => { active = false; el.classList.remove('dragging'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp') zoomBy(1); if (e.key === 'ArrowDown') zoomBy(-1); });
})();

/* =====================================================================
   UI
   ===================================================================== */
// HUD icons: small neon line drawings on a 24x24 grid (drawn at 2x for sharpness)
const ICON_COL = { sword: '#ff3b5c', sun: '#ffd23f', moon: '#c8c8ff', hammer: '#e0e0ff', shop: '#35f0ff', shield: '#35f0ff',
  clock: '#e0e0ff', wall: '#7d7dff', move: '#c8c8ff', zoom: '#35f0ff', check: '#07070f', cross: '#07070f', bolt: '#a8e0ff', snow: '#7cd8f8', heart: '#3dffa8', stats: '#35f0ff', gear: '#c8c8e8', atom: '#8f8fff', fast: '#c8c8ff' };
function drawIcon(c, name) {
  c.width = 48; c.height = 48; c.dataset.icon = name;
  const prev = g; g = c.getContext('2d'); g.scale(2, 2);
  const col = name === 'gold' || name === 'elixir' ? resCol(name) : ICON_COL[name] || '#ffffff';
  g.lineJoin = 'round'; g.lineCap = 'round';
  glow(col, 3, () => {
    const L = 1.8;
    switch (name) {
      case 'gold': case 'elixir': resIcon(name, 12, 12, 8.5, col, L); break;
      case 'sword': line(5, 19, 18, 6, col, L); line(18, 6, 20, 4, col, L); line(7, 13, 11, 17, col, L); line(4, 20, 6, 18, col, 2.4); break;
      case 'sun': disc(12, 12, 4.5, null, col, L); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(12 + Math.cos(a) * 7.5, 12 + Math.sin(a) * 7.5, 12 + Math.cos(a) * 10, 12 + Math.sin(a) * 10, col, L); } break;
      case 'moon': g.beginPath(); g.arc(12, 12, 8, 0.9, TAU - 0.9 + 0.001, false); g.arc(16, 9, 6.5, TAU - 1.6, 1.9, true); g.closePath(); g.strokeStyle = col; g.lineWidth = L; g.stroke(); break;
      case 'hammer': turned(12, 12, -Math.PI / 4, () => { line(0, 9, 0, -3, col, L); rrect(-6, -8, 12, 5, 1, null, col, L); }); break;
      case 'shop': poly([[4, 10], [6, 4], [18, 4], [20, 10]], null, col, L); rrect(5, 10, 14, 10, 1, null, col, L); rrect(10, 14, 4, 6, 0.5, null, col, L); break;
      case 'shield': poly([[12, 3], [19, 6], [18, 14], [12, 21], [6, 14], [5, 6]], null, col, L); break;
      case 'clock': disc(12, 12, 8.5, null, col, L); line(12, 12, 12, 7, col, L); line(12, 12, 16, 13, col, L); break;
      case 'wall': for (const [x, y, w] of [[3, 6, 8], [13, 6, 8], [3, 11, 4], [9, 11, 6], [17, 11, 4], [3, 16, 8], [13, 16, 8]]) rrect(x, y, w, 3.5, 0.6, null, col, 1.4); break;
      case 'bolt': poly([[14, 2], [6, 13], [11, 13], [9, 22], [18, 10], [13, 10]], null, col, L); break;
      case 'snow': for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; line(12 - Math.cos(a) * 9, 12 - Math.sin(a) * 9, 12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, col, L); } break;
      case 'heart': g.beginPath(); g.moveTo(12, 20); g.bezierCurveTo(2, 13, 4, 4, 12, 8); g.bezierCurveTo(20, 4, 22, 13, 12, 20); g.strokeStyle = col; g.lineWidth = L; g.stroke(); break;
      case 'move': line(12, 3, 12, 21, col, L); line(3, 12, 21, 12, col, L); for (const [a, b2, c2, d2] of [[12, 3, 9, 6], [12, 3, 15, 6], [12, 21, 9, 18], [12, 21, 15, 18], [3, 12, 6, 9], [3, 12, 6, 15], [21, 12, 18, 9], [21, 12, 18, 15]]) line(a, b2, c2, d2, col, L); break;
      case 'zoom': disc(10, 10, 6.5, null, col, L); line(15, 15, 21, 21, col, 2.6); line(7, 10, 13, 10, col, 1.4); line(10, 7, 10, 13, col, 1.4); break;
      case 'check': poly([[5, 12], [10, 17], [19, 6]], null, col, 2.6, true); break;
      case 'cross': line(6, 6, 18, 18, col, 2.6); line(18, 6, 6, 18, col, 2.6); break;
      case 'stats': line(5, 19, 19, 19, col, L); line(7, 19, 7, 12, col, 2.6); line(12, 19, 12, 6, col, 2.6); line(17, 19, 17, 10, col, 2.6); break;
      case 'gear': for (let i = 0; i < 8; i++) turned(12, 12, i * Math.PI / 4, () => line(6.5, 0, 9.5, 0, col, 2.6)); disc(12, 12, 6.5, null, col, L); disc(12, 12, 2.4, null, col, L); break;
      case 'atom': for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(12, 12, 9.5, 3.6, (i * Math.PI) / 3, 0, TAU); g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); } disc(12, 12, 2, col); break;
      case 'fast': poly([[4, 6], [11, 12], [4, 18]], null, col, L); poly([[12, 6], [19, 12], [12, 18]], null, col, L); break;
    }
  });
  g = prev;
}
function icon(name, px) {
  const c = document.createElement('canvas'); c.className = 'ico';
  drawIcon(c, name);
  if (px) { c.style.width = px + 'px'; c.style.height = px + 'px'; }
  return c;
}
function costHTML(p) {
  const parts = [];
  if (p[0]) parts.push(`<span class="cost" data-cost="gold">${fmt(p[0])}</span>`);
  if (p[1]) parts.push(`<span class="cost" data-cost="elixir">${fmt(p[1])}</span>`);
  if (!p[0] && !p[1]) parts.push('<span class="cost">Free</span>');
  return parts.join(' ');
}
function hydrateCosts(root) {
  root.querySelectorAll('[data-cost]').forEach((el) => { el.prepend(icon(el.dataset.cost, 14)); delete el.dataset.cost; });
  root.querySelectorAll('[data-ico]').forEach((el) => { el.prepend(icon(el.dataset.ico, +el.dataset.px || 14)); delete el.dataset.ico; });
}
const daysLabel = (d) => (d === 0 ? 'Instant' : d === 1 ? '1 day' : d + ' days');

let toastTimer = 0;
function toast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms || 1800);
}

function refreshUI() {
  if (!S) return;
  if (selectedId) renderSel();
  const building = S.phase === 'build';   // day = build, night = fight
  const ph = $('phase');
  ph.classList.toggle('is-day', building);
  document.body.classList.toggle('night', !building);
  drawIcon($('phaseIcon'), building ? 'sun' : 'moon');
  $('phaseTitle').textContent = (building ? 'DAY ' : 'NIGHT ') + S.day;
  const busy = S.buildings.filter((b) => b.cons).length;
  $('phaseSub').innerHTML = building ? `<span data-ico="hammer" data-px="14"></span>${busy ? `${busy} in progress` : 'Town Hall ' + thLevel()}` : `<span data-ico="shield" data-px="14"></span>Defend!`;
  hydrateCosts($('phaseSub'));
  for (const res of ['gold', 'elixir']) {
    const cap = capOf(res);
    $(res + 'Amt').textContent = fmt(S[res]);
    $(res + 'Cap').textContent = 'Max ' + fmt(cap);
    $(res + 'Fill').style.width = clamp((S[res] / cap) * 100, 0, 100) + '%';
  }
  document.body.classList.toggle('placing', !!placing);
  $('dock').hidden = !!placing;
  $('defendBtn').hidden = !building;
  $('defendBtn').title = `Start night ${S.day}: the raid begins`;
  $('researchBtn').hidden = !building;
  $('researchBadge').hidden = !(labLevel() && !S.researching && Object.keys(RESEARCH).some((k) => !researchBlock(k)));
  $('wave').hidden = S.phase !== 'raid';
  $('speedBtn').hidden = S.phase !== 'raid';
  $('speedLabel').textContent = 'x' + speed;
  $('placeBar').hidden = !placing;
  updatePlaceTip();
  updateBuildBtn();
  updateWave();
  updateSpells();
}
// ----- spells: stock, brewing and the night-time spell bar -----
const spellFactory = () => S.buildings.find((b) => b.type === 'spellfactory');
const factoryLevel = () => { const f = spellFactory(); return f ? Math.max(0, f.lvl) : 0; };
const spellSlots = () => { const f = spellFactory(); return f && f.lvl >= 1 ? def(f).slots[f.lvl - 1] : 0; };
const spellsStored = () => Object.values(S.spells).reduce((a, n) => a + n, 0);
function brew(type) {
  const sp = SPELLS[type], f = spellFactory();
  if (S.phase !== 'build') { toast('Spells are brewed during the day'); sfx('nope'); return; }
  if (!f || !active(f)) { toast('The Spell Factory must be built and working'); sfx('nope'); return; }
  if (f.lvl < sp.lvl) { toast(`Needs Spell Factory level ${sp.lvl}`); sfx('nope'); return; }
  if (spellsStored() >= spellSlots()) { toast('The Spell Factory is full'); sfx('nope'); return; }
  if (S.elixir < sp.cost) { toast(`Not enough ${resName('elixir').toLowerCase()}`); sfx('nope'); return; }
  S.elixir -= sp.cost;
  S.spells[type]++;
  sfx('build'); save(); refreshUI(); if (selectedId) renderSel(true);
}
function buildSpellBar() {
  const bar = $('spellBar');
  bar.innerHTML = '';
  Object.entries(SPELLS).forEach(([type, sp], i) => {
    const btn = document.createElement('button');
    btn.className = 'btn spell-btn';
    btn.dataset.spell = type;
    btn.title = `${sp.name} (${i + 1}): ${sp.desc}`;
    btn.innerHTML = `<span class="spell-cd"></span><span class="spell-count ol">0</span>`;
    btn.prepend(icon(sp.icon, 24));
    btn.onclick = () => { unlockAudio(); armSpell(type); };
    bar.appendChild(btn);
  });
}
function updateSpells() {
  if (!S) return;
  $('spellBar').hidden = S.phase !== 'raid' || (!spellsStored() && !spellArmed);
  for (const btn of $('spellBar').children) {
    const type = btn.dataset.spell, sp = SPELLS[type], n = S.spells[type] || 0;
    const cd = spellCd[type];
    btn.hidden = n <= 0 && spellArmed !== type;
    btn.querySelector('.spell-count').textContent = 'x' + n;
    btn.setAttribute('aria-label', `${sp.name}, ${n} left. ${sp.desc}`);
    btn.classList.toggle('armed', spellArmed === type);
    btn.classList.toggle('off', cd > 0 || n <= 0);
    btn.querySelector('.spell-cd').style.height = (cd > 0 ? (cd / sp.cd) * 100 : 0) + '%';
  }
}

function updateWave() {
  if (S.phase !== 'raid') return;
  const left = units.length + spawnQueue.length;
  $('waveText').textContent = left;
}

// ----- research (Research Lab) -----
const labLevel = () => { const l = S.buildings.find((b) => b.type === 'lab' && b.lvl >= 1); return l ? l.lvl : 0; };
const researchCap = () => (labLevel() ? Math.min(RESEARCH_MAX, TYPES.lab.resCap[labLevel() - 1]) : 0);
function researchBlock(key) {
  const n = rlvl(key) + 1, p = researchCost(key, n);
  if (!labLevel()) return 'Build a Research Lab first';
  if (S.phase !== 'build') return 'Research starts during the day';
  if (n > RESEARCH_MAX) return 'Fully researched';
  if (n > researchCap()) return `Needs Research Lab level ${TYPES.lab.resCap.findIndex((c) => c >= n) + 1}`;
  if (S.researching) return `The lab is busy with ${RESEARCH[S.researching.key].name}`;
  if (!canAfford(p)) return `Not enough ${resName(RESEARCH[key].res).toLowerCase()}`;
  return '';
}
function startResearch(key) {
  const why = researchBlock(key);
  if (why) { toast(why); sfx('nope'); return; }
  const n = rlvl(key) + 1, p = researchCost(key, n);
  S.gold -= p[0]; S.elixir -= p[1];
  S.researching = { key, days: p[2], total: p[2] };
  toast(`Researching ${RESEARCH[key].name}: ${daysLabel(p[2])}`);
  sfx('build'); save(); refreshUI();
  if (selectedId) renderSel(true);
  if ($('researchList')) openResearch();
}
// the Research button: its own sheet, refreshed in place (no slide-out and back in)
function openResearch() {
  if (S.phase !== 'build') return;
  const body = labLevel()
    ? researchHTML().replace('<div class="shop-section">RESEARCH</div>', '')
      + `<p class="sheet-note">${S.researching ? `Studying ${RESEARCH[S.researching.key].name}: ${daysLabel(S.researching.days)} left.` : 'The lab is idle. Pick something to study.'} One study at a time.</p>`
    : `<p class="sheet-note">Research makes whole groups of buildings stronger. Build a Research Lab first${limitOf('lab') ? '' : ' (it unlocks at Town Hall 2)'}.</p>
       <div class="rep-list">${newRowHTML(shopEntry('lab'))}</div>`;
  const list = $('researchList');
  if (list) { list.innerHTML = body; hydrateCosts(list); wireBuildRows(list); return; }
  deselect();
  const m = $('modal');
  m.innerHTML = `<div class="window popup research-window" role="dialog" aria-label="Research">
    <div class="window-head"><div class="window-title">RESEARCH</div></div>
    <div class="popup-body sheet-scroll" id="researchList">${body}</div></div>`;
  m.hidden = false;
  const l2 = $('researchList');
  hydrateCosts(l2); wireBuildRows(l2);
  makeSheet(m.querySelector('.window'), closeModal);
}
// one row per research track: current bonus, the next level's bonus, and the price
function researchHTML() {
  if (!labLevel()) return '';
  const rows = Object.entries(RESEARCH).map(([key, r]) => {
    const lvl = rlvl(key), n = lvl + 1, busy = S.researching && S.researching.key === key;
    const pct = (x) => Math.round(r.per * x * 100) + '%';
    const sub = `${pct(lvl)} ${r.what}${n <= RESEARCH_MAX ? ` → ${pct(n)}` : ''}`;
    let btn;
    if (busy) btn = `<span class="rs-busy">${S.researching.days}d left</span>`;
    else if (n > RESEARCH_MAX) btn = '<button class="btn mini is-disabled" data-why="Fully researched">Max</button>';
    else { const p = researchCost(key, n), why = researchBlock(key); btn = `<button class="btn mini go${why ? ' is-disabled' : ''}" ${why ? `data-why="${why}"` : `data-research="${key}"`}>${costHTML(p)} · ${daysLabel(p[2])}</button>`; }
    return `<div class="rep-row${busy ? ' busy' : ''}"><span class="rep-pic" data-ico="${r.icon}" data-px="26"></span>
      <div class="rep-info"><div class="rep-name">${r.name} <span class="lvl">Lv ${lvl}/${RESEARCH_MAX}</span></div><div class="rep-hp">${sub}</div></div>${btn}</div>`;
  }).join('');
  return `<div class="shop-section">RESEARCH</div><div class="rep-list">${rows}</div>`;
}
// ----- Exchange: pick a direction, slide how much to give, see what you get -----
let exFrom = 'gold', exPct = 0.5;   // remembered while the game runs
function exchangeMax(b, from) {
  const to = from === 'gold' ? 'elixir' : 'gold', rate = marketRate(from, b.lvl);
  const room = Math.max(0, capOf(to) - S[to]);
  return Math.floor(Math.min(S[from], room / rate));
}
function exchangeHTML(b) {
  const dirBtn = (from) => {
    const to = from === 'gold' ? 'elixir' : 'gold', r = marketRate(from, b.lvl);
    const good = r >= TYPES.market.rateEx[b.lvl - 1];
    return `<button class="ex-dir${exFrom === from ? ' on' : ''}" data-exdir="${from}"><span data-ico="${from}" data-px="16"></span>→<span data-ico="${to}" data-px="16"></span>
      <b class="${good ? 'up' : 'down'}">${Math.round(r * 100)}%</b></button>`;
  };
  return `<div class="exchange">
    <div class="ex-dirs">${dirBtn('gold')}${dirBtn('elixir')}</div>
    <input type="range" class="ex-slider" id="exSlider" min="0" max="1000" step="1" value="${Math.round(exPct * 1000)}" aria-label="How much to trade">
    <div class="ex-readout" id="exReadout"></div>
    <button class="btn go ex-go" id="exGo">Trade</button>
    <div class="ex-note">Today's prices. They change every morning.</div>
  </div>`;
}
function wireExchange(b, root) {
  const slider = root.querySelector('#exSlider');
  if (!slider) return;
  const amounts = () => {
    const max = exchangeMax(b, exFrom), give = Math.floor((max * slider.value) / 1000 / 10) * 10 || (slider.value > 0 ? Math.min(max, 10) : 0);
    return { max, give: Math.min(give, max), get: Math.floor(Math.min(give, max) * marketRate(exFrom, b.lvl)) };
  };
  const show = () => {
    const a = amounts(), to = exFrom === 'gold' ? 'elixir' : 'gold';
    const out = $('exReadout');
    out.innerHTML = a.max <= 0 ? `<span class="bad">${S[exFrom] < 1 ? `No ${resName(exFrom).toLowerCase()} to trade` : `No room for more ${resName(to).toLowerCase()}`}</span>`
      : `Give <span class="cost" data-cost="${exFrom}">${fmt(a.give)}</span> → get <span class="cost" data-cost="${to}">${fmt(a.get)}</span>`;
    hydrateCosts(out);
    $('exGo').classList.toggle('is-disabled', a.give <= 0 || S.phase !== 'build');
    slider.style.setProperty('--p', slider.value / 10 + '%');
  };
  slider.oninput = () => { exPct = slider.value / 1000; show(); };
  root.querySelectorAll('[data-exdir]').forEach((bt) => { bt.onclick = () => { sfx('click'); exFrom = bt.dataset.exdir; renderSel(true); }; });
  $('exGo').onclick = () => {
    const a = amounts(), to = exFrom === 'gold' ? 'elixir' : 'gold';
    if (S.phase !== 'build') { toast('Trade during the day'); sfx('nope'); return; }
    if (a.give <= 0) { toast(a.max <= 0 ? 'Nothing to trade right now' : 'Slide to choose how much to trade'); sfx('nope'); return; }
    S[exFrom] -= a.give; gain(to, a.get);
    toast(`Traded ${fmt(a.give)} ${resName(exFrom).toLowerCase()} for ${fmt(a.get)} ${resName(to).toLowerCase()}`);
    sfx('build'); save(); refreshUI(); renderSel(true);
  };
  show();
}

// ----- the Build menu's upgrade rows -----
// (There is no repairing: every building is whole again each morning. Damage costs you resources instead.)
const thumbRow = (b, info, btn, extra) => `<div class="rep-row${extra || ''}" ${b.id ? `data-id="${b.id}"` : `data-type="${b.type}"`}><span class="rep-pic"></span><div class="rep-info">${info}</div>${btn}</div>`;
function upgradesHTML() {
  const g1 = resName('gold').toLowerCase();
  const ups = S.buildings.filter((b) => b.lvl >= 1 && !b.cons && b.lvl < def(b).max && def(b).cost[b.lvl])
    .map((b) => ({ b, why: upgradeBlock(b) }))
    .sort((a, b) => !!a.why - !!b.why || (b.b.type === 'townhall') - (a.b.type === 'townhall'));
  const rows = ups.map(({ b, why }) => {
    const p = def(b).cost[b.lvl];
    return thumbRow(b, `<div class="rep-name">${def(b).name}</div><div class="rep-hp">Lv ${b.lvl} → ${b.lvl + 1} · ${daysLabel(p[2])}</div>`,
      `<button class="btn mini go${why ? ' is-disabled' : ''}" ${why ? `data-why="${why}"` : `data-up="${b.id}"`}>${costHTML(p)}</button>`);
  });
  return rows.length ? `<div class="shop-section">UPGRADES</div><div class="rep-list">${rows.join('')}</div>` : '';
}
function wireBuildRows(root) {
  const back = $('buildList') ? () => openBuild() : $('researchList') ? openResearch : null;   // where swiping a preview away returns to
  root.querySelectorAll('.rep-row[data-id] .rep-pic').forEach((pic) => pic.appendChild(buildingThumb(byId(+pic.parentNode.dataset.id), 36)));
  root.querySelectorAll('.rep-row[data-type] .rep-pic').forEach((pic) => pic.appendChild(buildingThumb({ type: pic.parentNode.dataset.type, lvl: 1, x: 0, y: 0, angle: -0.5 }, 36)));
  root.querySelectorAll('[data-why]').forEach((bt) => { bt.onclick = (e) => { e.stopPropagation(); toast(bt.dataset.why); sfx('nope'); }; });
  root.querySelectorAll('[data-up]').forEach((bt) => { bt.onclick = (e) => { e.stopPropagation(); upgrade(byId(+bt.dataset.up)); if ($('buildList')) openBuild(true); }; });
  root.querySelectorAll('[data-new]').forEach((bt) => { bt.onclick = (e) => { e.stopPropagation(); sfx('click'); beginPlace(bt.dataset.new); }; });
  root.querySelectorAll('[data-research]').forEach((bt) => { bt.onclick = (e) => { e.stopPropagation(); startResearch(bt.dataset.research); }; });
  // tap anywhere else on a row to preview it: a new building's info sheet, or the real building's
  root.querySelectorAll('.rep-row[data-type]').forEach((row) => { row.classList.add('tappable'); row.onclick = () => { sfx('click'); showTypePreview(row.dataset.type, back); }; });
  root.querySelectorAll('.rep-row[data-id]').forEach((row) => { row.classList.add('tappable'); row.onclick = () => { sfx('click'); select(+row.dataset.id, back); }; });
}
// the Build button: by day only. Its green badge counts upgrades you can start right now.
function updateBuildBtn() {
  const btn = $('buildBtn'), badge = $('buildBadge');
  btn.hidden = !!placing || S.phase !== 'build';
  if (btn.hidden) return;
  const ready = S.buildings.filter((b) => b.lvl >= 1 && !b.cons && b.lvl < def(b).max && def(b).cost[b.lvl] && !upgradeBlock(b)).length;
  badge.hidden = !ready;
  badge.textContent = ready;
  badge.classList.add('good');
}

// ----- building info: tap a building for a sheet with a little animation of what it does, its description and stats -----
let selKey = '', selBack = null;   // selBack: what swiping the sheet away goes back to (the Build menu, say)
function select(id, back) { selectedId = id; selKey = ''; selBack = back || null; renderSel(true); }
function deselect() {
  const wasOpen = !!$('infoSheet');
  selectedId = null; selKey = ''; selBack = null;
  stopInfoAnim();
  if (wasOpen) closeModal();
}
// a circular gauge: value in the middle, label underneath, optional next-level value
const RING_C = 2 * Math.PI * 20;
const short = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : fmt(n));
function ringHTML(live, f, col, val, label, next) {
  f = clamp(f, 0, 1);
  return `<div class="ring" ${live ? `data-live="${live}"` : ''} style="--rc:${col}">
    <svg viewBox="0 0 48 48" aria-hidden="true"><circle class="ring-bg" cx="24" cy="24" r="20"/><circle class="ring-fg" cx="24" cy="24" r="20" stroke-dasharray="${RING_C * f} ${RING_C}"/></svg>
    <div class="ring-val">${val}</div><div class="ring-label">${label}</div>${next ? `<div class="ring-next">▲ ${next}</div>` : ''}</div>`;
}
function setRing(el, f, val, col) {
  const fg = el.querySelector('.ring-fg'); fg.setAttribute('stroke-dasharray', `${RING_C * clamp(f, 0, 1)} ${RING_C}`);
  el.querySelector('.ring-val').textContent = val;
  if (col) el.style.setProperty('--rc', col);
}
// why an upgrade can't start right now (empty string = it can)
function upgradeBlock(b) {
  const t = def(b), next = b.lvl + 1, p = t.cost[next - 1];
  if (next > levelCap(b.type)) return `Needs Town Hall ${next - 1}`;
  if (S.phase !== 'build') return 'Upgrades start during the day';
  if (!canAfford(p)) return `Not enough ${resName(S.gold < p[0] ? 'gold' : 'elixir').toLowerCase()}`;
  return '';
}
// the part of the info sheet that changes: gauges, brewing and buttons
// a building type's stat gauges at level L (with the next level's values when `next` is given). Used by the
// info sheet of a real building and by the preview of a new one, so both always show the same stats.
function statRings(type, L, next) {
  const t = TYPES[type], col = buildingColor({ type }), rings = [];
  const nx = (arr) => (next && arr ? arr[next - 1] : null);
  const dB = bonus('dmg');
  if (t.dmg) {
    rings.push(ringHTML('', t.dmg[L - 1] / t.dmg[t.max - 1], col, Math.round(t.dmg[L - 1] * dB), t.aura || t.ramp ? 'Damage/tick' : t.trap ? 'Blast' : 'Damage', nx(t.dmg) && Math.round(nx(t.dmg) * dB)));
    if (t.trap) rings.push(ringHTML('', t.splash / 3, col, t.splash, 'Blast size'));
    else rings.push(ringHTML('', defRange(t) / 14, col, +defRange(t).toFixed(1), 'Range'));
    if (!t.aura && !t.trap) rings.push(ringHTML('', clamp(1 / t.rate / 5, 0, 1), col, (1 / t.rate).toFixed(1), t.ramp || t.cone ? 'Ticks/s' : 'Shots/s'));
  }
  if (t.ramp) rings.push(ringHTML('', 1, col, t.ramp + 'x', 'Max heat'));
  if (t.slow) rings.push(ringHTML('', t.slow[L - 1], col, Math.round(t.slow[L - 1] * 100) + '%', 'Slow', nx(t.slow) && Math.round(nx(t.slow) * 100) + '%'));
  if (t.chain) rings.push(ringHTML('', t.chain[L - 1] / 4, col, t.chain[L - 1], 'Jumps', nx(t.chain)));
  if (t.taunt) rings.push(ringHTML('', t.taunt[L - 1] / 6, col, t.taunt[L - 1], 'Pull range', nx(t.taunt)));
  if (t.heal) { rings.push(ringHTML('', t.heal[L - 1] / 11, col, t.heal[L - 1], 'Heal/s', nx(t.heal))); rings.push(ringHTML('', t.healTargets / 4, col, t.healTargets, 'At once')); rings.push(ringHTML('', t.range / 6, col, t.range, 'Range')); }
  if (t.boost) { rings.push(ringHTML('', t.boost[L - 1] / 0.3, col, '+' + Math.round(t.boost[L - 1] * 100) + '%', 'Damage', nx(t.boost) && '+' + Math.round(nx(t.boost) * 100) + '%')); rings.push(ringHTML('', t.range / 6, col, t.range, 'Range')); }
  if (t.shield) { rings.push(ringHTML('', t.shield[L - 1] / 0.35, col, '-' + Math.round(t.shield[L - 1] * 100) + '%', 'Damage taken', nx(t.shield) && '-' + Math.round(nx(t.shield) * 100) + '%')); rings.push(ringHTML('', t.range / 6, col, t.range, 'Range')); }
  if (t.rateEx) rings.push(ringHTML('', t.rateEx[L - 1], col, Math.round(t.rateEx[L - 1] * 100) + '%', 'Avg. rate', nx(t.rateEx) && Math.round(nx(t.rateEx) * 100) + '%'));
  if (t.prod) {
    const pc = t.res === 'both' ? col : resCol(t.res), per = (v) => short(Math.round(v * bonus('prod')));
    rings.push(ringHTML('', t.prod[L - 1] / t.prod[t.max - 1], pc, per(t.prod[L - 1]), t.res === 'both' ? 'Each / night' : 'Per night', nx(t.prod) && per(nx(t.prod))));
  }
  if (t.slots) rings.push(ringHTML('', t.slots[L - 1] / 5, '#ff8a3d', t.slots[L - 1], 'Spell slots', nx(t.slots)));
  return rings;
}
function infoDynHTML(b) {
  const t = def(b), lvl = b.lvl, building = S.phase === 'build';
  const L = Math.max(1, lvl), next = lvl + 1;
  const canUp = lvl >= 1 && !b.cons && next <= t.max && t.cost[next - 1];
  const nx = (arr) => (canUp && arr ? arr[next - 1] : null);
  const rings = [];
  if (b.cons) rings.push(ringHTML('', consProgress(b), '#ffd23f', `${b.cons.days}d`, lvl < 1 ? 'Building' : `To Lv ${b.cons.to}`));
  if (lvl >= 1) {
    if (!t.trap) rings.push(ringHTML('hp', 1, '#3dffa8', '', 'Health', nx(t.hp) && short(Math.round(nx(t.hp) * bonus('hp')))));
    rings.push(ringHTML('', L / t.max, '#ffd23f', `${L}/${t.max}`, 'Level'));
    rings.push(...statRings(b.type, L, canUp ? next : 0).filter((r) => !t.slots || !r.includes('Spell slots')));
    const col = buildingColor(b);
    if (t.resCap) rings.push(ringHTML('', S.researching ? 1 - S.researching.days / S.researching.total : 0, col, S.researching ? S.researching.days + 'd' : 'Idle', S.researching ? RESEARCH[S.researching.key].name : 'Research'));
    if (t.store) rings.push(ringHTML('store-' + t.res, 0, resCol(t.res), '', 'Stored', nx(t.store) && short(Math.round(nx(t.store) * bonus('cap')))));
    if (t.cap) for (const r of ['gold', 'elixir']) rings.push(ringHTML('store-' + r, 0, resCol(r), '', resName(r), nx(t.cap) && short(Math.round(nx(t.cap) * bonus('cap')))));
    if (t.slots) rings.push(ringHTML('', spellSlots() ? spellsStored() / spellSlots() : 0, '#ff8a3d', `${spellsStored()}/${spellSlots()}`, 'Spells', nx(t.slots)));
  }
  let brewHTML = '';
  if (b.type === 'spellfactory' && lvl >= 1 && !b.cons) {
    brewHTML = `<div class="brew">${Object.entries(SPELLS).map(([type, sp]) => {
      const why = !building ? 'Spells are brewed during the day' : b.lvl < sp.lvl ? `Needs Spell Factory level ${sp.lvl}` : spellsStored() >= spellSlots() ? 'The Spell Factory is full' : S.elixir < sp.cost ? `Not enough ${resName('elixir').toLowerCase()}` : '';
      return `<div class="brew-row" title="${sp.desc}"><span data-ico="${sp.icon}" data-px="16"></span><span class="brew-name">${sp.name}</span><b>×${S.spells[type] || 0}</b>
        <button class="btn mini go${why ? ' is-disabled' : ''}" ${why ? `data-why="${why}"` : `data-brew="${type}"`}>Brew <span class="cost" data-cost="elixir">${fmt(sp.cost)}</span></button></div>`;
    }).join('')}</div>`;
  }
  const actions = [];
  if (canUp) {
    const p = t.cost[next - 1], why = upgradeBlock(b);
    actions.push(`<button class="btn mini go${why ? ' is-disabled' : ''}" ${why ? `data-why="${why}"` : 'id="upBtn"'}>Upgrade ${costHTML(p)} · ${daysLabel(p[2])}</button>`);
  } else if (lvl >= 1 && !b.cons && t.max > 1) actions.push('<button class="btn mini is-disabled" data-why="This building is at its highest level">Max level</button>');
  if (building) actions.push('<button class="btn mini wood" id="moveBtn"><span data-ico="move" data-px="16"></span>Move</button>');
  if (b.type === 'lab' && lvl >= 1) actions.unshift('<button class="btn mini shop" id="labResearch"><span data-ico="atom" data-px="16"></span>Research</button>');
  const extra = b.type === 'market' && lvl >= 1 && !b.cons ? exchangeHTML(b) : '';
  return `<div class="rings">${rings.join('')}</div>${brewHTML}${extra}${actions.length ? `<div class="sel-actions">${actions.join('')}</div>` : ''}`;
}
function renderSel(force) {
  const b = byId(selectedId);
  if (!b) { if (selectedId) deselect(); return; }
  const key = [b.id, b.lvl, b.cons ? b.cons.days : '-', b.destroyed, S.phase, b.type === 'spellfactory' ? JSON.stringify(S.spells) : '', b.type === 'lab' ? JSON.stringify([S.research, S.researching]) : '', b.type === 'market' ? S.gold + '|' + S.elixir + '|' + exFrom : '', b.lvl >= 1 && !b.cons && b.lvl < def(b).max ? upgradeBlock(b) : ''].join('|');
  const sheet = $('infoSheet');
  if (sheet && +sheet.dataset.id === b.id) {
    if (!force && key === selKey) { updateSelLive(b); return; }
    selKey = key;
    const dyn = $('infoDyn');
    dyn.innerHTML = infoDynHTML(b);
    wireInfo(b, dyn);
    return;
  }
  // open a fresh sheet for this building
  selKey = key;
  const t = def(b), m = $('modal');
  m.innerHTML = `<div class="window popup info" id="infoSheet" data-id="${b.id}" role="dialog" aria-label="${t.name}">
    <div class="window-head"><div class="window-title">${t.name.toUpperCase()}${b.lvl >= 1 ? ` <span class="lvl">Lv ${b.lvl}</span>` : ''}</div></div>
    <div class="popup-body sheet-scroll">
      <canvas class="info-anim" id="infoAnim" aria-hidden="true"></canvas>
      <p class="info-desc">${t.desc}</p>
      <div class="info-dyn" id="infoDyn">${infoDynHTML(b)}</div>
    </div></div>`;
  m.hidden = false;
  const back = selBack;
  makeSheet(m.querySelector('.window'), () => { deselect(); closeModal(); if (back) back(); });
  wireInfo(b, $('infoDyn'));
  startInfoAnim($('infoAnim'), b);
}
function wireInfo(b, root) {
  hydrateCosts(root);
  updateSelLive(b);
  root.querySelectorAll('[data-brew]').forEach((bt) => { bt.onclick = () => brew(bt.dataset.brew); });
  root.querySelectorAll('[data-why]').forEach((bt) => { bt.onclick = () => { toast(bt.dataset.why); sfx('nope'); }; });
  const up = root.querySelector('#upBtn'); if (up) up.onclick = () => upgrade(b);
  const mv = root.querySelector('#moveBtn'); if (mv) mv.onclick = () => { sfx('click'); beginMove(b); };
  const rs = root.querySelector('#labResearch'); if (rs) rs.onclick = () => { sfx('click'); openResearch(); };
  if (b.type === 'market') wireExchange(b, root);
}
function updateSelLive(b) {
  const el = $('infoDyn');
  if (!el) return;
  const hpR = el.querySelector('[data-live="hp"]');
  if (hpR) { const hp = b.destroyed ? 0 : b.hp, f = hp / maxHp(b); setRing(hpR, f, short(Math.round(hp)), hpColor(f)); }
  for (const r of ['gold', 'elixir']) {
    const st = el.querySelector(`[data-live="store-${r}"]`);
    if (!st) continue;
    const cap = b.type === 'townhall' ? thCap() : storeCap(b);
    const v = storedIn(b, r); setRing(st, v / cap, short(Math.floor(v)));
  }
}
function upgrade(b) {
  const t = def(b), next = b.lvl + 1, p = t.cost[next - 1];
  if (!canAfford(p)) { toast(`Not enough ${resName(S.gold < p[0] ? 'gold' : 'elixir').toLowerCase()}`); sfx('nope'); return; }
  S.gold -= p[0]; S.elixir -= p[1];
  if (p[2] === 0) { b.lvl = next; b.hp = maxHp(b); toast(`${t.name} upgraded to level ${next}!`); }
  else { b.cons = { to: next, days: p[2], total: p[2] }; toast(`Upgrade started: ${daysLabel(p[2])}`); }
  sfx('build'); save(); refreshUI(); if (selectedId) renderSel(true);
}

// ----- the little looping scene at the top of the info sheet -----
let infoAnimRAF = 0;
function stopInfoAnim() { if (infoAnimRAF) cancelAnimationFrame(infoAnimRAF); infoAnimRAF = 0; }
function startInfoAnim(cv, b) {
  stopInfoAnim();
  const SW = 200, SH = 80;   // scene size in world units
  const cssW = cv.clientWidth || 360, k = cssW / SW, dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(SH * k * dpr);
  cv.style.height = SH * k + 'px';
  const ctx = cv.getContext('2d');
  const st = { t: 0, last: performance.now(), raiders: [], shots: [], bits: [], pops: [], cd: 0.6, spawnCd: 0, angle: Math.PI, recoil: 0, prog: 0 };
  const frame = (now) => {
    if (!cv.isConnected) { stopInfoAnim(); return; }
    const dt = Math.min(0.05, (now - st.last) / 1000); st.last = now; st.t += dt;
    const prev = g; g = ctx;
    try { g.setTransform(k * dpr, 0, 0, k * dpr, 0, 0); infoScene(b, st, dt, now, SW, SH); } finally { g = prev; }
    infoAnimRAF = requestAnimationFrame(frame);
  };
  infoAnimRAF = requestAnimationFrame(frame);
}
function infoScene(b, st, dt, now, SW, SH) {
  const t = def(b), type = b.type;
  rect(0, 0, SW, SH, '#07070f');
  g.fillStyle = 'rgba(80,80,200,0.14)';
  for (let x = 0; x <= SW; x += 10) g.fillRect(x, 0, 0.4, SH);
  for (let y = 0; y <= SH; y += 10) g.fillRect(0, y, SW, 0.4);
  const bx = type === 'beacon' ? 70 : 42, by = SH / 2;
  const z = Math.min(1, 56 / (t.size * T));
  const drawB = (extra) => {
    g.save(); g.translate(bx, by); g.scale(z, z);
    drawBuilding(Object.assign({ type, lvl: Math.max(1, b.lvl), x: 0, y: 0, angle: st.angle, recoil: st.recoil, cons: null, id: b.id, hp: 1 }, extra || {}), 0, 0, { preview: true });
    g.restore();
  };
  st.recoil = Math.max(0, st.recoil - dt);
  const raider = (types, speed) => ({ type: pick(types), x: SW + 8, y: rnd(16, SH - 16), hp: 3, flash: 0, heading: Math.PI, frozen: 0, speed });
  const drawRaiders = () => { for (const r of st.raiders) { r.d = UNITS[r.type]; drawUnitShape(r, r.x, r.y, now); } };
  const tickBits = () => {
    for (const p of st.bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    st.bits = st.bits.filter((p) => p.life > 0);
    for (const p of st.bits) { g.globalAlpha = clamp(p.life * 2, 0, 1); rect(p.x - 0.8, p.y - 0.8, 1.6, 1.6, p.c); }
    g.globalAlpha = 1;
  };
  const boom = (x, y, c) => { for (let i = 0; i < 10; i++) st.bits.push({ x, y, vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.3, 0.6), c }); };

  const walkIn = (types, max, every) => {
    st.spawnCd -= dt;
    if (st.spawnCd <= 0 && st.raiders.length < max) { st.raiders.push(raider(types, rnd(16, 26))); st.spawnCd = rnd(every * 0.7, every * 1.3); }
  };
  if (type === 'beacon') {   // raiders heading past get pulled in and stop to hit the beacon
    const pull = 58;
    g.globalAlpha = 0.5 + 0.3 * Math.sin(st.t * 4); ring(bx, by, pull, pull, '#ff4fd8', true); g.globalAlpha = 1;
    drawB({ flash: st.recoil > 0 ? 1 : 0 });
    st.spawnCd -= dt;
    if (st.spawnCd <= 0 && st.raiders.length < 4) { st.raiders.push(Object.assign(raider(['barbarian', 'giant', 'goblin'], rnd(18, 28)), { y: pick([8, SH - 8]), x: SW + 6 })); st.spawnCd = rnd(0.8, 1.4); }
    for (const r of st.raiders) {
      const dx = bx - r.x, dy = by - r.y, d = Math.hypot(dx, dy);
      if (d < pull || r.lured) r.lured = true;
      if (!r.lured) { r.x -= r.speed * dt; r.heading = Math.PI; }
      else if (d > 22) { r.x += (dx / d) * r.speed * dt; r.y += (dy / d) * r.speed * dt; r.heading = Math.atan2(dy, dx); }
      else { r.hitCd = (r.hitCd || 0) - dt; if (r.hitCd <= 0) { r.hitCd = 0.6; st.recoil = 0.08; r.hits = (r.hits || 0) + 1; for (let i = 0; i < 2; i++) st.bits.push({ x: r.x + dx * 0.4, y: r.y + dy * 0.4, vx: rnd(-25, 25), vy: rnd(-25, 25), life: 0.25, c: '#fff4a0' }); if (r.hits > 6) r.dead = true; } }
      if (r.x < -10) r.dead = true;
    }
    for (const r of st.raiders) if (r.dead && !r.gone) { r.gone = true; boom(r.x, r.y, '#ff3b5c'); }
    st.raiders = st.raiders.filter((r) => !r.gone);
    drawRaiders();
  } else if (t.aura) {   // Frost Tower: raiders crawl through the chill and wear down
    const R = 62;
    walkIn(['barbarian', 'goblin', 'brute'], 4, 0.9);
    st.cd -= dt;
    if (st.cd <= 0) { st.cd = 1; st.pops.push({ x: bx, y: by, life: 0.8, ring: true, r: R, c: '#9be7ff' }); }
    for (const r of st.raiders) {
      const inR = Math.hypot(r.x - bx, r.y - by) < R;
      r.slowT = inR ? 1 : 0;
      if (r.x > bx + 26) r.x -= r.speed * (inR ? 0.45 : 1) * dt;
      if (inR) { r.chill = (r.chill || 0) + dt; if (r.chill > 3) r.dead = true; }
    }
    for (const r of st.raiders) if (r.dead && !r.gone) { r.gone = true; boom(r.x, r.y, '#c79bff'); }
    st.raiders = st.raiders.filter((r) => !r.gone);
    drawB(); drawRaiders();
  } else if (type === 'tesla') {   // lightning jumps through a crowd
    walkIn(['barbarian', 'goblin', 'archer'], 5, 0.5);
    for (const r of st.raiders) { r.flash = Math.max(0, r.flash - dt); if (r.x > bx + 34) r.x -= r.speed * dt; }
    st.cd -= dt;
    const inRange = st.raiders.filter((r) => r.x < bx + 110).sort((a, c) => a.x - c.x);
    if (st.cd <= 0 && inRange.length) {
      st.cd = 1;
      const pts = [[bx, by - 10]];
      inRange.slice(0, 1 + TYPES.tesla.chain[Math.max(1, b.lvl) - 1]).forEach((r) => { pts.push([r.x, r.y]); r.hp -= 1.4; r.flash = 0.15; });
      st.zap = { pts, life: 0.22 };
    }
    for (const r of st.raiders) if (r.hp <= 0 && !r.gone) { r.gone = true; boom(r.x, r.y, '#c58bff'); }
    st.raiders = st.raiders.filter((r) => !r.gone);
    drawB(); drawRaiders();
    if (st.zap && (st.zap.life -= dt) > 0) glow('#c58bff', 10, () => { for (let i = 1; i < st.zap.pts.length; i++) { const [x0, y0] = st.zap.pts[i - 1], [x1, y1] = st.zap.pts[i]; const mx = (x0 + x1) / 2 + rnd(-5, 5), my = (y0 + y1) / 2 + rnd(-5, 5); line(x0, y0, mx, my, '#f0e0ff', 1.3); line(mx, my, x1, y1, '#f0e0ff', 1.3); } });
  } else if (type === 'medbay') {   // a damaged building next door heals back up
    drawB();
    st.prog = (st.prog + dt * 0.3) % 1.2;
    const hp = Math.min(1, 0.25 + st.prog);
    g.save(); g.translate(140, by); g.scale(0.9, 0.9); drawBuilding({ type: 'cannon', lvl: 1, x: 0, y: 0, angle: Math.PI, hp: 1 }, 0, 0, { preview: true }); g.restore();
    rect(122, by + 26, 36, 2, 'rgba(255,255,255,0.12)'); glow(hpColor(hp), 6, () => rect(122, by + 26, 36 * hp, 2, hpColor(hp)));
    st.cd -= dt;
    if (st.cd <= 0 && hp < 1) { st.cd = 0.25; st.bits.push({ x: bx + 22, y: by + rnd(-10, 10), vx: 70, vy: rnd(-6, 6), life: 1.1, c: '#ff7ab8' }); }
  } else if (type === 'lab') {   // an atom, and the current study's progress
    drawB();
    const cx = 140;
    for (let i = 0; i < 3; i++) { const a = st.t * (1.4 + i * 0.4) + i * 2; g.save(); g.translate(cx, by); g.rotate((i * Math.PI) / 3); g.beginPath(); g.ellipse(0, 0, 26, 9, 0, 0, TAU); g.strokeStyle = 'rgba(143,143,255,0.6)'; g.lineWidth = 1; g.stroke(); glow('#8f8fff', 8, () => disc(Math.cos(a) * 26, Math.sin(a) * 9, 2.2, '#d0d0ff')); g.restore(); }
    glow('#8f8fff', 8, () => disc(cx, by, 3.5, '#d0d0ff'));
    if (S.researching) { const f = 1 - S.researching.days / S.researching.total; drawProgressRing(bx + 26, by - 20, 7, f, S.researching.days + 'd'); }
  } else if (type === 'market') {   // gold goes in, energy comes out
    drawB();
    st.cd -= dt;
    if (st.cd <= 0) { st.cd = 0.5; st.pops.push({ x: 104, y: rnd(14, SH - 14), life: 3, res: 'gold', fly: true, tx: bx + 4, ty: by }); st.pops.push({ x: bx + 10, y: by, life: 1.4, res: 'elixir', vx: 60, vy: rnd(-16, 16), out: true }); }
    for (const p of st.pops) {
      if (p.out) { p.x += p.vx * dt; p.y += p.vy * dt; }
      if (p.fly) { const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy); if (d < 6) p.life = 0; else { p.x += (dx / d) * 90 * dt; p.y += (dy / d) * 90 * dt; } }
    }
  } else if (t.trap) {   // Land Mine: a raider walks over it and it goes off
    walkIn(['barbarian', 'goblin', 'brute'], 1, 1.6);
    if (st.spentT) { st.spentT = Math.max(0, st.spentT - dt); g.globalAlpha = 0.3; }
    drawB(); g.globalAlpha = 1;
    for (const r of st.raiders) { r.x -= r.speed * dt; if (!st.spentT && Math.abs(r.x - bx) < 8) { r.dead = true; st.spentT = 1.4; boom(bx, by, '#ffd23f'); boom(bx, by, '#ff3b5c'); st.pops.push({ x: bx, y: by, life: 0.4, ring: true, r: 26, c: '#ffd23f' }); } }
    for (const r of st.raiders) if (r.dead && !r.gone) r.gone = true;
    st.raiders = st.raiders.filter((r) => !r.gone && r.x > -10);
    drawRaiders();
  } else if (type === 'flamer' || type === 'laser') {   // short-range fire / a beam that heats up
    walkIn(['barbarian', 'goblin', 'giant'], 3, 1.1);
    const stopX = type === 'flamer' ? bx + 40 : bx + 70;
    for (const r of st.raiders) { r.flash = Math.max(0, r.flash - dt); if (r.x > stopX) r.x -= r.speed * dt; }
    const tgt = st.raiders.filter((r) => r.x < (type === 'flamer' ? bx + 56 : bx + 120)).sort((a, c) => a.x - c.x)[0];
    if (tgt) {
      st.angle = Math.atan2(tgt.y - by, tgt.x - bx);
      st.heat = tgt === st.lastT ? Math.min(1, (st.heat || 0) + dt * 0.5) : 0; st.lastT = tgt;
      tgt.hp -= dt * (type === 'flamer' ? 1.6 : 0.6 + st.heat * 1.8); tgt.flash = 0.05;
      if (type === 'flamer') for (let i = 0; i < 2; i++) { const a = st.angle + rnd(-0.5, 0.5), sp = rnd(70, 110); st.bits.push({ x: bx + Math.cos(st.angle) * 12, y: by + Math.sin(st.angle) * 12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.25, 0.4), c: pick(['#ff8a3d', '#ffd23f', '#ff3b5c']) }); }
    }
    for (const r of st.raiders) if (r.hp <= 0 && !r.gone) { r.gone = true; boom(r.x, r.y, '#ff3b5c'); }
    st.raiders = st.raiders.filter((r) => !r.gone);
    drawB(); drawRaiders();
    if (tgt && type === 'laser') { const c = mixHex('#ff5fa2', '#ffffff', st.heat); glow(c, 10, () => line(bx + Math.cos(st.angle) * 10, by + Math.sin(st.angle) * 10, tgt.x, tgt.y, c, 1.2 + st.heat * 1.4)); }
  } else if (t.boost || t.shield) {   // Amplifier / Shield Dome: an aura spreading over a cannon next door
    st.cd -= dt;
    if (st.cd <= 0) { st.cd = 1.1; st.pops.push({ x: bx, y: by, life: 0.8, ring: true, r: 70, c: buildingColor(b) }); }
    drawB();
    g.save(); g.translate(140, by); g.scale(0.9, 0.9); drawBuilding({ type: 'cannon', lvl: 1, x: 0, y: 0, angle: Math.PI, hp: 1, flash: 0 }, 0, 0, { preview: true }); g.restore();
    worldText(t.boost ? '+' + Math.round(t.boost[Math.max(1, b.lvl) - 1] * 100) + '% dmg' : '-' + Math.round(t.shield[Math.max(1, b.lvl) - 1] * 100) + '% dmg', 140, by + 22 + Math.sin(st.t * 3) * 1.5, buildingColor(b), 7);
  } else if (t.dmg) {   // defenses: raiders walk in from the right and get shot
    st.spawnCd -= dt;
    if (st.spawnCd <= 0 && st.raiders.length < 3) { st.raiders.push(raider(['barbarian', 'goblin', 'giant', 'archer'], rnd(16, 26))); st.spawnCd = rnd(0.8, 1.6); }
    const minX = bx + 30;
    for (const r of st.raiders) { r.flash = Math.max(0, r.flash - dt); if (r.x > minX) r.x -= r.speed * dt; }
    const tgt = st.raiders.filter((r) => r.x < SW - 4 && (!t.minRange || r.x - bx > 40)).sort((a, c) => a.x - c.x)[0];
    if (tgt) {
      const goal = Math.atan2(tgt.y - by, tgt.x - bx);
      let da = goal - st.angle; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      st.angle += clamp(da, -dt * 8, dt * 8);
      st.cd -= dt;
      if (st.cd <= 0) {
        st.cd = clamp(t.rate * 0.7, 0.35, 1.6);
        st.recoil = 0.15;
        const ox = bx + Math.cos(st.angle) * 12, oy = by + Math.sin(st.angle) * 12;
        st.shots.push({ kind: type, x: ox, y: oy, sx: ox, sy: oy, tx: tgt.x, ty: tgt.y, target: tgt, t: 0 });
      }
    }
    for (const s of st.shots) {
      if (type === 'mortar') {   // lobbed shell with a splash
        s.t += dt / 0.9;
        s.x = s.sx + (s.tx - s.sx) * s.t; s.y = s.sy + (s.ty - s.sy) * s.t - Math.sin(Math.min(1, s.t) * Math.PI) * 28;
        if (s.t >= 1) {
          s.dead = true;
          st.pops.push({ x: s.tx, y: s.ty, life: 0.4, ring: true });
          for (const r of st.raiders) if (Math.hypot(r.x - s.tx, r.y - s.ty) < 16) { r.hp -= 2; r.flash = 0.12; }
        }
      } else {
        const sp = type === 'archer' || type === 'sniper' ? 260 : type === 'airdef' ? 110 : 160;
        const dx = s.target.x - s.x, dy = s.target.y - s.y, d = Math.hypot(dx, dy);
        if (d < sp * dt || s.target.hp <= 0) { s.dead = true; s.target.hp -= type === 'airdef' ? 3 : 1; s.target.flash = 0.12; if (type === 'airdef') st.pops.push({ x: s.target.x, y: s.target.y, life: 0.3, ring: true }); }
        else { s.x += (dx / d) * sp * dt; s.y += (dy / d) * sp * dt; if (type === 'airdef') st.bits.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.3, c: 'rgba(200,200,255,0.6)' }); }
      }
    }
    st.shots = st.shots.filter((s) => !s.dead);
    for (const r of st.raiders) if (r.hp <= 0 && !r.dead) { r.dead = true; boom(r.x, r.y, '#ff3b5c'); }
    st.raiders = st.raiders.filter((r) => !r.dead);
    drawB(); drawRaiders();
    for (const s of st.shots) {
      if (type === 'archer' || type === 'sniper') { const a = Math.atan2(s.target.y - s.y, s.target.x - s.x), c = type === 'sniper' ? '#e8f7ff' : '#bff9ff'; glow(c, 4, () => line(s.x - Math.cos(a) * (type === 'sniper' ? 10 : 6), s.y - Math.sin(a) * (type === 'sniper' ? 10 : 6), s.x, s.y, c, type === 'sniper' ? 1.4 : 1)); }
      else glow(type === 'airdef' ? '#ffd23f' : '#35f0ff', 8, () => circ(s.x, s.y, type === 'mortar' ? 2.6 : 1.8, type === 'airdef' ? '#fff3b0' : '#bff9ff'));
    }
  } else if (t.prod) {   // mines and pumps: the resource pops out
    drawB();
    st.cd -= dt;
    if (st.cd <= 0) { st.cd = 0.55; st.pops.push({ x: bx + rnd(-10, 10), y: by - 10, life: 1.2, res: t.res === 'both' ? pick(['gold', 'elixir']) : t.res, vy: -22 }); }
  } else if (t.store || type === 'townhall') {   // storages and the Town Hall: resources fly in and fill it up
    drawB();
    st.cd -= dt;
    if (st.cd <= 0) { st.cd = 0.45; const res = t.store ? t.res : pick(['gold', 'elixir']); st.pops.push({ x: SW + 6, y: rnd(14, SH - 14), life: 3, res, fly: true }); }
    for (const p of st.pops) if (p.fly) { const dx = (p.tx ?? bx + 8) - p.x, dy = (p.ty ?? by) - p.y, d = Math.hypot(dx, dy); if (d < 6) p.life = 0; else { p.x += (dx / d) * 90 * dt; p.y += (dy / d) * 90 * dt; } }
  } else if (type === 'spellfactory') {   // bubbling potions and spells
    drawB();
    st.cd -= dt;
    if (st.cd <= 0) { st.cd = 0.25; st.bits.push({ x: bx + rnd(-8, 8), y: by - 6, vx: rnd(-4, 4), vy: rnd(-26, -14), life: rnd(0.8, 1.4), c: pick(['#ff8a3d', '#b48cff', '#ffd23f']) }); }
    const icons = Object.values(SPELLS);
    icons.forEach((sp, i) => {
      const a = st.t * 1.2 + (i * TAU) / icons.length, x = 130 + Math.cos(a) * 26, y = by + Math.sin(a) * 18;
      glow(sp.color, 8, () => { disc(x, y, 5, null, sp.color, 1.2); disc(x, y, 1.6, sp.color); });
    });
  }
  // rising resource icons and "+N" numbers
  for (const p of st.pops) {
    p.life -= dt;
    if (p.ring) { const R = p.r || 16, L0 = p.r ? 0.8 : 0.4; g.globalAlpha = clamp(p.life * 2.5, 0, 1); glow(p.c || '#35f0ff', 8, () => disc(p.x, p.y, R * (1 - p.life / L0) + 2, null, p.c || '#bff9ff', 1.2)); g.globalAlpha = 1; continue; }
    if (p.vy) p.y += p.vy * dt;
    g.globalAlpha = clamp(p.life, 0, 1);
    glow(resCol(p.res), 6, () => resIcon(p.res, p.x, p.y, 4, resCol(p.res), 1.1));
    if (!p.fly && !p.out && t.prod) worldText('+' + short(Math.round(t.prod[Math.max(1, b.lvl) - 1] / 10)), p.x + 9, p.y - 4, resCol(p.res), 6);
    g.globalAlpha = 1;
  }
  st.pops = st.pops.filter((p) => p.life > 0);
  tickBits();
}

// ----- placing / moving -----
function freeSpotFor(type, near) {
  const s = TYPES[type].size;
  const cx = near ? near.x : Math.round(screenToTile(window.innerWidth / 2, window.innerHeight / 2).x - s / 2);
  const cy = near ? near.y : Math.round(screenToTile(window.innerWidth / 2, window.innerHeight / 2).y - s / 2);
  for (let r = 0; r < GRID; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = clamp(cx + dx, 0, GRID - s), y = clamp(cy + dy, 0, GRID - s);
    if (fits(type, x, y)) return { x, y };
  }
  return null;
}
function beginPlace(type, near) {
  const spot = freeSpotFor(type, near);
  if (!spot) { toast('No room left. Move something first.'); return; }
  closeModal(); deselect();
  placing = { type, x: spot.x, y: spot.y, ok: true, moveId: null };
  refreshUI();
}
// ----- moving one building (the Move button in its sheet; press-and-hold on the map does the same faster) -----
function beginMove(b) {
  if (S.phase !== 'build' || placing) return;
  closeModal(); deselect();
  placing = { type: b.type, x: b.x, y: b.y, ok: true, moveId: b.id, lvl: Math.max(1, b.lvl) };
  refreshUI();
}
// every square being placed right now, for drawing
function placingSpots() {
  if (lifted) return [{ type: lifted.b.type, x: lifted.x, y: lifted.y, ok: lifted.ok, lvl: Math.max(1, lifted.b.lvl) }];
  if (!placing) return [];
  return [{ type: placing.type, x: placing.x, y: placing.y, ok: placing.ok, lvl: placing.lvl }];
}
function cancelPlace() { placing = null; refreshUI(); }
function confirmPlace() {
  if (!placing) return;
  const p = placing;
  if (!p.ok) { toast("Can't build there"); sfx('nope'); return; }
  if (p.moveId) {
    const b = byId(p.moveId); b.x = p.x; b.y = p.y;
    placing = null; rebuildBlocked(); save(); refreshUI(); sfx('build'); return;
  }
  const t = TYPES[p.type], price = priceOf(p.type, 1);
  if (!canAfford(price)) { toast(`Not enough ${resName(S.gold < price[0] ? 'gold' : 'elixir').toLowerCase()}`); sfx('nope'); return; }
  if (countOf(p.type) >= limitOf(p.type)) { toast('Upgrade the Town Hall to build more'); return; }
  S.gold -= price[0]; S.elixir -= price[1];
  if (price[2] === 0) add(p.type, p.x, p.y, 1);
  else add(p.type, p.x, p.y, 0, { to: 1, days: price[2], total: price[2] });
  rebuildBlocked();
  sfx('build');
  save();
  placing = null;
  refreshUI();
  if (price[2] > 0) toast(`${t.name} will be ready in ${daysLabel(price[2])}`);
}
// the tip bar shown at the bottom while placing
function updatePlaceTip() {
  const tip = $('placeTip');
  if (!placing) { tip.hidden = true; return; }
  const t = TYPES[placing.type];
  let html;
  if (placing.moveId) {
    html = `<div class="tip-title">Moving ${t.name}</div><div class="tip-help">${placing.ok ? 'Drag it or tap a spot, then tap ✔' : "<span class='bad'>Can't go here: it overlaps something</span>"}</div>`;
  } else {
    const price = priceOf(placing.type, 1);
    html = `<div class="tip-title">${t.name} · ${costHTML(price)} · ${daysLabel(price[2])}</div>
      <div class="tip-help">${placing.ok ? 'Drag it or tap a spot, then tap ✔ to build' : "<span class='bad'>Can't build here: it overlaps something</span>"}</div>`;
  }
  tip.innerHTML = html;
  hydrateCosts(tip);
  tip.hidden = false;
}
$('placeOk').onclick = confirmPlace;
$('placeNo').onclick = cancelPlace;

// ----- shop -----
// ----- the Build menu: upgrades, then new buildings as rows (one section per category), then locked ones -----
function shopEntry(type) {
  const stored = 0;
  const have = countOf(type), lim = limitOf(type);
  const maxed = have >= lim && !stored;
  const nextTh = LIMITS[type].findIndex((v) => v > have) + 1;   // 0 = never more
  return { type, stored, have, lim, maxed, nextTh, price: stored ? [0, 0, 0] : priceOf(type, 1) };
}
function newRowHTML(e) {
  const t = TYPES[e.type];
  let why = '';
  if (e.maxed) why = e.nextTh > 0 ? `Needs Town Hall ${e.nextTh}` : 'You have built all of these';
  else if (!canAfford(e.price)) why = `Not enough ${resName(S.gold < e.price[0] ? 'gold' : 'elixir').toLowerCase()}`;
  else if (S.phase !== 'build') why = 'Build during the day';
  const sub = e.maxed ? (e.nextTh > 0 ? `Town Hall ${e.nextTh}` : 'All built') : `${e.have}/${e.lim} · ${e.stored ? e.stored + ' stored' : daysLabel(e.price[2])}`;
  const label = e.maxed ? (e.nextTh > 0 ? `TH ${e.nextTh}` : 'Max') : e.stored ? 'Free' : costHTML(e.price);
  return thumbRow({ type: e.type }, `<div class="rep-name">${t.name}</div><div class="rep-hp">${sub}</div>`,
    `<button class="btn mini go${why ? ' is-disabled' : ''}" ${why ? `data-why="${why}"` : `data-new="${e.type}"`}>${label}</button>`, e.maxed ? ' locked' : '');
}
function openShop() { openBuild(); }
function openBuild(keepScroll) {
  if (S.phase !== 'build') return;
  const m = $('modal');
  const old = $('buildList');
  let html = upgradesHTML();
  const locked = [];
  for (const [, label, types] of SHOP_TABS) {
    const entries = types.map(shopEntry);
    locked.push(...entries.filter((e) => e.maxed));
    const open = entries.filter((e) => !e.maxed);
    if (open.length) html += `<div class="shop-section">${label}</div><div class="rep-list">${open.map(newRowHTML).join('')}</div>`;
  }
  if (locked.length) {
    locked.sort((a, b) => (a.nextTh || 99) - (b.nextTh || 99));
    html += `<div class="shop-section">LOCKED</div><div class="rep-list">${locked.map(newRowHTML).join('')}</div>`;
  }
  html += `<p class="sheet-note">Tap a row to preview it.</p>`;
  // already open: just refresh the rows in place, keeping the scroll position (no slide down and back up)
  if (old && keepScroll) { const st = old.scrollTop; old.innerHTML = html; hydrateCosts(old); wireBuildRows(old); old.scrollTop = st; return; }
  deselect();
  m.innerHTML = `<div class="window shop-window" role="dialog" aria-label="Build">
    <div class="window-head"><div class="window-title">BUILD</div></div>
    <div class="shop-list sheet-scroll" id="buildList">${html}</div></div>`;
  m.hidden = false;
  const list = $('buildList');
  hydrateCosts(list); wireBuildRows(list);
  makeSheet(m.querySelector('.window'), closeModal);
}
// ----- preview a building you haven't built yet: the same sheet as tapping one on the map -----
function showTypePreview(type, back) {
  const t = TYPES[type], e = shopEntry(type), m = $('modal');
  const fake = { type, lvl: 1, x: 0, y: 0, angle: -0.5, id: 0, hp: 1, cons: null };
  const rings = (t.trap ? [] : [ringHTML('', 1, '#3dffa8', short(Math.round(t.hp[0] * bonus('hp'))), 'Health')])
    .concat([ringHTML('', 1 / t.max, '#ffd23f', `1/${t.max}`, 'Max level')], statRings(type, 1, 0));
  if (t.store) rings.push(ringHTML('', 1, resCol(t.res), short(Math.round(t.store[0] * bonus('cap'))), 'Holds'));
  let why = '';
  if (e.maxed) why = e.nextTh > 0 ? `Needs Town Hall ${e.nextTh}` : 'You have built all of these';
  else if (S.phase !== 'build') why = 'Build during the day';
  else if (!canAfford(e.price)) why = `Not enough ${resName(S.gold < e.price[0] ? 'gold' : 'elixir').toLowerCase()}`;
  const label = e.maxed ? (e.nextTh > 0 ? `Unlocks at Town Hall ${e.nextTh}` : 'All built') : `Build ${costHTML(e.price)} · ${daysLabel(e.price[2])}`;
  stopInfoAnim();
  m.innerHTML = `<div class="window popup info" id="previewSheet" role="dialog" aria-label="${t.name}">
    <div class="window-head"><div class="window-title">${t.name.toUpperCase()} <span class="lvl">${e.have}/${e.lim} built</span></div></div>
    <div class="popup-body sheet-scroll">
      <canvas class="info-anim" id="infoAnim" aria-hidden="true"></canvas>
      <p class="info-desc">${t.desc}</p>
      <div class="info-dyn"><div class="rings">${rings.join('')}</div>
        <div class="sel-actions"><button class="btn mini go${why ? ' is-disabled' : ''}" ${why ? `data-why="${why}"` : 'id="pvBuild"'}>${label}</button></div></div>
    </div></div>`;
  m.hidden = false;
  hydrateCosts(m);
  m.querySelectorAll('[data-why]').forEach((bt) => { bt.onclick = () => { toast(bt.dataset.why); sfx('nope'); }; });
  const go = $('pvBuild'); if (go) go.onclick = () => { sfx('click'); stopInfoAnim(); beginPlace(type); };
  makeSheet(m.querySelector('.window'), () => { stopInfoAnim(); closeModal(); if (back) back(); });
  startInfoAnim($('infoAnim'), fake);
}
// ----- tap an obstacle: what it is and what clearing it costs -----
function showObstacle(o) {
  const ob = OBSTACLES[o.kind];
  const why = S.phase !== 'build' ? 'Clear obstacles during the day' : !canAfford(ob.cost) ? `Not enough ${resName(S.gold < ob.cost[0] ? 'gold' : 'elixir').toLowerCase()}` : '';
  popup(ob.name.toUpperCase(), `<div class="obs-pic" id="obsPic"></div><p>${ob.desc}</p>`,
    [[`Clear ${costHTML([ob.cost[0], ob.cost[1]])}`, 'go' + (why ? ' is-disabled' : ''), () => { if (why) { toast(why); sfx('nope'); return; } dismissSheet(() => { closeModal(); clearObstacle(o); }); }]], 'obstacle');
  const k = 3, size = 64, c = document.createElement('canvas');
  c.width = c.height = size * k; c.style.width = c.style.height = size + 'px';
  const prev = g; g = c.getContext('2d'); g.scale(k, k);
  const z = Math.min(1.6, (size - 6) / (ob.size * T)); g.translate(size / 2, size / 2); g.scale(z, z);
  try { drawObstacle(o, 0, 0); } finally { g = prev; }
  $('obsPic').appendChild(c);
}
// ----- a raider's sheet: a little scene of it attacking, what it does and its stats -----
function showRaiderInfo(type, back) {
  const d = UNITS[type], m = $('modal');
  const dps = d.bomb ? d.dmg : +(d.dmg / d.rate).toFixed(1);
  const rings = [
    ringHTML('', d.hp / 800, NEON.enemy, short(d.hp), 'Health'),
    ringHTML('', d.bomb ? 1 : Math.min(1, dps / 40), NEON.enemy, d.bomb ? short(d.dmg) : dps, d.bomb ? 'Blast' : 'Damage/s'),
    ringHTML('', d.speed / 2.6, NEON.enemy, d.speed, 'Speed'),
    ringHTML('', Math.min(1, d.range / 3.4), NEON.enemy, d.range < 1 ? 'Melee' : d.range, 'Range'),
    ringHTML('', 1, '#ffd23f', type === 'dragon' ? '10+' : d.first, 'From night'),
  ];
  if (d.healer) rings.push(ringHTML('', 1, '#3dffa8', d.healer, 'Heals/s'));
  m.innerHTML = `<div class="window popup info" id="raiderSheet" role="dialog" aria-label="${d.name}">
    <div class="window-head"><div class="window-title raider-title">${d.name.toUpperCase()}</div></div>
    <div class="popup-body sheet-scroll">
      <canvas class="info-anim raider-anim" id="infoAnim" aria-hidden="true"></canvas>
      <p class="info-desc">${d.desc}</p>
      <div class="chips"><span>Goes for <b>${d.goes}</b></span></div>
      <div class="info-dyn"><div class="rings">${rings.join('')}</div></div>
    </div></div>`;
  m.hidden = false;
  makeSheet(m.querySelector('.window'), () => { stopInfoAnim(); closeModal(); if (back) back(); });
  startRaiderAnim($('infoAnim'), type);
}
function startRaiderAnim(cv, type) {
  stopInfoAnim();
  const SW = 200, SH = 80, cssW = cv.clientWidth || 360, k = cssW / SW, dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(SH * k * dpr); cv.style.height = SH * k + 'px';
  const ctx = cv.getContext('2d'), d = UNITS[type];
  const bx = 42, by = SH / 2, stopX = bx + 24 + d.range * 14;
  const st = { last: performance.now(), t: 0, x: SW + 10, cd: 0.5, shots: [], bits: [], hp: 1, flash: 0, boom: 0, pal: [] };
  const pals = type === 'shaman' ? [{ x: SW + 30, y: by - 18 }, { x: SW + 40, y: by + 18 }] : [];
  const frame = (now) => {
    if (!cv.isConnected) { stopInfoAnim(); return; }
    const dt = Math.min(0.05, (now - st.last) / 1000); st.last = now; st.t += dt;
    const prev = g; g = ctx;
    try {
      g.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
      rect(0, 0, SW, SH, '#07070f');
      g.fillStyle = 'rgba(80,80,200,0.14)';
      for (let x = 0; x <= SW; x += 10) g.fillRect(x, 0, 0.4, SH);
      for (let y = 0; y <= SH; y += 10) g.fillRect(0, y, SW, 0.4);
      const speed = 14 + d.speed * 10;
      if (st.boom > 0) { st.boom -= dt; if (st.boom <= 0) { st.x = SW + 10; st.hp = 1; } }
      else if (st.x > stopX) st.x -= speed * dt;
      else {
        st.cd -= dt;
        if (st.cd <= 0) {
          st.cd = Math.max(0.5, d.rate);
          if (d.bomb) { st.boom = 1.2; for (let i = 0; i < 16; i++) st.bits.push({ x: st.x, y: by, vx: rnd(-50, 50), vy: rnd(-50, 50), life: rnd(0.3, 0.7), c: pick(['#f8a830', '#f8e070', '#ff3b5c']) }); st.flash = 0.2; }
          else if (d.ranged) st.shots.push({ x: st.x, y: by, fire: !!d.fire });
          else { st.flash = 0.1; for (let i = 0; i < 3; i++) st.bits.push({ x: bx + 22, y: by + rnd(-4, 4), vx: rnd(-25, 25), vy: rnd(-25, 25), life: 0.25, c: '#fff4a0' }); }
          st.hp -= 0.12; if (st.hp <= 0.1) st.hp = 1;
        }
      }
      for (const s of st.shots) { s.x -= (s.fire ? 90 : 160) * dt; if (s.x < bx + 22) { s.dead = true; st.flash = 0.1; if (s.fire) for (let i = 0; i < 6; i++) st.bits.push({ x: bx + 20, y: by + rnd(-8, 8), vx: rnd(-30, 30), vy: rnd(-30, 30), life: 0.35, c: '#ff8a3d' }); } }
      st.shots = st.shots.filter((s) => !s.dead);
      st.flash = Math.max(0, st.flash - dt);
      g.save(); g.translate(bx, by); g.scale(0.85, 0.85);
      drawBuilding({ type: 'cannon', lvl: 1, x: 0, y: 0, angle: 0, hp: 1, flash: st.flash > 0 ? 1 : 0 }, 0, 0, { preview: true });
      g.restore();
      rect(bx - 18, by + 26, 36, 2, 'rgba(255,255,255,0.12)'); rect(bx - 18, by + 26, 36 * st.hp, 2, hpColor(st.hp));
      for (const p of pals) { if (p.x > stopX + 22) p.x -= speed * dt; drawUnitShape({ type: 'barbarian', d: UNITS.barbarian, heading: Math.PI, flash: 0, frozen: 0 }, p.x, p.y, now); }
      if (type === 'shaman' && Math.sin(st.t * 3) > 0.9) st.bits.push({ x: st.x, y: by, vx: 0, vy: 0, life: 0.5, ring: true });
      if (st.boom <= 0) drawUnitShape({ type, d, heading: Math.PI, flash: 0, frozen: 0 }, st.x, by + Math.abs(Math.sin(st.t * 8)) * -1, now);
      for (const s of st.shots) glow(s.fire ? '#ff8a3d' : '#ff8aa0', 6, () => (s.fire ? circ(s.x, s.y, 2.6, '#ffb070') : line(s.x, s.y, s.x + 5, s.y, '#ff8aa0', 1)));
      for (const p of st.bits) {
        p.life -= dt;
        if (p.ring) { g.globalAlpha = clamp(p.life * 2, 0, 1); glow('#3dffa8', 8, () => disc(p.x, p.y, (0.5 - p.life) * 60 + 4, null, '#3dffa8', 1.2)); g.globalAlpha = 1; continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        g.globalAlpha = clamp(p.life * 2, 0, 1); rect(p.x - 0.8, p.y - 0.8, 1.6, 1.6, p.c); g.globalAlpha = 1;
      }
      st.bits = st.bits.filter((p) => p.life > 0);
    } finally { g = prev; }
    infoAnimRAF = requestAnimationFrame(frame);
  };
  infoAnimRAF = requestAnimationFrame(frame);
}
function closeModal() {
  if ($('infoSheet')) { selectedId = null; selKey = ''; stopInfoAnim(); }   // closing the info sheet also clears the selection
  sheetDismiss = null; $('modal').hidden = true; $('modal').innerHTML = '';
}

// ----- popups -----
// opts.dismiss: what a swipe down / tap outside does (default: close). null = can't be swiped away.
function popup(title, bodyHTML, buttons, cls, opts) {
  const m = $('modal');
  m.innerHTML = `<div class="window popup ${cls || ''}" role="dialog" aria-label="${title.replace(/<[^>]+>/g, '')}">
    <div class="window-head"><div class="window-title ol">${title}</div></div>
    <div class="popup-body sheet-scroll">${bodyHTML}<div class="sel-actions" id="popBtns"></div></div></div>`;
  const box = $('popBtns');
  for (const [label, cls2, fn] of buttons) {
    const b = document.createElement('button'); b.className = 'btn ' + cls2; b.innerHTML = label; b.onclick = fn; box.appendChild(b);
  }
  hydrateCosts(m);
  m.hidden = false;
  makeSheet(m.querySelector('.window'), opts && 'dismiss' in opts ? opts.dismiss : closeModal);
}
// ----- bottom sheets: every window slides up from the bottom; swipe it down (or tap outside) to close it -----
let sheetDismiss = null;
function makeSheet(win, onDismiss) {
  const m = $('modal');
  m.classList.add('sheet-modal');
  win.classList.add('sheet');
  win.insertAdjacentHTML('afterbegin', `<div class="sheet-grab${onDismiss ? '' : ' locked'}" aria-hidden="true"><span></span></div>`);
  sheetDismiss = onDismiss;
  m.onclick = (e) => { if (e.target === m && onDismiss) dismissSheet(onDismiss); };
  if (!onDismiss) return;
  let start = null;
  const begin = (y) => { start = { y, t: performance.now(), dy: 0 }; win.style.transition = 'none'; };
  const move = (y) => { if (!start) return false; start.dy = Math.max(0, y - start.y); win.style.transform = `translateY(${start.dy}px)`; return start.dy > 0; };
  const end = () => {
    if (!start) return;
    const v = start.dy / Math.max(1, performance.now() - start.t), far = start.dy > 90 || (v > 0.6 && start.dy > 30);
    start = null; win.style.transition = '';
    if (far) dismissSheet(onDismiss); else win.style.transform = '';
  };
  // the handle and the header always drag the sheet (mouse or touch)
  for (const el of [win.querySelector('.sheet-grab'), win.querySelector('.window-head')]) {
    if (!el) continue;
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; el.setPointerCapture(e.pointerId); begin(e.clientY); });
    el.addEventListener('pointermove', (e) => move(e.clientY));
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  // the content drags it too, when it is scrolled to the top and you pull down
  let ty = null;
  win.addEventListener('touchstart', (e) => {
    if (e.target.closest('.sheet-grab, .window-head, input')) { ty = null; return; }
    const sc = e.target.closest('.sheet-scroll');
    ty = !sc || sc.scrollTop <= 0 ? e.touches[0].clientY : null;
  }, { passive: true });
  win.addEventListener('touchmove', (e) => {
    if (ty == null) return;
    const y = e.touches[0].clientY;
    if (!start) { if (y - ty > 8) begin(ty); else { if (y - ty < -4) ty = null; return; } }
    if (move(y)) e.preventDefault();
  }, { passive: false });
  win.addEventListener('touchend', () => { if (ty != null) { ty = null; end(); } });
}
function dismissSheet(cb) {
  const win = $('modal').querySelector('.sheet');
  sheetDismiss = null;
  if (!win) { cb(); return; }
  win.style.transition = 'transform .18s ease-in'; win.style.transform = 'translateY(105%)';
  setTimeout(cb, 170);
}
// a smaller version for the building panel: drag its header down to close it
function swipeToClose(panel, handle, onClose) {
  let st = null;
  handle.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; handle.setPointerCapture(e.pointerId); st = { y: e.clientY, dy: 0 }; panel.style.transition = 'none'; });
  handle.addEventListener('pointermove', (e) => { if (!st) return; st.dy = Math.max(0, e.clientY - st.y); panel.style.transform = `translateY(${st.dy}px)`; });
  const end = () => { if (!st) return; const far = st.dy > 60; st = null; panel.style.transition = ''; panel.style.transform = ''; if (far) onClose(); };
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}
function showGameOver(days) {
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  popup('GAME OVER', `<p>Your Town Hall was destroyed on night ${days + 1}. The village has fallen.</p>
    <div class="loot"><div>NIGHTS SURVIVED: ${days}</div><div>BEST: ${Math.max(days, bestDay())}</div></div>`,
  [['NEW VILLAGE', 'war', () => { closeModal(); startNewVillage(); }]], '', { dismiss: null });
}
function showTitle() {
  const hasSave = load();
  if (!hasSave) newGame();
  rebuildBlocked();
  centerOn(15, 15);
  refreshUI();
  const best = bestDay();
  popup('<span class="logo">CLASH</span>', `
    <div class="how">
      <div><span data-ico="sun" data-px="18"></span><span><b>Day:</b> build, upgrade and research as much as you can afford. Most projects take a day or more.</span></div>
      <div><span data-ico="moon" data-px="18"></span><span><b>Night:</b> raiders attack. Your defenses fight on their own; Decoy Beacons pull raiders where you want them.</span></div>
      <div><span data-ico="stats" data-px="18"></span><span><b>Grow:</b> 8 Town Hall levels, a Research Lab that makes whole groups of buildings stronger, and spells from Town Hall 4.</span></div>
      <div><span data-ico="hammer" data-px="18"></span><span>Tap a building to see what it does and upgrade it. Press and hold one to move it. Damage costs you resources, but everything is rebuilt each morning.</span></div>
      <div><span data-ico="shield" data-px="18"></span><span>If your Town Hall falls, the game is over. How many nights can you last?</span></div>
    </div>
    ${best ? `<div class="loot"><div>BEST: ${best} NIGHTS</div></div>` : ''}`,
  hasSave ? [['NEW', 'no', () => { closeModal(); startNewVillage(); }], [`CONTINUE · DAY ${S.day}`, 'go', () => { closeModal(); }]]
    : [['PLAY', 'go', () => { closeModal(); }]], 'title-screen');
}
// ----- Raider guide: every raider, with a little moving picture, when it shows up, what it goes for and its stats -----
let guideRAF = 0;
function showRaiders() {
  const rows = Object.entries(UNITS).map(([type, d]) => {
    const upcoming = S.day < d.first;
    const range = d.range < 1 ? 'Melee' : d.range + ' tiles';
    const dps = d.bomb ? 'Blows up' : (d.dmg / d.rate).toFixed(d.dmg / d.rate < 10 ? 1 : 0) + '/s';
    return `<div class="guide-row tappable${upcoming ? ' upcoming' : ''}" data-unit-row="${type}">
      <canvas class="guide-pic" data-unit="${type}" aria-hidden="true"></canvas>
      <div class="guide-info">
        <div class="guide-name">${d.name} <span class="guide-when">${type === 'dragon' ? 'Nights 10, 14, 18…' : 'From night ' + d.first}</span></div>
        <div class="guide-desc">${d.desc}</div>
        <div class="chips"><span>Health <b>${d.hp}</b></span><span>Damage <b>${dps}</b></span><span>Speed <b>${d.speed}</b></span><span>Range <b>${range}</b></span><span>Goes for <b>${d.goes}</b></span></div>
      </div></div>`;
  }).join('');
  popup('RAIDERS', `<p class="sheet-note">Tap a raider to see it in action.</p><div class="guide-list">${rows}</div>`, [], 'guide');
  document.querySelectorAll('[data-unit-row]').forEach((row) => { row.onclick = () => { sfx('click'); showRaiderInfo(row.dataset.unitRow, showRaiders); }; });
  // one animation loop for every picture in the guide; it stops by itself when the sheet closes
  const dpr = Math.min(3, window.devicePixelRatio || 1), size = 56, world = 26;
  const pics = [...document.querySelectorAll('.guide-pic')].map((cv) => {
    cv.width = cv.height = size * dpr;
    return { cv, ctx: cv.getContext('2d'), type: cv.dataset.unit };
  });
  if (guideRAF) cancelAnimationFrame(guideRAF);
  const t0 = performance.now();
  const frame = (now) => {
    if (!pics.length || !pics[0].cv.isConnected) { guideRAF = 0; return; }
    const t = (now - t0) / 1000;
    const prev = g;
    try {
      for (const p of pics) {
        g = p.ctx;
        g.setTransform((size * dpr) / world, 0, 0, (size * dpr) / world, 0, 0);
        g.clearRect(0, 0, world, world);
        const d = UNITS[p.type];
        const u = { type: p.type, d, heading: Math.sin(t * 0.9 + d.speed) * 0.7, frozen: 0, flash: Math.sin(t * 3 + d.hp) > 0.97 ? 1 : 0 };
        drawUnitShape(u, world / 2 + Math.sin(t * 2 * d.speed) * 1.2, world / 2 + Math.abs(Math.sin(t * 6 * d.speed)) * -0.8 + 1, now);
      }
    } finally { g = prev; }
    guideRAF = requestAnimationFrame(frame);
  };
  guideRAF = requestAnimationFrame(frame);
}
function showStats() {
  const count = (f) => S.buildings.filter(f).length;
  const r = nightIncome();
  const row = (label, val) => `<div class="stat-row"><span>${label}</span><b>${val}</b></div>`;
  const defenses = count((b) => def(b).cat === 'defense' && b.lvl >= 1);
  popup(`${S.phase === 'build' ? 'DAY' : 'NIGHT'} ${S.day}`, `
    <div class="stats-list">
      ${row('Nights survived', fmt(S.day - 1))}
      ${row('Best run', fmt(Math.max(bestDay(), S.day - 1)) + ' nights')}
      ${row('Town Hall', 'Level ' + thLevel())}
      ${row('Defenses', defenses)}
      ${row('In progress', count((b) => b.cons))}
      ${row('Obstacles', (S.obstacles || []).length)}
      ${row(`<span data-ico="gold" data-px="16"></span>${resName('gold')}`, `${fmt(S.gold)} / ${fmt(capOf('gold'))}`)}
      ${row(`<span data-ico="elixir" data-px="16"></span>${resName('elixir')}`, `${fmt(S.elixir)} / ${fmt(capOf('elixir'))}`)}
      ${row('Earned each night', `+${fmt(r.mineGold)} ${resName('gold').toLowerCase()} · +${fmt(r.pumpElixir)} ${resName('elixir').toLowerCase()}`)}
      ${spellSlots() ? row('Spells ready', spellsStored() + ' / ' + spellSlots()) : ''}
      ${labLevel() ? row('Research', Object.keys(RESEARCH).filter((k) => rlvl(k)).map((k) => RESEARCH[k].name + ' ' + rlvl(k)).join(' · ') || 'None yet') : ''}
    </div>`, [], 'stats');
}
// ----- settings: sound, vibration, left-hand mode, and the guide / stats / patch notes -----
const SETTINGS_KEY = 'clash-settings-v1';
const settings = Object.assign({ sound: true, volume: 0.8, haptics: true, lefty: false }, (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) { return {}; } })());
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } applySettings(); }
function applySettings() {
  document.body.classList.toggle('lefty', !!settings.lefty);
  if (masterGain) masterGain.gain.value = settings.sound ? settings.volume : 0;
}
function openSettings() {
  const tog = (key, label, sub) => `<button class="set-row" data-set="${key}" role="switch" aria-checked="${!!settings[key]}">
      <span class="set-text"><b>${label}</b><span>${sub}</span></span><span class="switch${settings[key] ? ' on' : ''}"><i></i></span></button>`;
  const link = (id, ico, label) => `<button class="set-row link" id="${id}"><span class="set-text"><b><span data-ico="${ico}" data-px="16"></span>${label}</b></span><span class="chev">›</span></button>`;
  popup('SETTINGS', `<div class="settings">
      <div class="set-group">${link('setGames', 'fast', 'Switch game')}</div>
      <div class="set-group">
        ${tog('sound', 'Sound', 'Effects for shots, building and spells')}
        <div class="set-row slider-row${settings.sound ? '' : ' off'}"><span class="set-text"><b>Volume</b></span>
          <input type="range" class="ex-slider" id="volSlider" min="0" max="100" value="${Math.round(settings.volume * 100)}" style="--p:${Math.round(settings.volume * 100)}%" aria-label="Volume"></div>
        ${tog('haptics', 'Vibration', 'Little buzzes on phones that support it')}
        ${tog('lefty', 'Left-hand mode', 'Moves the buttons and zoom slider to the left side')}
      </div>
      <div class="set-group">
        ${link('setGuide', 'sword', 'Raider guide')}
        ${link('setStats', 'stats', 'Village stats')}
        ${link('setNotes', 'clock', `Patch notes · v${GAME_VERSION}`)}
      </div>
      <button class="btn mini no new-village" id="setNew">Start a new village</button>
    </div>`, [], 'settings-window');
  const m = $('modal');
  m.querySelectorAll('[data-set]').forEach((bt) => {
    bt.onclick = () => {
      const k = bt.dataset.set; settings[k] = !settings[k]; saveSettings(); unlockAudio(); sfx('click');
      bt.setAttribute('aria-checked', settings[k]); bt.querySelector('.switch').classList.toggle('on', settings[k]);
      if (k === 'sound') m.querySelector('.slider-row').classList.toggle('off', !settings.sound);
    };
  });
  const vol = $('volSlider');
  vol.oninput = () => { settings.volume = vol.value / 100; vol.style.setProperty('--p', vol.value + '%'); applySettings(); };
  vol.onchange = () => { saveSettings(); unlockAudio(); sfx('click'); };
  $('setGames').onclick = () => { sfx('click'); closeModal(); if (window.Arcade) Arcade.games(); };
  $('setGuide').onclick = () => { sfx('click'); showRaiders(); };
  $('setStats').onclick = () => { sfx('click'); showStats(); };
  $('setNotes').onclick = () => { sfx('click'); showPatchNotes(); };
  $('setNew').onclick = () => {
    sfx('click');
    popup('NEW VILLAGE?', `<p>This throws away your village (day ${S.day}) and starts over from day 1. It can't be undone.</p>`,
      [['Keep playing', 'wood', () => openSettings()], ['Start over', 'no', () => { closeModal(); startNewVillage(); }]], '', { dismiss: openSettings });
  };
}
function showPatchNotes() {
  const body = PATCH_NOTES.map((p) => `<section class="patch">
      <h3 class="ol">v${p.v}${p.v === GAME_VERSION ? ' <span class="now">CURRENT</span>' : ''}</h3>
      <div class="patch-date">${p.date}</div>
      <ul>${p.notes.map((n) => `<li>${n}</li>`).join('')}</ul>
    </section>`).join('');
  popup('PATCH NOTES', `<div class="patch-list">${body}</div>`, [], 'notes');
}
$('phase').onclick = () => { unlockAudio(); sfx('click'); showStats(); };
$('wave').onclick = () => { unlockAudio(); sfx('click'); showRaiders(); };
$('settingsBtn').onclick = () => { unlockAudio(); sfx('click'); openSettings(); };
$('researchBtn').onclick = () => { unlockAudio(); sfx('click'); openResearch(); };
// swipe up on Build to pull its menu up (a tap works too)
function swipeUpOpens(btn, open) {
  let st = null;
  btn.addEventListener('pointerdown', (e) => { st = { y: e.clientY, done: false }; btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', (e) => {
    if (!st || st.done || e.clientY - st.y > -24) return;
    st.done = true; btn.suppressClick = true; unlockAudio(); sfx('click'); open();
  });
  const end = () => { st = null; setTimeout(() => { btn.suppressClick = false; }, 0); };
  btn.addEventListener('pointerup', end); btn.addEventListener('pointercancel', end);
  btn.addEventListener('click', (e) => { if (btn.suppressClick) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
swipeUpOpens($('buildBtn'), () => openBuild());
buildSpellBar();
$('buildBtn').onclick = () => { unlockAudio(); sfx('click'); openBuild(); };
$('defendBtn').onclick = () => { unlockAudio(); startRaid(); };
$('speedBtn').onclick = () => { sfx('click'); speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; refreshUI(); };
document.querySelectorAll('canvas[data-icon]').forEach((c) => drawIcon(c, c.dataset.icon));

/* =====================================================================
   SOUND: tiny square-wave effects, made on the fly
   ===================================================================== */
let actx = null, lastSfx = {}, masterGain = null;
function unlockAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = actx.createGain(); masterGain.connect(actx.destination);   // the Volume setting
    applySettings();
  } catch (e) { actx = null; }
}
function tone(freq, dur, type, vol, slide, delay) {
  const t0 = actx.currentTime + (delay || 0);
  const o = actx.createOscillator(), gn = actx.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
  gn.gain.setValueAtTime(vol || 0.05, t0); gn.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(gn).connect(masterGain); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol, delay) {
  const t0 = actx.currentTime + (delay || 0);
  const len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = actx.createBufferSource(), gn = actx.createGain();
  src.buffer = buf; gn.gain.value = vol || 0.08; src.connect(gn).connect(masterGain); src.start(t0);
}
// short vibrations on phones that support it (Android, and app wrappers)
function buzz(pattern) {
  if (!settings.haptics) return;
  const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.haptic;
  if (native) { try { native.postMessage('click'); } catch (e) { /* ignore */ } return; }
  if (!navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) { /* not allowed here */ }
}
function sfx(name) {
  const now = performance.now();
  if (now - (lastSfx[name] || 0) < 70) return;
  lastSfx[name] = now;
  // inside the iOS app, ask it for a native haptic instead of vibrating
  const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.haptic;
  if (!settings.haptics) { /* vibration switched off in Settings */ }
  else if (native && ['boom', 'build', 'nope', 'lose', 'win', 'click'].includes(name)) { try { native.postMessage(name); } catch (e) { /* ignore */ } }
  else if (name === 'boom') buzz(18);
  else if (name === 'build') buzz(10);
  else if (name === 'nope') buzz([20, 40, 20]);
  else if (name === 'lose') buzz([60, 60, 160]);
  else if (name === 'win') buzz([30, 50, 30]);
  if (!actx || actx.state !== 'running' || !settings.sound) return;
  switch (name) {
    case 'snipe': tone(1200, 0.08, 'square', 0.035, 0.3); noise(0.06, 0.05); break;
    case 'flame': noise(0.12, 0.025); break;
    case 'laser': tone(1800, 0.06, 'sine', 0.012, 1.1); break;
    case 'cannon': tone(140, 0.12, 'square', 0.05, 0.4); noise(0.08, 0.04); break;
    case 'arrow': tone(900, 0.05, 'triangle', 0.025, 0.6); break;
    case 'mortar': tone(90, 0.2, 'square', 0.05, 0.5); break;
    case 'rocket': tone(500, 0.15, 'sawtooth', 0.025, 2); break;
    case 'boom': noise(0.3, 0.09); tone(70, 0.25, 'square', 0.04, 0.5); break;
    case 'hit': tone(220, 0.04, 'square', 0.02, 0.7); break;
    case 'click': tone(660, 0.04, 'square', 0.03); break;
    case 'nope': tone(160, 0.12, 'square', 0.04, 0.8); break;
    case 'build': tone(520, 0.06, 'square', 0.04); tone(780, 0.08, 'square', 0.04, 1, 0.07); break;
    case 'horn': tone(196, 0.35, 'sawtooth', 0.04); tone(262, 0.5, 'sawtooth', 0.04, 1, 0.3); break;
    case 'zap': noise(0.25, 0.09); tone(1400, 0.18, 'sawtooth', 0.04, 0.15); break;
    case 'freeze': tone(1600, 0.3, 'triangle', 0.04, 0.5); tone(2100, 0.25, 'triangle', 0.03, 0.6, 0.08); break;
    case 'heal': [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.04, 1, i * 0.07)); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.04, 1, i * 0.12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'square', 0.04, 1, i * 0.18)); break;
  }
}

/* =====================================================================
   LOOP
   ===================================================================== */
let last = performance.now(), acc = 0, uiTick = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S) {
    acc += dt * (S.phase === 'raid' ? speed : 1);
    const STEP = 1 / 60;
    let n = 0;
    while (acc >= STEP && n++ < 12) { step(STEP); acc -= STEP; }
    render(now);
    uiTick += dt;
    if (uiTick > 0.25) { uiTick = 0; if (S.phase === 'raid') { updateWave(); for (const r of ['gold', 'elixir']) { $(r + 'Amt').textContent = fmt(S[r]); $(r + 'Fill').style.width = clamp(S[r] / capOf(r) * 100, 0, 100) + '%'; } updateSpells(); updateBuildBtn(); if (selectedId) renderSel(); } }
  }
  requestAnimationFrame(frame);
}

// boot
scale = autoScale();
applyResStyle();
applySettings();
resize();
updateZoomSlider();
makeDecor();
showTitle();
requestAnimationFrame(frame);

// hooks for automated tests
window.ClashDebug = { get fx() { return fx; }, get shots() { return shots; }, get texts() { return texts; }, hurtBuilding, researchBlock, startResearch, upgradeBlock, labLevel, RESEARCH, LIMITS, get S() { return S; }, get units() { return units; }, spawnUnit, get spawnQueue() { return spawnQueue; }, step, startRaid, startBuild, waveFor, fits, getField, rebuildBlocked, endRaid, priceOf, newGame, add, limitOf, countOf, levelCap, canAfford, freeSpotFor, thLevel, closeModal, TYPES, previewCanvas, refreshUI, get placing() { return placing; }, tileToScreen: (x, y) => ({ x: (x * T - cam.x + W / 2) * scale, y: (y * T - cam.y + H / 2) * scale }), maxHpOf: maxHp, castSpell, armSpell, get spellCd() { return spellCd; }, SPELLS, GAME_VERSION, showPatchNotes, openBuild, openResearch, openSettings, showTypePreview, showRaiderInfo, showObstacle, OBSTACLES, settings, get lifted() { return lifted; }, get scale() { return scale; }, marketRate, select };
