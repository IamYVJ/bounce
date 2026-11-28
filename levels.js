/* Bounce — level data
 *
 * Each level: { name, par (seconds), map: [rows of text] }.
 *
 * Legend
 *   .  empty            #  solid tile        =  one-way platform
 *   B  bounce block     ^  floor spike       v  ceiling spike
 *   o  ring             +  extra life        *  checkpoint
 *   x  patroller (left/right)   y  patroller (up/down)
 *   S  start            E  exit (opens when every ring is collected)
 *
 * Authoring limits (tile = 32px; derived from the physics constants):
 *   - A jump clears a step up to 2 tiles high. 3 tiles needs a B.
 *   - A flat gap up to 4 tiles wide is clearable at full speed.
 *   - A B launches up to ~5 tiles.
 *   - A 1-tile-high tunnel is passable (the ball is 24px across).
 *   - Ceiling spikes 3 rows above the floor surface are safe to roll under,
 *     but a jump there is fatal.
 */
(function () {
  'use strict';

  // Small grid builder for the larger levels.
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

  // 1 — First Light
  L.push({
    name: 'First Light', par: 45,
    map: [
      '........................................................',
      '........................................................',
      '........................................................',
      '........................................................',
      '........................................................',
      '........................................................',
      '........................................................',
      '........................................................',
      '..............o.....o.....oo...............o............',
      '....................##....................====..........',
      '..S...o...o..###....##.........*....^..o....^^......E...',
      '##########################..############################'
    ]
  });

  // 2 — Steps
  L.push({
    name: 'Steps', par: 70,
    map: [
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................o...............................',
      '....................................###########.................',
      '.............o..o.......o...o...##....vvvvvvv......oo....o......',
      '.........##########.............##......................===.....',
      '.S..o...###########......x......##......o.o.....*...........E...',
      '###################..##########B##################....##########'
    ]
  });

  // 3 — Ascent (vertical climb)
  (function () {
    var m = mk(40, 24);
    m.row(23, 0, 39, '#');
    var P = [[3, 8, 21], [11, 16, 19], [19, 24, 17], [27, 32, 15], [19, 24, 13],
             [11, 16, 11], [3, 8, 9], [11, 16, 7], [19, 24, 5], [27, 32, 3]];
    P.forEach(function (p) {
      m.row(p[2], p[0], p[1], '=');
      m.s(((p[0] + p[1]) >> 1), p[2] - 1, 'o');
    });
    m.s(2, 22, 'S');
    m.s(11, 10, '*');
    m.s(14, 6, '^').s(15, 6, '^');
    // shortcut: a bounce block on the floor, to a side ledge
    m.s(36, 22, 'B');
    m.row(17, 34, 38, '=');
    m.s(36, 16, 'o');
    m.s(30, 2, 'E');
    L.push({ name: 'Ascent', par: 75, map: m.out() });
  })();

  // 4 — Low Ceiling
  (function () {
    var m = mk(90, 12);
    m.row(11, 0, 89, '#');
    m.row(11, 48, 51, '.');
    m.s(2, 10, 'S');
    // corridor one: roll, don't jump
    m.row(7, 10, 24, '#'); m.row(8, 10, 24, 'v');
    [14, 18, 22].forEach(function (c) { m.s(c, 10, 'o'); });
    // spikes with a ring arc
    m.row(10, 30, 31, '^'); m.s(30, 8, 'o'); m.s(31, 8, 'o');
    m.s(27, 10, '*');
    // two patrollers between bumpers
    m.s(35, 10, '#'); m.s(46, 10, '#');
    m.s(39, 10, 'x'); m.s(43, 10, 'x');
    // pit
    m.s(49, 8, 'o'); m.s(50, 8, 'o');
    m.s(53, 10, '*');
    // corridor two
    m.row(7, 56, 66, '#'); m.row(8, 56, 66, 'v');
    [58, 61, 64].forEach(function (c) { m.s(c, 10, 'o'); });
    m.s(67, 10, '*');
    // open run with patrollers and ledges
    m.s(68, 10, '#'); m.s(76, 10, '#'); m.s(84, 10, '#');
    m.s(72, 10, 'x'); m.s(80, 10, 'x');
    m.row(9, 71, 75, '='); m.s(73, 8, 'o');
    m.row(9, 79, 83, '='); m.s(81, 8, 'o');
    m.s(87, 10, 'E');
    L.push({ name: 'Low Ceiling', par: 85, map: m.out() });
  })();

  // 5 — Spring
  (function () {
    var m = mk(80, 16);
    m.row(15, 0, 79, '#');
    [[20, 23], [40, 43], [60, 63]].forEach(function (p) { m.row(15, p[0], p[1], '.'); });
    [18, 19, 38, 39, 58, 59].forEach(function (c) { m.s(c, 15, 'B'); });
    [21, 22, 41, 42, 61, 62].forEach(function (c) { m.s(c, 9, 'o'); });
    m.s(2, 14, 'S');
    m.s(6, 14, 'o'); m.s(10, 14, 'o');
    // pendulum patrollers
    [28, 50, 70].forEach(function (c) { m.s(c, 6, '#'); m.s(c, 10, 'y'); });
    m.s(26, 14, '*'); m.s(46, 14, '*'); m.s(66, 14, '*');
    // spikes with an arc
    m.s(53, 14, '^'); m.s(54, 14, '^'); m.s(54, 12, 'o');
    // extra life ledge
    m.row(13, 33, 36, '='); m.s(34, 12, '+'); m.s(35, 12, 'o');
    m.s(74, 14, 'o');
    m.s(77, 14, 'E');
    L.push({ name: 'Spring', par: 90, map: m.out() });
  })();

  // 6 — Long Way Round
  (function () {
    var m = mk(120, 16);
    m.row(15, 0, 119, '#');
    m.s(2, 14, 'S');
    // ledge stairs up to the deck (passable from below)
    m.row(13, 3, 5, '='); m.row(11, 8, 10, '='); m.row(9, 12, 14, '=');
    // the deck splits the world into an upper and a lower route
    m.row(8, 16, 100, '#');
    m.row(8, 53, 56, '.');
    // upper route
    [20, 26, 32, 38, 62, 75, 92, 98].forEach(function (c) { m.s(c, 7, 'o'); });
    m.s(48, 7, '^'); m.s(49, 7, '^'); m.s(48, 5, 'o');
    m.s(64, 7, '*');
    m.s(66, 7, '#'); m.s(78, 7, '#'); m.s(72, 7, 'x');
    m.s(58, 8, 'B'); m.row(4, 57, 60, '='); m.s(59, 3, 'o');
    // lower route
    [30, 50, 80, 90, 108, 112].forEach(function (c) { m.s(c, 14, 'o'); });
    m.s(40, 14, '^'); m.s(41, 14, '^'); m.s(40, 12, 'o');
    m.s(45, 14, '*');
    m.s(58, 14, '#'); m.s(70, 14, '#'); m.s(64, 14, 'x');
    m.s(116, 14, 'E');
    L.push({ name: 'Long Way Round', par: 150, map: m.out() });
  })();

  // 7 — Needlework
  (function () {
    var m = mk(100, 12);
    m.row(11, 0, 99, '#');
    m.s(2, 10, 'S');
    m.s(10, 10, '*');
    // spike bed with one-tile ledges
    m.row(10, 12, 35, '^');
    [14, 20, 26, 32].forEach(function (c) { m.s(c, 10, '#'); m.s(c + 1, 10, '#'); });
    [18, 24, 30].forEach(function (c) { m.s(c, 8, 'o'); });
    m.s(38, 10, '*');
    // one-tile-high tunnel
    m.row(9, 42, 54, '#');
    m.s(46, 10, 'o'); m.s(50, 10, 'o');
    // patrollers on ledges over a pit
    m.row(11, 56, 80, '.');
    m.row(9, 58, 64, '#'); m.row(9, 68, 74, '#'); m.row(9, 77, 80, '#');
    m.s(61, 8, 'x'); m.s(71, 8, 'x');
    m.s(66, 6, 'o'); m.s(78, 7, 'o');
    m.s(82, 10, '*');
    // gaps and a spike
    m.s(83, 10, '^');
    m.row(11, 85, 88, '.'); m.row(11, 92, 95, '.');
    [86, 87, 93, 94].forEach(function (c) { m.s(c, 8, 'o'); });
    m.s(98, 10, 'E');
    L.push({ name: 'Needlework', par: 110, map: m.out() });
  })();

  // 8 — Last Ring
  (function () {
    var m = mk(140, 20);
    m.row(19, 0, 139, '#');
    m.s(1, 18, 'S');
    // the shaft
    [[3, 7, 17], [10, 14, 15], [3, 7, 13], [10, 14, 11], [3, 7, 9], [10, 14, 7]].forEach(function (p) {
      m.row(p[2], p[0], p[1], '=');
      m.s((p[0] + p[1]) >> 1, p[2] - 1, 'o');
    });
    // the run
    m.row(6, 15, 139, '#');
    m.row(6, 56, 59, '.'); m.row(6, 112, 115, '.');
    [18, 21, 28, 47].forEach(function (c) { m.s(c, 5, 'o'); });
    m.s(24, 5, '+');
    m.s(34, 5, '^'); m.s(35, 5, '^'); m.s(34, 3, 'o');
    m.s(40, 5, '#'); m.s(51, 5, '#'); m.s(44, 5, 'x');
    m.s(57, 4, 'o'); m.s(58, 4, 'o');
    m.s(62, 6, 'B'); m.s(62, 1, 'o');
    m.s(66, 5, '*');
    // low corridor
    m.row(2, 70, 90, '#'); m.row(3, 70, 90, 'v');
    [74, 80, 86].forEach(function (c) { m.s(c, 5, 'o'); });
    // the guarded ring
    m.s(98, 0, '#'); m.s(98, 3, 'y');
    m.s(96, 5, '*');
    m.row(2, 100, 110, '#'); m.row(3, 100, 110, 'v');
    m.s(105, 5, 'o'); m.s(108, 5, 'o');
    m.s(113, 4, 'o'); m.s(114, 4, 'o');
    m.s(118, 5, '*');
    m.s(121, 5, '#'); m.s(128, 5, '#'); m.s(124, 5, 'x'); m.s(126, 5, 'o');
    m.s(133, 5, 'E');
    L.push({ name: 'Last Ring', par: 200, map: m.out() });
  })();

  window.BOUNCE_LEVELS = L;
})();
