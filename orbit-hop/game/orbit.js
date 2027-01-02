// Orbit Hop: fly a small rocket from planet to planet. Tap to cut loose from orbit and
// coast in a straight line; get caught by the next planet's gravity before your oxygen runs out.
// Crystals you pick up buy skills (a tree you can reset), and achievements pay crystals too.
'use strict';
Arcade.enter('orbit');
// The canvas is made here and joins the page only once it has its context and full size (after the first resize()).
// If it sits in the page earlier, an iPhone can paint it empty first and then keep showing it at 1x: blurry until relaunch.
const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { alpha: false });
cv.id = 'c'; cv.setAttribute('aria-label', 'Orbit Hop: tap to leave orbit');
const WW = 400;   // the playfield is 400 units wide; on wide screens it sits in the middle
let scale = 1, VH = 700, dpr = 1, W = 0, H = 0, offX = 0, bgTile = null;
function resize() {
  // render at the screen's real pixel density (iPhones are 3x), so lines and text stay sharp
  // (the iOS app also passes the screen's real scale, in case the web view reports 1x while it starts)
  dpr = Math.min(Math.max(window.devicePixelRatio || 1, window.NATIVE_SCALE || 1), 3);
  W = innerWidth || screen.width; H = innerHeight || screen.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  scale = Math.min(W / WW, H / 600);
  offX = (W - WW * scale) / 2;
  VH = H / scale;
  bgTile = null;
}
window.addEventListener('resize', resize); resize();
document.body.prepend(cv);
// set the size again once the first frames are up, and on coming back to the app: this also clears that 1x blur
setTimeout(resize, 600); setTimeout(resize, 2500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resize(); });

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function rng(seed) {   // small seeded random, so a planet always looks the same
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- saved progress
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  json: (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k)) || {}); } catch (e) { return d; } },
};
let wallet = +store.get('orbit-stars', 0) || 0;   // crystals (the key is from when they were star candies)

// Power-ups you can fire during a flight. You don't buy these any more: skills give you charges at the start of every run.
const ITEMS = {
  boost: { name: 'Afterburner', col: '#ff9a3d',
    svg: '<path d="M5 13l7-7 7 7M5 19l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' },
  magnet: { name: 'Tractor beam', col: '#ff5a6e',
    svg: '<path d="M6 4v8a6 6 0 0 0 12 0V4" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M4.3 5h3.4M16.3 5h3.4" stroke="#fff" stroke-width="2.4"/>' },
  shield: { name: 'Shield', col: '#5fd0ff',
    svg: '<path d="M12 3l7 3v5c0 5-3.2 8.2-7 10-3.8-1.8-7-5-7-10V6z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' },
  o2: { name: 'Oxygen tank', col: '#7dffb2',
    svg: '<rect x="7" y="6" width="10" height="15" rx="4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M10 3.5h4M12 3.5V6" stroke="currentColor" stroke-width="2.2"/><path d="M10 13.5h4" stroke="currentColor" stroke-width="2"/>' },
  warp: { name: 'Time warp', col: '#c79bff',
    svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 7v5l3.5 2.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' },
};
// What each skill does. A skill can show up more than once in the tree (Afterburner I, II, III);
// every copy you learn adds one more level of it.
const SCOOP = [0, 25, 50, 100];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const FLY = '#ff9a3d', LIVE = '#7dffb2', LOOT = '#6fe3ff';
const SKILLS = {
  boost: { name: 'Afterburner', col: FLY, item: 'boost', desc: 'A burst of speed. Tap it in orbit to launch with it.', what: (l) => `${plural(l, 'Afterburner')} every run` },
  grav: { name: 'Magnetic hull', col: FLY, desc: 'Planets bend your flight toward them when you pass close.', what: (l) => `planets pull you in from ${magR(l)} m out`,
    svg: '<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M3.5 9.5a9 9 0 0 1 17 0M3.5 14.5a9 9 0 0 0 17 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="2.6 3.2"/>' },
  warp: { name: 'Time warp', col: FLY, item: 'warp', desc: 'Slows everything down for 4 seconds.', what: (l) => `${plural(l, 'Time warp')} every run` },
  magnet: { name: 'Tractor beam', col: FLY, item: 'magnet', desc: 'Your next hop bends toward the nearest planet.', what: (l) => `${plural(l, 'Tractor beam')} every run` },
  o2: { name: 'Air tanks', col: LIVE, desc: 'More air between planets.', what: (l) => `${(3.2 + l * 0.5).toFixed(1)} s of oxygen per hop`,
    svg: '<circle cx="9" cy="14.5" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16.5" cy="7.5" r="3.4" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="17.5" cy="16.5" r="1.9" fill="currentColor"/>' },
  tank: { name: 'Oxygen tank', col: LIVE, item: 'o2', desc: 'Refills your oxygen mid-flight, with extra to spare.', what: (l) => `${plural(l, 'Oxygen tank')} every run` },
  shield: { name: 'Shield', col: LIVE, item: 'shield', desc: 'Survive one crash, space rock or collapsing planet.', what: (l) => `${plural(l, 'Shield')} every run` },
  hull: { name: 'Hull plating', col: LIVE, desc: 'Launch with a free shield already on.', what: () => 'your shield is up when every run starts',
    svg: '<path d="M12 3l7 3v5c0 5-3.2 8.2-7 10-3.8-1.8-7-5-7-10V6z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 8.5v7M8.5 12h7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' },
  scoop: { name: 'Crystal scoop', col: LOOT, desc: 'Bank more crystals at the end of every flight.', what: (l) => `+${SCOOP[l]}% crystals from every run`,
    svg: '<path d="M9 3l5.2 5.6L9 20 3.8 8.6z" fill="currentColor"/><path d="M18.5 8.5v8M14.5 12.5h8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' },
  bounty: { name: 'Skip bounty', col: LOOT, desc: 'Skipping planets pays out crystals.', what: (l) => `+${plural(l, 'crystal')} for each planet you skip`,
    svg: '<circle cx="4.5" cy="18" r="2.4" fill="currentColor"/><circle cx="12" cy="18" r="2.4" fill="currentColor" fill-opacity=".35"/><circle cx="19.5" cy="18" r="2.4" fill="currentColor"/><path d="M4.5 13C6.5 4.5 16 4 18.6 11.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M15.4 10.6l3.4 1.6 1-3.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' },
  luck: { name: 'Treasure hunter', col: LOOT, desc: 'More crystals float between planets.', what: (l) => (l > 1 ? 'a crystal by every planet, often two' : 'crystals by almost every planet'),
    svg: '<path d="M10 3l1.9 5.6L17.5 10l-5.6 1.9L10 17.5l-1.9-5.6L2.5 10l5.6-1.4z" fill="currentColor"/><path d="M18 14l.9 2.6 2.6.9-2.6.9L18 21l-.9-2.6-2.6-.9 2.6-.9z" fill="currentColor"/>' },
  hot: { name: 'Hot start', col: '#ff6ad5', desc: 'Begin every flight already heating up.', what: (l) => `every run starts at a x${hotStart(l)} combo`,
    svg: '<path d="M12 2.5c1.2 4 6.5 6.2 6.5 11.5a6.5 6.5 0 0 1-13 0c0-3.2 2-4.6 3.2-6.6.2 2.1 1.2 3.2 2.3 3.4-.3-3.3-.6-5.6 1-8.3z" fill="currentColor"/>' },
};
const SKILL_IDS = Object.keys(SKILLS);
SKILL_IDS.forEach((id) => { const sk = SKILLS[id]; if (!sk.svg) sk.svg = ITEMS[sk.item].svg; });
// The tree is a honeycomb. Every cell is bought once and opens the cells touching it; the top row is open from the start.
// Rows alternate 4 and 3 cells, so a cell touches up to two cells above and two below. Copies of a skill sit far apart.
const HEX = [
  [['boost', 25], ['o2', 30], ['scoop', 30], ['grav', 45]],
  [['warp', 60], ['tank', 60], ['bounty', 70]],
  [['magnet', 95], ['shield', 90], ['luck', 100], ['o2', 90]],
  [['grav', 140], ['hot', 150], ['scoop', 140]],
  [['boost', 180], ['o2', 170], ['bounty', 200], ['shield', 190]],
  [['warp', 220], ['hull', 260], ['luck', 240]],
  [['magnet', 280], ['tank', 260], ['scoop', 320], ['o2', 300]],
  [['grav', 340], ['hot', 360], ['boost', 380]],
];
const TREE = [], seen = {};
HEX.forEach((row, r) => row.forEach(([k, cost], c) => { seen[k] = (seen[k] || 0) + 1; TREE.push({ id: `${k}-${seen[k]}`, k, row: r, col: c, x: c + (r % 2 ? 0.5 : 0), cost }); }));
const NODE = Object.fromEntries(TREE.map((n) => [n.id, n]));
TREE.forEach((n) => { n.name = SKILLS[n.k].name; n.copies = seen[n.k]; n.near = TREE.filter((m) => m !== n && ((m.row === n.row && Math.abs(m.x - n.x) === 1) || (Math.abs(m.row - n.row) === 1 && Math.abs(m.x - n.x) === 0.5))).map((m) => m.id); });
const owned = new Set((() => { try { const a = JSON.parse(store.get('orbit-tree', '[]')); return Array.isArray(a) ? a.filter((id) => NODE[id]) : []; } catch (e) { return []; } })());
const upg = Object.fromEntries(SKILL_IDS.map((k) => [k, 0]));
function recalc() { SKILL_IDS.forEach((k) => { upg[k] = 0; }); owned.forEach((id) => { upg[NODE[id].k]++; }); }
const stats = store.json('orbit-stats', { runs: 0, bestPlanets: 0, bestMult: 0, bestSkip: 0, bestScore: 0, crystalsTotal: 0, skipsTotal: 0, shieldsSaved: 0, skillsBought: 0, nodes: 0, resets: 0, achGems: 0 });
const achDone = store.json('orbit-ach', {});
// finished achievements wait for you to claim their crystals; the ones from before claiming existed were already paid
const achClaimed = store.get('orbit-claimed', '') ? store.json('orbit-claimed', {}) : Object.assign({}, achDone);
// v0.27: the old shop's upgrades became skill levels, and unused power-ups were refunded
const OLD_COST = { boost: [25, 60, 120], grav: [60, 140, 260], warp: [50, 120], magnet: [70, 150], o2: [40, 90, 160, 260], tank: [45, 110], shield: [60, 140], hull: [220], scoop: [30, 80, 150], bounty: [90, 200], luck: [100, 220], hot: [120, 260] };
if (!store.get('orbit-skills-v1', '')) {
  const old = store.json('orbit-upg', { o2: 0, grav: 0, pull: 0, hull: 0 }), oldInv = store.json('orbit-items', {});
  store.set('orbit-skills', JSON.stringify({ o2: old.o2 | 0, grav: old.grav | 0, scoop: old.pull | 0, hull: old.hull | 0 }));
  const PRICE = { boost: 15, magnet: 25, shield: 30, o2: 20, warp: 20 };
  for (const k in PRICE) wallet += (oldInv[k] | 0) * PRICE[k];
  store.set('orbit-skills-v1', '1');
}
// v0.28: the tree changed shape (every node is bought once), so every crystal spent on v0.27 skills comes back
if (!store.get('orbit-tree-v1', '')) {
  const lv = store.json('orbit-skills', {});
  for (const k in OLD_COST) wallet += OLD_COST[k].slice(0, clamp(lv[k] | 0, 0, OLD_COST[k].length)).reduce((a, c) => a + c, 0);
  store.set('orbit-tree-v1', '1'); store.set('orbit-skills', '{}'); store.set('orbit-stars', wallet);
}
// v0.29: the tree became a honeycomb, so crystals spent on the v0.28 tree come back
if (!store.get('orbit-hex-v1', '')) {
  const OLD = { b1: 25, o1: 30, s1: 30, g1: 45, w1: 60, o2: 55, bo1: 70, t1: 60, b2: 95, sh1: 90, l1: 100, g2: 110, m1: 130, o3: 125, h1: 150, s2: 140,
    g3: 180, t2: 170, bo2: 200, sh2: 190, w2: 220, hull: 260, l2: 240, b3: 230, m2: 280, o4: 300, s3: 320, h2: 340 };
  try { (JSON.parse(store.get('orbit-tree', '[]')) || []).forEach((id) => { wallet += OLD[id] | 0; }); } catch (e) { /* nothing to refund */ }
  owned.clear(); store.set('orbit-tree', '[]'); store.set('orbit-hex-v1', '1'); store.set('orbit-stars', wallet);
}
recalc();
stats.bestScore = Math.max(stats.bestScore, Arcade.best('orbit'));
let paints = (() => { try { return JSON.parse(store.get('orbit-paints', '["classic"]')); } catch (e) { return ['classic']; } })();
function saveProgress() {
  store.set('orbit-stars', wallet); store.set('orbit-tree', JSON.stringify([...owned]));
  store.set('orbit-stats', JSON.stringify(stats)); store.set('orbit-ach', JSON.stringify(achDone)); store.set('orbit-claimed', JSON.stringify(achClaimed));
  store.set('orbit-paints', JSON.stringify(paints)); store.set('orbit-paint', paint.id);
}
// charges for this run, from your skills
const inv = { boost: 0, magnet: 0, shield: 0, o2: 0, warp: 0 };
function fillInv() { for (const k in inv) inv[k] = 0; SKILL_IDS.forEach((id) => { if (SKILLS[id].item) inv[SKILLS[id].item] = upg[id]; }); }
const has = (id) => id === 'root' || owned.has(id);
const nodeOpen = (id) => NODE[id].row === 0 || NODE[id].near.some((m) => owned.has(m));
const spent = () => [...owned].reduce((n, id) => n + NODE[id].cost, 0);
const RESET_FEE = 25;

// ---------------------------------------------------------------- achievements: each one pays crystals
// All of them together pay about half the price of the skill tree. Easy ones pay little; the hard ones carry the total.
const TROPHY = '<path d="M7 3.5h10v4.5a5 5 0 0 1-10 0z" fill="currentColor"/><path d="M7 5.5H4.2a2.8 2.8 0 0 0 3.3 4.4M17 5.5h2.8a2.8 2.8 0 0 1-3.3 4.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 13v4M8 20.5h8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
const ACH = [
  // the long haul
  ['runs50', 'Regular', 'Fly 50 times', 'runs', 50, 15], ['runs250', 'Frequent flyer', 'Fly 250 times', 'runs', 250, 110],
  ['p35', 'Deep space', 'Reach 35 planets in one run', 'bestPlanets', 35, 15], ['p60', 'Voyager', 'Reach 60 planets in one run', 'bestPlanets', 60, 45],
  ['p120', 'Edge of the map', 'Reach 120 planets in one run', 'bestPlanets', 120, 180],
  ['sc600', 'High flyer', 'Score 600 in one run', 'bestScore', 600, 15], ['sc1500', 'Star captain', 'Score 1,500 in one run', 'bestScore', 1500, 40],
  ['sc3000', 'Legend', 'Score 3,000 in one run', 'bestScore', 3000, 120], ['sc6000', 'Myth', 'Score 6,000 in one run', 'bestScore', 6000, 270],
  ['c10', 'Inferno', 'Hit a x10 combo', 'bestMult', 10, 5], ['c15', 'Cosmic', 'Hit a x15 combo', 'bestMult', 15, 15],
  ['c25', 'Off the charts', 'Hit the x25 combo cap', 'bestMult', 25, 50], ['max15', 'Overheated', 'Stay at x25 for 15 hops in a row', 'maxRun', 15, 200],
  ['s2x3', 'Double skip', 'Skip 2 planets in one hop, 3 times in one run', 'doubles', 3, 20], ['s3', 'Triple skip', 'Skip 3 planets in one hop', 'bestSkip', 3, 30],
  ['s4', 'Quad skip', 'Skip 4 planets in one hop', 'bestSkip', 4, 150],
  ['sk500', 'Leapfrog', 'Skip 500 planets in total', 'skipsTotal', 500, 90], ['g2500', 'Hoarder', 'Collect 2,500 crystals in total', 'crystalsTotal', 2500, 100],
  // the odd ones
  ['lava2', 'Chain reaction', 'Hop from a collapsing lava planet straight onto another one', 'lavaChain', 1, 30],
  ['fast3', 'Speed demon', 'Land on 3 FAST planets in a row', 'fastRow', 3, 50],
  ['needle2', 'Thread the needle', 'Skip 2 planets and land on a tiny moon', 'needle2', 1, 60],
  ['gasp5', 'Last gasp', 'Land with less than 5% of your oxygen left', 'gasp5', 1, 25],
  ['lava4', 'Hot feet', 'Land on 4 lava planets in a row', 'lavaRow', 4, 120],
  ['clean', 'No chill', 'Reach 30 planets without circling any for 2 seconds', 'cleanRun', 30, 100],
  ['tour25', 'Tourist', 'Land on all 8 kinds of planet within 25 planets', 'tour25', 8, 50],
  ['bare1000', 'Bare hands', 'Score 1,000 without using a power-up', 'bestBare', 1000, 90],
  ['saved', 'Not today', 'Let a shield save you from a collapsing planet', 'shieldLava', 1, 20],
  ['pure50', 'First try', 'Reach 50 planets without continuing', 'bestPure', 50, 50],
  ['n15', 'Fast learner', 'Learn 15 skills', 'nodes', 15, 35], ['nall', 'Fully loaded', 'Learn every skill in the tree', 'nodes', TREE.length, 400],
].map(([id, name, desc, stat, goal, reward]) => ({ id, name, desc, stat, goal, reward }));
// 1.3.2 made these harder under new ids: a finished one that was never claimed still pays
for (const [id, pay] of Object.entries({ runs25: 10, runs100: 80, p25: 10, p50: 30, p100: 160, sc250: 10, sc500: 25, sc1000: 110, sc2500: 260, c6: 5, s2: 10, sk250: 70, g1000: 70, fast2: 25, needle: 40, gasp: 15, lava3: 80, burn: 110, tour: 40, bare: 80, long: 50, n10: 30 })) if (achDone[id] && !achClaimed[id]) { achClaimed[id] = Date.now(); wallet += pay; }
const achCount = () => ACH.filter((a) => achDone[a.id]).length;
const toClaim = () => ACH.filter((a) => achDone[a.id] && !achClaimed[a.id]);
function checkAch() {
  stats.nodes = owned.size;
  let got = false;
  for (const a of ACH) {
    if (achDone[a.id] || (stats[a.stat] || 0) < a.goal) continue;
    achDone[a.id] = Date.now(); got = true;
    if (G) G.achNew = (G.achNew || 0) + 1;
    Arcade.toast(`<span class="tt-ico"><svg viewBox="0 0 24 24">${TROPHY}</svg></span><span class="tt-txt"><i>ACHIEVEMENT · CLAIM IT</i><b>${a.name}</b></span><span class="tt-rw"><i class="cr"></i>${a.reward}</span>`);
    Sfx.cue('achieve');
    Arcade.track('orbit_achievement', { id: a.id, name: a.name, reward: a.reward });
  }
  if (got) { saveProgress(); showButtons(); }
}
const hi = (k, v) => { if (v > (stats[k] || 0)) stats[k] = v; };

const PAINTS = [
  { id: 'classic', name: 'Classic', body: '#e8ecf2', acc: '#d8412f', price: 0, fx: 'smoke', trail: 'Smoke puffs' },
  { id: 'cobalt', name: 'Cobalt', body: '#e8ecf2', acc: '#2f6fe0', price: 60, fx: 'ion', trail: 'Ion beam' },
  { id: 'jade', name: 'Jade', body: '#dfe7e2', acc: '#1f9d6a', price: 120, fx: 'spark', trail: 'Green sparks', decal: 'stripe' },
  { id: 'gold', name: 'Gold rush', body: '#f1e6cf', acc: '#c9922a', price: 200, fx: 'gold', trail: 'Gold glitter', decal: 'stripe' },
  { id: 'stealth', name: 'Stealth', body: '#3b404b', acc: '#8f99ab', price: 320, fx: 'ghost', trail: 'Afterimages' },
  { id: 'ember', name: 'Ember', body: '#2a2a30', acc: '#ff6a2a', price: 480, fx: 'fire', trail: 'Fire', decal: 'flames' },
  { id: 'arctic', name: 'Arctic', body: '#eef7ff', acc: '#36b8ff', price: 650, fx: 'snow', trail: 'Snowflakes', decal: 'twin' },
  { id: 'bubble', name: 'Bubblegum', body: '#ffd9ea', acc: '#ff4f9a', price: 800, fx: 'bubbles', trail: 'Bubbles', decal: 'dots' },
  { id: 'toxic', name: 'Toxic', body: '#22301f', acc: '#86ff4a', price: 1000, fx: 'goo', trail: 'Dripping goo', decal: 'drips' },
  { id: 'royal', name: 'Royal', body: '#2c2454', acc: '#e0b64a', price: 1250, fx: 'stars', trail: 'Stardust', decal: 'stars' },
  { id: 'neon', name: 'Neon', body: '#16162c', acc: '#ff3df2', price: 1600, fx: 'neon', trail: 'Neon ribbon', decal: 'bolt' },
  { id: 'chrome', name: 'Chrome', body: '#cfd8e4', acc: '#4c5668', price: 2000, fx: 'rainbow', trail: 'Rainbow', decal: 'shine' },
];
let paint = PAINTS.find((p) => p.id === store.get('orbit-paint', 'classic') && paints.includes(p.id)) || PAINTS[0];

const o2Max = () => 3.2 + upg.o2 * 0.5;
const magR = (l = upg.grav) => l * 30;   // Magnetic hull: how far outside a planet's catch zone its pull reaches
const pickR = () => 22;   // how close you have to fly to grab a crystal

// ---------------------------------------------------------------- planets
// Each kind has its own look: an ocean world, cratered rock, banded gas giant, cracked ice, sulfur haze,
// a crystal world, a molten lava world (it collapses if you stay too long) and tiny moons.
const PTYPES = {
  terra: { col: '#4aa3ff', atmo: '#9fd4ff' },
  rock: { col: '#c9a27e' },
  gas: { col: '#e5ad6e', atmo: '#f5cf98' },
  ice: { col: '#bfe6ff', atmo: '#e8f8ff' },
  toxic: { col: '#c3d93f', atmo: '#e4f27a' },
  crystal: { col: '#a98bff', atmo: '#d2c2ff' },
  lava: { col: '#ff6a2a' },
  dwarf: { col: '#9aa3b2' },
};
const NORMAL = ['terra', 'rock', 'gas', 'ice', 'toxic', 'crystal'];

function blob(g, r, cx, cy, rad, n = 11, rough = 0.35) {
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i % n) / n * Math.PI * 2, k = 1 - rough + r() * rough * 2;
    const x = cx + Math.cos(a) * rad * k, y = cy + Math.sin(a) * rad * k;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}
