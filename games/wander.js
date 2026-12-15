// Wanderblade: a dungeon RPG for one thumb. Your knight walks, picks fights and swings his sword
// on his own. You never steer him: swipe to dodge (sideways, or a dash forward or back), cast the
// (up to 3) spells he finds, and swipe him onto the shops, forges and springs along the way.
'use strict';
Arcade.enter('wander');
const $ = (id) => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const WW = 10, CH = 8, SAVE_KEY = 'wander-run-v1', BEST_KEY = 'wander', SEEN_KEY = 'wander-seen-v1';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const seen = new Set((() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch (e) { return []; } })());
function markSeen(k) { if (seen.has(k)) return false; seen.add(k); try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen])); } catch (e) { /* ignore */ } return true; }

// ---------------------------------------------------------------- abilities
const ABIL = {
  fireball: { n: 'Fireball', col: '#ff7a3d', cd: 5, d: 'Blasts the biggest group', price: 140 },
  guard: { n: 'Guard', col: '#ffd76a', cd: 12, d: 'Blocks every hit for 3s', price: 160 },
  mend: { n: 'Mend', col: '#6dff9e', cd: 16, d: 'Heals 30% health', price: 150 },
  nova: { n: 'Frost Nova', col: '#a8e6ff', cd: 11, d: 'Freezes enemies around you', price: 190 },
  chain: { n: 'Chain Lightning', col: '#c9a2ff', cd: 7, d: 'Zaps 4 enemies in a row', price: 190 },
  whirl: { n: 'Whirlwind', col: '#ff5f6d', cd: 10, d: 'Slashes everything nearby', price: 220 },
  cry: { n: 'War Cry', col: '#ffb13d', cd: 18, d: 'Attack 60% faster for 6s', price: 220 },
  wolf: { n: 'Spirit Wolf', col: '#7dffe0', cd: 20, d: 'A ghost wolf fights with you', price: 260 },
  meteor: { n: 'Meteor', col: '#ff4a2e', cd: 24, d: 'A huge blast that stuns', price: 320 },
};
const ICO = {
  fireball: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z" fill="currentColor"/>',
  dash: '<path d="M5 12h11M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 7h5M2 17h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>',
  guard: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="currentColor"/>',
  mend: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="currentColor"/>',
  nova: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  chain: '<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/>',
  whirl: '<path d="M12 4a8 8 0 1 1-8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M12 9a3 3 0 1 1-3 3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4 12L2 8.5M4 12l3.6-1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  cry: '<path d="M3 10v4h4l6 5V5L7 10z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  wolf: '<ellipse cx="12" cy="16" rx="5" ry="4.2" fill="currentColor"/><circle cx="5.8" cy="10" r="2.3" fill="currentColor"/><circle cx="9.8" cy="6.2" r="2.3" fill="currentColor"/><circle cx="14.2" cy="6.2" r="2.3" fill="currentColor"/><circle cx="18.2" cy="10" r="2.3" fill="currentColor"/>',
  meteor: '<circle cx="15" cy="15" r="6.5" fill="currentColor"/><path d="M3 3l7 7M8 2l4.5 4.5M2 8l4.5 4.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>',
  potion: '<path d="M9 2h6v2h-1v4.2a7 7 0 1 1-4 0V4H9z" fill="currentColor"/><path d="M7 15h10" stroke="#1a0b10" stroke-width="1.4" opacity=".35"/>',
};
const MAX_RANK = 5, SLOTS = 3, SCROLL_CAP = 3;   // scrolls you find teach up to rank 3; past that it's the forge
const DODGE = { side: 2.1, fwd: 2.6, back: 2.1, cd: 0.25, inv: 0.22 };   // a dash takes ~0.15s; the safe window covers it and a little more
// places along the floor, just off the path: the knight only goes in if you swipe him onto one
const PLACE_OFF = 2.5, PLACE_PULL = 1.7;   // stops sit this far off the path; step within PLACE_PULL and your knight heads in
const PLACES = {
  shop: { n: 'Merchant', col: '#ffd23f', label: 'SHOP' },
  forge: { n: 'Blacksmith', col: '#ff8a3d', label: 'FORGE' },
  spring: { n: 'Healing spring', col: '#6fd8ff', label: 'SPRING' },
};
const haggled = (n) => Math.round(n * (1 - (R.haggle || 0)) / 5) * 5;
const upCost = (rank) => haggled(80 * Math.pow(rank, 1.55));
const abPrice = (id) => haggled(ABIL[id].price);
const rankOf = (id) => R.owned[id] || 0;
const power = (id) => (1 + 0.3 * (rankOf(id) - 1)) * (1 + R.arcana);
const abCd = (id) => ABIL[id].cd * (1 - 0.07 * (rankOf(id) - 1)) * (1 - R.cdr);

// ---------------------------------------------------------------- the skill tree
// One big tree you drag around, with three fields growing from a single root: Blade (shaped like a
// sword), Guard (a shield) and Arcane (a scatter of stars), plus bridges between them. Every level
// and every boss gives a skill point. A trait needs any one trait linked to it that you already have.
const BRANCHES = [
  { n: 'Blade', col: '#ff8a3d', x: 200 },
  { n: 'Guard', col: '#6fb8ff', x: 620 },
  { n: 'Arcane', col: '#c9a2ff', x: 1040 },
];
const BRIDGE_COL = '#ffd76a', TREE_W = 1240, TREE_H = 830;
// [id, field (-1 = root or a bridge), x, y in grid steps from the field's centre, links, cost, name, what it does, stats, special?]
const TREE = [
  ['root', -1, 0, -1, null, 0, 'Wanderer', 'Where every path starts', {}],
  // Blade: a long blade down the middle, a crossguard near the top
  ['b_sharp', 0, 0, 0, ['root'], 1, 'Sharpen', '+10% damage', { dmgMul: 0.1 }],
  ['b_quick', 0, 0, 1, ['b_sharp'], 1, 'Quick Hands', '+10% attack speed', { aspdMul: 0.1 }],
  ['b_blood', 0, -1, 2, ['b_quick'], 1, 'Bloodthirst', 'Heal 3% of the damage you deal', { leech: 0.03 }],
  ['b_keen', 0, -2, 2, ['b_blood'], 2, 'Keen Eye', '+8% critical hits', { crit: 0.08 }],
  ['b_heavy', 0, 1, 2, ['b_quick'], 2, 'Giant Slayer', '+25% damage to elites and bosses', { brutal: 0.25 }],
  ['b_rip', 0, 2, 2, ['b_heavy'], 3, 'Riposte', 'After you dodge, your next swing is a sure critical hit', { riposte: 1 }, 1],
  ['b_spine', 0, 0, 3, ['b_quick'], 2, 'Honed Edge', '+15% damage', { dmgMul: 0.15 }],
  ['b_cleave', 0, -1, 4, ['b_spine'], 3, 'Cleave', 'Swings also hit foes beside your target', { cleave: 0.6 }, 1],
  ['b_frenzy', 0, 1, 4, ['b_spine'], 2, 'Frenzy', 'Each swing at the same foe is 6% faster, up to 30%', { frenzy: 1 }],
  ['b_vamp', 0, 0, 5, ['b_spine'], 2, 'Vampiric Edge', 'Critical hits heal 3% of your health', { critHeal: 0.03 }],
  ['b_exec', 0, -1, 6, ['b_cleave', 'b_vamp'], 3, 'Execute', 'Swings finish off foes below 15% health (not bosses)', { exec: 0.15 }, 1],
  ['b_deadly', 0, 1, 6, ['b_frenzy', 'b_vamp'], 4, 'Deadly', 'Critical hits deal 3x instead of 2x', { critMul: 1 }],
  ['b_master', 0, 0, 7, ['b_vamp'], 4, 'Weapon Master', '+20% damage and +10% attack speed', { dmgMul: 0.2, aspdMul: 0.1 }],
  ['b_dance', 0, 0, 8.2, ['b_master'], 5, 'Blade Dance', 'Your dashes slash every foe you pass through for 150% damage', { dance: 1.5 }, 1],
  // Guard: a wide shield that narrows to a point
  ['g_tough', 1, 0, 0, ['root'], 1, 'Toughness', '+20 max health', { maxHp: 20 }],
  ['g_wind', 1, -0.75, 1, ['g_tough'], 1, 'Second Wind', '+1 health a second', { regen: 1 }],
  ['g_iron', 1, 0.75, 1, ['g_tough'], 2, 'Iron Skin', '+40 max health', { maxHp: 40 }],
  ['g_plate', 1, -2.1, 1.3, ['g_wind'], 2, 'Plate', 'Take 8% less damage', { armor: 0.08 }],
  ['g_thorns', 1, 2.1, 1.3, ['g_iron'], 1, 'Thorns', 'Melee attackers take 35% back', { thorns: 0.35 }],
  ['g_troll', 1, -2, 2.6, ['g_plate'], 2, 'Troll Blood', '+2 health a second while under half health', { regenLow: 2 }],
  ['g_shock', 1, 0, 2.3, ['g_wind', 'g_iron'], 3, 'Shockwave', 'Drinking a potion blasts foes away and stuns them', { shock: 1 }, 1],
  ['g_rally', 1, 2, 2.6, ['g_thorns'], 2, 'Rally', 'Each kill heals 2% of your health', { rally: 0.02 }],
  ['g_steady', 1, -1.3, 3.6, ['g_troll', 'g_shock'], 2, 'Steady', 'Red circles and arrows hurt 25% less', { steady: 0.25 }],
  ['g_fort', 1, 1.3, 3.6, ['g_shock', 'g_rally'], 3, 'Fortress', 'Take 8% less damage, +25 max health', { armor: 0.08, maxHp: 25 }],
  ['g_aegis', 1, -0.75, 4.7, ['g_steady'], 3, 'Aegis', 'A shield blocks one hit, then recharges for 10s', { aegis: 1 }, 1],
  ['g_renew', 1, 0.75, 4.7, ['g_fort'], 2, 'Renewal', 'All your healing is 30% stronger', { healMul: 0.3 }],
  ['g_stand', 1, 0, 5.8, ['g_aegis', 'g_renew'], 3, 'Last Stand', 'Once a floor, live through a killing blow', { lastStand: 1 }, 1],
  ['g_wrath', 1, 0, 7, ['g_stand'], 5, 'Wrath', 'Getting hurt builds wrath. When full, your knight slams the ground: big damage and a stun all around', { wrath: 1 }, 1],
  // Arcane: a scatter of stars that winds down to the Echo
  ['a_boots', 2, 0, 0, ['root'], 1, 'Swift Boots', '+12% move speed', { spdMul: 0.12 }],
  ['a_focus', 2, -1.5, 1, ['a_boots'], 1, 'Focus', 'Spells recharge 10% faster', { cdr: 0.1 }],
  ['a_greed', 2, 1.6, 0.8, ['a_boots'], 1, 'Greed', '+30% gold', { goldMul: 0.3 }],
  ['a_arcana', 2, -2.2, 2.2, ['a_focus'], 2, 'Arcana', '+20% spell damage', { arcana: 0.2 }],
  ['a_blade', 2, 0, 2, ['a_focus', 'a_greed'], 2, 'Spellblade', 'Casting a spell charges your next 3 swings with +60% damage', { sblade: 3 }, 1],
  ['a_haggle', 2, 2.2, 2.1, ['a_greed'], 2, 'Haggler', 'Shops and the forge cost 20% less', { haggle: 0.2 }],
  ['a_siphon', 2, -1, 3.3, ['a_arcana', 'a_blade'], 2, 'Siphon', 'Heal 6% of the damage your spells deal', { siphon: 0.06 }],
  ['a_static', 2, 1, 3.3, ['a_blade'], 3, 'Static Field', 'Every 2.5s, lightning zaps a foe near you', { static: 1 }, 1],
  ['a_alch', 2, -2.3, 4.4, ['a_siphon'], 3, 'Alchemy', 'Potions heal twice as much, and camp gives you one', { alchemy: 1 }],
  ['a_harvest', 2, 2.3, 4.3, ['a_static', 'a_haggle'], 2, 'Soul Harvest', 'Each kill takes 0.4s off your spell recharges', { harvest: 0.4 }],
  ['a_arch', 2, -0.9, 5.2, ['a_siphon', 'a_static'], 4, 'Archmage', '+35% spell damage, 8% faster recharge', { arcana: 0.35, cdr: 0.08 }],
  ['a_wild', 2, 1.3, 5.6, ['a_harvest', 'a_arch'], 3, 'Wild Magic', 'Spells have a 20% chance to recharge at once', { wild: 0.2 }, 1],
  ['a_echo', 2, 0.1, 6.9, ['a_arch', 'a_wild'], 5, 'Spell Echo', 'Every 3rd spell you cast fires twice', { echo: 1 }, 1],
  // bridges between the fields
  ['x_bg', -1, 410, 2.6, ['b_rip', 'g_plate'], 2, 'Battle Hardened', '+8% damage, +15 max health, +0.5 health a second', { dmgMul: 0.08, maxHp: 15, regen: 0.5 }],
  ['x_ga', -1, 835, 1.9, ['g_thorns', 'a_focus'], 2, 'Warded Mind', 'Take 6% less damage, spells recharge 8% faster', { armor: 0.06, cdr: 0.08 }],
  ['x_bg2', -1, 410, 5.9, ['b_exec', 'g_steady'], 3, 'Blood Oath', 'Heal 3% of the damage you deal, +1 health a second', { leech: 0.03, regen: 1 }],
  ['x_ga2', -1, 835, 5.6, ['g_renew', 'a_arch'], 3, 'Sanctuary', 'Spells heal you for 3% of your health when cast', { castHeal: 0.03 }],
].map(([id, br, gx, gy, req, cost, n, d, add, sp]) => ({ id, br, req, cost, n, d, add, sp: !!sp,
  x: br >= 0 ? BRANCHES[br].x + gx * 64 : gx || BRANCHES[1].x, y: 70 + (gy + 1) * 74 }));
const NODE = Object.fromEntries(TREE.map((t) => [t.id, t]));
const nodeCol = (t) => t.br >= 0 ? BRANCHES[t.br].col : BRIDGE_COL;
const TI = {
  sword: '<path d="M5 19L17 7l2-4-4 2L3 17zM4 15l5 5" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  bolt: '<path d="M13 2L5 13h6l-1 9 8-12h-6z" fill="currentColor"/>',
  eye: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" stroke-width="2.2"/>',
  drop: '<path d="M12 3c4 5 7 8.5 7 12a7 7 0 0 1-14 0c0-3.5 3-7 7-12z" fill="currentColor"/>',
  parry: '<path d="M4 20L20 4M4 4l16 16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  giant: '<path d="M12 3l3 5h5l-3 5 2 7-7-4-7 4 2-7-3-5h5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>',
  cleave: '<path d="M4 12a8 8 0 0 1 16 0" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12 12L20 4M12 12L4 4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  frenzy: '<path d="M4 18c3-2 4-6 4-12M10 18c3-2 4-6 4-12M16 18c3-2 4-6 4-12" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  star: '<path d="M12 2l2.6 6.6L21 9.3l-5 4.4 1.6 7L12 17l-5.6 3.7 1.6-7-5-4.4 6.4-.7z" fill="currentColor"/>',
  skull: '<path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z" fill="currentColor"/><circle cx="9" cy="11" r="1.8" fill="#120f16"/><circle cx="15" cy="11" r="1.8" fill="#120f16"/>',
  crown: '<path d="M3 18l2-11 5 5 2-7 2 7 5-5 2 11z" fill="currentColor"/>',
  dance: '<path d="M3 17h9M6 12h10M3 7h7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity=".55"/><path d="M14 20L21 4M17 8l3 2" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  heart: '<path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="currentColor"/>',
  shield: '<path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z" fill="currentColor"/>',
  wind: '<path d="M4 12c3-6 13-6 16 0M4 16c3-4 13-4 16 0" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="12" cy="7" r="2.4" fill="currentColor"/>',
  thorns: '<path d="M12 3v18M5 7l14 10M19 7L5 17" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  shock: '<circle cx="12" cy="12" r="3.5" fill="currentColor"/><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/>',
  iron: '<path d="M6 4h12v6a6 6 0 0 1-12 0z" fill="currentColor"/><path d="M12 16v5M8 21h8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  steady: '<path d="M3 20h18M7 20V9l5-5 5 5v11" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linejoin="round"/>',
  fort: '<path d="M4 21V8h3v3h3V8h4v3h3V8h3v13z" fill="currentColor"/>',
  rally: '<path d="M6 21V3M6 4h12l-3 4 3 4H6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/>',
  aegis: '<path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 6l1.6 3.6 3.9.4-2.9 2.6.9 3.9L12 14.5 8.5 16.5l.9-3.9L6.5 10l3.9-.4z" fill="currentColor"/>',
  stand: '<path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7v6M12 16v1" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  wrath: '<path d="M12 2c2 4 6 5 6 11a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-8z" fill="currentColor"/><path d="M2 22h20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  boot: '<path d="M7 3h5v9l7 4v5H5v-4l2-1z" fill="currentColor"/>',
  clock: '<circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 8v5l3 2M9 2h6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  coin: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 6.5v11M9 9.5h4.5a2 2 0 0 1 0 4h-3a2 2 0 0 0 0 4H15" stroke="currentColor" stroke-width="2" fill="none"/>',
  spark: '<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="currentColor"/>',
  sblade: '<path d="M5 19L17 7l2-4-4 2L3 17z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M18 13l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" fill="currentColor"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="7.5" cy="8.5" r="1.8" fill="currentColor"/>',
  static: '<path d="M13 2L6 12h5l-2 10 9-13h-6z" fill="currentColor"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".5"/>',
  soul: '<path d="M12 3c4 3 6 6 6 10a6 6 0 0 1-12 0c0-2 1-3 2-4 0 2 1 3 2 3-1-4 0-6 2-9z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="14" r="2.2" fill="currentColor"/>',
  potion: '<path d="M9 2h6v2h-1v4.2a7 7 0 1 1-4 0V4H9z" fill="currentColor"/>',
  hat: '<path d="M12 2l3 6H9z M5 9h14l-2 13H7z" fill="currentColor"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="9" cy="9" r="1.7" fill="currentColor"/><circle cx="15" cy="15" r="1.7" fill="currentColor"/><circle cx="15" cy="9" r="1.7" fill="currentColor"/><circle cx="9" cy="15" r="1.7" fill="currentColor"/>',
  echo: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  edge: '<path d="M12 2v15M8 17h8M12 17v5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12 2l3 4v9h-6V6z" fill="currentColor" opacity=".5"/>',
  vamp: '<path d="M4 6c3 2 5 2 8 0 3 2 5 2 8 0-1 7-4 12-8 15C8 18 5 13 4 6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 9l1.2 4M15 9l-1.2 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  troll: '<path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 8v7M8.5 11.5h7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  renew: '<path d="M20 12a8 8 0 1 1-3-6.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M18 2v5h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 9v6M9 12h6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  siphon: '<path d="M6 3c0 6 12 6 12 12a6 6 0 0 1-12 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M12 13c2 2.5 3 3.6 3 5a3 3 0 0 1-6 0c0-1.4 1-2.5 3-5z" fill="currentColor"/>',
  hard: '<path d="M4 20L14 10M14 10l2-6 4 4-6 2" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M15 21a6 6 0 0 1-6-6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  ward: '<path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7l1.8 4 4 .2-3.1 2.6 1 4L12 15.6 8.3 17.8l1-4-3.1-2.6 4-.2z" fill="currentColor" opacity=".8"/>',
  root: '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
};
const TREE_ICO = Object.fromEntries(Object.entries({
  root: 'root', b_sharp: 'sword', b_quick: 'bolt', b_keen: 'eye', b_blood: 'drop', b_rip: 'parry', b_heavy: 'giant', b_spine: 'edge', b_cleave: 'cleave', b_frenzy: 'frenzy', b_vamp: 'vamp', b_deadly: 'star', b_exec: 'skull', b_master: 'crown', b_dance: 'dance',
  g_tough: 'heart', g_plate: 'shield', g_wind: 'wind', g_thorns: 'thorns', g_troll: 'troll', g_shock: 'shock', g_iron: 'iron', g_steady: 'steady', g_fort: 'fort', g_rally: 'rally', g_renew: 'renew', g_aegis: 'aegis', g_stand: 'stand', g_wrath: 'wrath',
  a_boots: 'boot', a_focus: 'clock', a_greed: 'coin', a_arcana: 'spark', a_blade: 'sblade', a_haggle: 'tag', a_siphon: 'siphon', a_static: 'static', a_harvest: 'soul', a_alch: 'potion', a_arch: 'hat', a_wild: 'dice', a_echo: 'echo',
  x_bg: 'hard', x_ga: 'ward', x_bg2: 'drop', x_ga2: 'renew',
}).map(([k, v]) => [k, TI[v]]));
const TREE_V = 3;
const treeSpent = () => Object.keys(R.tree).reduce((a, k) => a + (NODE[k] ? NODE[k].cost : 0), 0);
const branchSpent = (br) => Object.keys(R.tree).reduce((a, k) => a + (NODE[k] && NODE[k].br === br ? NODE[k].cost : 0), 0);
const linked = (t) => !t.req || t.req.some((r) => R.tree[r]);
function canLearn(id) { const t = NODE[id]; return !!t && !R.tree[id] && linked(t) && R.sp >= t.cost; }
function applyAdd(r, add, sign) {
  for (const [k, v] of Object.entries(add)) {
    r[k] = Math.round(((r[k] || 0) + v * sign) * 1000) / 1000;
    if (k === 'maxHp') r.hp = sign > 0 ? r.hp + v : Math.min(r.hp, r.maxHp);
  }
}
const applyNode = (id, sign) => applyAdd(R, NODE[id].add, sign);
function learnNode(id) {
  if (!canLearn(id)) return false;
  R.sp -= NODE[id].cost; R.tree[id] = 1; applyNode(id, 1); save();
  return true;
}
function respec() {
  for (const id of Object.keys(R.tree)) { if (id === 'root' || !NODE[id]) continue; applyNode(id, -1); R.sp += NODE[id].cost; }
  R.tree = { root: 1 }; R.hp = Math.max(1, R.hp); save();
}
// older trees: runs saved with them get every point back ([cost, stats] as they were)
const OLD_TREE = {
  1: { b1: [1, { dmgMul: 0.15 }], b2: [1, { aspdMul: 0.15 }], b3: [2, { crit: 0.1 }], b4: [2, { leech: 0.05 }], b5: [3, { critMul: 1 }], b6: [3, { cleave: 0.6 }],
    g1: [1, { maxHp: 25 }], g2: [1, { armor: 0.1 }], g3: [2, { regen: 1.5 }], g4: [2, { thorns: 0.4 }], g5: [3, { maxHp: 60 }], g6: [3, { lastStand: 1 }],
    a1: [1, { spdMul: 0.15 }], a2: [1, { cdr: 0.12 }], a3: [2, { arcana: 0.25 }], a4: [2, { goldMul: 0.35 }], a5: [3, { arcana: 0.4, cdr: 0.1 }], a6: [3, { alchemy: 1 }] },
  2: { b_sharp: [1, { dmgMul: 0.12 }], b_quick: [1, { aspdMul: 0.12 }], b_keen: [1, { crit: 0.08 }], b_blood: [1, { leech: 0.04 }], b_rip: [1, { riposte: 1 }], b_heavy: [1, { brutal: 0.25 }],
    b_cleave: [2, { cleave: 0.6 }], b_frenzy: [2, { frenzy: 1 }], b_deadly: [2, { critMul: 1 }], b_exec: [2, { exec: 0.15 }], b_master: [2, { dmgMul: 0.2, aspdMul: 0.1 }], b_dance: [3, { dance: 1.5 }],
    g_tough: [1, { maxHp: 20 }], g_plate: [1, { armor: 0.08 }], g_wind: [1, { regen: 1 }], g_thorns: [1, { thorns: 0.35 }], g_shock: [1, { shock: 1 }], g_iron: [1, { maxHp: 40 }],
    g_steady: [2, { steady: 0.25 }], g_fort: [2, { armor: 0.08, maxHp: 25 }], g_rally: [2, { rally: 0.02 }], g_aegis: [2, { aegis: 1 }], g_stand: [2, { lastStand: 1 }], g_wrath: [3, { wrath: 1 }],
    a_boots: [1, { spdMul: 0.12 }], a_focus: [1, { cdr: 0.1 }], a_greed: [1, { goldMul: 0.3 }], a_arcana: [1, { arcana: 0.2 }], a_blade: [1, { sblade: 3 }], a_haggle: [1, { haggle: 0.2 }],
    a_static: [2, { static: 1 }], a_harvest: [2, { harvest: 0.4 }], a_alch: [2, { alchemy: 1 }], a_arch: [2, { arcana: 0.35, cdr: 0.08 }], a_wild: [2, { wild: 0.2 }], a_echo: [3, { echo: 1 }] },
};

