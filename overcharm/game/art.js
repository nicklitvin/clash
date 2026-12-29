// Every picture in the game, as inline SVG: the four suits and the charms (48x48 stickers with a dark outline).
(function () {
  'use strict';
  const INK = '#231433';
  const SUIT = {
    sun: { col: '#f09a00', svg: '<path d="M24 2l5 8 9-4 0 10 9 3-6 7 6 7-9 3 0 10-9-4-5 8-5-8-9 4 0-10-9-3 6-7-6-7 9-3 0-10 9 4z" transform="translate(3 -.6) scale(.875)"/><circle cx="24" cy="22" r="7.5" fill="#fff" fill-opacity=".45"/>' },
    moon: { col: '#3b6be0', svg: '<path d="M31 4A20 20 0 1 0 44 32 17 17 0 0 1 31 4z"/><circle cx="37" cy="15" r="3"/>' },
    leaf: { col: '#1f9d57', svg: '<path d="M43 5C18 4 4 15 6 33c.3 3 1 5 2 7L5 45l4 1 4-5c18 4 31-9 30-36z"/><path d="M13 40C18 28 25 20 35 13" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>' },
    fire: { col: '#e63f2b', svg: '<path d="M25 2c2 9 15 14 15 28a16 16 0 0 1-32 1c0-8 5-11 6-18 4 2 5 5 5 8 4-4 7-10 6-19z"/><path d="M24 26c1 5 6 6 6 12a6 6 0 0 1-12 0c0-5 5-6 6-12z" fill="#fff" fill-opacity=".45"/>' },
  };
  const suit = (s) => `<svg viewBox="0 0 48 48" fill="${SUIT[s].col}">${SUIT[s].svg}</svg>`;

  const p = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`, c = (x, y, r, f, e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
  const r = (x, y, w, h, q, f, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}" ${e}/>`;
  const line = (d, e = '') => `<path d="${d}" fill="none" ${e}/>`, dot = (x, y, q = 1.6) => c(x, y, q, INK, 'stroke="none"');
  const pin = (s) => c(24, 24, 19, '#fff6df') + `<g stroke="none" fill="${SUIT[s].col}" transform="translate(12 12) scale(.5)">${SUIT[s].svg}</g>`;
  const R = '#ef4a3a', Y = '#ffc93c', B = '#4aa8ff', G = '#3fbf74', W = '#fff6df', P = '#ff8fb3', O = '#ff9340', V = '#a879f0', N = '#a8663a', S = '#c9d3e6';
  const CHARM = {
    ladybug: c(24, 12, 7, INK) + c(24, 27, 15, R) + line('M24 12v30') + dot(17, 22, 2.6) + dot(31, 22, 2.6) + dot(17, 32, 2.6) + dot(31, 32, 2.6) + line('M20 6l-3-3M28 6l3-3'),
    boat: p('M24 5L10 29h28z', '#fff') + line('M24 5v24') + p('M4 27l9 14h22l9-14-20 4z', B),
    sun: pin('sun'), moon: pin('moon'), leaf: pin('leaf'), fire: pin('fire'),
    cherries: line('M15 30C16 18 22 10 32 6M33 32C33 20 31 12 32 6') + p('M32 6c6-3 11-1 13 4-5 2-10 1-13-4z', G) + c(14, 33, 9, R) + c(34, 35, 9, R) + p('M9 31q1-4 5-4', 'none', 'stroke="#fff"') + p('M29 33q1-4 5-4', 'none', 'stroke="#fff"'),
    bell: c(24, 40, 5, O) + p('M24 5c-10 0-12 9-12 16 0 8-3 11-6 15h36c-3-4-6-7-6-15 0-7-2-16-12-16z', Y) + p('M17 14q2-5 6-5', 'none', 'stroke="#fff"'),
    fish: p('M31 24l13-11c1 8 1 15 0 22z', O) + p('M4 24C9 11 25 9 35 24 25 39 9 37 4 24z', O) + p('M20 14q6 10 0 20', 'none') + dot(12, 21, 2.4) + p('M20 13q5-8 9-4l-1 7z', Y),
    acorn: p('M10 21c0 14 8 19 14 23 6-4 14-9 14-23z', '#d9924e') + p('M6 20c0-8 8-12 18-12s18 4 18 12c-6 4-30 4-36 0z', N) + line('M24 8V3') + p('M17 27q0 6 4 10', 'none', 'stroke="#fff" stroke-opacity=".6"'),
    dice: line('M15 20C18 6 30 4 34 25') + r(4, 18, 20, 20, 5, R, 'transform="rotate(-10 14 28)"') + r(24, 24, 19, 19, 5, W, 'transform="rotate(9 34 34)"') + c(10, 25, 2, W, 'stroke="none"') + c(18, 32, 2, W, 'stroke="none"') + dot(30, 30, 2) + dot(34, 34, 2) + dot(38, 38, 2),
    teapot: p('M36 20c9-2 9 14-1 14', 'none') + p('M13 23C6 23 8 15 2 15l2 9 8 8z', B) + p('M10 26c0-8 6-12 14-12s14 4 14 12c0 9-5 15-14 15S10 35 10 26z', B) + p('M15 15q9-6 18 0z', W) + c(24, 9, 3, Y) + p('M20 26l4-4 4 4-4 5z', W, 'stroke="none"'),
    piggy: r(12, 34, 6, 9, 2, P) + r(29, 34, 6, 9, 2, P) + p('M5 25C5 15 14 11 24 11s19 5 19 15-8 13-19 13S5 35 5 25z', P) + p('M12 14l0-8 8 5z', P) + r(3, 22, 8, 9, 3, '#ffb7ce') + dot(15, 21, 2) + p('M21 14h9', 'none') + c(27, 6, 4, Y),
    cat: p('M10 8l8 6h12l8-6v12c4 8 2 23-14 23S6 28 10 20z', W) + p('M36 27c6-1 9-9 7-14-4-2-7 1-7 5z', W) + dot(18, 23, 2) + dot(30, 23, 2) + p('M22 27h4l-2 3z', P) + p('M14 34q10 6 20 0', 'none', `stroke="${R}" stroke-width="4"`) + c(24, 38, 3.6, Y),
    cookie: p('M4 28C6 12 20 6 31 9c10 3 14 12 12 20-6 0-9 4-11 9-7-5-13-3-18 0C12 32 8 30 4 28z', '#f1b45c') + p('M22 25L9 42l5 4 15-17z', '#fff') + p('M14 20q6-6 14-5', 'none', 'stroke="#fff" stroke-opacity=".7"'),
    snowball: c(24, 25, 18, '#e8f5ff') + p('M10 28c4 12 18 15 26 8-9 1-18 0-26-8z', '#b5d8f5', 'stroke="none"') + line('M24 15v14M18 18l12 8M30 18l-12 8', `stroke="${B}"`),
    ribbon: p('M4 36a20 20 0 0 1 40 0h-6a14 14 0 0 0-28 0z', R) + p('M10 36a14 14 0 0 1 28 0h-5a9 9 0 0 0-18 0z', Y) + p('M15 36a9 9 0 0 1 18 0h-4a5 5 0 0 0-10 0z', B) + c(8, 37, 6, '#fff') + c(40, 37, 6, '#fff'),
    candle: r(16, 21, 16, 23, 3, W) + p('M16 26q4 8 5 0t6 1 5-1v-5H16z', P) + line('M24 21v-4') + p('M24 2c5 6 6 8 6 11a6 6 0 0 1-12 0c0-3 1-5 6-11z', O) + c(24, 14, 2.4, Y, 'stroke="none"'),
    centipede: [0, 1, 2, 3, 4].map((i) => line(`M${8 + i * 8} ${34 - Math.sin(i * 1.3) * 9}v9`) + c(8 + i * 8, 30 - Math.sin(i * 1.3) * 9, 6.5, i % 2 ? G : '#7ddb9b')).join('') + dot(39, 36, 1.8) + dot(43, 36, 1.8) + line('M40 27l2-6'),
    rooster: p('M8 40c-6-14 2-22 6-20 4 8 10 8 14 0V14c0-8 13-8 13 1v11c0 12-10 18-19 18-6 0-11-1-14-4z', W) + p('M29 9c-2-6 3-6 4-3 1-4 6-3 5 0 4-1 5 3 2 5z', R) + p('M41 16l6 3-6 3z', Y) + dot(36, 16, 2) + p('M38 23q4 2 1 7-4-2-1-7z', R) + p('M17 33q6 4 11-3', 'none'),
    hourglass: p('M12 7h24c0 9-4 13-8 17 4 4 8 8 8 17H12c0-9 4-13 8-17-4-4-8-8-8-17z', '#dff3ff') + p('M16 13h16q-3 6-8 10-5-4-8-10zM15 40q3-8 9-9 6 1 9 9z', Y, 'stroke="none"') + r(8, 3, 32, 6, 2, N) + r(8, 39, 32, 6, 2, N),
    mirror: r(20, 30, 8, 16, 3, P) + c(24, 18, 15, P) + c(24, 18, 10, '#cfeeff') + line('M18 20l7-8M22 23l8-9', 'stroke="#fff"'),
    umbrella: p('M4 25a20 20 0 0 1 40 0q-5-5-10 0-5-5-10 0-5-5-10 0-5-5-10 0z', V) + p('M14 25Q15 10 24 5q9 5 10 20-5-5-10 0-5-5-10 0z', '#cfb0ff') + line('M24 25v14q0 5 5 5 4 0 4-4M24 5V2'),
    bullseye: c(24, 24, 20, R) + c(24, 24, 13, W) + c(24, 24, 6, R) + line('M25 23L42 6') + p('M37 11l1-7 6-2-1 5 4 1-3 5z', Y),
    magnet: p('M7 8h10v17a7 7 0 0 0 14 0V8h10v17a17 17 0 0 1-34 0z', R) + p('M7 8h10v8H7zM31 8h10v8H31z', S) + line('M12 3v0M36 3v0'),
    elastic: p('M24 8c14 0 20 7 20 16s-6 16-20 16S4 33 4 24 10 8 24 8zm0 7c-9 0-13 4-13 9s4 9 13 9 13-4 13-9-4-9-13-9z', G, 'fill-rule="evenodd"') + p('M12 14q6-3 12-3', 'none', 'stroke="#fff" stroke-opacity=".7"'),
    starjar: r(13, 4, 22, 7, 2, N) + p('M12 11h24q6 5 6 13v14q0 6-6 6H12q-6 0-6-6V24q0-8 6-13z', '#cfeeff') + p('M24 19l3.5 7 7.5 1-5.500 5.300 1.300 7.700-6.800-3.600-6.800 3.600 1.300-7.700L13 27l7.500-1z', Y),
    crown: p('M5 13l10 9 9-16 9 16 10-9-4 27H9z', Y) + c(24, 31, 4, R) + c(14, 32, 2.6, B) + c(34, 32, 2.6, B) + c(24, 6, 3, W) + c(5, 13, 3, W) + c(43, 13, 3, W),
    trophy: line('M13 10H5c0 9 4 13 10 14M35 10h8c0 9-4 13-10 14') + p('M12 5h24v13c0 9-5 14-12 14S12 27 12 18z', Y) + r(21, 31, 6, 7, 1, Y) + r(13, 37, 22, 7, 2, N) + p('M17 10v8q0 5 3 7', 'none', 'stroke="#fff"'),
    anchor: line('M24 13v29', `stroke-width="9"`) + line('M24 13v29', `stroke="${S}" stroke-width="4.500"`) + c(24, 8, 5, W) + r(13, 16, 22, 6, 3, S) + p('M4 27l10 1-4 4c3 5 8 7 14 7s11-2 14-7l-4-4 10-1c-1 11-9 18-20 18S5 38 4 27z', S),
    drum: p('M6 17v18c0 5 8 9 18 9s18-4 18-9V17z', R) + line('M6 30l9 12 9-20 9 20 9-12', `stroke="${Y}"`) + '<ellipse cx="24" cy="17" rx="18" ry="8" fill="#fff6df"/>' + line('M22 16L8 3M27 16L41 3') + c(22, 16, 2.6, N) + c(27, 16, 2.6, N),
    gem: p('M13 7h22l10 13-21 24L3 20z', '#5fd6e8') + p('M13 7l4 13 7-13 7 13 4-13M3 20h42M17 20l7 24 7-24', 'none') + p('M11 17l3-6', 'none', 'stroke="#fff"'),
    key: p('M20 25l17 17h7v-7l-3-1v-4l-4-1-1-4-10-6z', Y) + c(15, 16, 12, Y) + c(13, 14, 4, W),
    mushroom: p('M17 26h14l3 14q0 4-5 4H19q-5 0-5-4z', W) + p('M3 26C3 12 12 5 24 5s21 7 21 21c-8 5-34 5-42 0z', R) + c(15, 17, 4, '#fff', 'stroke="none"') + c(27, 12, 3.4, '#fff', 'stroke="none"') + c(35, 21, 3.6, '#fff', 'stroke="none"'),
    kite: line('M24 34c-8 3 4 6-4 12') + p('M26 2l15 15-17 18L8 16z', B) + p('M26 2l15 15-20-1z', Y) + p('M21 16l3 19L8 16z', V) + line('M26 2l-2 33M8 16l33 1'),
    clover: line('M25 25q0 12 7 20') + [[16, 15], [33, 14], [15, 30], [34, 30]].map(([x, y]) => c(x, y, 9.500, G)).join('') + c(24.500, 22.500, 5, G, 'stroke="none"') + line('M18 17l13 11M31 16L18 28', 'stroke="#fff" stroke-opacity=".6"'),
    lantern: line('M16 11q8-14 16 0') + r(14, 9, 20, 6, 2, R) + r(9, 14, 30, 24, 7, '#ffe9a8') + p('M24 18c5 5 6 8 6 10a6 6 0 0 1-12 0c0-2 1-5 6-10z', O) + r(13, 37, 22, 7, 2, R),
    medal: p('M10 3h10l6 19-8 4zM38 3H28l-6 19 8 4z', B) + c(24, 31, 13, Y) + p('M24 23l2.500 5 5.500.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z', W),
    sprout: line('M24 34C24 24 24 20 24 16') + p('M24 20C12 22 5 14 6 5c11-1 18 5 18 15z', G) + p('M24 16C24 7 31 2 43 4c0 10-8 15-19 12z', '#7ddb9b') + p('M9 31h30l-4 14H13z', O) + r(7, 28, 34, 7, 2, O),
    bag: line('M16 17V11a8 8 0 0 1 16 0v6') + p('M8 15h32l3 30H5z', V) + p('M24 38c-7-4-9-8-7-11 2-3 6-2 7 1 1-3 5-4 7-1 2 3 0 7-7 11z', W),
    train: r(28, 9, 15, 24, 2, R) + r(32, 14, 8, 8, 1, '#cfeeff') + r(5, 19, 25, 14, 4, B) + p('M9 19V9h8v10z', S) + r(7, 5, 12, 5, 2, S) + c(13, 37, 6, Y) + c(35, 37, 7, Y) + dot(13, 37) + dot(35, 37),
    balloon: line('M24 36c-6 4 5 6 0 11') + p('M24 34l-5 5h10z', R) + p('M24 2c10 0 16 7 16 16 0 8-8 17-16 17S8 26 8 18C8 9 14 2 24 2z', R) + p('M15 17q1-7 7-8', 'none', 'stroke="#fff"'),
    beehive: line('M24 2v5') + r(14, 5, 20, 10, 5, Y) + r(7, 14, 34, 11, 5.500, Y) + r(5, 24, 38, 11, 5.500, Y) + r(11, 34, 26, 10, 5, Y) + c(24, 32, 5, INK, 'stroke="none"'),
    egg: p('M24 3c10 0 17 15 17 25S34 45 24 45 7 38 7 28 14 3 24 3z', '#7ddb9b') + p('M8 26l7-5 6 6 7-7 6 6 6-4', 'none') + c(19, 13, 2.600, G, 'stroke="none"') + c(29, 36, 3.400, G, 'stroke="none"') + c(16, 35, 2.600, G, 'stroke="none"'),
    plane: p('M3 22L45 4 34 42 22 31z', '#fff') + p('M22 31L45 4 16 27z', '#b5d8f5') + p('M16 27l1 15 5-11z', B),
    cactus: p('M18 36V11a6 6 0 0 1 12 0v25z', G) + p('M18 28h-5a7 7 0 0 1-7-7v-4a3 3 0 0 1 6 0v4q0 1 2 1h4zM30 24h4q2 0 2-1v-6a3 3 0 0 1 6 0v6a7 7 0 0 1-7 7h-5z', G) + line('M22 13v4M26 20v4M22 27v4', 'stroke="#fff"') + p('M12 34h24l-3 12H15z', O),
    octopus: line('M12 30c0 8-3 10-8 10M18 32c1 7-1 11-5 13M30 32c-1 7 1 11 5 13M36 30c0 8 3 10 8 10M24 33v12', `stroke-width="8"`) + line('M12 30c0 8-3 10-8 10M18 32c1 7-1 11-5 13M30 32c-1 7 1 11 5 13M36 30c0 8 3 10 8 10M24 33v12', `stroke="${P}" stroke-width="3.600"`) + p('M24 3c10 0 16 7 16 16 0 9-5 15-16 15S8 28 8 19C8 10 14 3 24 3z', P) + dot(18, 20, 2.400) + dot(30, 20, 2.400) + p('M20 26q4 4 8 0', 'none'),
    pins: [[-24, R], [24, B], [0, Y]].map(([a, f]) => `<g transform="rotate(${a} 24 46)">` + p('M22 45l-1-14c-4-5-5-9-5-13 0-7 3-14 8-14s8 7 8 14c0 4-1 8-5 13l-1 14z', W) + p('M16.500 15h15q1 5-.5 9h-14q-1.500-4-.5-9z', f) + '</g>').join(''),
    parrot: line('M14 41h28') + p('M17 26c-2-12 2-22 13-22 9 0 13 7 11 17-2 11-9 18-17 18h-9c-4 0-5 5-9 6 1-9 8-10 11-19z', G) + p('M23 20c9 0 12 5 9 12-3 5-8 6-12 5-3-6-2-14 3-17z', B) + p('M39 9c7 0 7 8 3 11l-6-5z', Y) + c(31, 12, 4, '#fff') + dot(32, 12, 1.900),
    chameleon: line('M3 41h42', `stroke-width="6"`) + line('M3 41h42', `stroke="${N}" stroke-width="2.400"`) + p('M33 14c8-3 13 3 12 9-1 4-5 4-8 5-2 6-9 9-16 8-3 0-5 1-5 3H9c-7-3-7-15 1-16 7 0 8 8 2 9M33 14C24 8 12 13 10 23', '#7ddb9b') + line('M21 36v4M31 33v7') + c(37, 19, 4, Y) + dot(38, 19, 1.800) + line('M17 20l3 7M24 17l2 8', `stroke="${G}" stroke-width="3.500"`),
    record: c(24, 24, 21, '#4a3a63') + c(24, 24, 15, 'none', 'stroke-opacity=".6"') + c(24, 24, 8, R) + c(24, 24, 1.800, W) + p('M26 3l-4 8 6 4-4 8', 'none', 'stroke="#fff6df" stroke-width="2.800"'),
    passport: r(8, 3, 32, 42, 4, B) + c(24, 20, 10, Y) + line('M14 20h20M24 10c-6 5-6 15 0 20 6-5 6-15 0-20') + line('M15 37h18', 'stroke="#fff6df" stroke-width="3"'),
    teddy: c(11, 11, 7, N) + c(37, 11, 7, N) + c(11, 11, 2.6, W, 'stroke="none"') + c(37, 11, 2.6, W, 'stroke="none"') + c(24, 25, 18, N) + '<ellipse cx="24" cy="31" rx="8.500" ry="7" fill="#fff6df"/>' + dot(16.500, 21, 2.200) + dot(31.500, 21, 2.200) + c(24, 28, 2.400, INK, 'stroke="none"') + line('M24 30v3q-3 2-4 0M24 33q3 2 4 0'),
    shell: p('M24 42C10 40 3 30 4 20c1-5 6-6 8-4 0-7 6-9 9-6 1-5 5-5 6 0 3-3 9-1 9 6 2-2 7-1 8 4 1 10-6 20-20 22z', P) + line('M24 40L12 17M24 40L20 11M24 40L28 11M24 40L36 17') + p('M17 38h14l3 7H14z', W),
    ant: line('M22 28L14 41M25 29v13M28 28l8 13M22 22l-3-13M26 21l2-12M29 22l8-11M12 19q0-8-6-11M8 20q-2-6-7-7') + c(39, 24, 7, R) + c(25, 25, 6, R) + c(11, 25, 8.500, R) + dot(9, 24, 2) + line('M7 29q3 2 5 0'),
    mouse: line('M39 36c8 0 8-9 2-10') + p('M4 34C8 22 18 17 28 18c9 1 14 9 13 20H10q-5 0-6-4z', S) + c(20, 16, 8, S) + c(20, 16, 4, P, 'stroke="none"') + dot(14, 28, 2.200) + c(5, 34, 2.600, P) + line('M12 34l5 1'),
    snail: p('M4 42c0-6 3-8 4-12l-1-9q5-2 7 3c1 7 4 9 10 9h16q5 5 3 9z', '#7ddb9b') + line('M8 21L4 13M12 21l2-9') + c(29, 23, 15, O) + line('M29 23q3-4 5 0c1 6-8 8-11 2-2-7 6-13 13-9'),
    duck: p('M3 27c7 3 10 3 14 0h17c4 0 6-3 8-7 6 10 2 22-9 22H16C7 42 3 35 3 27z', Y) + c(17, 16, 12, Y) + p('M7 15L0 18.500l7 4.500z', O) + dot(14, 13, 2.200) + p('M20 31q7 7 14 0', 'none'),
    brick: p('M4 38l5-17h30l5 17z', Y) + p('M9 21l5-9h20l5 9z', '#ffe58a') + p('M15 27h18l2 6H13z', O) + line('M40 5l-3 4M45 11l-5 2', `stroke="${O}"`),
    socks: p('M27 4h14v20l-12 14c-4 4-12 0-9-6l7-9z', R) + p('M27 4h14v7H27z', W) + p('M10 9h14v18L13 41c-4 5-13 1-9-6l6-9z', B) + p('M10 9h14v7H10z', W),
    ladder: line('M13 45L18 3M35 45L30 3M17 12h14M16 21h16M15 30h18M14 39h20', `stroke-width="7"`) + line('M13 45L18 3M35 45L30 3M17 12h14M16 21h16M15 30h18M14 39h20', `stroke="${Y}" stroke-width="2.800"`),
    net: line('M31 24l12 20', `stroke-width="7"`) + line('M31 24l12 20', `stroke="${N}" stroke-width="3"`) + p('M4 14c2 14 8 24 14 24s13-9 14-24z', '#dff3ff') + line('M10 16l12 20M18 16l9 13M26 16L14 36M18 16L8 28') + '<ellipse cx="18" cy="14" rx="15" ry="6" fill="#cfeeff"/>',
    abacus: r(4, 5, 40, 38, 4, N) + r(9, 10, 30, 28, 1, W) + line('M9 17h30M9 24h30M9 31h30') + [[15, 17, R], [22, 17, R], [34, 17, R], [14, 24, Y], [27, 24, Y], [34, 24, Y], [15, 31, B], [22, 31, B], [29, 31, B]].map(([x, y, f]) => c(x, y, 3.300, f)).join(''),
    chest: p('M5 22c0-10 5-14 10-14h18c5 0 10 4 10 14z', N) + r(5, 22, 38, 20, 3, N) + line('M5 22h38M13 9v33M35 9v33', `stroke="${INK}"`) + r(18, 17, 12, 12, 2, Y) + dot(24, 23, 2.200),
    mountain: p('M2 42L19 10l9 15 6-8 12 25z', '#7d8fb3') + p('M12 23l7-13 8 13-5-2-3 4-3-4z', '#fff') + p('M30 23l4-6 5 10-4-3-2 2z', '#fff'),
    crystal: p('M12 37h24l5 8H7z', N) + c(24, 21, 18, '#cfb0ff') + p('M10 26c5 8 22 9 28 0-2 10-10 13-14 13s-12-3-14-13z', V, 'stroke="none"') + p('M24 12l2.500 6 6 2.500-6 2.500-2.500 6-2.500-6-6-2.500 6-2.500z', '#fff', 'stroke="none"') + p('M12 16q2-6 7-8', 'none', 'stroke="#fff"'),
    domino: `<g transform="rotate(18 24 24)">` + r(12, 3, 24, 42, 5, '#fff') + line('M12 24h24') + [[18, 9], [30, 9], [18, 18], [30, 18], [19, 30], [29, 39]].map(([x, y]) => dot(x, y, 2.600)).join('') + '</g>',
    button: c(24, 24, 19, '#7ad0c0') + c(24, 24, 13, '#a5e6da') + [[19, 19], [29, 19], [19, 29], [29, 29]].map(([x, y]) => dot(x, y, 2.800)).join('') + line('M19 19l10 10', 'stroke="#ef4a3a" stroke-width="2.800"') + line('M29 19L19 29', 'stroke="#ef4a3a" stroke-width="2.800"'),
    campfire: p('M25 2c2 9 13 13 13 24a14 13 0 0 1-28 1c0-7 5-10 6-16 3 2 4 4 4 7 4-4 6-9 5-16z', O) + p('M24 20c1 5 6 6 6 12a6 6 0 0 1-12 0c0-5 5-7 6-12z', Y, 'stroke="none"') + p('M6 36l3-5 33 10-3 5z', N) + p('M42 36l-3-5L6 41l3 5z', N),
    telescope: line('M23 29l-8 16M25 29l8 16M24 29v15', `stroke="${N}" stroke-width="4.500"`) + p('M5 24l22-12 5 10-24 9z', B) + p('M27 10l13-7 6 13-13 6z', Y) + p('M3 24l4-2 4 9-4 2z', S) + c(24, 28, 4, S),
    caterpillar: c(41, 33, 6, G) + c(33, 30, 7, '#7bd88f') + c(24, 32, 7.500, G) + line('M10 14L6 6M18 13l3-8') + dot(6, 5, 2) + dot(21, 4.500, 2) + c(14, 23, 11, '#7bd88f') + dot(10, 21, 2) + dot(18, 21, 2) + line('M10 27q4 4 8 0') + line('M23 40v4M33 37v5M41 39v4'),
    book: p('M8 8c0-3 2-5 5-5h27v34H13c-3 0-5 2-5 4z', V) + p('M8 41c0-3 2-4 5-4h27v8H13c-3 0-5-1-5-4z', W) + line('M13 41h24') + p('M25 10l3 6.500 6.500 3-6.500 3L25 29l-3-6.500-6.500-3 6.500-3z', Y),
    toolbox: line('M16 16v-6c0-3 1-4 4-4h8c3 0 4 1 4 4v6', 'stroke-width="7"') + line('M16 16v-6c0-3 1-4 4-4h8c3 0 4 1 4 4v6', `stroke="${S}" stroke-width="2.600"`) + r(3, 15, 42, 28, 4, R) + line('M3 27h42') + r(11, 23, 7, 9, 1.500, Y) + r(30, 23, 7, 9, 1.500, Y),
    suitcase: line('M17 13V8c0-2 1-3 3-3h8c2 0 3 1 3 3v5', 'stroke-width="4"') + r(3, 12, 42, 31, 5, '#c98a55') + r(10, 12, 6, 31, 0, N) + r(32, 12, 6, 31, 0, N) + c(24, 28, 5.500, B) + line('M20 28h8M24 24v8'),
    rocket: p('M14 28L5 34l3 8 9-5zM34 28l9 6-3 8-9-5z', R) + p('M24 2c8 6 11 14 11 22 0 6-2 11-4 14H17c-2-3-4-8-4-14 0-8 3-16 11-22z', W) + p('M24 2c4 3 7 7 8.500 11h-17C17 9 20 5 24 2z', R) + c(24, 22, 5, B) + p('M19 38h10l-5 9z', O),
    elephant: p('M16 14h14c9 0 14 6 14 14v15h-8v-8H26v8h-8V32z', '#9fb2d1') + c(15, 19, 11, '#9fb2d1') + p('M20 10c8-2 12 4 11 11-1 5-6 7-10 4z', '#c3d0e6') + p('M5 21c-3 8-3 17 2 22l5-3c-3-4-3-8-1-12z', '#9fb2d1') + dot(12, 17, 2) + p('M12 27l-1 6 6-4z', '#fff'),
    whale: p('M4 26c0-10 8-14 17-14 11 0 14 9 20 7l-3-9c4 0 6 2 7 5 1-3 2-4 3-4 1 8-2 14-5 19-4 8-11 12-21 12C11 42 4 36 4 26z', B) + p('M6 32c8 4 18 4 27 0-3 7-8 9-15 9-6 0-10-3-12-9z', '#fff') + dot(13, 24, 2.200) + line('M18 9c0-4-2-6-5-6M18 9c0-4 2-6 5-6', `stroke="${B}"`),
    volcano: p('M2 44L17 17h14l15 27z', N) + p('M17 17h14l5 9-4 3-4-5-3 11-4-9-5 4-4-4z', O) + p('M24 2c1 4 6 5 6 10a6 5 0 0 1-12 0c0-4 5-5 6-10z', R) + c(10, 9, 3, O) + c(38, 9, 3, O),
    goose: p('M4 30c5 3 9 2 13-1l4-19c1-6 11-7 13-1 1 3 0 5-1 7l-2 12c7 0 11-3 13-7 3 12-4 21-16 21H18C9 42 5 37 4 30z', Y) + p('M34 7l9 4-9 3z', O) + dot(28, 9.500, 2.200) + line('M17 32q7 6 14 0') + line('M20 42v4M28 42v4', `stroke="${INK}"`),
    penny: c(24, 24, 19, '#e08a4f') + c(24, 24, 13.500, '#f0a56c') + p('M20 18l5-4v20', 'none', 'stroke-width="4.500"') + line('M19 34h12', 'stroke-width="4.500"'),
    purse: p('M10 19C3 28 3 44 14 44h20c11 0 11-16 4-25z', R) + r(8, 13, 32, 8, 4, Y) + c(20, 9, 4, Y) + c(28, 9, 4, Y) + c(24, 32, 6, Y),
    magpie: p('M30 30L46 41l-3 4-19-7z', INK) + p('M6 17C7 6 22 3 27 12c2 6 10 10 10 19 0 8-19 12-25 3-4-6-2-11-2-15z', INK) + p('M13 25c6-2 14 2 16 11-6 3-14 2-17-3-1-3-1-6 1-8z', '#fff') + p('M22 18c8 1 14 7 15 14-8-1-14-6-15-14z', B) + p('M7 13L1 18l7 2z', O) + c(14, 13, 2.200, '#fff', 'stroke="none"') + c(5, 27, 4.500, Y) + line('M19 38v7M26 38v7', `stroke="${O}"`),
    safe: r(4, 5, 40, 36, 4, S) + r(9, 10, 30, 26, 2, '#8fa0bd') + c(24, 23, 8.500, Y) + line('M24 17v12M18 23h12') + dot(24, 23, 2.200) + line('M9 41v4M39 41v4', 'stroke-width="5"') + line('M35 17v3M35 26v3'),
    tree: p('M21 28h6l2 17H19z', N) + c(14, 21, 9.500, G) + c(34, 21, 9.500, G) + c(24, 13, 11, G) + p('M12 22h24v7H12z', G, 'stroke="none"') + c(24, 11, 4, Y) + c(14, 22, 4, Y) + c(34, 22, 4, Y) + c(24, 25, 4, Y),
    phoenix: p('M8 45C6 24 16 6 40 3c3 18-8 32-26 34z', O) + p('M14 37c4-14 12-20 20-25-1 13-8 22-20 25z', Y, 'stroke="none"') + line('M8 45C14 30 24 17 35 8') + line('M20 27l-3-8M27 18l-2-7M18 30l9 1M25 22l9-1'),
  };
  // measures each drawing once, so its real middle sits in the middle of the card
  const MIDDLE = {};
  function middle(id) {
    if (MIDDLE[id] || !document.body) return MIDDLE[id] || '-1 -1';
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 48 48'); s.style.cssText = 'position:fixed;width:48px;height:48px;visibility:hidden;pointer-events:none';
    s.innerHTML = `<g>${CHARM[id]}</g>`; document.body.append(s); const b = s.firstChild.getBBox(); s.remove(); if (!b.width) return '-1 -1';
    return (MIDDLE[id] = `${(b.x + b.width / 2 - 25).toFixed(2)} ${(b.y + b.height / 2 - 25).toFixed(2)}`);
  }
  const charm = (id) => `<svg viewBox="${middle(id)} 50 50" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${CHARM[id]}</svg>`;
  const svg = (d, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    gear: svg('<circle cx="12" cy="12" r="3.2"/><path d="M10.200 2.800h3.600l.6 2.700 2 1.200 2.700-.9 1.800 3.100-2.100 1.900v2.400l2.100 1.900-1.800 3.100-2.700-.9-2 1.200-.6 2.700h-3.600l-.6-2.700-2-1.200-2.700.9-1.800-3.100 2.100-1.900v-2.400L3.100 8.900l1.800-3.100 2.700.9 2-1.200z"/>'),
    swap: svg('<path d="M4 9h14l-4-4M20 15H6l4 4"/>'),
    scissors: svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.500 8L20 19M8.500 16L20 5"/>'),
    clone: svg('<rect x="3.500" y="3.500" width="11" height="14" rx="2"/><path d="M18 7.500a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6.500"/>'),
    coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc93c" stroke="#231433" stroke-width="2.200"/><circle cx="12" cy="12" r="5.500" fill="none" stroke="#c98500" stroke-width="2"/></svg>',
  };
  window.Art = { suit, SUIT, charm, ICON, INK };
})();
