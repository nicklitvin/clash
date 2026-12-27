// Clatter's table: the dice, how they tumble, and which buttons do what. Everything around it is shared/kit.js.
(function () {
  'use strict';
  const R = Rules, C = 25, M = 50, F = 75;
  const PIPS = { 0: [], 1: [[M, M]], 2: [[C, C], [F, F]], 3: [[C, C], [M, M], [F, F]], 4: [[C, C], [F, C], [C, F], [F, F]], 5: [[C, C], [F, C], [M, M], [C, F], [F, F]], 6: [[C, C], [F, C], [C, M], [F, M], [C, F], [F, F]] };
  const TAG = { gold: 'coin', bright: '+12', charged: '+5', prism: '×1.4', high: '4–6', low: '1–3', six: '6s', echo: 'copy' };
  const pips = (v) => PIPS[v].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join('');
  const die = (v, d = {}, st = '') => `<span class="die v${v}${d.mod ? ' m-' + d.mod : ''}" style="${st}">${pips(v)}${d.mod || d.kind ? `<small>${[d.mod, d.kind].filter(Boolean).map((k) => `<u>${TAG[k]}</u>`).join('')}</small>` : ''}</span>`;
  const TILT = [-7, 5, -3, 6, -5, 4, -6];
  let K, els = [];

  // the dice that make up the hand named under the table have red dots, the others black
  const light = (g) => { const best = g.ready && g.hand(), on = best ? best.on : []; els.forEach((el, i) => el.classList.toggle('hot', on.includes(i))); };
  function place() {   // two rows, as big as the board allows
    const b = K.$('board'), n = els.length, u = K.$('app').offsetWidth / 100, W = b.clientWidth, H = b.clientHeight, top = Math.ceil(n / 2), size = Math.min(W / (top + 0.45), H / 2.45, u * 28), gap = Math.min((H - size * 2) / 3, u * 6), y0 = (H - size * 2 - gap) / 2;
    els.forEach((el, i) => { const row = i < top ? 0 : 1, m = row ? n - top : top, k = i - (row ? top : 0), s = Math.min(size * 1.16, W / m); el.style.setProperty('--d', size + 'px'); el.style.left = W / 2 + (k - (m - 1) / 2) * s - size / 2 + 'px'; el.style.top = y0 + row * (size + gap) + 'px'; el.style.rotate = TILT[i] + 'deg'; });
  }
  function draw(g) {
    const b = K.$('board'), n = g.ready ? g.vals.length : g.count; b.innerHTML = '';
    els = Array.from({ length: n }, (_, i) => {
      const el = document.createElement('button'), v = g.ready ? g.vals[i] : 0; el.className = 'dieb' + (g.sel && g.sel[i] ? ' sel' : ''); el.innerHTML = die(v, g.die(i)); el.setAttribute('aria-label', v ? `Die showing ${v}` : 'Die not rolled yet');
      el.onclick = () => { if (K.busy) return; if (!g.ready) { K.act(() => g.roll()); return; } if (!g.toggle(i)) { Sfx.cue('nope'); return; } Sfx.cue(g.sel[i] ? 'land' : 'click'); el.classList.toggle('sel', !!g.sel[i]); el.setAttribute('aria-pressed', !!g.sel[i]); K.punch(el, 1.1); K.drawHints(); };
      b.append(el); return el;
    });
    light(g); place();
  }
  const face = (el, v, d) => { el.innerHTML = die(v, d); };
  async function tumble(e, g) {
    if (els.length !== e.vals.length) draw(g);
    const box = K.$('board').getBoundingClientRect(); Sfx.cue('throw'); els.forEach((el) => el.classList.remove('sel', 'hot'));
    await Promise.all(e.out.map(async (i, n) => {
      const el = els[i], d = g.die(i), from = `translate(${K.rand(-60, 60)}px,${box.height * 0.9}px) rotate(${K.rand(-500, 500)}deg) scale(.5)`, ms = K.calm ? 200 : 430 + n * 95;
      const t = setInterval(() => face(el, 1 + Math.floor(Math.random() * 6), d), 55);
      face(el, 1 + Math.floor(Math.random() * 6), d);
      await K.anim(el, [{ transform: from }, { transform: `translate(${K.rand(-16, 16)}px,-34px) rotate(${K.rand(-60, 60)}deg) scale(1.18)`, offset: 0.68 }, { transform: 'none' }], ms, { easing: 'cubic-bezier(.3,.7,.5,1)', fill: 'backwards' }).finished;
      clearInterval(t); face(el, e.vals[i], d); el.setAttribute('aria-label', `Die showing ${e.vals[i]}`); Sfx.cue('land'); K.shake(3); const m = K.mid(el); K.FX.burst(m.x, m.y + m.w * 0.4, 6, ['#fff6df', '#9cc7ff'], 200);
    }));
    light(g); const best = g.hand(), hot = best && best.on;
    if (hot && hot.length >= 3) { hot.forEach((i, n) => setTimeout(() => { K.punch(els[i], 1.22); Sfx.play('pts', n * 2); }, n * 70)); if (hot.length >= 4) { Sfx.cue('one'); hot.forEach((i) => { const m = K.mid(els[i]); K.FX.burst(m.x, m.y, 10, K.GOLD, 380); }); } await K.wait(hot.length * 70 + 60); }
  }
  const row = (vals, sel = [], hot = vals.map((_, i) => i)) => `<div class="mini">${vals.map((v, i) => `<span class="dieb${sel.includes(i) ? ' sel' : ''}${hot.includes(i) ? ' hot' : ''}">${die(v)}</span>`).join('')}</div>`;
  const step = (n, title, html) => `<div class="step"><h3><i>${n}</i>${title}</h3>${html}</div>`;
  const HAND_IDS = Object.keys(R.HANDS).filter((id) => !R.HANDS[id].rare).sort((x, y) => R.HANDS[x].mult - R.HANDS[y].mult);
  const lvl = (id) => (K.g && K.g.level(id) > 1 ? `<small class="lv">Level ${K.g.level(id)}</small>` : '');
  const hands = () => `<div class="hands">${HAND_IDS.map((id) => { const h = R.HANDS[id]; return `<div>${row(h.eg)}<span>${h.name}${lvl(id)}</span><b>+${K.g ? K.g.multOf(id) : h.mult}</b></div>`; }).join('')}</div>`;
  const BOX = '<svg viewBox="0 0 64 64"><rect x="9" y="26" width="46" height="32" rx="5" fill="#9a5cff" stroke="#231433" stroke-width="4"/><rect x="5" y="15" width="54" height="14" rx="5" fill="#b98aff" stroke="#231433" stroke-width="4"/><path d="M32 15v43" stroke="#ffc93c" stroke-width="8"/><path d="M32 14C24 0 12 6 20 14ZM32 14C40 0 52 6 44 14Z" fill="#ffc93c" stroke="#231433" stroke-width="4" stroke-linejoin="round"/></svg>';
  const NOTES = [
    { v: '1.2.0', date: 'Dec 27, 2026', notes: ['The dice that make your hand now have red dots.', 'New on the home screen: Achievements, with your best round and best throw.', 'You can remove ads with a one-time purchase, in Settings or in the shop.', '1s always give their point. The Blank Ones house rule is now Lone Ones: 1s never match.', 'The list of hands only shows the ones five dice can make.'] },
    { v: '1.1.0', date: 'Dec 27, 2026', notes: ['Hands can level up in the shop. Tap the hand under your dice to see what each one is worth.', 'New in the shop: the Mystery Box, with a random buff inside.', 'Poker hands: two pair and full house count now.', 'Rerolls are shared by the whole round, and one covers any number of dice.', 'The home screen has a list of every charm.', 'How to play is now in pictures.'] },
    { v: '1.0.0', date: 'Dec 27, 2026', notes: ['The first version: five dice, 25 charms and 12 rounds.'] },
  ];
  // achievements: name, text, how far you are, how far to go. Hands that need the Magnet are left out, as in the list of hands
  const goals = (r) => { const made = r.made || {}, hand = (id, name) => [name, `Score ${/kind/.test(R.HANDS[id].name) ? '' : 'a '}${R.HANDS[id].name.toLowerCase()}`, made[id] ? 1 : 0, 1]; return [
    ['Warming Up', 'Clear round 3', r.round, 3], ['Halfway There', 'Clear round 6', r.round, 6], ['Champion', 'Win a run', r.wins, 1], ['Overtime', 'Clear round 15', r.round, 15],
    ['Big Throw', 'Score 1,000 in one throw', r.best, 1000], ['Huge Throw', 'Score 10,000 in one throw', r.best, 10000], ['Sky High', 'Score 100,000 in one throw', r.best, 100000],
    ['Clattered!', 'Beat a round’s target with one throw', r.alone || 0, 1],
    hand('full', 'Full House'), hand('row5', 'All in a Row'), hand('four', 'Four Square'), hand('five', 'High Five'),
    ['Regular', 'Score 100 throws', r.hands, 100], ['Old Hand', 'Score 1,000 throws', r.hands, 1000]]; };
  function track(ev, r) {
    for (const e of ev) { const id = e.t === 'mult' && e.label && Object.keys(R.HANDS).find((k) => R.HANDS[k].name === e.label); if (id) r.made = Object.assign({}, r.made, { [id]: true }); if (e.t === 'score' && e.alone) r.alone = 1; }
  }
  K = Kit({
    goals, track,
    app: window.App, notes: NOTES, hands, noChips: '<span class="ask">See all hands</span>',
    offer: (o, g) => (o.kind === 'hand' ? { name: R.HANDS[o.id].name, text: `<em>+${g.multOf(o.id) - (o.sold ? R.HANDS[o.id].up : 0)}</em> to <em>+${g.multOf(o.id) + (o.sold ? 0 : R.HANDS[o.id].up)}</em> mult`, art: row(R.HANDS[o.id].eg) } : o.kind === 'box' ? { name: 'Mystery Box', text: 'A random buff', art: BOX } : null),
    gift(f, g) {
      const h = f.hand && R.HANDS[f.hand].name; if (!f.box) return { sub: `${h}<small>Now +${g.multOf(f.hand)} mult</small>` };
      return f.box === 'hand' ? { big: h, sub: `Up two levels, now +${g.multOf(f.hand)} mult` } : f.box === 'die' ? { big: R.TWEAKS[f.tweak].name, sub: `Die ${f.die + 1}: ${R.TWEAKS[f.tweak].text}` } : { big: { coins: '+9 coins', rolls: '+3 rerolls', hands: '+1 throw', target: '−25% target' }[f.box], sub: f.box === 'coins' ? 'Spend them now or save them' : 'Next round only' };
    },
    more: () => `<h3>Hand upgrades</h3><div class="item"><span class="art">${row([6, 6])}</span><p><b>Level up a hand</b>It gives more mult for the rest of the run</p></div><h3>Mystery Box</h3><div class="item"><span class="art box1">${BOX}</span><p><b>One of these, all equally likely</b>${Object.values(R.BOX).map((b) => b.name).join('<br>')}</p></div>`,
    id: 'clatter', name: 'Clatter', tagline: 'Roll dice. Multiply everything.', shout: 'Clattered!', rules: R, stats: ['times 4 or more matched', 'runs of 5'],
    draw, el: (i) => els[i], events: { roll: tumble }, scoring() { els.forEach((el) => el.classList.remove('sel')); },
    clear: () => Promise.all(els.map((el, i) => K.anim(el, [{ opacity: 1 }, { transform: `translate(${K.rand(-60, 60)}px,-50vh) rotate(${K.rand(-300, 300)}deg)`, opacity: 0 }], 300, { delay: i * 25 / K.fast, fill: 'forwards' }).finished)),
    chips(g) { const h = g.hand(); return h ? [[h.name, h.mult]] : []; },
    pips: (g) => `<span>Rerolls</span>${Array.from({ length: Math.max(g.rollsMax || 0, g.rolls) }, (_, i) => `<i class="re${i < g.rolls ? ' on' : ''}"></i>`).join('')}`,
    tip: (g, learn) => (!g.ready ? (learn ? 'Tap Roll' : '') : !g.rolls ? (learn ? 'Out of rerolls: score it' : '') : g.sel.some(Boolean) ? '' : 'Tap the dice to reroll'),
    buttons: (g) => ({ side: g.ready ? 'Reroll' : 'Roll', count: g.ready ? g.rolls : null, sideReady: !g.ready || (g.rolls && g.sel.some(Boolean)), sideOff: g.ready && !g.sel.some(Boolean), main: 'Score', mainOff: !g.ready, mainReady: g.ready && !g.rolls }),
    side: () => K.act(() => K.g.roll()), main: () => K.act(() => K.g.finish()),
    offerArt: (id) => die(R.TWEAKS[id].mod ? 5 : id === 'low' ? 2 : 6, R.TWEAKS[id].mod ? { mod: id } : { kind: id }), pickText: 'Pick a die to change', pickHtml: (g, i) => die([5, 3, 6, 2, 4][i], g.die(i)) + `Die ${i + 1}`,
    fan: die(6, {}, 'left:4%;top:24%;rotate:-14deg') + die(6, {}, 'left:33%;top:8%;rotate:5deg') + die(6, {}, 'left:62%;top:26%;rotate:15deg'),
    floaters: [['cat', 0, 0], ['crown', 63, 0], ['cherries', 16, 43], ['snowball', 47, 43]],
    howAll: () => step(1, 'Roll', row([6, 6, 2, 6, 1], [], [0, 1, 3])) +
      step(2, 'Tap dice, then reroll them', row([6, 6, 2, 6, 1], [2, 4], [0, 1, 3]) + '<div class="down"></div>' + row([6, 6, 3, 6, 6], [], [0, 1, 3, 4]) + `<p>${R.REROLLS} rerolls a round. Each one can throw any number of dice.</p>`) +
      step(3, 'Score', `<div class="sum"><div class="box pts"><b>27</b><span>dice added up</span></div><em>×</em><div class="box mult"><b>${1 + R.HANDS.four.mult}</b><span>four of a kind</span></div><em>=</em><b class="tot">${27 * (1 + R.HANDS.four.mult)}</b></div>`) +
      step(4, 'Fill the bar in 4 throws', '<div class="bar"><i style="width:72%"></i></div>') +
      step(5, 'Buy charms to score more', `<div class="mini charmrow">${['boat', 'cherries', 'cat', 'bullseye', 'crown'].map((id) => `<span class="charm r${R.CHARMS[id].rar}">${Art.charm(id)}</span>`).join('')}</div>`) +
      `<h2>Hands</h2><p>Your best hand counts. Level hands up in the shop.</p>${hands()}`,
  });
})();