// ---------------------------------------------------------------- foes
// kind: melee walks up and hits; ranged keeps its distance and shoots; slam winds up a big
// circle hit (swipe out of it!); caster drops a burning circle where you stand.
const FOES = {
  slime: { n: 'Slime', hp: 20, dmg: 4, spd: 0.85, r: 0.34, col: '#7ee05a', kind: 'melee', rate: 1.4, xp: 3, gold: 1 },
  bat: { n: 'Bat', hp: 11, dmg: 3, spd: 2.5, r: 0.26, col: '#b48cff', kind: 'melee', fly: true, rate: 1, xp: 2, gold: 1 },
  skel: { n: 'Skeleton', hp: 34, dmg: 6, spd: 1.2, r: 0.36, col: '#e8e2cf', kind: 'melee', rate: 1.2, xp: 5, gold: 2 },
  archer: { n: 'Goblin Archer', hp: 22, dmg: 6, spd: 1.1, r: 0.33, col: '#d9a35a', kind: 'ranged', range: 4.6, rate: 2.4, xp: 5, gold: 2 },
  brute: { n: 'Ogre', hp: 110, dmg: 24, spd: 0.75, r: 0.6, col: '#c46a4a', kind: 'slam', slamR: 1.7, wind: 1.05, rate: 3.3, xp: 14, gold: 5 },
  cultist: { n: 'Cultist', hp: 38, dmg: 17, spd: 1, r: 0.36, col: '#d14a8c', kind: 'caster', range: 5.2, castR: 1.25, wind: 1.25, rate: 4.4, xp: 9, gold: 3 },
  colossus: { n: 'Bone Colossus', hp: 460, dmg: 26, spd: 0.6, r: 1.05, col: '#e8e2cf', kind: 'slam', slamR: 2.5, wind: 1.15, rate: 3.4, summon: 9, summonType: 'skel', boss: true, xp: 70, gold: 60 },
  witch: { n: 'Cinder Witch', hp: 560, dmg: 20, spd: 0.9, r: 0.72, col: '#ff6a3d', kind: 'witch', range: 5.5, castR: 1.35, wind: 1.25, rate: 3.2, boss: true, xp: 90, gold: 80 },
  king: { n: 'The Hollow King', hp: 820, dmg: 28, spd: 0.7, r: 1.0, col: '#a98bff', kind: 'king', slamR: 2.3, castR: 1.3, wind: 1.1, rate: 2.8, summon: 10, summonType: 'archer', boss: true, xp: 130, gold: 120 },
};
const BOSS_ORDER = ['colossus', 'witch', 'king'];
const hpMul = (n) => 1 + 0.26 * (n - 1) + 0.025 * (n - 1) * (n - 1);
const dmgMul = (n) => 1 + 0.2 * (n - 1);
const THEMES = [
  { name: 'The Old Crypt', floor: [62, 58, 70], gap: '#141218', wall: '#262330', edge: '#5a5468', path: 'rgba(140,115,85,.22)', moss: 'rgba(120,120,140,.12)', torch: '#ffb35a' },
  { name: 'Mossy Halls', floor: [50, 66, 54], gap: '#0d150f', wall: '#1e2b24', edge: '#46664f', path: 'rgba(120,125,70,.22)', moss: 'rgba(90,170,80,.18)', torch: '#ffd27a' },
  { name: 'Ember Depths', floor: [74, 48, 42], gap: '#170a08', wall: '#311712', edge: '#7a3a2a', path: 'rgba(170,90,40,.22)', moss: 'rgba(255,110,40,.14)', torch: '#ff7a3d' },
  { name: 'Crystal Deep', floor: [52, 48, 78], gap: '#0d0b18', wall: '#221d3c', edge: '#62509e', path: 'rgba(130,110,190,.2)', moss: 'rgba(160,120,255,.16)', torch: '#b49bff' },
];

// ---------------------------------------------------------------- run state
let R = null;      // the run: your knight's stats, abilities and gold (saved at camp)
let F = null;      // the floor being played
let state = 'title';
const hero = { x: 5, y: 0, r: 0.38, face: -Math.PI / 2, swing: 0, atkCd: 0, inv: 0, guard: 0, cry: 0, whirl: 0, whirlTick: 0, dash: null, dodgeCd: 0, hurtT: 0, target: null, walk: 0, moving: false, dead: 0,
  aegisT: 0, ripT: 0, sb: 0, wrath: 0, staticT: 1, echoN: 0, fzTg: null, fzN: 0 };
const cds = {};
function newRunState() {
  return { floor: 1, gold: 0, potions: 1, xp: 0, level: 1, kills: 0, maxHp: 100, hp: 100, atk: 12, aspdMul: 1, dmgMul: 1, crit: 0.05, leech: 0, cdr: 0, arcana: 0,
    spdMul: 1, goldMul: 1, thorns: 0, regen: 0, armor: 0, critMul: 0, cleave: 0, lastStand: 0, alchemy: 0,
    riposte: 0, brutal: 0, frenzy: 0, exec: 0, dance: 0, shock: 0, steady: 0, rally: 0, aegis: 0, wrath: 0, sblade: 0, static: 0, harvest: 0, wild: 0, haggle: 0, echo: 0, owned: {}, slots: [null, null, null],
    sp: 0, tree: { root: 1 }, treeV: TREE_V, elixirs: 0, buys: { stone: 0, amulet: 0 }, camp: null };
}
const xpNeed = (l) => 16 + 14 * (l - 1) + 2 * (l - 1) * (l - 1);
function save() { try { if (R) localStorage.setItem(SAVE_KEY, JSON.stringify(R)); } catch (e) { /* ignore */ } }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }
function loadSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.owned ? fixRun(Object.assign(newRunState(), { treeV: 0 }, d)) : null; } catch (e) { return null; } }
// older runs could carry 4 abilities (and Dash): keep the first 3 that still exist
function fixRun(r) {
  const keep = (r.slots || []).filter((id) => id && ABIL[id] && r.owned[id]).slice(0, SLOTS), owned = {};
  keep.forEach((id) => { owned[id] = r.owned[id]; });
  r.owned = owned; r.slots = [...keep, ...Array(SLOTS - keep.length).fill(null)];
  if (r.camp) r.camp.offers = (r.camp.offers || []).filter((id) => ABIL[id]);
  // level-up blessings became skill points
  r.sp = (r.sp || 0) + (r.perksDue || 0); r.perksDue = 0; r.tree = r.tree || {};
  // traits from an older tree are refunded
  if ((r.treeV || 0) < TREE_V) {
    for (const id of Object.keys(r.tree)) { const o = OLD_TREE[2][id] || OLD_TREE[1][id]; if (o) { applyAdd(r, o[1], -1); r.sp += o[0]; } }
    r.tree = {}; r.treeV = TREE_V;
  }
  for (const id of Object.keys(r.tree)) if (!NODE[id]) delete r.tree[id];
  r.tree.root = 1;
  r.hp = Math.max(1, r.hp);
  return r;
}

// ---------------------------------------------------------------- the floor
function pathX(y) { return clamp(5 + 2.1 * Math.sin(y * 0.11 + F.ph) + 0.7 * Math.sin(y * 0.27 + F.ph2), 2.4, 7.6); }
function wallL(y) { return 0.62 + 0.2 * Math.sin(y * 1.3 + F.ph) + 0.1 * Math.sin(y * 3.1 + F.ph2); }
function wallR(y) { return WW - 0.62 - 0.2 * Math.sin(y * 1.1 + F.ph2) - 0.1 * Math.sin(y * 2.7 + F.ph); }
function genFloor(n) {
  const seed = Math.floor(Math.random() * 1e9), rng = mulberry(seed), boss = n % 5 === 0;
  const len = 52 + Math.min(n, 20) * 3 + (boss ? 10 : 0);
  F = { n, seed, len, boss, ph: rng() * 6, ph2: rng() * 6, theme: THEMES[Math.floor((n - 1) / 5) % THEMES.length], foes: [], loot: [], shots: [], fx: [], tele: [], chests: [], allies: [],
    t: 0, packs: 0, doorOpen: !boss, chunks: new Map(), torches: [], bossFoe: null, exitT: 0 };
  // packs along the path, the odd chest, and a boss at the end of every 5th floor
  const pool = ['slime', 'bat'];
  if (n >= 2) pool.push('skel');
  if (n >= 3) pool.push('archer');
  if (n >= 4) pool.push('brute');
  if (n >= 6) pool.push('cultist');
  let y = -11, k = 0;
  const lastY = -len + (boss ? 17 : 9);
  while (y > lastY) {
    const px = pathX(y);
    const first = n <= 3 && k === 1;     // the first floors always hand you a spell early
    if (first || (k > 1 && rng() < 0.17)) {
      F.chests.push({ x: clamp(px + (rng() < 0.5 ? -1 : 1) * (1.3 + rng() * 1.4), 1.4, 8.6), y, open: false, scroll: first });
      if (rng() < 0.5) spawnPack(pool, px, y - 1.5, 2, rng);
    } else {
      const size = Math.min(8, 3 + Math.floor(n / 3) + Math.floor(rng() * 2));
      spawnPack(pool, px, y, size, rng);
    }
    y -= 9 + rng() * 5; k++;
  }
  if (boss) {
    const type = BOSS_ORDER[(n / 5 - 1) % BOSS_ORDER.length];
    const b = mkFoe(type, pathX(-len + 8), -len + 8, false); b.aggro = 7.5; b.pack = -1;
    F.foes.push(b); F.bossFoe = b;
  }
  // a shop or forge (and sometimes a spring) off to one side of the path
  // one stop a floor at most: a merchant, a blacksmith or a spring (the boss floor gets a spring)
  const roll = rng(), kinds = boss ? ['spring'] : n === 1 ? ['shop'] : [roll < 0.38 ? 'shop' : roll < 0.7 ? 'forge' : 'spring'];
  const fracs = boss ? [0.45] : [0.55 + rng() * 0.2];
  F.places = kinds.map((kind, i) => {
    const y = -len * fracs[i], px = pathX(y), left = px - PLACE_OFF >= 1.2, right = px + PLACE_OFF <= 8.8;
    const dir = left && right ? (rng() < 0.5 ? -1 : 1) : left ? -1 : 1;
    return { kind, x: clamp(px + dir * PLACE_OFF, 1.2, 8.8), y, used: false, sold: [] };
  });
  for (let ty = -4, side = 0; ty > -len + 3; ty -= 6, side ^= 1) F.torches.push({ x: side ? wallR(ty) - 0.05 : wallL(ty) + 0.05, y: ty, side, ph: rng() * 10 });
  // two torches either side of the great door
  { const dx = pathX(-len); F.torches.push({ x: dx - 1.75, y: -len - 1.3, side: 0, ph: rng() * 10 }, { x: dx + 1.75, y: -len - 1.3, side: 1, ph: rng() * 10 }); }
  F.critters = []; F.critT = 3;
}
function spawnPack(pool, px, y, size, rng) {
  const id = ++F.packs, main = pool[Math.floor(rng() * pool.length)], second = pool[Math.floor(rng() * pool.length)];
  const eliteAt = rng() < Math.min(0.4, 0.1 + F.n * 0.025) ? Math.floor(rng() * size) : -1;
  for (let i = 0; i < size; i++) {
    let type = i % 3 === 2 ? second : main;
    if (type === 'brute' && i > 0) type = 'slime';                  // one ogre per pack is plenty
    if (type === 'cultist' && i > 1) type = 'skel';
    const f = mkFoe(type, clamp(px + (rng() - 0.5) * 5, 1.2, 8.8), y + (rng() - 0.5) * 3, i === eliteAt);
    f.pack = id; F.foes.push(f);
  }
}
function mkFoe(type, x, y, elite) {
  const d = FOES[type], n = F.n, hm = hpMul(n) * (elite ? 2.8 : 1) * (d.boss ? 1 + 0.5 * Math.floor((n - 5) / 15) : 1);
  return { type, d, x, y, hp: d.hp * hm, maxHp: d.hp * hm, dmg: d.dmg * dmgMul(n) * (elite ? 1.35 : 1), r: d.r * (elite ? 1.22 : 1), elite, boss: !!d.boss,
    awake: false, aggro: d.kind === 'ranged' || d.kind === 'caster' ? 6 : 4.8, cd: rnd(0.4, 1.4), wind: 0, frz: 0, slow: 0, hitT: 0, atkT: 0, kx: 0, ky: 0,
    ph: Math.random() * TAU, summonT: d.summon || 0, blinkT: 4, face: Math.PI / 2, pack: 0, dead: false };
}

// ---------------------------------------------------------------- layout and camera
let W = 0, H = 0, dpr = 1, T = 40, offX = 0, camY = 0, shake = 0;
function layout() {
  dpr = Math.min(window.devicePixelRatio || 1, 3); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  T = Math.min(W / WW, 62); offX = (W - WW * T) / 2;
  if (F) F.chunks.clear();
  placePad();
}
window.addEventListener('resize', layout);
const sx = (x) => offX + x * T, sy = (y) => (y - camY) * T;
const camTarget = () => (state === 'exit' ? Math.max(hero.y, -F.len + 0.9) : hero.y) - (H * 0.56) / T;   // hold still on the door while he goes through

// ---------------------------------------------------------------- drawing: the dungeon floor
function drawChunk(i) {
  const c = document.createElement('canvas'), ph = Math.round(CH * T * dpr);
  c.width = cv.width; c.height = ph;
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const th = F.theme, y0 = i * CH, rng = mulberry(F.seed + i * 7919);
  const X = (x) => offX + x * T, Y = (y) => (y - y0) * T;
  g.fillStyle = '#050407'; g.fillRect(0, 0, W, CH * T);
  // flagstones, every row shifted half a stone
  g.fillStyle = th.gap; g.fillRect(X(0), 0, WW * T, CH * T);
  const [fr, fg, fb] = th.floor;
  for (let r = 0; r < CH; r++) {
    const off = (r + i * CH) % 2 ? 0.5 : 0;
    for (let q = -1; q < WW + 1; q++) {
      const j = 1 + (rng() - 0.5) * 0.16, x = X(q + off) + 1, y = Y(y0 + r) + 1;
      g.fillStyle = `rgb(${Math.round(fr * j)},${Math.round(fg * j)},${Math.round(fb * j)})`;
      g.fillRect(x, y, T - 2, T - 2);
      g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, y, T - 2, 1.5);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + T - 3.5, T - 2, 1.5);
    }
  }
  // a worn trail where everyone walks
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [w, a] of [[2.8, 0.5], [1.6, 1]]) {
    g.strokeStyle = th.path; g.globalAlpha = a; g.lineWidth = w * T; g.beginPath();
    for (let y = y0 - 1; y <= y0 + CH + 1; y += 0.25) (y === y0 - 1 ? g.moveTo(X(pathX(y)), Y(y)) : g.lineTo(X(pathX(y)), Y(y)));
    g.stroke();
  }
  g.globalAlpha = 1;
  // cracks, moss, bones and pebbles
  for (let k = 0; k < 7; k++) {
    let x = 1 + rng() * 8, y = y0 + rng() * CH;
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(X(x), Y(y));
    for (let s = 0; s < 4; s++) { x += (rng() - 0.5) * 0.7; y += (rng() - 0.5) * 0.7; g.lineTo(X(x), Y(y)); }
    g.stroke();
  }
  for (let k = 0; k < 5; k++) { const x = 1 + rng() * 8, y = y0 + rng() * CH, r = 0.3 + rng() * 0.6; g.fillStyle = th.moss; g.beginPath(); g.ellipse(X(x), Y(y), r * T, r * T * 0.6, rng() * 3, 0, TAU); g.fill(); }
  for (let k = 0; k < 2; k++) if (rng() < 0.6) {
    const x = 1.2 + rng() * 7.6, y = y0 + rng() * CH, a = rng() * 3;
    g.strokeStyle = 'rgba(225,215,190,.55)'; g.lineWidth = Math.max(2, T * 0.07); g.beginPath(); g.moveTo(X(x) - Math.cos(a) * T * 0.25, Y(y) - Math.sin(a) * T * 0.25); g.lineTo(X(x) + Math.cos(a) * T * 0.25, Y(y) + Math.sin(a) * T * 0.25); g.stroke();
    g.fillStyle = 'rgba(225,215,190,.55)'; for (const s of [-1, 1]) { g.beginPath(); g.arc(X(x) + s * Math.cos(a) * T * 0.28, Y(y) + s * Math.sin(a) * T * 0.28, T * 0.06, 0, TAU); g.fill(); }
    if (rng() < 0.4) { g.fillStyle = 'rgba(225,215,190,.5)'; g.beginPath(); g.arc(X(x + 0.5), Y(y + 0.2), T * 0.13, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(X(x + 0.45), Y(y + 0.18), 2, 2); g.fillRect(X(x + 0.53), Y(y + 0.18), 2, 2); }
  }
  for (let k = 0; k < 6; k++) { const x = 1 + rng() * 8, y = y0 + rng() * CH; g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(X(x), Y(y) + 1.5, T * 0.07, 0, TAU); g.fill(); g.fillStyle = 'rgba(160,155,175,.35)'; g.beginPath(); g.arc(X(x), Y(y), T * 0.07, 0, TAU); g.fill(); }
  // props along the walls, so every stretch of corridor looks a bit different
  const ti = THEMES.indexOf(th);
  for (let k = 0; k < 3; k++) {
    if (rng() < 0.25) continue;
    const side = rng() < 0.5 ? 0 : 1, y = y0 + 0.6 + rng() * (CH - 1.2), edge = side ? wallR(y) : wallL(y);
    const x = edge + (side ? -1 : 1) * (0.55 + rng() * 0.35), kind = rng();
    if (Math.abs(x - pathX(y)) < 1.4) continue;   // keep the trail clear
    drawProp(g, X(x), Y(y), T, kind, ti, rng, side);
  }
  // rough rock walls on both sides
  for (const side of [0, 1]) {
    g.beginPath();
    const edge = side ? wallR : wallL, outer = side ? X(WW) + 400 : X(0) - 400;
    g.moveTo(outer, Y(y0 - 0.5));
    for (let y = y0 - 0.5; y <= y0 + CH + 0.5; y += 0.25) g.lineTo(X(edge(y)), Y(y));
    g.lineTo(outer, Y(y0 + CH + 0.5)); g.closePath();
    g.fillStyle = th.wall; g.fill();
    g.save(); g.clip();
    for (let k = 0; k < 9; k++) {
      const y = y0 + rng() * CH, x = edge(y) + (side ? 1 : -1) * (0.15 + rng() * 0.5), r = (0.25 + rng() * 0.3) * T;
      g.fillStyle = `rgba(255,255,255,${0.03 + rng() * 0.05})`; g.beginPath(); g.ellipse(X(x), Y(y), r, r * 0.8, rng() * 3, 0, TAU); g.fill();
    }
    g.restore();
    g.strokeStyle = th.edge; g.lineWidth = 2; g.beginPath();
    for (let y = y0 - 0.5; y <= y0 + CH + 0.5; y += 0.25) (y === y0 - 0.5 ? g.moveTo(X(edge(y)), Y(y)) : g.lineTo(X(edge(y)), Y(y)));
    g.stroke();
    // a dark lip of shadow at the foot of the wall
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = T * 0.25; g.beginPath();
    for (let y = y0 - 0.5; y <= y0 + CH + 0.5; y += 0.25) { const x = edge(y) + (side ? -0.14 : 0.14); (y === y0 - 0.5 ? g.moveTo(X(x), Y(y)) : g.lineTo(X(x), Y(y))); }
    g.stroke();
    // banners and cobwebs hung on the wall
    if (rng() < 0.55) {
      const y = y0 + 1 + rng() * (CH - 2), x = edge(y) + (side ? 0.05 : -0.05), col = ['#7a1f2b', '#1f3f7a', '#2f6a3a', '#6a4a1f'][Math.floor(rng() * 4)];
      const bx = X(x) + (side ? T * 0.02 : -T * 0.02), by = Y(y), bw = T * 0.16, bh = T * 0.95;
      g.fillStyle = '#2a2218'; g.fillRect(bx - bw * 1.4, by - bh / 2 - 3, bw * 2.8, 3);
      g.fillStyle = col; g.beginPath(); g.moveTo(bx - bw, by - bh / 2); g.lineTo(bx + bw, by - bh / 2); g.lineTo(bx + bw, by + bh / 2); g.lineTo(bx, by + bh / 2 - bw); g.lineTo(bx - bw, by + bh / 2); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,215,140,.55)'; g.beginPath(); g.arc(bx, by - bh * 0.1, bw * 0.45, 0, TAU); g.fill();
    }
    if (rng() < 0.35) {
      const y = y0 + rng() * CH, x = edge(y), cx = X(x), cy = Y(y), r = T * (0.45 + rng() * 0.3), dir = side ? -1 : 1;
      g.strokeStyle = 'rgba(220,220,235,.22)'; g.lineWidth = 1;
      for (let a = 0; a < 5; a++) { const ang = (-0.5 + a / 4) * Math.PI * 0.9; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + dir * Math.cos(ang) * r, cy + Math.sin(ang) * r); g.stroke(); }
      for (let q = 1; q <= 3; q++) { g.beginPath(); for (let a = 0; a < 5; a++) { const ang = (-0.5 + a / 4) * Math.PI * 0.9, rr = r * q / 3.4; (a ? g.lineTo : g.moveTo).call(g, cx + dir * Math.cos(ang) * rr, cy + Math.sin(ang) * rr); } g.stroke(); }
    }
  }
  return c;
}

