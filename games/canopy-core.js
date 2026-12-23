// Canopy Dash rules: the runner's physics and the level builder. No drawing here, so node can
// build every level and play it with a bot to prove it can be beaten.
// World units are pixels at a 40px tile; y grows downward and the first ground sits at y = 0.
(function (root) {
  'use strict';
  const T = 40;
  const PW = 26, PH = 34;                    // the runner's box (x is its center, y its feet)
  const RUN = 300, JV = 760, G = 2800, G_HOLD = 1500, HOLD_MAX = 0.25, CUT = 300;
  const GLIDE = 105, CLIMB = 330, DASH_V = 560, DASH_T = 0.3, DASH_CD = 0.45;
  const COYOTE = 0.09, BUFFER = 0.12, SPRING = 1180, STOMP = 600, KILL_Y = 520;
  const WORLDS = [
    { name: 'Sunleaf Grove', ability: 1, speed: 300, sky: ['#7fd0ff', '#dff6ff'], hill: '#8fd37a', ground: '#6a4a2a', grass: '#5ec04a', tip: 'Tap to jump. Hold for a higher jump.' },
    { name: 'Windy Peaks', ability: 2, speed: 300, sky: ['#ffb38a', '#ffe8c8'], hill: '#c9a27a', ground: '#7a5a44', grass: '#9fcf6a', tip: 'New: keep holding while you fall to glide under your leaf. Wind lifts you up.' },
    { name: 'Sap Falls', ability: 3, speed: 310, sky: ['#5ab0a8', '#c8f0d8'], hill: '#4a9a7a', ground: '#4a3a2a', grass: '#3fb07a', tip: 'New: run into a mossy wall to run straight up it. Tap on a wall to leap higher.' },
    { name: 'Thornlight', ability: 4, speed: 320, sky: ['#2a2450', '#6a4a8a'], hill: '#3a3a6a', ground: '#3a2a3a', grass: '#8a6ad0', tip: 'New: tap the right side of the screen to dash. Dashing smashes crates and critters.' },
  ];
  const PER_WORLD = 6;
  const LEVELS = WORLDS.length * PER_WORLD;
  function seeded(s) { let a = s >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const mixv = (a, b, k) => a + (b - a) * k;

  // ---------------------------------------------------------------- physics
  function newPlayer(L) {
    return { x: L.startX, y: 0, vx: L.speed, vy: 0, ground: true, coyote: 0, buf: 0, hold: false, holdT: 0, jumping: false, glide: false, climb: false,
      dashT: 0, dashCd: 0, t: 0, dead: null, won: false, gone: new Set(), got: new Set(), seeds: new Set(), face: 0 };
  }
  const overlap = (ax, ay, aw, ah, b) => ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;
  function enemyPos(e, t) {
    if (e.kind === 'beetle') return { x: e.x + Math.sin(t * e.sp + e.ph) * e.range, y: e.y, w: 30, h: 22 };
    return { x: e.x, y: e.y + Math.sin(t * 2.4 + e.ph) * e.range, w: 30, h: 22 };   // bat
  }
  // in: { hold, press, dash } where press and dash are one-frame taps
  function step(L, P, inp, dt) {
    if (P.dead || P.won) return;
    P.t += dt;
    const A = L.ability;
    P.hold = !!inp.hold;
    if (inp.press) P.buf = BUFFER;
    if (inp.dash && A >= 4 && P.dashCd <= 0) { P.dashT = DASH_T; P.dashCd = DASH_CD; P.climb = false; }
    P.buf = Math.max(0, P.buf - dt); P.coyote = Math.max(0, P.coyote - dt); P.dashCd = Math.max(0, P.dashCd - dt);
    // jump: from the ground, just after leaving it, or off a wall
    if (P.buf > 0 && (P.ground || P.coyote > 0 || P.climb)) {
      // off a wall, you kick out from it for a moment, then grab it again higher up
      if (P.climb) { P.climb = false; P.offWall = 0.35; P.x -= 22; P.vy = -JV * 1.2; P.jumping = false; }
      else { P.vy = -JV; P.jumping = true; }
      P.ground = false; P.coyote = 0; P.buf = 0; P.holdT = 0;
    }
    P.offWall = Math.max(0, (P.offWall || 0) - dt);
    if (P.dashT > 0) { P.dashT -= dt; P.vx = DASH_V; P.vy = Math.min(P.vy, 0) * 0.5; }
    else P.vx = P.offWall > 0 ? 0 : L.speed;
    // gravity, the variable jump height, gliding and wind
    if (P.climb) { P.vy = P.vy < -CLIMB ? P.vy + G * dt : -CLIMB; }
    else if (P.dashT <= 0) {
      let g = G;
      if (P.jumping && P.hold && P.vy < 0 && P.holdT < HOLD_MAX) { g = G_HOLD; P.holdT += dt; }
      if (P.jumping && !P.hold && P.vy < -CUT) P.vy = -CUT;
      P.vy += g * dt;
      if (P.vy >= 0) P.jumping = false;
      P.glide = A >= 2 && P.hold && P.vy > 0 && !P.ground;
      if (P.glide) P.vy = Math.min(P.vy, GLIDE);
      if (A >= 2 && P.hold && !P.ground) for (const d of L.drafts) if (overlap(P.x - PW / 2, P.y - PH, PW, PH, d)) { P.vy = Math.max(P.vy - 3400 * dt, -400); P.glide = true; }
    }
    // move across, meeting walls
    const half = PW / 2;
    let nx = P.x + P.vx * dt, onWall = false;
    for (const s of L.solids) {
      if (P.gone.has(s.id)) continue;
      if (!overlap(nx - half, P.y - PH + 0.5, PW, PH - 1, s)) continue;
      if (s.kind === 'crate' && P.dashT > 0) { P.gone.add(s.id); continue; }
      if (nx > P.x && P.x + half <= s.x + 0.5) {
        nx = s.x - half;
        if (s.kind === 'wall' && A >= 3) onWall = true;
      }
    }
    P.x = nx;
    if (onWall && !P.climb) { P.climb = true; P.ground = false; P.jumping = false; if (P.vy > -CLIMB) P.vy = -CLIMB; }
    if (P.climb && !onWall) {
      // still touching the wall? (we may not have moved into it this frame)
      const touching = L.solids.some((s) => s.kind === 'wall' && !P.gone.has(s.id) && overlap(P.x - half + 1, P.y - PH + 2, PW, PH - 4, s));
      if (!touching) { P.climb = false; P.vy = Math.min(P.vy, -380); }
    }
    // move up or down, landing on tops and bumping heads
    let ny = P.y + P.vy * dt, landed = null, bumped = false;
    const wasGround = P.ground;
    P.ground = false;
    for (const s of L.solids) {
      if (P.gone.has(s.id)) continue;
      if (P.x + half <= s.x + 0.5 || P.x - half >= s.x + s.w - 0.5) continue;
      if (P.vy >= 0 && P.y <= s.y + 0.5 && ny >= s.y) { if (!landed || s.y < landed.y) landed = s; }
      else if (P.vy < 0 && !P.climb && P.y - PH >= s.y + s.h - 0.5 && ny - PH < s.y + s.h) { bumped = true; ny = s.y + s.h + PH; }
    }
    if (landed) { P.y = landed.y; P.vy = 0; P.ground = true; P.jumping = false; P.climb = false; P.glide = false; }
    else { P.y = ny; if (bumped) P.vy = 0; if (wasGround && P.vy >= 0) P.coyote = COYOTE; }
    // springs
    for (const s of L.springs) if (P.vy >= 0 && P.x + half > s.x && P.x - half < s.x + s.w && P.y >= s.y - 4 && P.y <= s.y + 12 && !P.ground) { P.vy = -SPRING; P.y = s.y - 1; P.jumping = false; P.springT = P.t; }
    for (const s of L.springs) if (P.ground && P.x + half > s.x && P.x - half < s.x + s.w && Math.abs(P.y - s.y) < 2) { P.vy = -SPRING; P.ground = false; P.jumping = false; P.springT = P.t; }
    // thorns
    const bx = P.x - half + 4, by = P.y - PH + 5, bw = PW - 8, bh = PH - 9;
    for (const h of L.hazards) if (overlap(bx, by, bw, bh, h)) { P.dead = 'thorns'; return; }
    // critters: land on them, dash through them, or get bumped
    for (const e of L.enemies) {
      if (P.gone.has(e.id)) continue;
      const q = enemyPos(e, P.t);
      if (!overlap(P.x - half + 2, P.y - PH + 2, PW - 4, PH - 2, q)) continue;
      if (P.dashT > 0) { P.gone.add(e.id); continue; }
      if (P.vy > 0 && P.y - q.y < 16) { P.gone.add(e.id); P.vy = P.hold ? -JV * 0.95 : -STOMP; P.jumping = P.hold; P.holdT = HOLD_MAX; P.stompT = P.t; continue; }
      P.dead = e.kind; return;
    }
    if (P.y > KILL_Y + L.floorY) { P.dead = 'fall'; return; }
    // berries and seeds
    const cx = P.x, cy = P.y - PH / 2;
    for (let i = 0; i < L.berries.length; i++) { if (P.got.has(i)) continue; const b = L.berries[i]; if (Math.abs(b.x - cx) < 26 && Math.abs(b.y - cy) < 30) P.got.add(i); }
    for (let i = 0; i < L.seeds.length; i++) { if (P.seeds.has(i)) continue; const b = L.seeds[i]; if (Math.abs(b.x - cx) < 30 && Math.abs(b.y - cy) < 34) P.seeds.add(i); }
    if (P.x >= L.endX) P.won = true;
  }

  // ---------------------------------------------------------------- building levels
  // Each piece adds terrain from x and says how to beat it: acts are { x, hold } (press when the
  // runner reaches x, hold for `hold` seconds), { y, hold } (press while climbing past y) or { x, dash }.
  // Every piece ends on flat ground so the next one starts from a clean run.
  function builder(L, r) {
    let id = 0;
    const B = {
      ground(x, w, y) { L.solids.push({ id: ++id, x, y, w, h: 1200, kind: 'ground' }); },
      plat(x, y, w) { L.solids.push({ id: ++id, x, y, w, h: 18, kind: 'plat' }); },
      wall(x, y, w, h) { L.solids.push({ id: ++id, x, y, w, h, kind: 'wall' }); },
      crate(x, y) { L.solids.push({ id: ++id, x, y, w: T, h: T, kind: 'crate' }); },
      thorn(x, y, w, h = 14, dir = 'up') { L.hazards.push({ x, y, w, h, dir }); },
      enemy(kind, x, y, range, sp) { L.enemies.push({ id: ++id, kind, x, y, range, sp, ph: r() * 6 }); },
      spring(x, y) { L.springs.push({ x, y, w: T }); },
      draft(x, y, w, h) { L.drafts.push({ x, y, w, h }); },
    };
    return B;
  }
  const RUNUP = 3 * T;
  const PIECES = {
    flat: { a: 1, make(B, x, gy, d, r) { const w = (3 + Math.floor(r() * 3)) * T; B.ground(x, w, gy); return { x: x + w, gy, acts: [] }; } },
    gap: { a: 1, make(B, x, gy, d, r) {
      const g = Math.round(mixv(2, 4.2, d * r())) * T, up = r() < 0.4 ? -T * Math.floor(1 + r() * 2) : r() < 0.3 ? T * Math.floor(1 + r() * 2) : 0;
      B.ground(x, RUNUP, gy); const ny = gy + up;
      B.ground(x + RUNUP + g, RUNUP + T, ny);
      return { x: x + RUNUP + g + RUNUP + T, gy: ny, acts: [{ x: x + RUNUP - 16 - (up < 0 ? 20 : 0), hold: 0.3 }] };
    } },
    stepUp: { a: 1, make(B, x, gy, d, r) {
      const h = T * (1 + Math.floor(r() * mixv(1.5, 3, d))); B.ground(x, RUNUP, gy); B.ground(x + RUNUP, RUNUP + T, gy - h);
      return { x: x + 2 * RUNUP + T, gy: gy - h, acts: [{ x: x + RUNUP - 70 - h * 0.4, hold: 0.3 }] };
    } },
    stepDown: { a: 1, make(B, x, gy, d, r) { const h = T * (1 + Math.floor(r() * 3)); B.ground(x, RUNUP, gy); B.ground(x + RUNUP, RUNUP + T, gy + h); return { x: x + 2 * RUNUP + T, gy: gy + h, acts: [] }; } },
    thorns: { a: 1, make(B, x, gy, d, r) {
      const n = 1 + Math.floor(r() * mixv(1.5, 3.2, d)), w = n * T;
      B.ground(x, RUNUP * 2 + w, gy); B.thorn(x + RUNUP, gy - 14, w);
      return { x: x + RUNUP * 2 + w, gy, acts: [{ x: x + RUNUP - 60, hold: n > 1 ? 0.3 : 0.12 }] };
    } },
    lowCeiling: { a: 1, d: 0.35, make(B, x, gy, d, r) {
      const w = (4 + Math.floor(r() * 2)) * T;
      B.ground(x, RUNUP * 2 + w, gy); B.thorn(x + RUNUP - 20, gy - T * 3.3 - 14, w + 40, 14, 'down'); B.thorn(x + RUNUP + w / 2 - T / 2, gy - 14, T);
      return { x: x + RUNUP * 2 + w, gy, acts: [{ x: x + RUNUP + w / 2 - T / 2 - 52, hold: 0.04 }] };
    } },
    beetle: { a: 1, make(B, x, gy, d, r) {
      const w = 7 * T; B.ground(x, w, gy); B.enemy('beetle', x + w * 0.55, gy - 22, T * 0.6, 1.4);
      return { x: x + w, gy, acts: [{ x: x + w * 0.55 - 120, hold: 0.12 }] };
    } },
    hops: { a: 1, d: 0.25, make(B, x, gy, d, r) {
      B.ground(x, RUNUP, gy);
      let px = x + RUNUP, py = gy; const acts = [], n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) { const gap = T * (2 + Math.floor(r() * mixv(1, 2.2, d))), dy = T * Math.round(mixv(-1.5, 1, r())); acts.push({ x: px - 16, hold: 0.3 }); px += gap; py = Math.min(gy + T, py + dy); const w = T * 3; B.plat(px, py, w); px += w; }
      const gap = T * 2; acts.push({ x: px - 16, hold: 0.3 }); B.ground(px + gap, RUNUP + T, gy);
      return { x: px + gap + RUNUP + T, gy, acts };
    } },
    spring: { a: 1, d: 0.15, make(B, x, gy, d, r) {
      const h = T * (5 + Math.floor(r() * 2)); B.ground(x, RUNUP + T * 2, gy); B.spring(x + RUNUP, gy);
      B.ground(x + RUNUP + T * 2, RUNUP * 2, gy - h);
      return { x: x + RUNUP * 3 + T * 2, gy: gy - h, acts: [] };
    } },
    // world 2: glide
    chasm: { a: 2, make(B, x, gy, d, r) {
      const g = T * Math.round(mixv(6, 10, d * r() + 0.2)), ny = gy + T * Math.floor(r() * 2); B.ground(x, RUNUP, gy); B.ground(x + RUNUP + g, RUNUP + T, ny);
      return { x: x + RUNUP * 2 + g + T, gy: ny, acts: [{ x: x + RUNUP - 16, hold: 0.25 + g / RUN }] };
    } },
    updraft: { a: 2, make(B, x, gy, d, r) {
      const lift = T * (4 + Math.floor(r() * 3)), g = T * 6;
      B.ground(x, RUNUP, gy); B.draft(x + RUNUP + T, gy - lift - T * 2, T * 3, lift + T * 2 + 400);
      B.ground(x + RUNUP + g, RUNUP + T, gy - lift);
      return { x: x + RUNUP * 2 + g + T, gy: gy - lift, acts: [{ x: x + RUNUP - 16, hold: 0.3 + g / RUN }] };
    } },
    bat: { a: 2, make(B, x, gy, d, r) {
      const w = 8 * T; B.ground(x, w, gy); B.enemy('bat', x + w * 0.55, gy - T * 1.1, T * 0.35, 0);
      return { x: x + w, gy, acts: [{ x: x + w * 0.55 - 150, hold: 0.3 }] };
    } },
    // world 3: walls
    climb: { a: 3, make(B, x, gy, d, r) {
      const h = T * (4 + Math.floor(r() * mixv(3, 7, d))); B.ground(x, RUNUP, gy); B.wall(x + RUNUP, gy - h, T * 2, h + 1200); B.ground(x + RUNUP, RUNUP * 2, gy - h);
      return { x: x + RUNUP * 3, gy: gy - h, acts: [] };
    } },
    wallThorns: { a: 3, d: 0.2, make(B, x, gy, d, r) {
      const h = T * (8 + Math.floor(r() * 3)), ty = gy - T * (3 + Math.floor(r() * 2));
      B.ground(x, RUNUP, gy); B.wall(x + RUNUP, gy - h, T * 2, h + 1200); B.ground(x + RUNUP, RUNUP * 2, gy - h);
      B.thorn(x + RUNUP - 10, ty - T * 1.5, 10, T * 1.5, 'left');
      return { x: x + RUNUP * 3, gy: gy - h, acts: [{ y: ty + T * 0.9, hold: 0.1 }] };
    } },
    // world 4: dash
    crates: { a: 4, make(B, x, gy, d, r) {
      const n = 2 + Math.floor(r() * 3), w = RUNUP * 2 + T; B.ground(x, w, gy);
      for (let i = 0; i < n; i++) B.crate(x + RUNUP, gy - T * (i + 1));
      return { x: x + w, gy, acts: [{ x: x + RUNUP - 90, dash: true }] };
    } },
    pack: { a: 4, d: 0.2, make(B, x, gy, d, r) {
      const w = 9 * T; B.ground(x, w, gy); B.enemy('beetle', x + w * 0.45, gy - 22, T * 0.3, 1); B.enemy('beetle', x + w * 0.45 + 46, gy - 22, T * 0.3, 1); B.crate(x + w * 0.45 + 100, gy - T);
      return { x: x + w, gy, acts: [{ x: x + w * 0.45 - 110, dash: true }, { x: x + w * 0.45 + 40, dash: true }] };
    } },
  };

  // play acts with a bot from a state; returns the state when it reaches x (or dies)
  const DT = 1 / 120;
  function clone(P) { return { ...P, gone: new Set(P.gone), got: new Set(P.got), seeds: new Set(P.seeds) }; }
  function botRun(L, P0, acts, untilX, shift = 0, holdK = 1, maxT = 12) {
    const P = clone(P0), todo = acts.map((a) => ({ ...a, x: a.x == null ? null : a.x + shift, hold: a.hold * holdK })).sort((a, b) => (a.x || 0) - (b.x || 0));
    let holdLeft = 0, path = [];
    const t0 = P.t;
    while (!P.dead && !P.won && P.x < untilX && P.t - t0 < maxT) {
      let press = false, dash = false;
      for (const a of todo) {
        if (a.done) continue;
        const go = a.x != null ? P.x >= a.x : P.climb && P.y <= a.y;
        if (go) { a.done = true; if (a.dash) dash = true; else { press = true; holdLeft = a.hold; } }
      }
      step(L, P, { hold: holdLeft > 0 || press, press, dash }, DT);
      holdLeft -= DT;
      path.push([P.x, P.y - PH / 2]);
    }
    return { P, path };
  }
  function makeLevel(n) {
    const w = Math.floor((n - 1) / PER_WORLD), li = (n - 1) % PER_WORLD, W = WORLDS[w];
    const r = seeded(n * 7919 + 13);
    const L = { n, world: w, ability: W.ability, speed: W.speed, startX: T * 2, solids: [], hazards: [], enemies: [], springs: [], drafts: [], berries: [], seeds: [], endX: Infinity, floorY: 0, acts: [] };
    const B = builder(L, r);
    const d0 = li / (PER_WORLD - 1), count = 8 + li + w;
    let x = 0, gy = 0;
    B.ground(x, T * 8, gy); x += T * 8;
    let P = newPlayer(L);
    const marks = [];
    // pieces this world can use, favoring its new trick
    const pool = Object.keys(PIECES).filter((k) => PIECES[k].a <= W.ability && k !== 'flat');
    const fresh = Object.keys(PIECES).filter((k) => PIECES[k].a === W.ability);
    for (let i = 0; i < count; i++) {
      const d = Math.min(1, d0 * 0.75 + (i / count) * 0.35 + w * 0.08);
      let done = false;
      for (let tries = 0; tries < 14 && !done; tries++) {
        const want = (i % 2 === 1 && fresh.length && r() < 0.65) ? fresh : pool;
        const k = want[Math.floor(r() * want.length)];
        if ((PIECES[k].d || 0) > d + 0.2) continue;
        const save = { s: L.solids.length, h: L.hazards.length, e: L.enemies.length, sp: L.springs.length, dr: L.drafts.length };
        const out = PIECES[k].make(B, x, gy, Math.max(0, d - tries * 0.07), r);
        // keep the level from drifting too far up or down
        const ok = out.gy > -T * 30 && out.gy < T * 8;
        // it must work with sloppy timing too
        const trials = [[0, 1], [-14, 1], [14, 1], [0, 0.8], [0, 1.25]];
        const pass = ok && trials.every(([sh, hk]) => { const res = botRun(L, P, out.acts, out.x - T, sh, hk); return !res.P.dead && res.P.x >= out.x - T; });
        if (!pass) { L.solids.length = save.s; L.hazards.length = save.h; L.enemies.length = save.e; L.springs.length = save.sp; L.drafts.length = save.dr; continue; }
        P = botRun(L, P, out.acts, out.x - T).P;
        marks.push({ k, x0: x, x1: out.x, gy0: gy, acts: out.acts });
        L.acts.push(...out.acts);
        x = out.x; gy = out.gy; done = true;
      }
      if (!done) { B.ground(x, T * 4, gy); P = botRun(L, P, [], x + T * 3).P; x += T * 4; marks.push({ k: 'filler', x0: x - T * 4, x1: x, acts: [] }); }
    }
    L.pieces = marks.map((m) => m.k);
    B.ground(x, T * 10, gy);
    L.endX = x + T * 4; L.goal = { x: L.endX, y: gy };
    L.floorY = Math.max(...L.solids.filter((s) => s.kind !== 'wall').map((s) => s.y));
    L.minY = Math.min(...L.solids.map((s) => s.y)) - T * 6;
    // the whole level once more, to lay the berry trail along the path
    const full = botRun(L, newPlayer(L), L.acts, L.endX + 1, 0, 1, 200);
    if (full.P.dead || !full.P.won) { L.broken = full.P.dead || 'timeout'; }
    const path = full.path.filter((p) => p[0] > L.startX + T * 3 && p[0] < L.endX - T * 2);
    let len = 0; const cum = [0];
    for (let i = 1; i < path.length; i++) { len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); cum.push(len); }
    for (let i = 0, j = 0; i < 100; i++) { const want = ((i + 0.5) / 100) * len; while (j < cum.length - 1 && cum[j] < want) j++; L.berries.push({ x: Math.round(path[j][0]), y: Math.round(path[j][1]) }); }
    // three sun seeds: off the berry trail, reachable with a well-timed big jump
    const thirds = [0, 1, 2].map((q) => marks.filter((m) => m.x0 >= (q * (L.endX)) / 3 && m.x0 < ((q + 1) * L.endX) / 3));
    for (const group of thirds) {
      let placed = false;
      for (const m of group.concat(marks).slice(0, 12)) {
        if (placed) break;
        {
          // try a big jump somewhere along this piece
          for (let tryI = 0; tryI < 4 && !placed; tryI++) {
            const at = m.x0 + T * (1 + tryI * 1.5);
            const start = botRun(L, newPlayer(L), L.acts.filter((a) => (a.x != null ? a.x < m.x0 : true)), m.x0 - 2, 0, 1, 200).P;
            if (start.dead) break;
            const alt = [{ x: at, hold: 0.3 }, ...m.acts.filter((a) => a.x == null || a.x > at + T * 4)];
            const res = botRun(L, start, alt, m.x1, 0, 1, 20);
            if (res.P.dead || res.P.x < m.x1 - 1) continue;
            const apex = res.path.reduce((a, p) => (p[1] < a[1] ? p : a), [0, 1e9]);
            const base = path.find((p) => p[0] >= apex[0]);
            if (base && base[1] - apex[1] > T * 1.6 && !L.seeds.some((s) => Math.abs(s.x - apex[0]) < T * 8)) { L.seeds.push({ x: Math.round(apex[0]), y: Math.round(apex[1]) }); placed = true; }
          }
        }
      }
    }
    L.seeds.sort((a, b) => a.x - b.x);
    return L;
  }

  const Core = { T, PW, PH, RUN, WORLDS, PER_WORLD, LEVELS, seeded, newPlayer, step, enemyPos, makeLevel, botRun, DT, PIECES };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.CanopyCore = Core;
})(typeof window !== 'undefined' ? window : this);
