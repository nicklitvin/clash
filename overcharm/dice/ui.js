// Clatter's table: the dice, how they tumble, and which buttons do what. Everything around it is shared/kit.js.
(function () {
  'use strict';
  const R = Rules, C = 25, M = 50, F = 75;
  const PIPS = { 0: [], 1: [[M, M]], 2: [[C, C], [F, F]], 3: [[C, C], [M, M], [F, F]], 4: [[C, C], [F, C], [C, F], [F, F]], 5: [[C, C], [F, C], [M, M], [C, F], [F, F]], 6: [[C, C], [F, C], [C, M], [F, M], [C, F], [F, F]] };
  const TAG = { gold: 'coin', bright: '+12', charged: '+5', prism: '×1.4', high: '4–6', low: '1–3', six: '6s', echo: 'copy' };
  const pips = (v) => PIPS[v].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join('');
  // fx: its upgrades. The newest one that has a color gives the die its look
  const die = (v, { fx = [] } = {}, st = '') => `<span class="die v${v}${fx.filter((k) => R.TWEAKS[k].mod).slice(-1).map((k) => ' m-' + k).join('')}" style="${st}">${pips(v)}${fx.length ? `<small>${fx.map((k) => `<u>${TAG[k]}</u>`).join('')}</small>` : ''}</span>`;
  const TILT = [-7, 5, -3, 6, -5, 4, -6];
  let K, els = [];

  // the picked dice that score have red dots, the others black
  const light = (g) => { const on = g.ready ? g.scoring() : []; els.forEach((el, i) => el.classList.toggle('hot', on.includes(i))); };
  function place() {   // two rows, as big as the board allows
    const b = K.$('board'), n = els.length, u = K.$('app').offsetWidth / 100, W = b.clientWidth, H = b.clientHeight, top = Math.ceil(n / 2), size = Math.min(W / (top + 0.45), H / 2.45, u * 28), gap = Math.min((H - size * 2) / 3, u * 6), y0 = (H - size * 2 - gap) / 2;
    els.forEach((el, i) => { const row = i < top ? 0 : 1, m = row ? n - top : top, k = i - (row ? top : 0), s = Math.min(size * 1.16, W / m); el.style.setProperty('--d', size + 'px'); el.style.left = W / 2 + (k - (m - 1) / 2) * s - size / 2 + 'px'; el.style.top = y0 + row * (size + gap) + 'px'; el.style.rotate = TILT[i % TILT.length] + 'deg'; });
  }
  function draw(g) {
    const b = K.$('board'), n = g.vals.length || g.count; b.innerHTML = '';
    els = Array.from({ length: n }, (_, i) => {
      const el = document.createElement('button'), v = g.vals[i] || 0; el.className = 'dieb' + (g.sel && g.sel[i] ? ' sel' : ''); el.innerHTML = die(v, g.die(i)); el.setAttribute('aria-label', v ? `Die showing ${v}` : 'Die not rolled yet');
      el.onclick = () => { if (K.busy) return; if (!g.ready && !g.vals[i]) { K.act(() => g.roll()); return; } if (!g.toggle(i)) { Sfx.cue('nope'); return; } Sfx.cue(g.sel[i] ? 'land' : 'click'); el.classList.toggle('sel', !!g.sel[i]); el.setAttribute('aria-pressed', !!g.sel[i]); K.punch(el, 1.1); light(g); K.drawHints(); };
      b.append(el); return el;
    });
    light(g); place();
  }
  const face = (el, v, d) => { el.innerHTML = die(v, d); };
  async function tumble(e, g) {
    if (els.length !== e.vals.length) draw(g);
    const copied = [], box = K.$('board').getBoundingClientRect(); Sfx.cue('throw'); els.forEach((el) => el.classList.remove('sel', 'hot'));
    await Promise.all(e.out.map(async (i, n) => {
      const el = els[i], d = g.die(i), from = `translate(${K.rand(-60, 60)}px,${box.height * 0.9}px) rotate(${K.rand(-500, 500)}deg) scale(.5)`, ms = K.calm ? 200 : 430 + n * 95;
      const t = setInterval(() => face(el, 1 + Math.floor(Math.random() * 6), d), 55);
      face(el, 1 + Math.floor(Math.random() * 6), d);
      await K.anim(el, [{ transform: from }, { transform: `translate(${K.rand(-16, 16)}px,-34px) rotate(${K.rand(-60, 60)}deg) scale(1.18)`, offset: 0.68 }, { transform: 'none' }], ms, { easing: 'cubic-bezier(.3,.7,.5,1)', fill: 'backwards' }).finished;
      clearInterval(t); face(el, e.vals[i], d); if (e.copies.includes(i)) copied.push(i); el.setAttribute('aria-label', `Die showing ${e.vals[i]}`); Sfx.cue('land'); K.shake(3); const m = K.mid(el); K.FX.burst(m.x, m.y + m.w * 0.4, 6, ['#fff6df', '#9cc7ff'], 200);
    }));
    for (const i of copied) { K.punch(els[i - 1], 1.18); K.punch(els[i], 1.18); Sfx.play('coin'); K.pop(K.mid(els[i]), 'g', 'Copied!'); }
    light(g);
  }
  const row = (vals, sel = [], hot = vals.map((_, i) => i)) => `<div class="mini">${vals.map((v, i) => `<span class="dieb${sel.includes(i) ? ' sel' : ''}${hot.includes(i) ? ' hot' : ''}">${die(v)}</span>`).join('')}</div>`;
  const step = (n, title, html) => `<div class="step"><h3><i>${n}</i>${title}</h3>${html}</div>`;
  const HAND_IDS = Object.keys(R.HANDS).filter((id) => !R.HANDS[id].rare).sort((x, y) => R.HANDS[x].mult - R.HANDS[y].mult);
  const lvl = (id) => { if (!K.g) return ""; const n = K.g.level(id); return `<small${n > 1 ? ' class="lv"' : ""}>Level ${n}</small>`; };
  const hands = () => `<div class="hands">${HAND_IDS.map((id) => { const h = R.HANDS[id]; return `<div>${row(h.eg)}<span>${h.name}${lvl(id)}</span><b>+${K.g ? K.g.multOf(id) : h.mult}</b></div>`; }).join('')}</div>`;
// the lucky wheel: one slice for each thing in R.BOX, in the same order. The kit turns it
  const SLICE = { hand: ['+2', 'levels'], die: ['Die', 'upgrade'], coins: ['+9', 'coins'], rolls: ['+3', 'rerolls'], hands: ['+1', 'throw'], target: ['−25%', 'target'] }, KEYS = Object.keys(R.BOX), COLS = ['#ff5340', '#fff6df', '#35a7ff', '#ffc93c', '#9a5cff', '#3fbf74'];
  const wheel = (text) => { const n = KEYS.length, at = (q, r) => { const a = (q * 360 / n - 90) * Math.PI / 180; return `${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}`; };
    return `<svg viewBox="0 0 200 200" stroke="#231433" stroke-linejoin="round">${KEYS.map((k, i) => `<path d="M100 100L${at(i - 0.5, 92)}A92 92 0 0 1 ${at(i + 0.5, 92)}z" fill="${COLS[i % COLS.length]}" stroke-width="${text ? 3 : 8}"/>`).join('')}${text ? KEYS.map((k, i) => `<g transform="rotate(${i * 360 / n} 100 100)" fill="#231433" stroke="none" text-anchor="middle" font-family="Lilita One, sans-serif"><text x="100" y="37" font-size="20">${SLICE[k][0]}</text><text x="100" y="52" font-size="13">${SLICE[k][1]}</text></g>`).join('') : ''}<circle cx="100" cy="100" r="92" fill="none" stroke-width="${text ? 6 : 14}"/><circle cx="100" cy="100" r="${text ? 13 : 20}" fill="#fff6df" stroke-width="${text ? 5 : 10}"/></svg>`; };
  const BOX = wheel(false);
  // the end of a run: who you were at the table
  const STYLE = { none: 'Rule Breaker', high: 'Lone Wolf', pair: 'The Matchmaker', row3: 'Baby Stepper', pairs: 'Double Dater', three: 'Triple Threat', row4: 'Stair Climber', full: 'Full House Host', four: 'Square Dealer', row5: 'Straight Shooter', five: 'High Fiver', six: 'Sixth Sense', row6: 'The Long Hauler', trips: 'Twin Triplets', pairs3: 'The Tripler' };
  const handName = (id) => (R.HANDS[id] ? R.HANDS[id].name : 'Highest die');
  function recap(g, short) {
    const r = g.recap(), line = (art, small, big, sub) => `<div class="fact"><span class="art">${art}</span><p><small>${small}</small><b>${big}</b>${sub}</p></div>`; if (!r.hand) return '';
    const best = r.best, h = r.hand;
    return `<div class="recap"><div class="style"><small>Your style</small><b>${STYLE[h.id] || handName(h.id)}</b></div>${
      line(row(R.HANDS[h.id] ? R.HANDS[h.id].eg : [6]), 'Played most', handName(h.id), `${h.n} ${h.n === 1 ? 'time' : 'times'}, ${Math.round(h.share * 100)}% of your throws`)}${
      best ? line(row(best.vals), 'Best throw', short(best.v), `${handName(best.id)}, ${short(best.pts)} × ${short(best.mult)}`) : ''}${
      r.charm ? line(`<span class="charm r${R.CHARMS[r.charm.id].rar}">${Art.charm(r.charm.id)}</span>`, 'Star charm', R.CHARMS[r.charm.id].name, `Earned you ${short(r.charm.v)}`) : ''}<div class="duo">${
      line(die(r.face.v), 'Lucky number', r.face.v, `${r.face.n} ${r.face.n === 1 ? 'time' : 'times'}`)}${line('<i>↻</i>', 'Rerolls', r.rerolls, 'this run')}</div></div>`;
  }
  const num = (n) => n.toLocaleString('en-US');
  const NOTES = [
    { v: '1.18.2', date: 'Jan 2, 2027', notes: ['Challenges are harder: nine of the ten ask for higher scores.'] },
    { v: '1.18.1', date: 'Dec 29, 2026', notes: ['How to play now explains the die upgrades too.'] },
    { v: '1.18.0', date: 'Dec 29, 2026', notes: ['Twelve new charms that give points: Domino, Shirt Button, Campfire, Telescope, Caterpillar, Spell Book, Toolbox, Suitcase, Rocket, Elephant, Whale and Volcano.'] },
    { v: '1.17.0', date: 'Dec 29, 2026', notes: ['A die can hold any two upgrades, like Charged and Prism together. A third one replaces the oldest, and you see which before you pick.'] },
    { v: '1.16.2', date: 'Dec 29, 2026', notes: ['The hands list also explains every die upgrade. Tap the hand under your dice, or Hand levels in the shop.'] },
    { v: '1.16.1', date: 'Dec 29, 2026', notes: ['With a charm that takes dice away, die upgrades only offer the dice you still throw.'] },
    { v: '1.16.0', date: 'Dec 28, 2026', notes: ['Six new charms that earn coins: Golden Goose, Lucky Penny, Coin Purse, Magpie, Safe and Money Tree.', 'Tap your coins to see what each of them paid.'] },
    { v: '1.15.1', date: 'Dec 28, 2026', notes: ['The shop and the wheel only level up hands you can make with five dice.'] },
    { v: '1.15.0', date: 'Dec 28, 2026', notes: ['New hand: High Roll. When your dice make nothing else, the highest one scores with its own mult, and you can level it up in the shop.', 'How to play now starts with “Tap to roll”.'] },
    { v: '1.14.0', date: 'Dec 27, 2026', notes: ['Dice you don’t score stay on the table. Only the ones that scored are thrown again.', 'Extra dice in your pick no longer spoil the hand: 6, 6 and 4 is a Pair.', 'Music and effects also play when your iPhone is on silent. Turn both down to 0 for no sound.', 'The charm list is in alphabetical order.', 'Clatter asks about notifications the first time you open it.'] },
    { v: '1.13.0', date: 'Dec 27, 2026', notes: ['After an update, this list pops up once to show you what changed. It’s always in Settings too.'] },
    { v: '1.12.0', date: 'Dec 27, 2026', notes: ['A reminder to play if you haven’t opened Clatter in a week. At most one a week, and you can turn it off in Settings.'] },
    { v: '1.11.1', date: 'Dec 27, 2026', notes: ['The Copycat die now copies the die before it every time, and shows it. You can have one.'] },
    { v: '1.11.0', date: 'Dec 27, 2026', notes: ['You pick the dice to score. Tap the dice that make a hand, then Score. Or tap dice and Reroll them.', 'Points and mult show up once you have picked dice.', 'Pairs and Runs of 3 are now yours to choose, so the charms for them pay a little less.', 'You get 2 rerolls a round instead of 3.'] },
    { v: '1.10.1', date: 'Dec 27, 2026', notes: ['Sound comes back when you return from another app.', 'Tap the round to see the target of every round.', 'A discounted target shows the old value crossed out.'] },
    { v: '1.10.0', date: 'Dec 27, 2026', notes: ['Repeat your hands or mix them up: four new charms (Parrot, Chameleon, Broken Record and Passport), three house rules (Stuck Record, Encore and Mix It Up) and two challenges (One Track and Collector).', 'Six new charms that pay big for small hands: Teddy Bear, Seashell, Ant, Mouse, Snail and Rubber Duck.', 'How to play opens by itself the first time you press Play.'] },
    { v: '1.9.2', date: 'Dec 27, 2026', notes: ['Tap the round to restart or end your run.', 'Less text on the Coins and Challenges popups.'] },
    { v: '1.9.1', date: 'Dec 27, 2026', notes: ['The three big shop slots are always charms. Hand level-ups, die upgrades and the Lucky Wheel share the three small ones.'] },
    { v: '1.9.0', date: 'Dec 27, 2026', notes: ['Eight challenges on the main menu. Each one changes the whole run.', 'The music takes far less battery to start.', 'The end of a run shows how you played: your style, favourite hand, best throw, star charm and lucky number.'] },
    { v: '1.8.2', date: 'Dec 27, 2026', notes: ['Tap a charm for a tooltip with what it gives right now. The tag on the charm is gone.', 'Charm icons sit in the middle of their cards.', 'The shop is shorter. Tap one of the three small offers to read about it and buy it.'] },
    { v: '1.8.1', date: 'Dec 27, 2026', notes: ['See the levels of all your hands from the shop.', 'Tap your coins to see what the last round paid.'] },
    { v: '1.8.0', date: 'Dec 27, 2026', notes: ['Any shop slot can now hold a charm, a hand level-up, a die upgrade or the Lucky Wheel. Level-ups show up more often.', 'Later rounds have slightly lower targets.'] },
    { v: '1.7.2', date: 'Dec 27, 2026', notes: ['The Lucky Wheel stays open until you press Continue.'] },
    { v: '1.7.1', date: 'Dec 27, 2026', notes: ['House rules you have beaten get a checkmark on the Charms page.', 'No more label above the ad in the shop.'] },
    { v: '1.7.0', date: 'Dec 27, 2026', notes: ['A calm theme tune plays in the background.', 'Settings has separate sliders for sound effects and music.'] },
    { v: '1.6.0', date: 'Dec 27, 2026', notes: ['Eight new charms that add points: Gold Brick, Odd Socks, Ladder, Safety Net, Abacus, Treasure Chest, Mountain and Crystal Ball.', 'Later rounds have higher targets to match.'] },
    { v: '1.5.1', date: 'Dec 27, 2026', notes: ['The ad no longer covers the message that your charm slots are full.'] },
    { v: '1.5.0', date: 'Dec 27, 2026', notes: ['Rainbow Ribbon now rewards scoring different hands in a round.', 'Six new charms that keep growing all run long.', 'Four new charms that change how many dice you throw: Juggling Pins, Octopus, Paper Plane and Cactus.', 'You get 3 rerolls a round now, and round targets are retuned to match.', 'Pull a panel down to close it.', 'Seven new house rules: Lost Die, No Sixes, Picky Table, No Repeats, Half Strength, Toll and Nap Time.', 'The Mystery Box is now the Lucky Wheel. Spin it, and what it lands on is yours.'] },
    { v: '1.4.1', date: 'Dec 27, 2026', notes: ['The run over and win screens are easier to read.'] },
    { v: '1.4.0', date: 'Dec 27, 2026', notes: ['Only the dice in your hand score now: the ones with red dots. With no hand, your highest die scores.', 'Charms and upgrades that work on a die only count when that die scores.', 'Round targets are lower to match.'] },
    { v: '1.3.2', date: 'Dec 27, 2026', notes: ['House rules are easy to spot: a gold bar shows the rule for the whole round.'] },
    { v: '1.3.1', date: 'Dec 27, 2026', notes: ['The ad in the shop has a card like everything else, and never covers a message.', 'The upgrade cards in the shop are centered.'] },
    { v: '1.3.0', date: 'Dec 27, 2026', notes: ['Achievements unlock new charms: 14 of them, one for each. What you have already done counts.'] },
    { v: '1.2.0', date: 'Dec 27, 2026', notes: ['The dice that make your hand now have red dots.', 'New on the home screen: Achievements, with your best round and best throw.', 'You can remove ads with a one-time purchase, in Settings or in the shop.', '1s always give their point. The Blank Ones house rule is now Lone Ones: 1s never match.', 'The list of hands only shows the ones five dice can make.'] },
    { v: '1.1.0', date: 'Dec 27, 2026', notes: ['Hands can level up in the shop. Tap the hand under your dice to see what each one is worth.', 'New in the shop: the Mystery Box, with a random buff inside.', 'Poker hands: two pair and full house count now.', 'Rerolls are shared by the whole round, and one covers any number of dice.', 'The home screen has a list of every charm.', 'How to play is now in pictures.'] },
    { v: '1.0.0', date: 'Dec 27, 2026', notes: ['The first version: five dice, 25 charms and 12 rounds.'] },
  ];
  // what the achievements (GOALS in rules.js) need to remember
  function track(ev, r) {
    for (const e of ev) { const id = e.t === 'mult' && e.label && Object.keys(R.HANDS).find((k) => R.HANDS[k].name === e.label); if (id) r.made = Object.assign({}, r.made, { [id]: true }); if (e.t === 'score' && e.alone) r.alone = 1; }
  }
  K = Kit({
    track,
    app: window.App, notes: NOTES, hands, noChips: '<span class="ask">See all hands</span>',
    offer: (o, g) => (o.kind === 'hand' ? { name: R.HANDS[o.id].name, text: `<em>+${g.multOf(o.id) - (o.sold ? R.HANDS[o.id].up : 0)}</em> to <em>+${g.multOf(o.id) + (o.sold ? 0 : R.HANDS[o.id].up)}</em> mult`, art: row(R.HANDS[o.id].eg) } : o.kind === 'box' ? { name: 'Lucky Wheel', text: 'Spin for a buff', art: BOX } : null),
    gift(f, g) {
      const h = f.hand && R.HANDS[f.hand].name; if (!f.box) return { sub: `${h}<small>Now +${g.multOf(f.hand)} mult</small>` };
      const wheel = KEYS.indexOf(f.box);
      return Object.assign({ wheel }, f.box === 'hand' ? { big: h, sub: `Up two levels, now +${g.multOf(f.hand)} mult` } : f.box === 'die' ? { big: R.TWEAKS[f.tweak].name, sub: `Die ${f.die + 1}: ${R.TWEAKS[f.tweak].text}` } : { big: { coins: '+9 coins', rolls: '+3 rerolls', hands: '+1 throw', target: '−25% target' }[f.box], sub: f.box === 'coins' ? 'Spend them now or save them' : f.box === 'target' ? `Next round: <s>${num(g.goal(g.round + 1))}</s> ${num(g.cheap)}` : 'Next round only' });
    },
    more: () => `<h3>Hand upgrades</h3><div class="item"><span class="art">${row([6, 6])}</span><p><b>Level up a hand</b>It gives more mult for the rest of the run</p></div><h3>Lucky Wheel</h3><div class="item"><span class="art box1">${BOX}</span><p><b>One of these, all equally likely</b>${Object.values(R.BOX).map((b) => b.name).join('<br>')}</p></div>`,
    music: true, recap, wheel: () => wheel(true), slices: KEYS.length,
    id: 'clatter', name: 'Clatter', tagline: 'Roll dice. Multiply everything.', shout: 'Clattered!', rules: R, stats: ['times 4 or more matched', 'runs of 5'],
    draw, el: (i) => els[i], events: { roll: tumble }, scoring() { els.forEach((el) => el.classList.remove('sel')); },
    // the dice that scored fly off; the others wait for the next throw
    clear: (g) => Promise.all(els.map((el, i) => g.vals[i] ? null : K.anim(el, [{ opacity: 1 }, { transform: `translate(${K.rand(-60, 60)}px,-50vh) rotate(${K.rand(-300, 300)}deg)`, opacity: 0 }], 300, { delay: i * 25 / K.fast, fill: 'forwards' }).finished)),
    chips(g) { if (!g.picked.length) return []; const h = g.hand(); return [h ? [h.name, h.mult] : [g.picked.length > 1 ? 'No hand: highest die only' : 'Highest die only']]; },
    pips: (g) => `<span>Rerolls</span>${Array.from({ length: Math.max(g.rollsMax || 0, g.rolls) }, (_, i) => `<i class="re${i < g.rolls ? ' on' : ''}"></i>`).join('')}`,
    tip: (g, learn) => (!g.ready ? (learn ? 'Tap Roll' : '') : g.picked.length ? '' : g.canReroll ? 'Tap dice to score or reroll' : g.rolls ? 'No coins left to reroll: tap dice to score' : 'Tap dice to score'),
    // Reroll glows while the picks make nothing yet, Score once they can't be thrown again
    buttons(g) { const any = g.picked.length > 0, h = g.hand(), made = h && h.id !== 'high'; return { side: g.ready ? 'Reroll' : 'Roll', count: g.ready ? g.rolls : null, sideReady: !g.ready || (g.canReroll && any && !made), sideOff: g.ready && (!any || !g.canReroll), main: 'Score', mainOff: !any, mainReady: any && !g.canReroll }; },
    side: () => K.act(() => K.g.roll()), main: () => K.act(() => K.g.finish()),
    tweakNote: 'Buy them in the shop or win them on the wheel. A die holds two, and a third one replaces the oldest.', offerArt: (id) => die(R.TWEAKS[id].mod ? 5 : id === 'low' ? 2 : 6, { fx: [id] }), pickText: 'Pick a die to change', pickHtml: (g, i) => die([5, 3, 6, 2, 4][i], g.die(i)) + `<span>Die ${i + 1}${g.pick && g.loses(g.pick.id, i).length ? `<small>Loses ${g.loses(g.pick.id, i).map((k) => R.TWEAKS[k].name).join(' and ')}</small>` : ''}</span>`,
    fan: die(6, {}, 'left:4%;top:24%;rotate:-14deg') + die(6, {}, 'left:33%;top:8%;rotate:5deg') + die(6, {}, 'left:62%;top:26%;rotate:15deg'),
    floaters: [['cat', 0, 0], ['crown', 63, 0], ['cherries', 16, 43], ['snowball', 47, 43]],
    howAll: () => step(1, 'Tap to roll', row([6, 6, 2, 6, 1], [], [])) +
      step(2, 'Tap dice, then Reroll', row([6, 6, 2, 6, 1], [2, 4], []) + '<div class="down"></div>' + row([6, 6, 3, 6, 6], [], []) + `<p>${R.REROLLS} rerolls a round. Each one can throw any number of dice.</p>`) +
      step(3, 'Tap a hand, then Score', row([6, 6, 3, 6, 6], [0, 1, 3, 4], [0, 1, 3, 4]) + `<div class="sum"><div class="box pts"><b>24</b><span>dice added up</span></div><em>×</em><div class="box mult"><b>${1 + R.HANDS.four.mult}</b><span>four of a kind</span></div><em>=</em><b class="tot">${24 * (1 + R.HANDS.four.mult)}</b></div><p>Dice that didn’t score stay for your next throw.</p>`) +
      step(4, 'Fill the bar in 4 throws', '<div class="bar"><i style="width:72%"></i></div>') +
      step(5, 'Buy charms to score more', `<div class="mini charmrow">${['boat', 'cherries', 'cat', 'bullseye', 'crown'].map((id) => `<span class="charm r${R.CHARMS[id].rar}">${Art.charm(id)}</span>`).join('')}</div>`) +
      `<h2>Hands</h2><p>The dice that score turn red. If your picks make nothing else, the highest one scores as a High Roll. Level hands up in the shop.</p>${hands()}`,
  });
})();
