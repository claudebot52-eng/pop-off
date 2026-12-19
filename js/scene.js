// POP OFF - pixel art: dusk desert sky behind everything, the balloon, the burst. All drawn in code, no image files.
(function () {
  const PO = window.PO = window.PO || {}, PX = 4;
  const SKY = ['#140b2e', '#1d0f40', '#2c1356', '#45186a', '#6a1f78', '#962779', '#c93a78', '#ee5b6c', '#fb8a5c', '#fdb863', '#fdd98a'];
  const CAMEL = ['...........##.', '..........####', '....##....##..', '...####..###..', '..###########.', '.###########..', '.###########..', '.#.#.....#.#..', '.#.#.....#.#..', '.#.#.....#.#..'];
  const PALM = ['..##...##..', '.####.####.', '##..###..##', '#...###...#', '....##.....', '....##.....', '.....##....', '.....##....', '.....##....', '....###....'];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd() * .5, p: rnd() * 6.28, big: rnd() < .15 }));
  const sky = document.getElementById('sky'), still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function bitmap(c, rows, x, y, col) { c.fillStyle = col; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') c.fillRect(x + i, y + j, 1, 1); }); }
  function drawSky(t) {
    if (!sky) return; const W = Math.ceil(innerWidth / PX), H = Math.ceil(innerHeight / PX); if (sky.width !== W || sky.height !== H) { sky.width = W; sky.height = H; }
    const c = sky.getContext('2d'), hz = Math.round(H * .74), band = hz / SKY.length;
    for (let i = 0; i < SKY.length; i++) {                                      // banded sky, checkerboard where two bands meet
      const y0 = Math.round(i * band), y1 = Math.round((i + 1) * band); c.fillStyle = SKY[i]; c.fillRect(0, y0, W, y1 - y0);
      if (i) { c.fillStyle = SKY[i - 1]; for (let x = 0; x < W; x += 2) { c.fillRect(x, y0, 1, 1); c.fillRect(x + 1, y0 + 1, 1, 1); } }
    }
    for (const s of stars) { const a = still ? 1 : .5 + .5 * Math.sin(t / 900 + s.p); if (a < .35) continue; c.fillStyle = a > .8 ? '#fff6dc' : '#b79fd6'; const x = Math.floor(s.x * W), y = Math.floor(s.y * hz); c.fillRect(x, y, 1, 1); if (s.big && a > .8) { c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); } }
    const sx = Math.round(W * .7), sr = Math.round(Math.min(W * .2, H * .13)); c.fillStyle = '#fff0b8';                                     // low sun
    for (let y = -sr; y <= 0; y++) { const w = Math.round(Math.sqrt(sr * sr - y * y)); c.fillRect(sx - w, hz + y, w * 2, 1); }
    const dune = (col, base, amp, f, ph) => { c.fillStyle = col; for (let x = 0; x < W; x++) { const y = Math.round(base - amp * Math.sin(x / W * f + ph) - amp * .4 * Math.sin(x / W * f * 2.3 + ph * 2)); c.fillRect(x, y, 1, H - y); } };
    dune('#8a2c6c', hz + 1, H * .018, 5, 1); dune('#541c5c', hz + H * .05, H * .028, 4, 3.4);
    const cy = Math.round(hz + H * .05 - H * .028 * Math.sin(.2 * 4 + 3.4) - H * .0112 * Math.sin(.2 * 9.2 + 6.8));
    bitmap(c, CAMEL, Math.round(W * .2) - 7, cy - 9, '#2a1040'); bitmap(c, PALM, Math.round(W * .2) - 22, cy - 9, '#2a1040');
    dune('#1c0c30', hz + H * .13, H * .03, 3.2, 5.2);
  }
  let last = 0; function loop(t) { if (t - last > 220) { last = t; drawSky(t); } if (!still) requestAnimationFrame(loop); }
  addEventListener('resize', () => drawSky(performance.now())); drawSky(0); if (!still) requestAnimationFrame(loop);

  const COL = [{ a: '#ff5d8f', b: '#c22f6a', c: '#ffc2d6' }, { a: '#37d6c0', b: '#17968f', c: '#c9fff4' }, { a: '#ffb84a', b: '#c97a12', c: '#ffe9bd' }, { a: '#a98bff', b: '#6a4fd0', c: '#e3d9ff' }];
  // frac 0..1 = how full. who = 0 or 1 picks the colour. Canvas is 36 x 40 "pixels".
  PO.balloon = function (cv, frac, who, shake) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, k = COL[(who | 0) % 4], t = performance.now();
    c.clearRect(0, 0, W, H); const r = 5 + Math.max(0, Math.min(1, frac)) * 10.5, cx = W / 2 + (shake ? Math.round(Math.sin(t / 28)) : 0), cy = 16.5 + (shake ? 0 : Math.round(Math.sin(t / 600)));
    for (let y = -16; y <= 18; y++) for (let x = -16; x <= 16; x++) {
      const d = Math.hypot(x, y * .9); if (d > r) continue;
      c.fillStyle = d > r - 1.2 ? '#1c0c30' : Math.hypot(x - r * .25, y * .9 - r * .25) > r * .95 && d < r - 1.2 ? k.c : Math.hypot(x + r * .3, y * .9 + r * .3) > r * 1.02 ? k.b : k.a;
      c.fillRect(Math.round(cx + x - .5), Math.round(cy + y - .5), 1, 1);
    }
    const by = Math.round(cy + r / .9); c.fillStyle = '#1c0c30'; c.fillRect(Math.round(cx) - 2, by, 3, 1); c.fillRect(Math.round(cx) - 1, by - 1, 1, 1); c.fillStyle = k.b; c.fillRect(Math.round(cx) - 1, by, 1, 1);
    c.fillStyle = '#fff3d6'; for (let y = by + 1; y < H; y++) c.fillRect(Math.round(cx - 1 + Math.sin(y / 2.2 + t / 500) * .9), y, 1, 1);
  };
  PO.burst = function (cv, who) {
    const c = cv.getContext('2d'), k = COL[(who | 0) % 4], cx = cv.width / 2, cy = cv.height / 2; c.clearRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, far = i % 2 ? 11 : 15; for (let d = 4; d < far; d++) { c.fillStyle = d > far - 3 ? '#fff3d6' : i % 3 ? k.a : '#fdb863'; c.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * .8), 1, 1); } }
    c.fillStyle = k.b; [[-2, 1], [3, -2], [1, 3], [-4, -3]].forEach(([x, y]) => c.fillRect(cx + x, cy + y, 2, 1));
  };
  // Player characters: falcon, camel, desert fox, oryx. # outline, a body (player colour), b light, e eye, y beak.
  const AV = [
    ['....####....', '...#aaaa#...', '..#aeaaea#..', '..#aayyaa#..', '.#aabbbbaa#.', '#aabbbbbbaa#', '#aabbbbbbaa#', '#aabbbbbbaa#', '.#aabbbbaa#.', '..#aaaaaa#..', '...#y##y#...', '...yy..yy...'],
    ['.##......##.', '#aa#....#aa#', '#aa######aa#', '.#aaaaaaaa#.', '.#aeaaaaea#.', '.#aaaaaaaa#.', '.#aabbbbaa#.', '.#abbbbbba#.', '.#ab#bb#ba#.', '.#abbbbbba#.', '..#abbbba#..', '...######...'],
    ['#..........#', '##........##', '#a#......#a#', '#aa######aa#', '#aaaaaaaaaa#', '#aeaaaaaaea#', '#aaaaaaaaaa#', '.#bbaaaabb#.', '.#bbb##bbb#.', '..#bbbbbb#..', '...#bbbb#...', '....####....'],
    ['.#........#.', '.#........#.', '.#........#.', '..#......#..', '.##a####a##.', '#aaaaaaaaaa#', '.#beaaaaeb#.', '.#bbaaaabb#.', '..#aabbaa#..', '..#ab##ba#..', '...#bbbb#...', '....####....'],
  ];
  PO.avatar = (kind, who) => { const k = COL[(who | 0) % 4], col = { '#': '#1c0c30', a: k.a, b: k.c, e: '#1c0c30', y: '#fdb863' };
    return `<svg class="avsvg" viewBox="0 0 12 12" shape-rendering="crispEdges">${AV[kind % AV.length].map((r, y) => [...r].map((ch, x) => ch === '.' ? '' : `<rect x="${x}" y="${y}" width="1" height="1" fill="${col[ch]}"/>`).join('')).join('')}</svg>`; };
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  PO.heart = (on) => `<svg class="hrt" viewBox="0 0 7 6" shape-rendering="crispEdges">${HEART.map((r, y) => [...r].map((ch, x) => ch === '#' ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${on ? (x < 3 && y === 1 && x > 0 ? '#ffc2d6' : '#ff5d8f') : '#4a2a66'}"/>` : '').join('')).join('')}</svg>`;
})();