function craters(g, r, R, n, dark, light) {
  for (let i = 0; i < n; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * R * 0.85, cr = R * (0.06 + r() * 0.13), x = Math.cos(a) * d, y = Math.sin(a) * d;
    g.fillStyle = dark; g.beginPath(); g.arc(x, y, cr, 0, 7); g.fill();
    g.strokeStyle = light; g.lineWidth = Math.max(0.8, cr * 0.22); g.beginPath(); g.arc(x, y, cr, 0.2, 2.6); g.stroke();
  }
}
const PAINT = {
  terra(g, R, r) {
    const o = g.createLinearGradient(0, -R, 0, R); o.addColorStop(0, '#2a7fd4'); o.addColorStop(1, '#174f99');
    g.fillStyle = o; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 4; i++) {
      const cx = (r() - 0.5) * R * 1.3, cy = (r() - 0.5) * R * 1.3, rad = R * (0.25 + r() * 0.3);
      g.fillStyle = '#3f8a4a'; blob(g, r, cx, cy, rad, 13, 0.4); g.fill();
      g.fillStyle = '#b79c62'; blob(g, r, cx + rad * 0.2, cy + rad * 0.1, rad * 0.45, 9, 0.4); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(0, -R * 0.95, R * 0.6, R * 0.16, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse((r() - 0.5) * R * 1.7, (r() - 0.5) * R * 1.6, R * (0.18 + r() * 0.25), R * (0.04 + r() * 0.05), (r() - 0.5) * 0.5, 0, 7); g.fill(); }
  },
  rock(g, R, r) {
    g.fillStyle = '#a7835f'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 9; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,60,40,.28)' : 'rgba(230,200,160,.2)'; blob(g, r, (r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.2 + r() * 0.35)); g.fill(); }
    craters(g, r, R, 9, 'rgba(70,45,30,.45)', 'rgba(255,225,190,.35)');
  },
  gas(g, R, r) {
    const cols = ['#f0d2a4', '#d79a62', '#f4e2c2', '#c27a4c', '#e8bb84', '#a9603d'];
    g.fillStyle = '#e2b47f'; g.fillRect(-R, -R, R * 2, R * 2);
    let y = -R - R * 0.05;
    while (y < R) {
      const h = R * (0.1 + r() * 0.22), col = cols[Math.floor(r() * cols.length)], amp = R * 0.03, ph = r() * 7;
      g.fillStyle = col; g.beginPath(); g.moveTo(-R, y);
      for (let i = 0; i <= 16; i++) { const x = -R + i * R / 8; g.lineTo(x, y + Math.sin(x / R * 6 + ph) * amp); }
      g.lineTo(R, y + h + amp * 3); g.lineTo(-R, y + h + amp * 3); g.closePath(); g.fill();
      y += h;
    }
    const sx = (r() - 0.5) * R, sy = R * (0.15 + r() * 0.3);
    g.fillStyle = '#b5523a'; g.beginPath(); g.ellipse(sx, sy, R * 0.24, R * 0.12, 0, 0, 7); g.fill();
    g.fillStyle = '#e0856a'; g.beginPath(); g.ellipse(sx, sy, R * 0.13, R * 0.06, 0, 0, 7); g.fill();
  },
  ice(g, R, r) {
    const b = g.createLinearGradient(-R, -R, R, R); b.addColorStop(0, '#e9f7ff'); b.addColorStop(1, '#9cc9e6');
    g.fillStyle = b; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(120,175,215,.3)'; blob(g, r, (r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.15 + r() * 0.25)); g.fill(); }
    g.strokeStyle = 'rgba(60,120,170,.75)'; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      let x = (r() - 0.5) * R * 1.8, y = (r() - 0.5) * R * 1.8, a = r() * 7;
      g.lineWidth = Math.max(0.7, R * 0.025); g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 1.4; x += Math.cos(a) * R * 0.22; y += Math.sin(a) * R * 0.22; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, R * 0.98, R * 0.55, R * 0.2, 0, 0, 7); g.fill();
  },
  toxic(g, R, r) {
    g.fillStyle = '#9fb22c'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = i % 2 ? 'rgba(235,240,120,.5)' : 'rgba(80,95,20,.45)'; g.lineWidth = R * (0.08 + r() * 0.1);
      g.beginPath(); g.arc((r() - 0.5) * R, (r() - 0.5) * R, R * (0.3 + r() * 0.7), r() * 7, r() * 7 + 1.5 + r() * 2); g.stroke();
    }
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(60,70,15,.5)'; g.beginPath(); g.arc((r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.05 + r() * 0.08), 0, 7); g.fill(); }
  },
  crystal(g, R, r) {
    g.fillStyle = '#5b3f9a'; g.fillRect(-R, -R, R * 2, R * 2);
    const tones = ['#7b5cc4', '#9c7fe0', '#4a3282', '#b9a2ff', '#6a4cb0'];
    for (let i = 0; i < 26; i++) {
      const cx = (r() - 0.5) * R * 2, cy = (r() - 0.5) * R * 2, s = R * (0.15 + r() * 0.3), a = r() * 7;
      g.fillStyle = tones[i % tones.length]; g.beginPath();
      for (let k = 0; k < 3; k++) g.lineTo(cx + Math.cos(a + k * 2.1 + r() * 0.5) * s, cy + Math.sin(a + k * 2.1 + r() * 0.5) * s);
      g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * R * 1.6, y = (r() - 0.5) * R * 1.6, s = R * 0.05; g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x + s, y); g.lineTo(x, y + s * 2); g.lineTo(x - s, y); g.fill(); }
  },
  lava(g, R, r) {
    g.fillStyle = '#2c1d19'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 7; i++) { g.fillStyle = r() < 0.5 ? '#3a2620' : '#211613'; blob(g, r, (r() - 0.5) * R * 1.6, (r() - 0.5) * R * 1.6, R * (0.2 + r() * 0.3)); g.fill(); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 6; i++) {
      const pts = []; let x = (r() - 0.5) * R * 1.8, y = (r() - 0.5) * R * 1.8, a = r() * 7;
      for (let k = 0; k < 6; k++) { pts.push([x, y]); a += (r() - 0.5) * 1.2; x += Math.cos(a) * R * 0.2; y += Math.sin(a) * R * 0.2; }
      for (const [w, c] of [[0.07, '#ff5a1f'], [0.025, '#ffd08a']]) { g.strokeStyle = c; g.lineWidth = Math.max(0.8, R * w); g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke(); }
    }
  },
  dwarf(g, R, r) {
    g.fillStyle = '#8b93a1'; g.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,45,55,.25)'; blob(g, r, (r() - 0.5) * R * 1.4, (r() - 0.5) * R * 1.4, R * (0.2 + r() * 0.3)); g.fill(); }
    craters(g, r, R, 6, 'rgba(40,45,55,.45)', 'rgba(230,235,245,.35)');
  },
};
// The surface is painted once into its own canvas at screen resolution, then just rotated each frame.
function planetSprite(p, px) {
  const key = px.toFixed(2);
  if (p.sprite && p.sprite.key === key) return p.sprite;
  // painted at twice the screen's resolution, so the surface stays crisp while it turns
  const ss = clamp(1000 / (p.r * px * 2), 1, 2), R = p.r * px * ss, size = Math.ceil(R * 2 + 4);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.translate(size / 2, size / 2);
  g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
  PAINT[p.type](g, R, rng(p.seed));
  p.sprite = { key, c, s: size / (px * ss) };
  return p.sprite;
}

// ---------------------------------------------------------------- game state
let drawMagnet;   // in paper.js
const T = {};   // the look's own colours and title, filled in by paper.js
let G, state = 'title', deadT = 0, best = Arcade.best('orbit'), scorePop = 0;
const stars = Array.from({ length: 140 }, () => ({ x: Math.random() * 1, y: Math.random() * 2000, z: rand(0.1, 0.6), s: Math.random() < 0.85 ? 1 : 2, tw: Math.random() * 7 }));

const HOME_R = 34;
function newGame() {
  G = { planets: [], rocks: [], gems: [], fx: [], hudFx: [], banner: null, comboPop: 0, coolT: 0, bestSkip: 0, confetti: false, score: 0, mult: 1, bestMult: 1, maxId: 0, hops: 0, camY: 0, t: 0, n: 0, landT: 0, shake: 0, crystals: 0, slowT: 0,
    zoom: 2, introT: 0, flash: 0, used: {}, achNew: 0, bonus: 0 };
  fillInv();
  G.mult = G.bestMult = hotStart(upg.hot);   // Hot start
  const p0 = { x: WW / 2, y: 0, r: HOME_R, well: HOME_R + 62, type: 'terra', col: PTYPES.terra.col, kind: 'home', visited: true, id: 0, seed: 7,
    rot: 0, spin: 0.05, ring: null };
  G.planets.push(p0);
  G.camY = p0.y - VH * 0.66;
  for (let i = 0; i < 5; i++) addPlanet();
  G.me = { mode: 'pad', p: p0, a: -Math.PI / 2, rad: HOME_R + 15, dir: 1, x: p0.x, y: p0.y - HOME_R - 15, vx: 0, vy: 0, flyT: 0, from: p0,
    ang: -Math.PI / 2, thrust: 0, spdMul: 1, boostT: 0, magnet: false, shield: upg.hull > 0, o2: o2Max(), o2Show: 0, trail: [], fx: [] };
}
function addPlanet() {
  const prev = G.planets[G.planets.length - 1], n = ++G.n;
  const diff = Math.min(1, n / 40);
  let x, y, tries = 0;
  // planets spread further apart, their catch zones shrink and more of them drift (faster) the higher you go
  do { x = rand(60, WW - 60); y = prev.y - rand(205, 265 + diff * 95); tries++; } while (Math.hypot(x - prev.x, y - prev.y) < 205 && tries < 20);
  const roll = Math.random();
  let kind = 'normal';
  if (n > 3 && roll < 0.26 + diff * 0.2) kind = 'moving';
  else if (n > 8 && roll < 0.4 + diff * 0.14) kind = 'unstable';
  else if (n > 11 && roll < 0.52 + diff * 0.12) kind = 'tiny';
  const type = kind === 'unstable' ? 'lava' : kind === 'tiny' ? 'dwarf' : NORMAL[(n + Math.floor(Math.random() * 3)) % NORMAL.length];
  const r = kind === 'tiny' ? rand(13, 17) : rand(20, 32);
  const ringed = (type === 'gas' && Math.random() < 0.7) || (type === 'ice' && Math.random() < 0.3);
  const reach = (kind === 'tiny' ? 38 : 52) - diff * 12;
  // some planets change your speed: a fast one whips you round and flings you off, a slow one drags
  let zone = null;
  if (n > 4 && kind !== 'unstable') { const z = Math.random(); if (z < 0.17) zone = 'fast'; else if (z < 0.29) zone = 'slow'; }
  const p = { x, y, bx: x, r, well: r + reach, type, col: PTYPES[type].col, kind, id: n, zone, zk: zone === 'fast' ? 1.5 : zone === 'slow' ? 0.62 : 1, seed: Math.floor(Math.random() * 1e9),
    amp: kind === 'moving' ? rand(60, 115) : 0, ph: Math.random() * 7, spd: rand(0.9, 1.5) + diff * 0.7, fuse: 0,
    rot: rand(-0.4, 0.4), spin: type === 'gas' ? 0 : rand(-0.18, 0.18), ring: ringed ? { tilt: rand(-0.45, 0.45), w: rand(1.45, 1.8) } : null };
  G.planets.push(p);
  if (Math.random() < [0.7, 0.9, 1][upg.luck]) G.gems.push({ x: (x + prev.x) / 2 + rand(-50, 50), y: (y + prev.y) / 2 + rand(-20, 20), got: false, ph: Math.random() * 7 });
  if (upg.luck > 1 && Math.random() < 0.4) G.gems.push({ x: (x + prev.x) / 2 + rand(-60, 60), y: (y + prev.y) / 2 + rand(-40, 40), got: false, ph: Math.random() * 7 });   // Treasure hunter
  if (n > 6 && Math.random() < 0.3 + diff * 0.4) {
    const rr = rand(7, 12), pts = Array.from({ length: 9 }, () => rand(0.75, 1.05));
    G.rocks.push({ x: rand(0, WW), y: (y + prev.y) / 2 + rand(-30, 30), vx: rand(40, 90 + diff * 60) * (Math.random() < 0.5 ? -1 : 1), r: rr, a: 0, va: rand(-2, 2), pts });
  }
}
const wellOf = (p) => p.well;

