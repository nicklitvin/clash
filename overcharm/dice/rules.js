// Clatter's rules: roll five dice, pick some to roll again, then pick the ones to score.
// The best hand the picked dice make gives the mult, and its dice added up are the points. The others don't score, and charms and
// upgrades that work per die skip them. Picks that make nothing else are a High Roll: only the highest die scores. When a rule bans even that, it scores without mult. Dice that didn't score stay for the next throw.
// The first roll of a throw is free. Rerolls are shared by the whole round, and one covers any number of dice.
(function (root) {
  'use strict';
  const { Run, COMMON, r1 } = typeof require !== 'undefined' ? require('../shared/run.js') : root.RunKit;
  const REROLLS = 2, HAND_PRICE = 3, BOX_PRICE = 4;
  const SHOP = { hand: 0.54, tweak: 0.82 };   // chances for a bottom slot, added up: 54% hand level-up, 28% die upgrade, 18% wheel
  // every hand: its mult and dice that show it. rare: needs more than five dice, so only a charm that adds dice makes it possible. It scores, but never comes up as an upgrade
  const HANDS = {
    high: { name: 'High Roll', mult: 1, up: 8, eg: [6] },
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
  const TARGETS = [180, 310, 500, 780, 1250, 1980, 3050, 4600, 6900, 10000, 14200, 20500];

  const prevText = (run, what) => (run.prev ? `${what} ${HANDS[run.prev].name}` : 'waiting for your first hand');
  // die: runs for each die that scores. passive: changes what counts, so the preview shows it too.
  // clear: when a round is cleared. restock: when the shop is restocked. a.grow makes the charm itself bigger for the rest of the run.
  // e = { v: this die, vals, same: biggest match, row: length of the run, both in the scored hand, left: rolls not used, total: every die on the table, on: the dice that score, hand: the best hand's id, prev: the last throw's }
  const CHARMS = Object.assign(COMMON('throw'), {
    boat: { name: 'Paper Boat', rar: 0, text: 'Every scoring die gives +4 points', die: (a) => a.pts(4) },
    bell: { name: 'Brass Bell', rar: 0, text: 'Scoring 6s give +8 points and +1 mult', die: (a, e) => { if (e.v === 6) { a.pts(8); a.mult(1); } } },
    fish: { name: 'Goldfish', rar: 0, text: 'Scoring 1s and 2s give +4 mult', die: (a, e) => e.v <= 2 && a.mult(4) },
    sun: { name: 'Sun Pin', rar: 0, text: 'Even scoring dice give +2 mult', die: (a, e) => e.v % 2 === 0 && a.mult(2) },
    moon: { name: 'Moon Pin', rar: 0, text: 'Odd scoring dice give +2 mult', die: (a, e) => e.v % 2 === 1 && a.mult(2) },
    cherries: { name: 'Twin Cherries', rar: 0, text: 'Any dice that match: +7 mult', add: (a, e) => e.same >= 2 && a.mult(7) },
    leaf: { name: 'Leaf Pin', rar: 0, text: 'Any run of 3 or more: +10 mult', add: (a, e) => e.row >= 3 && a.mult(10) },
    cat: { name: 'Lucky Cat', rar: 1, text: '+4 mult for each reroll you have left', add: (a, e) => a.mult(4 * e.left) },
    teapot: { name: 'Teapot', rar: 1, text: '+2 rerolls every round', rolls: 2 },
    snowball: { name: 'Snowball', rar: 1, text: 'Grows by +2 mult each time 3 or more dice match', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (e.same >= 3) a.grow(2); a.mult(e.n()); } },
    ribbon: { name: 'Rainbow Ribbon', rar: 1, text: '×1 more for each different hand you already scored this round', now: (n, run) => `×${1 + run.variety}`, times: (a, e) => e.run.variety && a.x(1 + e.run.variety) },
    candle: { name: 'Candle', rar: 1, text: 'All dice on the table add up to exactly 17: ×4', times: (a, e) => e.total === 17 && a.x(4) },
    centipede: { name: 'Centipede', rar: 1, text: 'A run of 4 or more: ×2.5', times: (a, e) => e.row >= 4 && a.x(2.5) },
    mirror: { name: 'Hand Mirror', rar: 1, text: 'Your 2 highest scoring dice score twice', passive: true, twice: true },
    elastic: { name: 'Rubber Band', rar: 1, text: 'Runs may skip a number once', passive: true, skip: true },
    bullseye: { name: 'Bullseye', rar: 2, text: '4 or more dice match: ×2.5', times: (a, e) => e.same >= 4 && a.x(2.5) },
    magnet: { name: 'Magnet', rar: 2, text: 'Throw 1 more die', dice: 1 },
    pins: { name: 'Juggling Pins', rar: 1, text: 'Throw 1 more die, but ×0.8 every throw', dice: 1, times: (a) => a.x(0.8) },
    octopus: { name: 'Octopus', rar: 2, text: 'Throw 2 more dice, but get 1 reroll fewer every round', dice: 2, rolls: -1 },
    plane: { name: 'Paper Plane', rar: 1, text: 'Throw 1 die fewer, but ×2 every throw', dice: -1, times: (a) => a.x(2) },
    cactus: { name: 'Cactus', rar: 2, text: 'Throw 2 dice fewer, but ×3.5 every throw', dice: -2, times: (a) => a.x(3.5) },
    starjar: { name: 'Star Jar', rar: 2, text: 'Grows by ×0.1 each time 3 or more dice match', n: 1, now: (n) => `×${n.toFixed(1)}`, times: (a, e) => { if (e.same >= 3) a.grow(0.1); if (e.n() > 1.01) a.x(r1(e.n())); } },
    // points
    brick: { name: 'Gold Brick', rar: 0, text: '+15 points every throw', add: (a) => a.pts(15) },
    socks: { name: 'Odd Socks', rar: 0, text: 'Any dice that match: +20 points', add: (a, e) => e.same >= 2 && a.pts(20) },
    ladder: { name: 'Ladder', rar: 0, text: 'Any run of 3 or more: +25 points', add: (a, e) => e.row >= 3 && a.pts(25) },
    net: { name: 'Safety Net', rar: 0, text: 'Dice outside your hand give their points too', add: (a, e) => a.pts(e.vals.reduce((n, v, i) => n + (e.on.includes(i) ? 0 : v), 0)) },
    abacus: { name: 'Abacus', rar: 1, text: 'Scoring dice give double their points', die: (a, e) => a.pts(e.v) },
    chest: { name: 'Treasure Chest', rar: 1, text: '+2 points for every coin you hold, up to +50', now: (n, run) => `+${Math.min(50, run.coins * 2)} points`, add: (a, e) => a.pts(Math.min(50, e.run.coins * 2)) },
    mountain: { name: 'Mountain', rar: 1, text: 'Grows by +6 points each time you clear a round', n: 6, now: (n) => `+${n} points`, clear: (a) => a.grow(6), add: (a, e) => a.pts(e.n()) },
    crystal: { name: 'Crystal Ball', rar: 2, text: 'Doubles all your points', times: (a, e) => a.pts(e.run.pts) },
    domino: { name: 'Domino', rar: 0, text: 'Even scoring dice give +6 points', die: (a, e) => e.v % 2 === 0 && a.pts(6) },
    button: { name: 'Shirt Button', rar: 0, text: 'Odd scoring dice give +6 points', die: (a, e) => e.v % 2 === 1 && a.pts(6) },
    campfire: { name: 'Campfire', rar: 0, text: '+10 points for each throw you already used this round', now: (n, run) => `+${10 * (run.handsMax - run.hands)} points`, add: (a, e) => a.pts(10 * (e.run.handsMax - e.run.hands)) },
    telescope: { name: 'Telescope', rar: 0, text: 'Score just a High Roll: +50 points', add: (a, e) => e.hand === 'high' && a.pts(50) },
    caterpillar: { name: 'Caterpillar', rar: 1, text: 'Grows by +5 points each time you score a run of 3 or more', n: 0, now: (n) => `+${n} points`, add: (a, e) => { if (e.row >= 3) a.grow(5); a.pts(e.n()); } },
    book: { name: 'Spell Book', rar: 1, text: '+10 points for every level of the hand you score', add: (a, e) => e.hand && a.pts(10 * e.run.level(e.hand)) },
    toolbox: { name: 'Toolbox', rar: 1, text: '+6 points for every upgrade on your dice', now: (n, run) => `+${6 * run.upgrades} points`, add: (a, e) => a.pts(6 * e.run.upgrades) },
    suitcase: { name: 'Suitcase', rar: 1, text: '+8 points for each charm you own', now: (n, run) => `+${8 * run.charms.length} points`, add: (a, e) => a.pts(8 * e.run.charms.length) },
    rocket: { name: 'Rocket', rar: 1, text: 'First throw of the round: triple your points', times: (a, e) => e.first && a.pts(2 * e.run.pts) },
    elephant: { name: 'Elephant', rar: 1, text: '4 or more dice score: +40 points', add: (a, e) => e.on.length >= 4 && a.pts(40) },
    whale: { name: 'Whale', rar: 2, text: 'Every scoring die gives +12 points', die: (a) => a.pts(12) },
    volcano: { name: 'Volcano', rar: 2, text: 'Grows by +1 point for every die that scores', n: 0, now: (n) => `+${n} points`, add: (a, e) => { a.grow(e.on.length); a.pts(e.n()); } },
    // for small hands. hand is the one that scored, so a better hand doesn't count
    teddy: { name: 'Teddy Bear', rar: 0, text: 'Score just a Pair: +20 mult', add: (a, e) => e.hand === 'pair' && a.mult(20) },
    shell: { name: 'Seashell', rar: 0, text: 'Score just a Run of 3: +20 mult', add: (a, e) => e.hand === 'row3' && a.mult(20) },
    ant: { name: 'Ant', rar: 1, text: 'Scoring dice add up to 10 or less: ×3', times: (a, e) => e.on.reduce((n, i) => n + e.vals[i], 0) <= 10 && a.x(3) },
    mouse: { name: 'Mouse', rar: 1, text: 'Score just a Pair: ×4', times: (a, e) => e.hand === 'pair' && a.x(4) },
    snail: { name: 'Snail', rar: 1, text: 'Grows by +5 mult each time you score just a Pair or Two pair', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (e.hand === 'pair' || e.hand === 'pairs') a.grow(5); a.mult(e.n()); } },
    duck: { name: 'Rubber Duck', rar: 2, text: 'Score just a Pair, Two pair or Run of 3: ×3', times: (a, e) => ['pair', 'pairs', 'row3'].includes(e.hand) && a.x(3) },
    // for the same hand again, or a different one. prev is the last hand scored, in this round or an earlier one
    parrot: { name: 'Parrot', rar: 1, text: 'Score the same hand as last time: ×2.5', now: (n, run) => prevText(run, 'needs'), times: (a, e) => e.hand && e.hand === e.prev && a.x(2.5) },
    chameleon: { name: 'Chameleon', rar: 1, text: 'Score a different hand than last time: ×2', now: (n, run) => prevText(run, 'needs anything but'), times: (a, e) => e.hand && e.prev && e.hand !== e.prev && a.x(2) },
    record: { name: 'Broken Record', rar: 1, text: 'Grows by +7 mult each time you repeat your last hand. A different hand resets it', n: 0, now: (n, run) => `+${n} mult${run.prev ? `, last hand: ${HANDS[run.prev].name}` : ''}`, add: (a, e) => { if (e.hand && e.hand === e.prev) a.grow(7); else if (e.hand && e.n()) a.grow(-e.n()); a.mult(e.n()); } },
    passport: { name: 'Passport', rar: 1, text: 'Grows by +8 mult the first time you score each hand in a run', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (e.hand && !(e.run.stats.hands_ || {})[e.hand]) a.grow(8); a.mult(e.n()); } },
    // coins. pay: when a round is cleared, from the run, the charm's n and the coins held before the round pays. after: once it has paid
    goose: { name: 'Golden Goose', rar: 0, text: '+3 coins each time you clear a round', pay: () => 3 },
    penny: { name: 'Lucky Penny', rar: 0, text: 'Scoring 1s give +1 coin', die: (a, e) => e.v === 1 && a.coin() },
    purse: { name: 'Coin Purse', rar: 0, text: 'Clear a round: +2 coins for each reroll you have left', now: (n, run) => `+${2 * run.rolls} coins`, pay: (run) => 2 * run.rolls },
    magpie: { name: 'Magpie', rar: 1, text: '3 or more dice match: +2 coins', add: (a, e) => e.same >= 3 && a.coin(e.on, 2) },
    safe: { name: 'Safe', rar: 1, text: 'Clear a round: +1 coin for every 4 coins you hold, up to +6', now: (n, run) => `+${Math.min(6, Math.floor(run.coins / 4))} coins`, pay: (run, n, held) => Math.min(6, Math.floor(held / 4)) },
    tree: { name: 'Money Tree', rar: 1, text: 'Clear a round: +2 coins, and 1 more every time, up to +8', n: 2, now: (n) => `+${n} coins`, pay: (run, n) => n, after: (c) => { c.n = Math.min(8, c.n + 1); } },
    // these keep growing through the whole run
    sprout: { name: 'Sprout', rar: 0, text: 'Grows by +2 points every throw', n: 0, now: (n) => `+${n} points`, add: (a, e) => { a.grow(2); a.pts(e.n()); } },
    bag: { name: 'Shopping Bag', rar: 0, text: 'Grows by +2 mult each time you restock the shop', n: 2, now: (n) => `+${n} mult`, restock: (a) => a.grow(2), add: (a, e) => a.mult(e.n()) },
    train: { name: 'Toy Train', rar: 1, text: 'Grows by +3 mult each time you throw a run of 3 or more', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (e.row >= 3) a.grow(3); a.mult(e.n()); } },
    balloon: { name: 'Balloon', rar: 1, text: 'Grows by +3 mult each time you score without rerolling', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { if (!e.used) a.grow(3); a.mult(e.n()); } },
    beehive: { name: 'Beehive', rar: 1, text: 'Grows by +4 mult each time you clear a round', n: 4, now: (n) => `+${n} mult`, clear: (a) => a.grow(4), add: (a, e) => a.mult(e.n()) },
    egg: { name: 'Dragon Egg', rar: 2, text: 'Grows by ×0.2 each time you clear a round', n: 1.2, now: (n) => `×${n.toFixed(1)}`, clear: (a) => a.grow(0.2), times: (a, e) => a.x(r1(e.n())) },
    // unlocked by achievements (GOALS)
    acorn: { name: 'Acorn', rar: 0, locked: true, text: '+1 mult for every round you have reached', now: (n, run) => `+${run.round} mult`, add: (a, e) => a.mult(e.run.round) },
    fire: { name: 'Fire Pin', rar: 0, locked: true, text: 'Scoring 5s and 6s give +2 mult', die: (a, e) => e.v >= 5 && a.mult(2) },
    clover: { name: 'Four-Leaf Clover', rar: 0, locked: true, text: 'Scoring 4s give +5 mult', die: (a, e) => e.v === 4 && a.mult(5) },
    lantern: { name: 'Lantern', rar: 0, locked: true, text: 'Scoring 1s give +15 points', die: (a, e) => e.v === 1 && a.pts(15) },
    umbrella: { name: 'Umbrella', rar: 1, locked: true, text: 'Rounds with a house rule: ×3', times: (a, e) => e.run.rule && a.x(3) },
    drum: { name: 'Drum', rar: 1, locked: true, text: 'All dice on the table add up to 24 or more: ×2.5', times: (a, e) => e.total >= 24 && a.x(2.5) },
    key: { name: 'Golden Key', rar: 1, locked: true, text: 'Score a throw without rerolling: ×2.5', times: (a, e) => !e.used && a.x(2.5) },
    mushroom: { name: 'Mushroom', rar: 1, locked: true, text: 'Two different pairs, or better: ×2.5', times: (a, e) => e.matches >= 2 && a.x(2.5) },
    kite: { name: 'Kite', rar: 1, locked: true, text: 'Each die in a run gives +5 mult', add: (a, e) => a.mult(5 * e.row) },
    cookie: { name: 'Fortune Cookie', rar: 1, locked: true, text: 'A throw with a 5 in it gives +1 coin', add: (a, e) => { const i = e.vals.indexOf(5); if (i >= 0) a.coin([i]); } },
    medal: { name: 'Medal', rar: 1, locked: true, text: '+5 mult for every hand level you have gained', now: (n, run) => `+${5 * run.gained} mult`, add: (a, e) => a.mult(5 * e.run.gained) },
    trophy: { name: 'Trophy', rar: 2, locked: true, text: 'Every throw: ×2', times: (a) => a.x(2) },
    anchor: { name: 'Anchor', rar: 2, locked: true, text: 'Grows by +2 mult every throw', n: 0, now: (n) => `+${n} mult`, add: (a, e) => { a.grow(2); a.mult(e.n()); } },
    gem: { name: 'Diamond', rar: 2, locked: true, text: 'Each scoring 6 gives ×1.3', times: (a, e) => e.on.forEach((i) => e.vals[i] === 6 && a.x(1.3, '', [i])) },
  });
  // achievements: name, text, how far the player's records r are, how far to go, and the charm each one unlocks. None may need more than five dice
  const made = (r, id) => (r.made && r.made[id] ? 1 : 0);
  const GOALS = [
    ['Warming Up', 'Clear round 3', (r) => r.round, 3, 'acorn'], ['Halfway There', 'Clear round 6', (r) => r.round, 6, 'umbrella'],
    ['Champion', 'Win a run', (r) => r.wins, 1, 'trophy'], ['Overtime', 'Clear round 15', (r) => r.round, 15, 'anchor'],
    ['Big Throw', 'Score 1,000 in one throw', (r) => r.best, 1000, 'fire'], ['Huge Throw', 'Score 10,000 in one throw', (r) => r.best, 10000, 'drum'], ['Sky High', 'Score 100,000 in one throw', (r) => r.best, 100000, 'gem'],
    ['Clattered!', 'Beat a round’s target with one throw', (r) => r.alone || 0, 1, 'key'],
    ['Full House', 'Score a full house', (r) => made(r, 'full'), 1, 'mushroom'], ['All in a Row', 'Score a run of 5', (r) => made(r, 'row5'), 1, 'kite'], ['Four Square', 'Score four of a kind', (r) => made(r, 'four'), 1, 'clover'], ['High Five', 'Score five of a kind', (r) => made(r, 'five'), 1, 'cookie'],
    ['Regular', 'Score 100 throws', (r) => r.hands, 100, 'lantern'], ['Old Hand', 'Score 1,000 throws', (r) => r.hands, 1000, 'medal'],
  ].map(([name, text, at, of, charm]) => ({ name, text, at, of, charm }));
  // a die holds up to two upgrades (its fx, oldest first); a third pushes out the oldest. mod: works when the die scores. The others change how
  // it rolls, and those replace each other when they can't work together: a High Die can't also be a Low Die
  const FX = 2, clash = (a, b) => !TWEAKS[a].mod && !TWEAKS[b].mod && !(a !== 'low' && a !== 'echo' && b !== 'low' && b !== 'echo');
  const TWEAKS = {
    gold: { name: 'Gilded', text: 'The die gives +1 coin when it scores', price: 4, mod: true },
    bright: { name: 'Shining', text: 'The die gives +12 points when it scores', price: 3, mod: true },
    charged: { name: 'Charged', text: 'The die gives +5 mult when it scores', price: 4, mod: true },
    prism: { name: 'Prism', text: 'The die gives ×1.4 mult when it scores', price: 6, mod: true },
    high: { name: 'High Die', text: 'Only rolls 4, 5 or 6', price: 4, faces: [4, 5, 6] },
    low: { name: 'Low Die', text: 'Only rolls 1, 2 or 3', price: 3, faces: [1, 2, 3] },
    six: { name: 'Loaded Die', text: 'Rolls a 6 half of the time', price: 5, half: 6 },
    echo: { name: 'Copycat', text: 'Always lands on the same number as the die before it. You can only have one', price: 6, echo: true },
  };
  // the lucky wheel: lands on one of these at random, all equally likely
  const BOX = {
    hand: { name: 'Two free levels for a random hand' },
    die: { name: 'A random upgrade on a random die' },
    coins: { name: '9 coins', n: 9 },
    rolls: { name: '+3 rerolls next round' },
    hands: { name: '+1 throw next round' },
    target: { name: 'Next target is 25% lower' },
  };
  const free = (run) => !run.M.lock && !run.M.once;   // challenges that already have a say in repeating hands
  const RULES = {
    three: { name: 'Short Shift', text: 'One throw fewer this round' },
    stiff: { name: 'Stiff Wrist', text: 'One reroll fewer this round', ok: (run) => !run.M.norolls },
    ones: { name: 'Lone Ones', text: '1s never match' },
    norow: { name: 'No Runs', text: 'Runs don\'t count this round', ok: (run) => !run.M.runs },
    tall: { name: 'Tall Order', text: 'The target is 30% higher' },
    lost: { name: 'Lost Die', text: 'You throw one die fewer this round' },
    nosix: { name: 'No Sixes', text: 'Dice can\'t roll a 6 this round', ok: (run) => !run.M.max },
    nopair: { name: 'Picky Table', text: 'Pair and Two pair don\'t count this round', ok: (run) => !run.M.runs },
    repeat: { name: 'No Repeats', text: 'Each hand only counts once this round', ok: free },
    lock: { name: 'Stuck Record', text: 'Only the first hand you score counts this round', ok: free, now: (run) => run.done[0] && `Only ${HANDS[run.done[0]].name} counts for the rest of this round` },
    encore: { name: 'Encore', text: 'Repeat your last hand for double mult. Switch and it gives half', ok: free, now: (run) => run.done.length && `${HANDS[run.done[run.done.length - 1]].name} gives double mult, other hands half` },
    fresh: { name: 'Mix It Up', text: 'New hands give double mult this round, repeats give half', ok: free },
    flat: { name: 'Half Strength', text: 'Hands give half their mult this round' },
    toll: { name: 'Toll', text: 'Every reroll costs 1 coin this round', ok: (run) => !run.M.norolls },
    sleep: { name: 'Nap Time', text: 'Your first charm sleeps this round', ok: (run) => run.charms.length > 0 },
  };

  // challenges: runs with one big change from start to end. target scales every round's target to keep each one fair
  const MODES = {
    avalanche: { name: 'Avalanche', text: 'Throw 8 dice, but no rerolls and higher targets', dice: 3, norolls: true, target: 2.6 },
    party: { name: 'House Party', text: 'A house rule every single round', everyRule: true, target: 1.45 },
    trust: { name: 'Trust Fund', text: 'Start with 60 coins, but rounds pay nothing', coins: 60, nopay: true, target: 1.4 },
    light: { name: 'Travel Light', text: 'Only 2 charm slots, and lower targets', slots: 2, target: 0.6 },
    straight: { name: 'Straight Edge', text: 'Only runs count as hands. They give double mult', runs: 2, target: 0.7 },
    low: { name: 'Low Ball', text: 'Dice only roll 1 to 4, and targets are higher', max: 4, target: 1.6 },
    duel: { name: 'Two Shots', text: 'Only 2 throws a round, but 6 rerolls and lower targets', throws: 2, rolls: 4, target: 0.7 },
    loyal: { name: 'One Track', text: 'Only the first hand you score each round counts, at triple mult', lock: true, boost: 3, target: 1.5, bar: true, now: (run) => run.done[0] && `Only ${HANDS[run.done[0]].name} counts for the rest of this round` },
    once: { name: 'Collector', text: 'Each hand only counts once a round, at double mult', once: true, boost: 2, target: 1.6, bar: true },
    steep: { name: 'Steep Climb', text: 'Start with a Dragon Egg, but targets are 2.5 times higher', charm: 'egg', target: 2.5 },
  };

  class Clatter extends Run {
    constructor(saved, seed, mode) { super(saved, seed, mode); for (const d of this.set) if (!d.fx) { d.fx = [d.mod, d.kind].filter(Boolean); delete d.mod; delete d.kind; } }   // runs saved before 1.17.0
    get D() { return api; }
    setup() { this.set = Array.from({ length: 5 }, (_, i) => ({ id: i, fx: [] })); this.levels = {}; this.next = null; if (this.M.charm) this.charms.push({ id: this.M.charm, n: CHARMS[this.M.charm].n || 0 }); }
    get count() { return Math.min(10, Math.max(2, 5 + (this.M.dice || 0) + this.sum('dice') - (this.rule === 'lost' && this.phase === 'play' ? 1 : 0))); }
    die(i) { return this.set[i] || { id: i, fx: [] }; }
    newHand() { this.vals = []; this.sel = []; this.used = 0; }   // vals: 0 is a die that still has to be thrown
    startRound() {
      const b = this.next || {}; this.next = null; this.done = []; super.startRound();
      this.rolls = this.rollsMax = (this.M.norolls ? 0 : Math.max(0, REROLLS + (this.M.rolls || 0) + this.sum('rolls') - (this.rule === 'stiff' ? 1 : 0))) + (b.rolls ? 3 : 0);
      if (b.hands) this.handsMax = ++this.hands;
      if (b.target) { this.full = this.target; this.target = this.cut(this.target); }   // full: the target before the discount
    }
    cut(t) { return Math.round(t * 0.75 / 10) * 10; }
    // the next round's target when the wheel has discounted it, or null
    get cheap() { return this.phase !== 'play' && this.next && this.next.target ? this.cut(this.goal(this.round + 1)) : null; }
    // hands level up in the shop; each level adds the same mult again
    level(id) { return 1 + ((this.levels && this.levels[id]) || 0); }
    multOf(id) {
      const m = (HANDS[id].mult + HANDS[id].up * (this.level(id) - 1)) * (this.M.runs || 1) * (this.M.boost || 1), done = this.done || [], r = this.phase === 'play' ? this.rule : null;
      const f = r === 'flat' ? 0.5 : r === 'encore' && done.length ? (done[done.length - 1] === id ? 2 : 0.5) : r === 'fresh' ? (done.includes(id) ? 0.5 : 2) : 1; return Math.ceil(m * f);
    }
    levelUp(id, n = 1) { if (!this.levels) this.levels = {}; this.levels[id] = (this.levels[id] || 0) + n; }
    get variety() { return new Set(this.done).size; }   // different hands scored so far this round
    get gained() { return Object.values(this.levels || {}).reduce((a, b) => a + b, 0); }
    pickHand(not = []) { const pool = Object.keys(HANDS).filter((k) => !HANDS[k].rare && HANDS[k].eg.length <= this.count && !not.includes(k) && !(this.M.runs && !k.startsWith('row')) && !(this.M.max && k.startsWith('row') && HANDS[k].eg.length > this.M.max)); return pool[Math.floor(this.rnd() * pool.length)]; }
    // three charms, then three small slots that hold anything else. Hand level-ups come up more than die upgrades and the wheel
    rollOffers() {
      const out = [], of = (kind) => out.filter((o) => o.kind === kind).map((o) => o.id);
      while (out.length < 6) {
        const x = this.rnd(), kind = out.length < 3 ? 'charm' : x < SHOP.hand ? 'hand' : x < SHOP.tweak ? 'tweak' : 'box';
        if (kind === 'charm') out.push(this.charmOffer(out));
        else if (kind === 'hand') { const id = this.pickHand(of('hand')); if (id) out.push({ kind, id, price: HAND_PRICE }); }
        else if (kind === 'tweak') { const pool = Object.keys(TWEAKS).filter((k) => !of('tweak').includes(k) && this.choices(k).length); out.push({ kind, id: pool[Math.floor(this.rnd() * pool.length)] }); }
        else if (!of('box').length) out.push({ kind, id: 'box', price: BOX_PRICE });
      }
      return this.priced(out);
    }
    gain(o) {   // sets gift, which the screen shows and clears
      if (o.kind === 'hand') { this.levelUp(o.id); this.gift = { hand: o.id }; return; }
      const k = Object.keys(BOX), what = k[Math.floor(this.rnd() * k.length)], g = this.gift = { box: what };
      if (what === 'hand') { g.hand = this.pickHand(); this.levelUp(g.hand, 2); }
      else if (what === 'die') { const t = Object.keys(TWEAKS); let from; do { g.tweak = t[Math.floor(this.rnd() * t.length)]; from = this.choices(g.tweak); } while (!from.length); g.die = from[Math.floor(this.rnd() * from.length)]; this.apply(g.tweak, g.die); }
      else if (what === 'coins') this.coins += BOX.coins.n;
      else this.next = Object.assign({}, this.next, { [what]: true });
    }
    get ready() { return this.vals.length > 0 && this.vals.every((v) => v > 0); }
    face(i) {
      const fx = this.die(i).fx.map((k) => TWEAKS[k]), only = fx.find((t) => t.faces);
      if (i && fx.some((t) => t.echo)) return this.vals[i - 1];
      let f = only ? only.faces : [1, 2, 3, 4, 5, 6]; if (this.rule === 'nosix') f = f.filter((v) => v < 6); if (this.M.max) { f = f.filter((v) => v <= this.M.max); if (!f.length) f = [this.M.max]; }
      for (const t of fx) if (f.includes(t.half)) f = f.concat(Array(Math.max(0, f.length - 2)).fill(t.half));   // as many of it as of all the others
      return f[Math.floor(this.rnd() * f.length)];
    }
    get canReroll() { return this.rolls > 0 && (this.rule !== 'toll' || this.coins > 0); }
    roll() {
      if (this.phase !== 'play' || (this.ready && !this.canReroll)) return [];
      const first = !this.ready, out = []; if (first) this.vals = Array.from({ length: this.count }, (_, i) => this.vals[i] || 0);
      this.vals.forEach((v, i) => { if (first ? !v : this.sel && this.sel[i]) out.push(i); });   // the first roll throws the blank ones, for free
      if (!out.length) return [];
      if (!first) { this.rolls--; this.used++; if (this.rule === 'toll') this.coins--; }
      for (const i of out) this.vals[i] = this.face(i);
      this.sel = [];
      return [{ t: 'roll', out, vals: this.vals.slice(), copies: out.filter((i) => i && this.die(i).fx.includes('echo')) }];
    }
    // picks a die, to score it or to throw it again
    toggle(i) { if (this.phase !== 'play' || !this.ready) return false; if (!this.sel) this.sel = []; this.sel[i] = !this.sel[i]; return true; }
    get picked() { const o = []; if (this.sel) for (let i = 0; i < this.vals.length; i++) if (this.sel[i]) o.push(i); return o; }
    // the hand these dice make: { id, name, mult, on }, or null. Every one of them has to be part of it
    fits(on) {
      const at = {}; for (const i of on) at[this.vals[i]] = (at[this.vals[i]] || 0) + 1;
      const vs = Object.keys(at).map(Number), n = on.length, sizes = Object.values(at).sort((a, b) => b - a).join(''); let id = null;
      if (this.rule === 'ones' && at[1] > 1) return null;
      if (vs.length === 1) id = [null, 'high', 'pair', 'three', 'four', 'five'][n] || (n > 5 ? 'six' : null);
      else if (n > vs.length) id = { 22: 'pairs', 32: 'full', 33: 'trips', 222: 'pairs3' }[sizes];
      else if (n > 2 && this.rule !== 'norow') { const gaps = vs.slice(1).map((v, i) => v - vs[i] - 1); if (gaps.every((k) => k < 2) && gaps.reduce((a, b) => a + b) <= (this.has('skip') ? 1 : 0)) id = 'row' + n; }
      const done = this.done || [], lock = (this.rule === 'lock' || this.M.lock) && done[0];
      if (!id || (this.rule === 'nopair' && (id === 'pair' || id === 'pairs')) || ((this.rule === 'repeat' || this.M.once) && done.includes(id)) || (lock && id !== lock) || (this.M.runs && !id.startsWith('row'))) return null;
      return { id, name: HANDS[id].name, mult: this.multOf(id), on: on.slice() };
    }
    // every hand some of these dice make
    options(on = this.vals.map((_, i) => i)) {
      const at = {}; for (const i of on) (at[this.vals[i]] = at[this.vals[i]] || []).push(i); for (const v in at) at[v].sort((a, b) => this.mods(b).length - this.mods(a).length);
      const vs = Object.keys(at).map(Number), out = [], take = (v, n) => at[v].slice(0, n), two = vs.filter((v) => at[v].length > 1);
      for (const v of vs) for (let n = 1; n <= at[v].length; n++) out.push(take(v, n));
      for (const v of two) for (const w of two) {
        if (v !== w && at[v].length > 2) out.push([...take(v, 3), ...take(w, 2)]); if (v >= w) continue;
        out.push([...take(v, 2), ...take(w, 2)]); if (at[v].length > 2 && at[w].length > 2) out.push([...take(v, 3), ...take(w, 3)]);
        for (const x of two) if (x > w) out.push([...take(v, 2), ...take(w, 2), ...take(x, 2)]);
      }
      for (let m = 0; m < 1 << vs.length; m++) { const r = vs.filter((_, i) => m >> i & 1); if (r.length > 2) out.push(r.map((v) => at[v][0])); }
      return out.map((o) => this.fits(o)).filter(Boolean);
    }
    // the hand the picked dice make. When some of them don't belong, the best hand among them, and the others sit out. High Roll only when there's no other
    hand() {
      const p = this.picked, all = p.length ? this.fits(p) : null; if (all || p.length < 2) return all;
      const worth = (h) => (1 + h.mult) * h.on.reduce((n, i) => n + this.vals[i], 0); return this.options(p).sort((a, b) => (a.id === 'high') - (b.id === 'high') || worth(b) - worth(a) || b.mult - a.mult)[0] || null;
    }
    finish() { if (!this.picked.length) return []; const h = this.hand(), was = { vals: this.vals.slice(), on: this.scoring(), used: this.used || 0, charms: this.charms.map((c) => c.id) }, ev = super.finish(); if (ev.length) this.note(h, was, ev); const sc = ev.find((e) => e.t === 'score'); if (sc) sc.hand = h ? h.id : 'none';
      if (h && ev.length) { this.prev = h.id; if (this.phase === 'play') this.done = (this.done || []).concat(h.id); }
      if (this.phase === 'play') this.vals = was.vals.map((v, i) => (was.on.includes(i) ? 0 : v));   // only the dice that scored are thrown again
      return ev; }
    // remembers how the run was played, for the end screen
    note(h, was, ev) {
      const s = this.stats, add = (k, id, n) => { s[k] = Object.assign({}, s[k]); s[k][id] = (s[k][id] || 0) + n; }, end = ev.find((e) => e.t === 'score'), steps = ev.slice(0, ev.indexOf(end));
      const id = h ? h.id : 'none'; add('hands_', id, 1); s.rerolls = (s.rerolls || 0) + was.used; was.on.forEach((i) => add('faces', was.vals[i], 1));
      if (end.best) s.top = { id, vals: was.on.map((i) => was.vals[i]), pts: end.pts, mult: end.mult };
      // a charm is worth what the throw would have lost without it
      was.charms.forEach((c, slot) => {
        let p = 0, m = 1, on = false; for (const e of steps) { if (e.slot === slot && 'pts,mult,x'.includes(e.t)) { on = true; continue; } if (e.t === 'pts') p += e.v; else if (e.t === 'mult') m += e.v; else if (e.t === 'x') m *= e.v; }
        if (on) add('worth', c, end.v - Math.round(p * m));
      });
    }
    // what stood out: the hand played most, the charm worth most and the number that scored most
    recap() {
      const s = this.stats, top = (o, tie = () => 0) => Object.keys(o || {}).sort((a, b) => o[b] - o[a] || tie(b) - tie(a))[0], id = top(s.hands_, (k) => (HANDS[k] ? HANDS[k].mult : 0)), charm = top(s.worth), face = top(s.faces, Number);
      return { hand: id && { id, n: s.hands_[id], share: s.hands_[id] / Object.values(s.hands_).reduce((a, b) => a + b, 0) }, best: s.top && Object.assign({ v: s.best }, s.top), charm: charm && s.worth[charm] > 0 && { id: charm, v: s.worth[charm] }, face: face && { v: +face, n: s.faces[face] }, rerolls: s.rerolls || 0 };
    }
    // the dice that score, left to right: the hand's, or else the highest one picked
    scoring() { const p = this.picked, h = this.hand(); return h ? h.on.slice().sort((a, b) => a - b) : !p.length ? p : [p.reduce((a, b) => (this.vals[b] > this.vals[a] ? b : a))]; }
    tally(ev) {
      const best = this.hand(), a = this.api(ev), total = this.vals.reduce((x, y) => x + y, 0), n = {}; if (best) best.on.forEach((i) => { n[this.vals[i]] = (n[this.vals[i]] || 0) + 1; });
      const big = Math.max(1, ...Object.values(n)), row = best && best.id.startsWith('row') ? best.on.length : 0;
      const e = { vals: this.vals, same: big, row, left: this.rolls, total, used: this.used, matches: Object.values(n).filter((k) => k > 1).length, on: this.scoring() };
      const all = e.on, again = this.has('twice') ? all.slice().sort((x, y) => this.vals[y] - this.vals[x]).slice(0, 2) : [];
      all.concat(again).forEach((i, n) => {
        const v = this.vals[i], k = n >= all.length;
        const m = this.mods(i), on = [i]; a.pts(v, '', on);
        if (m.includes('bright')) a.pts(12, '', on); if (m.includes('charged')) a.mult(5, '', on); if (m.includes('gold') && !k) a.coin(on);
        this.fire(ev, 'die', Object.assign({ v }, e), on);
      });
      e.hand = best && best.id; e.prev = this.prev; if (best) a.mult(best.mult, best.name, best.on);
      all.forEach((i) => { if (this.mods(i).includes('prism')) a.x(1.4, '', [i]); });
      if (big >= 4) this.stats.a++; if (row >= 5) this.stats.b++;
      return e;
    }
    // the dice an upgrade can go on: only ones you throw, so not those a charm took away
    choices(id) { const t = TWEAKS[id], set = this.set.slice(0, this.count); if (t.echo && this.set.some((d) => d.fx.includes(id))) return []; return set.filter((d) => !d.fx.includes(id) && !(t.echo && d.id === 0)).map((d) => d.id); }
    get upgrades() { return this.set.slice(0, this.count).reduce((n, d) => n + d.fx.length, 0); }   // on the dice you throw
    mods(i) { return this.die(i).fx.filter((k) => TWEAKS[k].mod); }
    // what die i gives up for this upgrade: whatever can't work with it, then the oldest if it's still full
    loses(id, i) { const fx = this.die(i).fx, out = fx.filter((k) => clash(k, id)), rest = fx.filter((k) => !out.includes(k)); return out.concat(rest.slice(0, Math.max(0, rest.length + 1 - FX))); }
    apply(id, i) { const gone = this.loses(id, i), d = this.set[i]; d.fx = d.fx.filter((k) => !gone.includes(k)).concat(id); }
  }
  const api = { Game: Clatter, CHARMS, TWEAKS, RULES, MODES, TARGETS, hand: 'throw', HANDS, BOX, REROLLS, GOALS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rules = api;
})(this);
