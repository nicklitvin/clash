// Jumbleberry's table: the four reels, how they spin and nudge, and which buttons do what. The rest is shared/kit.js.
(function () {
  'use strict';
  const R = Rules, N = R.N, tile = (k, st = '', cls = '') => `<div class="tile t-${k || 'none'} ${cls}" style="${st}">${k ? Fruit.tile(k) : ''}</div>`;
  let K, reels = [], cell = 0;
  const el = (i) => { const r = reels[Math.floor(i / N)]; return r && r.firstChild.children[i % N]; };
  const col = (g, c) => Array.from({ length: N }, (_, r) => g.grid[c * N + r]);
  const setCol = (c, list) => { reels[c].firstChild.innerHTML = list.map((k) => tile(k)).join(''); };
  function hot(g) { const on = new Set(g.ready ? g.groups().flatMap((m) => m.on) : []); for (let i = 0; i < R.CELLS; i++) el(i).classList.toggle('hot', on.has(i)); return on; }
  function draw(g) {
    const b = K.$('board'), u = K.$('app').offsetWidth / 100, gap = u * 1.3; cell = Math.floor(Math.min((b.clientWidth - u * 3.2 - gap * 3) / 4, (b.clientHeight - u * 3.2 - gap * 3) / 4, u * 21.5));
    b.innerHTML = `<div class="grid" style="--c:${cell}px;--gap:${gap}px"></div>`; cell += gap;
    reels = Array.from({ length: N }, (_, c) => { const r = document.createElement('button'); r.className = 'reel'; r.setAttribute('aria-label', `Nudge column ${c + 1} down`); r.innerHTML = '<div class="strip"></div>'; r.onclick = () => K.act(() => (K.g.ready ? K.g.nudge(c) : K.g.spin())); b.firstChild.append(r); return r; });
    reels.forEach((_, c) => setCol(c, col(g, c))); hot(g);
  }
  // a nice match made by a spin or nudge gets a small cheer straight away
  async function cheer(g, before) {
    const on = hot(g), ms = g.groups(), big = ms.length ? ms[ms.length - 1].on : [];
    if (on.size <= before) return;
    big.forEach((i, n) => { K.punch(el(i), 1.12); setTimeout(() => Sfx.play('pts', n), n * 45); });
    if (big.length >= 6) { Sfx.cue('one'); big.forEach((i) => { const m = K.mid(el(i)); K.FX.burst(m.x, m.y, 6, K.GOLD, 320); }); } await K.wait(big.length * 45 + 40);
  }
  async function spin(e, g) {
    Sfx.cue('throw'); const pool = g.bag, any = () => pool[Math.floor(Math.random() * pool.length)];
    const tick = setInterval(() => Sfx.play('tick', Math.random() * 0.5), 90);
    await Promise.all(reels.map(async (r, c) => {
      const more = K.calm ? 2 : 9 + c * 5, strip = r.firstChild; setCol(c, col(g, c).concat(Array.from({ length: more }, any)));
      await K.anim(strip, [{ transform: `translateY(${-more * cell}px)` }, { transform: `translateY(${cell * 0.16}px)`, offset: 0.88 }, { transform: 'none' }], K.calm ? 200 : 520 + c * 210, { easing: 'cubic-bezier(.25,.5,.45,1)' }).finished;
      setCol(c, col(g, c)); Sfx.cue('land'); K.shake(3 + c);
    }));
    clearInterval(tick); await cheer(g, 0);
  }
  async function nudge(e, g) {
    const now = col(g, e.c), was = document.querySelectorAll('.tile.hot').length; setCol(e.c, now.concat(now[0])); Sfx.play('throw');
    await K.anim(reels[e.c].firstChild, [{ transform: `translateY(${-cell}px)` }, { transform: `translateY(${cell * 0.08}px)`, offset: 0.8 }, { transform: 'none' }], 210, { easing: 'ease-in' }).finished;
    setCol(e.c, now); Sfx.cue('land'); await cheer(g, was);
  }
  K = Kit({
    id: 'jumbleberry', name: 'Jumble<br>berry', tagline: 'Spin fruit. Multiply everything.', shout: 'Jumbled!', rules: R, stats: ['matches of 5 or more', 'biggest match'],
    draw, el, events: { spin, nudge }, scoring(on) { K.$('board').firstChild.classList.toggle('counting', on); },
    clear: () => Promise.all(reels.map((r, i) => K.anim(r.firstChild, [{ transform: 'none' }, { transform: `translateY(${cell * 4.2}px)` }], 230, { delay: i * 45 / K.fast, easing: 'ease-in', fill: 'forwards' }).finished)),
    chips(g) { const all = g.groups().reverse().map((m) => [Fruit.tile(m.kind) + m.on.length, R.MATCH(m.on.length)]), out = all.length > 4 ? all.slice(0, 3).concat([[`${all.length - 3} more`, all.slice(3).reduce((n, m) => n + m[1], 0)]]) : all; if (g.nudges) out.push(['Unused', R.SPARE * g.nudges]); return out; },
    tip: (g, learn) => (!g.ready ? (learn ? 'Tap Spin' : '') : g.nudges ? 'Tap a column to nudge it down' : learn ? 'Out of nudges: score it' : ''),
    buttons: (g) => ({ side: 'Nudges', count: g.nudges, sideOff: !g.ready, main: g.ready ? 'Score' : 'Spin', mainReady: !g.ready || !g.nudges }),
    side() { const g = K.g; if (g && g.ready && g.nudges) { Sfx.cue('click'); K.pop(K.mid(K.$('board')), 'n', 'Tap a column<small>It moves down one, and the bottom tile goes to the top</small>', 20); } else Sfx.cue('nope'); },
    main: () => K.act(() => (K.g.ready ? K.g.finish() : K.g.spin())),
    charmArt: (id) => (id[0] === 'p' && R.FRUIT[id.slice(1)] ? Fruit.pin(id.slice(1)) : null),
    offerArt: (id) => (R.TWEAKS[id].tile ? tile(id) : id === 'pluck' ? Art.ICON.scissors : id === 'plant' ? Art.ICON.clone : tile('melon')), pickText: 'Pick a fruit. Below it: how many you have', pickHtml: (g, k) => `${tile(k)}×${g.inBag(k)}`,
    own: (g) => [...new Set(R.KINDS.concat(g.bag))].map((k) => `<span>${Fruit.tile(k)}${g.inBag(k)}</span>`).join(''),
    fan: tile('cherry', 'left:4%;top:24%;rotate:-12deg') + tile('melon', 'left:33%;top:8%;rotate:3deg') + tile('berry', 'left:62%;top:26%;rotate:13deg'),
    floaters: [['plemon', 0, 0], ['crown', 63, 0], ['cat', 16, 43], ['pplum', 47, 43]],
    how: `<p><b>Spin</b> to fill the grid from your basket of fruit. Then tap a column to <b>nudge</b> it down by one. The bottom tile goes back to the top. You get three nudges each spin.</p><p><b>Score</b> gives points × mult. Every fruit gives points. Three or more of the same fruit touching, side by side or up and down, is a match and gives mult.</p>
      <div class="tiers">${[3, 4, 5, 6, 7, 8].map((n) => `<div><b>${n}</b>+${R.MATCH(n)}</div>`).join('')}</div><p>Each nudge you don’t use gives +${R.SPARE} mult. The shop sells special tiles and lets you fill your basket with your favourite fruit.</p>`,
  });
})();