// one prop by the wall: a barrel, crates, a broken pillar, a skull pile, or something from this theme
function drawProp(g, x, y, T, kind, ti, rng, side) {
  const sh = () => { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + T * 0.22, T * 0.36, T * 0.12, 0, 0, TAU); g.fill(); };
  if (kind < 0.2) {   // barrel
    sh(); g.fillStyle = '#6b4424'; g.beginPath(); g.ellipse(x, y, T * 0.26, T * 0.26, 0, 0, TAU); g.fill();
    g.strokeStyle = '#3a2414'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, T * 0.26, 0, TAU); g.stroke(); g.beginPath(); g.arc(x, y, T * 0.17, 0, TAU); g.stroke();
    g.fillStyle = '#8a6036'; g.beginPath(); g.arc(x - T * 0.05, y - T * 0.05, T * 0.08, 0, TAU); g.fill();
  } else if (kind < 0.38) {   // crates
    sh(); for (const [dx, dy, s] of [[-0.12, 0.05, 0.42], [0.2, -0.12, 0.32]]) {
      const w = T * s; g.fillStyle = '#7a5530'; g.fillRect(x + dx * T - w / 2, y + dy * T - w / 2, w, w);
      g.strokeStyle = '#3f2a14'; g.lineWidth = 1.6; g.strokeRect(x + dx * T - w / 2, y + dy * T - w / 2, w, w);
      g.beginPath(); g.moveTo(x + dx * T - w / 2, y + dy * T - w / 2); g.lineTo(x + dx * T + w / 2, y + dy * T + w / 2); g.stroke();
    }
  } else if (kind < 0.54) {   // a broken pillar
    sh(); g.fillStyle = '#4a4458'; g.beginPath(); g.arc(x, y, T * 0.3, 0, TAU); g.fill();
    g.fillStyle = '#6a6478'; g.beginPath(); g.arc(x, y - T * 0.04, T * 0.24, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - T * 0.1, y - T * 0.2); g.lineTo(x + T * 0.04, y); g.lineTo(x - T * 0.02, y + T * 0.15); g.stroke();
    g.fillStyle = '#5a5468'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + (rng() - 0.5) * T * 0.9, y + T * 0.25 + rng() * T * 0.2, T * (0.05 + rng() * 0.05), 0, TAU); g.fill(); }
  } else if (kind < 0.68) {   // skulls and bones
    g.fillStyle = 'rgba(225,215,190,.75)';
    for (let i = 0; i < 3; i++) { const px = x + (i - 1) * T * 0.17, py = y + (i % 2) * T * 0.08; g.beginPath(); g.arc(px, py, T * 0.1, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(px - T * 0.05, py - T * 0.01, T * 0.035, T * 0.035); g.fillRect(px + T * 0.015, py - T * 0.01, T * 0.035, T * 0.035); g.fillStyle = 'rgba(225,215,190,.75)'; }
    g.strokeStyle = 'rgba(225,215,190,.6)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - T * 0.3, y + T * 0.2); g.lineTo(x + T * 0.25, y + T * 0.12); g.stroke();
  } else {   // something that belongs to this part of the dungeon
    if (ti === 1) {   // mushrooms and ferns
      for (let i = 0; i < 4; i++) { const px = x + (rng() - 0.5) * T * 0.6, py = y + (rng() - 0.5) * T * 0.4, r = T * (0.07 + rng() * 0.07); g.fillStyle = '#e8e0c8'; g.fillRect(px - r * 0.25, py, r * 0.5, r * 1.1); g.fillStyle = rng() < 0.5 ? '#c84a3a' : '#d8a04a'; g.beginPath(); g.arc(px, py, r, Math.PI, 0); g.fill(); }
      g.strokeStyle = '#4a8a3a'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.4; g.beginPath(); g.moveTo(x, y + T * 0.25); g.quadraticCurveTo(x + Math.cos(a) * T * 0.2, y + Math.sin(a) * T * 0.2, x + Math.cos(a) * T * 0.4, y + T * 0.05 + Math.sin(a) * T * 0.35); g.stroke(); }
    } else if (ti === 2) {   // a glowing crack of lava
      g.strokeStyle = '#ff7a2a'; g.lineWidth = 3; g.shadowColor = '#ff5a1a'; g.shadowBlur = 10; g.beginPath(); g.moveTo(x - T * 0.4, y); for (let i = 1; i <= 4; i++) g.lineTo(x - T * 0.4 + i * T * 0.2, y + (rng() - 0.5) * T * 0.3); g.stroke(); g.shadowBlur = 0;
      g.strokeStyle = '#ffd27a'; g.lineWidth = 1; g.stroke();
    } else if (ti === 3) {   // crystals
      for (let i = 0; i < 3; i++) { const px = x + (i - 1) * T * 0.16, h = T * (0.3 + rng() * 0.3), w = T * 0.09; g.fillStyle = i === 1 ? '#b49bff' : '#7a62d8'; g.shadowColor = '#b49bff'; g.shadowBlur = 8; g.beginPath(); g.moveTo(px - w, y + T * 0.15); g.lineTo(px, y + T * 0.15 - h); g.lineTo(px + w, y + T * 0.15); g.closePath(); g.fill(); }
      g.shadowBlur = 0;
    } else {   // an old weapon rack
      sh(); g.strokeStyle = '#5a3a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - T * 0.3, y + T * 0.15); g.lineTo(x + T * 0.3, y + T * 0.15); g.stroke();
      g.strokeStyle = '#a8acb8'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x - T * 0.2 + i * T * 0.2, y + T * 0.15); g.lineTo(x - T * 0.24 + i * T * 0.2, y - T * 0.35); g.stroke(); }
    }
  }
}

// ---------------------------------------------------------------- drawing: characters
function drawKnight(g, x, y, s, face, swing, bob, o = {}) {
  const r = 0.38 * s;
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(0, r * 0.75, r * 1.15, r * 0.45, 0, 0, TAU); g.fill();
  g.translate(0, -bob); g.rotate(face);
  // cape
  const wave = Math.sin(o.t * 8 || 0) * r * 0.15;
  g.fillStyle = '#8a2232'; g.beginPath(); g.moveTo(-r * 0.1, -r * 0.8); g.quadraticCurveTo(-r * 1.4, -r * 0.9 + wave, -r * 1.75, -r * 0.2 + wave);
  g.lineTo(-r * 1.75, r * 0.2 + wave); g.quadraticCurveTo(-r * 1.4, r * 0.9 + wave, -r * 0.1, r * 0.8); g.closePath(); g.fill();
  g.strokeStyle = '#5a1420'; g.lineWidth = 1.5; g.stroke();
  // shield arm
  g.fillStyle = '#6b4a2b'; g.strokeStyle = '#d9b35a'; g.lineWidth = Math.max(1.5, r * 0.12);
  g.beginPath(); g.ellipse(r * 0.35, -r * 0.95, r * 0.5, r * 0.28, 0.25, 0, TAU); g.fill(); g.stroke();
  // sword: swings from the back across the front
  const sa = swing > 0 ? -1.6 + (1 - swing) * 2.6 : 0.35;
  g.save(); g.translate(r * 0.2, r * 0.85); g.rotate(sa);
  g.strokeStyle = '#4a3a2a'; g.lineWidth = r * 0.22; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * 0.15, 0); g.lineTo(r * 0.2, 0); g.stroke();
  g.strokeStyle = '#d9b35a'; g.lineWidth = r * 0.14; g.beginPath(); g.moveTo(r * 0.22, -r * 0.3); g.lineTo(r * 0.22, r * 0.3); g.stroke();
  g.strokeStyle = '#e8eef8'; g.lineWidth = r * 0.17; g.beginPath(); g.moveTo(r * 0.28, 0); g.lineTo(r * 1.55, 0); g.stroke();
  g.strokeStyle = 'rgba(120,140,170,.9)'; g.lineWidth = r * 0.05; g.beginPath(); g.moveTo(r * 0.3, 0); g.lineTo(r * 1.45, 0); g.stroke();
  g.restore();
  if (swing > 0.15) { g.strokeStyle = `rgba(230,240,255,${swing * 0.5})`; g.lineWidth = r * 0.35; g.beginPath(); g.arc(r * 0.2, r * 0.85, r * 1.4, -1.6 + (1 - swing) * 2.6 - 0.9, -1.6 + (1 - swing) * 2.6); g.stroke(); }
  // body and pauldrons
  const body = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  body.addColorStop(0, '#c9d3e3'); body.addColorStop(1, '#6d7890');
  g.fillStyle = body; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.strokeStyle = '#2c3242'; g.lineWidth = 1.5; g.stroke();
  for (const s2 of [-1, 1]) { g.fillStyle = '#a9b4c8'; g.beginPath(); g.arc(-r * 0.05, s2 * r * 0.72, r * 0.36, 0, TAU); g.fill(); g.stroke(); }
  // helmet, visor and plume
  g.fillStyle = '#8d98ae'; g.beginPath(); g.arc(r * 0.12, 0, r * 0.56, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = '#1a1d26'; g.lineWidth = r * 0.14; g.beginPath(); g.moveTo(r * 0.55, -r * 0.28); g.lineTo(r * 0.55, r * 0.28); g.stroke();
  g.strokeStyle = '#d83a4a'; g.lineWidth = r * 0.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * 0.55, 0); g.lineTo(r * 0.3, 0); g.stroke();
  g.restore();
  if (o.flash) { g.save(); g.globalAlpha = o.flash; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - bob, r * 1.05, 0, TAU); g.fill(); g.restore(); }
}
function eyes(g, x, y, r, ang, col = '#fff', pupil = '#111') {
  const fx = Math.cos(ang), fy = Math.sin(ang);
  for (const s of [-1, 1]) {
    const ex = x + fx * r * 0.35 - fy * s * r * 0.33, ey = y + fy * r * 0.35 + fx * s * r * 0.33;
    g.fillStyle = col; g.beginPath(); g.arc(ex, ey, r * 0.2, 0, TAU); g.fill();
    if (pupil) { g.fillStyle = pupil; g.beginPath(); g.arc(ex + fx * r * 0.07, ey + fy * r * 0.07, r * 0.1, 0, TAU); g.fill(); }
  }
}
function drawFoe(g, e, x, y, s, t) {
  const r = e.r * s, d = e.d, ang = e.face, frozen = e.frz > 0;
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.38)'; g.beginPath(); g.ellipse(0, r * (d.fly ? 1.4 : 0.75), r * 1.05, r * 0.4, 0, 0, TAU); g.fill();
  if (e.elite || e.boss) { g.strokeStyle = e.boss ? 'rgba(255,90,90,.55)' : 'rgba(255,210,63,.8)'; g.lineWidth = 2.5; g.setLineDash([5, 4]); g.lineDashOffset = -t * 20; g.beginPath(); g.arc(0, 0, r * 1.35, 0, TAU); g.stroke(); g.setLineDash([]); }
  const lunge = e.atkT > 0 ? Math.sin(e.atkT / 0.25 * Math.PI) * r * 0.35 : 0;
  g.translate(Math.cos(ang) * lunge, Math.sin(ang) * lunge);
  if (!e.awake) g.globalAlpha = 0.92;
  switch (e.type) {
    case 'slime': {
      const w = 1 + Math.sin(t * 5 + e.ph) * 0.08;
      g.fillStyle = '#4fae3a'; g.beginPath(); g.ellipse(0, r * 0.1, r * w, r / w * 0.9, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(190,255,150,.5)'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.25, r * 0.3, r * 0.18, -0.5, 0, TAU); g.fill();
      eyes(g, 0, 0, r, ang); break;
    }
    case 'bat': {
      const flap = Math.sin(t * 22 + e.ph) * 0.6;
      g.translate(0, -r * 0.6);
      g.fillStyle = '#5b3a8a';
      for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(sd * r * 2.1, -r * (0.6 + flap)); g.lineTo(sd * r * 1.5, r * 0.15); g.lineTo(sd * r * 1.0, -r * 0.1); g.lineTo(sd * r * 0.6, r * 0.4); g.closePath(); g.fill(); }
      g.fillStyle = '#7a52b0'; g.beginPath(); g.arc(0, 0, r * 0.7, 0, TAU); g.fill();
      eyes(g, 0, 0, r * 0.8, ang, '#ffe14a', null); break;
    }
    case 'skel': {
      g.strokeStyle = '#cfc8b2'; g.lineWidth = r * 0.14; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(-r * 0.55, k * r * 0.25 + r * 0.25); g.lineTo(r * 0.55, k * r * 0.25 + r * 0.25); g.stroke(); }
      g.save(); g.rotate(ang); g.strokeStyle = '#8a6a4a'; g.lineWidth = r * 0.15; g.beginPath(); g.moveTo(r * 0.3, r * 0.6); g.lineTo(r * 1.2, r * 0.6); g.stroke(); g.restore();
      g.fillStyle = '#ece6d2'; g.beginPath(); g.arc(0, -r * 0.2, r * 0.62, 0, TAU); g.fill();
      g.fillStyle = '#1a1414'; for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * r * 0.24 + Math.cos(ang) * r * 0.08, -r * 0.25 + Math.sin(ang) * r * 0.08, r * 0.16, 0, TAU); g.fill(); }
      g.fillStyle = '#ff5a3a'; for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * r * 0.24 + Math.cos(ang) * r * 0.08, -r * 0.25 + Math.sin(ang) * r * 0.08, r * 0.05, 0, TAU); g.fill(); }
      break;
    }
    case 'archer': {
      g.save(); g.rotate(ang); g.strokeStyle = '#8a5a2a'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(r * 0.4, 0, r * 0.9, -1.1, 1.1); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(r * 0.4 + Math.cos(-1.1) * r * 0.9, Math.sin(-1.1) * r * 0.9); g.lineTo(r * (e.wind > 0 ? 0 : 0.4) + 0, 0); g.lineTo(r * 0.4 + Math.cos(1.1) * r * 0.9, Math.sin(1.1) * r * 0.9); g.stroke(); g.restore();
      g.fillStyle = '#6a4a2a'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.fillStyle = '#7fb04a'; g.beginPath(); g.arc(Math.cos(ang) * r * 0.25, Math.sin(ang) * r * 0.25, r * 0.55, 0, TAU); g.fill();
      for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(Math.cos(ang + sd * 1.2) * r * 0.5, Math.sin(ang + sd * 1.2) * r * 0.5); g.lineTo(Math.cos(ang + sd * 1.6) * r * 1.2, Math.sin(ang + sd * 1.6) * r * 1.2); g.lineTo(Math.cos(ang + sd * 0.9) * r * 0.7, Math.sin(ang + sd * 0.9) * r * 0.7); g.fill(); }
      eyes(g, Math.cos(ang) * r * 0.2, Math.sin(ang) * r * 0.2, r * 0.7, ang, '#ffe14a'); break;
    }
    case 'brute': case 'colossus': {
      const bone = e.type === 'colossus';
      g.save(); g.rotate(ang);
      g.fillStyle = bone ? '#d8d0b8' : '#7a5236';
      g.beginPath(); g.ellipse(r * 0.9, r * 0.7, r * 0.55, r * 0.3, e.wind > 0 ? -1.2 : 0.2, 0, TAU); g.fill();
      g.restore();
      const body = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      body.addColorStop(0, bone ? '#f4efe0' : '#e08a66'); body.addColorStop(1, bone ? '#9a927e' : '#8a4232');
      g.fillStyle = body; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      if (bone) { g.strokeStyle = '#7a725e'; g.lineWidth = r * 0.07; for (let k = -1; k <= 1; k++) { g.beginPath(); g.arc(0, r * 0.2, r * (0.45 + k * 0.15), 0.4, Math.PI - 0.4); g.stroke(); } }
      g.fillStyle = bone ? '#ece6d2' : '#b8664a'; g.beginPath(); g.arc(Math.cos(ang) * r * 0.45, Math.sin(ang) * r * 0.45, r * 0.42, 0, TAU); g.fill();
      eyes(g, Math.cos(ang) * r * 0.5, Math.sin(ang) * r * 0.5, r * 0.45, ang, bone ? '#ff5a3a' : '#fff', bone ? null : '#111');
      if (!bone) { g.fillStyle = '#fff'; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(Math.cos(ang) * r * 0.8 - Math.sin(ang) * sd * r * 0.15, Math.sin(ang) * r * 0.8 + Math.cos(ang) * sd * r * 0.15); g.lineTo(Math.cos(ang) * r * 0.95 - Math.sin(ang) * sd * r * 0.12, Math.sin(ang) * r * 0.95 + Math.cos(ang) * sd * r * 0.12); g.lineTo(Math.cos(ang) * r * 0.8 - Math.sin(ang) * sd * r * 0.05, Math.sin(ang) * r * 0.8 + Math.cos(ang) * sd * r * 0.05); g.fill(); } }
      break;
    }
    case 'cultist': case 'witch': case 'king': {
      const robe = e.type === 'cultist' ? '#6a1a4a' : e.type === 'witch' ? '#5a1a12' : '#2a1f4a';
      const glow = e.type === 'cultist' ? '#ff4ab0' : e.type === 'witch' ? '#ff7a3d' : '#a98bff';
      g.fillStyle = robe; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, rr = r * (1 + (k % 2) * 0.12); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill();
      g.fillStyle = '#120a16'; g.beginPath(); g.arc(Math.cos(ang) * r * 0.25, Math.sin(ang) * r * 0.25, r * 0.55, 0, TAU); g.fill();
      eyes(g, Math.cos(ang) * r * 0.3, Math.sin(ang) * r * 0.3, r * 0.55, ang, glow, null);
      const orb = 0.85 + 0.15 * Math.sin(t * 6 + e.ph);
      g.save(); g.shadowColor = glow; g.shadowBlur = r * 0.8; g.fillStyle = glow;
      g.beginPath(); g.arc(Math.cos(ang + 1) * r * 0.95, Math.sin(ang + 1) * r * 0.95, r * 0.22 * orb, 0, TAU); g.fill(); g.restore();
      if (e.type === 'king') { g.fillStyle = '#ffd23f'; g.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.35; g.lineTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75 - r * 0.1); g.lineTo(Math.cos(a + 0.17) * r * 0.55, Math.sin(a + 0.17) * r * 0.55 - r * 0.1); } g.closePath(); g.fill(); }
      if (e.type === 'witch') { g.fillStyle = '#2a0c08'; g.beginPath(); g.moveTo(-r * 0.75, -r * 0.25); g.lineTo(r * 0.75, -r * 0.25); g.lineTo(r * 0.1, -r * 1.35); g.closePath(); g.fill(); }
      break;
    }
  }
  g.globalAlpha = 1;
  if (!e.awake && !e.boss) { g.fillStyle = 'rgba(220,225,255,.7)'; g.font = `700 ${Math.round(r * 0.75)}px "Exo 2", sans-serif`; g.textAlign = 'center'; g.fillText('z', r * 0.8, -r * 0.9 - Math.sin(t * 2 + e.ph) * r * 0.2); }
  if (frozen) { g.fillStyle = 'rgba(170,230,255,.45)'; g.strokeStyle = 'rgba(220,245,255,.9)'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; g.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2); } g.closePath(); g.fill(); g.stroke(); }
  if (e.hitT > 0) { g.globalAlpha = e.hitT / 0.12 * 0.7; g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.globalAlpha = 1; }
  g.restore();
}
function drawWolf(g, a, x, y, s, t) {
  const r = 0.3 * s;
  g.save(); g.translate(x, y); g.globalAlpha = Math.min(1, a.t * 2) * 0.85;
  g.shadowColor = '#7dffe0'; g.shadowBlur = r;
  g.rotate(a.face);
  g.fillStyle = '#9fffe8'; g.beginPath(); g.ellipse(-r * 0.3, 0, r * 1.2, r * 0.6, 0, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(r * 0.6, -r * 0.45); g.lineTo(r * 1.5, 0); g.lineTo(r * 0.6, r * 0.45); g.closePath(); g.fill();
  for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(r * 0.7, sd * r * 0.25); g.lineTo(r * 0.55, sd * r * 0.75); g.lineTo(r * 0.95, sd * r * 0.3); g.fill(); }
  g.beginPath(); g.moveTo(-r * 1.4, 0); g.quadraticCurveTo(-r * 2, Math.sin(t * 10) * r * 0.5, -r * 2.2, Math.sin(t * 10 + 1) * r * 0.3); g.lineWidth = r * 0.3; g.strokeStyle = '#9fffe8'; g.stroke();
  g.restore();
}
function drawLoot(g, l, x, y, t) {
  const bob = Math.sin(t * 4 + l.ph) * T * 0.06;
  g.save(); g.translate(x, y - bob - (l.z || 0) * T);
  if (l.kind === 'coin') {
    const w = Math.abs(Math.cos(t * 5 + l.ph));
    g.fillStyle = '#b8860b'; g.beginPath(); g.ellipse(0, 0, T * 0.13 * Math.max(0.25, w), T * 0.13, 0, 0, TAU); g.fill();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(0, -1, T * 0.11 * Math.max(0.2, w), T * 0.11, 0, 0, TAU); g.fill();
  } else if (l.kind === 'heart') {
    g.fillStyle = '#ff4a6a'; g.shadowColor = '#ff4a6a'; g.shadowBlur = 10; const s = T * 0.2;
    g.beginPath(); g.moveTo(0, s * 0.9); g.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.6, -s * 1.1, 0, -s * 0.35); g.bezierCurveTo(s * 0.6, -s * 1.1, s * 1.4, -s * 0.1, 0, s * 0.9); g.fill();
  } else if (l.kind === 'potion') {
    const s = T * 0.24; g.shadowColor = '#ff4a6a'; g.shadowBlur = 10;
    g.fillStyle = '#d9d2c0'; g.fillRect(-s * 0.25, -s * 1.1, s * 0.5, s * 0.4);
    g.fillStyle = '#e8304a'; g.beginPath(); g.arc(0, 0, s * 0.65, 0, TAU); g.fill(); g.fillRect(-s * 0.22, -s * 0.8, s * 0.44, s * 0.5);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(-s * 0.22, -s * 0.15, s * 0.16, 0, TAU); g.fill();
  } else if (l.kind === 'scroll') {
    const c = ABIL[l.ab].col, s = T * 0.3;
    g.shadowColor = c; g.shadowBlur = 14 + 6 * Math.sin(t * 5);
    g.fillStyle = '#efe2c0'; g.fillRect(-s * 0.7, -s * 0.5, s * 1.4, s);
    g.fillStyle = '#c9b48a'; g.fillRect(-s * 0.85, -s * 0.6, s * 0.3, s * 1.2); g.fillRect(s * 0.55, -s * 0.6, s * 0.3, s * 1.2);
    g.shadowBlur = 0; g.fillStyle = c; g.beginPath(); g.arc(0, 0, s * 0.28, 0, TAU); g.fill();
  }
  g.restore();
}
function drawChest(g, c, x, y) {
  const s = T * 0.42;
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(0, s * 0.75, s * 1.2, s * 0.35, 0, 0, TAU); g.fill();
  g.fillStyle = '#6b4220'; g.fillRect(-s, -s * 0.4, s * 2, s * 1.1);
  g.fillStyle = '#d9b35a'; g.fillRect(-s, -s * 0.4, s * 0.18, s * 1.1); g.fillRect(s * 0.82, -s * 0.4, s * 0.18, s * 1.1);
  if (c.open) {
    g.fillStyle = '#3a220e'; g.fillRect(-s * 0.85, -s * 0.5, s * 1.7, s * 0.3);
    g.fillStyle = '#7a4a24'; g.fillRect(-s, -s * 1.3, s * 2, s * 0.6);
  } else {
    g.fillStyle = '#8a5a2c'; g.beginPath(); g.moveTo(-s, -s * 0.4); g.quadraticCurveTo(0, -s * 1.25, s, -s * 0.4); g.closePath(); g.fill();
    g.fillStyle = '#d9b35a'; g.fillRect(-s * 0.14, -s * 0.55, s * 0.28, s * 0.4);
    g.save(); g.globalAlpha = 0.25 + 0.2 * Math.sin(F.t * 3); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(0, -s * 0.2, s * 1.4, 0, TAU); g.fill(); g.restore();
  }
  g.restore();
}
function drawPlace(g, p, X, Y) {
  const P = PLACES[p.kind], s = T * 0.5, t = F.t;
  g.save(); g.translate(X, Y);
  if (p.used) g.globalAlpha = 0.45;
  // the spot to land on
  g.fillStyle = hexA(P.col, 0.1); g.strokeStyle = hexA(P.col, p.used ? 0.3 : 0.55 + 0.3 * Math.sin(t * 4)); g.lineWidth = 2.5;
  g.setLineDash([6, 5]); g.lineDashOffset = -t * 12; g.beginPath(); g.arc(0, 0, T * 0.85, 0, TAU); g.fill(); g.stroke(); g.setLineDash([]);
  if (!p.used) { g.strokeStyle = hexA(P.col, 0.16 + 0.08 * Math.sin(t * 3)); g.lineWidth = 1.5; g.setLineDash([2, 7]); g.beginPath(); g.arc(0, 0, T * PLACE_PULL, 0, TAU); g.stroke(); g.setLineDash([]); }
  if (p.kind === 'shop') {
    g.fillStyle = '#6b4220'; g.fillRect(-s, -s * 0.1, s * 2, s * 0.8);               // counter
    g.fillStyle = '#4a2c14'; g.fillRect(-s * 0.95, -s * 1.2, s * 0.14, s * 1.2); g.fillRect(s * 0.81, -s * 1.2, s * 0.14, s * 1.2);
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#f4ead0' : P.col; g.beginPath(); g.moveTo(-s * 1.1 + i * s * 0.44, -s * 1.2); g.lineTo(-s * 1.1 + (i + 1) * s * 0.44, -s * 1.2); g.lineTo(-s * 1.1 + (i + 1) * s * 0.44, -s * 0.8); g.quadraticCurveTo(-s * 1.1 + (i + 0.5) * s * 0.44, -s * 0.6, -s * 1.1 + i * s * 0.44, -s * 0.8); g.fill(); }
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(-s * 0.4, s * 0.05, s * 0.16, 0, TAU); g.fill();
    g.fillStyle = '#e8304a'; g.beginPath(); g.arc(s * 0.35, s * 0.05, s * 0.18, 0, TAU); g.fill();
  } else if (p.kind === 'forge') {
    g.fillStyle = hexA('#ff7a2a', 0.35 + 0.15 * Math.sin(t * 7)); g.beginPath(); g.arc(0, s * 0.1, s * 0.9, 0, TAU); g.fill();
    g.fillStyle = '#3c3f4a'; g.beginPath(); g.moveTo(-s * 0.95, -s * 0.35); g.lineTo(s * 0.7, -s * 0.35); g.quadraticCurveTo(s * 1.15, -s * 0.3, s * 1.1, -s * 0.05); g.lineTo(s * 0.4, 0); g.lineTo(s * 0.3, s * 0.35); g.lineTo(s * 0.55, s * 0.6); g.lineTo(-s * 0.6, s * 0.6); g.lineTo(-s * 0.35, s * 0.35); g.lineTo(-s * 0.45, 0); g.closePath(); g.fill();
    g.fillStyle = '#6a6e7c'; g.fillRect(-s * 0.95, -s * 0.38, s * 1.65, s * 0.12);
    for (let i = 0; i < 3; i++) { const k = (t * 0.8 + i / 3) % 1; g.fillStyle = hexA('#ffb35a', 1 - k); g.beginPath(); g.arc(Math.sin(i * 2.4 + t) * s * 0.5, -s * 0.5 - k * s * 1.2, s * 0.07, 0, TAU); g.fill(); }
  } else {
    g.fillStyle = '#5a5468'; g.beginPath(); g.arc(0, 0, s * 0.95, 0, TAU); g.fill();
    g.fillStyle = '#2a8fd0'; g.beginPath(); g.arc(0, 0, s * 0.72, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(200,240,255,.7)'; g.lineWidth = 1.5;
    for (let i = 0; i < 2; i++) { const k = (t * 0.5 + i / 2) % 1; g.globalAlpha = (p.used ? 0.45 : 1) * (1 - k); g.beginPath(); g.arc(0, 0, s * 0.7 * k, 0, TAU); g.stroke(); }
  }
  g.restore();
}
// The end of every floor: a stone wall across the corridor with a great double door in it.
// Locked (chains) while a boss lives; the knight opens it, walks through, and it shuts behind him.
const doorOpenK = () => {
  if (state !== 'exit') return 0;
  const t = F.exitT;
  if (t < 0.15) return 0;
  if (t < 0.85) { const k = (t - 0.15) / 0.7; return 1 - Math.pow(1 - k, 3); }
  if (t < 2.2) return 1;
  if (t < 2.75) { const k = (t - 2.2) / 0.55; return 1 - k * k; }
  return 0;
};
function drawDoorWall(g) {
  const y = -F.len, Y = sy(y), s = T, th = F.theme;
  if (Y < -s * 4 || Y > H + s * 4) return;
  const top = Y - s * 2.9, X = sx(pathX(y)), dw = s * 1.15, dh = s * 2.25;
  // the wall itself, full width, with stone courses
  g.fillStyle = '#050407'; g.fillRect(0, top - s * 3 - H * 2, W, H * 2);                       // nothing past the wall
  g.fillStyle = th.wall; g.fillRect(0, top - s * 3, W, s * 3 + (Y - top) + s * 0.15);
  g.fillStyle = 'rgba(0,0,0,.25)';
  for (let r = 0; r < 6; r++) {
    const yy = top - s * 0.4 + r * s * 0.55;
    g.fillRect(0, yy, W, 1.5);
    for (let q = -1; q < WW + 1; q++) g.fillRect(sx(q + (r % 2 ? 0.5 : 0)), yy, 1.5, s * 0.55);
  }
  g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, top - s * 0.4, W, 2);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, Y - s * 0.05, W, s * 0.22);                       // shadow at the foot of the wall
  // the doorway: a stone arch, and whatever is beyond it
  const k = doorOpenK(), inT = state === 'exit' ? F.exitT : 0;
  g.save(); g.translate(X, Y);
  g.fillStyle = '#0b0910';
  g.beginPath(); g.moveTo(-dw, 0); g.lineTo(-dw, -dh + dw); g.arc(0, -dh + dw, dw, Math.PI, 0); g.lineTo(dw, 0); g.closePath(); g.fill();
  if (k > 0) {   // warm light from the next floor spills through
    const gl = g.createRadialGradient(0, -dh * 0.55, 2, 0, -dh * 0.4, dh);
    gl.addColorStop(0, `rgba(255,226,160,${0.85 * k})`); gl.addColorStop(1, `rgba(255,150,60,${0.15 * k})`);
    g.fillStyle = gl; g.fill();
    // stairs going down, seen through the door
    g.fillStyle = `rgba(60,40,30,${0.5 * k})`;
    for (let i = 0; i < 4; i++) g.fillRect(-dw * 0.8, -dh * (0.75 - i * 0.16), dw * 1.6, s * 0.06);
  }
  g.restore();
  return { X, Y, dw, dh, k };
}
function drawDoorFront(g, d) {
  if (!d) return;
  const { X, Y, dw, dh, k } = d, s = T, wood = '#5a3a22', dark = '#3a2414', iron = '#6a6e7c';
  g.save(); g.translate(X, Y);
  // two door leaves, hinged at the sides, swinging inward (they get narrower as they turn away)
  g.save();
  g.beginPath(); g.moveTo(-dw, 0); g.lineTo(-dw, -dh + dw); g.arc(0, -dh + dw, dw, Math.PI, 0); g.lineTo(dw, 0); g.closePath(); g.clip();
  for (const side of [-1, 1]) {
    const w = dw * Math.max(0.1, 1 - k * 0.9);
    g.save(); g.translate(side * dw, 0); g.scale(-side, 1);   // hinge at x = 0, the leaf reaches to x = w
    g.fillStyle = k > 0.05 ? dark : wood; g.fillRect(0, -dh - s, w, dh + s);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(w * i / 4, 0); g.lineTo(w * i / 4, -dh); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(w - 1.5, -dh, 1.5, dh);
    g.fillStyle = iron; for (const by of [0.2, 0.66]) g.fillRect(0, -dh * by - s * 0.05, w, s * 0.1);
    g.fillStyle = '#9aa0ae'; for (const by of [0.2, 0.66]) for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(w * (0.2 + i * 0.3), -dh * by, s * 0.035, 0, TAU); g.fill(); }
    if (k < 0.4) { g.strokeStyle = '#c8b27a'; g.lineWidth = 2; g.beginPath(); g.arc(w * 0.8, -dh * 0.42, s * 0.09, 0, TAU); g.stroke(); }
    g.restore();
  }
  g.restore();
  // the seam of light under a closed, unlocked door
  if (k === 0 && F.doorOpen) { g.fillStyle = `rgba(255,210,130,${0.5 + 0.3 * Math.sin(F.t * 3)})`; g.fillRect(-dw * 0.95, -s * 0.05, dw * 1.9, s * 0.07); }
  // stone arch frame and keystone
  g.strokeStyle = '#8a8296'; g.lineWidth = s * 0.16;
  g.beginPath(); g.moveTo(-dw - s * 0.08, 0); g.lineTo(-dw - s * 0.08, -dh + dw); g.arc(0, -dh + dw, dw + s * 0.08, Math.PI, 0); g.lineTo(dw + s * 0.08, 0); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#a39bb0'; g.beginPath(); g.moveTo(-s * 0.16, -dh - s * 0.12); g.lineTo(s * 0.16, -dh - s * 0.12); g.lineTo(s * 0.11, -dh + s * 0.14); g.lineTo(-s * 0.11, -dh + s * 0.14); g.closePath(); g.fill();
  // a boss still lives: chains across and a glowing lock
  if (!F.doorOpen) {
    g.strokeStyle = '#8e8a98'; g.lineWidth = s * 0.07; g.setLineDash([s * 0.12, s * 0.06]);
    for (const sgn of [-1, 1]) { g.beginPath(); g.moveTo(-dw, -dh * (sgn < 0 ? 0.22 : 0.7)); g.lineTo(dw, -dh * (sgn < 0 ? 0.7 : 0.22)); g.stroke(); }
    g.setLineDash([]);
    g.shadowColor = '#ff3b4a'; g.shadowBlur = 12 + 5 * Math.sin(F.t * 4);
    g.fillStyle = '#c23a3a'; g.fillRect(-s * 0.18, -dh * 0.45 - s * 0.14, s * 0.36, s * 0.3);
    g.strokeStyle = '#c23a3a'; g.lineWidth = 3; g.beginPath(); g.arc(0, -dh * 0.45 - s * 0.14, s * 0.12, Math.PI, 0); g.stroke();
    g.shadowBlur = 0;
  }
  g.restore();
}