function burst(x, y, cols, n, sp = 120, size = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = rand(sp * 0.3, sp);
    G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 0.9), col: cols[i % cols.length], size: size * rand(0.6, 1.3) });
  }
}

// ---------------------------------------------------------------- input
function tap() {
  if (state === 'title') { startIntro(); return; }
  if (state === 'dead') { if (deadT > 0.7 && !(window.Ads && Ads.reward.busy)) { newGame(); startIntro(); } return; }
  if (state === 'intro') { if (G.introT > 0.25) finishIntro(); return; }
  if (state === 'play') launch();
}
function startIntro() {
  // load the skills you have now (you may have learned some since this world was made)
  fillInv(); G.mult = G.bestMult = hotStart(upg.hot); G.me.shield = upg.hull > 0; G.me.o2 = o2Max();
  state = 'intro'; G.introT = 0; showButtons();
  Sfx.cue('ignite');
  Arcade.track('orbit_run_start', { run: stats.runs + 1, best, paint: paint.id, skills: owned.size, wallet });
}
function finishIntro() {
  const m = G.me, p = G.planets[0];
  if (!G.lifted) { m.a = -Math.PI / 2; m.rad = p.r + 22; }   // skipped before lift-off: start in orbit above the pad
  m.mode = 'orbit'; m.dir = 1; m.thrust = 0.25;
  state = 'play'; G.landT = G.t; showButtons();
}
function launch(quiet) {   // quiet: something louder is playing already
  const m = G.me;
  if (m.mode !== 'orbit') return false;
  const sp = speed() * 1.35 * (m.p.zk || 1), tx = -Math.sin(m.a) * m.dir, ty = Math.cos(m.a) * m.dir;
  m.mode = 'fly'; m.vx = tx * sp; m.vy = ty * sp; m.flyT = 0; m.from = m.p;
  m.quick = G.t - G.landT < QUICK;
  if (!quiet) Sfx.cue('launch');
  return true;
}
const speed = () => Math.min(330, 200 + G.hops * 2.2);
const QUICK = 1.1;   // leave a planet within this many seconds of landing for a quick hop
const MULT_MAX = 25;
const hotStart = (l) => [1, 5, 8][l];   // Hot start: the combo a run begins with
const COOL = (mult) => 0.9 / (1 + mult * 0.08);   // seconds of circling that cost 1 combo: 0.8 at x2, 0.5 at x10, 0.35 at x20
// Once the quick hop is missed, the combo cools down 1 at a time until you leave. Never in flight, and never on the launch pad.
const cooling = () => G.me.mode === 'orbit' && G.me.p && G.me.p.kind !== 'home' && G.mult > 1 && G.t - G.landT >= QUICK;
function coolDown(dt) {
  if (G.me.mode === 'orbit' && G.me.p && G.me.p.kind !== 'home' && G.t - G.landT > 2) G.lingered = true;
  if (!cooling()) { G.coolT = 0; return; }
  G.coolT += dt;
  if (G.coolT >= COOL(G.mult)) { G.coolT = 0; G.mult--; }
}
// the combo heats up as it climbs
const TIERS = [[15, 'COSMIC', '#7dfcff'], [10, 'INFERNO', '#ff4af0'], [6, 'BLAZING', '#ff6a3d'], [3, 'HOT', '#ffb13d'], [1, '', '#ffd166']];
const tierOf = (m) => TIERS.find((t) => m >= t[0]);
const SKIP_NAMES = ['', 'SKIP!', 'DOUBLE SKIP!', 'TRIPLE SKIP!', 'MEGA SKIP!', 'GALAXY SKIP!'];

function useItem(id) {
  if (state !== 'play' || !(inv[id] > 0) || !canUse(id)) { Sfx.cue('nope'); return; }
  const m = G.me;
  inv[id]--; G.used[id] = (G.used[id] || 0) + 1;
  Arcade.track('orbit_item_use', { item: id, left: inv[id], planets: G.maxId, score: G.score });
  if (id === 'boost') {
    if (m.mode === 'orbit') launch(true);
    m.boostT = 0.9;
  } else if (id === 'magnet') { m.magnet = true; }
  else if (id === 'shield') { m.shield = true; m.freeShield = false; }
  else if (id === 'o2') { m.o2 = o2Max() + 1.5; }
  else if (id === 'warp') { G.slowT = 4; }
  Sfx.cue(id);
  renderItems();
}
function canUse(id) {
  if (state !== 'play') return false;
  const m = G.me;
  if (id === 'boost') return m.mode === 'orbit' || m.mode === 'fly';
  if (id === 'magnet') return !m.magnet;
  if (id === 'shield') return !m.shield;
  if (id === 'o2') return m.mode === 'fly';
  if (id === 'warp') return !(G.slowT > 0);
  return false;
}

function die(why) {
  if (state !== 'play') return;
  state = 'dead'; deadT = 0; G.why = why;
  const m = G.me;
  burst(m.x, m.y, ['#ffd08a', '#ff7a2a', '#ff4a2a', '#9aa3b2', paint.acc], 34, 190, 2.6);
  G.fx.push({ ring: true, x: m.x, y: m.y, t: 0, life: 0.5 });
  G.flash = 1; G.shake = 10;
  const prev = best; best = Arcade.best('orbit', G.score); G.newBest = G.score > prev && G.score > 0;
  // bank the crystals: Crystal scoop adds a share on top
  G.bonus = Math.round(G.crystals * SCOOP[upg.scoop] / 100);
  wallet += G.crystals + G.bonus;
  stats.runs++; hi('bestScore', G.score); hi('bestTime', Math.floor(G.t)); if (!Object.keys(G.used).length) hi('bestBare', G.score);
  saveProgress(); checkAch();
  Arcade.track('orbit_run_end', { score: G.score, planets: G.maxId, top_combo: G.bestMult, biggest_skip: G.bestSkip, cause: why, seconds: Math.round(G.t),
    crystals: G.crystals, scoop_bonus: G.bonus, achievements_completed: G.achNew, new_best: !!G.newBest, run: stats.runs, wallet,
    skills: Object.assign({}, upg), tree: [...owned], skills_learned: owned.size, items_used: Object.assign({}, G.used), paint: paint.id, continues: G.continues || 0 });
  Sfx.cue('die');
  // one continue per run, paid for by watching a rewarded ad
  G.offer = !G.continues && !!(window.Ads && Ads.reward);
  if (G.offer) Ads.reward.prepare();
  showButtons();
}
// Continue after a rewarded ad: back in orbit on the last safe planet, with full air and a shield.
// The score, combo, crystals and items carry on; the crystals are banked again when this run really ends.
function revive() {
  if (state !== 'dead') return;
  const m = G.me;
  wallet -= G.crystals + G.bonus; G.bonus = 0; stats.runs--;
  G.continues = (G.continues || 0) + 1; G.offer = false;
  const safe = (p) => !p.dead && p.kind !== 'unstable';
  const p = G.planets.filter((q) => safe(q) && q.visited).sort((a, b) => b.id - a.id)[0]
    || G.planets.filter(safe).sort((a, b) => a.id - b.id)[0] || G.planets[0];
  for (const q of G.planets) if (q.id <= p.id) q.visited = true;
  G.maxId = Math.max(G.maxId, p.id);
  m.mode = 'orbit'; m.p = m.from = p; m.dir = 1; m.a = -Math.PI / 2; m.rad = p.r + 24; m.targetRad = Math.max(p.r + 18, (p.r + 24) * 0.8);
  m.x = p.x + Math.cos(m.a) * m.rad; m.y = p.y + Math.sin(m.a) * m.rad; m.vx = m.vy = 0; m.flyT = 0;
  m.boostT = 0; m.magnet = false; m.shield = m.freeShield = true; m.o2 = o2Max(); m.trail = []; m.fx = [];   // freeShield: no circle drawn, the oxygen ring is enough
  G.rocks = G.rocks.filter((r) => Math.hypot(r.x - p.x, r.y - p.y) > 220);   // a clear sky to start again
  G.why = null; G.newBest = false; G.confetti = false; G.hudFx = []; G.lastShown = 0;
  G.landT = G.t; G.flash = 0.8; G.shake = 0;
  // the camera was left where the run ended, far above this planet: bring it back so the planet is around the middle of the
  // screen, a little lower when the next one would be off the top
  while (G.planets[G.planets.length - 1].y > p.y - VH * 1.5) addPlanet();
  const next = G.planets.find((q) => q.id > p.id && !q.dead);
  G.backOn = p; G.backAt = clamp(next ? (p.y - next.y + next.r) / VH + 0.08 : 0, 0.5, 0.6); G.camY = p.y - VH * G.backAt;
  G.banner = { text: 'BACK IN ORBIT', sub: 'shield on', col: '#7dffb2', t: 0, big: true };
  G.fx.push({ ring: true, x: p.x, y: p.y, t: 0, life: 0.6, col: '#7dffb2', grow: p.r + 60, w: 3 });
  state = 'play'; deadT = 0;
  saveProgress(); showButtons();
  Arcade.track('orbit_continue', { score: G.score, planets: G.maxId, combo: G.mult, seconds: Math.round(G.t), continues: G.continues });
  Sfx.cue('revive');
}
// a shield takes the hit instead of you
function useShield(x, y) {
  const m = G.me;
  m.shield = m.freeShield = false; G.shake = 5;
  stats.shieldsSaved++; checkAch();
  burst(x, y, ['#5fd0ff', '#d8f6ff'], 16, 140);
  G.fx.push({ ring: true, x: m.x, y: m.y, t: 0, life: 0.4, col: '#5fd0ff' });
  Sfx.cue('saved');
}

