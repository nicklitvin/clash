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
    place();
  }
  const face = (el, v, d) => { el.innerHTML = die(v, d); };
  async function tumble(e, g) {
    if (els.length !== e.vals.length) draw(g);
    const box = K.$('board').getBoundingClientRect(); Sfx.cue('throw'); els.forEach((el) => el.classList.remove('sel'));
    await Promise.all(e.out.map(async (i, n) => {
      const el = els[i], d = g.die(i), from = `translate(${K.rand(-60, 60)}px,${box.height * 0.9}px) rotate(${K.rand(-500, 500)}deg) scale(.5)`, ms = K.calm ? 200 : 430 + n * 95;
      const t = setInterval(() => face(el, 1 + Math.floor(Math.random() * 6), d), 55);
      face(el, 1 + Math.floor(Math.random() * 6), d);
      await K.anim(el, [{ transform: from }, { transform: `translate(${K.rand(-16, 16)}px,-34px) rotate(${K.rand(-60, 60)}deg) scale(1.18)`, offset: 0.68 }, { transform: 'none' }], ms, { easing: 'cubic-bezier(.3,.7,.5,1)', fill: 'backwards' }).finished;
      clearInterval(t); face(el, e.vals[i], d); el.setAttribute('aria-label', `Die showing ${e.vals[i]}`); Sfx.cue('land'); K.shake(3); const m = K.mid(el); K.FX.burst(m.x, m.y + m.w * 0.4, 6, ['#fff6df', '#9cc7ff'], 200);
    }));
    const { same, row } = g.groups(), hot = same.concat(row.length ? [row] : []).sort((a, b) => b.length - a.length)[0];
    if (hot && hot.length >= 3) { hot.forEach((i, n) => setTimeout(() => { K.punch(els[i], 1.22); Sfx.play('pts', n * 2); }, n * 70)); if (hot.length >= 4) { Sfx.cue('one'); hot.forEach((i) => { const m = K.mid(els[i]); K.FX.burst(m.x, m.y, 10, K.GOLD, 380); }); } await K.wait(hot.length * 70 + 60); }
  }
  K = Kit({
    id: 'clatter', name: 'Clatter', tagline: 'Roll dice. Multiply everything.', shout: 'Clattered!', rules: R, stats: ['times 4 or more matched', 'runs of 5'],
    draw, el: (i) => els[i], events: { roll: tumble }, scoring() { els.forEach((el) => el.classList.remove('sel')); },
    clear: () => Promise.all(els.map((el, i) => K.anim(el, [{ opacity: 1 }, { transform: `translate(${K.rand(-60, 60)}px,-50vh) rotate(${K.rand(-300, 300)}deg)`, opacity: 0 }], 300, { delay: i * 25 / K.fast, fill: 'forwards' }).finished)),
    chips(g) { const { same, row } = g.groups(), out = same.map((s) => [`${s.length} same`, R.SAME[s.length]]); if (row.length) out.push([`Run of ${row.length}`, R.ROW[row.length]]); if (g.rolls) out.push(['Unused', R.SPARE * g.rolls]); return out; },
    tip: (g, learn) => (!g.ready ? (learn ? 'Tap Roll' : '') : !g.rolls ? (learn ? 'Out of rolls: score it' : '') : g.sel.some(Boolean) ? '' : 'Tap the dice to reroll'),
    buttons: (g) => ({ side: g.ready ? 'Reroll' : 'Roll', count: g.rolls, sideReady: !g.ready || (g.rolls && g.sel.some(Boolean)), sideOff: g.ready && !g.sel.some(Boolean), main: 'Score', mainOff: !g.ready, mainReady: g.ready && !g.rolls }),
    side: () => K.act(() => K.g.roll()), main: () => K.act(() => K.g.finish()),
    offerArt: (id) => die(R.TWEAKS[id].mod ? 5 : id === 'low' ? 2 : 6, R.TWEAKS[id].mod ? { mod: id } : { kind: id }), pickText: 'Pick a die to change', pickHtml: (g, i) => die([5, 3, 6, 2, 4][i], g.die(i)) + `Die ${i + 1}`,
    own: (g) => g.set.map((d, i) => die([5, 3, 6, 2, 4][i], d)).join(''),
    fan: die(6, {}, 'left:4%;top:24%;rotate:-14deg') + die(6, {}, 'left:33%;top:8%;rotate:5deg') + die(6, {}, 'left:62%;top:26%;rotate:15deg'),
    floaters: [['cat', 0, 0], ['crown', 63, 0], ['cherries', 16, 43], ['snowball', 47, 43]],
    how: `<p><b>Roll five dice</b>, then tap the ones you want to change and hit <b>Reroll</b>. Only those dice roll again. You get three rolls each throw, counting the first.</p><p><b>Score</b> gives the dice added up × mult. Mult comes from dice that match and dice that run in a row, like 2 3 4.</p>
      <div class="tiers" style="grid-template-columns:repeat(4,1fr)">${[2, 3, 4, 5].map((n) => `<div><b>${n}</b>same<br>+${R.SAME[n]}</div>`).join('')}</div><div class="tiers" style="grid-template-columns:repeat(3,1fr)">${[3, 4, 5].map((n) => `<div><b>${n}</b>in a row<br>+${R.ROW[n]}</div>`).join('')}</div><p>Each roll you don’t use gives +${R.SPARE} mult.</p>`,
  });
})();