// ---------------------------------------------------------------- render
function render() {
  const t = F.t;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const shx = shake > 0.3 ? (Math.random() - 0.5) * shake : 0, shy = shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
  ctx.fillStyle = '#050407'; ctx.fillRect(0, 0, cv.width, cv.height);
  // floor chunks (made once, kept while near the camera)
  const i0 = Math.floor(camY / CH), i1 = Math.floor((camY + H / T) / CH);
  for (const k of F.chunks.keys()) if (k < i0 - 2 || k > i1 + 2) F.chunks.delete(k);
  for (let i = i0; i <= i1; i++) {
    if (i * CH > 4 || (i + 1) * CH < -F.len - 6) continue;
    let c = F.chunks.get(i); if (!c) { c = drawChunk(i); F.chunks.set(i, c); }
    ctx.drawImage(c, Math.round(shx * dpr), Math.round(((i * CH - camY) * T + shy) * dpr));
  }
  ctx.setTransform(dpr, 0, 0, dpr, shx * dpr, shy * dpr);
  // where you came in, and the way out
  if (camY + H / T > 0) { ctx.fillStyle = '#050407'; ctx.fillRect(0, sy(2.5), W, H); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(sx(3.5), sy(1.2), T * 3, T * 1.3); }
  const door = drawDoorWall(ctx);
  const inside = state === 'exit' && hero.y < -F.len + 0.15;   // past the threshold: the door is in front of him
  if (inside) { ctx.save(); ctx.globalAlpha = Math.max(0, 1 - (-F.len + 0.15 - hero.y) / 1.3); drawHero(); ctx.restore(); }
  drawDoorFront(ctx, door);
  // danger circles on the ground
  for (const z of F.tele) {
    const k = Math.min(1, z.t / z.wind), X = sx(z.x), Y = sy(z.y), rr = z.r * T;
    ctx.fillStyle = z.friendly ? 'rgba(255,140,60,.12)' : 'rgba(255,40,60,.14)'; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.fill();
    ctx.fillStyle = z.friendly ? 'rgba(255,150,60,.35)' : 'rgba(255,50,70,.38)'; ctx.beginPath(); ctx.arc(X, Y, rr * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = z.friendly ? '#ffae5a' : '#ff3b4a'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]); ctx.lineDashOffset = -t * 30; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const p of F.places) drawPlace(ctx, p, sx(p.x), sy(p.y));
  for (const c of F.chests) drawChest(ctx, c, sx(c.x), sy(c.y));
  for (const l of F.loot) drawLoot(ctx, l, sx(l.x), sy(l.y), t);
  // everyone, back to front
  const list = [];
  for (const e of F.foes) list.push({ y: e.y + (e.d.fly ? 0.6 : 0), f: () => drawFoe(ctx, e, sx(e.x), sy(e.y), T, t) });
  for (const a of F.allies) list.push({ y: a.y, f: () => drawWolf(ctx, a, sx(a.x), sy(a.y), T, t) });
  for (const c of F.critters || []) list.push({ y: c.y, f: () => drawRat(ctx, c, sx(c.x), sy(c.y), T, t) });
  if (!inside) list.push({ y: hero.y, f: drawHero });
  list.sort((a, b) => a.y - b.y).forEach((o) => o.f());
  // shots
  for (const p of F.shots) {
    const X = sx(p.x), Y = sy(p.y);
    if (p.kind === 'arrow') { const a = Math.atan2(p.vy, p.vx); ctx.save(); ctx.translate(X, Y); ctx.rotate(a); ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-T * 0.35, 0); ctx.lineTo(T * 0.2, 0); ctx.stroke(); ctx.fillStyle = '#e8e8f0'; ctx.beginPath(); ctx.moveTo(T * 0.3, 0); ctx.lineTo(T * 0.16, -T * 0.07); ctx.lineTo(T * 0.16, T * 0.07); ctx.fill(); ctx.restore(); }
    else if (p.kind === 'fireball') { ctx.save(); ctx.shadowColor = '#ff7a3d'; ctx.shadowBlur = 16; ctx.fillStyle = '#ffb35a'; ctx.beginPath(); ctx.arc(X, Y, T * 0.24, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff3c0'; ctx.beginPath(); ctx.arc(X, Y, T * 0.11, 0, TAU); ctx.fill(); ctx.restore(); }
  }
  // effects
  for (const f of F.fx) {
    const k = f.t / f.life; if (f.kind === 'text') continue;
    ctx.globalAlpha = Math.max(0, 1 - k);
    if (f.kind === 'ring') { ctx.strokeStyle = f.col; ctx.lineWidth = f.w || 3; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), Math.max(0.1, f.r * (0.3 + 0.7 * k)) * T, 0, TAU); ctx.stroke(); }
    else if (f.kind === 'blast') { ctx.fillStyle = f.col; ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), Math.max(0.1, f.r * (0.4 + 0.6 * k)) * T, 0, TAU); ctx.fill(); ctx.globalAlpha = Math.max(0, 1 - k); ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), Math.max(0.05, f.r * 0.35 * (1 - k)) * T, 0, TAU); ctx.fill(); }
    else if (f.kind === 'spark') { ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(sx(f.x + f.vx * f.t), sy(f.y + f.vy * f.t), T * (f.s || 0.06), 0, TAU); ctx.fill(); }
    else if (f.kind === 'line') { ctx.strokeStyle = f.col; ctx.lineWidth = f.w || 2.5; ctx.lineJoin = 'round'; ctx.beginPath(); f.pts.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y)))); ctx.stroke(); }
    else if (f.kind === 'ghost') { ctx.globalAlpha *= 0.4; drawKnight(ctx, sx(f.x), sy(f.y), T, f.face, 0, 0, { t }); }
    else if (f.kind === 'spin') { ctx.strokeStyle = f.col; ctx.lineWidth = T * 0.16; for (let q = 0; q < 2; q++) { ctx.beginPath(); ctx.arc(sx(hero.x), sy(hero.y), f.r * T, t * 14 + q * Math.PI, t * 14 + q * Math.PI + 1.6); ctx.stroke(); } }
  }
  ctx.globalAlpha = 1;
  // darkness, with your own light and the torches on the walls
  const hx = sx(hero.x), hy = sy(hero.y);
  const dark = ctx.createRadialGradient(hx, hy, T * 2.6, hx, hy, T * 9.5);
  dark.addColorStop(0, 'rgba(4,3,8,0)'); dark.addColorStop(1, 'rgba(4,3,8,.78)');
  ctx.fillStyle = dark; ctx.fillRect(-20, -20, W + 40, H + 40);
  ctx.globalCompositeOperation = 'lighter';
  for (const tc of F.torches) {
    const Y = sy(tc.y); if (Y < -T * 4 || Y > H + T * 4) continue;
    const X = sx(tc.x), fl = 1 + 0.08 * Math.sin(t * 13 + tc.ph) + 0.05 * Math.sin(t * 31 + tc.ph);
    const gl = ctx.createRadialGradient(X, Y, 0, X, Y, T * 3.2 * fl);
    gl.addColorStop(0, hexA(F.theme.torch, 0.32)); gl.addColorStop(1, hexA(F.theme.torch, 0));
    ctx.fillStyle = gl; ctx.fillRect(X - T * 4, Y - T * 4, T * 8, T * 8);
  }
  for (const p of F.places) { const X = sx(p.x), Y = sy(p.y); if (Y < -T * 4 || Y > H + T * 4) continue; const gl = ctx.createRadialGradient(X, Y, 0, X, Y, T * 2.4); gl.addColorStop(0, hexA(PLACES[p.kind].col, p.used ? 0.08 : 0.26)); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.fillRect(X - T * 2.4, Y - T * 2.4, T * 4.8, T * 4.8); }
  // dust, spores, embers or glitter drifting through the air
  {
    const ti = Math.max(0, THEMES.indexOf(F.theme)), mc = ['#d8d0c0', '#b8ff8a', '#ff9a3d', '#c9b0ff'][ti], rise = ti === 2 ? 1 : 0.35;
    const fr = (v) => v - Math.floor(v);
    ctx.fillStyle = mc;
    for (let i = 0; i < 34; i++) {
      const h1 = fr(Math.sin(i * 12.9898) * 43758.5), h2 = fr(Math.sin(i * 78.233) * 12345.6), h3 = fr(Math.sin(i * 39.17) * 2468.3);
      const X = fr(h1 + 0.03 * Math.sin(t * 0.4 + i)) * W;
      const Y = fr(h2 - t * (0.03 + h3 * 0.05) * rise + camY * T / H * 0.25) * H;
      ctx.globalAlpha = (0.18 + 0.32 * Math.abs(Math.sin(t * (0.6 + h3) + i))) * (ti === 2 ? 1.3 : 1);
      ctx.beginPath(); ctx.arc(X, Y, 0.8 + h3 * 1.6, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  for (const f of F.fx) if (f.kind === 'blast') { const k = f.t / f.life, gl = ctx.createRadialGradient(sx(f.x), sy(f.y), 0, sx(f.x), sy(f.y), f.r * T * 2.5); gl.addColorStop(0, hexA('#ff9a4a', 0.4 * (1 - k))); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.fillRect(sx(f.x) - f.r * T * 2.5, sy(f.y) - f.r * T * 2.5, f.r * T * 5, f.r * T * 5); }
  ctx.globalCompositeOperation = 'source-over';
  for (const tc of F.torches) {
    const Y = sy(tc.y); if (Y < -T * 2 || Y > H + T * 2) continue;
    const X = sx(tc.x), dir = tc.side ? -1 : 1;
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(X - 2, Y - 2, dir * T * 0.3, 4);
    const fh = T * (0.32 + 0.06 * Math.sin(t * 15 + tc.ph)), fx = X + dir * T * 0.3;
    ctx.fillStyle = F.theme.torch; ctx.beginPath(); ctx.moveTo(fx - T * 0.1, Y - 2); ctx.quadraticCurveTo(fx, Y - fh * 1.6, fx + T * 0.1, Y - 2); ctx.fill();
    ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(fx, Y - T * 0.08, T * 0.05, 0, TAU); ctx.fill();
  }
  // health bars and floating numbers stay readable above the dark
  for (const e of F.foes) {
    if (e.boss || (e.hp >= e.maxHp && !e.elite)) continue;
    const w = Math.max(T * 0.7, e.r * T * 1.8), X = sx(e.x), Y = sy(e.y) - e.r * T - 9 - (e.d.fly ? T * 0.6 : 0);
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(X - w / 2 - 1, Y - 1, w + 2, 5);
    ctx.fillStyle = e.elite ? '#ffd23f' : '#ff4a5a'; ctx.fillRect(X - w / 2, Y, w * Math.max(0, e.hp / e.maxHp), 3);
  }
  for (const p of F.places) {
    if (p.used) continue;
    const X = sx(p.x), Y = sy(p.y) - T * 1.15;
    ctx.font = `800 ${Math.round(T * 0.3)}px "Exo 2", sans-serif`; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3; ctx.strokeText(PLACES[p.kind].label, X, Y); ctx.fillStyle = PLACES[p.kind].col; ctx.fillText(PLACES[p.kind].label, X, Y);
  }
  for (const f of F.fx) {
    if (f.kind !== 'text') continue;
    const k = f.t / f.life; ctx.globalAlpha = Math.max(0, 1 - k * k);
    ctx.font = `800 ${Math.round(T * (f.big ? 0.55 : 0.4))}px "Exo 2", sans-serif`; ctx.textAlign = 'center';
    const X = sx(f.x), Y = sy(f.y) - k * T * 0.9;
    ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3.5; ctx.strokeText(f.text, X, Y); ctx.fillStyle = f.col; ctx.fillText(f.text, X, Y);
  }
  ctx.globalAlpha = 1;
  // a red edge when you're hurt, and the fade through the door
  if (hero.hurtT > 0) { const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); v.addColorStop(0, 'rgba(255,0,30,0)'); v.addColorStop(1, `rgba(255,0,30,${hero.hurtT * 0.9})`); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); }
  if (state === 'exit' && F.exitT > 2.8) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, (F.exitT - 2.8) / 0.6)})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
  if (F.introT < 1.6) { ctx.globalAlpha = F.introT < 0.3 ? 1 : Math.max(0, 1 - (F.introT - 0.3) / 1.3); ctx.fillStyle = '#000'; ctx.fillRect(-20, -20, W + 40, H + 40); ctx.globalAlpha = 1; }
}
function drawHero() {
  const t = F.t, walkBob = hero.moving ? Math.abs(Math.sin(hero.walk * 9)) * T * 0.05 : 0;
  const X = sx(hero.x), Y = sy(hero.y);
  if (hero.guard > 0) { ctx.save(); ctx.fillStyle = 'rgba(255,215,106,.16)'; ctx.strokeStyle = `rgba(255,225,130,${0.6 + 0.3 * Math.sin(t * 10)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, T * 0.75, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
  if (R && R.aegis && hero.aegisT <= 0 && state === 'play') { ctx.strokeStyle = `rgba(143,208,255,${0.35 + 0.15 * Math.sin(t * 4)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, T * 0.7, 0, TAU); ctx.stroke(); }
  if (R && R.wrath && hero.wrath > 0 && state === 'play') { const k = Math.min(1, hero.wrath / (R.maxHp * 0.3)); ctx.strokeStyle = '#ff5a3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y + T * 0.05, T * 0.55, Math.PI * 0.5 - k * Math.PI, Math.PI * 0.5 + k * Math.PI); ctx.stroke(); }
  if (hero.ripT > 0 || hero.sb > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const c = hero.ripT > 0 ? '255,210,90' : '201,162,255', g = ctx.createRadialGradient(X, Y, 0, X, Y, T * 0.8); g.addColorStop(0, `rgba(${c},.35)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(X - T, Y - T, T * 2, T * 2); ctx.restore(); }
  if (hero.cry > 0) { ctx.strokeStyle = `rgba(255,177,61,${0.4 + 0.3 * Math.sin(t * 12)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, T * 0.62, 0, TAU); ctx.stroke(); }
  if (state === 'dead' || hero.dead > 0) { ctx.save(); ctx.globalAlpha = Math.max(0.2, 1 - hero.dead); drawKnight(ctx, X, Y, T, hero.face + hero.dead * 2, 0, 0, { t }); ctx.restore(); return; }
  drawKnight(ctx, X, Y, T, hero.face, hero.swing, walkBob, { t, flash: hero.flash > 0 ? hero.flash / 0.15 * 0.8 : 0 });
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

// ---------------------------------------------------------------- combat helpers
function fxText(x, y, text, col, big) { F.fx.push({ kind: 'text', x, y, text, col, t: 0, life: big ? 1.1 : 0.75, big }); }
function sparks(x, y, col, n = 8, sp = 3, life = 0.4) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.4 + Math.random()); F.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col, t: 0, life: life * (0.6 + Math.random() * 0.6) }); } }
const awakeFoes = () => F.foes.filter((e) => !e.dead && e.awake);
function wake(e) {
  if (e.awake || e.dead) return;
  e.awake = true; e.cd = Math.max(e.cd, 0.5);
  for (const o of F.foes) if (!o.awake && o.pack === e.pack && e.pack > 0) { o.awake = true; o.cd = Math.max(o.cd, 0.5 + Math.random() * 0.6); }
  if (e.boss) { $('bossBar').hidden = false; $('bossName').textContent = e.d.n; Arcade.tone(110, 0.6, 'sawtooth', 0.15, 55); Arcade.buzz('boom'); banner(e.d.n, 'BOSS', '#ff5a5a'); }
}
function hitFoe(e, amt, o = {}) {
  if (e.dead || amt <= 0) return;
  const crit = o.forceCrit || (o.canCrit && Math.random() < R.crit);
  if (crit) amt *= 2 + (R.critMul || 0);
  e.hp -= amt; e.hitT = 0.12; wake(e);
  if (o.kb && !e.boss) { const a = Math.atan2(e.y - hero.y, e.x - hero.x), k = o.kb * 0.4 / (e.r / 0.36); e.kx += Math.cos(a) * k; e.ky += Math.sin(a) * k; }
  if (R.leech && o.mine) healHero(amt * R.leech, true);
  if (R.siphon && o.spell) healHero(amt * R.siphon, true);
  if (crit && R.critHeal && o.mine) healHero(R.maxHp * R.critHeal, true);
  fxText(e.x + rnd(-0.2, 0.2), e.y - e.r - 0.1, Math.round(amt) + (crit ? '!' : ''), crit ? '#ffd23f' : o.col || '#fff', crit);
  if (e.hp <= 0) killFoe(e);
}
function killFoe(e) {
  e.dead = true; R.kills++;
  if (R.rally) healHero(R.maxHp * R.rally, true);
  if (R.harvest) for (const k in cds) cds[k] = Math.max(0, cds[k] - R.harvest);
  sparks(e.x, e.y, e.d.col, e.boss ? 40 : 12, e.boss ? 5 : 3, e.boss ? 0.9 : 0.45);
  const n = F.n;
  gainXp(Math.round(e.d.xp * (1 + 0.08 * (n - 1)) * (e.elite ? 3 : 1)));
  let gold = e.d.gold * 2 * (1 + 0.18 * (n - 1)) * (e.elite ? 4 : 1) * R.goldMul;
  const coins = Math.min(e.boss ? 14 : 5, Math.max(1, Math.round(gold / 2)));
  for (let i = 0; i < coins; i++) dropLoot('coin', e.x, e.y, { val: gold / coins });
  const roll = Math.random();
  if (e.boss || (e.elite && Math.random() < 0.3)) dropLoot('scroll', e.x, e.y, { ab: scrollPick() });
  else if (roll < 0.04) dropLoot('potion', e.x, e.y);
  else if (roll < 0.12) dropLoot('heart', e.x, e.y);
  if (e.boss) {
    F.doorOpen = true; $('bossBar').hidden = true;
    dropLoot('potion', e.x, e.y); shake = 16; Arcade.noise(0.8, 0.3, 80); Arcade.buzz('win');
    banner('Boss defeated', 'THE WAY IS OPEN', '#7dd8ff');
    R.sp = (R.sp || 0) + 1; fxText(e.x, e.y - 1.4, '+1 SKILL POINT', '#ffd76a', true);
  } else { Arcade.tone(220 + Math.random() * 60, 0.07, 'square', 0.06, 90); }
  if (hero.target === e) hero.target = null;
}
function scrollPick() {
  // mostly new abilities while you have a free slot; once you carry 3, often a rank up instead
  const fresh = Object.keys(ABIL).filter((k) => !R.owned[k]), up = Object.keys(R.owned).filter((k) => R.owned[k] < SCROLL_CAP);
  const full = R.slots.every(Boolean);
  if (fresh.length && (!up.length || Math.random() < (full ? 0.45 : 0.85))) return pick(fresh);
  return up.length ? pick(up) : pick(Object.keys(ABIL));
}
function dropLoot(kind, x, y, o = {}) {
  const a = Math.random() * TAU, v = kind === 'coin' ? rnd(1, 2.6) : rnd(0.6, 1.4);
  F.loot.push(Object.assign({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ph: Math.random() * 7, t: 0, z: 0.3, vz: 2.2 }, o));
}
function gainXp(n) {
  R.xp += n;
  // stats grow right away; the blessing to choose waits for the end of the floor
  while (R.xp >= xpNeed(R.level)) {
    R.xp -= xpNeed(R.level); R.level++; R.maxHp += 5; R.hp += 5; R.atk += 1; R.sp = (R.sp || 0) + 1;
    if (F && state === 'play') {
      fxText(hero.x, hero.y - 1, 'LEVEL UP', '#ffd76a', true);
      F.fx.push({ kind: 'ring', x: hero.x, y: hero.y, r: 1.6, col: '#ffd76a', t: 0, life: 0.6, w: 4 });
      Arcade.tone(659, 0.1, 'triangle', 0.1); Arcade.tone(988, 0.16, 'triangle', 0.1, 0, 0.1);
    }
  }
  hudDirty = true;
}
function healHero(n, quiet) {
  const before = R.hp; R.hp = Math.min(R.maxHp, R.hp + n * (1 + (R.healMul || 0)));
  if (!quiet && R.hp - before >= 1) fxText(hero.x, hero.y - 0.6, '+' + Math.round(R.hp - before), '#6dff9e', true);
  hudDirty = true;
}
function hurtHero(dmg, src, melee) {
  if (state !== 'play' || R.hp <= 0) return;
  if (hero.inv > 0) { fxText(hero.x, hero.y - 0.6, 'Dodged', '#7fd8ff'); return; }
  if (hero.guard > 0) {
    fxText(hero.x, hero.y - 0.6, 'Blocked', '#ffd76a'); Arcade.tone(900, 0.06, 'square', 0.08, 1400);
    if (src && !src.dead) hitFoe(src, dmg * 0.6, { col: '#ffd76a' });
    return;
  }
  if (R.aegis && hero.aegisT <= 0) {
    // Aegis: the shield takes this one, then needs a while to come back
    hero.aegisT = 10; fxText(hero.x, hero.y - 0.6, 'Aegis', '#8fd0ff');
    F.fx.push({ kind: 'ring', x: hero.x, y: hero.y, r: 1.1, col: '#8fd0ff', t: 0, life: 0.4, w: 4 }); Arcade.tone(1100, 0.12, 'triangle', 0.1, 600);
    return;
  }
  dmg *= 1 - R.armor;
  if (!melee && R.steady) dmg *= 1 - R.steady;
  R.hp -= dmg; hero.flash = 0.15; hero.hurtT = Math.min(0.5, 0.18 + dmg / R.maxHp); hudDirty = true;
  fxText(hero.x, hero.y - 0.5, '-' + Math.round(dmg), '#ff5a6a', dmg > 15);
  shake = Math.max(shake, Math.min(12, 2 + dmg * 0.4));
  Arcade.tone(140, 0.12, 'sawtooth', 0.1, 70); if (dmg > 12) Arcade.buzz('boom');
  if (melee && R.thorns && src && !src.dead) hitFoe(src, dmg * R.thorns, { col: '#9dff6b' });
  if (R.hp <= 0 && R.lastStand && !F.stood) {
    // Last Stand: once a floor, a killing blow leaves you on 1 health with a moment to get clear
    F.stood = true; R.hp = 1; hero.inv = 1.6;
    fxText(hero.x, hero.y - 1, 'LAST STAND', '#6fb8ff', true);
    F.fx.push({ kind: 'ring', x: hero.x, y: hero.y, r: 2, col: '#6fb8ff', t: 0, life: 0.7, w: 5 });
    Arcade.tone(300, 0.3, 'square', 0.1, 900); Arcade.buzz('win');
  }
  if (R.hp <= 0) {
    const d = src && src.d;
    R.killer = !d ? 'the dark' : d.boss ? d.n : (src.elite ? 'an elite ' : /^[AEIOU]/.test(d.n) ? 'an ' : 'a ') + d.n;
    die(); return;
  }
  if (R.wrath) { hero.wrath += dmg; if (hero.wrath >= R.maxHp * 0.3) { hero.wrath = 0; wrathSlam(); } }
}
function wrathSlam() {
  // Wrath: enough pain and the knight answers with a slam that knocks back and stuns everything close
  const rr = 2.8, dmg = R.atk * R.dmgMul * 3;
  for (const e of awakeFoes()) if (d2(e, hero) <= rr + e.r) { hitFoe(e, dmg, { mine: true, col: '#ff6a4a', kb: 1.2 }); if (!e.dead) { if (e.boss) e.slow = 2; else e.frz = Math.max(e.frz || 0, 1.4); } }
  F.fx.push({ kind: 'blast', x: hero.x, y: hero.y, r: rr, col: '#ff5a3a', t: 0, life: 0.5 }, { kind: 'ring', x: hero.x, y: hero.y, r: rr, col: '#ffd0a0', t: 0, life: 0.55, w: 6 });
  fxText(hero.x, hero.y - 1.1, 'WRATH', '#ff6a4a', true);
  sparks(hero.x, hero.y, '#ff8a4a', 26, 5, 0.6); shake = 14; Arcade.noise(0.5, 0.3, 90); Arcade.tone(90, 0.4, 'sawtooth', 0.14, 40); Arcade.buzz('boom');
}