// ---------------------------------------------------------------- update
function update(rdt) {
  const dt = rdt * (G.slowT > 0 ? 0.45 : 1);
  G.comboPop = Math.max(0, G.comboPop - rdt * 3);
  if (G.banner && (G.banner.t += rdt) > 1.5) G.banner = null;
  G.slowT = Math.max(0, G.slowT - rdt);
  G.t += dt;
  const m = G.me;
  for (const p of G.planets) {
    if (p.kind === 'moving') p.x = clamp(p.bx + Math.sin(G.t * p.spd + p.ph) * p.amp, p.r + 10, WW - p.r - 10);
    p.rot += p.spin * dt;
  }
  for (const r of G.rocks) { r.x += r.vx * dt; r.a += r.va * dt; if (r.x < -30) r.x = WW + 30; if (r.x > WW + 30) r.x = -30; }
  m.boostT = Math.max(0, m.boostT - dt);
  m.spdMul += ((m.boostT > 0 ? 1.75 : 1) - m.spdMul) * Math.min(1, dt * 10);

  if (state === 'intro') updateIntro(dt);
  else if (state === 'play' && m.mode === 'orbit') {
    const p = m.p, target = clamp(m.targetRad || m.rad, p.r + 14, wellOf(p) - 8);
    m.rad += (target - m.rad) * Math.min(1, dt * 6);
    m.a += m.dir * speed() * (p.zk || 1) / m.rad * dt;
    m.x = p.x + Math.cos(m.a) * m.rad; m.y = p.y + Math.sin(m.a) * m.rad;
    m.ang = m.a + m.dir * Math.PI / 2;
    m.thrust += (0.22 - m.thrust) * Math.min(1, dt * 5);
    m.o2 = Math.min(Math.max(m.o2, o2Max()), m.o2 + dt * o2Max() * 1.6);   // breathe: refill while in orbit
    if (m.o2 > o2Max()) m.o2 = Math.max(o2Max(), m.o2 - dt * 0.5);
    if (p.kind === 'unstable') {
      p.fuse += dt;
      if (p.fuse > 2.2) {
        p.dead = true; burst(p.x, p.y, ['#ff5a1f', '#ffd08a', '#2c1d19', '#ff8a3d'], 40, 260, 3); G.shake = 8;
        Sfx.play('collapse');
        if (m.shield) { stats.shieldLava = 1; useShield(m.x, m.y); launch(true); } else die('The planet collapsed');
      }
    }
  } else if (state === 'play' && m.mode === 'fly') {
    m.flyT += dt;
    m.o2 -= dt;
    if (m.magnet) steerToPlanet(dt);
    if (upg.grav) magnetPull(dt);
    m.x += m.vx * m.spdMul * dt; m.y += m.vy * m.spdMul * dt;
    m.ang = Math.atan2(m.vy, m.vx);
    m.thrust += ((m.boostT > 0 ? 1.6 : 1) - m.thrust) * Math.min(1, dt * 8);
    for (const p of G.planets) {
      if ((p === m.from && m.flyT < 0.45) || p.dead) continue;
      const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
      if (d < p.r + 6) {
        if (m.shield) {   // bounce off instead of crashing
          useShield(m.x, m.y);
          const nx = dx / d, ny = dy / d, dot = m.vx * nx + m.vy * ny;
          m.vx -= 2 * dot * nx; m.vy -= 2 * dot * ny; m.x = p.x + nx * (p.r + 8); m.y = p.y + ny * (p.r + 8);
          m.from = p; m.flyT = 0;
          continue;
        }
        die('Crashed into a planet'); break;
      }
      if (d < wellOf(p)) { land(p, dx, dy, d); break; }
    }
    if (state === 'play' && m.mode === 'fly') {
      if (m.o2 <= 0) die('Out of oxygen');
      else if (m.x < -40 || m.x > WW + 40 || m.y > G.camY + VH + 50) die('Lost in space');
    }
  }
  if (state === 'play') {
    coolDown(dt);
    for (const g of G.gems) if (!g.got && Math.hypot(g.x - m.x, g.y - m.y) < pickR()) {
      g.got = true; G.score += 1; G.crystals++; scorePop = 1; stats.crystalsTotal++; hi('bestScore', G.score); checkAch();
      G.fx.push({ text: '+1', x: g.x, y: g.y - 16, t: 0, life: 0.8, col: '#8ff0ff' });
      burst(g.x, g.y, ['#6fe3ff', '#d8fbff'], 8, 90, 1.8);
      Sfx.cue('gem');
    }
    for (const r of G.rocks) {
      if (r.dead || Math.hypot(r.x - m.x, r.y - m.y) > r.r + 6) continue;
      if (m.shield) { useShield(r.x, r.y); r.dead = true; burst(r.x, r.y, ['#8a8f99', '#5b606a'], 14, 120); }
      else { die('Hit a space rock'); break; }
    }
    G.rocks = G.rocks.filter((r) => !r.dead);
  }
  // exhaust trail
  if (state === 'play' && m.mode === 'fly') {
    const tr = tierOf(G.mult);
    if (G.mult >= 3) m.trail.push({ x: m.x - Math.cos(m.ang) * 15, y: m.y - Math.sin(m.ang) * 15, t: 0, col: G.mult >= 15 ? `hsl(${(G.t * 400) % 360},100%,65%)` : tr[2], fast: m.from && m.from.zone === 'fast' });
    trailEmit(m.fx, paint.fx, m.x - Math.cos(m.ang) * 15, m.y - Math.sin(m.ang) * 15, m.ang);
  }
  for (const s of m.trail) s.t += dt;
  m.trail = m.trail.filter((s) => s.t < 0.75);
  trailStep(m.fx, dt);
  // oxygen ring fades in when you're using air
  m.o2Show += ((state === 'play' && (m.mode === 'fly' || m.o2 < o2Max() - 0.05) ? 1 : 0) - m.o2Show) * Math.min(1, dt * 8);
  // camera: keep the planet you're on low on the screen
  const focus = m.mode === 'orbit' || m.mode === 'pad' ? m.p.y : m.y;
  // after a continue the planet waits around the middle of the screen until you launch
  const want = focus - VH * (m.mode === 'orbit' && m.p === G.backOn ? G.backAt : 0.66);
  if (want < G.camY && state === 'play') G.camY += (want - G.camY) * Math.min(1, dt * 3);
  G.zoom += ((state === 'title' || (state === 'intro' && G.introT < IGNITE_END) ? 2 : 1) - G.zoom) * Math.min(1, rdt * 2.2);
  G.planets = G.planets.filter((p) => p.y < G.camY + VH + 200 || p === m.p);
  G.gems = G.gems.filter((g) => g.y < G.camY + VH + 100);
  G.rocks = G.rocks.filter((r) => r.y < G.camY + VH + 100);
  for (const f of G.fx) { f.t += dt; if (f.vx != null) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - dt * 2; f.vy *= 1 - dt * 2; } }
  G.fx = G.fx.filter((f) => f.t < f.life);
  G.shake *= Math.pow(0.02, rdt);
  G.flash = Math.max(0, G.flash - rdt * 3);
}
function land(p, dx, dy, d) {
  const m = G.me;
  m.mode = 'orbit'; m.p = p; m.a = Math.atan2(dy, dx); m.rad = d; m.targetRad = Math.max(p.r + 18, d * 0.8);
  m.dir = dx * m.vy - dy * m.vx > 0 ? 1 : -1;
  m.magnet = false; m.boostT = 0;
  G.landT = G.t;
  if (!p.visited) {
    p.visited = true;
    // Combo: quick hops and skipped planets build a multiplier; circling too long cools it down (coolDown).
    const skipped = Math.max(0, p.id - G.maxId - 1); G.maxIdPrev = G.maxId;
    for (const q of G.planets) if (q.id < p.id) q.visited = true;   // the ones you jumped over pay nothing later
    G.maxId = Math.max(G.maxId, p.id); G.hops += 1 + skipped;
    const quick = m.quick && m.from && m.from.kind !== 'home';
    const was = G.mult, wasTier = tierOf(was);
    // skips pay big: +2 combo per planet jumped, and 3 / 7 / 13 / 21 points before the multiplier
    if (quick || skipped) G.mult = Math.min(MULT_MAX, G.mult + (quick ? 1 : 0) + skipped * 2);
    G.bestMult = Math.max(G.bestMult, G.mult); G.bestSkip = Math.max(G.bestSkip, skipped);
    const base = 1 + skipped * (skipped + 1), gain = base * G.mult, tier = tierOf(G.mult);
    G.score += gain; scorePop = 1 + Math.min(1.5, gain / 12);
    if (skipped && upg.bounty) {   // Skip bounty
      const c = skipped * upg.bounty; G.crystals += c; stats.crystalsTotal += c;
      G.fx.push({ text: `+${c} crystal${c > 1 ? 's' : ''}`, x: p.x, y: p.y + p.r + 30, t: 0, life: 1.2, col: '#8ff0ff', big: true });
    }
    hi('bestPlanets', G.maxId); hi('bestMult', G.mult); hi('bestSkip', skipped); hi('bestScore', G.score); stats.skipsTotal += skipped;
    // the odd achievements
    const from = m.from;
    if (p.kind === 'unstable' && from && from.kind === 'unstable') stats.lavaChain = 1;
    G.fastRow = p.zone === 'fast' ? (G.fastRow || 0) + 1 : 0; hi('fastRow', G.fastRow);
    if (skipped > 1 && p.kind === 'tiny') stats.needle2 = 1;
    if (skipped > 1) hi('doubles', G.doubles = (G.doubles || 0) + 1);
    if (m.o2 < o2Max() * 0.05) stats.gasp5 = 1;
    G.lavaRow = p.kind === 'unstable' ? (G.lavaRow || 0) + 1 : 0; hi('lavaRow', G.lavaRow);
    G.maxRun = G.mult >= MULT_MAX ? (G.maxRun || 0) + 1 : 0; hi('maxRun', G.maxRun);
    if (!G.lingered) hi('cleanRun', G.maxId);
    if (!G.continues) hi('bestPure', G.maxId);
    if (G.maxId <= 25) { (G.types || (G.types = new Set())).add(p.type); hi('tour25', G.types.size); }
    if (!Object.keys(G.used).length) hi('bestBare', G.score);
    hi('bestTime', Math.floor(G.t));
    checkAch();
    const hot = tier[2];
    if (quick && !skipped) G.fx.push({ text: 'QUICK', x: p.x, y: p.y - p.r - 44, t: 0, life: 1, col: '#8fe8ff', big: true });
    G.fx.push({ text: `+${gain}`, x: p.x, y: p.y - p.r - 22, t: 0, life: 1.1, col: gain > 1 ? hot : '#ffffff', big: gain > 1, huge: gain >= 20 });
    if (G.mult > was) {
      G.comboPop = 1;
      G.fx.push({ ring: true, x: p.x, y: p.y, t: 0, life: 0.55, col: hot, grow: p.r + 50, w: 3 });
      burst(p.x, p.y, [hot, '#ffffff'], 10 + Math.min(20, G.mult), 150, 2.2);
      if (tier !== wasTier && tier[1]) G.banner = { text: tier[1] + '!', sub: `x${G.mult} combo`, col: hot, t: 0 };
    }
    if (skipped) {
      // a big moment: flash, shake, and mark every planet you flew past (no freeze: the flight keeps its flow)
      G.banner = { text: SKIP_NAMES[Math.min(skipped, 5)], sub: `+${gain}`, col: '#7dffb2', t: 0, big: true };
      G.flash = Math.max(G.flash, 0.35 + 0.15 * skipped); G.shake = Math.max(G.shake, 3 + skipped * 2);
      burst(p.x, p.y, ['#7dffb2', '#d8fff0', '#ffd166', hot], 26 + skipped * 10, 200, 2.6);
      for (const q of G.planets) if (q.id < p.id && q.id > G.maxIdPrev) { G.fx.push({ star: true, x: q.x, y: q.y, t: 0, life: 0.9, col: '#ffd166' }); burst(q.x, q.y, ['#ffd166', '#fff'], 8, 90, 1.8); }
    }
    if (skipped) Sfx.cue('skip', skipped); else Sfx.cue('land', G.mult);
    if (p.zone) G.fx.push({ text: p.zone === 'fast' ? 'SPEED UP' : 'SLOW DOWN', x: p.x, y: p.y + p.r + 30, t: 0, life: 1.1, col: p.zone === 'fast' ? '#ffb13d' : '#7fb6ff' });
    while (G.planets.length < 8 || G.planets[G.planets.length - 1].y > G.camY - VH) addPlanet();
  } else Sfx.cue('back');
  renderItems();
}
// Magnetic hull: near a planet (just outside its catch zone) the rocket gets drawn in
function magnetPull(dt) {
  const m = G.me; m.pull = null;
  let best = null, bk = 0;
  for (const p of G.planets) {
    if (p === m.from || p.dead) continue;
    const d = Math.hypot(p.x - m.x, p.y - m.y), out = d - wellOf(p);
    if (out < 0 || out > magR()) continue;
    const k = 1 - out / magR();
    if (k > bk) { bk = k; best = p; }
  }
  if (!best) return;
  m.pull = best; m.pullK = bk;
  const want = Math.atan2(best.y - m.y, best.x - m.x), cur = Math.atan2(m.vy, m.vx);
  let da = want - cur; da = Math.atan2(Math.sin(da), Math.cos(da));
  const turn = clamp(da, -1, 1) * (1.6 + 0.9 * upg.grav) * bk * dt, sp = Math.hypot(m.vx, m.vy);
  m.vx = Math.cos(cur + turn) * sp; m.vy = Math.sin(cur + turn) * sp;
}
// Tractor beam: bend the flight toward the nearest planet, preferring ones ahead of you.
function steerToPlanet(dt) {
  const m = G.me;
  let best = null, bs = Infinity;
  for (const p of G.planets) {
    if (p === m.from || p.dead) continue;
    const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
    if (d > 380) continue;
    const s = d - (dx * m.vx + dy * m.vy > 0 ? 120 : 0);
    if (s < bs) { bs = s; best = p; }
  }
  m.magTarget = best;
  if (!best) return;
  const want = Math.atan2(best.y - m.y, best.x - m.x), cur = Math.atan2(m.vy, m.vx);
  let da = want - cur;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  const turn = clamp(da, -3.4 * dt, 3.4 * dt), sp = Math.hypot(m.vx, m.vy);
  m.vx = Math.cos(cur + turn) * sp; m.vy = Math.sin(cur + turn) * sp;
}

// The launch: the engine lights on the pad and the rocket climbs into orbit.
const IGNITE_END = 0.55, LIFT_END = 1.55;
function updateIntro(dt) {
  G.introT += dt;
  const t = G.introT, m = G.me, p = G.planets[0];
  if (t < IGNITE_END) {
    m.thrust = smooth(0, IGNITE_END, t) * 0.9;
    if (Math.random() < 0.6) G.fx.push({ smoke: true, x: m.x + rand(-4, 4), y: p.y - p.r - 1, vx: rand(-40, 40), vy: rand(-8, 0), t: 0, life: rand(0.6, 1), size: rand(3, 5) });
  } else {
    if (!G.lifted) { G.lifted = true; Sfx.cue('liftoff'); }
    const u = smooth(IGNITE_END, LIFT_END, t), orbitRad = p.r + 22;
    m.rad = lerp(p.r + 15, orbitRad, u);
    m.a += (speed() / orbitRad) * smooth(IGNITE_END + 0.35, LIFT_END, t) * dt;
    m.ang = m.a + (Math.PI / 2) * smooth(IGNITE_END + 0.3, LIFT_END, t);
    m.thrust = 1.1;
  }
  m.x = p.x + Math.cos(m.a) * m.rad; m.y = p.y + Math.sin(m.a) * m.rad;
  if (t < IGNITE_END) { m.x += rand(-0.4, 0.4); }
  if (t >= LIFT_END) finishIntro();
}

