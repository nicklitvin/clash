// The screen both games share: score bar, charms, points x mult, shop, title, results, settings and all scoring effects.
// A game calls Kit(def) with its rules and its table (dice/ui.js and slots/ui.js show what a table needs).
window.Kit = function (def) {
  'use strict';
  const { MAX_CHARMS, ROUNDS } = RunKit, { Game, CHARMS, TWEAKS, RULES } = def.rules, hand = def.rules.hand, Hand = hand[0].toUpperCase() + hand.slice(1);
  document.body.insertAdjacentHTML('afterbegin', `<div id="bg"><i class="b1"></i><i class="b2"></i><i class="b3"></i><i class="rays"></i></div>
<main id="app" class="off">
  <header class="top"><button class="pill" id="round"></button><button class="pill coins" id="purse" aria-label="Coins"><span id="coinIco"></span><b id="coins">0</b></button></header>
  <div class="rulebar" id="rule" role="status" hidden></div>
  <section class="goal"><div class="nums"><b id="score">0</b><span id="target"></span></div><div class="bar"><i id="fill"></i></div></section>
  <section class="charms" id="charms" aria-label="Your charms"></section>
  <section class="table" id="table"><div class="line"><div class="pips" id="pips"></div><div class="pips" id="pips2"></div><div class="tip" id="tip"></div></div><div class="board" id="board"></div><div class="chips" id="chips"></div></section>
  <section class="calc" id="calc"><div class="box pts" id="ptsBox"><b id="pts">0</b><span>points</span></div><em>×</em><div class="box mult" id="multBox"><b id="mult">1</b><span>mult</span></div></section>
  <footer class="acts"><button class="btn gear" id="gear" aria-label="Settings"></button><button class="btn swap" id="swap"><b></b><i></i></button><button class="btn cash" id="cash"><b></b></button></footer>
</main><section id="shop" aria-label="Shop"></section><div id="big"></div><div id="wheel" role="status"></div><div id="ctip" role="tooltip"></div><div id="cover"></div><div id="sheet"></div>`);
  const $ = (id) => document.getElementById(id), root = document.documentElement, charmArt = (id) => (def.charmArt && def.charmArt(id)) || Art.charm(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(def.id + '-' + k)); } catch (e) { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(def.id + '-' + k); else localStorage.setItem(def.id + '-' + k, JSON.stringify(v)); } catch (e) { /* storage may be off */ } } };
  const records = Object.assign({ round: 0, best: 0, wins: 0, hands: 0 }, store.get('records'));

  let g = null, busy = false, fast = 1, since = 0;

  // ---- usage counts (Mixpanel, sent by the iPhone app: clatter/ios/Clatter/Track.swift). The events are listed in clatter/CLAUDE.md ----
  const track = (e, p) => { if (def.app && def.app.track) def.app.track(e, p || {}); };
  // kept with the run: hands played in it and in this round, its best score, restocks this round and the seconds spent on it
  const tally = () => g.tr || (g.tr = { hands: {}, now: [], best: 0, restocks: 0, rerolls: 0, secs: 0 });
  let seen = 0; const clock = () => { const t = Date.now(), r = tally(); if (seen) r.secs += Math.min(60, Math.round((t - seen) / 1000)); seen = t; };
  const names = () => g.charms.map((c) => CHARMS[c.id].name), handName = (id) => (id === 'none' ? 'Highest die' : def.rules.HANDS[id].name), modeName = (run) => (run.mode ? def.rules.MODES[run.mode].name : 'Normal');
  function runFacts(run = g) {
    const r = run.tr || { hands: {}, best: 0, secs: 0 }, top = Object.entries(r.hands).sort((a, b) => b[1] - a[1])[0];
    return { round: run.round, mode: modeName(run), best_throw: r.best, throws: Object.values(r.hands).reduce((n, v) => n + v, 0), top_hand: top ? handName(top[0]) : 'None', charms: run.charms.map((c) => CHARMS[c.id].name), charm_count: run.charms.length, dice: run.set ? run.count : 0, coins: run.coins, minutes: Math.round(r.secs / 6) / 10 };
  }
  function trackEvents(ev) {
    if (!def.app || !def.rules.HANDS) return; clock(); const r = tally(), sc = ev.find((e) => e.t === 'score');
    if (sc) { r.hands[sc.hand] = (r.hands[sc.hand] || 0) + 1; r.now.push([sc.hand, sc.v]); r.best = Math.max(r.best, sc.v); }
    const won = ev.some((e) => e.t === 'clear'), saved = ev.some((e) => e.t === 'phoenix'); if (!won && !saved && !ev.some((e) => e.t === 'over')) return;
    track('round_end', { round: g.round, result: saved ? 'saved' : won ? 'won' : 'lost', mode: modeName(g), score: g.score, target: g.target, percent_of_target: Math.round(100 * g.score / g.target), house_rule: g.rule ? RULES[g.rule].name : 'None', throws: r.now.length, throws_left: g.hands, rerolls_left: g.rolls, best_throw: Math.max(0, ...r.now.map((x) => x[1])), hands: [...new Set(r.now.map((x) => handName(x[0])))], charms: names(), charm_count: g.charms.length, coins: g.coins });
    r.now = [];
  }
  // what the screen shows right now; it trails the rules while events play. live: showing a preview, not a score being counted
  const V = { pts: 0, mult: 1, score: 0, live: true };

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
    const size = () => { const d = Math.min(3, window.NATIVE_SCALE || devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); };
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
    const hot = V.live ? 1 : V.mult, h = Math.min(1, Math.log(Math.max(1, hot)) / Math.log(80));
    root.style.setProperty('--h1', Math.min(1, h * 1.8).toFixed(2)); root.style.setProperty('--h2', Math.max(0, h * 2 - 1).toFixed(2));
    clearInterval(flameTimer); if (hot >= 15) flameTimer = setInterval(() => { if (!document.hidden) FX.flames($('multBox'), Math.min(9, 1 + Math.floor(hot / 15))); }, 60);
  }

  // ---- the parts around the table ----
  function drawCharms() {
    $('charms').innerHTML = Array.from({ length: MAX_CHARMS }, (_, i) => { if (i >= g.slots && !g.charms[i]) return '<div class="charm shutslot"></div>';
      const c = g.charms[i]; if (!c) return '<div class="charm empty"></div>';
      const d = CHARMS[c.id]; return `<button class="charm r${d.rar}${c.off ? ' off' : ''}" data-i="${i}" aria-label="${d.name}">${charmArt(c.id)}</button>`;
    }).join('');
    $('charms').querySelectorAll('button').forEach((b) => { b.onclick = () => { if (!busy) charmInfo(+b.dataset.i); }; });
  }
  function drawPips() { $('pips').innerHTML = `<span>${Hand}s</span>` + Array.from({ length: g.handsMax }, (_, i) => `<i class="${i < g.hands ? 'on' : ''}"></i>`).join(''); if (def.pips) $('pips2').innerHTML = def.pips(g); }
  function drawTop() {
    $('round').innerHTML = `Round&nbsp;<b>${g.round}</b>${g.round <= ROUNDS ? '/' + ROUNDS : ''}${g.mode ? `&nbsp;· ${g.M.name}` : ''}`;
    $('coins').textContent = g.coins; $('target').innerHTML = `of ${g.full ? `<s aria-label="instead of ${g.full}">${short(g.full)}</s> ` : ''}${short(g.target)}`;
    const bar = g.rule ? RULES[g.rule] : g.M.bar && g.M, live = bar && bar.now && bar.now(g);   // some challenges keep their own bar
    $('rule').hidden = !bar || g.phase !== 'play'; if (bar) $('rule').innerHTML = `<i>!</i><p><b>${bar.name}</b>${live || bar.text}</p>`;
    drawPips();
  }
  function drawScore() { $('score').textContent = short(V.score); $('fill').style.width = Math.min(100, V.score / g.target * 100) + '%'; }
  function drawCalc() { $('pts').textContent = short(V.pts); $('mult').textContent = short(V.mult); for (const k of ['pts', 'mult']) { const l = $(k).textContent.length; $(k).style.fontSize = l > 6 ? `calc(var(--u) * ${63 / l})` : ''; } $('calc').classList.toggle('live', V.live && V.pts > 0); heat(); }
  // the preview, the chips under the table and the buttons
  function drawHints() {
    if (g.phase === 'play') { drawPips(); $('coins').textContent = g.coins; }
    const p = g.phase === 'play' && g.ready ? g.preview() : { pts: 0, mult: 1 }; V.pts = p.pts; V.mult = p.mult; V.live = true; drawCalc();
    $('chips').innerHTML = (g.phase === 'play' && g.ready ? def.chips(g).map(([a, b]) => `<span>${a}${b == null ? '' : `<b>+${b}</b>`}</span>`).join('') : '') || def.noChips || '';
    $('tip').textContent = g.phase === 'play' ? def.tip(g, records.hands < 6 && g.round <= 2) : '';
    const b = def.buttons(g), s = $('swap'), c = $('cash');
    s.children[0].textContent = b.side; s.children[1].textContent = b.count; s.children[1].hidden = b.count == null; s.classList.toggle('dis', b.count === 0 || !!b.sideOff); s.classList.toggle('ready', !!b.sideReady);
    c.children[0].textContent = b.main; c.classList.toggle('dis', !!b.mainOff); c.classList.toggle('ready', !!b.mainReady);
  }
  function drawAll() { V.score = g.score; drawTop(); drawCharms(); drawScore(); def.draw(g); drawHints(); }

  // ---- playing events ----
  function pop(at, cls, html, lift = 60) {
    const el = document.createElement('div'); el.className = 'pop ' + cls; el.innerHTML = html; document.body.append(el);
    const w = el.offsetWidth, x = Math.max(6, Math.min(innerWidth - w - 6, at.x - w / 2)), ad = $('shop').classList.contains('in') && $('ad'); let y = at.y - el.offsetHeight / 2;
    if (ad) { const r = ad.getBoundingClientRect(), more = el.offsetHeight * 0.15 + 4; if (y - lift - more < r.bottom && y + el.offsetHeight + more > r.top) y = r.bottom + lift + more; }   // the ad lies on top of the page, so stay below it
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: `translateY(${-lift * 0.5}px) scale(1.25)`, opacity: 1, offset: 0.18 }, { transform: `translateY(${-lift * 0.7}px) scale(1)`, opacity: 1, offset: 0.7 }, { transform: `translateY(${-lift}px) scale(.8)`, opacity: 0 }], { duration: 1150 / Math.min(1.5, fast), easing: 'ease-out' }).onfinish = () => el.remove();
  }
  // the middle of a group of dice or tiles
  const center = (els) => { const m = els.map(mid); return { x: m.reduce((s, p) => s + p.x, 0) / m.length, y: m.reduce((s, p) => s + p.y, 0) / m.length, w: m[0].w }; };
  async function run(ev) {
    busy = true; since = performance.now(); let chain = 0; $('tip').textContent = '';
    const charmAt = (e) => (e.slot != null && e.slot >= 0 ? $('charms').children[e.slot] : null);
    for (const e of ev) {
      const quick = Math.max(0.65, 1 - Math.max(0, chain - 6) * 0.03);   // long chains speed up a little
      if (def.events[e.t]) await def.events[e.t](e, g);
      else if (e.t === 'cash') { V.pts = 0; V.mult = 1; V.live = false; drawCalc(); $('chips').innerHTML = ''; def.scoring(true); Sfx.cue('land'); await wait(120); }
      else if (e.t === 'pts' || e.t === 'mult' || e.t === 'x') {
        const src = charmAt(e), on = (e.on || []).map(def.el).filter(Boolean), at = on.length ? center(on) : mid(src || $('chips'));
        V.pts = e.pts; V.mult = e.mult; drawCalc(); Sfx.cue(e.t, chain);
        pop({ x: at.x, y: at.y + (on.length ? (e.t === 'pts' ? -6 : -34) : src ? at.w * 0.9 : -20) }, e.t[0], (e.t === 'x' ? '×' : '+') + short(e.v) + (e.label ? `<small>${e.label}</small>` : ''), on.length ? 60 : 24);
        on.forEach((el) => { punch(el, on.length > 6 ? 1.08 : 1.22); if (on.length < 9 && e.t !== 'pts') { const m = mid(el); FX.burst(m.x, m.y, 5, RED, 260); } });
        if (src) { punch(src, 1.35); const m = mid(src); FX.burst(m.x, m.y, 6, e.t === 'pts' ? BLUE : RED, 240); }
        punch($(e.t === 'pts' ? 'ptsBox' : 'multBox'), e.t === 'x' ? 1.4 : 1.14, e.t === 'x' ? 380 : 240);
        if (e.t === 'x') { shake(7); const m = mid($('multBox')); FX.burst(m.x, m.y, 24, RED, 460); } else if (e.t === 'mult' && e.v >= 10) { shake(5); const m = mid($('multBox')); FX.burst(m.x, m.y, 14, RED, 380); }
        chain++; await wait((e.t === 'x' ? 650 : e.label ? 600 : src ? 420 : 260) * quick);
      } else if (e.t === 'grow') { const s = charmAt(e); if (s) punch(s, 1.2); }
      else if (e.t === 'coin') { Sfx.cue('coin'); const s = charmAt(e); if (s) punch(s, 1.3); pop(center((e.on || []).map(def.el)), 'g', e.v > 1 ? `+${e.v} coins` : '+1 coin'); $('coins').textContent = +$('coins').textContent + (e.v || 1); punch($('coins').parentNode); await wait(280); }
      else if (e.t === 'paid') { const s = charmAt(e), m = mid(s); Sfx.cue('coin'); punch(s, 1.35); FX.burst(m.x, m.y, 8, GOLD, 240); pop({ x: m.x, y: m.y + m.w * 0.9 }, 'g', `+${e.v} coin${e.v > 1 ? 's' : ''}`, 24); $('coins').textContent = +$('coins').textContent + e.v; punch($('coins').parentNode); await wait(420); }
      else if (e.t === 'score') await score(e);
      else if (e.t === 'phoenix') { Sfx.cue('saved'); FX.flames($('charms'), 60); big('Reborn!', 'The Phoenix Feather burns up'); await wait(1100); }
      else if (e.t === 'clear') { Sfx.cue('clear'); FX.confetti(); big(g.phase === 'won' ? 'You did it!' : 'Cleared!', ''); g.pay = e.pay; if (!g.mode) records.round = Math.max(records.round, g.round); await wait(1000); }
      else if (e.t === 'over') { Sfx.cue('over'); await wait(500); }
    }
    trackEvents(ev);
    if (g.mode) {   // a challenge keeps its own score and leaves the other records alone
      const m = records.modes = records.modes || {}, w = m[g.mode] = m[g.mode] || { round: 0 }; if (ev.some((e) => e.t === 'clear')) { w.round = Math.max(w.round, g.round); if (g.round >= ROUNDS) w.won = 1; }
    } else {
    records.best = Math.max(records.best, g.stats.best); if (def.track) def.track(ev, records);
    if (g.rule && g.score >= g.target && ev.some((e) => e.t === 'clear')) (records.rules = records.rules || {})[g.rule] = 1;   // beaten by score: a charm that saves the run doesn't count
    if (g.phase === 'won' && !g.counted) records.wins++;
    }
    store.set('records', records);
    const had = g.unlocked || [], news = (g.unlocked = open()).filter((id) => !had.includes(id));
    store.set('run', g.phase === 'over' ? null : g.save());
    news.forEach((id) => track('charm_unlocked', { charm: CHARMS[id].name }));
    if (news.length) { fast = 1; Sfx.cue('one'); FX.confetti(); big(news.length > 1 ? 'New charms!' : 'New charm!', `${news.map((id) => CHARMS[id].name).join(', ')}. Look for ${news.length > 1 ? 'them' : 'it'} in the shop`, 2300); await wait(2100); }
    fast = 1; busy = false;
    if (ev.some((e) => e.t === 'score')) { def.scoring(false); drawAll(); } else drawHints();
    if (g.phase === 'shop') openShop(); else if (g.phase === 'won') won(); else if (g.phase === 'over') over();
  }
  function big(a, b, ms = 1050) { popUp++; syncAd(); setTimeout(() => { popUp--; syncAd(); }, ms / fast); const el = $('big'); el.innerHTML = `<b></b><span></span>`; if (ms > 1050) { el.classList.add('gift'); setTimeout(() => el.classList.remove('gift'), ms); } el.children[0].textContent = a; el.children[1].textContent = b; el.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.2 }, { transform: 'scale(1)', opacity: 1, offset: 0.8 }, { transform: 'scale(1.1)', opacity: 0 }], { duration: ms / fast, fill: 'forwards' }); }
  async function score(e) {
    records.hands++;
    if (!e.v) { V.pts = 0; V.mult = 1; drawCalc(); return; }
    const k = Math.min(1, e.v / g.target), P = $('ptsBox'), M = $('multBox');
    // points and mult wind up, crash together and become the score
    await wait(450);   // a moment to read points × mult
    Sfx.play('wind', k); const w = P.offsetWidth * 0.52;
    anim(P, [{}, { transform: 'translateX(-10px)', offset: 0.5 }, { transform: `translateX(${w}px) scale(.8)` }], 380, { easing: 'ease-in' }); await anim(M, [{}, { transform: 'translateX(10px)', offset: 0.5 }, { transform: `translateX(${-w}px) scale(.8)` }], 380, { easing: 'ease-in' }).finished;
    const c = mid($('calc')); Sfx.cue('slam', k); shake(6 + 16 * k); FX.burst(c.x, c.y, 24 + 70 * k, GOLD, 380 + 420 * k);
    const el = $('big'); el.innerHTML = '<b>0</b><span></span>'; el.getAnimations().forEach((a) => a.cancel());
    const b = el.firstChild, word = el.lastChild, text = short(e.v); b.style.fontSize = `calc(var(--u) * ${Math.min(26, 110 / Math.max(3.4, text.length))})`;
    anim(b, [{ transform: 'scale(.3)' }, { transform: 'scale(1.3)', offset: 0.4 }, { transform: 'scale(1)' }], 420);
    const ms = (450 + 650 * k) / fast, t0 = performance.now(), from = V.score; let lastTick = 0;
    await new Promise((done) => { const step = (t) => { const q = Math.max(0, Math.min(1, (t - t0) / ms)), v = Math.round(e.v * (1 - Math.pow(1 - q, 2.4))); b.textContent = short(v); if (t - lastTick > 48 && q < 1) { lastTick = t; Sfx.play('tick', q); } if (q < 1) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    word.textContent = e.alone ? def.shout : k >= 0.5 ? 'Huge!' : k >= 0.3 ? 'Great!' : e.best && g.stats.hands > 3 ? 'New best!' : '';
    if (word.textContent) { punch(word, 1.4); if (e.alone) { FX.confetti(); shake(16); Sfx.cue('x', 10); } }
    await wait(650 + 450 * k);
    const s = mid($('score')), m = mid(b);
    await anim(b, [{ transform: 'none', opacity: 1 }, { transform: `translate(${s.x - m.x}px,${s.y - m.y}px) scale(.25)`, opacity: 0.6 }], 260, { easing: 'ease-in' }).finished; el.innerHTML = '';
    V.score = from + e.v; V.pts = 0; V.mult = 1; drawScore(); drawCalc(); punch($('score'), 1.35); Sfx.play('coin'); FX.burst(s.x, s.y, 14, GOLD, 260);
    await def.clear(g); await wait(120);
  }
  // one action at a time; tapping while a hand scores speeds it up
  function act(fn) { if (busy || !g || g.phase !== 'play') return; const ev = fn(); if (!ev.length) { Sfx.cue('nope'); return; } run(ev); }
  addEventListener('pointerdown', () => { if (busy && performance.now() - since > 600) fast = 2.2; }, true);   // not from a double tap on Score

  // ---- the banner ad in the shop (dice/app.js talks to the iPhone app). Nothing may ever cover it, so it hides under sheets and big messages ----
  const App = def.app, clip = !!(App && App.clip), CLIP_ROUNDS = 3; let adOn = false, popUp = 0;
  function syncAd() { if (!App) return; const a = $('ad'); if (a && !popUp && $('shop').classList.contains('in') && !$('sheet').classList.contains('in') && !$('cover').classList.contains('in')) App.showAd(a); else App.hideAd(); }
  if (App) {
    App.onSaid = (t) => pop({ x: innerWidth / 2, y: innerHeight * 0.3 }, 'n said', t);
    App.onNudge = () => { const b = $('sheet').querySelector('#nudge'); if (b) b.setAttribute('aria-checked', App.nudge); };
    App.onNoAds = () => {   // bought, restored or refunded, or the price came in: redraw what shows it
      if ($('sheet').classList.contains('in') && $('sheet').querySelector('#noads')) settings(true);
      if (App.adsRemoved && adOn) { adOn = false; if (!busy && g && g.phase === 'shop' && $('shop').classList.contains('in')) openShop(); }
    };
  }

  // ---- shop ----
  const coin = `<span>${Art.ICON.coin}</span>`;
  const small = (i) => g.offers.length > 5 && i > 2;   // the bottom row: no description, a tap shows it with a Buy button
  const offerInfo = (o) => (o.kind === 'charm' ? CHARMS[o.id] : (def.offer && def.offer(o, g)) || TWEAKS[o.id]);
  function offerHtml(o, i) {
    const ch = o.kind === 'charm', own = !ch && def.offer && def.offer(o, g), d = offerInfo(o);
    const art = own ? own.art : ch ? charmArt(o.id) : def.offerArt(o.id);
    return `<button class="offer ${ch ? 'r' + d.rar : ''} ${o.sold ? 'sold' : ''} ${g.coins < o.price ? 'poor' : ''}" data-o="${i}"><div class="art">${art}</div><p><b>${d.name}</b>${small(i) && o.kind !== 'hand' ? '' : d.text}</p><div class="price">${coin}${o.price}</div></button>`;
  }
  function openShop() {
    const el = $('shop'), html = g.offers.map(offerHtml), fresh = !el.classList.contains('in'); if (fresh) adOn = !!App && App.adReady(); drawCharms(); $('coins').textContent = g.coins;
    if (g.pick) {
      const d = TWEAKS[g.pick.id];
      el.innerHTML = `<header><h2>${d.name}</h2><div class="pay">${d.text}</div></header><p style="margin:0;text-align:center">${def.pickText}</p><div class="picks"></div>`;
      g.pick.from.forEach((x) => { const b = document.createElement('button'); b.innerHTML = def.pickHtml(g, x); b.onclick = () => pick(x, b); el.lastChild.append(b); });
    } else {
      el.innerHTML = `<header><h2>Shop</h2>${adOn && App.native ? '<button class="noads" id="noad">Remove ads</button>' : ''}${def.hands ? '<button class="noads" id="lvls">Hand levels</button>' : ''}</header>${adOn ? '<div class="offer adbox"><div class="ad" id="ad"></div></div>' : ''}${html.slice(0, 3).join('')}<div class="${html.length > 5 ? 'three' : 'two'}">${html.slice(3).join('')}</div>${def.own ? `<div class="own">${def.own(g)}</div>` : ''}
        <div class="acts"><button class="btn swap ${g.coins < g.rerollCost ? 'dis' : ''}" id="reroll">Restock <span class="price">${coin}${g.rerollCost}</span></button><button class="btn cash" id="go">Round ${g.round + 1}</button></div>`;
      el.querySelectorAll('[data-o]').forEach((b) => { const i = +b.dataset.o; b.onclick = () => (small(i) ? offerTip(i, b) : buy(i, b)); });
      if ($('noad')) $('noad').onclick = () => { Sfx.cue('click'); track('remove_ads_tap', { from: 'shop' }); App.removeAds(); };
      if ($('lvls')) $('lvls').onclick = handSheet;
      $('reroll').onclick = () => { if (!g.reroll()) { Sfx.cue('nope'); return; } Sfx.cue('click'); Sfx.play('deal'); if (App) { tally().restocks++; track('shop_restock', { round: g.round, price: g.rerollCost - 1, coins: g.coins }); } saveRun(); openShop(); el.querySelectorAll('[data-o]').forEach((b, i) => anim(b, [{ transform: 'rotateX(90deg)' }, { transform: 'none' }], 240, { delay: i * 40, fill: 'backwards' })); };
      $('go').onclick = () => { if (clip && g.round >= CLIP_ROUNDS) { Sfx.cue('one'); el.classList.remove('in'); more(); return; } Sfx.cue('click'); if (App) { const r = tally(); track('shop_leave', { round: g.round, coins: g.coins, bought: g.offers.filter((o) => o.sold).length, passed_on: g.offers.filter((o) => !o.sold && o.kind === 'charm').map((o) => CHARMS[o.id].name), restocks: r.restocks, ad: adOn }); r.restocks = 0; clock(); } g.leaveShop(); saveRun(); el.classList.remove('in'); syncAd(); drawAll(); if (g.rule) { Sfx.cue('saved'); big(RULES[g.rule].name, RULES[g.rule].text, 2400); setTimeout(() => punch($('rule'), 1.08, 420), 2200); } };
    }
    el.classList.add('in'); if (fresh) setTimeout(syncAd, 420); else syncAd();
  }
  const saveRun = () => store.set('run', g.save());
  function buy(i, b) {
    if (!g || g.phase !== 'shop') return;   // a tap while the shop slides away
    const o = g.offers[i], full = o.kind === 'charm' && g.charms.length >= g.slots;
    if (!g.buy(i)) { Sfx.cue('nope'); anim(b, [{ transform: 'none' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 200); if (full && g.coins >= o.price) pop(mid(b), 'n', `Your ${g.slots} slots are full<small>Tap a charm to sell it</small>`, 10); return; }
    if (App) { const d = offerInfo(o); track('shop_buy', { kind: { charm: 'charm', hand: 'hand level', box: 'wheel' }[o.kind] || 'upgrade', item: o.kind === 'hand' ? handName(o.id) : d.name, rarity: o.kind === 'charm' ? ['Common', 'Rare', 'Super rare'][d.rar] : 'None', price: o.price, round: g.round, coins_left: g.coins }); }
    Sfx.cue('buy'); const m = mid(b); FX.burst(m.x, m.y, 22, GOLD, 360);
    if (g.gift && g.gift.box && def.wheel) { const t = def.gift(g.gift, g); delete g.gift; saveRun(); track('wheel_prize', { prize: t.big, round: g.round }); spin(t); return; }
    saveRun(); openShop();
    if (g.gift) { const t = def.gift(g.gift, g); delete g.gift; saveRun(); if (t.big) { Sfx.cue('one'); FX.confetti(); big(t.big, t.sub, 2300); } else pop(m, 'm', t.sub); }
    if (o.kind === 'charm') { const c = $('charms').children[g.charms.length - 1]; punch(c, 1.6, 420); const q = mid(c); FX.burst(q.x, q.y, 14, GOLD, 260); }
  }
  // the lucky wheel: the prize is already drawn and saved, the wheel just turns to it. t = { wheel: its slice, big, sub }
  async function spin(t) {
    busy = true; since = performance.now(); fast = 1; popUp++; syncAd();
    const el = $('wheel'), step = 360 / def.slices; el.innerHTML = `<div class="spin"><i></i><div>${def.wheel()}</div></div><b></b><span></span><button class="btn cash" disabled>Continue</button>`; el.classList.add('in');
    const disc = el.querySelector('.spin div'), end = 360 * (calm ? 1 : 6) - t.wheel * step + rand(-0.36, 0.36) * step; let q = 0, last = performance.now(), n = 0;
    await new Promise((done) => { const f = (now) => {
      q = Math.min(1, q + Math.min(50, now - last) / (calm ? 900 : 4200) * fast); last = now; const a = end * (1 - Math.pow(1 - q, 3)); disc.style.transform = `rotate(${a}deg)`;
      const k = Math.floor(a / step + 0.5); if (k !== n) { n = k; Sfx.play('tick', q); } if (q < 1) requestAnimationFrame(f); else done();
    }; requestAnimationFrame(f); });
    fast = 1; el.children[1].textContent = t.big; el.children[2].innerHTML = t.sub; el.classList.add('won'); Sfx.cue('one'); FX.confetti(); punch(el.children[1], 1.3, 420);
    const go = el.querySelector('button'); go.disabled = false; go.focus({ preventScroll: true }); await new Promise((done) => { go.onclick = done; });   // stays until Continue is pressed
    Sfx.cue('click'); el.className = ''; fast = 1; busy = false; popUp--; openShop();
  }
  function pick(x, b) {
    if (busy) return; busy = true; const what = g.pick.id, m = mid(b); g.applyPick(x); saveRun(); Sfx.cue(what === 'pluck' ? 'snip' : 'buy');
    b.innerHTML = def.pickHtml(g, x); FX.burst(m.x, m.y, 30, GOLD, 380); punch(b, 1.4, 450);
    setTimeout(() => { busy = false; openShop(); }, 650);
  }

  // ---- sheets ----
  function sheet(html) { const s = $('sheet'), name = (/<h2>(.*?)<\/h2>/.exec(html) || [])[1]; if (name && !(s.classList.contains('in') && s.innerHTML.includes(`<h2>${name}</h2>`))) track('screen', { name }); s.innerHTML = `<div class="panel">${html}</div>`; s.classList.add('in'); syncAd(); s.onclick = (e) => { if (e.target === s) closeSheet(); }; s.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { Sfx.cue('click'); closeSheet(); }; }); return s; }
  if (def.music) Sfx.music();
  // pull a sheet down to close it (only once it is scrolled to its top, so long lists still scroll)
  { const s = $('sheet'); let y0 = null, dy = 0, t0 = 0, el = null;
    s.addEventListener('touchstart', (e) => { el = s.firstElementChild; dy = 0; y0 = e.touches.length === 1 && el && el.contains(e.target) && e.target.type !== 'range' ? e.touches[0].clientY : null; t0 = performance.now(); }, { passive: true });
    s.addEventListener('touchmove', (e) => {
      if (y0 == null) return; const y = e.touches[0].clientY;
      if (!dy && (el.scrollTop > 0 || y <= y0)) { y0 = el.scrollTop > 0 ? y : y0; if (y < y0 - 6) y0 = el.scrollTop > 0 ? y : null; t0 = performance.now(); return; }
      if (!dy && y - y0 < 6) return;
      dy = Math.max(0.1, y - y0); if (e.cancelable) e.preventDefault(); el.style.transform = `translateY(${dy}px)`;
    }, { passive: false });
    const end = (e) => {
      if (y0 == null || !dy) { y0 = null; return; } const p = el, d = dy, quick = d > 30 && d / (performance.now() - t0) > 0.6; y0 = null; dy = 0; p.style.transform = '';
      if (e.type === 'touchend' && (d > Math.min(130, p.offsetHeight * 0.3) || quick)) { Sfx.cue('click'); anim(p, [{ transform: `translateY(${d}px)` }, { transform: 'translateY(105%)' }], 180, { easing: 'ease-in', fill: 'forwards' }).finished.then(() => { if (s.firstElementChild === p) closeSheet(); }); }
      else anim(p, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], 220);
    };
    s.addEventListener('touchend', end); s.addEventListener('touchcancel', end); }
  const closeSheet = () => { $('sheet').classList.remove('in'); syncAd(); };
  // tap a charm: a tooltip under it says what it does, what it gives right now and what it sells for
  let tipAt = null;
  function closeTip() { if (tipAt == null) return; tipAt = null; const t = $('ctip'); t.className = ''; t.innerHTML = ''; popUp--; syncAd(); }
  // opens it at a card: below, or above if the card is low on the screen. Tapping the same card again closes it
  function openTip(key, card, html) {
    const again = tipAt === key; closeTip(); Sfx.cue('click'); if (again) return false;
    const t = $('ctip'), b = card.getBoundingClientRect(), up = b.y > innerHeight / 2; tipAt = key; popUp++; syncAd();   // the ad would lie on top of it
    t.innerHTML = html + '<i></i>'; t.className = up ? 'in up' : 'in';
    const x = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, b.x + b.width / 2 - t.offsetWidth / 2)); t.style.left = x + 'px'; t.style.top = (up ? b.y - t.offsetHeight - 14 : b.bottom + 10) + 'px'; t.lastChild.style.left = b.x + b.width / 2 - x + 'px';
    anim(t, [{ transform: 'translateY(-6px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 140); return true;
  }
  function offerTip(i, b) {
    const o = g.offers[i], d = offerInfo(o);
    if (openTip('offer' + i, b, `<b>${d.name}</b><p>${o.kind === 'hand' ? `${d.text} each time you score it` : d.text}</p><button class="btn cash${g.coins < o.price ? ' dis' : ''}" id="tbuy">Buy for ${o.price} coins</button>`)) $('tbuy').onclick = () => { closeTip(); buy(i, b); };
  }
  function charmInfo(i) {
    const c = g.charms[i], d = CHARMS[c.id];
    if (!openTip(i, $('charms').children[i], `<b>${d.name}</b><p>${d.text}</p>${d.now ? `<em>Now ${d.now(c.n, g)}</em>` : ''}<button class="btn" id="sell">Sell for ${g.sellPrice(i)} coins</button>`)) return;
    $('sell').onclick = () => { closeTip(); track('charm_sell', { charm: d.name, round: g.round }); g.sell(i); Sfx.cue('coin'); saveRun(); drawCharms(); $('coins').textContent = g.coins; if (g.phase === 'shop') openShop(); else { def.draw(g); drawHints(); } };
  }
  addEventListener('pointerdown', (e) => { if (tipAt != null && !(e.target.closest && e.target.closest('#ctip, #charms button, .three .offer'))) closeTip(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTip(); });
  function settings(quiet) {
    if (quiet !== true) Sfx.cue('click'); const s = sheet(`<h2>Settings</h2><label class="row">${def.music ? 'Effects' : 'Sound'}<input id="vol" type="range" min="0" max="100" value="${Math.round(Sfx.settings.volume * 100)}"></label>${def.music ? `<label class="row">Music<input id="mus" type="range" min="0" max="100" value="${Math.round(Sfx.settings.music * 100)}"></label>` : ''}<div class="row">Vibration<button class="sw" id="vib" role="switch" aria-label="Vibration" aria-checked="${Sfx.settings.haptics}"></button></div>${App && App.native && !App.clip ? `<div class="row">Weekly reminder<button class="sw" id="nudge" role="switch" aria-label="Weekly reminder" aria-checked="${App.nudge}"></button></div>` : ''}<div class="pair"><button class="btn" id="how">How to play</button>${def.notes ? '<button class="btn" id="news">What’s new</button>' : ''}</div>${App && App.native ? (App.adsRemoved ? '<p class="ver">Ads removed. Thank you!</p>' : `<div class="pair"><button class="btn" id="noads">Remove ads</button><button class="btn" id="restore">Restore purchase</button></div>`) : ''}${App && App.choices && !App.adsRemoved ? '<button class="btn" id="adc">Ad privacy choices</button>' : ''}${App && App.canRate ? `<button class="btn" id="rate">Rate ${def.name}</button>` : ''}${g && !$('cover').classList.contains('in') ? '<button class="btn" id="quit">Give up this run</button>' : ''}<button class="btn cash" data-x>Done</button>${def.notes ? `<p class="ver">Version ${def.notes[0].v}</p>` : ''}`);
    if (def.notes) s.querySelector('#news').onclick = () => { Sfx.cue('click'); news(); }; const rate = s.querySelector('#rate'); if (rate) rate.onclick = () => { Sfx.cue('click'); track('rate_tap'); App.rate(); };
    const ac = s.querySelector('#adc'); if (ac) ac.onclick = () => { Sfx.cue('click'); App.adChoices(); };
    if (s.querySelector('#noads')) { s.querySelector('#noads').onclick = () => { Sfx.cue('click'); track('remove_ads_tap', { from: 'settings' }); App.removeAds(); }; s.querySelector('#restore').onclick = () => { Sfx.cue('click'); App.restore(); }; }
    s.querySelector('#vol').oninput = (e) => { Sfx.settings.volume = e.target.value / 100; Sfx.level(); }; s.querySelector('#vol').onchange = () => { Sfx.save(); Sfx.play('mult', 5); track('setting', { name: 'effects', value: String(Math.round(Sfx.settings.volume * 100)) }); };
    if (def.music) { const m = s.querySelector('#mus'); m.oninput = () => { Sfx.settings.music = m.value / 100; Sfx.level(); }; m.onchange = () => { Sfx.save(); track('setting', { name: 'music', value: String(Math.round(Sfx.settings.music * 100)) }); }; }
    s.querySelector('#vib').onclick = (e) => { Sfx.settings.haptics = !Sfx.settings.haptics; Sfx.save(); track('setting', { name: 'vibration', value: Sfx.settings.haptics ? 'on' : 'off' }); e.target.setAttribute('aria-checked', Sfx.settings.haptics); Sfx.cue('land'); };
    const nu = s.querySelector('#nudge'); if (nu) nu.onclick = () => { Sfx.cue('click'); track('setting', { name: 'reminder', value: App.nudge ? 'off' : 'on' }); App.setNudge(!App.nudge); };
    s.querySelector('#how').onclick = () => { Sfx.cue('click'); how(); };
    const q = s.querySelector('#quit'); if (q) q.onclick = () => { if (!q.dataset.sure) { q.dataset.sure = 1; q.textContent = 'Really give up? Tap again'; Sfx.cue('nope'); return; } endRun(); };
  }
  function endRun() { closeSheet(); g.quit = true; $('shop').classList.remove('in'); g.phase = 'over'; store.set('run', null); over(); }
  function news(list = def.notes, done = 'Done') { sheet(`<h2>What’s new</h2>${list.map((n) => `<div class="patch"><h3>${n.v}<small>${n.date}</small></h3><ul>${n.notes.map((t) => `<li>${t}</li>`).join('')}</ul></div>`).join('')}<button class="btn cash stick" data-x>${done}</button>`); }
  // the first launch after an update: everything since the version played last. A new player sees nothing
  function updated() {
    if (!def.notes || clip) return; const now = def.notes[0].v, seen = store.get('seen'); if (seen === now) return;
    const old = seen || store.get('records') || store.get('run') || store.get('taught'); store.set('seen', now); if (!old) return;
    const i = def.notes.findIndex((n) => n.v === seen); news(def.notes.slice(0, i > 0 ? i : 1), 'Continue');   // before 1.13.0 nobody kept track: just the newest
  }
  // asks for an App Store review once ever, on the first win. It only counts as asked if the win screen is still up by then
  function askReview() { if (!App || !App.native || store.get('asked')) return; setTimeout(() => { if (!$('cover').classList.contains('in') || !g || g.phase !== 'won') return; store.set('asked', def.notes[0].v); track('review_asked'); App.review(); }, 1600); }
  function how() { if (def.howAll) { sheet(`<h2>How to play</h2>${def.howAll()}<h2>Die upgrades</h2>${tweakList()}<button class="btn cash stick" data-x>Got it</button>`); return; } sheet(`<h2>How to play</h2>${def.how}<p><b>Beat the target</b> before you run out of ${hand}s, then spend your coins on charms and upgrades. Every third round has a house rule. Clear round ${ROUNDS} to win.</p><button class="btn cash" data-x>Got it</button>`); }

  // every charm, upgrade and house rule in the game
  function all() {
    const shut = (id) => CHARMS[id].locked && !did(GOALS.find((a) => a.charm === id)) && GOALS.find((a) => a.charm === id).text;
    const item = (art, d, lock) => `<div class="item${lock ? ' shut' : ''}">${art}<p><b>${d.name}</b>${d.text}${lock ? `<em>Locked: ${lock.toLowerCase()}</em>` : ''}</p></div>`, cost = (n) => `<span class="price">${coin}${n}</span>`;
    const charms = ['Common', 'Rare', 'Super rare'].map((n, r) => `<h3>${n} charms ${cost(RunKit.PRICE[r])}</h3>` + Object.keys(CHARMS).filter((id) => CHARMS[id].rar === r).sort((a, b) => CHARMS[a].name.localeCompare(CHARMS[b].name)).map((id) => item(`<span class="charm r${r}">${charmArt(id)}</span>`, CHARMS[id], shut(id))).join('')).join('');
    sheet(`<h2>Charms</h2><p>You can hold ${MAX_CHARMS} at a time.</p>${charms}<h3>Upgrades</h3>${tweakList()}${def.more ? def.more() : ''}<h3>House rules, every third round</h3>${Object.keys(RULES).map((k) => { const won = (records.rules || {})[k]; return `<div class="rulerow${won ? ' won' : ''}">${item('', RULES[k])}<i role="img" aria-label="${won ? 'Beaten' : 'Not beaten yet'}">${won ? '✓' : ''}</i></div>`; }).join('')}<button class="btn cash stick" data-x>Done</button>`).firstChild.classList.add('list');
  }

  // achievements (rules.GOALS), each of which unlocks a charm
  const GOALS = def.rules.GOALS || [], did = (a) => a.at(records) >= a.of, open = () => GOALS.filter(did).map((a) => a.charm);
  function goals() {
    const box = (v, t) => `<div><b>${v}</b>${t}</div>`;
    const item = (a) => { const done = did(a), d = CHARMS[a.charm]; return `<div class="goalrow${done ? ' done' : ''}"><span class="charm r${d.rar}">${charmArt(a.charm)}</span><p><b>${a.name}</b>${a.text}<em>${done ? 'Unlocked' : 'Unlocks'} ${d.name}</em></p><span class="far">${done ? '✓' : a.of > 1 ? `${short(a.at(records))}/${short(a.of)}` : ''}</span></div>`; };
    sheet(`<h2>Achievements</h2><div class="stats">${box(records.round, 'best round')}${box(short(records.best), `best ${hand}`)}${box(records.wins, 'wins')}${box(short(records.hands), `${hand}s`)}</div>${GOALS.length ? `<p>${GOALS.filter(did).length} of ${GOALS.length} done. Each one adds a new charm to the shop.</p>` : ''}${GOALS.map(item).join('')}<button class="btn cash stick" data-x>Done</button>`).firstChild.classList.add('list');
  }

  // ---- title and results ----
  function cover(html, dark) { const c = $('cover'); c.innerHTML = html; c.className = 'in' + (dark ? ' dark' : ''); c.insertAdjacentHTML('beforeend', `<button class="btn gear" id="opts" aria-label="Settings">${Art.ICON.gear}</button>`); c.lastChild.onclick = settings; [...c.children].forEach((e, i) => { e.style.animationDelay = i * 0.07 + 's'; }); return c; }
  function start(saved, mode) {
    try { g = new Game(saved || null, null, mode); } catch (e) { g = new Game(null); }
    if (App) {
      const old = store.get('run'); if (!saved && old && old.round && old.phase !== 'over' && old.charms) track('run_end', Object.assign({ result: 'replaced' }, runFacts(new Game(old))));
      seen = Date.now(); if (saved) track('run_continue', { round: g.round, mode: modeName(g) }); else { records.runs = (records.runs || 0) + 1; store.set('records', records); track('run_start', { mode: modeName(g), run_number: records.runs, best_round: records.round, wins: records.wins }); }
    }
    g.unlocked = open();
    $('cover').className = ''; $('app').classList.remove('off'); $('shop').classList.remove('in'); syncAd(); saveRun(); drawAll();
    if (g.phase === 'shop') openShop(); else if (g.phase === 'won') won(); else if (mode && !saved) big(g.M.name, g.M.text, 2600);
    if (!saved && !mode && !store.get('taught')) { store.set('taught', 1); how(); }   // the first time Play is pressed
  }
  // the challenges. Starting one replaces the run in progress, so that asks twice
  const MODES = def.rules.MODES;
  function challenges() {
    const done = records.modes || {}, ids = Object.keys(MODES), old = store.get('run'), going = old && old.round && old.phase !== 'over';
    const s = sheet(`<h2>Challenges</h2>${ids.map((k) => { const d = done[k] || {}; return `<button class="rulerow mode${d.won ? ' won' : ''}" data-m="${k}"><p><b>${MODES[k].name}</b><span>${MODES[k].text}</span>${d.round ? `<em>Best: round ${d.round}</em>` : ''}</p><i role="img" aria-label="${d.won ? 'Beaten' : 'Not beaten yet'}">${d.won ? '✓' : ''}</i></button>`; }).join('')}<button class="btn cash stick" data-x>Done</button>`); s.firstChild.classList.add('list');
    s.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => {
      if (going && !b.dataset.sure) { s.querySelectorAll('[data-m]').forEach((o) => { delete o.dataset.sure; o.querySelector('span').textContent = MODES[o.dataset.m].text; }); b.dataset.sure = 1; b.querySelector('span').textContent = 'This ends your current run. Tap again to start'; Sfx.cue('nope'); return; }
      closeSheet(); Sfx.cue('buy'); start(null, b.dataset.m);
    }; });
  }
  function title() {
    const saved = store.get('run'), ok = saved && saved.round && saved.phase !== 'over'; $('app').classList.add('off');
    const ch = def.floaters.map(([id, x, y], i) => `<span class="ch" style="left:calc(var(--u)*${x});top:calc(var(--u)*${y});animation-delay:${-i * 0.8}s">${charmArt(id)}</span>`).join('');
    const c = cover(`<div class="fan">${def.fan}${ch}</div><h1>${def.name}</h1><p>${def.tagline}</p>${ok ? `<button class="btn cash" id="cont">Continue round ${saved.round}</button>${MODES && !clip ? '<div class="pair">' : ''}<button class="btn alt" id="new">New run</button>${MODES && !clip ? '<button class="btn alt" id="modes">Challenges</button></div>' : ''}` : `<button class="btn cash" id="new">Play</button>${MODES && !clip ? '<button class="btn alt" id="modes">Challenges</button>' : ''}`}${clip ? GET : '<div class="pair"><button class="btn alt" id="all">Charms</button><button class="btn alt" id="goals">Achievements</button></div>'}`);
    if (clip) c.querySelector('#get').onclick = getApp;
    if (MODES && !clip) c.querySelector('#modes').onclick = () => { Sfx.cue('click'); challenges(); };
    if (ok) c.querySelector('#cont').onclick = () => { Sfx.cue('buy'); start(saved); };
    c.querySelector('#new').onclick = () => { Sfx.cue('buy'); start(); }; if (!clip) c.querySelector('#all').onclick = () => { Sfx.cue('click'); all(); }; if (!clip) c.querySelector('#goals').onclick = () => { Sfx.cue('click'); goals(); };
  }
  const stats = () => (def.recap && def.recap(g, short)) || `<div class="stats"><div><b>${g.round}</b>round</div><div><b>${short(g.stats.best)}</b>best ${hand}</div><div><b>${g.stats.a}</b>${def.stats[0]}</div><div><b>${g.stats.b}</b>${def.stats[1]}</div></div>`;
  // the App Clip stops after a few rounds and points to the full game
  const GET = `<button class="btn alt" id="get">Get the full game</button>`, getApp = () => { Sfx.cue('click'); App.getApp(); };
  function more() {
    syncAd(); const c = cover(`<h1>Nice run!</h1><p>That was the taster. The full game has ${ROUNDS} rounds, challenges and more charms to unlock.</p>${stats()}<button class="btn cash" id="get">Get the full game</button><button class="btn alt" id="new">Play again</button>`, true);
    c.querySelector('#get').onclick = getApp; c.querySelector('#new').onclick = () => { Sfx.cue('buy'); start(); }; App.getApp();
  }
  function won() {
    if (!g.counted) { g.counted = true; saveRun(); track('run_won', runFacts()); askReview(); } FX.confetti();
    const c = cover(`<h1>You win!</h1><p>${g.mode ? `${g.M.name} beaten!` : `All ${ROUNDS} rounds cleared.`} How far can you go?</p>${stats()}<button class="btn cash" id="on">Keep going</button><button class="btn alt" id="new">New run</button>`, true);
    c.querySelector('#on').onclick = () => { Sfx.cue('buy'); g.phase = 'shop'; saveRun(); c.className = ''; openShop(); }; c.querySelector('#new').onclick = () => { Sfx.cue('buy'); start(); };
  }
  function over() {
    syncAd(); const mode = g.mode; if (App) { clock(); track('run_end', Object.assign({ result: g.quit ? 'gave up' : g.counted ? 'won, then lost' : 'lost', percent_of_target: Math.round(100 * g.score / g.target) }, runFacts())); }
    const c = cover(`<h1>Run over</h1><p>${g.score >= g.target * 0.9 && g.score < g.target ? 'So close! ' : ''}${g.mode ? `In ${g.M.name}, you` : 'You'} scored ${short(g.score)} of ${short(g.target)} in round ${g.round}.</p>${stats()}<button class="btn cash" id="new">Play again</button><button class="btn alt" id="home">Main menu</button>`, true);
    c.querySelector('#new').onclick = () => { Sfx.cue('buy'); start(null, mode); }; c.querySelector('#home').onclick = () => { Sfx.cue('click'); g = null; V.mult = 1; heat(); title(); };
  }

  $('coinIco').innerHTML = Art.ICON.coin; $('gear').innerHTML = Art.ICON.gear;
  // every die upgrade and what it does, by name
  const tweakList = () => (def.tweakNote ? `<p>${def.tweakNote}</p>` : '') + Object.keys(TWEAKS).sort((a, b) => (TWEAKS[a].name < TWEAKS[b].name ? -1 : 1)).map((id) => `<div class="item"><span class="art">${def.offerArt(id)}</span><p><b>${TWEAKS[id].name}</b>${TWEAKS[id].text}</p></div>`).join('');
  function handSheet() { if (busy || !g) return; Sfx.cue('click'); sheet(`<h2>Hands</h2>${def.hands()}<h3>Die upgrades</h3>${tweakList()}<button class="btn cash stick" data-x>Got it</button>`).firstChild.classList.add('list'); }
  if (def.hands) $('chips').onclick = () => { if (g && g.phase === 'play') handSheet(); };
  // every round and the score it takes. Past the last one the list moves along with the run
  function targets() {
    const now = g.phase === 'play' ? g.round : g.round + 1, from = now <= ROUNDS ? 1 : now - 2;
    return `<div class="goals">${Array.from({ length: ROUNDS }, (_, i) => { const r = from + i, live = r === g.round && g.phase === 'play', v = live ? g.target : r === now && g.cheap ? g.cheap : g.goal(r), was = live ? g.full : r === now && g.cheap ? g.goal(r) : 0;
      return `<div class="${r < now ? 'past' : r === now ? 'now' : ''}"><small>Round ${r}</small>${was ? `<s>${short(was)}</s>` : ''}<b>${short(v)}</b></div>`; }).join('')}</div>`;
  }
  // tap the round for the targets, and to restart the run or end it. The popup is the check, so one more tap does it
  $('round').onclick = () => {
    if (busy || !g) return; Sfx.cue('click');
    const s = sheet(`<h2>Rounds</h2>${targets()}<button class="btn cash" data-x>Keep playing</button><div class="pair"><button class="btn" id="again">Restart run</button><button class="btn" id="end">End run</button></div>`);
    s.querySelector('#again').onclick = () => { const mode = g.mode; closeSheet(); Sfx.cue('buy'); start(null, mode); };
    s.querySelector('#end').onclick = () => { Sfx.cue('click'); endRun(); };
  };
  // tap your coins to see what the last round paid
  $('purse').onclick = () => {
    if (busy || !g) return; Sfx.cue('click'); const pay = g.pay || [], line = (a, n) => `<div class="row">${a}<span class="price">${coin}${n}</span></div>`;
    sheet(`<h2>Coins</h2>${pay.length ? `${pay.map((p) => line(p[0], '+' + p[1])).join('')}` : `<p>Clear a round to earn coins. Each ${hand} left over pays 1 more.</p>`}${line('<b>You have</b>', g.coins)}<button class="btn cash" data-x>Got it</button>`);
  };
  $('gear').onclick = () => { if (!busy) settings(); };
  $('swap').onclick = () => { if (!busy) def.side(g); }; $('cash').onclick = () => { if (!busy) def.main(g); };
  addEventListener('resize', () => { if (g && !busy) def.draw(g); });
  const kit = { $, anim, wait, punch, mid, rand, shake, pop, FX, GOLD, calm, act, drawHints, get fast() { return fast; }, get g() { return g; }, get busy() { return busy; }, drawAll, openShop, start, save: () => saveRun() };
  setTimeout(() => { title(); updated(); }, 0); window.KitDebug = kit;
  return kit;
};