// ---------------------------------------------------------------- abilities in action
function bestCluster(range, radius) {
  let best = null, bv = 0;
  for (const e of awakeFoes()) {
    if (d2(e, hero) > range) continue;
    let v = 0; for (const o of awakeFoes()) if (d2(o, e) <= radius) v += o.boss ? 3 : 1;
    if (v > bv) { bv = v; best = e; }
  }
  return best;
}
function nearestFoe(range, from = hero, skip = null) {
  let best = null, bd = range;
  for (const e of awakeFoes()) { if (skip && skip.includes(e)) continue; const d = d2(e, from); if (d < bd) { bd = d; best = e; } }
  return best;
}
function inDanger(x, y) {
  // inside a red circle that's about to land?
  for (const z of F.tele) if (!z.friendly && Math.hypot(z.x - x, z.y - y) < z.r + hero.r * 0.4) return true;
  return false;
}
function cast(id) {
  if (state !== 'play' || R.hp <= 0 || !rankOf(id) || (cds[id] || 0) > 0) return false;
  if (!castEffect(id)) return false;
  cds[id] = abCd(id);
  if (R.sblade) hero.sb = R.sblade;
  if (R.castHeal) healHero(R.maxHp * R.castHeal);
  if (R.wild && Math.random() < R.wild) { cds[id] = 0; fxText(hero.x, hero.y - 1, 'WILD MAGIC', '#c9a2ff', true); }
  if (R.echo && ++hero.echoN % 3 === 0) F.echo = { id, t: 0.45 };
  Arcade.buzz('click');
  return true;
}
function castEffect(id) {
  const p = power(id), atk = R.atk * R.dmgMul;
  switch (id) {
    case 'fireball': {
      const e = bestCluster(8, 1.5);
      if (!e) return noTarget();
      F.shots.push({ kind: 'fireball', x: hero.x, y: hero.y, tx: e.x, ty: e.y, sp: 12, dmg: atk * 2.4 * p, r: 1.35 + 0.08 * rankOf(id) });
      Arcade.tone(300, 0.25, 'sawtooth', 0.08, 900); break;
    }
    case 'guard': hero.guard = 3 + 0.3 * (rankOf(id) - 1); Arcade.tone(500, 0.2, 'triangle', 0.12, 900); F.fx.push({ kind: 'ring', x: hero.x, y: hero.y, r: 1.2, col: '#ffd76a', t: 0, life: 0.4 }); break;
    case 'mend': healHero(R.maxHp * (0.28 + 0.05 * (rankOf(id) - 1))); sparks(hero.x, hero.y, '#6dff9e', 16, 2, 0.6); Arcade.tone(520, 0.3, 'sine', 0.12, 1040); break;
    case 'nova': {
      const rr = 2.6 + 0.15 * rankOf(id);
      for (const e of awakeFoes()) if (d2(e, hero) <= rr + e.r) { hitFoe(e, atk * 1.2 * p, { col: '#a8e6ff', spell: true }); if (e.boss) e.slow = 2.5; else e.frz = 2 + 0.3 * rankOf(id); }
      F.fx.push({ kind: 'blast', x: hero.x, y: hero.y, r: rr, col: '#a8e6ff', t: 0, life: 0.45 }, { kind: 'ring', x: hero.x, y: hero.y, r: rr, col: '#fff', t: 0, life: 0.5, w: 4 });
      Arcade.tone(1800, 0.3, 'sine', 0.08, 400); break;
    }
    case 'chain': {
      const first = nearestFoe(6.5);
      if (!first) return noTarget();
      const hit = [first], pts = [[hero.x, hero.y], [first.x, first.y]];
      let cur = first;
      while (hit.length < 3 + rankOf(id)) { const nx = nearestFoe(3.2, cur, hit); if (!nx) break; hit.push(nx); pts.push([(cur.x + nx.x) / 2 + rnd(-0.3, 0.3), (cur.y + nx.y) / 2 + rnd(-0.3, 0.3)], [nx.x, nx.y]); cur = nx; }
      for (const e of hit) hitFoe(e, atk * 1.8 * p, { col: '#c9a2ff', spell: true });
      F.fx.push({ kind: 'line', pts, col: '#e6d6ff', w: 3, t: 0, life: 0.25 }, { kind: 'line', pts, col: '#9a6aff', w: 7, t: 0, life: 0.2 });
      Arcade.tone(1500, 0.2, 'sawtooth', 0.07, 200); break;
    }
    case 'whirl': hero.whirl = 2.4; hero.whirlTick = 0; Arcade.noise(0.4, 0.1, 1500); break;
    case 'cry': hero.cry = 6; F.fx.push({ kind: 'ring', x: hero.x, y: hero.y, r: 2.5, col: '#ffb13d', t: 0, life: 0.5, w: 4 }); Arcade.tone(200, 0.4, 'sawtooth', 0.12, 120); shake = 5; break;
    case 'wolf': F.allies.push({ x: hero.x + 0.6, y: hero.y + 0.3, t: 0, life: 12 + 2 * rankOf(id), dmg: atk * 0.75 * p, cd: 0, face: -Math.PI / 2 }); Arcade.tone(400, 0.3, 'sine', 0.1, 800); sparks(hero.x + 0.6, hero.y, '#7dffe0', 14); break;
    case 'meteor': {
      const e = bestCluster(9, 2.2);
      if (!e) return noTarget();
      F.tele.push({ x: e.x, y: e.y, r: 2.2, t: 0, wind: 0.9, dmg: atk * 6 * p, friendly: true });
      Arcade.tone(600, 0.9, 'sawtooth', 0.06, 80); break;
    }
  }
  return true;
}
function dodge(dx, dy = 0) {
  // the one thing you steer: a quick step (sideways, or a dash forward or back) that can't be hit
  if (state !== 'play' || R.hp <= 0 || hero.dash || hero.dodgeCd > 0) return false;
  hero.dash = { ax: dx, ay: dy, left: dy < 0 ? DODGE.fwd : dy > 0 ? DODGE.back : DODGE.side, hit: [] }; hero.inv = DODGE.inv; hero.dodgeCd = DODGE.cd;
  if (R.riposte) hero.ripT = 1.8;
  Arcade.noise(0.12, 0.1, 1400); Arcade.buzz('click');
  return true;
}
function noTarget() { toast('No enemies in reach'); Arcade.buzz('nope'); return false; }
function drinkPotion() {
  if (state !== 'play' || R.hp <= 0) return;
  if (R.potions <= 0) { toast('No potions'); Arcade.buzz('nope'); return; }
  if (R.hp >= R.maxHp) { toast('Already at full health'); Arcade.buzz('nope'); return; }
  R.potions--; healHero(R.maxHp * 0.45 * (1 + (R.alchemy ? 1 : 0))); Arcade.tone(400, 0.2, 'sine', 0.12, 800); Arcade.buzz('build'); hudDirty = true;
  if (R.shock) {
    // Shockwave: the potion bursts out of you, throwing foes back and stunning them
    for (const e of awakeFoes()) if (d2(e, hero) <= 2.8 + e.r) { hitFoe(e, R.atk * R.dmgMul * 1.5, { mine: true, col: '#8fd0ff', kb: 1.6 }); if (!e.dead) { if (e.boss) e.slow = 2; else e.frz = Math.max(e.frz || 0, 1.5); } }
    F.fx.push({ kind: 'blast', x: hero.x, y: hero.y, r: 2.8, col: '#6fb8ff', t: 0, life: 0.45 }, { kind: 'ring', x: hero.x, y: hero.y, r: 2.8, col: '#fff', t: 0, life: 0.5, w: 4 });
    shake = 8; Arcade.noise(0.3, 0.2, 300);
  }
}