// ---------------------------------------------------------------- drawing
const RS = 1.2;   // rocket drawing scale
function drawRocket(g, x, y, ang, pt, thrust, t, hatch = 0) {
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(RS, RS);
  if (thrust > 0.02) {
    const fl = (5 + 11 * thrust) * (0.88 + 0.12 * Math.sin(t * 55));
    g.fillStyle = '#ff7a1f'; g.beginPath(); g.moveTo(-11.5, -3.4); g.quadraticCurveTo(-11.5 - fl * 0.55, -2.6, -11.5 - fl, 0); g.quadraticCurveTo(-11.5 - fl * 0.55, 2.6, -11.5, 3.4); g.fill();
    g.fillStyle = '#ffe3a1'; g.beginPath(); g.moveTo(-11.5, -1.9); g.quadraticCurveTo(-11.5 - fl * 0.35, -1.4, -11.5 - fl * 0.6, 0); g.quadraticCurveTo(-11.5 - fl * 0.35, 1.4, -11.5, 1.9); g.fill();
  }
  // fins
  g.fillStyle = pt.acc;
  for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(-3, sd * 4.4); g.lineTo(-11, sd * 9); g.lineTo(-11.5, sd * 4.4); g.closePath(); g.fill(); }
  // nozzle
  g.fillStyle = '#4b515d'; g.fillRect(-12.6, -2.8, 2.4, 5.6);
  // body
  const body = new Path2D();
  body.moveTo(-10.5, -4.6); body.lineTo(3, -4.6); body.quadraticCurveTo(10, -4.4, 13.5, 0); body.quadraticCurveTo(10, 4.4, 3, 4.6); body.lineTo(-10.5, 4.6); body.closePath();
  const bg = g.createLinearGradient(0, -4.6, 0, 4.6);
  bg.addColorStop(0, shade(pt.body, 0.25)); bg.addColorStop(0.45, pt.body); bg.addColorStop(1, shade(pt.body, -0.35));
  g.fillStyle = bg; g.fill(body);
  g.save(); g.clip(body);
  g.fillStyle = pt.acc; g.fillRect(6.2, -6, 9, 12); g.fillRect(-8, -6, 1.6, 12);
  drawDecal(g, pt);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-11, 1.8, 26, 3);
  g.restore();
  if (pt.decal === 'bolt') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = hexA(pt.acc, 0.7); g.lineWidth = 0.9; g.stroke(body); g.globalCompositeOperation = 'source-over'; }
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.6; g.stroke(body);
  // porthole (someone's in there); before launch it's an open hatch
  if (hatch) {
    g.fillStyle = '#05070b'; g.beginPath(); g.arc(0.5, 0, 2.7, 0, 7); g.fill();
    g.fillStyle = '#c3cad5'; g.strokeStyle = '#6d7684'; g.lineWidth = 0.6; g.beginPath(); g.ellipse(0.5, -5.6, 2.7, 0.9, 0, 0, 7); g.fill(); g.stroke();
  } else {
    g.fillStyle = '#1a2533'; g.beginPath(); g.arc(0.5, 0, 2.5, 0, 7); g.fill();
    g.strokeStyle = '#9aa5b4'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = 'rgba(190,220,255,.7)'; g.beginPath(); g.arc(-0.3, -0.8, 0.8, 0, 7); g.fill();
  }
  g.restore();
}
// paint-job decals, drawn inside the body's outline
function drawDecal(g, pt) {
  const d = pt.decal;
  if (!d) return;
  if (d === 'stripe') { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(-10.5, -0.8, 17, 1.6); g.fillStyle = pt.acc; g.fillRect(-10.5, -0.35, 17, 0.7); }
  else if (d === 'twin') { g.fillStyle = pt.acc; g.fillRect(-10.5, -2.6, 17, 0.9); g.fillRect(-10.5, 1.7, 17, 0.9); }
  else if (d === 'flames') {
    for (const [c, k] of [['#ff6a2a', 1], ['#ffd166', 0.6]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(6.2, -4.6 * k);
      for (let i = 0; i < 3; i++) { const y0 = -4.6 * k + i * 3.07 * k; g.quadraticCurveTo(1, y0 + 0.5 * k, -4 + i * 1.5, y0 + 1.5 * k); g.quadraticCurveTo(1.5, y0 + 2.2 * k, 6.2, y0 + 3.07 * k); }
      g.closePath(); g.fill();
    }
  } else if (d === 'dots') { g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, r] of [[-7, -2.5, 1.1], [-4, 2.2, 0.9], [3.5, -2.9, 0.9], [-8.5, 1.6, 0.7], [4.2, 2.6, 1]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
  else if (d === 'drips') { g.fillStyle = pt.acc; g.fillRect(-10.5, -4.6, 16.7, 1.4); for (const [x, h] of [[-8, 2.6], [-5, 1.6], [-1.8, 3.2], [2.6, 1.9]]) { g.beginPath(); g.moveTo(x - 0.8, -3.3); g.lineTo(x - 0.8, -3.3 + h); g.arc(x, -3.3 + h, 0.8, Math.PI, 0, true); g.lineTo(x + 0.8, -3.3); g.fill(); } }
  else if (d === 'stars') { g.fillStyle = pt.acc; for (const [x, y, r] of [[-6.5, -2.3, 1.4], [3.8, 2.4, 1.1], [-3, 2.6, 0.8]]) star4(g, x, y, r, 0.4); }
  else if (d === 'bolt') { g.fillStyle = pt.acc; g.beginPath(); g.moveTo(-9, -1.2); g.lineTo(-3.5, -1.8); g.lineTo(-4.6, 0.2); g.lineTo(2.8, -0.6); g.lineTo(-4, 2.2); g.lineTo(-3, 0.6); g.lineTo(-9, 1.2); g.closePath(); g.fill(); }
  else if (d === 'shine') { const sh = g.createLinearGradient(-10, -4.6, 6, 4.6); sh.addColorStop(0.25, 'rgba(255,255,255,0)'); sh.addColorStop(0.42, 'rgba(255,255,255,.95)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(0.62, 'rgba(255,255,255,.6)'); sh.addColorStop(0.68, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(-11, -5, 18, 10); }
}
function star4(g, x, y, r, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.38 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.restore();
}

// ---------------------------------------------------------------- flight trails: every paint job leaves its own
function trailEmit(list, fx, x, y, ang) {
  const bx = -Math.cos(ang), by = -Math.sin(ang), px = -by, py = bx, j = (s) => (Math.random() - 0.5) * s;
  const P = (o) => list.push(Object.assign({ x, y, vx: bx * 20, vy: by * 20, t: 0, life: 0.5, fx }, o));
  switch (fx) {
    case 'ion': P({ life: 0.45, vx: bx * 30, vy: by * 30 }); break;
    case 'spark': for (let i = 0; i < 2; i++) { const k = j(90); P({ life: 0.35, vx: bx * 70 + px * k, vy: by * 70 + py * k, col: Math.random() < 0.5 ? '#5dffb0' : '#d8ffe9' }); } break;
    case 'gold': P({ life: 0.8, x: x + px * j(10), y: y + py * j(10), vx: bx * 8, vy: by * 8, rot: Math.random() * 3 }); break;
    case 'ghost': P({ life: 0.4, vx: 0, vy: 0, ang }); break;
    case 'fire': for (let i = 0; i < 2; i++) P({ life: 0.3 + Math.random() * 0.15, vx: bx * 55 + px * j(40), vy: by * 55 + py * j(40), r: 2.6 + Math.random() * 1.6 }); break;
    case 'snow': P({ life: 0.9, x: x + px * j(9), y: y + py * j(9), vx: bx * 12 + j(16), vy: by * 12 + j(16), rot: Math.random() * 3, spin: j(6) }); break;
    case 'bubbles': P({ life: 0.8, x: x + px * j(8), y: y + py * j(8), vx: bx * 14 + j(10), vy: by * 14 + j(10) - 6, r: 1 + Math.random() * 1.5 }); break;
    case 'goo': P({ life: 0.7, x: x + px * j(5), y: y + py * j(5), vx: bx * 15, vy: by * 15, g: 120, r: 1.4 + Math.random() * 1.6 }); break;
    case 'stars': P({ life: 0.9, x: x + px * j(12), y: y + py * j(12), vx: bx * 10, vy: by * 10, rot: Math.random() * 3, spin: j(8), col: Math.random() < 0.6 ? '#ffd166' : '#ffffff' }); break;
    case 'neon': case 'rainbow': P({ life: 0.55, vx: 0, vy: 0 }); break;
    default: P({ life: 0.5, vx: bx * 10 + j(6), vy: by * 10 + j(6) });   // smoke
  }
}
// dx, dy: an extra drift (the paint previews stand still, so their trails slide away instead)
function trailStep(list, dt, dx = 0, dy = 0) {
  let n = 0;
  for (const s of list) {
    s.t += dt; s.x += (s.vx + dx) * dt; s.y += (s.vy + dy) * dt;
    if (s.g) s.vy += s.g * dt;
    if (s.spin) s.rot += s.spin * dt;
    if (s.t < s.life) list[n++] = s;
  }
  list.length = n;
}
function ghostShape(g, x, y, ang) {
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(RS, RS); g.beginPath();
  g.moveTo(13.5, 0); g.quadraticCurveTo(10, -4.4, 3, -4.6); g.lineTo(-3, -4.6); g.lineTo(-11, -9); g.lineTo(-11.5, -4.6); g.lineTo(-11.5, 4.6); g.lineTo(-11, 9); g.lineTo(-3, 4.6); g.lineTo(3, 4.6); g.quadraticCurveTo(10, 4.4, 13.5, 0);
  g.fill(); g.restore();
}
function trailDraw(g, list, t) {
  // the ribbons are one line through their points, oldest first
  for (const fx of ['neon', 'rainbow']) {
    const pts = list.filter((s) => s.fx === fx);
    if (pts.length < 2) continue;
    g.lineCap = 'round';
    if (fx === 'neon') g.globalCompositeOperation = 'lighter';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = 1 - b.t / b.life;
      const seg = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); };
      if (fx === 'neon') { seg(5 * k + 1, `rgba(255,61,242,${0.35 * k})`); seg(1.3, `rgba(255,225,252,${0.9 * k})`); }
      else seg(4.5 * k + 0.6, `hsla(${(i * 16 + t * 220) % 360},95%,62%,${0.85 * k})`);
    }
    g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt';
  }
  for (const s of list) {
    const k = s.t / s.life, a = 1 - k;
    switch (s.fx) {
      case 'ion':
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.fillStyle = '#5c9dff'; g.beginPath(); g.arc(s.x, s.y, 2.4 * a + 0.5, 0, 7); g.fill();
        g.fillStyle = '#e4f0ff'; g.beginPath(); g.arc(s.x, s.y, 0.9 * a + 0.2, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; break;
      case 'spark': g.globalAlpha = a; g.strokeStyle = s.col; g.lineWidth = 1.1; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.04, s.y - s.vy * 0.04); g.stroke(); break;
      case 'gold': g.globalAlpha = 1; g.fillStyle = k < 0.5 ? '#fff4c2' : '#ffcf4a'; star4(g, s.x, s.y, 2.6 * Math.sin(Math.PI * Math.min(1, k * 1.3)), s.rot); break;
      case 'ghost': g.globalAlpha = 0.28 * a; g.fillStyle = '#9fb0c8'; ghostShape(g, s.x, s.y, s.ang); break;
      case 'fire':
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.9; g.fillStyle = k < 0.3 ? '#fff1a8' : k < 0.6 ? '#ff8a2a' : '#c22a00';
        g.beginPath(); g.arc(s.x, s.y, s.r * (1 - k * 0.7), 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; break;
      case 'snow': {
        g.globalAlpha = a; g.strokeStyle = '#eaf7ff'; g.lineWidth = 0.7; g.beginPath();
        for (let i = 0; i < 3; i++) { const an = s.rot + i * Math.PI / 3, c = Math.cos(an) * 2.3, d = Math.sin(an) * 2.3; g.moveTo(s.x - c, s.y - d); g.lineTo(s.x + c, s.y + d); }
        g.stroke(); break;
      }
      case 'bubbles': g.globalAlpha = a * 0.9; g.strokeStyle = '#ff7ab8'; g.lineWidth = 0.8; g.beginPath(); g.arc(s.x, s.y, s.r + k * 2.5, 0, 7); g.stroke();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x - (s.r + k * 2.5) * 0.4, s.y - (s.r + k * 2.5) * 0.4, 0.5, 0, 7); g.fill(); break;
      case 'goo': g.globalAlpha = a * 0.9; g.fillStyle = '#86ff4a'; g.beginPath(); g.arc(s.x, s.y, s.r * (1 - k * 0.4), 0, 7); g.fill();
        g.fillStyle = '#3fae1c'; g.beginPath(); g.arc(s.x + 0.3, s.y + 0.4, s.r * 0.45 * (1 - k * 0.4), 0, 7); g.fill(); break;
      case 'stars': g.globalAlpha = a; g.fillStyle = s.col; star4(g, s.x, s.y, 2.6 * (1 - k * 0.5), s.rot); break;
      case 'neon': case 'rainbow': break;
      default: g.globalAlpha = 1; g.fillStyle = `rgba(200,205,215,${0.35 * a})`; g.beginPath(); g.arc(s.x, s.y, 1.5 + k * 4, 0, 7); g.fill();
    }
  }
  g.globalAlpha = 1;
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// launch pad under the rocket on the home planet
function drawPad(g, p) {
  g.save(); g.translate(p.x, p.y - p.r);
  g.fillStyle = '#3d434e'; g.fillRect(-11, -1.6, 22, 2.4);
  g.strokeStyle = '#6d7684'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(9, 0); g.lineTo(9, -27); g.moveTo(13, 0); g.lineTo(13, -27); g.stroke();
  g.lineWidth = 0.6;
  for (let y = 0; y > -26; y -= 4.5) { g.beginPath(); g.moveTo(9, y); g.lineTo(13, y - 4.5); g.moveTo(13, y); g.lineTo(9, y - 4.5); g.stroke(); }
  g.fillStyle = '#ff4a3d'; g.beginPath(); g.arc(11, -28, 1, 0, 7); g.fill();
  g.restore();
}
function drawPlanet(g, p, t, onIt, px) {
  let x = p.x, y = p.y;
  const R = p.r;
  if (p.kind === 'unstable' && p.fuse > 0) { const k = p.fuse / 2.2; x += rand(-1, 1) * k * 2.5; y += rand(-1, 1) * k * 2.5; }
  // gravity well: a thin dashed circle
  g.strokeStyle = p.col; g.globalAlpha = onIt ? 0.42 : 0.22; g.lineWidth = 1; g.setLineDash([3, 6]);
  g.beginPath(); g.arc(x, y, wellOf(p), t * 0.15, t * 0.15 + Math.PI * 2); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  const ringCols = p.type === 'ice' ? ['#d8efff', '#9ec7e4'] : ['#e9cfa4', '#b98a5c'];
  if (p.ring) drawRing(g, x, y, R, p.ring, ringCols, true);
  // atmosphere haze
  const atmo = PTYPES[p.type].atmo;
  if (atmo) {
    const h = g.createRadialGradient(x, y, R * 0.92, x, y, R * 1.18);
    h.addColorStop(0, hexA(atmo, 0.35)); h.addColorStop(1, hexA(atmo, 0));
    g.fillStyle = h; g.beginPath(); g.arc(x, y, R * 1.18, 0, 7); g.fill();
  }
  // surface (rotating), then fixed sunlight from the top left
  const sp = planetSprite(p, px);
  g.save(); g.translate(x, y); g.rotate(p.rot); g.imageSmoothingQuality = 'high'; g.drawImage(sp.c, -sp.s / 2, -sp.s / 2, sp.s, sp.s); g.restore();
  const sh = g.createRadialGradient(x - R * 0.45, y - R * 0.5, R * 0.1, x - R * 0.15, y - R * 0.15, R * 1.3);
  sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(0.42, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.78)');
  g.fillStyle = sh; g.beginPath(); g.arc(x, y, R + 0.3, 0, 7); g.fill();
  if (p.type === 'lava') {
    const k = Math.min(1, p.fuse / 2.2);
    if (k > 0) {
      g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,90,30,${0.15 + k * 0.45 * (0.7 + 0.3 * Math.sin(t * 20))})`;
      g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, R + 6, 0, 7); g.stroke();
    g.strokeStyle = '#ff6a2a'; g.beginPath(); g.arc(x, y, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); g.stroke();
  }
  if (atmo) { g.strokeStyle = hexA(atmo, 0.55); g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, R + 0.4, Math.PI * 0.9, Math.PI * 1.75); g.stroke(); }
  if (p.ring) drawRing(g, x, y, R, p.ring, ringCols, false);
  if (p.zone) {
    // speed planets: chevrons racing (or crawling) round the catch zone
    const fast = p.zone === 'fast', col = fast ? '#ffb13d' : '#7fb6ff', n = fast ? 7 : 5, wr = wellOf(p) - 3, rot = t * (fast ? 2.4 : -0.45);
    g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = rot + i * Math.PI * 2 / n, cx = x + Math.cos(a) * wr, cy = y + Math.sin(a) * wr, dir = a + (fast ? Math.PI / 2 : -Math.PI / 2);
      g.globalAlpha = 0.75;
      for (const off of [0, 5]) { const bx = cx - Math.cos(dir) * off, by = cy - Math.sin(dir) * off; g.beginPath(); g.moveTo(bx + Math.cos(dir + 2.4) * 4, by + Math.sin(dir + 2.4) * 4); g.lineTo(bx, by); g.lineTo(bx + Math.cos(dir - 2.4) * 4, by + Math.sin(dir - 2.4) * 4); g.stroke(); }
    }
    g.globalAlpha = 1; g.lineCap = 'butt';
    if (!p.visited) { g.font = '800 9px "Londrina Solid", sans-serif'; g.textAlign = 'center'; g.fillStyle = col; g.fillText(fast ? 'FAST' : 'SLOW', x, y + wr + 13); }
  }
  if (p.kind === 'moving') {
    g.strokeStyle = p.col; g.globalAlpha = 0.55; g.lineWidth = 1.4; g.lineJoin = 'round';
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(x + sd * (R + 11), y - 4.5); g.lineTo(x + sd * (R + 16), y); g.lineTo(x + sd * (R + 11), y + 4.5); g.stroke(); }
    g.globalAlpha = 1;
  }
}
function drawRing(g, x, y, R, ring, cols, back) {
  g.save(); g.translate(x, y); g.rotate(ring.tilt);
  const a0 = back ? Math.PI : 0, a1 = back ? Math.PI * 2 : Math.PI;
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = cols[i % 2]; g.globalAlpha = back ? 0.55 : 0.85; g.lineWidth = 1.6 - i * 0.3;
    g.beginPath(); g.ellipse(0, 0, R * (ring.w + i * 0.12), R * (0.34 + i * 0.03), 0, a0, a1); g.stroke();
  }
  g.restore(); g.globalAlpha = 1;
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function crystal(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = '#6fe3ff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.62, -s * 0.2); g.lineTo(0, s); g.lineTo(-s * 0.62, -s * 0.2); g.closePath(); g.fill();
  g.fillStyle = '#c9f7ff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.62, -s * 0.2); g.lineTo(0, -s * 0.05); g.closePath(); g.fill();
  g.fillStyle = '#2aa9cf'; g.beginPath(); g.moveTo(0, s); g.lineTo(-s * 0.62, -s * 0.2); g.lineTo(0, -s * 0.05); g.closePath(); g.fill();
  g.restore();
}

// background: deep space with a faint nebula, painted once per screen size
function background() {
  if (!bgTile) {
    bgTile = document.createElement('canvas'); bgTile.width = cv.width; bgTile.height = cv.height * 2;
    const g = bgTile.getContext('2d'), w = bgTile.width, h = bgTile.height, r = rng(42);
    g.fillStyle = '#04060c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      const x = r() * w, y = r() * h, rad = (0.35 + r() * 0.5) * w, col = ['#1b2a5a', '#3a1f4f', '#123a46'][i % 3];
      for (const yy of [y, y - h, y + h]) { const gr = g.createRadialGradient(x, yy, 0, x, yy, rad); gr.addColorStop(0, hexA(col, 0.45)); gr.addColorStop(1, hexA(col, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    }
  }
  const camY = G ? G.camY : 0, h = bgTile.height;
  const off = (((-camY * 0.05 * scale * dpr) % h) + h) % h;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgTile, 0, off - h); ctx.drawImage(bgTile, 0, off);
}

// world → screen: the camera follows camY; during the launch it zooms in on the pad
function worldTransform() {
  const z = G.zoom, p0 = G.planets[0] || { x: WW / 2, y: 0, r: HOME_R };
  const k = clamp((z - 1) / 1, 0, 1);
  const cx = lerp(WW / 2, p0.x, k), cy = lerp(G.camY + VH / 2, p0.y - p0.r - 8 + VH * 0.05, k);
  const s = scale * z * dpr;
  ctx.setTransform(s, 0, 0, s, (offX + (WW / 2) * scale) * dpr - cx * s, (H / 2) * dpr - cy * s);
  return z;
}

function draw() {
  background();
  if (!G) return;
  const now = performance.now() / 1000, t = G.t, m = G.me;
  // stars
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const s of stars) {
    const y = ((s.y - G.camY * s.z * 0.6) % 2000 + 2000) % 2000;
    if (y > H) continue;
    ctx.fillStyle = `rgba(225,232,255,${s.z * (0.75 + 0.25 * Math.sin(now * 1.5 + s.tw))})`;
    const px = Math.round(s.x * W * dpr) / dpr, py = Math.round(y * dpr) / dpr, sz = s.s > 1 ? 2 : 1;   // whole device pixels: sharp
    ctx.fillRect(px, py, sz, sz);
  }
  ctx.save();
  const z = worldTransform();
  if (G.shake > 0.3) ctx.translate(rand(-G.shake, G.shake) * 0.5, rand(-G.shake, G.shake) * 0.5);
  const px = scale * dpr * (z > 1.05 ? 2 : 1);
  for (const p of G.planets) if (!p.dead) drawPlanet(ctx, p, t, p === m.p && m.mode === 'orbit', p.kind === 'home' ? scale * dpr * 2 : px);
  if (G.planets[0] && G.planets[0].kind === 'home') drawPad(ctx, G.planets[0]);
  // crystals
  if (state !== 'title') for (const g of G.gems) if (!g.got) crystal(ctx, g.x, g.y + Math.sin(t * 3 + g.ph) * 2.5, 7, Math.sin(t * 1.5 + g.ph) * 0.25);
  // space rocks
  for (const r of G.rocks) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a);
    ctx.beginPath(); r.pts.forEach((k, i) => { const a = i / r.pts.length * Math.PI * 2; ctx.lineTo(Math.cos(a) * r.r * k, Math.sin(a) * r.r * k); }); ctx.closePath();
    ctx.fillStyle = '#6f737c'; ctx.fill(); ctx.strokeStyle = '#3b3e45'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#585c65'; ctx.beginPath(); ctx.arc(r.r * 0.3, r.r * 0.25, r.r * 0.22, 0, 7); ctx.arc(-r.r * 0.35, -r.r * 0.2, r.r * 0.14, 0, 7); ctx.fill();
    ctx.restore();
  }
  // tractor beam
  if (state === 'play' && m.magnet) {
    ctx.strokeStyle = 'rgba(255,90,110,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(m.x, m.y, 15 + Math.sin(now * 6), 0, 7); ctx.stroke();
  }
  // the paint job's trail, then the combo's coloured puffs
  trailDraw(ctx, m.fx, t);
  for (const s of m.trail) {
    if (s.col) { const k = s.t / 0.75; ctx.globalAlpha = 0.5 * (1 - k); ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(s.x, s.y, (2.6 + Math.min(G.mult, 15) * 0.12) * (1 - k * 0.6), 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    else { const k = s.t / 0.5; ctx.fillStyle = `rgba(200,205,215,${0.35 * (1 - k)})`; ctx.beginPath(); ctx.arc(s.x, s.y, 1.5 + k * 4, 0, 7); ctx.fill(); }
  }
  // a planet pulling you in (Tractor beam or Magnetic hull) holds out a little magnet, and puts it away once you land
  const puller = state === 'play' && m.mode === 'fly' ? (m.magnet && m.magTarget) || m.pull : null, mg = G.mag;
  if (puller && (!mg || mg.p !== puller)) G.mag = { p: puller, k: 0, t };
  if (G.mag) {
    const g = G.mag, want = puller ? (m.magnet ? 1 : Math.min(1, m.pullK * 2.6)) : 0, d = Math.max(0, t - g.t) * 9; g.t = t;
    g.k += clamp(want - g.k, -d, d);
    if (puller) g.a = Math.atan2(m.y - g.p.y, m.x - g.p.x);
    if (g.k > 0.02 && !g.p.dead) drawMagnet(ctx, g.p, g.a, g.k * g.k * (3 - 2 * g.k)); else if (!puller) G.mag = null;
  }
  // the rocket
  if (state !== 'dead') {
    drawRocket(ctx, m.x, m.y, m.ang, paint, m.thrust, t);
    if (m.shield && !m.freeShield) { ctx.strokeStyle = 'rgba(95,208,255,.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(m.x, m.y, 18, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(95,208,255,.08)'; ctx.fill(); }
    if (m.o2Show > 0.02) drawO2(m, now);
  }
  // effects
  for (const f of G.fx) {
    const k = f.t / f.life;
    if (f.text) {
      ctx.globalAlpha = 1 - k * k; ctx.font = `800 ${f.huge ? 22 : f.big ? 16 : 14}px "Londrina Solid", sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(f.text, f.x + 0.8, f.y - k * 24 + 0.8); ctx.fillStyle = T.tint(f.col); ctx.fillText(f.text, f.x, f.y - k * 24);
    } else if (f.ring) {
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.col || '#ffd08a'; ctx.lineWidth = f.w || 2; ctx.beginPath(); ctx.arc(f.x, f.y, 8 + k * (f.grow || 40), 0, 7); ctx.stroke();
    } else if (f.star) {
      ctx.globalAlpha = 1 - k; ctx.fillStyle = f.col; ctx.save(); ctx.translate(f.x, f.y - k * 20); ctx.rotate(k * 3); const s = 7 + 5 * Math.sin(k * Math.PI);
      ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? s * 0.45 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.restore();
    } else if (f.smoke) {
      ctx.globalAlpha = 0.5 * (1 - k); ctx.fillStyle = '#c9ccd3'; ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1 + k * 1.5), 0, 7); ctx.fill();
    } else { ctx.globalAlpha = 1 - k * k; ctx.fillStyle = f.col; ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
// Oxygen countdown: a ring around the rocket that empties while you fly between planets.
function drawO2(m, now) {
  const max = o2Max(), k = clamp(m.o2 / max, 0, 1.6), low = k < 0.3;
  const col = k > 0.55 ? '#5fe3ff' : k > 0.3 ? '#ffc24a' : '#ff4a4a';
  const R = 23, a0 = -Math.PI / 2;
  ctx.globalAlpha = m.o2Show * (low ? 0.65 + 0.35 * Math.sin(now * 18) : 1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(m.x, m.y, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(m.x, m.y, R, a0, a0 + Math.PI * 2 * Math.min(1, k)); ctx.stroke();
  if (k > 1) { ctx.strokeStyle = '#7dffb2'; ctx.beginPath(); ctx.arc(m.x, m.y, R + 3.5, a0, a0 + Math.PI * 2 * (k - 1) / 0.6); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}

// ---------------------------------------------------------------- HUD and screens
function txt(s, x, y, size, col, weight = 800, align = 'center') {
  ctx.font = `${weight} ${size}px "Londrina Solid", sans-serif`; ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(s, x + 1, y + 1.5);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function panel(x, y, w, h, r = 18) {
  ctx.fillStyle = 'rgba(10,14,24,.92)'; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
}
function hud(dt) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const top = 18 + safeTop(), now = performance.now() / 1000;
  scorePop = Math.max(0, scorePop - dt * 4);
  if (state === 'play') {
    ctx.save(); ctx.translate(W / 2, top + 30); ctx.scale(1 + scorePop * 0.25, 1 + scorePop * 0.25); txt(G.score, 0, 12, 42, '#fff'); ctx.restore();
    // combo badge: grows hotter with the multiplier; once it starts cooling, the ring around it drains for each combo about to go
    const bx = W / 2, by = top + 92, tier = tierOf(G.mult), col = G.mult >= 15 ? `hsl(${(now * 160) % 360},100%,70%)` : tier[2];
    // its sparks go behind it, so the number stays readable
    for (const f of G.hudFx) { f.t += dt; f.y += f.vy * dt; const k = f.t / f.life; ctx.globalAlpha = (1 - k) * 0.9; ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, f.s * (1 - k * 0.5), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; G.hudFx = G.hudFx.filter((f) => f.t < f.life);
    if (G.mult > 1) {
      const R = 22 + Math.min(10, G.mult * 0.6), pop = 1 + G.comboPop * 0.45, wob = G.mult >= 6 ? Math.sin(now * 13) * 0.06 : 0;
      ctx.save(); ctx.translate(bx, by); ctx.scale(pop, pop); ctx.rotate(wob);
      if (G.mult >= 3) {
        // flames licking up around the badge
        if (Math.random() < 0.5 + Math.min(0.5, G.mult / 20)) G.hudFx.push({ x: bx + rand(-R, R) * 0.8, y: by + rand(-R, R) * 0.5, vy: -rand(30, 70), t: 0, life: rand(0.4, 0.8), col, s: rand(2, 4.5) });
        ctx.shadowColor = col; ctx.shadowBlur = 12 + Math.min(18, G.mult);
      }
      ctx.fillStyle = T.ink; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
      const ring = cooling() ? 1 - G.coolT / COOL(G.mult) : 0;
      if (ring > 0) { ctx.strokeStyle = '#ff7a3d'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring); ctx.stroke(); ctx.lineCap = 'butt'; }
      txt('x' + G.mult, 0, R * 0.32, Math.round(R * 0.95), '#fff');
      ctx.restore();
      if (tier[1]) txt(tier[1], bx, by + R * pop + 20, 12, col, 800);
    }
    // the big banner: skips and new heat levels
    if (G.banner) {
      const b = G.banner, k = b.t / 1.5, inK = Math.min(1, b.t / 0.18), sc = (b.big ? 1.15 : 1) * (0.6 + 0.4 * (1 - Math.pow(1 - inK, 3))) + (inK < 1 ? 0 : 0.04 * Math.sin(b.t * 20) * (1 - k));
      ctx.save(); ctx.translate(W / 2, H * 0.36 - k * 30); ctx.scale(sc, sc); ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      ctx.shadowColor = b.col; ctx.shadowBlur = 24; txt(b.text, 0, 0, 38, b.col); ctx.shadowBlur = 0;
      txt(b.sub, 0, 30, 20, '#fff');
      ctx.restore(); ctx.globalAlpha = 1;
    }
    if (G.crystals) { crystal(ctx, W - 58, top + 20, 8, 0); txt(G.crystals, W - 44, top + 26, 18, '#fff', 800, 'left'); }
  }
  if (state === 'title') {
    T.title();
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 3.5); txt('TAP TO LAUNCH', W / 2, H * 0.82, 20, '#fff'); ctx.globalAlpha = 1;
    txt(`best ${best}`, W / 2, H * 0.82 + 26, 14, '#8d97b3', 600);
    placeShop(H * 0.82 - 88, 1);
  }
  if (state === 'intro' && G.introT > 0.25 && G.introT < LIFT_END) { ctx.globalAlpha = 0.5; txt('tap to skip', W / 2, H - 30 - safeBottom(), 12, '#c9d2e6', 600); ctx.globalAlpha = 1; }
  let adRect = null;
  if (state === 'dead' && deadT > 0.4) {
    const k = Math.min(1, (deadT - 0.4) / 0.3), ease = 1 - Math.pow(1 - k, 3);
    ctx.fillStyle = `rgba(3,5,10,${0.68 * ease})`; ctx.fillRect(0, 0, W, H);
    // the TV up top: the ad plays on its screen (AdMob's 320x100 banner)
    const sw = Math.min(320, W - 40), sh = 100, tvW = sw + 24, tvH = sh + 46, tvBase = safeTop() + 50;
    const tk = clamp((deadT - 0.45) / 0.55, 0, 1), drop = tk < 1 ? 1 + 2.2 * Math.pow(tk - 1, 3) + 1.2 * Math.pow(tk - 1, 2) : 1;
    const tvX = W / 2 - tvW / 2, tvY = tvBase - (1 - drop) * (tvBase + tvH + 40);
    const scr = { x: tvX + 12, y: tvY + 12, w: sw, h: sh };
    drawTV(tvX, tvY, tvW, tvH, scr, now, tk);
    if (tk >= 1 && !menu) adRect = scr;
    // the results card
    const pw = Math.min(340, W - 32), ph = 206, px = W / 2 - pw / 2, py = tvBase + tvH + 20 + (1 - ease) * 30;
    ctx.globalAlpha = ease; panel(px, py, pw, ph, 22);
    txt(G.why.toUpperCase(), W / 2, py + 30, 12, '#ff8a6a', 800);
    // the score counts up
    const ck = clamp((deadT - 0.6) / 1.1, 0, 1), shown = Math.round(G.score * (1 - Math.pow(1 - ck, 3)));
    if (ck < 1 && ck > 0 && Math.floor(shown / 3) !== Math.floor((G.lastShown || 0) / 3)) Sfx.play('tick', ck);
    G.lastShown = shown;
    const sp = ck >= 1 ? 1 + 0.1 * Math.max(0, 1 - (deadT - 1.7) * 4) : 1;
    ctx.save(); ctx.translate(W / 2, py + 86); ctx.scale(sp, sp); txt(shown, 0, 0, 60, '#fff'); ctx.restore();
    // one row of stats with thin dividers
    const stats = [['PLANETS', G.maxId, '#e6ecf8'], ['TOP COMBO', 'x' + G.bestMult, tierOf(G.bestMult)[2]], ['BIGGEST SKIP', G.bestSkip || '-', '#7dffb2']];
    const cw = (pw - 24) / 3, sy = py + 112;
    stats.forEach(([lab, val, col], i) => {
      const cx = px + 12 + cw * (i + 0.5), sk = clamp((deadT - 0.9 - i * 0.1) / 0.3, 0, 1);
      ctx.globalAlpha = ease * sk;
      txt(String(val), cx, sy + 22 + (1 - sk) * 8, 22, col, 800);
      txt(lab, cx, sy + 42 + (1 - sk) * 8, 10, '#7f89a6', 800);
      if (i) { ctx.globalAlpha = ease * sk * 0.12; ctx.fillStyle = '#fff'; ctx.fillRect(px + 12 + cw * i, sy + 4, 1, 40); }
    });
    ctx.globalAlpha = ease;
    // footer: crystals earned, and your best
    ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(px + 20, py + ph - 46, pw - 40, 1);
    const fy = py + ph - 19;
    crystal(ctx, px + 30, fy - 5, 7, 0); txt(`+${G.crystals}`, px + 44, fy, 15, '#e6ecf8', 800, 'left');
    // what the Crystal scoop skill added pops in beside what you picked up yourself
    const bk = G.bonus ? clamp((deadT - 0.9) / 0.3, 0, 1) : 0;
    if (bk) {
      ctx.font = '800 15px "Londrina Solid", sans-serif';
      const bx = px + 52 + ctx.measureText(`+${G.crystals}`).width, s = 1 + 0.35 * Math.sin(bk * Math.PI);
      ctx.save(); ctx.globalAlpha = ease * bk; ctx.translate(bx, fy); ctx.scale(s, s); txt(`+${G.bonus} from skill`, 0, 0, 15, '#ffd166', 800, 'left'); ctx.restore();
    }
    if (G.newBest) {
      const nb = 1 + 0.05 * Math.sin(now * 8);
      ctx.save(); ctx.translate(px + pw - 26, fy - 5); ctx.scale(nb, nb); ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 12; txt('★ NEW BEST', 0, 5, 15, '#ffd166', 800, 'right'); ctx.restore();
      if (!G.confetti && deadT > 1.75) { G.confetti = true; for (let i = 0; i < 70; i++) G.hudFx.push({ x: W / 2 + rand(-40, 40), y: py + 86, vx: rand(-220, 220), vy: rand(-380, -120), t: 0, life: rand(1.2, 2.2), col: ['#ffd166', '#ff6ad5', '#7dfcff', '#7dffb2', '#ff8a3d'][i % 5], s: rand(2.5, 4.5), g: 1 }); Sfx.cue('best'); }
    } else txt(`BEST ${best}`, px + pw - 26, fy, 13, '#8d97b3', 800, 'right');
    ctx.globalAlpha = 1;
    for (const f of G.hudFx) { if (!f.g) continue; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 520 * dt; f.vx *= 1 - dt; const q = f.t / f.life; ctx.globalAlpha = 1 - q; ctx.fillStyle = f.col; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.t * 8 + f.s); ctx.fillRect(-f.s, -f.s * 0.5, f.s * 2, f.s); ctx.restore(); }
    ctx.globalAlpha = 1; G.hudFx = G.hudFx.filter((f) => f.g && f.t < f.life);
    placeShop(py + ph + 14, ease);
    const offer = G.offer && window.Ads && (Ads.reward.ready || Ads.reward.busy) && !menu && deadT > 0.9;
    // the ad can become ready late: the button fades in and the line under it slides down to make room
    G.offerK = clamp((G.offerK || 0) + (offer ? dt : -dt) / 0.25, 0, 1);
    const ok = smooth(0, 1, G.offerK);
    placeCont(offer ? py + ph + 78 : null, ok);
    if (deadT > 0.7) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 4);
      txt('TAP TO FLY AGAIN', W / 2, py + ph + 108 + 62 * ok, 19, '#fff');
      ctx.globalAlpha = 1;
    }
  }
  if (state !== 'dead') placeCont(null);
  if (window.Ads) { if (adRect && !(Ads.reward && Ads.reward.busy)) Ads.show(adRect); else Ads.hide(); }
}
// A little retro TV: antennas, a glowing bezel, knobs and a status strip. The ad sits over its screen.
function drawTV(x, y, w, h, scr, now, tk) {
  const glow = '#7dfcff', mode = window.Ads ? Ads.mode : 'house';
  ctx.save();
  // antennas
  ctx.strokeStyle = '#8b93b0'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  const ax = x + w / 2, wob = Math.sin(now * 2.2) * 0.04 + (1 - tk) * Math.sin(now * 30) * 0.12;
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * (0.62 + wob * s), tx = ax + Math.cos(a) * 44, ty = y + 2 + Math.sin(a) * 44;
    ctx.beginPath(); ctx.moveTo(ax, y + 2); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = s < 0 ? '#ff6ad5' : glow; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(tx, ty, 3.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  }
  ctx.fillStyle = '#2a3150'; ctx.beginPath(); ctx.ellipse(ax, y + 1, 14, 7, 0, Math.PI, 0); ctx.fill();
  // feet
  ctx.fillStyle = '#1c2238';
  for (const fx of [x + 30, x + w - 46]) { ctx.beginPath(); ctx.moveTo(fx, y + h - 2); ctx.lineTo(fx + 16, y + h - 2); ctx.lineTo(fx + 12, y + h + 7); ctx.lineTo(fx + 4, y + h + 7); ctx.fill(); }
  // body
  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, '#2b3355'); body.addColorStop(1, '#151a2e');
  ctx.shadowColor = hexA(glow, 0.45); ctx.shadowBlur = 22;
  ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 16) : ctx.rect(x, y, w, h); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = hexA(glow, 0.55); ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 13) : ctx.rect(x + 4, y + 4, w - 8, h - 8); ctx.stroke();
  // the screen: dark glass; a tip card or the ad covers it
  ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(scr.x, scr.y, scr.w, scr.h, 6) : ctx.rect(scr.x, scr.y, scr.w, scr.h); ctx.clip();
  ctx.fillStyle = '#05070d'; ctx.fillRect(scr.x, scr.y, scr.w, scr.h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(scr.x - 1, scr.y - 1, scr.w + 2, scr.h + 2, 7) : ctx.rect(scr.x - 1, scr.y - 1, scr.w + 2, scr.h + 2); ctx.stroke();
  // the strip under the screen: brand, an on-air light, what's showing, and two knobs
  const sy = scr.y + scr.h + 17;
  txt('ORBIT·TV', x + 16, sy + 4, 10, '#8b93b0', 800, 'left');
  const led = '#7dffb2';
  ctx.fillStyle = led; ctx.shadowColor = led; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(x + 80, sy, 3, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  txt(mode === 'ad' ? 'SPONSORED' : 'TIP', x + 90, sy + 4, 9, '#6a7392', 800, 'left');
  for (const [i, kx] of [[0, x + w - 44], [1, x + w - 22]]) {
    ctx.fillStyle = '#0d1120'; ctx.beginPath(); ctx.arc(kx, sy, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = hexA(glow, 0.4); ctx.lineWidth = 1; ctx.stroke();
    const ka = i ? 0.8 : -0.6;
    ctx.strokeStyle = '#c9d2e6'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(kx, sy); ctx.lineTo(kx + Math.cos(ka - Math.PI / 2) * 5, sy + Math.sin(ka - Math.PI / 2) * 5); ctx.stroke();
  }
  ctx.restore();
}
const satEl = document.createElement('div');
satEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden';
const sabEl = document.createElement('div');
sabEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden';
document.body.append(satEl, sabEl);
const safeTop = () => satEl.offsetHeight, safeBottom = () => sabEl.offsetHeight;

// ---------------------------------------------------------------- power-up buttons (bottom right)
const itemsEl = document.getElementById('items'), dock = document.getElementById('dock'), shopBtn = document.getElementById('shopBtn'), achBtn = document.getElementById('achBtn');
function renderItems() {
  const show = state === 'play';
  itemsEl.hidden = !show;
  if (!show) return;
  const html = Object.entries(ITEMS).filter(([id]) => inv[id] > 0 || isActive(id)).map(([id, it]) => {
    const on = isActive(id), ok = inv[id] > 0 && canUse(id);
    return `<button class="item${on ? ' on' : ''}${ok ? '' : ' off'}" data-item="${id}" style="--c:${it.col}" aria-label="${it.name}">
      <svg viewBox="0 0 24 24">${it.svg}</svg>${inv[id] > 0 ? `<b>${inv[id]}</b>` : ''}</button>`;
  }).join('');
  if (itemsEl.dataset.html !== html) { itemsEl.innerHTML = html; itemsEl.dataset.html = html; }
}
function isActive(id) {
  const m = G.me;
  return (id === 'boost' && m.boostT > 0) || (id === 'magnet' && m.magnet) || (id === 'shield' && m.shield) || (id === 'warp' && G.slowT > 0) || (id === 'o2' && m.o2 > o2Max() + 0.05);
}
itemsEl.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-item]');
  e.preventDefault(); e.stopPropagation();
  if (b) useItem(b.dataset.item);
});
// The Skills and Achievements buttons sit in the middle of the title and game-over screens.
function placeShop(y, a) {
  dock.style.top = Math.round(y) + 'px'; dock.style.opacity = a; dock.style.pointerEvents = a > 0.6 ? '' : 'none';
}
const contBtn = document.getElementById('contBtn');
function placeCont(y, a = 1) {
  if (y == null) { if (!contBtn.hidden) contBtn.hidden = true; return; }
  contBtn.hidden = false; contBtn.style.top = Math.round(y) + 'px'; contBtn.style.opacity = a;
  contBtn.style.pointerEvents = a > 0.6 ? '' : 'none';
  contBtn.classList.toggle('busy', Ads.reward.busy);
}
contBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
contBtn.onclick = (e) => {
  e.stopPropagation();
  if (state !== 'dead' || !G.offer || Ads.reward.busy) return;
  Sfx.cue('click'); Arcade.track('orbit_continue_ad', { score: G.score, planets: G.maxId });
  Ads.hide(); Arcade.hush(true);
  Ads.reward.show((ok) => {
    Arcade.hush(false);
    if (ok) { revive(); return; }
    Arcade.track('orbit_continue_ad_closed', { score: G.score });
    Arcade.toast('<span class="tt-txt"><i>NO CONTINUE</i><b>Watch the whole ad to keep flying</b></span>', '#ff8a6a');
    Ads.reward.prepare();   // the next ad, if there is one, keeps the offer open
  });
};
function showButtons() {
  dock.hidden = !(state === 'title' || state === 'dead');
  if (state === 'dead') dock.style.opacity = 0;
  shopBtn.querySelector('b').textContent = wallet;
  const nc = toClaim().length;
  achBtn.querySelector("b").textContent = nc ? `Claim ${nc}` : `${achCount()}/${ACH.length}`;
  achBtn.classList.toggle('glow', nc > 0);
  renderItems();
}
// every sheet pauses the game while it's open
function takeSheet(sh) { menu = sh; const c = sh.close; sh.close = (i) => { if (menu === sh) menu = null; c(i); showButtons(); }; return sh; }

