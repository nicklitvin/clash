// Jumbleberry's pictures: five fruits and the special tiles, in the same sticker style as game/art.js.
(function () {
  'use strict';
  const I = Art.INK, W = '#fff', p = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`, c = (x, y, r, f, x2 = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${x2}/>`, l = (d, x = '') => p(d, 'none', x), shine = 'stroke="#fff" stroke-opacity=".75"';
  const G = '#3fbf74', Y = '#ffc93c';
  const T = {
    cherry: l('M15 29C16 17 22 9 33 5M34 31C34 19 32 11 33 5') + p('M33 5c-7-4-13-1-15 5 6 2 12 0 15-5z', G) + c(14, 34, 10.5, '#ef3a3a') + c(34, 36, 10, '#ef3a3a') + l('M8 32q1-4 5-5', shine) + l('M28 34q1-4 5-4', shine),
    lemon: p('M6 40c-2-3-1-5 0-7C4 18 16 6 32 8c3-3 7-4 9-2s1 6-1 9c3 16-9 28-24 26-4 3-8 2-10-1z', '#ffd92e') + l('M14 27q2-9 11-12', shine) + c(27, 30, .9, '#c79500', 'stroke="none"') + c(32, 24, .9, '#c79500', 'stroke="none"') + c(22, 33, .9, '#c79500', 'stroke="none"'),
    melon: p('M3 17a21 24 0 0 0 42 0z', '#2f9e55') + p('M7.500 17a16.500 19 0 0 0 33 0z', '#e8ffd2', 'stroke="none"') + p('M10.500 17a13.500 15.500 0 0 0 27 0z', '#ff5468', 'stroke="none"') + l('M3 17h42') + [[18, 21], [30, 21], [24, 26]].map(([x, y]) => p(`M${x} ${y}q2.500 3 0 5-2.500-2 0-5z`, I, 'stroke="none"')).join(''),
    plum: l('M25 12q0-6 4-9') + p('M27 9c5-6 12-6 16-2-4 6-11 7-16 2z', G) + p('M24 13c5-4 19-2 19 13 0 11-9 19-19 19S5 37 5 26C5 11 19 9 24 13z', '#9a4fe0') + l('M24 13q-5 9-1 17', 'stroke-opacity=".45"') + l('M11 27q0-7 5-9', shine),
    berry: c(24, 27, 18, '#3f7cf0') + p('M24 11l3 5 6-1-2 5 4 4-6 1-1 6-4-4-4 4-1-6-6-1 4-4-2-5 6 1z', '#24489c') + l('M10 30q1 7 7 10', shine),
    bee: p('M20 17C10 4 2 12 7 20c3 4 9 4 14 1z', '#dff3ff') + p('M28 17C32 2 43 6 40 16c-2 5-8 6-13 4z', '#dff3ff') + p('M8 30c0-9 8-13 17-13s16 5 16 13-7 13-16 13S8 39 8 30z', Y) + p('M20 17.500q-4 12 0 25h6q-4-13 0-25.300zM32 19q-3 11 0 22l5-3q-2-8 0-16z', I, 'stroke="none"') + c(14, 28, 2, I, 'stroke="none"') + l('M11 34q3 2 5 0'),
    clover: l('M24 26q1 11 8 18', `stroke="#1d6b3b" stroke-width="4"`) + [[0], [90], [180], [270]].map(([a]) => p('M24 24C14 20 11 12 15 7c3-4 8-2 9 2 1-4 6-6 9-2 4 5 1 13-9 17z', G, `transform="rotate(${a} 24 24)"`)).join('') + c(24, 24, 2, '#1d6b3b', 'stroke="none"'),
    wild: p('M3 37a21 21 0 0 1 42 0h-6a15 15 0 0 0-30 0z', '#ef4a3a') + p('M9 37a15 15 0 0 1 30 0h-5a10 10 0 0 0-20 0z', Y) + p('M14 37a10 10 0 0 1 20 0h-5a5 5 0 0 0-10 0z', '#4aa8ff') + p('M2 39c0-5 6-6 8-3 4-1 6 6 1 7H5c-2 0-3-2-3-4zM33 39c0-5 6-6 8-3 4-1 6 6 1 7h-6c-2 0-3-2-3-4z', W),
    star: p('M24 3l6.500 13.500L45 18.500 34.500 29l2.500 15L24 37l-13 7 2.500-15L3 18.500l14.500-2z', Y) + l('M13 21l7-1 3-6', shine) + c(20, 26, 1.700, I, 'stroke="none"') + c(29, 26, 1.700, I, 'stroke="none"') + l('M21 31q3.500 3 7 0'),
    sun: [0, 45, 90, 135, 180, 225, 270, 315].map((a) => p('M20 10l4-8 4 8z', '#ff9340', `transform="rotate(${a} 24 24)"`)).join('') + c(24, 24, 13, Y) + c(20, 22, 1.700, I, 'stroke="none"') + c(28, 22, 1.700, I, 'stroke="none"') + l('M19 27q5 5 10 0'),
    coin: c(24, 24, 20, Y) + c(24, 24, 13.500, '#ffe08a', 'stroke="#c98500"') + p('M24 15l2.800 6 6.200.700-4.600 4.200 1.300 6.300-5.700-3.200-5.700 3.200 1.300-6.300-4.600-4.200 6.200-.700z', '#c98500', 'stroke="none"'),
  };
  const wrap = (d) => `<svg viewBox="-1 -1 50 50" stroke="${I}" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
  window.Fruit = { tile: (k) => wrap(T[k]), pin: (k) => wrap(c(24, 24, 21, '#fff6df') + `<g transform="translate(9.500 9) scale(.6)" stroke-width="3.400">${T[k]}</g>`) };
})();