// ---------------------------------------------------------------- simulation
function step(dt) {
  F.t += dt; F.introT = (F.introT || 0) + dt;
  shake *= Math.pow(0.02, dt);
  if (hero.hurtT > 0) hero.hurtT -= dt;
  if (hero.flash > 0) hero.flash -= dt;
  if (state === 'exit') {
    // open the door, walk through, and it shuts behind you
    const before = F.exitT; F.exitT += dt;
    const at = (x) => before < x && F.exitT >= x;
    if (at(0.15)) { Arcade.tone(90, 0.7, 'sawtooth', 0.05, 140); Arcade.noise(0.5, 0.05, 400); }
    hero.face = -Math.PI / 2;
    hero.x += (pathX(-F.len) - hero.x) * Math.min(1, dt * 4);
    if (F.exitT > 0.8 && F.exitT < 2.25) { hero.y -= dt * 1.5; hero.moving = true; hero.walk += dt; } else hero.moving = false;
    if (at(2.72)) { shake = 9; Arcade.noise(0.35, 0.25, 120); Arcade.tone(70, 0.3, 'sine', 0.2, 40); Arcade.buzz('boom'); }
    for (const f of F.fx) f.t += dt;
    F.fx = F.fx.filter((f) => f.t < f.life);
    if (F.exitT > 3.45) floorCleared();
    return;
  }
  if (state === 'dead') { hero.dead = Math.min(1, hero.dead + dt); stepWorld(dt); return; }
  R.time = (R.time || 0) + dt;
  for (const k in cds) if (cds[k] > 0) cds[k] = Math.max(0, cds[k] - dt);
  if (hero.inv > 0) hero.inv -= dt;
  if (hero.dodgeCd > 0) hero.dodgeCd -= dt;
  if (hero.guard > 0) hero.guard -= dt;
  if (hero.cry > 0) hero.cry -= dt;
  if (R.regen) healHero(R.regen * dt, true);
  if (R.regenLow && R.hp < R.maxHp / 2) healHero(R.regenLow * dt, true);
  if (hero.aegisT > 0) hero.aegisT -= dt;
  if (hero.ripT > 0) hero.ripT -= dt;
  if (R.static && (hero.staticT -= dt) <= 0) {
    // Static Field: a crackle of lightning jumps to someone close
    const e = nearestFoe(4.5);
    if (e) {
      hero.staticT = 2.5; hitFoe(e, R.atk * R.dmgMul * 0.8 * (1 + R.arcana), { col: '#d9c2ff', spell: true });
      const pts = [[hero.x, hero.y - 0.3], [(hero.x + e.x) / 2 + rnd(-0.4, 0.4), (hero.y + e.y) / 2 + rnd(-0.4, 0.4)], [e.x, e.y]];
      F.fx.push({ kind: 'line', pts, col: '#f0e6ff', w: 2, t: 0, life: 0.18 }, { kind: 'line', pts, col: '#9a6aff', w: 5, t: 0, life: 0.15 });
      Arcade.tone(1700, 0.06, 'sawtooth', 0.04, 600);
    } else hero.staticT = 0.3;
  }
  if (F.echo && (F.echo.t -= dt) <= 0) {
    // Spell Echo: the third spell rings out a second time
    const id = F.echo.id; F.echo = null;
    if (castEffect(id)) { fxText(hero.x, hero.y - 1, 'ECHO', ABIL[id].col, true); F.fx.push({ kind: 'ring', x: hero.x, y: hero.y, r: 1.3, col: ABIL[id].col, t: 0, life: 0.4, w: 3 }); }
  }
  stepHero(dt);
  stepWorld(dt);
  stepCritters(dt);
  if (swapQ.length && state === 'play' && $('overlay').hidden) {
    const id = swapQ.shift();
    if (R.owned[id] || R.slots.includes(null)) learn(id, false); else offerSwap(id);   // things may have changed since it was found
  }
  stepPlaces();
}
function stepHero(dt) {
  const spd = 1.7 * R.spdMul;
  hero.swing = Math.max(0, hero.swing - dt * 4);
  hero.atkCd -= dt;
  hero.moving = false;
  // whirlwind: slash everything around you a few times a second
  if (hero.whirl > 0) {
    hero.whirl -= dt; hero.whirlTick -= dt;
    if (hero.whirlTick <= 0) { hero.whirlTick = 0.25; for (const e of awakeFoes()) if (d2(e, hero) <= 1.6 + e.r) hitFoe(e, R.atk * R.dmgMul * 0.55 * power('whirl'), { mine: true, spell: true, col: '#ff8a95', kb: 0.15 }); }
    if (!F.fx.some((f) => f.kind === 'spin')) F.fx.push({ kind: 'spin', r: 1.3, col: 'rgba(255,140,150,.6)', t: 0, life: Math.max(0.1, hero.whirl) });
  }
  if (hero.dash) {
    const d = hero.dash, mv = Math.min(d.left, 16 * dt);
    hero.x += d.ax * mv; hero.y += d.ay * mv; d.left -= mv;
    if (R.dance) for (const e of F.foes) {
      // Blade Dance: anyone you dash through gets cut
      if (e.dead || d.hit.includes(e) || d2(e, hero) > hero.r + e.r + 0.3) continue;
      d.hit.push(e); hitFoe(e, R.atk * R.dmgMul * R.dance, { mine: true, canCrit: true, col: '#ffb07a', kb: 0.4 });
      sparks(e.x, e.y, '#ffb07a', 8, 3, 0.3); Arcade.noise(0.06, 0.08, 3000);
    }
    F.fx.push({ kind: 'ghost', x: hero.x, y: hero.y, face: hero.face, t: 0, life: 0.25 });
    if (d.left <= 0.001) hero.dash = null;
    clampHero(); return;
  }
  // pick a fight: the closest enemy that's awake
  // always go for whoever is closest (stick with the current one only if it's practically a tie)
  let tg = nearestFoe(7);
  const cur = hero.target;
  if (tg && cur && cur !== tg && !cur.dead && cur.awake && d2(cur, hero) < d2(tg, hero) + 0.25) tg = cur;
  hero.target = tg;
  for (const e of F.foes) if (!e.awake && !e.dead && d2(e, hero) < e.aggro) wake(e);
  let goal = null;
  // a shop, forge or spring close by pulls him in, fight or no fight
  const stop = F.places.find((p) => !p.used && Math.hypot(p.x - hero.x, p.y - hero.y) < PLACE_PULL);
  if (stop) goal = stop;
  else if (tg) {
    const reach = hero.r + tg.r + 0.32, dd = d2(tg, hero);
    hero.face = turn(hero.face, Math.atan2(tg.y - hero.y, tg.x - hero.x), dt * 12);
    if (dd > reach) goal = tg;
    else if (hero.atkCd <= 0) {
      let aspd = 1.05 * R.aspdMul * (hero.cry > 0 ? 1.6 : 1);
      if (R.frenzy) { if (hero.fzTg !== tg) { hero.fzTg = tg; hero.fzN = 0; } aspd *= 1 + 0.06 * hero.fzN; hero.fzN = Math.min(5, hero.fzN + 1); }
      hero.atkCd = 1 / aspd; hero.swing = 1;
      let dmg = R.atk * R.dmgMul * (hero.cry > 0 ? 1.25 : 1), col;
      if (R.brutal && (tg.elite || tg.boss)) dmg *= 1 + R.brutal;
      const sure = hero.ripT > 0; hero.ripT = 0;
      if (hero.sb > 0) { hero.sb--; dmg *= 1.6; col = '#e0c8ff'; sparks(tg.x, tg.y, '#c9a2ff', 6, 2, 0.3); }
      hitFoe(tg, dmg, { mine: true, canCrit: true, forceCrit: sure, kb: 0.25, col });
      if (R.exec && !tg.dead && !tg.boss && tg.hp < tg.maxHp * R.exec) {
        fxText(tg.x, tg.y - tg.r - 0.5, 'EXECUTE', '#ff8a3d', true); sparks(tg.x, tg.y, '#ff5a3a', 14, 4, 0.4); tg.hp = 0; killFoe(tg);
      }
      if (R.cleave) {
        // Cleave: the swing carries on into anyone right beside your target
        for (const e of awakeFoes()) {
          if (e === tg || d2(e, hero) > hero.r + e.r + 0.9) continue;
          let da = Math.atan2(e.y - hero.y, e.x - hero.x) - hero.face; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) < 1.3) hitFoe(e, dmg * R.cleave, { mine: true, kb: 0.2, col: '#ffb07a' });
        }
      }
      Arcade.noise(0.06, 0.06, 2500);
    }
  } else {
    // nothing to fight: grab anything worth having, open chests, then walk on
    const item = F.loot.find((l) => l.kind !== 'coin' && l.t > 0.5 && d2(l, hero) < 4.5);
    const chest = F.chests.find((c) => !c.open && d2(c, hero) < 5);
    if (item) goal = item;
    else if (chest) { goal = chest; if (d2(chest, hero) < 0.85) openChest(chest); }
    else {
      const ty = Math.max(hero.y - 2, -F.len);
      goal = { x: pathX(ty), y: ty };
      if (hero.y <= -F.len + 0.9) {
        if (F.doorOpen) { state = 'exit'; F.exitT = 0; hero.face = -Math.PI / 2; hero.target = null; return; }
        goal = null;
      }
    }
  }
  if (goal) {
    const a = Math.atan2(goal.y - hero.y, goal.x - hero.x), dd = Math.hypot(goal.x - hero.x, goal.y - hero.y);
    const mv = Math.min(dd, spd * dt), nx = hero.x + Math.cos(a) * mv, ny = hero.y + Math.sin(a) * mv;
    if (mv > 0.001 && (!inDanger(nx, ny) || inDanger(hero.x, hero.y))) { hero.x += Math.cos(a) * mv; hero.y += Math.sin(a) * mv; hero.moving = true; hero.walk += dt; if (!tg) hero.face = turn(hero.face, a, dt * 8); }
  }
  clampHero();
}
// rats that scurry across the corridor now and then: just for life, they don't hurt
function stepCritters(dt) {
  F.critT -= dt;
  if (F.critT <= 0) {
    F.critT = rnd(4, 9);
    const y = hero.y - rnd(2.5, 6.5), left = Math.random() < 0.5;
    if (y > -F.len + 2) F.critters.push({ x: left ? wallL(y) + 0.3 : wallR(y) - 0.3, y, vx: (left ? 1 : -1) * rnd(2.6, 3.8), t: 0, ph: Math.random() * 7 });
  }
  for (const c of F.critters) {
    c.t += dt; c.x += c.vx * dt * (0.75 + 0.35 * Math.sin(c.t * 9 + c.ph)); c.y += Math.sin(c.t * 4 + c.ph) * dt * 0.4;
    if (d2(c, hero) < 1.2) c.vx *= 1 + dt * 2;   // spooked
  }
  F.critters = F.critters.filter((c) => c.x > wallL(c.y) && c.x < wallR(c.y) && c.t < 6);
}
function drawRat(g, c, x, y, s, t) {
  const dir = Math.sign(c.vx) || 1;
  g.save(); g.translate(x, y); g.scale(dir, 1);
  g.strokeStyle = '#8a6a6a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-s * 0.16, 0); g.quadraticCurveTo(-s * 0.32, -s * 0.12 * Math.sin(t * 20), -s * 0.42, s * 0.04); g.stroke();
  g.fillStyle = '#5a4a4e'; g.beginPath(); g.ellipse(0, 0, s * 0.17, s * 0.09, 0, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(s * 0.17, -s * 0.005, s * 0.08, s * 0.06, 0, 0, TAU); g.fill();
  g.fillStyle = '#8a6a72'; g.beginPath(); g.arc(s * 0.13, -s * 0.07, s * 0.035, 0, TAU); g.fill();
  g.fillStyle = '#ff6a6a'; g.beginPath(); g.arc(s * 0.21, -s * 0.02, s * 0.018, 0, TAU); g.fill();
  g.restore();
}
function clampHero() { hero.x = clamp(hero.x, wallL(hero.y) + 0.45, wallR(hero.y) - 0.45); hero.y = clamp(hero.y, -F.len + 0.5, 2); }
function turn(a, b, k) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); }
function openChest(c) {
  c.open = true;
  const n = F.n;
  for (let i = 0; i < 6; i++) dropLoot('coin', c.x, c.y - 0.2, { val: (18 + n * 6) * R.goldMul / 6 });
  if (Math.random() < 0.4) dropLoot('potion', c.x, c.y - 0.2);
  if (c.scroll || Math.random() < 0.2) dropLoot('scroll', c.x, c.y - 0.2, { ab: scrollPick() });
  else dropLoot('heart', c.x, c.y - 0.2);
  sparks(c.x, c.y - 0.3, '#ffd23f', 18, 2.5, 0.6);
  Arcade.tone(660, 0.1, 'triangle', 0.12); Arcade.tone(990, 0.15, 'triangle', 0.12, 0, 0.1); Arcade.buzz('build');
}
function stepWorld(dt) {
  const alive = state === 'play';
  // foes
  for (const e of F.foes) {
    if (e.dead) continue;
    if (e.hitT > 0) e.hitT -= dt;
    if (e.atkT > 0) e.atkT -= dt;
    e.x += e.kx; e.y += e.ky; e.kx *= 0.6; e.ky *= 0.6;
    if (!e.awake) continue;
    if (e.frz > 0) { e.frz -= dt; continue; }
    const sl = e.slow > 0 ? (e.slow -= dt, 0.5) : 1;
    const dd = d2(e, hero), toHero = Math.atan2(hero.y - e.y, hero.x - e.x), d = e.d;
    e.face = turn(e.face, toHero, dt * 6);
    e.cd -= dt * sl;
    if (e.summonT && alive) { e.summonT -= dt; if (e.summonT <= 0) { e.summonT = d.summon; for (let k = 0; k < 2; k++) { const s = mkFoe(d.summonType, clamp(e.x + rnd(-1.5, 1.5), 1.2, 8.8), e.y + rnd(0.5, 1.5), false); s.awake = true; s.pack = -2; F.foes.push(s); sparks(s.x, s.y, '#c9a2ff', 10); } } }
    let move = 0, ma = toHero;
    if (e.wind > 0) { e.wind -= dt * sl; continue; }    // rooted while winding up a big hit
    switch (d.kind) {
      case 'melee':
        if (dd > hero.r + e.r + 0.12) { move = d.spd; if (d.fly) ma += Math.sin(F.t * 4 + e.ph) * 0.7; }
        else if (e.cd <= 0 && alive) { e.cd = d.rate; e.atkT = 0.25; hurtHero(e.dmg, e, true); }
        break;
      case 'ranged':
        if (dd > d.range) move = d.spd; else if (dd < d.range - 1.6) { move = d.spd * 0.8; ma += Math.PI; }
        if (dd < d.range + 1 && e.cd <= 0 && alive) { e.cd = d.rate; e.atkT = 0.2; const sp = 7; F.shots.push({ kind: 'arrow', x: e.x, y: e.y, vx: Math.cos(toHero) * sp, vy: Math.sin(toHero) * sp, dmg: e.dmg, life: 1.4, from: e }); Arcade.tone(700, 0.05, 'triangle', 0.05, 300); }
        break;
      case 'slam':
        if (dd > d.slamR * (e.boss ? 0.85 : 0.75)) move = d.spd;
        else if (e.cd <= 0 && alive) { e.cd = d.rate; e.wind = d.wind; slamWarn(e, d.slamR, e.dmg * 1, d.wind); }
        break;
      case 'caster':
        if (dd > d.range) move = d.spd; else if (dd < d.range - 2) { move = d.spd * 0.7; ma += Math.PI; }
        if (dd < d.range + 1.5 && e.cd <= 0 && alive) { e.cd = d.rate; e.atkT = 0.3; F.tele.push({ x: hero.x, y: hero.y, r: d.castR, t: 0, wind: d.wind, dmg: e.dmg, from: e }); Arcade.tone(300, 0.3, 'sine', 0.06, 150); }
        break;
      case 'witch':
        if (dd > d.range) move = d.spd; else if (dd < 2.2) { e.blinkT -= dt; if (e.blinkT <= 0) { blink(e); e.blinkT = 3; } }
        if (e.cd <= 0 && alive) {
          e.cd = d.rate * (e.hp < e.maxHp / 2 ? 0.75 : 1); e.atkT = 0.3;
          F.tele.push({ x: hero.x, y: hero.y, r: d.castR, t: 0, wind: d.wind, dmg: e.dmg, from: e });
          for (let k = 0; k < (e.hp < e.maxHp / 2 ? 4 : 2); k++) { const a = Math.random() * TAU, r = rnd(1.5, 3); F.tele.push({ x: clamp(hero.x + Math.cos(a) * r, 1, 9), y: hero.y + Math.sin(a) * r, r: d.castR, t: 0, wind: d.wind + 0.3, dmg: e.dmg, from: e }); }
          Arcade.tone(250, 0.4, 'sawtooth', 0.07, 120);
        }
        break;
      case 'king':
        if (dd > d.slamR * 0.8) move = d.spd;
        if (e.cd <= 0 && alive) {
          e.cd = d.rate;
          if (dd <= d.slamR * 0.95) { e.wind = d.wind; slamWarn(e, d.slamR, e.dmg, d.wind); }
          else { for (let k = 0; k < 3; k++) F.tele.push({ x: hero.x + (k ? rnd(-1.6, 1.6) : 0), y: hero.y + (k ? rnd(-1.6, 1.6) : 0), r: d.castR, t: 0, wind: d.wind + k * 0.25, dmg: e.dmg * 0.8, from: e }); }
        }
        break;
    }
    if (move) { e.x += Math.cos(ma) * move * sl * dt; e.y += Math.sin(ma) * move * sl * dt; }
    e.x = clamp(e.x, wallL(e.y) + e.r * 0.8, wallR(e.y) - e.r * 0.8);
  }
  // keep everyone from standing inside each other (and inside you)
  const live = F.foes.filter((e) => !e.dead && !e.d.fly);
  for (let i = 0; i < live.length; i++) {
    const a = live[i];
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j], dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy) || 0.01, min = a.r + b.r;
      if (dd < min) { const push = (min - dd) / 2, ux = dx / dd, uy = dy / dd, wa = a.boss ? 0.1 : 1, wb = b.boss ? 0.1 : 1; a.x -= ux * push * wa; a.y -= uy * push * wa; b.x += ux * push * wb; b.y += uy * push * wb; }
    }
    const dx = a.x - hero.x, dy = a.y - hero.y, dd = Math.hypot(dx, dy) || 0.01, min = a.r + hero.r;
    if (dd < min && !hero.dash) { const push = min - dd; a.x += dx / dd * push * (a.boss ? 0.2 : 0.8); a.y += dy / dd * push * (a.boss ? 0.2 : 0.8); if (a.boss) { hero.x -= dx / dd * push * 0.8; hero.y -= dy / dd * push * 0.8; } }
  }
  F.foes = F.foes.filter((e) => !e.dead);
  // danger circles land
  for (const z of F.tele) {
    z.t += dt;
    if (z.t >= z.wind) {
      z.done = true;
      F.fx.push({ kind: 'blast', x: z.x, y: z.y, r: z.r, col: z.friendly ? '#ff7a3d' : '#ff4a3a', t: 0, life: 0.4 });
      sparks(z.x, z.y, z.friendly ? '#ffb35a' : '#ff6a4a', 14, 3.5, 0.5);
      if (z.friendly) { for (const e of awakeFoes()) if (Math.hypot(e.x - z.x, e.y - z.y) <= z.r + e.r * 0.5) { hitFoe(e, z.dmg, { col: '#ffb35a', kb: 0.5, spell: true }); if (!e.dead) e.frz = Math.max(e.frz, e.boss ? 0 : 1.5); } shake = 14; Arcade.noise(0.6, 0.3, 80); Arcade.buzz('boom'); }
      else { if (Math.hypot(hero.x - z.x, hero.y - z.y) < z.r + hero.r * 0.4) hurtHero(z.dmg, z.from, false); shake = Math.max(shake, 5); Arcade.noise(0.25, 0.15, 150); }
    }
  }
  F.tele = F.tele.filter((z) => !z.done);
  // shots
  for (const p of F.shots) {
    if (p.kind === 'arrow') {
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (Math.hypot(p.x - hero.x, p.y - hero.y) < hero.r + 0.1 && alive) { p.done = true; hurtHero(p.dmg, p.from, false); }
      if (p.life <= 0) p.done = true;
    } else if (p.kind === 'fireball') {
      const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy), mv = p.sp * dt;
      if (Math.random() < 0.7) F.fx.push({ kind: 'spark', x: p.x, y: p.y, vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5), col: '#ff9a4a', t: 0, life: 0.3, s: 0.09 });
      if (dd <= mv) {
        p.done = true;
        F.fx.push({ kind: 'blast', x: p.tx, y: p.ty, r: p.r, col: '#ff7a3d', t: 0, life: 0.4 });
        for (const e of awakeFoes()) if (Math.hypot(e.x - p.tx, e.y - p.ty) <= p.r + e.r * 0.5) hitFoe(e, p.dmg, { mine: true, spell: true, col: '#ffb35a', kb: 0.35 });
        sparks(p.tx, p.ty, '#ffb35a', 16, 4, 0.5); shake = Math.max(shake, 6); Arcade.noise(0.3, 0.2, 200);
      } else { p.x += dx / dd * mv; p.y += dy / dd * mv; }
    }
  }
  F.shots = F.shots.filter((p) => !p.done);
  // the spirit wolf
  for (const a of F.allies) {
    a.t += dt; a.cd -= dt;
    const e = nearestFoe(8, a);
    let gx = hero.x + 0.8, gy = hero.y + 0.4;
    if (e) { gx = e.x; gy = e.y; if (Math.hypot(e.x - a.x, e.y - a.y) < e.r + 0.45 && a.cd <= 0) { a.cd = 0.55; hitFoe(e, a.dmg, { mine: true, spell: true, col: '#7dffe0' }); } }
    const ang = Math.atan2(gy - a.y, gx - a.x), dd = Math.hypot(gx - a.x, gy - a.y);
    if (dd > (e ? e.r + 0.35 : 0.4)) { a.x += Math.cos(ang) * Math.min(dd, 3.6 * dt); a.y += Math.sin(ang) * Math.min(dd, 3.6 * dt); }
    a.face = turn(a.face, ang, dt * 10);
    if (a.t > a.life) { a.done = true; sparks(a.x, a.y, '#7dffe0', 12); }
  }
  F.allies = F.allies.filter((a) => !a.done);
  // loot: pops out, settles, coins fly to you
  for (const l of F.loot) {
    l.t += dt;
    if (l.z > 0 || l.vz > 0) { l.vz -= 9 * dt; l.z = Math.max(0, l.z + l.vz * dt); l.x += l.vx * dt; l.y += l.vy * dt; if (l.z === 0) { l.vx = l.vy = 0; l.vz = 0; } }
    l.x = clamp(l.x, wallL(l.y) + 0.3, wallR(l.y) - 0.3);
    const dd = d2(l, hero);
    if (l.kind === 'coin' && l.t > 0.4 && dd < 2.6 && alive) { const a = Math.atan2(hero.y - l.y, hero.x - l.x), sp = 4 + (2.6 - dd) * 4; l.x += Math.cos(a) * sp * dt; l.y += Math.sin(a) * sp * dt; }
    if (dd < hero.r + 0.3 && l.t > 0.35 && alive) { l.done = true; collect(l); }
  }
  F.loot = F.loot.filter((l) => !l.done);
  for (const f of F.fx) f.t += dt;
  F.fx = F.fx.filter((f) => f.t < f.life);
}
function slamWarn(e, r, dmg, wind) {
  F.tele.push({ x: e.x + Math.cos(e.face) * r * 0.35, y: e.y + Math.sin(e.face) * r * 0.35, r, t: 0, wind, dmg, from: e });
  Arcade.tone(160, wind, 'sawtooth', 0.05, 90);
  if (markSeen('tip-red')) tip('Red circle!', 'A big hit is coming. Swipe left or right to step out of it.', '#ff3b4a');
}
function blink(e) {
  sparks(e.x, e.y, '#ff7a3d', 14);
  for (let k = 0; k < 10; k++) { const x = rnd(1.5, 8.5), y = hero.y + rnd(-4.5, -2); if (Math.hypot(x - hero.x, y - hero.y) > 3) { e.x = x; e.y = y; break; } }
  sparks(e.x, e.y, '#ff7a3d', 14);
}
function collect(l) {
  switch (l.kind) {
    case 'coin': { const v = Math.max(1, Math.round(l.val)); R.gold += v; R.goldEarned = (R.goldEarned || 0) + v; Arcade.tone(1300 + Math.random() * 300, 0.04, 'square', 0.04); break; }
    case 'heart': healHero(R.maxHp * 0.12); Arcade.tone(700, 0.1, 'sine', 0.1, 1000); break;
    case 'potion':
      if (R.potions < 5) { R.potions++; fxText(hero.x, hero.y - 0.6, '+1 potion', '#ff6a7a', true); } else healHero(R.maxHp * 0.3);
      Arcade.tone(500, 0.12, 'triangle', 0.1, 900); break;
    case 'scroll': learn(l.ab, true); break;
  }
  hudDirty = true;
}
function learn(id, found) {
  const a = ABIL[id];
  if (R.owned[id]) {
    if (R.owned[id] < SCROLL_CAP) { R.owned[id]++; banner(`${a.n} rank ${R.owned[id]}`, 'UPGRADED', a.col, id); }
    else { const g = swapGold(); R.gold += g; banner(`+${g} gold`, R.owned[id] < MAX_RANK ? 'THE FORGE CAN TAKE IT FURTHER' : `${a.n} is maxed`, '#ffd23f', id); }
  } else {
    const free = R.slots.indexOf(null);
    if (free < 0) { swapQ.push(id); return; }     // hands full: you choose what to drop
    R.slots[free] = id; R.owned[id] = 1; banner(a.n, 'NEW ABILITY', a.col, id);
    if (markSeen('tip-cast')) setTimeout(() => tip('Tap to cast', `${a.n} is on the button below. It aims itself.`, a.col), 900);
  }
  buildPad(); hudDirty = true;
  if (found) { Arcade.tone(523, 0.1, 'triangle', 0.14); Arcade.tone(784, 0.1, 'triangle', 0.14, 0, 0.1); Arcade.tone(1046, 0.2, 'triangle', 0.14, 0, 0.2); Arcade.buzz('win'); }
}
const swapGold = () => Math.round((30 + 10 * R.floor) / 5) * 5;
let swapQ = [];
// a 4th ability: swap one of yours out for it, or pass. In camp, o.pay charges for it first.
function offerSwap(id, o = {}) {
  const a = ABIL[id], ov = $('overlay'), keep = o.pay ? 0 : swapGold();
  ov.innerHTML = `<div class="lvlup swap"><small style="color:${a.col}">${o.pay ? 'BUY' : 'NEW ABILITY'}</small>
    <div class="newab" style="--c:${a.col}"><span><svg viewBox="0 0 24 24">${ICO[id]}</svg></span><div><h2>${a.n}</h2><p>${a.d}</p></div></div>
    <p>You can carry 3. Swap one out?</p>
    <div class="perks sw">${R.slots.map((s, i) => `<button data-s="${i}" style="--c:${ABIL[s].col}"><svg viewBox="0 0 24 24">${ICO[s]}</svg><div><b>${ABIL[s].n}</b><span>Swap out · rank ${R.owned[s]}</span></div></button>`).join('')}</div>
    <button class="go alt" id="keepBtn">${o.pay ? 'Cancel' : `Keep mine · +${keep} gold`}</button></div>`;
  ov.hidden = false;
  Arcade.tone(523, 0.1, 'triangle', 0.14); Arcade.tone(784, 0.15, 'triangle', 0.14, 0, 0.1); Arcade.buzz('win');
  const opened = performance.now(), close = (took) => { ov.hidden = true; ov.innerHTML = ''; hudDirty = true; buildPad(); if (o.done) o.done(took); };
  ov.querySelectorAll('[data-s]').forEach((b) => {
    b.onclick = () => {
      if (performance.now() - opened < 350) return;   // don't let a spell tap land here by accident
      if (o.pay && !o.pay()) return;
      const i = +b.dataset.s; delete R.owned[R.slots[i]]; delete cds[R.slots[i]];
      R.slots[i] = id; R.owned[id] = 1;
      Arcade.buzz('click'); close(true); banner(a.n, 'NEW ABILITY', a.col, id);
    };
  });
  $('keepBtn').onclick = () => {
    if (performance.now() - opened < 350) return;
    if (keep) { R.gold += keep; Arcade.tone(1300, 0.05, 'square', 0.05); }
    Arcade.buzz('click'); close(false);
  };
}
function die() {
  state = 'dead'; R.hp = 0; hero.dead = 0; hudDirty = true;
  Arcade.tone(300, 0.8, 'sawtooth', 0.15, 50); Arcade.buzz('lose');
  const best = Arcade.best(BEST_KEY), isBest = R.floor > best;
  Arcade.best(BEST_KEY, R.floor);
  clearSave();
  setTimeout(() => showDeath(isBest), 1300);
}
function floorCleared() {
  state = 'camp';
  Arcade.best(BEST_KEY, R.floor + 1);
  R.floor++;
  // resting at camp heals a good part of your wounds
  const rest = Math.round(Math.min(R.maxHp - R.hp, R.maxHp * 0.3));
  R.hp += rest; R.camp = { rest, fresh: true };
  if (R.alchemy && R.potions < 5) { R.potions++; R.camp.pot = 1; }
  save(); showCamp();
}