// ---------------------------------------------------------------- skill tree (and paint jobs)
let skSel = null, skTab = 'skills';
const LOCK_SVG = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const RESET_SVG = '<svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4 3.5v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24" class="ck"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ROCKET_SVG = '<path d="M12 2.5c3 2.2 4.2 5.6 4.2 9.2V16H7.8v-4.3c0-3.6 1.2-7 4.2-9.2z" fill="currentColor"/><path d="M7.8 12.5L5 16.5h2.8M16.2 12.5L19 16.5h-2.8" fill="currentColor"/><circle cx="12" cy="9.5" r="1.8" fill="#0d1222"/><path d="M10 18l2 3.5 2-3.5" fill="#ff9a3d"/>';
function openShop(from) {
  if (!skSel || !NODE[skSel]) skSel = (TREE.filter((n) => !has(n.id) && nodeOpen(n.id)).sort((x, y) => x.cost - y.cost)[0] || TREE[0]).id;
  Arcade.track('orbit_shop_open', { from: from || state, wallet });
  const tree = () => {
    const cells = TREE.map((n) => {
      const sk = SKILLS[n.k], own = has(n.id), op = nodeOpen(n.id);
      const st = own ? 'own' : !op ? 'locked' : wallet >= n.cost ? 'ready' : 'open';
      return `<button class="hx ${st}${skSel === n.id ? ' sel' : ''}" data-n="${n.id}" style="--x:${n.x};--r:${n.row};--c:${sk.col}" aria-label="${n.name}">
        <span class="hx-in"><svg viewBox="0 0 24 24">${sk.svg}</svg><em>${own ? CHECK_SVG : `<i class="cr"></i>${n.cost}`}</em></span></button>`;
    }).join('');
    return `<div class="hx-wrap">${cells}</div>`;
  };
  const detail = () => {
    const n = NODE[skSel], sk = SKILLS[n.k], own = has(n.id), op = nodeOpen(n.id), l = upg[n.k];
    const btn = own ? '<div class="sk-maxed">LEARNED</div>'
      : !op ? `<div class="sk-lock">${LOCK_SVG}Locked</div>`
      : `<button class="sk-buy${wallet >= n.cost ? '' : ' no'}" data-buy="${n.id}"><span>LEARN</span><b><i class="cr"></i>${n.cost}</b></button>`;
    return `<div class="sk-detail" style="--c:${sk.col}"><span class="sk-ic big"><svg viewBox="0 0 24 24">${sk.svg}</svg></span>
      <div class="sk-dt"><b>${n.name}${n.copies > 1 ? `<small>${TREE.filter((m) => m.k === n.k && has(m.id)).length}/${n.copies}</small>` : ''}</b><span>${sk.desc}</span>
        <span class="sk-next">${own ? sk.what(l) : (l ? '→ ' : '') + sk.what(l + 1)}</span></div>${btn}</div>`;
  };
  const skillsPane = () => {
    const sp = spent(), canReset = sp > 0 && wallet + sp >= RESET_FEE;
    return `<div class="tr-head"><span>${owned.size} / ${TREE.length} learned</span>${sp ? `<button class="sk-rbtn${canReset ? '' : ' no'}" id="skReset">${RESET_SVG}<span>Reset</span></button>` : ''}</div>
      <div class="sk-tree2">${tree()}</div>
      <div class="sk-dock">${detail()}</div>`;
  };
  const paintPane = () => `<div class="sh-paints">${PAINTS.map((pt) => {
    const own = paints.includes(pt.id), on = pt.id === paint.id;
    return `<button class="sh-paint${on ? ' on' : ''}${own ? '' : wallet >= pt.price ? ' afford' : ' short'}" data-paint="${pt.id}"><canvas width="420" height="210"></canvas><b>${pt.name}</b><em style="--c:${pt.acc}">${pt.trail}</em>
      <span>${on ? 'Flying' : own ? 'Tap to use' : `<i class="cr"></i>${pt.price}`}</span></button>`;
  }).join('')}</div>`;
  const body = () => `<div class="sk-top"><div class="sk-wallet"><i class="cr"></i><b>${wallet}</b><span>crystals</span></div>
      <div class="sk-tabs"><button data-tab="skills" class="${skTab === 'skills' ? 'on' : ''}">Skills</button><button data-tab="paint" class="${skTab === 'paint' ? 'on' : ''}">Paint</button></div></div>
    ${skTab === 'skills' ? skillsPane() : paintPane()}`;
  const sh = takeSheet(Arcade.sheet('SKILLS', body(), { cls: 'shop skills', ...backTo(from) }));
  const wire = () => {
    sh.el.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { if (skTab === b.dataset.tab) return; skTab = b.dataset.tab; Sfx.cue('pick'); refresh(true); }; });
    sh.el.querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => { skSel = b.dataset.n; Sfx.cue('pick'); refresh(); }; });
    sh.el.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => learn(b.dataset.buy); });
    const rb = sh.el.querySelector('#skReset');
    if (rb) rb.onclick = () => {
      const sp = spent();
      if (!sp || wallet + sp < RESET_FEE) { Sfx.cue('nope'); return; }
      Sfx.cue('click');
      const box = document.createElement('div'); box.className = 'sk-confirm';
      box.innerHTML = `<div class="sk-cf"><b>Reset all skills?</b>
        <div class="sk-cf-row"><span>You spent</span><em><i class="cr"></i>${sp}</em></div>
        <div class="sk-cf-row"><span>Reset fee</span><em class="fee">−<i class="cr"></i>${RESET_FEE}</em></div>
        <div class="sk-cf-row tot"><span>You get back</span><em><i class="cr"></i>${sp - RESET_FEE}</em></div>
        <div class="sk-cf-btns"><button class="no">Cancel</button><button class="yes">Reset</button></div></div>`;
      sh.el.appendChild(box);
      box.querySelector('.no').onclick = () => { Sfx.cue('click'); box.remove(); };
      box.onclick = (e) => { if (e.target === box) box.remove(); };
      box.querySelector('.yes').onclick = () => { box.remove(); doReset(sp); };
    };
    const doReset = (sp) => {
      const was = [...owned];
      owned.clear(); recalc();
      wallet += sp - RESET_FEE; stats.resets++; saveProgress();
      Arcade.track('orbit_skill_reset', { refunded: sp, fee: RESET_FEE, wallet, tree: was });
      Sfx.cue('warp');
      skSel = TREE[0].id; refresh(true);
    };
    // each preview flies on the spot, its trail streaming out behind it
    const pv = [...sh.el.querySelectorAll('.sh-paint canvas')].map((cn) => ({ g: cn.getContext('2d'), pt: PAINTS.find((x) => x.id === cn.parentElement.dataset.paint), fx: [] }));
    if (pv.length) {
      let last = performance.now();
      const ang = -0.3, tx = 45 - Math.cos(ang) * 15, ty = 18 - Math.sin(ang) * 15, dx = -Math.cos(ang) * 70, dy = -Math.sin(ang) * 70;
      (function loop(now) {
        if (!pv[0].g.canvas.isConnected) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        for (const v of pv) {
          trailEmit(v.fx, v.pt.fx, tx, ty, ang); trailStep(v.fx, dt, dx, dy);
          const g = v.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 420, 210); g.setTransform(6, 0, 0, 6, 0, 0);
          trailDraw(g, v.fx, now / 1000); drawRocket(g, 45, 18, ang, v.pt, 0.6, now / 1000);
        }
        requestAnimationFrame(loop);
      })(last);
    }
    sh.el.querySelectorAll('[data-paint]').forEach((b) => {
      b.onclick = () => {
        const pt = PAINTS.find((x) => x.id === b.dataset.paint);
        if (paints.includes(pt.id)) { if (paint !== pt) Arcade.track('orbit_paint_use', { paint: pt.id }); paint = pt; saveProgress(); Sfx.cue('pick'); refresh(); return; }
        if (wallet < pt.price) { nope(); return; }
        wallet -= pt.price; paints.push(pt.id); paint = pt; saveProgress(); cheer();
        Arcade.track('orbit_paint_buy', { paint: pt.id, cost: pt.price, wallet });
        refresh();
      };
    });
  };
  const refresh = (top) => {
    const b2 = sh.el.querySelector('.arc-body'), st = b2.scrollTop;
    b2.innerHTML = body(); b2.scrollTop = top ? 0 : st; wire(); showButtons();
  };
  const nope = () => { Sfx.cue('nope'); };
  const cheer = () => { Sfx.cue('buy'); };
  function learn(id) {
    const n = NODE[id];
    if (has(id) || !nodeOpen(id) || wallet < n.cost) { nope(); return; }
    wallet -= n.cost; owned.add(id); recalc(); stats.skillsBought++; saveProgress(); cheer();
    Arcade.track('orbit_skill_buy', { node: id, skill: n.k, level: upg[n.k], cost: n.cost, wallet });
    // move on to something this opened, if anything
    refresh();
    const el = sh.el.querySelector(`[data-n="${id}"]`); if (el) el.classList.add('pop');
    checkAch();
  }
  wire();
}
shopBtn.onclick = (e) => { e.stopPropagation(); Sfx.cue('click'); openShop(); };

