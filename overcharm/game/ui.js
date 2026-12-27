// Overcharm's screen. The rules live in engine.js: each action there returns a list of events, and run() below
// plays them back one by one with movement, sound and vibration.
(function () {
  'use strict';
  const { Game, CHARMS, TWEAKS, RULES, ROUNDS, MAX_CHARMS, tier } = Engine;
  const $ = (id) => document.getElementById(id), root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get(k) { try { return JSON.parse(localStorage.getItem('overcharm-' + k)); } catch (e) { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem('overcharm-' + k); else localStorage.setItem('overcharm-' + k, JSON.stringify(v)); } catch (e) { /* storage may be off */ } } };
  const records = Object.assign({ round: 0, stack: 0, wins: 0, stacks: 0 }, store.get('records'));

  let g = null, busy = false, fast = 1, payNote = null;
  // what the screen shows right now; it trails the engine while events play
  const V = { pts: 0, mult: 1, score: 0, stack: [] };

  const short = (n) => {
    if (n < 1e6) return (n % 1 ? Math.round(n * 10) / 10 : n).toLocaleString('en-US');
    const u = ['M', 'B', 'T', 'Qa', 'Qi']; let i = -1, x = n / 1000; while (x >= 1000 && i < u.length - 1) { x /= 1000; i++; }
    return x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0) + u[i];
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms / fast));
  const rand = (a, b) => a + Math.random() * (b - a);
  const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
  const anim = (el, frames, ms, o = {}) => el.animate(frames, Object.assign({ duration: ms / fast, easing: 'cubic-bezier(.2,.9,.3,1)' }, o));
  const punch = (el, s = 1.2, ms = 260) => anim(el, [{ transform: 'scale(1)' }, { transform: `scale(${s}) rotate(${rand(-3, 3)}deg)`, offset: 0.25 }, { transform: 'scale(1)' }], ms);
  const shake = (px) => { if (!calm) { const f = [{ transform: 'none' }]; for (let i = 0; i < 6; i++) f.push({ transform: `translate(${rand(-px, px) * (1 - i / 6)}px,${rand(-px, px) * (1 - i / 6)}px)` }); f.push({ transform: 'none' }); $('app').animate(f, 320); } };

  // ---- sparks ----
  // The canvas joins the page only at its full size: iPhones can keep showing a canvas that was added empty as a blur.
  const FX = (() => {
    const cv = document.createElement('canvas'), cx = cv.getContext('2d'); let ps = [], on = false, last = 0, W = 0, H = 0;
    cv.id = 'fx';
    const size = () => { const d = Math.min(3, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); };
    size(); document.body.append(cv); addEventListener('resize', size);
    function frame(t) {
      const dt = Math.min(0.04, (t - last) / 1000); last = t; cx.clearRect(0, 0, W, H);
      ps = ps.filter((p) => (p.life -= dt) > 0 && p.y < H + 40);
      for (const p of ps) {
        p.vy += p.g * dt; p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.spin * dt;
        const k = Math.min(1, p.life / p.fade); cx.globalAlpha = k; cx.fillStyle = p.col; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a);
        if (p.kind === 'bit') { cx.scale(1, Math.cos(p.a * 2.3)); cx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2); }
        else if (p.kind === 'star') { const r = p.r * (0.4 + 0.6 * k); cx.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.38 : r, an = i * Math.PI / 4; cx.lineTo(Math.cos(an) * q, Math.sin(an) * q); } cx.fill(); }
        else { cx.beginPath(); cx.arc(0, 0, p.r * (0.3 + 0.7 * k), 0, 7); cx.fill(); }
        cx.restore();
      }
      cx.globalAlpha = 1;
      if (ps.length) requestAnimationFrame(frame); else on = false;
    }
    const add = (p) => { if (ps.length > 700) return; ps.push(Object.assign({ g: 700, drag: 1.2, a: rand(0, 6), spin: rand(-8, 8), life: 0.7, fade: 0.35, r: 5, kind: 'star', col: '#fff' }, p)); if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame); } };
    return {
      burst(x, y, n, cols, sp = 320, o = {}) { if (calm) n = Math.min(n, 6); for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = sp * rand(0.3, 1); add(Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, r: rand(3, 8), life: rand(0.4, 0.9), col: cols[i % cols.length] }, o)); } },
      confetti() { if (calm) return; for (let i = 0; i < 130; i++) add({ kind: 'bit', x: rand(0, W), y: rand(-H * 0.5, -10), vx: rand(-40, 40), vy: rand(60, 260), g: 160, drag: 0.4, r: rand(4, 8), life: rand(2, 3.6), fade: 0.6, col: ['#ffc93c', '#ef4a3a', '#35a7ff', '#3fbf74', '#ff8fb3', '#fff'][i % 6] }); },
      flames(el, n) { if (calm) return; const b = el.getBoundingClientRect(); for (let i = 0; i < n; i++) add({ kind: 'dot', x: rand(b.left, b.right), y: b.top + rand(0, 10), vx: rand(-20, 20), vy: rand(-90, -260), g: -120, r: rand(4, 12), life: rand(0.3, 0.7), fade: 0.5, col: ['#ffd23c', '#ff8a1f', '#ff4a1f'][i % 3] }); },
    };
  })();
  const GOLD = ['#ffc93c', '#fff3c4', '#ff9a2e'], BLUE = ['#35a7ff', '#c8ecff'], RED = ['#ff5340', '#ffc0b5', '#ffc93c'];
  let flameTimer = null;
  function heat() {   // the background and the flames follow the multiplier
    const h = Math.min(1, Math.log(Math.max(1, V.mult)) / Math.log(80));
    root.style.setProperty('--h1', Math.min(1, h * 1.8).toFixed(2)); root.style.setProperty('--h2', Math.max(0, h * 2 - 1).toFixed(2));
    clearInterval(flameTimer); if (V.mult >= 15) flameTimer = setInterval(() => { if (!document.hidden) FX.flames($('multBox'), Math.min(9, 1 + Math.floor(V.mult / 15))); }, 60);
  }

  // ---- pieces ----
  const MOD = { gold: 'coin', bright: '+20', charged: '+5', prism: '×1.5', feather: '0' };
  function cardEl(id, down) {
    const c = typeof id === 'object' ? id : g.card(id), el = document.createElement('div');
    el.className = `card${c.mod ? ' m-' + c.mod : ''}${down ? ' down' : ''}`; el.style.setProperty('--s', Art.SUIT[c.s].col); el.dataset.id = c.id;
    el.innerHTML = `<div class="face"><b>${c.r === 1 ? 'A' : c.r}</b><span class="ic">${Art.suit(c.s)}</span>${c.mod ? `<span class="md">${MOD[c.mod]}</span>` : ''}</div><div class="back"></div>`;
    return el;
  }
  function drawCharms() {
    $('charms').innerHTML = Array.from({ length: MAX_CHARMS }, (_, i) => {
      const c = g.charms[i]; if (!c) return '<div class="charm empty"></div>';
      const d = CHARMS[c.id]; return `<button class="charm r${d.rar}" data-i="${i}" aria-label="${d.name}">${Art.charm(c.id)}${d.now ? `<small>${d.now(c.n, g)}</small>` : ''}</button>`;
    }).join('');
    $('charms').querySelectorAll('button').forEach((b) => { b.onclick = () => { if (!busy) charmInfo(+b.dataset.i); }; });
  }
  function drawTop() {
    $('round').innerHTML = `Round&nbsp;<b>${g.round}</b>${g.round <= ROUNDS ? '/' + ROUNDS : ''}`;
    $('coins').textContent = g.coins; $('target').textContent = 'of ' + short(g.target);
    $('rule').hidden = !g.rule; if (g.rule) $('rule').innerHTML = `<b>${RULES[g.rule].name}</b>${RULES[g.rule].text}`;
    $('pips').innerHTML = '<span>Stacks</span>' + Array.from({ length: g.stacksMax }, (_, i) => `<i class="${i < g.stacks ? 'on' : ''}"></i>`).join('');
  }
  function drawScore() { $('score').textContent = short(V.score); $('fill').style.width = Math.min(100, V.score / g.target * 100) + '%'; }
  function drawCalc() { $('pts').textContent = short(V.pts); $('mult').textContent = short(V.mult); for (const k of ['pts', 'mult']) { const l = $(k).textContent.length; $(k).style.fontSize = l > 6 ? `calc(var(--u) * ${63 / l})` : ''; } heat(); }
  function drawTotal(n) {
    const el = $('total'), t = n.total; el.classList.toggle('nil', !V.stack.length);
    el.style.setProperty('--t', Math.min(1, t / 21)); el.style.setProperty('--c', n.bust ? '#ff5340' : t >= 21 ? '#ffc93c' : t >= 17 ? '#7dea9e' : '#fff');
    el.children[0].textContent = n.bust ? n.raw : t; el.children[1].textContent = n.bust ? 'bust' : tier(t) ? `+${tier(t)} mult` : 'of 21';
  }
  function layStack() {
    const els = [...$('stack').children], n = els.length, u = $('app').offsetWidth / 100, room = $('table').clientHeight / u;
    const size = Math.max(1, Math.min(1.45, (room - 14) / 34)), step = Math.min(13 * size, 46 / Math.max(1, n - 1));   // bigger cards on taller screens
    $('stack').style.setProperty('--big', size.toFixed(3));
    els.forEach((el, i) => { const k = i - (n - 1) / 2; el.style.transform = `translate(calc(var(--u) * ${k * step}), calc(var(--u) * ${Math.abs(k) * 1.2 + 4})) rotate(${k * 4}deg)`; });
  }
  function drawHand(deal = []) {
    const h = $('hand'), on = g.phase === 'play'; h.innerHTML = ''; h.classList.toggle('five', g.handSize > 3);
    g.hand.forEach((id, i) => {
      const n = g.count(g.card(id)), b = document.createElement('button'); b.className = 'slot';
      b.append(cardEl(id)); b.insertAdjacentHTML('beforeend', `<span class="to ${n.bust ? 'bad' : n.total === 21 ? 'hot' : n.total >= 17 ? 'ok' : ''}">${n.bust ? 'bust' : n.total === 21 ? '21!' : '= ' + n.total}</span>`);
      b.onclick = () => act(() => g.play(i), b.firstChild); h.append(b);
      const k = deal.indexOf(id); if (k >= 0) { anim(b, [{ transform: 'translate(60vw,-10vh) rotate(30deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280, { delay: k * 60, fill: 'backwards' }); setTimeout(() => Sfx.play('deal'), k * 60); }
    });
    const peek = on && g.peek(), d = document.createElement('button'); d.className = 'slot deck'; d.setAttribute('aria-label', 'Hit: take a card blind from the deck');
    d.append(cardEl(peek || { id: 0, r: 1, s: 'sun' }, !peek)); d.insertAdjacentHTML('beforeend', `<span class="to">${g.rule === 'dim' ? 'hit' : 'hit +2'}</span>`);
    d.onclick = () => act(() => g.hit(), d.firstChild); h.append(d);
  }
  function drawButtons() {
    const t = g.count().total, any = g.stack.length > 0;
    $('swaps').textContent = g.swaps; $('swap').classList.toggle('dis', !g.swaps); $('cash').classList.toggle('dis', !any); $('cash').classList.toggle('ready', any && t >= 17);
    const tip = $('tip'); let s = '';
    if (records.stacks < 5 && g.round <= 2) s = !any ? 'Tap a card to start a stack' : t >= 17 ? 'Cash in to score points × mult, or push for 21' : g.stack.length === 1 ? 'Get close to 21, but don’t go over' : 'Feeling brave? Hit the deck for +2 mult';
    else if (!any) s = g.score ? 'Next stack' : 'Start a stack';
    if (g.phase !== 'play') s = '';
    tip.textContent = s; tip.classList.toggle('low', any);
  }
  function drawAll(deal) {
    V.pts = g.pts; V.mult = g.mult; V.score = g.score; V.stack = g.stack.slice();
    $('stack').innerHTML = ''; V.stack.forEach((id) => $('stack').append(cardEl(id))); layStack();
    drawTop(); drawCharms(); drawScore(); drawCalc(); drawTotal(g.count()); drawHand(deal); drawButtons();
  }

  // ---- playing events ----
  function pop(at, cls, html, lift = 60) {
    const el = document.createElement('div'); el.className = 'pop ' + cls; el.innerHTML = html; document.body.append(el);
    const w = el.offsetWidth, x = Math.max(6, Math.min(innerWidth - w - 6, at.x - w / 2)), y = at.y - el.offsetHeight / 2; el.style.left = x + 'px'; el.style.top = y + 'px';
    el.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: `translateY(${-lift * 0.5}px) scale(1.25)`, opacity: 1, offset: 0.18 }, { transform: `translateY(${-lift * 0.7}px) scale(1)`, opacity: 1, offset: 0.7 }, { transform: `translateY(${-lift}px) scale(.8)`, opacity: 0 }], { duration: 750 / Math.min(1.5, fast), easing: 'ease-out' }).onfinish = () => el.remove();
  }
  async function run(ev, from) {
    busy = true; $('tip').textContent = ''; let chain = 0;
    const charmAt = (e) => (e.slot != null && e.slot >= 0 ? $('charms').children[e.slot] : null);
    // the new card slides into the hand while the stack scores
    const fill = ev.find((e) => e.t === 'fill');
    for (const e of ev) {
      const quick = Math.max(0.45, 1 - chain * 0.05);   // long chains speed up
      if (e.t === 'land') {
        const start = from.getBoundingClientRect(), el = cardEl(e.id, e.blind && from.classList.contains('down')); V.stack.push(e.id);
        $('stack').append(el); el.style.transition = 'none'; layStack(); const end = el.getBoundingClientRect(), base = getComputedStyle(el).transform;
        const dx = start.left + start.width / 2 - end.left - end.width / 2, dy = start.top + start.height / 2 - end.top - end.height / 2;
        if (!e.blind) from.parentNode.style.visibility = 'hidden';
        Sfx.play('throw');
        const a = anim(el, [{ transform: `translate(${dx}px,${dy}px) scale(${start.width / el.offsetWidth})` }, { transform: `translate(${dx * 0.3}px,${dy * 0.3 - 30}px) scale(1.25)`, offset: 0.65 }, { transform: base }], e.blind ? 340 : 220, { easing: 'ease-in' });
        if (e.blind && el.classList.contains('down')) { const inner = [...el.children]; setTimeout(() => { el.classList.remove('down'); inner[0].animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 140); }, 190 / fast); }
        await a.finished; el.style.transition = ''; Sfx.cue('land'); shake(3); const m = mid(el); FX.burst(m.x, m.y + 20, 7, [Art.SUIT[g.card(e.id).s].col, '#fff'], 220);
      } else if (e.t === 'total') {
        drawTotal(e); punch($('total'), e.total >= 17 ? 1.25 : 1.12);
        if (e.total === 21 && !e.bust) { Sfx.cue('one'); const m = mid($('total')); FX.burst(m.x, m.y, 26, GOLD, 420); await wait(160); }
      } else if (e.t === 'pts' || e.t === 'mult' || e.t === 'x') {
        const src = charmAt(e), card = $('stack').lastElementChild, at = mid(src || (e.label && /^\d+$/.test(e.label) ? $('total') : card || $('table')));
        V.pts = e.pts; V.mult = e.mult; drawCalc(); Sfx.cue(e.t, chain);
        const tag = e.label && !/^\d+$/.test(e.label) ? `<small>${e.label}</small>` : '';
        pop({ x: at.x, y: at.y + (src ? at.w * 0.9 : e.t === 'pts' ? -10 : -44) }, e.t[0], (e.t === 'x' ? '×' : '+') + short(e.v) + tag, src ? 24 : 60);
        if (src) { punch(src, 1.35); FX.burst(at.x, at.y, 6, e.t === 'pts' ? BLUE : RED, 240); }
        punch($(e.t === 'pts' ? 'ptsBox' : 'multBox'), e.t === 'x' ? 1.4 : 1.14, e.t === 'x' ? 380 : 240);
        if (e.t === 'x') { shake(7); const m = mid($('multBox')); FX.burst(m.x, m.y, 24, RED, 460); }
        chain++; await wait((e.t === 'x' ? 360 : src ? 230 : 150) * quick);
      } else if (e.t === 'again') { pop(mid(charmAt(e) || $('table')), 'n', 'Again!', 20); await wait(220); }
      else if (e.t === 'grow') { const s = charmAt(e); if (s) { const d = CHARMS[g.charms[e.slot] ? g.charms[e.slot].id : 'snowball']; const sm = s.querySelector('small'); if (sm && d.now) sm.textContent = d.now(e.v, g); punch(s, 1.2); } }
      else if (e.t === 'coin') { Sfx.cue('coin'); pop(mid($('stack').lastElementChild || $('table')), 'g', '+1 coin'); $('coins').textContent = +$('coins').textContent + 1; punch($('coins').parentNode); await wait(130); }
      else if (e.t === 'saved') { Sfx.cue('saved'); shake(8); pop(mid(charmAt(e)), 'n', 'Saved!', 20); const el = $('stack').lastElementChild; V.stack.pop(); await anim(el, [{ opacity: 1 }, { transform: 'translate(-60vw,-20vh) rotate(-200deg)', opacity: 0 }], 420).finished; el.remove(); layStack(); drawTotal(g.count()); }
      else if (e.t === 'bust') {
        Sfx.cue('bust'); shake(14); const m = mid($('stack').lastElementChild); FX.burst(m.x, m.y, 34, ['#ff5340', '#7d0f1f', '#fff'], 520); big('Bust!', `${e.total} is over ${g.limit}`);
        [...$('stack').children].forEach((el) => anim(el, [{}, { transform: `translate(${rand(-160, 160)}px,${rand(300, 520)}px) rotate(${rand(-240, 240)}deg)`, opacity: 0 }], 800, { fill: 'forwards', easing: 'ease-in' })); await wait(850);
      } else if (e.t === 'void') { Sfx.cue('nope'); big('Too low', 'Under 18 scores nothing'); await wait(800); }
      else if (e.t === 'score') await score(e);
      else if (e.t === 'phoenix') { Sfx.cue('saved'); FX.flames($('charms'), 60); big('Reborn!', 'The Phoenix Feather burns up'); await wait(1100); }
      else if (e.t === 'next') { drawTop(); }
      else if (e.t === 'swap') { [...$('hand').querySelectorAll('.slot:not(.deck)')].forEach((el, i) => anim(el, [{}, { transform: `translate(${rand(-30, 30)}px,40vh) rotate(${rand(-40, 40)}deg)`, opacity: 0 }], 200, { delay: i * 30, fill: 'forwards' })); Sfx.play('throw'); await wait(230); drawHand(e.ids); }
      else if (e.t === 'fill' && ev[ev.length - 1] === e && !ev.some((x) => x.t === 'score')) drawHand(e.ids);
      else if (e.t === 'clear') { Sfx.cue('clear'); FX.confetti(); big(g.phase === 'won' ? 'You did it!' : 'Cleared!', ''); payNote = e.pay; records.round = Math.max(records.round, g.round); await wait(1000); }
      else if (e.t === 'over') { Sfx.cue('over'); await wait(500); }
    }
    records.stack = Math.max(records.stack, g.stats.best); store.set('records', records);
    store.set('run', g.phase === 'over' ? null : g.save()); fast = 1; busy = false;
    if (ev.some((e) => e.t === 'score')) drawAll(fill ? fill.ids : []); else { drawCalc(); drawTop(); drawHand([]); drawButtons(); drawTotal(g.count()); }
    if (g.phase === 'shop') openShop(); else if (g.phase === 'won') won(); else if (g.phase === 'over') over();
  }
  function big(a, b) { const el = $('big'); el.innerHTML = `<b></b><span></span>`; el.children[0].textContent = a; el.children[1].textContent = b; el.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.2 }, { transform: 'scale(1)', opacity: 1, offset: 0.8 }, { transform: 'scale(1.1)', opacity: 0 }], { duration: 1050 / fast, fill: 'forwards' }); }
  async function score(e) {
    records.stacks++;
    if (!e.v) { V.stack = []; V.pts = 0; V.mult = 1; drawCalc(); return; }
    const k = Math.min(1, e.v / g.target), P = $('ptsBox'), M = $('multBox');
    // points and mult wind up, crash together and become the score
    Sfx.play('wind', k); const w = P.offsetWidth * 0.52;
    anim(P, [{}, { transform: 'translateX(-10px)', offset: 0.5 }, { transform: `translateX(${w}px) scale(.8)` }], 380, { easing: 'ease-in' }); await anim(M, [{}, { transform: 'translateX(10px)', offset: 0.5 }, { transform: `translateX(${-w}px) scale(.8)` }], 380, { easing: 'ease-in' }).finished;
    const c = mid($('calc')); Sfx.cue('slam', k); shake(6 + 16 * k); FX.burst(c.x, c.y, 24 + 70 * k, GOLD, 380 + 420 * k);
    const el = $('big'); el.innerHTML = '<b>0</b><span></span>'; el.getAnimations().forEach((a) => a.cancel());
    const b = el.firstChild, word = el.lastChild, text = short(e.v); b.style.fontSize = `calc(var(--u) * ${Math.min(26, 110 / Math.max(3.4, text.length))})`;
    anim(b, [{ transform: 'scale(.3)' }, { transform: 'scale(1.3)', offset: 0.4 }, { transform: 'scale(1)' }], 420);
    const ms = (260 + 520 * k) / fast, t0 = performance.now(), from = V.score; let lastTick = 0;
    await new Promise((done) => { const step = (t) => { const q = Math.max(0, Math.min(1, (t - t0) / ms)), v = Math.round(e.v * (1 - Math.pow(1 - q, 2.4))); b.textContent = short(v); if (t - lastTick > 48 && q < 1) { lastTick = t; Sfx.play('tick', q); } if (q < 1) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    word.textContent = e.alone ? 'Overcharged!' : k >= 0.5 ? 'Huge!' : k >= 0.3 ? 'Great!' : e.best && g.stats.stacks > 3 ? 'New best!' : '';
    if (word.textContent) { punch(word, 1.4); if (e.alone) { FX.confetti(); shake(16); Sfx.cue('x', 10); } }
    await wait(330 + 420 * k);
    const s = mid($('score')), m = mid(b);
    await anim(b, [{ transform: 'none', opacity: 1 }, { transform: `translate(${s.x - m.x}px,${s.y - m.y}px) scale(.25)`, opacity: 0.6 }], 260, { easing: 'ease-in' }).finished; el.innerHTML = '';
    V.score = from + e.v; V.pts = 0; V.mult = 1; drawScore(); drawCalc(); punch($('score'), 1.35); Sfx.play('coin'); FX.burst(s.x, s.y, 14, GOLD, 260);
    [...$('stack').children].forEach((x, i) => anim(x, [{}, { transform: `translate(${rand(-40, 40)}px,-60vh) rotate(${rand(-60, 60)}deg)`, opacity: 0 }], 280, { delay: i * 25, fill: 'forwards' }));
    V.stack = []; $('total').classList.add('nil'); await wait(300);
  }
  // one action at a time; tapping while a stack scores speeds it up
  function act(fn, from) {
    if (busy || !g || g.phase !== 'play') return;
    const ev = fn(); if (!ev.length) { Sfx.cue('nope'); return; }
    run(ev, from);
  }
  addEventListener('pointerdown', () => { if (busy) fast = 2.6; }, true);

  // ---- shop ----
  const coin = `<span>${Art.ICON.coin}</span>`;
  function offerHtml(o, i) {
    const ch = o.kind === 'charm', d = ch ? CHARMS[o.id] : TWEAKS[o.id];
    const art = ch ? Art.charm(o.id) : d.act ? Art.ICON[o.id === 'snip' ? 'scissors' : 'clone'] : cardEl({ id: 0, r: 7, s: 'moon', mod: o.id }).outerHTML;
    return `<button class="offer ${ch ? 'r' + d.rar : ''} ${o.sold ? 'sold' : ''} ${g.coins < o.price ? 'poor' : ''}" data-o="${i}"><div class="art">${art}</div><p><b>${d.name}</b>${d.text}</p><div class="price">${coin}${o.price}</div></button>`;
  }
  function openShop() {
    const el = $('shop'), html = g.offers.map(offerHtml); drawCharms(); $('coins').textContent = g.coins;
    if (g.pick) {
      const d = TWEAKS[g.pick.id];
      el.innerHTML = `<header><h2>${d.name}</h2><div class="pay">${d.text}</div></header><p style="margin:0;text-align:center">Pick a card</p><div class="picks"></div>`;
      g.pick.cards.forEach((id) => { const b = document.createElement('button'); b.append(cardEl(id)); b.onclick = () => pick(id, b); el.lastChild.append(b); });
    } else {
      el.innerHTML = `<header><h2>Shop</h2><div class="pay">${(payNote || []).map((p) => `${p[0]} +${p[1]}`).join('<br>')}</div></header>${html.slice(0, 3).join('')}<div class="two">${html.slice(3).join('')}</div>
        <div class="acts"><button class="btn swap ${g.coins < g.rerollCost ? 'dis' : ''}" id="reroll">Reroll <span class="price">${coin}${g.rerollCost}</span></button><button class="btn cash" id="go">Round ${g.round + 1}</button></div>`;
      el.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => buy(+b.dataset.o, b); });
      $('reroll').onclick = () => { if (!g.reroll()) { Sfx.cue('nope'); return; } Sfx.cue('click'); Sfx.play('deal'); saveRun(); openShop(); el.querySelectorAll('.offer').forEach((b, i) => anim(b, [{ transform: 'rotateX(90deg)' }, { transform: 'none' }], 240, { delay: i * 40, fill: 'backwards' })); };
      $('go').onclick = () => { Sfx.cue('click'); payNote = null; g.leaveShop(); saveRun(); el.classList.remove('in'); drawAll(g.hand.slice()); if (g.rule) big(RULES[g.rule].name, RULES[g.rule].text); };
    }
    el.classList.add('in');
  }
  const saveRun = () => store.set('run', g.save());
  function buy(i, b) {
    const o = g.offers[i], full = o.kind === 'charm' && g.charms.length >= MAX_CHARMS;
    if (!g.buy(i)) { Sfx.cue('nope'); anim(b, [{ transform: 'none' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 200); if (full && g.coins >= o.price) pop(mid(b), 'n', 'Your 5 slots are full<small>Tap a charm to sell it</small>'); return; }
    Sfx.cue('buy'); const m = mid(b); FX.burst(m.x, m.y, 22, GOLD, 360); saveRun(); openShop();
    if (o.kind === 'charm') { const c = $('charms').children[g.charms.length - 1]; punch(c, 1.6, 420); const q = mid(c); FX.burst(q.x, q.y, 14, GOLD, 260); }
  }
  function pick(id, b) {
    if (busy) return; busy = true; const what = g.pick.id, m = mid(b); g.applyPick(id); saveRun(); Sfx.cue(what === 'snip' ? 'snip' : 'buy');
    if (what !== 'snip' && what !== 'clone') b.replaceChildren(cardEl(id));
    FX.burst(m.x, m.y, 30, GOLD, 380);
    if (what === 'snip') anim(b, [{}, { transform: 'translateY(50vh) rotate(90deg)', opacity: 0 }], 450, { fill: 'forwards' }); else punch(b, 1.4, 450);
    setTimeout(() => { busy = false; openShop(); }, 650);
  }

  // ---- sheets ----
  function sheet(html) { const s = $('sheet'); s.innerHTML = `<div class="panel">${html}</div>`; s.classList.add('in'); s.onclick = (e) => { if (e.target === s) closeSheet(); }; s.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { Sfx.cue('click'); closeSheet(); }; }); return s; }
  const closeSheet = () => $('sheet').classList.remove('in');
  function charmInfo(i) {
    Sfx.cue('click'); const c = g.charms[i], d = CHARMS[c.id];
    const s = sheet(`<div class="info"><div class="charm r${d.rar}">${Art.charm(c.id)}</div><div><h2>${d.name}</h2><p>${d.text}${d.now ? `<br><b>Now ${d.now(c.n, g)}</b>` : ''}</p></div></div><button class="btn cash" data-x>Keep</button><button class="btn" id="sell">Sell for ${g.sellPrice(i)} coins</button>`);
    s.querySelector('#sell').onclick = () => { g.sell(i); Sfx.cue('coin'); saveRun(); closeSheet(); drawCharms(); $('coins').textContent = g.coins; if (g.phase === 'shop') openShop(); else { drawHand(); drawButtons(); drawTotal(g.count()); } };
  }
  function settings() {
    Sfx.cue('click'); const s = sheet(`<h2>Settings</h2><label class="row">Sound<input id="vol" type="range" min="0" max="100" value="${Math.round(Sfx.settings.volume * 100)}"></label><div class="row">Vibration<button class="sw" id="vib" role="switch" aria-label="Vibration" aria-checked="${Sfx.settings.haptics}"></button></div><button class="btn" id="how">How to play</button>${g && !$('cover').classList.contains('in') ? '<button class="btn" id="quit">Give up this run</button>' : ''}<button class="btn cash" data-x>Done</button>`);
    s.querySelector('#vol').oninput = (e) => { Sfx.settings.volume = e.target.value / 100; Sfx.level(); }; s.querySelector('#vol').onchange = () => { Sfx.save(); Sfx.play('mult', 5); };
    s.querySelector('#vib').onclick = (e) => { Sfx.settings.haptics = !Sfx.settings.haptics; Sfx.save(); e.target.setAttribute('aria-checked', Sfx.settings.haptics); Sfx.cue('land'); };
    s.querySelector('#how').onclick = () => { Sfx.cue('click'); how(); };
    const q = s.querySelector('#quit'); if (q) q.onclick = () => { if (!q.dataset.sure) { q.dataset.sure = 1; q.textContent = 'Really give up? Tap again'; Sfx.cue('nope'); return; } closeSheet(); $('shop').classList.remove('in'); g.phase = 'over'; store.set('run', null); over(); };
  }
  function how() {
    const T = [15, 17, 18, 19, 20, 21];
    sheet(`<h2>How to play</h2><p><b>Stack cards up to 21.</b> Go over and the stack is lost. Aces count as 1 or 11.</p><p><b>Cash in</b> to score points × mult. The closer to 21, the more mult you get. Hitting 21 cashes in by itself.</p><div class="tiers">${T.map((t) => `<div><b>${t}</b>+${tier(t)}</div>`).join('')}</div>
      <p><b>More mult:</b> same suit in a row +1, same number in a row +3, and a blind hit from the deck +2.</p><p><b>Beat the target</b> before you run out of stacks, then spend your coins on charms and card upgrades. Every third round has a house rule. Clear round ${ROUNDS} to win.</p><button class="btn cash" data-x>Got it</button>`);
  }

  // ---- title and results ----
  function cover(html, dark) { const c = $('cover'); c.innerHTML = html; c.className = 'in' + (dark ? ' dark' : ''); [...c.children].forEach((e, i) => { e.style.animationDelay = i * 0.07 + 's'; }); return c; }
  function start(saved) {
    try { g = new Game(saved || null); } catch (e) { g = new Game(null); }
    $('cover').className = ''; $('app').classList.remove('off'); $('shop').classList.remove('in'); payNote = null; saveRun(); drawAll(saved ? [] : g.hand.slice());
    if (g.phase === 'shop') openShop(); else if (g.phase === 'won') won();
  }
  function title() {
    const saved = store.get('run'), ok = saved && saved.round && saved.phase !== 'over'; $('app').classList.add('off');
    const fan = [[10, 'fire', -18], [1, 'sun', 0], [9, 'moon', 18]].map(([r, s, a]) => { const e = cardEl({ id: 0, r, s }); e.style.transform = `rotate(${a}deg)`; return e.outerHTML; }).join('');
    const ch = [['cat', 0, 2], ['crown', 64, 0], ['cherries', 2, 42], ['snowball', 63, 41]].map(([id, x, y], i) => `<span class="ch" style="left:calc(var(--u)*${x});top:calc(var(--u)*${y});animation-delay:${-i * 0.8}s">${Art.charm(id)}</span>`).join('');
    const c = cover(`<div class="fan">${fan}${ch}</div><h1>Overcharm</h1><p>${records.round ? `Best round ${records.round}, best stack ${short(records.stack)}` : 'Stack to 21. Multiply everything.'}</p>${ok ? `<button class="btn cash" id="cont">Continue round ${saved.round}</button><button class="btn alt" id="new">New run</button>` : '<button class="btn cash" id="new">Play</button>'}<button class="btn alt" id="opts">Settings</button>`);
    if (ok) c.querySelector('#cont').onclick = () => { Sfx.cue('buy'); start(saved); };
    c.querySelector('#new').onclick = () => { Sfx.cue('buy'); start(); }; c.querySelector('#opts').onclick = settings;
  }
  const stats = () => `<div class="stats"><div><b>${g.round}</b>round</div><div><b>${short(g.stats.best)}</b>best stack</div><div><b>${g.stats.twentyones}</b>times 21</div><div><b>${g.stats.blind}</b>blind hits</div></div>`;
  function won() {
    if (!g.counted) { g.counted = true; records.wins++; store.set('records', records); saveRun(); } FX.confetti();
    const c = cover(`<h1>You win!</h1><p>All ${ROUNDS} rounds cleared. How far can this deck go?</p>${stats()}<button class="btn cash" id="on">Keep going</button><button class="btn alt" id="new">New run</button>`, true);
    c.querySelector('#on').onclick = () => { Sfx.cue('buy'); g.phase = 'shop'; saveRun(); c.className = ''; openShop(); }; c.querySelector('#new').onclick = () => { Sfx.cue('buy'); start(); };
  }
  function over() {
    const c = cover(`<h1>Run over</h1><p>${g.score >= g.target * 0.9 && g.score < g.target ? 'So close! ' : ''}You scored ${short(g.score)} of ${short(g.target)} in round ${g.round}.</p>${stats()}<button class="btn cash" id="new">Play again</button><button class="btn alt" id="home">Title</button>`, true);
    c.querySelector('#new').onclick = () => { Sfx.cue('buy'); start(); }; c.querySelector('#home').onclick = () => { Sfx.cue('click'); g = null; V.mult = 1; heat(); title(); };
  }

  $('coinIco').innerHTML = Art.ICON.coin; $('gear').innerHTML = Art.ICON.gear; $('swapIco').innerHTML = Art.ICON.swap;
  $('gear').onclick = () => { if (!busy) settings(); };
  $('swap').onclick = () => act(() => g.swap()); $('cash').onclick = () => act(() => g.cash());
  addEventListener('resize', () => { if (g && !busy) layStack(); });
  title();
  window.OvercharmDebug = { get g() { return g; }, get busy() { return busy; }, drawAll, openShop, start, run };
})();