// ---------------------------------------------------------------- HUD and pad
let hudDirty = true;
function updateHud() {
  $('hpFill').style.width = (Math.max(0, R.hp / R.maxHp) * 100).toFixed(1) + '%';
  $('hpText').textContent = `${Math.max(0, Math.ceil(R.hp))} / ${R.maxHp}`;
  $('gold').textContent = R.gold;
  $('floorLbl').textContent = 'Floor ' + R.floor;
  $('potN').textContent = R.potions;
  $('pot').classList.toggle('off', R.potions <= 0);
  hudDirty = false;
}
function updatePad() {
  document.querySelectorAll('.ab[data-id]').forEach((b) => {
    const id = b.dataset.id, left = cds[id] || 0, k = left > 0 ? left / abCd(id) : 0;
    b.style.setProperty('--p', k.toFixed(3));
    b.classList.toggle('cool', left > 0);
    const s = b.querySelector('s'); const txt = left > 0 ? Math.ceil(left) : '';
    if (s.textContent != txt) s.textContent = txt;
  });
  if (F && F.bossFoe && !$('bossBar').hidden) $('bossFill').style.width = (Math.max(0, F.bossFoe.hp / F.bossFoe.maxHp) * 100).toFixed(1) + '%';
}
// the 3 spells huddle in the bottom corner under your thumb (one in the corner, one beside it, one above);
// the potion waits in the other corner
const PAD_SPOTS = [[16, 16], [94, 16], [16, 94]];
function placePad() {
  const lefty = !!Arcade.settings.lefty, side = lefty ? 'left' : 'right', other = lefty ? 'right' : 'left';
  document.querySelectorAll('.ab').forEach((b, i) => {
    const [x, y] = PAD_SPOTS[i];
    b.style[other] = 'auto';
    b.style[side] = `calc(env(safe-area-inset-${side}, 0px) + ${x}px)`;
    b.style.bottom = `calc(env(safe-area-inset-bottom, 0px) + ${y}px)`;
  });
  const p = $('pot'); p.style[side] = 'auto'; p.style[other] = `calc(env(safe-area-inset-${other}, 0px) + 18px)`;
}
function buildPad() {
  const pad = $('pad');
  pad.querySelectorAll('.ab').forEach((b) => b.remove());
  R.slots.forEach((id, i) => {
    const b = document.createElement('button');
    b.className = 'ab' + (id ? '' : ' empty');
    if (id) {
      const a = ABIL[id];
      b.dataset.id = id; b.style.setProperty('--c', a.col);
      b.innerHTML = `<svg viewBox="0 0 24 24">${ICO[id]}</svg><s></s>`;
      b.setAttribute('aria-label', a.n);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (cast(id)) { b.classList.remove('fire'); void b.offsetWidth; b.classList.add('fire'); } });
    } else { b.innerHTML = '<span>?</span>'; b.setAttribute('aria-label', 'Empty slot'); b.addEventListener('pointerdown', (e) => { e.preventDefault(); toast('Find scrolls in chests to learn spells'); }); }
    pad.appendChild(b);
  });
  placePad();
}
$('pot').addEventListener('pointerdown', (e) => { e.preventDefault(); drinkPotion(); });
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const n = +e.key; if (n >= 1 && n <= SLOTS && R && R.slots[n - 1]) cast(R.slots[n - 1]);
  if (e.key === 'q' || e.key === 'Q') drinkPotion();
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dodge(-1, 0);
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dodge(1, 0);
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dodge(0, -1);
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dodge(0, 1);
});
// swipe anywhere on the dungeon: left/right to sidestep, up to dash forward, down to dash back
// (and change direction mid-drag for another one)
let sw = null;
cv.addEventListener('pointerdown', (e) => { sw = { id: e.pointerId, x: e.clientX, y: e.clientY, last: '' }; });
cv.addEventListener('pointermove', (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y, ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < 24) return;
  const dir = ax > ay * 1.1 ? (dx > 0 ? 'r' : 'l') : ay > ax * 1.1 ? (dy > 0 ? 'd' : 'u') : '';
  if (!dir || dir === sw.last) return;
  sw.last = dir; sw.x = e.clientX; sw.y = e.clientY;
  dodge(dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dir === 'u' ? -1 : dir === 'd' ? 1 : 0);
});
const swEnd = (e) => { if (sw && e.pointerId === sw.id) sw = null; };
cv.addEventListener('pointerup', swEnd); cv.addEventListener('pointercancel', swEnd);
let toastT = 0;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1200); }
let bannerT = 0;
function banner(title, kicker, col, ico) {
  const el = $('banner');
  el.style.setProperty('--c', col);
  el.innerHTML = `${ico ? `<svg viewBox="0 0 24 24">${ICO[ico]}</svg>` : ''}<div><small>${kicker}</small><b>${title}</b></div>`;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(bannerT); bannerT = setTimeout(() => el.classList.remove('on'), 2400);
}
let tipT = 0;
function tip(title, text, col) {
  const el = $('tip'); el.style.setProperty('--c', col);
  el.innerHTML = `<b>${title}</b>${text}`; el.hidden = false; el.onclick = () => { el.hidden = true; };
  clearTimeout(tipT); tipT = setTimeout(() => { el.hidden = true; }, 5500);
}

// ---------------------------------------------------------------- the skill tree screen (at camp)
// faint shapes behind each field: a sword, a shield, a ring of stars
const TREE_ART = (() => {
  const B = BRANCHES, bx = B[0].x, gx = B[1].x, ax = B[2].x, Y = (gy) => 70 + (gy + 1) * 74;
  const stars = Array.from({ length: 26 }, (_, i) => { const a = i * 2.39996, r = 60 + (i * 37) % 200; return `<circle cx="${(ax + Math.cos(a) * r * 1.05).toFixed(0)}" cy="${(Y(3.4) + Math.sin(a) * r).toFixed(0)}" r="${1 + (i % 3) * 0.7}"/>`; }).join('');
  return `<g fill="${B[0].col}" opacity=".07"><path d="M${bx - 22} ${Y(2.6)}h44v${Y(7.6) - Y(2.6)}l-22 ${Y(8.6) - Y(7.6)}l-22 -${Y(8.6) - Y(7.6)}z"/><rect x="${bx - 165}" y="${Y(2) - 16}" width="330" height="32" rx="16"/><rect x="${bx - 12}" y="${Y(0.3)}" width="24" height="${Y(1.9) - Y(0.3)}" rx="8"/></g>
    <path fill="${B[1].col}" opacity=".07" d="M${gx - 180} ${Y(0.7)} Q${gx} ${Y(0.1)} ${gx + 180} ${Y(0.7)} L${gx + 172} ${Y(3.4)} Q${gx + 150} ${Y(5.8)} ${gx} ${Y(7.6)} Q${gx - 150} ${Y(5.8)} ${gx - 172} ${Y(3.4)}Z"/>
    <g fill="${B[2].col}" opacity=".35">${stars}</g><circle cx="${ax}" cy="${Y(3.4)}" r="215" fill="none" stroke="${B[2].col}" stroke-width="2" stroke-dasharray="3 9" opacity=".18"/>`;
})();
const TV = { x: null, y: 0 };   // where the tree view is panned to (kept between visits)
function showTree(done, sel) {
  const ov = $('overlay');
  const nodeState = (t) => R.tree[t.id] ? 'got' : linked(t) ? (R.sp >= t.cost ? 'can' : 'next') : 'lock';
  const lines = TREE.filter((t) => t.req).flatMap((t) => t.req.map((r) => {
    const a = NODE[r], on = R.tree[t.id] && R.tree[r], open = R.tree[r] && !R.tree[t.id];
    return `<line x1="${a.x}" y1="${a.y}" x2="${t.x}" y2="${t.y}" class="${on ? 'on' : open ? 'open' : ''}" style="--c:${nodeCol(t)}"/>`;
  })).join('');
  const nodes = TREE.map((t) => { const st = nodeState(t); return `<button class="node ${st}${t.sp ? ' sp' : ''}${t.id === 'root' ? ' root' : ''}${t.br < 0 && t.id !== 'root' ? ' bridge' : ''}${sel === t.id ? ' sel' : ''}" data-n="${t.id}" style="left:${t.x}px;top:${t.y}px;--c:${nodeCol(t)}"><svg viewBox="0 0 24 24">${TREE_ICO[t.id]}</svg>${t.cost ? `<i>${st === 'got' ? '✓' : t.cost}</i>` : ''}</button>`; }).join('');
  const labels = BRANCHES.map((b) => `<span class="flabel" style="left:${b.x}px;top:${NODE[b.n === 'Blade' ? 'b_sharp' : b.n === 'Guard' ? 'g_tough' : 'a_boots'].y}px;--c:${b.col}">${b.n}</span>`).join('');
  const t = sel && NODE[sel];
  let info = '<p class="hint">Drag to look around. Tap a trait to see it.<br>Square traits are <b>special abilities</b>.</p>';
  if (t) {
    const st = nodeState(t);
    const why = !linked(t) ? 'Needs ' + t.req.map((r) => NODE[r].n).join(' or ') : `Needs ${t.cost} pts`;
    const btn = st === 'got' ? `<span class="max">${t.id === 'root' ? '' : 'LEARNED'}</span>` : st === 'can' ? `<button class="buy" id="learnBtn">Learn · ${t.cost} pt${t.cost > 1 ? 's' : ''}</button>` : `<span class="max">${why}</span>`;
    info = `<div class="tinfo${t.sp ? ' sp' : ''}" style="--c:${nodeCol(t)}"><span class="ico"><svg viewBox="0 0 24 24">${TREE_ICO[t.id]}</svg></span><div class="txt">${t.sp ? '<small>SPECIAL ABILITY</small>' : t.br < 0 && t.id !== 'root' ? '<small style="color:var(--c)">BRIDGE</small>' : ''}<b>${t.n}</b><span>${t.d}</span></div>${btn}</div>`;
  }
  ov.innerHTML = `<div class="tree"><div class="thead"><small>SKILL TREE</small><h2><b>${R.sp}</b> point${R.sp === 1 ? '' : 's'} to spend</h2></div>
    <div class="ttabs">${BRANCHES.map((b, i) => `<button data-tab="${i}" style="--c:${b.col}"><b>${b.n}</b><span>${branchSpent(i)} pts${TREE.some((x) => x.br === i && canLearn(x.id)) ? ' <i></i>' : ''}</span></button>`).join('')}</div>
    <div class="tview" id="tview"><div class="tworld" style="width:${TREE_W}px;height:${TREE_H}px"><svg class="tlines" width="${TREE_W}" height="${TREE_H}">${TREE_ART}${lines}</svg>${labels}${nodes}</div></div>
    <div class="tfoot">${info}
    <div class="tbtns">${R.elixirs ? `<button class="go alt" id="respecBtn">Forget all <small>elixir ×${R.elixirs} · ${treeSpent()} pts back</small></button>` : ''}<button class="go" id="treeDone">Done</button></div></div></div>`;
  ov.hidden = false;
  const view = $('tview'), world = view.firstChild, tabs = ov.querySelectorAll('[data-tab]');
  const vw = view.clientWidth, vh = view.clientHeight;
  if (TV.x == null) { TV.x = BRANCHES[1].x - vw / 2; TV.y = 0; }
  const fit = () => { TV.x = clamp(TV.x, -30, TREE_W - vw + 30); TV.y = clamp(TV.y, -20, Math.max(-20, TREE_H - vh + 20)); };
  const apply = () => {
    fit(); world.style.transform = `translate(${-TV.x}px,${-TV.y}px)`;
    // the tab for the field in the middle of the view lights up
    const cx = TV.x + vw / 2; let near = 0;
    BRANCHES.forEach((b, i) => { if (Math.abs(b.x - cx) < Math.abs(BRANCHES[near].x - cx)) near = i; });
    tabs.forEach((tb, i) => tb.classList.toggle('on', i === near));
  };
  apply();
  // drag to pan, with a little glide when you let go
  let drag = null, glide = 0;
  const stopGlide = () => { cancelAnimationFrame(glide); glide = 0; };
  view.addEventListener('pointerdown', (e) => { stopGlide(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0, moved: false }; });
  view.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly, now = performance.now(), dt = Math.max(1, now - drag.lt);
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) { drag.moved = true; try { view.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
    if (!drag.moved) return;
    TV.x -= dx; TV.y -= dy; drag.vx = -dx / dt; drag.vy = -dy / dt; drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = now; apply();
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.moved) {
      const n = e.target.closest && e.target.closest('[data-n]');
      if (n) { Arcade.buzz('click'); Arcade.tone(700, 0.04); showTree(done, n.dataset.n); }
      return;
    }
    let vx = d.vx * 16, vy = d.vy * 16;
    const step = () => { vx *= 0.92; vy *= 0.92; TV.x += vx; TV.y += vy; apply(); if (Math.hypot(vx, vy) > 0.3) glide = requestAnimationFrame(step); };
    if (performance.now() - d.lt < 80) glide = requestAnimationFrame(step);
  };
  view.addEventListener('pointerup', end); view.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) drag = null; });
  // the tabs glide the view over to a field
  tabs.forEach((tb, i) => { tb.onclick = () => {
    stopGlide(); Arcade.buzz('click'); Arcade.tone(600, 0.04);
    const fx = BRANCHES[i].x - vw / 2, fy = 0, sx = TV.x, sy = TV.y, t0 = performance.now();
    const go = () => { const k = Math.min(1, (performance.now() - t0) / 320), e = 1 - Math.pow(1 - k, 3); TV.x = sx + (fx - sx) * e; TV.y = sy + (fy - sy) * e; apply(); if (k < 1) glide = requestAnimationFrame(go); };
    glide = requestAnimationFrame(go);
  }; });
  const lb = $('learnBtn');
  if (lb) lb.onclick = () => {
    if (!learnNode(sel)) return;
    if (NODE[sel].sp) { Arcade.tone(523, 0.1, 'triangle', 0.12); Arcade.tone(659, 0.1, 'triangle', 0.12, 0, 0.09); Arcade.tone(1046, 0.25, 'triangle', 0.12, 0, 0.18); }
    else { Arcade.tone(523, 0.1, 'triangle', 0.12); Arcade.tone(784, 0.16, 'triangle', 0.12, 0, 0.1); }
    Arcade.buzz('win'); hudDirty = true;
    showTree(done, sel);
    ov.querySelector(`[data-n="${sel}"]`).classList.add('pop');
  };
  const rb = $('respecBtn');
  if (rb) rb.onclick = () => {
    if (!treeSpent()) { toast('Nothing to forget yet'); Arcade.buzz('nope'); return; }
    if (!rb.dataset.sure) { rb.dataset.sure = '1'; rb.firstChild.textContent = 'Tap again to forget '; Arcade.buzz('nope'); return; }
    R.elixirs--; respec(); Arcade.tone(880, 0.3, 'sine', 0.1, 220); Arcade.buzz('build'); hudDirty = true; showTree(done);
  };
  $('treeDone').onclick = () => { stopGlide(); ov.hidden = true; ov.innerHTML = ''; Arcade.buzz('click'); save(); if (done) done(); };
}