// ---------------------------------------------------------------- how to play: tap a picture to learn about it
const GUIDE = {
  basics: [
    ['tap', 'Tap to launch', 'Tap anywhere to leave orbit. You fly straight ahead, so let go when you are pointed at the next planet.'],
    ['zone', 'Catch zone', 'The dashed ring around a planet is its catch zone. Fly into it and its gravity pulls you into orbit.'],
    ['air', 'Oxygen', 'Your air drains while you fly and refills in orbit. Run out between planets and it is over.'],
    ['gem', 'Crystals', 'Fly through crystals to collect them. Spend them on skills and paint jobs.'],
    ['rock', 'Space rocks', 'Rocks drift across the sky. Hit one and your flight ends, unless a shield takes the hit.'],
    ['items', 'Power-ups', 'Skills give you power-ups at the start of every run. Tap them in the bottom corner during a flight.'],
  ],
  planets: [
    ['lava', 'Lava world', 'Collapses about 2 seconds after you land. The ring around it shows the fuse. Leave before it blows.'],
    ['tiny', 'Tiny moon', 'A small catch zone, so it takes a careful aim to land on one.'],
    ['move', 'Drifter', 'Slides from side to side. Aim for where it is going to be.'],
    ['fast', 'FAST planet', 'Whips you round its orbit and flings you off faster than normal.'],
    ['slow', 'SLOW planet', 'Drags your orbit and your launch. Easy to aim, hard to keep a combo.'],
    ['worlds', 'Normal worlds', 'Ocean, rock, gas giant, ice, sulfur and crystal worlds all play the same. Land on all of them for an achievement.'],
  ],
  scoring: [
    ['quick', 'Quick hop', 'Leave a planet within a second of landing and your combo goes up by 1.'],
    ['skip', 'Skip planets', 'Fly past a planet to the one after it. Each planet skipped adds +2 to your combo and pays big points.'],
    ['combo', 'Combo heat', 'Your points are multiplied by your combo, up to x25. Circle a planet too long and it cools down 1 at a time, each time the orange ring runs out. It never cools in flight.'],
  ],
};
let guideTab = 'basics', guideSel = 'tap';
function openGuide(from) {
  const tabs = [['basics', 'Basics'], ['planets', 'Planets'], ['scoring', 'Scoring']];
  const body = () => {
    const list = GUIDE[guideTab], cur = list.find((g) => g[0] === guideSel) || list[0];
    return `<div class="sk-tabs gd-tabs">${tabs.map(([id, n]) => `<button data-gt="${id}" class="${guideTab === id ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="gd-grid">${list.map(([id, name]) => `<button class="gd-tile${id === cur[0] ? ' sel' : ''}" data-g="${id}"><canvas data-art="${id}"></canvas><b>${name}</b></button>`).join('')}</div>
      <div class="gd-info"><canvas data-art="${cur[0]}" class="big"></canvas><div><b>${cur[1]}</b><span>${cur[2]}</span></div></div>`;
  };
  const sh = takeSheet(Arcade.sheet('HOW TO PLAY', body(), { cls: 'shop guide', ...backTo(from) }));
  Arcade.track('orbit_guide_open', {});
  const wire = () => {
    sh.el.querySelectorAll('[data-gt]').forEach((b) => { b.onclick = () => { guideTab = b.dataset.gt; guideSel = GUIDE[guideTab][0][0]; Sfx.cue('pick'); refresh(); }; });
    sh.el.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { guideSel = b.dataset.g; Sfx.cue('pick'); refresh(); }; });
  };
  const refresh = () => { sh.el.querySelector('.arc-body').innerHTML = body(); wire(); };
  wire();
  const t0 = performance.now();
  (function loop() {
    if (!sh.el.isConnected) return;
    const t = (performance.now() - t0) / 1000;
    sh.el.querySelectorAll('canvas[data-art]').forEach((c) => drawArt(c, c.dataset.art, t));
    requestAnimationFrame(loop);
  })();
}
const artPlanets = {};
function fakePlanet(key, type, r, extra) {
  if (!artPlanets[key]) artPlanets[key] = Object.assign({ x: 0, y: 0, r, well: r + 22, type, col: PTYPES[type].col, kind: 'normal', id: 0, seed: key.length * 7919 + r * 31, rot: 0, spin: 0.25, ring: null, fuse: 0, visited: false, zone: null }, extra);
  return artPlanets[key];
}
function drawArt(c, id, t) {
  const w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  const k = Math.min(dpr, 3);
  if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const g = c.getContext('2d'), sc = Math.min(w, h) / 84;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(k * sc, 0, 0, k * sc, k * w / 2, k * h / 2);
  const px = k * sc, P = (p) => { p.rot = t * p.spin; drawPlanet(g, p, t, false, px); };
  if (id === 'tap' || id === 'zone') {
    const p = fakePlanet('tap', 'terra', 16); p.x = id === 'tap' ? -8 : 0; p.y = 4; P(p);
    if (id === 'tap') {
      const a = (t * 1.6) % 6.28, rx = p.x + Math.cos(a) * 26, ry = p.y + Math.sin(a) * 26, ta = a + Math.PI / 2;
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([3, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + Math.cos(ta) * 40, ry + Math.sin(ta) * 40); g.stroke(); g.setLineDash([]);
      drawRocket(g, rx, ry, ta, paint, 0.4, t);
    } else {
      g.strokeStyle = '#9fd4ff'; g.lineWidth = 2; g.setLineDash([4, 5]); g.beginPath(); g.arc(p.x, p.y, p.well + Math.sin(t * 3) * 1.5, t * 0.4, t * 0.4 + 6.28); g.stroke(); g.setLineDash([]);
    }
  } else if (id === 'air') {
    const v = (Math.sin(t * 1.2) + 1) / 2, low = v < 0.3;
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(-30, -5, 60, 10);
    g.fillStyle = low ? '#ff6a6a' : '#7dffb2'; g.fillRect(-30, -5, 60 * v, 10);
    g.fillStyle = '#e6ecf8'; g.font = '800 12px "Londrina Solid", sans-serif'; g.textAlign = 'center'; g.fillText('O\u2082', 0, -12);
  } else if (id === 'gem') {
    crystal(g, 0, Math.sin(t * 3) * 3, 14, Math.sin(t * 1.5) * 0.3);
  } else if (id === 'rock') {
    g.save(); g.rotate(t * 0.8); g.beginPath();
    [1, 0.8, 1.05, 0.85, 1, 0.75, 0.95, 0.9].forEach((q, i) => { const a = i / 8 * 6.28; g.lineTo(Math.cos(a) * 18 * q, Math.sin(a) * 18 * q); });
    g.closePath(); g.fillStyle = '#6f737c'; g.fill(); g.strokeStyle = '#3b3e45'; g.stroke();
    g.fillStyle = '#585c65'; g.beginPath(); g.arc(5, 4, 4, 0, 7); g.arc(-6, -4, 2.6, 0, 7); g.fill(); g.restore();
  } else if (id === 'items') {
    ['boost', 'shield', 'o2'].forEach((it, i) => {
      const x = -26 + i * 26; g.fillStyle = 'rgba(10,14,24,.9)'; g.strokeStyle = ITEMS[it].col; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect ? g.roundRect(x - 11, -11, 22, 22, 6) : g.rect(x - 11, -11, 22, 22); g.fill(); g.stroke();
      g.fillStyle = ITEMS[it].col; g.beginPath(); g.arc(x, 0, 3 + (Math.sin(t * 4 + i) + 1), 0, 7); g.fill();
    });
  } else if (id === 'lava') {
    const p = fakePlanet('lava', 'lava', 18, { kind: 'unstable' }); p.fuse = (t % 2.6) < 2.2 ? t % 2.6 : 0; P(p);
  } else if (id === 'tiny') {
    P(fakePlanet('tiny', 'dwarf', 11, { kind: 'tiny', well: 11 + 14 }));
  } else if (id === 'move') {
    const p = fakePlanet('move', 'ice', 15, { kind: 'moving' }); p.x = Math.sin(t * 1.4) * 14; P(p);
  } else if (id === 'fast' || id === 'slow') {
    P(fakePlanet(id, id === 'fast' ? 'toxic' : 'crystal', 15, { zone: id, well: 15 + 20 }));
  } else if (id === 'worlds') {
    NORMAL.forEach((ty, i) => { const p = fakePlanet('w' + ty, ty, 9, { ring: ty === 'gas' ? { tilt: -0.35, w: 1.6 } : null, well: 0 }); p.x = -27 + (i % 3) * 27; p.y = i < 3 ? -12 : 13; P(p); });
  } else if (id === 'quick' || id === 'combo') {
    const m = id === 'combo' ? [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2][Math.floor(t / 0.9) % 14] : 2 + Math.floor(t / 0.9) % 4, col = tierOf(m)[2];
    g.fillStyle = '#0a0c16'; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill();
    g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.stroke();
    if (id === 'combo') { const left = 1 - (t % 0.9) / 0.9; g.strokeStyle = '#ff7a3d'; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + 6.28 * left); g.stroke(); g.lineCap = 'butt'; }
    g.fillStyle = '#fff'; g.font = '800 17px "Londrina Solid", sans-serif'; g.textAlign = 'center'; g.fillText('x' + m, 0, 6);
    if (id === 'combo' && tierOf(m)[1]) { g.fillStyle = col; g.font = '800 8px "Londrina Solid", sans-serif'; g.fillText(tierOf(m)[1], 0, 34); }
  } else if (id === 'skip') {
    [-28, 0, 28].forEach((x, i) => { const p = fakePlanet('s' + i, i === 1 ? 'rock' : 'terra', 8, { well: 0 }); p.x = x; p.y = 12; P(p); });
    g.strokeStyle = '#7dffb2'; g.lineWidth = 1.6; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(-28, 2); g.quadraticCurveTo(0, -34, 28, 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#7dffb2'; g.font = '800 9px "Londrina Solid", sans-serif'; g.textAlign = 'center'; g.fillText('SKIP!', 0, -20 + Math.sin(t * 4) * 1.5);

  }
}

// ---------------------------------------------------------------- achievements and stats
function openAch(from) {
  const prog = (a) => Math.min(1, (stats[a.stat] || 0) / a.goal);
  const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const body = () => {
    // ready to claim first, then the ones in progress (closest first), then the claimed ones
    const rank = (a) => (achDone[a.id] ? (achClaimed[a.id] ? 2 : 0) : 1);
    const list = ACH.slice().sort((x, y) => (rank(x) - rank(y)) || (prog(y) - prog(x)));
    const earned = ACH.reduce((n, a) => n + (achClaimed[a.id] ? a.reward : 0), 0), total = ACH.reduce((n, a) => n + a.reward, 0);
    const ready = toClaim(), readySum = ready.reduce((n, a) => n + a.reward, 0);
    const st = [['FLIGHTS', stats.runs], ['BEST SCORE', best], ['MOST PLANETS', stats.bestPlanets], ['TOP COMBO', 'x' + Math.max(1, stats.bestMult)], ['CRYSTALS FOUND', stats.crystalsTotal], ['PLANETS SKIPPED', stats.skipsTotal]];
    return `<div class="ac-sum"><div class="ac-big"><svg viewBox="0 0 24 24">${TROPHY}</svg><b>${achCount()}<span>/${ACH.length}</span></b></div>
        <div class="ac-mid"><span><i class="cr"></i>${earned} of ${total} claimed</span><div class="ac-bar"><i style="width:${(achCount() / ACH.length * 100).toFixed(1)}%"></i></div></div></div>
      ${ready.length > 1 ? `<button class="ac-all" data-claim="all">CLAIM ALL<b><i class="cr"></i>${readySum}</b></button>` : ''}
      <div class="ac-stats">${st.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>
      <div class="sh-sec">ACHIEVEMENTS <span>finish one, then claim its crystals</span></div>
      ${list.map((a) => {
        const done = !!achDone[a.id], got = !!achClaimed[a.id], cur = Math.min(a.goal, stats[a.stat] || 0);
        return `<div class="ac-row${done ? (got ? ' done' : ' ready') : ''}" data-ac="${a.id}"><span class="ac-ico">${got ? CHECK : `<svg viewBox="0 0 24 24">${TROPHY}</svg>`}</span>
          <div class="ac-txt"><b>${a.name}</b><span>${a.desc}</span>${done ? '' : `<div class="ac-bar sm"><i style="width:${(prog(a) * 100).toFixed(1)}%"></i></div><em>${cur} / ${a.goal}</em>`}</div>
          ${done && !got ? `<button class="ac-claim" data-claim="${a.id}">CLAIM<b><i class="cr"></i>${a.reward}</b></button>` : `<span class="ac-rw"><i class="cr"></i>${a.reward}</span>`}</div>`;
      }).join('')}`;
  };
  const sh = takeSheet(Arcade.sheet('ACHIEVEMENTS', body(), { cls: 'shop ach', ...backTo(from) }));
  const claim = (ids) => {
    let sum = 0;
    for (const id of ids) { const a = ACH.find((x) => x.id === id); if (!a || !achDone[id] || achClaimed[id]) continue; achClaimed[id] = Date.now(); sum += a.reward; Arcade.track('orbit_achievement_claim', { id, reward: a.reward }); }
    if (!sum) return;
    wallet += sum; stats.achGems += sum; saveProgress(); showButtons();
    Sfx.cue('claim');
    // crystals fly up from the button, then the list settles
    const b2 = sh.el.querySelector('.arc-body'), top = b2.scrollTop;
    const from = ids.length === 1 ? sh.el.querySelector(`[data-claim="${ids[0]}"]`) : sh.el.querySelector('[data-claim="all"]');
    if (from) { from.classList.add('paid'); from.innerHTML = `+<i class="cr"></i>${sum}`; }
    setTimeout(() => { if (!sh.el.isConnected) return; b2.innerHTML = body(); b2.scrollTop = top; wire(); }, 650);
  };
  const wire = () => sh.el.querySelectorAll('[data-claim]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); if (b.classList.contains('paid')) return; claim(b.dataset.claim === 'all' ? toClaim().map((a) => a.id) : [b.dataset.claim]); }; });
  wire();
  Arcade.track('orbit_achievements_open', { done: achCount(), to_claim: toClaim().length });
}
achBtn.onclick = (e) => { e.stopPropagation(); Sfx.cue('click'); openAch(); };

let menu = null;
document.getElementById('menuBtn').onclick = () => { Sfx.cue('click'); openMenu(); };
function openMenu() {
  // skills and achievements have their own buttons on the title and game-over screens, so this is settings and help only
  const row = (id, col, svg, title, sub, val) => `<button class="arc-row" id="${id}"><span class="arc-ico" style="color:${col};background:${hexA(col, 0.1)}"><svg viewBox="0 0 24 24">${svg}</svg></span>
    <span class="arc-rt"><b>${title}</b><i>${sub}</i></span><span class="arc-val">${val}</span></button>`;
  takeSheet(Arcade.menu(`<div class="arc-group">
    ${row('mHow', '#c79bff', '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9.3 9.4a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2.9-1.2 1.8v.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.3" fill="currentColor"/>', 'How to play', 'Planets, combos and tips', '›')}
    ${row('mNotes', '#ffd166', '<path d="M6 3.5h9l3.5 3.5v13.5H6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9.2 11h6M9.2 15h6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>', 'Patch notes', "What's new in every version", '›')}${window.AD_CHOICES ? row('mAds', '#7dfcff', '<path d="M12 3l7 3v5.5c0 4.4-2.9 7.6-7 9.5-4.1-1.9-7-5.1-7-9.5V6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>', 'Ad privacy choices', 'Change your answer about ads', '›') : ''}</div>`, (s) => {
    const adsRow = s.el.querySelector('#mAds');
    if (adsRow) adsRow.onclick = () => { Sfx.cue('click'); window.webkit.messageHandlers.ads.postMessage({ op: 'choices' }); };
    s.el.querySelector('#mHow').onclick = () => { Sfx.cue('click'); openGuide('menu'); };
    s.el.querySelector('#mNotes').onclick = () => { Sfx.cue('click'); openNotes('menu'); };
  }, { noLefty: true }));
}
// ---------------------------------------------------------------- what's new (game/notes.js)
const noteHtml = (p) => `<section class="pn"><header><b>${p.v}</b><time>${p.date}</time></header><ul>${p.notes.map((n) => `<li>${n}</li>`).join('')}</ul></section>`;
function openNotes(from) {
  takeSheet(Arcade.sheet('PATCH NOTES', PATCH_NOTES.map(noteHtml).join(''), { cls: 'notes', ...backTo(from) }));
  Arcade.track('orbit_notes_open', {});
}
// Comes up by itself the first time a new version opens. Not on a first install: everything is new then.
function whatsNew() {
  const cur = PATCH_NOTES[0].v, seen = store.get('orbit-seen-version', '');
  if (seen === cur) return;
  store.set('orbit-seen-version', cur);
  if (!seen && !stats.runs) return;
  const at = PATCH_NOTES.findIndex((p) => p.v === seen);
  const sh = takeSheet(Arcade.sheet("WHAT'S NEW", `${PATCH_NOTES.slice(0, at > 0 ? at : 1).map(noteHtml).join('')}<button class="pn-ok">Let's fly</button>`, { cls: 'notes' }));
  sh.el.querySelector('.pn-ok').onclick = () => { Sfx.cue('click'); sh.close(); };
}
// sheets opened from the menu get a back arrow to it
const backTo = (from) => (from === 'menu' ? { back: openMenu } : {});
// Orbit Hop has no left-hand mode: its buttons already sit where either thumb reaches them
document.body.classList.add('no-lefty');
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!menu) tap(); });
window.addEventListener('keydown', (e) => {
  if (menu) return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); tap(); }
  const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
  if (n >= 0) useItem(Object.keys(ITEMS)[n]);
});

newGame(); showButtons(); checkAch(); whatsNew();
// the title camera is set from the screen height, so set it again if the size changes before the first launch
window.addEventListener('resize', () => { if (state === 'title') G.camY = G.planets[0].y - VH * 0.66; });
let last = performance.now(), itemTick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!menu && !document.hidden) {
    if (state !== 'title') update(dt);
    else { G.t += dt; for (const p of G.planets) p.rot += p.spin * dt; }
    if (state === 'dead') deadT += dt;
    if ((itemTick += dt) > 0.15) { itemTick = 0; renderItems(); }
  }
  draw(); hud(dt);
  if (document.body.dataset.state !== state) document.body.dataset.state = state;   // the settings button is fainter in flight
}   // paper.js starts it, once the look is in place
window.OrbitDebug = { get G() { return G; }, tap, update, die, useItem, launch, get state() { return state; }, get inv() { return inv; }, get upg() { return upg; },
  setWallet: (n) => { wallet = n; showButtons(); }, openShop, openAch, openGuide, o2Max, SKILLS, TREE, owned, stats, achDone, achClaimed, toClaim, checkAch, spent };
