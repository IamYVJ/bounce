/* Bounce (retro) — level data
 *
 * Same text format as levels.js, plus two tiles:
 *   P  inflate pump  (ball becomes big)
 *   D  deflate pump  (ball becomes small)
 * The ball starts big unless a level sets size: 'small'.
 *
 * Authoring limits (tile = 32px; the ball never rests, it hops constantly):
 *   Big ball   r17: hop apex ~1.5 tiles, held jump ~4 tiles; clears gaps up to 3 tiles,
 *                   walls up to 3 tiles. Cannot enter a 1-tile-high tunnel.
 *   Small ball r9 : hop apex <1 tile (cannot climb a 1-tile step by hopping),
 *                   held jump ~2.4 tiles; fits 1-tile tunnels (but a jump there bonks the ceiling).
 *   Never put pits under a small ball: it can drop into a 1-tile gap.
 *   Ceiling spikes: a hop is safe if they sit 5+ tiles above the floor surface; a held jump is not.
 */
(function () {
  'use strict';

  function mk(w, h) {
    var g = [];
    for (var r = 0; r < h; r++) g.push(new Array(w).fill('.'));
    var api = {
      s: function (c, r, ch) { if (c >= 0 && c < w && r >= 0 && r < h) g[r][c] = ch; return api; },
      row: function (r, a, b, ch) { for (var c = a; c <= b; c++) api.s(c, r, ch); return api; },
      col: function (c, a, b, ch) { for (var r = a; r <= b; r++) api.s(c, r, ch); return api; },
      out: function () { return g.map(function (row) { return row.join(''); }); }
    };
    return api;
  }

  var L = [];

  // 1 — Warm Up
  (function () {
    var m = mk(48, 12);
    m.row(11, 0, 47, '#');
    m.s(2, 10, 'S');
    m.s(6, 10, 'o'); m.s(9, 9, 'o'); m.s(12, 10, 'o');
    m.s(15, 10, '#'); m.s(16, 9, 'o');                       // a one-tile step: hop over it
    m.col(21, 9, 10, '#'); m.s(21, 7, 'o');                  // a two-tile wall: hold jump
    m.s(27, 10, '^'); m.s(28, 10, '^'); m.s(27, 7, 'o');
    m.s(31, 10, '*');
    m.row(11, 34, 35, '.'); m.s(35, 9, 'o');
    m.row(8, 38, 42, '='); m.s(40, 7, 'o');
    m.s(45, 10, 'E');
    L.push({ name: 'Warm Up', par: 40, map: m.out() });
  })();

  // 2 — Squeeze
  (function () {
    var m = mk(56, 12);
    m.row(11, 0, 55, '#');
    m.s(2, 10, 'S');
    m.s(6, 10, 'o'); m.s(9, 9, 'o');
    m.s(12, 10, 'D');                                         // deflate to fit the tunnel
    for (var r = 6; r <= 9; r++) m.row(r, 15, 27, '#');   // thick: a big ball cannot climb over
    m.s(18, 10, 'o'); m.s(23, 10, 'o');
    m.s(30, 10, 'P');                                         // inflate to clear the wall
    m.s(32, 10, '*');
    m.col(36, 8, 10, '#'); m.s(36, 6, 'o');
    m.row(11, 40, 41, '.'); m.s(41, 8, 'o');
    m.s(47, 10, 'o');
    m.s(52, 10, 'E');
    L.push({ name: 'Squeeze', par: 55, map: m.out() });
  })();

  // 3 — Rise
  (function () {
    var m = mk(26, 20);
    m.row(19, 0, 25, '#');
    m.s(3, 18, 'S'); m.s(8, 18, 'o');
    [[2, 7, 16], [10, 15, 13], [18, 23, 10], [10, 15, 7], [2, 7, 4]].forEach(function (p) {
      m.row(p[2], p[0], p[1], '=');
      m.s((p[0] + p[1]) >> 1, p[2] - 1, 'o');
    });
    m.s(19, 9, '*');
    m.s(22, 9, '^');
    m.s(6, 3, 'E');
    L.push({ name: 'Rise', par: 60, map: m.out() });
  })();

  // 4 — Thorns
  (function () {
    var m = mk(70, 12);
    m.row(11, 0, 69, '#');
    m.s(2, 10, 'S');
    m.s(6, 10, 'o'); m.s(9, 9, 'o');
    m.row(10, 14, 16, '^'); m.s(15, 7, 'o');
    m.s(19, 10, '*');
    m.s(23, 10, '#'); m.s(33, 10, '#'); m.s(28, 10, 'x'); m.s(28, 7, 'o');
    m.row(10, 38, 40, '^'); m.s(39, 7, 'o');
    m.row(11, 44, 45, '.'); m.s(45, 8, 'o');
    m.s(47, 10, '*');
    // low ceiling: hop through, do not hold jump
    m.row(6, 49, 60, '#'); m.row(7, 49, 60, 'v');
    m.s(52, 10, 'o'); m.s(56, 10, 'o');
    m.row(10, 63, 65, '^'); m.s(64, 7, 'o');
    m.s(68, 10, 'E');
    L.push({ name: 'Thorns', par: 80, map: m.out() });
  })();

  // 5 — Breathe
  (function () {
    var m = mk(84, 14);
    m.row(13, 0, 83, '#');
    m.s(2, 12, 'S');
    m.s(6, 12, 'o'); m.s(9, 11, 'o');
    m.s(12, 12, 'D');
    for (var r1 = 8; r1 <= 11; r1++) m.row(r1, 15, 25, '#');
    m.s(18, 12, 'o'); m.s(22, 12, 'o');
    m.s(28, 12, 'P');
    m.s(30, 12, '*');
    m.col(34, 10, 12, '#'); m.col(35, 10, 12, '#'); m.s(34, 7, 'o');
    m.s(38, 12, 'D');
    for (var r2 = 8; r2 <= 11; r2++) m.row(r2, 41, 52, '#');
    m.s(44, 12, 'o'); m.s(49, 12, 'o');
    m.s(55, 12, 'P');
    m.s(57, 12, '*');
    m.s(59, 12, '#'); m.s(69, 12, '#'); m.s(64, 12, 'x'); m.s(64, 9, 'o');
    m.row(12, 73, 74, '^'); m.s(74, 9, 'o');
    m.s(80, 12, 'E');
    L.push({ name: 'Breathe', par: 100, map: m.out() });
  })();

  // 6 — Gauntlet
  (function () {
    var m = mk(92, 14);
    m.row(13, 0, 91, '#');
    m.s(2, 12, 'S');
    m.s(6, 12, 'o'); m.s(9, 11, 'o');
    m.row(12, 12, 13, '^'); m.s(13, 9, 'o');
    m.s(16, 12, '*');
    m.s(20, 12, 'D');
    for (var r3 = 8; r3 <= 11; r3++) m.row(r3, 23, 31, '#');
    m.s(26, 12, 'o'); m.s(29, 12, 'o');
    m.s(34, 12, 'P');
    m.s(36, 12, '*');
    m.s(38, 12, 'o');
    m.s(40, 8, '#'); m.s(40, 10, 'y');                         // a pendulum: time it
    m.col(46, 10, 12, '#'); m.col(47, 10, 12, '#'); m.s(46, 7, 'o');
    // a spring up to a ledge
    m.s(52, 13, 'B'); m.row(7, 50, 55, '='); m.s(53, 6, 'o');
    m.row(13, 58, 60, '.'); m.s(59, 9, 'o');
    m.s(64, 12, '#'); m.s(74, 12, '#'); m.s(69, 12, 'x');
    m.s(77, 12, '*');
    m.s(79, 12, 'D');
    for (var r4 = 8; r4 <= 11; r4++) m.row(r4, 82, 88, '#');
    m.s(85, 12, 'o');
    m.s(88, 12, 'E');
    L.push({ name: 'Gauntlet', par: 140, map: m.out() });
  })();


  function thick(m, a, b, top, bottom) { for (var r = top; r <= bottom; r++) m.row(r, a, b, '#'); }

  // 7 — Low Road (starts small)
  (function () {
    var m = mk(70, 12);
    m.row(11, 0, 69, '#');
    m.s(2, 10, 'S');
    thick(m, 6, 18, 6, 9);                                    // tunnel: only a small ball fits
    m.s(9, 10, 'o'); m.s(14, 10, 'o');
    m.s(22, 10, 'P');
    m.s(24, 10, '*');
    m.col(27, 8, 10, '#'); m.col(28, 8, 10, '#'); m.s(27, 6, 'o');
    m.s(32, 10, 'D');
    thick(m, 35, 45, 6, 9);
    m.s(38, 10, 'o'); m.s(42, 10, 'o');
    m.s(48, 10, 'P');
    m.s(50, 10, '*');
    m.row(10, 53, 54, '^'); m.s(54, 7, 'o');
    m.row(11, 58, 59, '.'); m.s(59, 8, 'o');
    m.s(65, 10, 'E');
    L.push({ name: 'Low Road', par: 70, size: 'small', map: m.out() });
  })();

  // 8 — Springs (vertical; ride the bounce blocks up, alternating sides)
  (function () {
    var m = mk(16, 24);
    m.row(23, 0, 15, '#');
    m.s(1, 22, 'S');
    m.s(3, 23, 'B');
    m.row(18, 1, 10, '='); m.s(8, 18, 'B'); m.s(3, 17, 'o'); m.s(5, 17, 'o');
    m.row(13, 2, 11, '='); m.s(4, 13, 'B'); m.s(8, 12, 'o'); m.s(10, 12, 'o');
    m.row(8, 3, 12, '='); m.s(9, 8, 'B'); m.s(5, 7, 'o'); m.s(7, 7, 'o');
    m.row(3, 4, 13, '='); m.s(11, 2, 'E'); m.s(7, 2, 'o');
    m.s(5, 22, '*');
    L.push({ name: 'Springs', par: 80, map: m.out() });
  })();

  // 9 — Cross Stitch
  (function () {
    var m = mk(90, 14);
    m.row(13, 0, 89, '#');
    m.s(2, 12, 'S'); m.s(6, 12, 'o');
    m.row(12, 14, 15, '^'); m.s(15, 9, 'o');
    m.s(18, 12, '*');
    m.s(22, 12, 'D');
    thick(m, 25, 33, 8, 11);
    m.s(28, 12, 'o'); m.s(31, 12, 'o');
    m.s(36, 12, 'P');
    m.s(40, 12, '#'); m.s(50, 12, '#'); m.s(45, 12, 'x'); m.s(45, 9, 'o');
    m.row(13, 54, 55, '.'); m.s(55, 10, 'o');
    m.s(58, 12, '*');
    m.s(60, 12, 'D');
    thick(m, 63, 70, 8, 11);
    m.s(66, 12, 'o'); m.s(69, 12, 'o');
    m.s(73, 12, 'P');
    m.col(77, 10, 12, '#'); m.col(78, 10, 12, '#'); m.s(77, 7, 'o');
    m.s(84, 8, '#'); m.s(84, 10, 'y');
    m.s(88, 12, 'E');
    L.push({ name: 'Cross Stitch', par: 110, map: m.out() });
  })();

  // 10 — Breath Held (starts small)
  (function () {
    var m = mk(110, 14);
    m.row(13, 0, 109, '#');
    m.s(2, 12, 'S');
    thick(m, 5, 22, 8, 11);
    m.s(9, 12, 'o'); m.s(14, 12, 'o'); m.s(19, 12, 'o');
    m.s(26, 12, 'P'); m.s(28, 12, '*');
    m.row(12, 31, 33, '^'); m.s(32, 9, 'o');
    m.col(38, 10, 12, '#'); m.col(39, 10, 12, '#'); m.s(38, 7, 'o');
    m.s(43, 12, 'D');
    thick(m, 46, 56, 8, 11);
    m.s(50, 12, 'o'); m.s(54, 12, 'o');
    m.s(59, 12, 'P'); m.s(61, 12, '*');
    m.s(65, 13, 'B'); m.row(7, 63, 68, '='); m.s(66, 6, 'o');
    m.s(72, 12, '#'); m.s(82, 12, '#'); m.s(77, 12, 'x'); m.s(77, 9, 'o');
    m.row(13, 86, 88, '.'); m.s(87, 10, 'o');
    [93, 99].forEach(function (c) { m.s(c, 8, '#'); m.s(c, 10, 'y'); });
    m.s(96, 12, 'o');
    m.s(106, 12, 'E');
    L.push({ name: 'Breath Held', par: 150, size: 'small', map: m.out() });
  })();

  window.BOUNCE_LEVELS = L;
})();