// ---------------------------------------------------------------- little scenes for the screens
const SCENE = {
  shop: `<svg viewBox="0 0 240 118" class="scene"><defs><radialGradient id="lantern"><stop offset="0" stop-color="#ffd76a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
    <circle cx="196" cy="44" r="34" fill="url(#lantern)" class="flick"/>
    <rect x="34" y="20" width="8" height="86" fill="#4a2c14"/><rect x="198" y="20" width="8" height="86" fill="#4a2c14"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M${26 + i * 24} 14h24v14a12 9 0 0 1-24 0z" fill="${i % 2 ? '#f4ead0' : '#ffd23f'}"/>`).join('')}
    <rect x="22" y="8" width="196" height="8" rx="3" fill="#7a4a22"/>
    <path d="M120 40c-16 0-24 14-24 30v14h48V70c0-16-8-30-24-30z" fill="#3a2550"/><path d="M120 44c-10 0-15 10-15 20 6 4 24 4 30 0 0-10-5-20-15-20z" fill="#140c1c"/>
    <circle cx="114" cy="60" r="2.6" fill="#ffd76a" class="blink"/><circle cx="126" cy="60" r="2.6" fill="#ffd76a" class="blink"/>
    <line x1="196" y1="16" x2="196" y2="34" stroke="#2a1a0c" stroke-width="2"/><rect x="189" y="34" width="14" height="18" rx="3" fill="#ffd76a" class="flick"/><rect x="189" y="34" width="14" height="18" rx="3" fill="none" stroke="#5a3a1a" stroke-width="2"/>
    <rect x="16" y="82" width="208" height="30" rx="4" fill="#6b4220"/><rect x="16" y="82" width="208" height="6" rx="3" fill="#8a5a2c"/>
    <path d="M52 82v-12h8v12zM50 70h12" stroke="#ff4a6a" stroke-width="0" fill="#e8304a"/><circle cx="56" cy="74" r="7" fill="#e8304a"/><rect x="53" y="62" width="6" height="6" fill="#c8c0d8"/>
    <circle cx="74" cy="76" r="5" fill="#6dff9e"/><rect x="72" y="67" width="4" height="5" fill="#c8c0d8"/>
    <circle cx="166" cy="76" r="6" fill="#b48cff"/><rect x="163" y="65" width="6" height="6" fill="#c8c0d8"/>
    <g fill="#ffd23f" stroke="#b8860b" stroke-width="1"><ellipse cx="184" cy="80" rx="8" ry="3"/><ellipse cx="184" cy="77" rx="8" ry="3"/><ellipse cx="184" cy="74" rx="8" ry="3"/></g></svg>`,
  forge: `<svg viewBox="0 0 240 118" class="scene"><defs><radialGradient id="coals"><stop offset="0" stop-color="#ffb35a"/><stop offset=".5" stop-color="#ff5a1f" stop-opacity=".6"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient></defs>
    <path d="M150 0h50v40l14 30H136l14-30z" fill="#3a3440"/><path d="M146 70h72v40h-72z" fill="#2c2730"/>
    <ellipse cx="182" cy="78" rx="46" ry="26" fill="url(#coals)" class="flick"/><rect x="152" y="74" width="60" height="10" rx="4" fill="#ff7a2a" class="flick"/>
    <path d="M40 66h82l-10 10H64l-6 12h16v12H46V88h8l-6-12H34c-4 0-6-6 6-10z" fill="#4c505c"/><rect x="40" y="62" width="74" height="6" rx="2" fill="#7a7e8c"/>
    <rect x="60" y="54" width="44" height="8" rx="3" fill="#ff9a3d" class="flick"/>
    <g transform="rotate(-35 112 30)"><rect x="104" y="20" width="34" height="14" rx="3" fill="#6a6e7c"/><rect x="118" y="32" width="5" height="40" rx="2" fill="#7a4a22"/></g>
    ${Array.from({ length: 7 }, (_, i) => `<circle cx="${70 + i * 5}" cy="56" r="1.6" fill="#ffd27a" class="spk" style="--dx:${(i - 3) * 9}px;animation-delay:${i * 0.17}s"/>`).join('')}
    <rect x="8" y="110" width="224" height="8" fill="#1c1820"/></svg>`,
  camp: `<svg viewBox="0 0 260 112" class="scene camp-scene"><circle cx="214" cy="22" r="11" fill="#f4e8c8" opacity=".9"/><circle cx="219" cy="19" r="10" fill="#0b0910"/>
    ${Array.from({ length: 16 }, (_, i) => `<circle cx="${(i * 67) % 250 + 6}" cy="${(i * 29) % 46 + 6}" r="${i % 3 ? 0.9 : 1.5}" fill="#fff" class="twk" style="animation-delay:${(i * 0.37) % 3}s"/>`).join('')}
    <path d="M0 96q60-14 130-6t130-4v26H0z" fill="#16121c"/>
    <path d="M22 96l34-50 34 50z" fill="#3b2f4c"/><path d="M56 46l-10 50h20z" fill="#211a2c"/>
    <path d="M206 98l6-44" stroke="#c8d0e0" stroke-width="3" stroke-linecap="round"/><path d="M201 64h22" stroke="#8a6a3a" stroke-width="4" stroke-linecap="round"/>
    <g transform="translate(110 46) scale(.62)"><g class="fire"><path d="M32 8c3 10 16 14 16 30a16 16 0 0 1-32 0c0-8 5-13 8-16 0 6 3 8 6 8 0-10-2-16 2-22z" fill="#ff8a3d"/><path d="M32 30c2 5 8 7 8 14a8 8 0 0 1-16 0c0-4 3-6 4-8 1 3 2 4 4 4 0-4-1-6 0-10z" fill="#ffd27a"/><path d="M14 56l36-8M50 56l-36-8" stroke="#6b4220" stroke-width="5" stroke-linecap="round"/></g></g></svg>`,
  grave: `<svg viewBox="0 0 220 150" class="scene grave"><defs><radialGradient id="candle"><stop offset="0" stop-color="#ffd76a" stop-opacity=".7"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="110" cy="138" rx="100" ry="14" fill="#1a1520"/>
    <path d="M70 136V62a40 40 0 0 1 80 0v74z" fill="#4a4556"/><path d="M76 136V64a34 34 0 0 1 68 0v72z" fill="#5c566a"/>
    <path d="M110 48v40M96 62h28" stroke="#3a3544" stroke-width="5" stroke-linecap="round"/>
    <text x="110" y="112" text-anchor="middle" font-family="Exo 2, sans-serif" font-weight="800" font-size="13" fill="#3a3544" letter-spacing="2">R.I.P.</text>
    <g transform="rotate(14 178 100)"><path d="M178 64v62" stroke="#c8d0e0" stroke-width="4"/><path d="M170 72h16" stroke="#8a6a3a" stroke-width="5" stroke-linecap="round"/><circle cx="178" cy="62" r="3" fill="#ffd23f"/></g>
    <path d="M24 132c4-8 10-12 18-12s12 6 14 12z" fill="#8a8f9c"/><path d="M30 126h22" stroke="#5c6070" stroke-width="2"/>
    <circle cx="58" cy="118" r="16" fill="url(#candle)" class="flick"/><rect x="55" y="120" width="6" height="14" fill="#efe6d0"/><path d="M58 112q3 4 0 8q-3-4 0-8z" fill="#ffb35a" class="flick"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M${30 + i * 32} 138l3-9 3 9" stroke="#3c5a34" stroke-width="2" fill="none"/>`).join('')}</svg>`,
};
const GREET = {
  shop: ['Wares for the brave, prices for the rich.', 'Coin first, questions never.', 'Back from the dark? Let\'s trade.', 'Everything here was found on someone less lucky.'],
  forge: ['Bring me a spell, I\'ll give it an edge.', 'Hot iron waits for no one.', 'Steel remembers every strike.', 'Hold still. This might sting.'],
};
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- shops, forges and springs on the floor
const STOCK = { stone: { n: 'Whetstone', d: '+2 attack', base: 90, col: '#c8d0e0' }, amulet: { n: 'Heart Amulet', d: '+20 max health', base: 90, col: '#ff6b7a' } };
const stockPrice = (k) => haggled(STOCK[k].base + 60 * R.buys[k]);
const potPrice = () => haggled(40);
const elixirPrice = () => haggled(60 + 10 * R.floor);
function campOffers() { return Object.keys(ABIL).filter((k) => !R.owned[k]).sort(() => Math.random() - 0.5).slice(0, 2); }
function spend(n) {
  if (R.gold < n) { toast('Not enough gold'); Arcade.buzz('nope'); return false; }
  R.gold -= n; hudDirty = true;
  Arcade.tone(1200, 0.05, 'square', 0.06); Arcade.tone(1600, 0.08, 'square', 0.06, 0, 0.05); Arcade.buzz('build');
  return true;
}
function stepPlaces() {
  if (state !== 'play' || !$('overlay').hidden) return;
  for (const p of F.places) {
    if (p.used) continue;
    const d = Math.hypot(p.x - hero.x, p.y - hero.y);
    if (!p.tipped && p.y < hero.y && hero.y - p.y < 6) { p.tipped = true; if (markSeen('tip-place2')) tip(`${PLACES[p.kind].n} ahead`, 'Swipe toward it. Once he is inside the dotted ring, your knight walks in.', PLACES[p.kind].col); }
    if (d > 0.6) continue;
    enterPlace(p); return;
  }
}
function enterPlace(p) {
  if (p.kind === 'spring') {
    p.used = true; healHero(R.maxHp * 0.4); sparks(p.x, p.y, '#9fe8ff', 22, 2.5, 0.7);
    banner('Healing spring', 'RESTORED', PLACES.spring.col); Arcade.tone(520, 0.3, 'sine', 0.12, 1040); Arcade.buzz('win');
    return;
  }
  hero.dash = null; openPlace(p);
}
const rowAb = (id, right) => { const a = ABIL[id]; return `<div class="row" style="--c:${a.col}"><span class="eq on"><svg viewBox="0 0 24 24">${ICO[id]}</svg></span><div class="txt"><b>${a.n}${R.owned[id] ? ` <span class="pips">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= R.owned[id] ? 'on' : ''}"></i>`).join('')}</span>` : ''}</b><span>${a.d}</span></div>${right}</div>`; };
const buyBtn = (price, attr, off) => `<button class="buy${R.gold < price || off ? ' poor' : ''}" ${attr}>$${price}</button>`;
function openPlace(p, again) {
  const P = PLACES[p.kind], ov = $('overlay');
  let rows = '';
  if (p.kind === 'shop') {
    if (!p.offers) p.offers = campOffers();
    rows = `<h3>SPELLS</h3>${p.offers.map((id) => rowAb(id, p.sold.includes(id) || R.owned[id] ? '<span class="max">SOLD</span>' : buyBtn(abPrice(id), `data-ab="${id}"`))).join('')}
      <h3>SUPPLIES</h3><div class="row" style="--c:#ff4a6a"><span class="eq"><svg viewBox="0 0 24 24" style="color:#ff4a6a">${ICO.potion}</svg></span><div class="txt"><b>Potion</b><span>Heals ${R.alchemy ? 90 : 45}% · you have ${R.potions}/5</span></div>${buyBtn(potPrice(), 'data-pot="1"', R.potions >= 5)}</div>
      <div class="row" style="--c:#b48cff"><span class="eq"><svg viewBox="0 0 24 24" style="color:#b48cff">${ICO.potion}</svg></span><div class="txt"><b>Elixir of Forgetting</b><span>Reset your skill tree at camp${R.elixirs ? ` · you have ${R.elixirs}` : ''}</span></div>${buyBtn(elixirPrice(), 'data-elx="1"', R.elixirs >= 2)}</div>`;
  } else {
    const mine = R.slots.filter(Boolean);
    rows = `<h3>TEMPER YOUR SPELLS</h3>${mine.length ? mine.map((id) => rowAb(id, R.owned[id] >= MAX_RANK ? '<span class="max">MAX</span>' : buyBtn(upCost(R.owned[id]), `data-up="${id}"`))).join('') : '<p class="none">No spells to temper yet. Find scrolls in chests.</p>'}
      <h3>GEAR</h3>${['stone', 'amulet'].map((k) => { const st = STOCK[k]; return `<div class="row" style="--c:${st.col}"><span class="eq dot"></span><div class="txt"><b>${st.n}</b><span>${st.d}</span></div>${buyBtn(stockPrice(k), `data-st="${k}"`)}</div>`; }).join('')}`;
  }
  if (!p.greet) p.greet = pick(GREET[p.kind]);
  ov.innerHTML = `<div class="place" style="--pc:${P.col}"><div class="phead">${SCENE[p.kind]}<small>${P.label}</small><h2>${P.n}</h2><p class="greet">"${p.greet}"</p>
    <p class="purse"><svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="9" fill="#ffd23f"/><circle cx="12" cy="12" r="6" fill="none" stroke="#b8860b" stroke-width="2"/></svg>${R.gold}</p></div>${rows}<button class="go" id="leaveBtn">Leave</button></div>`;
  ov.hidden = false;
  if (!again) { Arcade.tone(660, 0.1, 'triangle', 0.12); Arcade.tone(880, 0.12, 'triangle', 0.1, 0, 0.08); Arcade.buzz('click'); }
  const opened = again ? 0 : performance.now(), ok = () => performance.now() - opened > 400;   // a swipe or spell tap shouldn't buy something by accident
  const redo = () => { const y = ov.scrollTop; openPlace(p, true); ov.scrollTop = y; };
  ov.querySelectorAll('[data-ab]').forEach((b) => b.onclick = () => {
    if (!ok()) return;
    const id = b.dataset.ab, price = abPrice(id), free = R.slots.indexOf(null);
    if (free >= 0) { if (spend(price)) { p.sold.push(id); R.owned[id] = 1; R.slots[free] = id; buildPad(); redo(); } return; }
    if (R.gold < price) { spend(price); return; }
    offerSwap(id, { pay: () => spend(price), done: (took) => { if (took) p.sold.push(id); openPlace(p, true); } });
  });
  ov.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { if (!ok()) return; const id = b.dataset.up; if (spend(upCost(R.owned[id]))) { R.owned[id]++; buildPad(); redo(); } });
  ov.querySelectorAll('[data-st]').forEach((b) => b.onclick = () => { if (!ok()) return; const k = b.dataset.st; if (spend(stockPrice(k))) { R.buys[k]++; if (k === 'stone') R.atk += 2; else { R.maxHp += 20; R.hp += 20; } redo(); } });
  const pb = ov.querySelector('[data-pot]');
  if (pb) pb.onclick = () => { if (!ok()) return; if (R.potions >= 5) { toast('You can carry 5'); return; } if (spend(potPrice())) { R.potions++; redo(); } };
  const eb = ov.querySelector('[data-elx]');
  if (eb) eb.onclick = () => { if (!ok()) return; if (R.elixirs >= 2) { toast('You can carry 2'); return; } if (spend(elixirPrice())) { R.elixirs++; toast('Drink it at camp to reset your skills'); redo(); } };
  $('leaveBtn').onclick = () => { if (!ok()) return; p.used = true; ov.hidden = true; ov.innerHTML = ''; hudDirty = true; Arcade.buzz('click'); };
}

// ---------------------------------------------------------------- camp between floors: rest, and choose your level-up blessings
function showCamp() {
  const scr = $('screen'); scr.hidden = false; scr.className = 'screen camp';
  $('pad').hidden = true; $('hud').hidden = true; $('bossBar').hidden = true;
  const c = R.camp || (R.camp = { rest: 0 });
  // fresh points? open the tree straight away (once)
  if (c.fresh && R.sp > 0) { c.fresh = false; save(); scr.innerHTML = ''; showTree(() => showCamp()); return; }
  c.fresh = false;
  scr.innerHTML = `<div class="campw rest">
    <div class="camp-top">${SCENE.camp}
      <small>CAMP</small><h1>Floor ${R.floor - 1} cleared</h1>
      <p>Level ${R.level} · ${Math.ceil(R.hp)}/${R.maxHp} health${c.rest ? ` <em>(+${c.rest})</em>` : ''} · <span class="g">$${R.gold}</span>${c.pot ? ' · <em>+1 potion</em>' : ''}</p></div>
    <button class="treebtn${R.sp ? ' hot' : ''}" id="treeBtn"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.6" fill="currentColor"/><circle cx="6" cy="19" r="2.6" fill="currentColor"/><circle cx="18" cy="19" r="2.6" fill="currentColor"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 5v7M12 12l-6 7M12 12l6 7" stroke="currentColor" stroke-width="2"/></svg><b>Skill tree</b><span>${R.sp ? `${R.sp} point${R.sp === 1 ? '' : 's'} to spend` : `${Object.keys(R.tree).length - 1} of ${TREE.length - 1} traits`}</span></button>
    <div class="kit">${R.slots.map((id) => id ? `<span class="kchip" style="--c:${ABIL[id].col}"><svg viewBox="0 0 24 24">${ICO[id]}</svg><b>${ABIL[id].n}</b><i>rank ${R.owned[id]}</i></span>` : '<span class="kchip empty"><b>?</b><i>empty</i></span>').join('')}</div>
    <button class="go" id="descend">Descend to floor ${R.floor}${R.floor % 5 === 0 ? ' · Boss' : ''}</button>
    <button class="go alt" id="campHome">Main screen</button></div>`;
  $('treeBtn').onclick = () => { Arcade.buzz('click'); showTree(() => showCamp()); };
  $('descend').onclick = () => { Arcade.buzz('click'); R.camp = null; save(); startFloor(); };
  $('campHome').onclick = () => { Arcade.buzz('click'); showTitle(); };
}

// ---------------------------------------------------------------- screens
function showTitle() {
  state = 'title';
  const scr = $('screen'), saved = loadSave(), best = Arcade.best(BEST_KEY);
  scr.hidden = false; scr.className = 'screen';
  $('pad').hidden = true; $('hud').hidden = true; $('bossBar').hidden = true;
  // a quiet floor behind the title, with your knight strolling through it
  genFloor(1); F.foes = []; F.chests = []; hero.dead = 0; hero.swing = 0; hero.guard = hero.cry = hero.whirl = 0; hero.dash = null; hero.x = pathX(-6); hero.y = -6; camY = camTarget();
  scr.innerHTML = `<div class="title"><canvas id="titleKnight" width="240" height="240"></canvas>
    <h1>WANDERBLADE</h1><p class="sub">Your knight fights on his own.<br>Swipe to dodge. Tap to cast.</p>
    ${best ? `<p class="best">Deepest: floor ${best}</p>` : ''}
    ${saved ? `<button class="go" id="contBtn">Continue · floor ${saved.floor}<small>Level ${saved.level} · ${Object.keys(saved.owned).length}/3 spells · $${saved.gold}</small></button>` : ''}
    <button class="go${saved ? ' alt' : ''}" id="newBtn">New run</button></div>`;
  const tk = $('titleKnight').getContext('2d'); tk.scale(2, 2);
  let tt = 0; const spin = () => { if (state !== 'title' || !$('titleKnight')) return; tt += 0.016; tk.clearRect(0, 0, 120, 120); drawKnight(tk, 60, 58, 90, -Math.PI / 2 + Math.sin(tt * 1.2) * 0.5, Math.max(0, Math.sin(tt * 2.5)) ** 8, 0, { t: tt }); requestAnimationFrame(spin); };
  spin();
  if (saved) $('contBtn').onclick = () => { Arcade.buzz('click'); R = saved; if (R.camp) { state = 'camp'; showCamp(); } else startFloor(); };
  const nb = $('newBtn');
  nb.onclick = () => {
    if (saved && !nb.dataset.sure) { nb.dataset.sure = '1'; nb.textContent = 'Tap again to replace your save'; Arcade.buzz('nope'); return; }
    Arcade.buzz('click'); R = newRunState(); clearSave(); startFloor();
  };
}
function showDeath(isBest) {
  const scr = $('screen'); scr.hidden = false; scr.className = 'screen fallen-bg';
  $('pad').hidden = true; $('overlay').hidden = true; $('hud').hidden = true; $('bossBar').hidden = true;
  const specials = Object.keys(R.tree).filter((id) => NODE[id] && NODE[id].sp);
  const stats = [['Floor', R.floor], ['Level', R.level], ['Foes slain', R.kills], ['Gold earned', R.goldEarned || 0], ['Traits', Object.keys(R.tree).length - 1], ['Time', fmtTime(R.time || 0)]];
  scr.innerHTML = `<div class="fallen"><div class="ash">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 53) % 100}%;animation-delay:${(i * 0.61) % 5}s;animation-duration:${5 + (i % 4)}s"></i>`).join('')}</div>
    ${SCENE.grave}
    <h1 class="lose">FALLEN</h1>
    <p class="epitaph">Slain by ${R.killer || 'the dark'}<br>on floor ${R.floor}, in ${F ? F.theme.name.replace(/^(?!The )/, 'the ') : 'the dungeon'}</p>
    ${isBest ? '<p class="record">★ Deepest you have ever gone ★</p>' : `<p class="prev">Your deepest: floor ${Arcade.best(BEST_KEY)}</p>`}
    <div class="fstats">${stats.map(([k, v], i) => `<div style="animation-delay:${0.5 + i * 0.08}s"><b>${v}</b><span>${k}</span></div>`).join('')}</div>
    ${R.slots.some(Boolean) || specials.length ? `<div class="fkit">${R.slots.filter(Boolean).map((id) => `<span class="kchip" style="--c:${ABIL[id].col}"><svg viewBox="0 0 24 24">${ICO[id]}</svg><b>${ABIL[id].n}</b><i>rank ${R.owned[id]}</i></span>`).join('')}</div>
    ${specials.length ? `<div class="fspec">${specials.map((id) => `<span style="--c:${nodeCol(NODE[id])}"><svg viewBox="0 0 24 24">${TREE_ICO[id]}</svg>${NODE[id].n}</span>`).join('')}</div>` : ''}` : ''}
    <button class="go" id="againBtn">Rise again</button><button class="go alt" id="homeBtn">Main screen</button></div>`;
  Arcade.tone(196, 0.6, 'sine', 0.08); Arcade.tone(147, 0.9, 'sine', 0.08, 0, 0.35);
  $('againBtn').onclick = () => { Arcade.buzz('click'); R = newRunState(); startFloor(); };
  $('homeBtn').onclick = () => { Arcade.buzz('click'); showTitle(); };
}
function startFloor() {
  genFloor(R.floor);
  Object.assign(hero, { x: pathX(0.5), y: 0.5, face: -Math.PI / 2, swing: 0, atkCd: 0.5, inv: 0, guard: 0, cry: 0, whirl: 0, dash: null, dodgeCd: 0, hurtT: 0, target: null, flash: 0, dead: 0,
    aegisT: 0, ripT: 0, sb: 0, wrath: 0, staticT: 1, echoN: 0, fzTg: null, fzN: 0 });
  for (const k in cds) cds[k] = 0;
  swapQ = [];
  F.introT = 0; camY = camTarget();
  state = 'play';
  $('screen').hidden = true; $('pad').hidden = false; $('hud').hidden = false; $('overlay').hidden = true; $('bossBar').hidden = true;
  buildPad(); hudDirty = true; layoutIfNeeded();
  setTimeout(() => banner(`Floor ${R.floor}`, F.theme.name.toUpperCase(), F.boss ? '#ff5a5a' : '#c9b48a'), 250);
  if (R.floor === 1 && markSeen('tip-start')) setTimeout(() => tip('Hands off!', 'Your knight walks and fights on his own. Swipe to dodge: sideways to step, up or down to dash.', '#7fd8ff'), 1600);
  save();
}
let laidOut = false;
function layoutIfNeeded() { if (!laidOut) { layout(); laidOut = true; } }

// ---------------------------------------------------------------- menu and loop
let menuSheet = null;
$('menuBtn').onclick = () => {
  Arcade.buzz('click');
  menuSheet = Arcade.menu(`<div class="arc-group"><button class="arc-row link" id="mHow"><b>How to play</b></button>${state === 'play' ? '<button class="arc-row danger" id="mQuit"><b>Give up this run</b></button>' : ''}</div>`, (s) => {
    s.el.querySelector('#mHow').onclick = () => { s.close(); howTo(); };
    const q = s.el.querySelector('#mQuit');
    if (q) q.onclick = () => { if (!q.dataset.sure) { q.dataset.sure = '1'; q.querySelector('b').textContent = 'Tap again: your knight falls'; Arcade.buzz('nope'); return; } s.close(); R.hp = 0; die(); };
  });
  const orig = menuSheet.close; menuSheet.close = (i) => { menuSheet = null; orig(i); };
};
function howTo() {
  Arcade.sheet('HOW TO PLAY', `<div class="how">
    <p><b>You don't steer.</b> Your knight walks the dungeon, picks fights and swings his sword on his own.</p>
    <p><b>Swipe</b> anywhere: left or right to sidestep, up to dash forward, down to dash back. He can't be hit mid-dash. Use it on <b>red circles</b>, arrows and big swings.</p>
    <p><b>Tap a spell</b> to cast it. Spells aim themselves. You carry up to 3.</p>
    <p><b>Shops, forges and springs</b> sit off the path, at most one a floor. Swipe toward one: once your knight is inside its dotted ring he walks in, even in the middle of a fight.</p>
    <p><b>Level ups</b> and bosses give skill points. Spend them at camp on the skill tree: one big tree you drag around, with Blade, Guard and Arcane growing from the middle and bridges between them. A trait needs any trait linked to it. Square traits are <b>special abilities</b>. The merchant sells an elixir that resets the tree.</p>
    <p><b>Scrolls</b> teach spells up to rank 3. Only the forge takes them higher.</p>
    <p>A boss waits every 5th floor. At the end of each floor, your knight opens the big door and heads deeper.</p></div>`);
}
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!F) return;
  const paused = menuSheet || Arcade.openSheet || !$('overlay').hidden || document.hidden || (state !== 'play' && state !== 'exit' && state !== 'dead' && state !== 'title');
  if (!paused && state !== 'title') {
    acc += dt; let n = 0;
    while (acc >= 1 / 60 && n < 8) { step(1 / 60); acc -= 1 / 60; n++; }
    if (n >= 8) acc = 0;
  } else if (state === 'title') { F.t += dt; F.introT = 9; hero.y -= dt * 0.6; hero.x = pathX(hero.y); hero.moving = true; hero.walk += dt; hero.face = -Math.PI / 2; if (hero.y < -F.len + 6) hero.y = -6; }
  camY += (camTarget() - camY) * Math.min(1, dt * 5);
  if (R && hudDirty) updateHud();
  if (R) updatePad();
  if (state !== 'camp') render();
}
window.onArcadeSettings = (k) => { if (k === 'lefty') placePad(); };
document.addEventListener('visibilitychange', () => { last = performance.now(); });
layout(); laidOut = true;
showTitle();
requestAnimationFrame(frame);

// for testing
window.WanderDebug = { get R() { return R; }, get F() { return F; }, hero, cds, cast, dodge, step, offerSwap, get swapQ() { return swapQ; }, learn, startFloor, showCamp, floorCleared, get state() { return state; }, set state(v) { state = v; }, ABIL, FOES, newRunState, setR: (r) => { R = r; }, showTree, learnNode, respec, TREE, canLearn };
