(() => {
  // ---------- setup ----------
  // Phones held upright get a tall scene; everything else gets a wide one.
  const portrait = matchMedia('(orientation: portrait)').matches;
  const W = portrait ? 180 : 320;       // tiny "real" resolution; CSS scales it up
  const H = portrait ? 320 : 180;
  const WATER = Math.round(H * .89);    // y where the river begins
  const TEXT_CY = Math.round(WATER * .35);   // vertical centre of the lettering
  const TAU = Math.PI * 2;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ===== EASY THINGS TO TWEAK =====
  const GAP = 4.3;        // seconds between each line of the message
  const FINALE = 18;      // finale length in seconds (try 10 for a shorter one)
  // The message lives in LINES further down.

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const hint = document.getElementById('hint');
  function setHint(text, show) {
    if (text) hint.textContent = text;
    hint.classList.toggle('hide', !show);
  }

  // ---------- the photo memories (pixel-art PNGs sitting next to index.html) ----------
  const PHOTOS = [
    { file: 'memory1.png', cap: 'before us' },
    { file: 'memory2.png', cap: 'that look' },
    { file: 'memory3.png', cap: 'and then us' },
    { file: 'memory4.png', cap: 'always you' }
  ];
  const SHOW_FOR = 4.6;                       // seconds each photo stays up
  PHOTOS.forEach(p => { p.img = new Image(); p.img.onload = () => { p.ok = true; }; p.img.src = p.file; });
  const memEl = document.getElementById('memory');
  const memCv = document.getElementById('memcanvas');
  const memCap = document.getElementById('memcap');
  const mctx = memCv.getContext('2d');

  function showPhoto(i) {
    const list = PHOTOS.filter(p => p.ok);
    if (i >= list.length) {
      memEl.classList.remove('show');
      state = 'idle';
      autoT = 2;
      before(1.2, () => setHint('tap to play again', true));
      return;
    }
    const im = list[i].img, w = im.naturalWidth, h = im.naturalHeight;
    memCv.width = w; memCv.height = h;
    const sc = Math.min(innerWidth * .78 / w, innerHeight * .56 / h);
    const s = sc >= 2 ? Math.floor(sc) : sc;               // whole-number pixels when there is room
    memCv.style.width = Math.round(w * s) + 'px';
    memCv.style.height = Math.round(h * s) + 'px';
    memCap.textContent = list[i].cap;
    const tmp = document.createElement('canvas');
    [16, 9, 6, 4, 2, 1].forEach((k, n) => after(n * .13, () => {   // blocky -> sharp, like a photo developing
      tmp.width = Math.max(1, Math.ceil(w / k));
      tmp.height = Math.max(1, Math.ceil(h / k));
      const t = tmp.getContext('2d');
      t.imageSmoothingEnabled = true;
      t.drawImage(im, 0, 0, tmp.width, tmp.height);
      mctx.imageSmoothingEnabled = false;
      mctx.clearRect(0, 0, w, h);
      mctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, 0, 0, w, h);
    }));
    memEl.classList.add('show');
    after(SHOW_FOR - .7, () => memEl.classList.remove('show'));
    after(SHOW_FOR, () => showPhoto(i + 1));
  }

  function fit() {
    let s = Math.min(innerWidth / W, innerHeight / H);
    if (s >= 2) s = Math.floor(s);          // whole-number scaling = perfect pixels
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
  }
  addEventListener('resize', fit);
  fit();
  // rotating the phone switches layouts, so just reload
  matchMedia('(orientation: portrait)').addEventListener('change', () => location.reload());

  // ---------- helpers ----------
  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const cityRand = mulberry32(20261218);            // same skyline every time
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- sky (dithered gradient + moon) ----------
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const SKY_STOPS = [[0, '#04021a'], [.38, '#110736'], [.68, '#2f0f4d'], [.88, '#6e2260'], [1, '#c4496b']]
    .map(([p, h]) => [p, hex(h)]);

  function skyAt(t) {
    for (let i = 1; i < SKY_STOPS.length; i++) {
      if (t <= SKY_STOPS[i][0]) {
        const [p0, c0] = SKY_STOPS[i - 1], [p1, c1] = SKY_STOPS[i];
        return mix(c0, c1, (t - p0) / (p1 - p0));
      }
    }
    return SKY_STOPS[SKY_STOPS.length - 1][1];
  }

  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return [c, g];
  };

  const [sky, sg] = mk();
  (function buildSky() {
    const LEVELS = 14;
    const pal = Array.from({ length: LEVELS }, (_, i) => rgb(skyAt(i / (LEVELS - 1))));
    for (let y = 0; y < WATER; y++) {
      const v = (y / (WATER - 1)) * (LEVELS - 1);
      const lo = Math.floor(v);
      for (let x = 0; x < W; x++) {
        const thr = (BAYER[y & 3][x & 3] + .5) / 16;
        sg.fillStyle = pal[Math.min(LEVELS - 1, lo + ((v - lo) > thr ? 1 : 0))];
        sg.fillRect(x, y, 1, 1);
      }
    }
    // crescent moon with a dithered glow
    const mx = W - 34, my = Math.round(WATER * .13), R = 9;
    for (let dy = -17; dy <= 17; dy++) {
      for (let dx = -17; dx <= 17; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > R * R && d2 <= 17 * 17 && ((dx + dy) & 1) === 0) {
          sg.globalAlpha = .12 * (1 - Math.sqrt(d2) / 17);
          sg.fillStyle = '#f4efd0';
          sg.fillRect(mx + dx, my + dy, 1, 1);
        }
      }
    }
    sg.globalAlpha = 1;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy <= R * R) {
          const bx = dx + 4, by = dy - 2;           // bite out of the disc
          if (bx * bx + by * by > 8 * 8) {
            sg.fillStyle = (dx + dy) % 5 === 0 ? '#d9d2a8' : '#f4efd0';
            sg.fillRect(mx + dx, my + dy, 1, 1);
          }
        }
      }
    }
  })();

  // ---------- stars ----------
  const stars = Array.from({ length: 80 }, () => ({
    x: Math.floor(Math.random() * W),
    y: Math.floor(Math.random() * WATER * .62),
    ph: Math.random() * TAU,
    sp: rnd(1, 3.2),
    c: Math.random() < .3 ? '#cfd8ff' : '#ffffff',
    big: Math.random() < .08
  }));

  // ---------- city ----------
  const WIN_COLORS = ['#ffd27a', '#ffd27a', '#ffb84d', '#ffe9b0', '#8fe3ff'];
  const allWindows = [];
  const beacons = [];
  const hs = H / 180;                                  // taller skyline on tall screens

  function makeLayer(o) {
    const [c, g] = mk();
    const r = cityRand;
    let x = -Math.floor(r() * 8);
    while (x < W) {
      const w = Math.floor(o.minW + r() * (o.maxW - o.minW));
      const h = Math.floor((o.minH + r() * (o.maxH - o.minH)) * hs);
      const top = WATER - h;
      g.fillStyle = o.color;
      g.fillRect(x, top, w, h);

      let roof = top;
      if (r() < .35 && w > 10) {                         // stepped crown
        const sw = Math.floor(w * .5), sh = 3 + Math.floor(r() * 5);
        g.fillRect(x + Math.floor((w - sw) / 2), top - sh, sw, sh);
        roof = top - sh;
      }
      if (r() < .3) {                                     // antenna
        const ax = x + Math.floor(w / 2), ah = 4 + Math.floor(r() * 8);
        g.fillRect(ax, roof - ah, 1, ah);
        if (o.beacons) beacons.push({ x: ax, y: roof - ah - 1, ph: r() * TAU });
      }
      if (o.edge) {                                       // faint rim light on the left wall
        g.fillStyle = o.edge;
        g.fillRect(x, top, 1, h);
      }
      if (o.windows) {
        for (let wy = top + 3; wy + o.wh <= WATER - 2; wy += o.sy) {
          for (let wx = x + 2; wx + o.ww <= x + w - 2; wx += o.sx) {
            if (r() < .8) {
              allWindows.push({
                x: wx, y: wy, w: o.ww, h: o.wh,
                on: r() < o.density,
                c: o.dim ? o.dim : WIN_COLORS[Math.floor(r() * WIN_COLORS.length)]
              });
            }
          }
        }
      }
      x += w + (r() < .3 ? 1 : 0);
    }
    return c;
  }

  const [city, cg] = mk();
  cg.drawImage(makeLayer({ minW: 8,  maxW: 18, minH: 34, maxH: 70, color: '#27114a', edge: '#3a1d63',
                           windows: true, ww: 1, wh: 1, sx: 3, sy: 4, density: .18, dim: '#6a4aa8', beacons: true }), 0, 0);
  cg.drawImage(makeLayer({ minW: 12, maxW: 22, minH: 22, maxH: 56, color: '#150a33', edge: '#24124a',
                           windows: true, ww: 1, wh: 2, sx: 3, sy: 5, density: .45, beacons: true }), 0, 0);
  cg.drawImage(makeLayer({ minW: 16, maxW: 30, minH: 10, maxH: 34, color: '#07041a',
                           windows: true, ww: 2, wh: 2, sx: 4, sy: 5, density: .55 }), 0, 0);

  // ---------- river (flipped, darkened copy of sky + city) ----------
  const [water, wg] = mk();
  wg.save();
  wg.beginPath();
  wg.rect(0, WATER, W, H - WATER);
  wg.clip();
  wg.translate(0, 2 * WATER);
  wg.scale(1, -1);
  wg.drawImage(sky, 0, 0);
  wg.drawImage(city, 0, 0);
  wg.restore();
  wg.fillStyle = 'rgba(6,4,28,.55)';
  wg.fillRect(0, WATER, W, H - WATER);

  // ---------- pixel lettering ----------
  // 5x7 glyphs. '1' = a firework spark.
  const FONT = {
    A: ['01110','10001','10001','11111','10001','10001','10001'],
    C: ['01111','10000','10000','10000','10000','10000','01111'],
    E: ['11111','10000','10000','11110','10000','10000','11111'],
    H: ['10001','10001','10001','11111','10001','10001','10001'],
    I: ['01110','00100','00100','00100','00100','00100','01110'],
    J: ['00111','00010','00010','00010','00010','10010','01100'],
    L: ['10000','10000','10000','10000','10000','10000','11111'],
    M: ['10001','11011','10101','10101','10001','10001','10001'],
    N: ['10001','11001','10101','10011','10001','10001','10001'],
    O: ['01110','10001','10001','10001','10001','10001','01110'],
    P: ['11110','10001','10001','11110','10000','10000','10000'],
    R: ['11110','10001','10001','11110','10100','10010','10001'],
    S: ['01111','10000','10000','01110','00001','00001','11110'],
    T: ['11111','00100','00100','00100','00100','00100','00100'],
    U: ['10001','10001','10001','10001','10001','10001','01110'],
    V: ['10001','10001','10001','10001','10001','01010','00100'],
    Y: ['10001','10001','01010','00100','00100','00100','00100'],
    '0': ['01110','10001','10011','10101','11001','10001','01110'],
    '1': ['00100','01100','00100','00100','00100','00100','01110'],
    '2': ['01110','10001','00001','00010','00100','01000','11111'],
    '3': ['11110','00001','00001','01110','00001','00001','11110'],
    '4': ['00010','00110','01010','10010','11111','00010','00010'],
    '5': ['11111','10000','11110','00001','00001','10001','01110'],
    '6': ['00110','01000','10000','11110','10001','10001','01110'],
    '7': ['11111','00001','00010','00100','01000','01000','01000'],
    '8': ['01110','10001','10001','01110','10001','10001','01110'],
    '9': ['01110','10001','10001','01111','00001','00010','01100'],
    '^': ['01010','11111','11111','11111','01110','00100','00000']   // heart
  };

  function rowCells(str, yOff) {
    const cells = [];
    let x = 0;
    for (const ch of str.toUpperCase()) {
      if (ch === ' ') { x += 4; continue; }
      const g = FONT[ch];
      if (!g) { x += 6; continue; }
      for (let y = 0; y < 7; y++)
        for (let i = 0; i < 5; i++)
          if (g[y][i] === '1') cells.push([x + i, y + yOff]);
      x += 6;
    }
    return { cells, width: x - 1 };
  }

  // '|' splits a line in two on tall (phone) screens and becomes a space on wide ones
  function glyphCells(str) {
    const rows = (portrait ? str.split('|') : [str.replace('|', ' ')]).map((t, i) => rowCells(t, i * 11));
    const width = Math.max(...rows.map(r => r.width));
    const cells = [];
    rows.forEach(r => {
      const off = Math.floor((width - r.width) / 2);
      r.cells.forEach(([x, y]) => cells.push([x + off, y]));
    });
    return { cells, width, height: rows.length * 7 + (rows.length - 1) * 4 };
  }

  // ===== THE MESSAGE (capitals and digits; ^ makes a heart; | splits a line on phones) =====
  const LINES = [
    { t: 'HAPPY',           pal: ['#fff6d8', '#f2c46d'] },
    { t: '7TH|MONTHSARYY', pal: ['#ffe3ec', '#ff7aa8'] },
    { t: 'MY LOVEEE',         pal: ['#ffe4d6', '#ff8f6b'] },
    { t: 'JANELLE',         pal: ['#fffbe6', '#f2c46d'], big: true },
    { t: 'I LOVE YOUUUU ^',    pal: ['#ffd9e0', '#e8436a'] },
    { t: 'VERY VERY|MUCHIEE',  pal: ['#f3e6ff', '#b48cff'] }
  ].map(l => ({ ...l, ...glyphCells(l.t) }));

  const baseScale = Math.max(1, Math.floor((W - 8) / Math.max(...LINES.filter(l => !l.big).map(l => l.width))));
  LINES.forEach(l => {
    l.scale = l.big ? Math.min(baseScale + 1, Math.floor((W - 8) / l.width)) : baseScale;
  });

  // ---------- fireworks ----------
  const PALS = [
    ['#fff6d8', '#f2c46d'],   // champagne
    ['#ffe3ec', '#ff7aa8'],   // rose
    ['#ffe4d6', '#ff8f6b'],   // coral
    ['#f3e6ff', '#b48cff'],   // lilac
    ['#e6f6ff', '#7ec8ff'],   // ice
    ['#ffd9e0', '#e8436a']    // wine
  ];
  const TYPES = ['peony', 'peony', 'double', 'ring', 'willow', 'heart'];
  const ROCKET_G = 60;
  const DARK = [30, 8, 40];

  const rockets = [];
  const parts = [];
  const letters = [];
  const flash = { a: 0, c: [255, 255, 255] };
  const timers = [];
  const after = (s, fn) => timers.push({ t: s, fn });

  let state = 'idle';            // idle -> message -> finale -> idle
  let finaleT = 0, finaleAcc = 0, autoT = .6, clock = 0, winAcc = 0, farT = 1, meteorT = 5, curBox = null;
  const meteors = [];

  function launch(tx, ty, o = {}) {
    const x = tx ?? rnd(W * .14, W * .86);
    const sx = clamp(x + rnd(-12, 12), 4, W - 4);
    const y0 = WATER - 2;
    const top = clamp(ty ?? rnd(WATER * .15, WATER * .48), 14, WATER - 30);
    const vy = -Math.sqrt(2 * ROCKET_G * (y0 - top));
    const T = -vy / ROCKET_G;
    rockets.push({
      x: sx, y: y0, vx: (x - sx) / T, vy,
      trail: [], pal: o.pal || pick(PALS), type: o.type || pick(TYPES), text: o.text || null
    });
  }

  function burst(x, y, pal, type, S = 1, dim = 1) {
    if (!calm && S === 1) { flash.a = .15; flash.c = hex(pal[1]); }
    let core = hex(pal[0]), edge = hex(pal[1]);
    const make = (vx, vy, o = {}) => parts.push(Object.assign({
      x, y, vx: vx * S, vy: vy * S, dim, age: 0, life: rnd(1.2, 1.8), drag: 1.3, grav: 34,
      core, edge, trail: [], tl: 4, big: Math.random() < .3
    }, o));

    if (type === 'peony' || type === 'double') {
      const n = 80;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rnd(-.05, .05), s = rnd(38, 52);
        make(Math.cos(a) * s, Math.sin(a) * s, { crackle: Math.random() < .18 });
      }
      if (type === 'double') {
        const p2 = pick(PALS.filter(p => p !== pal));
        core = hex(p2[0]); edge = hex(p2[1]);
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * TAU, s = rnd(20, 26);
          make(Math.cos(a) * s, Math.sin(a) * s, { life: rnd(1, 1.4) });
        }
      }
    } else if (type === 'ring') {
      const n = 48, tilt = rnd(.3, 1), rot = rnd(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, s = 50;
        const ux = Math.cos(a) * s, uy = Math.sin(a) * s * tilt;
        make(ux * Math.cos(rot) - uy * Math.sin(rot), ux * Math.sin(rot) + uy * Math.cos(rot),
             { drag: 1.5, grav: 20, life: rnd(1.2, 1.5), big: true });
      }
    } else if (type === 'willow') {
      core = hex('#fff1b8'); edge = hex('#ffb02e');
      for (let i = 0; i < 70; i++) {
        const a = rnd(0, TAU), s = rnd(20, 46);
        make(Math.cos(a) * s, Math.sin(a) * s,
             { life: rnd(2.2, 3.2), drag: 1.6, grav: 24, tl: 9, flicker: true, big: false });
      }
    } else if (type === 'heart') {
      const n = 52, k = 4;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        make(hx * k, hy * k, { drag: 2.2, grav: 10, life: rnd(1.5, 1.8), big: true });
      }
    }
  }

  // A rocket reaches the top and the sparks fly out to form the letters.
  function spawnText(line, ox, oy) {
    const sc = line.scale;
    const size = sc >= 3 ? sc - 1 : sc;               // little gaps between sparks when big enough
    const sx = Math.round(W / 2 - (line.width * sc) / 2);
    const sy = Math.round(TEXT_CY - (line.height * sc) / 2);
    const core = hex(line.pal[0]), edge = hex(line.pal[1]);
    const cs = rgb(core), es = rgb(edge);
    curBox = { x0: sx - 18, x1: sx + line.width * sc + 18, y0: sy - 18, y1: sy + line.height * sc + 22 };
    const add = (tx, ty, sz, delay, hs) => letters.push({
      ox, oy, tx, ty, age: -delay, tin: rnd(.75, 1), hold: rnd(1.6, 2), fade: rnd(.7, 1),
      size: sz, core, edge, cs, hs: hs || es
    });
    for (const [gx, gy] of line.cells) {               // letters fade from light to colour, top to bottom
      add(sx + gx * sc + (sc - size) / 2, sy + gy * sc + (sc - size) / 2, size, rnd(0, .15),
          rgb(mix(core, edge, gy / Math.max(6, line.height - 1))));
    }
    // a thin flourish under the words: dotted line, a diamond, two sparkles
    const fy = sy + line.height * sc + 5, half = Math.round(line.width * sc * .3), cx = Math.round(W / 2);
    const plus = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let dx = 6; dx <= half; dx += 3) { add(cx - dx, fy, 1, rnd(.3, .6)); add(cx + dx, fy, 1, rnd(.3, .6)); }
    plus.forEach(([a, b]) => add(cx + a, fy + b, 1, .4, cs));
    [-half - 5, half + 5].forEach(dx => plus.forEach(([a, b]) => add(cx + dx + a, fy + b, 1, .5, cs)));
    for (let i = 0; i < 26; i++) {                    // a small glittery pop at the centre
      const an = rnd(0, TAU), v = rnd(15, 40);
      parts.push({
        x: ox, y: oy, vx: Math.cos(an) * v, vy: Math.sin(an) * v, age: 0, life: rnd(.4, .8),
        drag: 2, grav: 10, core, edge, trail: [], tl: 2
      });
    }
    if (!calm) { flash.a = .12; flash.c = edge; }
  }

  // small, dim bursts far away, to give the sky depth (kept clear of the words)
  function farBurst() {
    for (let t = 0; t < 8; t++) {
      const x = rnd(W * .06, W * .94), y = rnd(WATER * .1, WATER * .5), b = curBox;
      if (state === 'message' && b && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) continue;
      burst(x, y, pick(PALS), pick(['peony', 'ring', 'heart', 'willow']), rnd(.35, .5), .6);
      return;
    }
  }

  // ---------- the show ----------
  function startShow() {
    state = 'message';
    setHint('', false);
    LINES.forEach((ln, i) => after(i * GAP, () => launch(W / 2, TEXT_CY, { text: ln, pal: ln.pal })));
    const flight = Math.sqrt((2 * (WATER - 2 - TEXT_CY)) / ROCKET_G);
    after((LINES.length - 1) * GAP + flight + 2.4, startFinale);
  }

  function startFinale() {
    state = 'finale';
    curBox = null;
    finaleT = 0;
    finaleAcc = 0;
    for (let i = 0; i < 5; i++) after(i * .15, () => launch());
    // the big closing volley of willows and doubles across the whole sky
    after(FINALE - 2.4, () => {
      for (let i = 0; i < 8; i++) {
        after(i * .1, () => launch(W * (.12 + .76 * (i / 7)), rnd(WATER * .15, WATER * .35),
                                   { type: i % 2 ? 'willow' : 'double' }));
      }
    });
  }

  function update(dt) {
    // timers
    for (let i = timers.length - 1; i >= 0; i--) {
      timers[i].t -= dt;
      if (timers[i].t <= 0) { const fn = timers[i].fn; timers.splice(i, 1); fn(); }
    }

    if (state === 'idle' || state === 'memories') {    // gentle show while waiting, and behind the photos
      autoT -= dt;
      if (autoT <= 0) {
        if (Math.random() < .22) {
          for (let i = 0; i < 3; i++) after(i * .28, () => launch());
          autoT = rnd(2.4, 3.6);
        } else {
          launch();
          autoT = rnd(.7, 1.7) * (calm ? 1.8 : 1);
        }
      }
    } else if (state === 'finale') {                   // builds and builds
      finaleT += dt;
      const rate = finaleT < 3 ? 2 : finaleT < 9 ? 3.5 : finaleT < 14 ? 5.5 : 9;
      finaleAcc += rate * dt;
      while (finaleAcc >= 1) {
        finaleAcc -= 1;
        if (rockets.length < 16) launch();
      }
      if (finaleT >= FINALE) {
        autoT = 3;
        if (PHOTOS.some(p => p.ok)) {
          state = 'memories';
          after(1.5, () => showPhoto(0));
        } else {
          state = 'idle';
          after(4, () => setHint('tap to play again', true));
        }
      }
    }

    // distant bursts + the odd shooting star
    farT -= dt;
    if (farT <= 0 && state !== 'idle') {
      farT = state === 'finale' ? rnd(.5, 1) : rnd(.9, 1.7);
      farBurst();
    }
    meteorT -= dt;
    if (meteorT <= 0) {
      meteorT = rnd(7, 14);
      meteors.push({ x: rnd(0, W * .6), y: rnd(2, WATER * .2), vx: rnd(70, 95), vy: rnd(25, 40), age: 0 });
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.age += dt; m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.age > 1.1) meteors.splice(i, 1);
    }

    // rockets
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.vy += ROCKET_G * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.trail.unshift([r.x, r.y]);
      if (r.trail.length > 8) r.trail.pop();
      if (parts.length < 1600) {
        parts.push({                                   // little embers falling off the rocket
          x: r.x, y: r.y, vx: rnd(-6, 6), vy: rnd(5, 15), age: 0, life: rnd(.25, .5),
          drag: 1, grav: 30, core: [255, 233, 168], edge: [255, 159, 28], trail: [], tl: 0
        });
      }
      if (r.vy > -8) {
        if (r.text) spawnText(r.text, r.x, r.y);
        else burst(r.x, r.y, r.pal, r.type);
        rockets.splice(i, 1);
      }
    }

    // particles
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age >= p.life) {
        if (p.crackle) {
          for (let k = 0; k < 3; k++) {
            parts.push({
              x: p.x, y: p.y, vx: rnd(-16, 16), vy: rnd(-16, 16), age: 0, life: .22,
              drag: 3, grav: 0, core: [255, 255, 255], edge: [255, 255, 255], trail: [], tl: 0
            });
          }
        }
        parts.splice(i, 1);
        continue;
      }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.trail.unshift([p.x, p.y]);
      if (p.trail.length > p.tl) p.trail.pop();
    }

    // lettering sparks
    for (let i = letters.length - 1; i >= 0; i--) {
      const p = letters[i];
      p.age += dt;
      if (p.age > p.tin + p.hold + p.fade) { letters.splice(i, 1); continue; }
      if (p.age > p.tin && p.age < p.tin + p.hold && Math.random() < .003 && parts.length < 1600) {
        parts.push({                                   // the odd spark drips off the letters
          x: p.tx, y: p.ty, vx: rnd(-4, 4), vy: rnd(0, 8), age: 0, life: rnd(.3, .6),
          drag: 1, grav: 25, core: p.core, edge: p.edge, trail: [], tl: 0
        });
      }
    }

    flash.a = Math.max(0, flash.a - dt * .35);

    // twinkling windows
    winAcc += dt;
    while (winAcc > .12) {
      winAcc -= .12;
      const w = allWindows[Math.floor(Math.random() * allWindows.length)];
      if (w) w.on = !w.on || Math.random() < .5;
    }
  }

  // ---------- drawing ----------
  function plot(x, y, a, col, refl, size = 1) {
    let px = Math.floor(x), py = Math.floor(y);
    if (refl) {
      if (py >= WATER) return;
      py = 2 * WATER - py;
      if (py >= H) return;
      px += Math.round(Math.sin(clock * 9 + py * .8));   // shimmer
      a *= .32;
    } else if (py >= WATER) return;
    ctx.globalAlpha = a;
    ctx.fillStyle = col;
    ctx.fillRect(px, py, size, size);
  }

  function colorAt(p, f) {
    if (f < .14) return rgb(p.core);
    const k = clamp((f - .5) / .5, 0, 1);
    return rgb(mix(p.edge, DARK, k * .7));
  }

  function lpos(p, age) {
    const k = clamp(age / p.tin, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);                  // fast out, gentle landing
    return [p.ox + (p.tx - p.ox) * e, p.oy + (p.ty - p.oy) * e];
  }

  function drawLetters(refl) {
    for (const p of letters) {
      if (p.age < 0) continue;
      const arrived = p.age >= p.tin;
      const fp = arrived ? clamp((p.age - p.tin - p.hold) / p.fade, 0, 1) : 0;
      if (arrived && fp === 0 && Math.random() < .1) continue;     // twinkle
      let [x, y] = lpos(p, p.age);
      if (fp > 0) y += fp * fp * 12;                                // sparks drift down as they fade
      const a = Math.ceil((1 - fp) * 4) / 4;
      const hot = p.age < p.tin + .25 || Math.random() < .08;
      const col = hot ? p.cs : p.hs;
      if (!arrived) {
        for (let k = 1; k <= 3; k++) {
          const q = lpos(p, Math.max(0, p.age - k * .035));
          plot(q[0], q[1], .5 / k, col, refl);
        }
      }
      plot(x, y, a, col, refl, p.size);
    }
  }

  function drawFireworks(refl) {
    for (const r of rockets) {
      for (let k = 1; k < r.trail.length; k++) {
        plot(r.trail[k][0], r.trail[k][1], (1 - k / r.trail.length) * .8, '#ffe2a0', refl);
      }
      plot(r.x, r.y, 1, '#ffffff', refl);
    }
    for (const p of parts) {
      const f = p.age / p.life;
      if (p.flicker && Math.random() < .3) continue;
      const a = Math.ceil((1 - f * f) * 4) / 4 * (p.dim || 1);   // stepped fade = crunchy pixels
      const col = colorAt(p, f);
      for (let k = 1; k < p.trail.length; k++) {
        plot(p.trail[k][0], p.trail[k][1], a * (1 - k / p.trail.length) * .55, col, refl);
      }
      plot(p.x, p.y, a, col, refl, p.big && f < .22 ? 2 : 1);
    }
    drawLetters(refl);
    ctx.globalAlpha = 1;
  }

  // two people and a lantern in a little boat on the river
  function drawBoat() {
    const bx = Math.round(W * .16 + Math.sin(clock * .2) * 2);
    const by = WATER + Math.round((H - WATER) * .3) + Math.round(Math.sin(clock * 1.1) * .6);
    const R = (x, y, w, h, c, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.fillRect(bx + x, by + y, w, h); };
    const lit = .8 + .2 * Math.sin(clock * 7) * Math.random();
    R(0, 0, 22, 1, '#5a4380'); R(1, 1, 20, 1, '#150a2c'); R(3, 2, 16, 1, '#150a2c');   // hull
    R(5, -5, 5, 5, '#6b3a6b'); R(8, -8, 3, 3, '#6b3a6b');                               // her
    R(12, -5, 5, 5, '#3b4a86'); R(11, -8, 3, 3, '#3b4a86');                             // him, heads together
    R(10, -2, 2, 1, '#f2c7a5');                                                         // holding hands
    R(16, -5, 1, 5, '#c98a5a'); R(13, -8, 1, 3, '#f2c7a5');                             // lantern light on his side
    R(19, -9, 1, 9, '#4a3566'); R(18, -12, 3, 1, '#a8601a'); R(18, -11, 3, 3, '#ffd27a', lit);
    for (let i = 0; i < 6; i++) R(19 + Math.round(Math.sin(clock * 3 + i)), 4 + i, 1, 1, '#ffd27a', .35 - i * .05);
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0);

    // stars
    for (const s of stars) {
      const tw = Math.sin(clock * s.sp + s.ph) * .5 + .5;
      ctx.globalAlpha = Math.ceil((.35 + .65 * tw) * 3) / 3;
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x, s.y, 1, 1);
      if (s.big && tw > .6) {
        ctx.globalAlpha = .5;
        ctx.fillRect(s.x - 1, s.y, 3, 1);
        ctx.fillRect(s.x, s.y - 1, 1, 3);
      }
    }
    ctx.globalAlpha = 1;

    for (const m of meteors) {
      for (let k = 0; k < 9; k++) {
        plot(m.x - m.vx * k * .012, m.y - m.vy * k * .012, (1 - k / 9) * Math.min(1, (1.1 - m.age) * 2), '#ffffff', false);
      }
    }
    ctx.globalAlpha = 1;
    drawFireworks(false);                                  // behind the skyline
    ctx.drawImage(city, 0, 0);

    // lit windows (+ faint reflections)
    for (const w of allWindows) {
      if (!w.on) continue;
      ctx.globalAlpha = 1;
      ctx.fillStyle = w.c;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      const ry = 2 * WATER - w.y - w.h;
      if (ry < H) {
        ctx.globalAlpha = .18;
        ctx.fillRect(w.x, ry, w.w, w.h);
      }
    }
    // blinking red beacons
    ctx.fillStyle = '#ff4d5e';
    for (const b of beacons) {
      ctx.globalAlpha = Math.sin(clock * 2.2 + b.ph) > .3 ? 1 : .15;
      ctx.fillRect(b.x, b.y, 1, 1);
    }
    ctx.globalAlpha = 1;

    // river
    ctx.drawImage(water, 0, 0);
    drawFireworks(true);
    ctx.fillStyle = '#a98bff';
    for (let i = 0; i < 9; i++) {
      const y = WATER + 2 + i * 2, w = 6 + ((i * 7) % 9);
      if (y >= H) break;
      const x = Math.floor(((clock * (5 + i * 2) + i * 57) % (W + w)) - w);
      ctx.globalAlpha = .1;
      ctx.fillRect(x, y, w, 1);
    }

    drawBoat();

    // light from the latest burst washes over the scene
    if (flash.a > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.round(flash.a * 40) / 40;
      ctx.fillStyle = rgb(flash.c);
      ctx.fillRect(0, 0, W, WATER);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  // ---------- input: one tap starts everything ----------
  addEventListener('pointerdown', e => {
    if (state === 'idle') {
       bgMusic.play().catch(err => console.log('Music playback failed:', err));
      startShow();
    } else if (state === 'finale') {                       // extra rockets wherever you tap
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      if (x >= 0 && x <= W && y >= 0 && y <= H) launch(x, y);
    }
  });

  // ---------- main loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    clock += dt;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();