(() => {
  // ---------- setup ----------
  const W = 320, H = 180;          // the tiny "real" resolution; CSS scales it up
  const WATER = 160;               // y where the river begins
  const TAU = Math.PI * 2;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  function fit() {
    let s = Math.min(innerWidth / W, innerHeight / H);
    if (s >= 2) s = Math.floor(s);          // whole-number scaling = perfect pixels
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
  }
  addEventListener('resize', fit);
  fit();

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
    const mx = 252, my = 34, R = 9;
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

  function makeLayer(o) {
    const [c, g] = mk();
    const r = cityRand;
    let x = -Math.floor(r() * 8);
    while (x < W) {
      const w = Math.floor(o.minW + r() * (o.maxW - o.minW));
      const h = Math.floor(o.minH + r() * (o.maxH - o.minH));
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

  // ---------- fireworks ----------
  const PALS = [
    ['#fff3b0', '#ffb703'],   // gold
    ['#ffd6e8', '#ff2e88'],   // pink
    ['#d6fbff', '#2ec4ff'],   // cyan
    ['#e6ffd6', '#5eff7a'],   // green
    ['#f1dcff', '#a855ff'],   // violet
    ['#ffe1d1', '#ff5a36']    // ember red
  ];
  const TYPES = ['peony', 'peony', 'double', 'ring', 'willow', 'heart'];
  const ROCKET_G = 60;
  const DARK = [30, 8, 40];

  const rockets = [];
  const parts = [];
  const flash = { a: 0, c: [255, 255, 255] };
  const timers = [];
  const after = (s, fn) => timers.push({ t: s, fn });

  function launch(tx, ty) {
    const x = tx ?? rnd(45, W - 45);
    const sx = clamp(x + rnd(-14, 14), 4, W - 4);
    const y0 = WATER - 2;
    const top = clamp(ty ?? rnd(26, 78), 18, 120);
    const vy = -Math.sqrt(2 * ROCKET_G * (y0 - top));
    const T = -vy / ROCKET_G;
    rockets.push({
      x: sx, y: y0, vx: (x - sx) / T, vy,
      trail: [], pal: pick(PALS), type: pick(TYPES)
    });
  }

  function burst(x, y, pal, type) {
    if (!calm) { flash.a = .15; flash.c = hex(pal[1]); }
    let core = hex(pal[0]), edge = hex(pal[1]);
    const make = (vx, vy, o = {}) => parts.push(Object.assign({
      x, y, vx, vy, age: 0, life: rnd(1.2, 1.8), drag: 1.3, grav: 34,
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

  function update(dt) {
    // timers
    for (let i = timers.length - 1; i >= 0; i--) {
      timers[i].t -= dt;
      if (timers[i].t <= 0) { timers[i].fn(); timers.splice(i, 1); }
    }
    // auto show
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
    // rockets
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.vy += ROCKET_G * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.trail.unshift([r.x, r.y]);
      if (r.trail.length > 8) r.trail.pop();
      parts.push({                                     // little embers falling off the rocket
        x: r.x, y: r.y, vx: rnd(-6, 6), vy: rnd(5, 15), age: 0, life: rnd(.25, .5),
        drag: 1, grav: 30, core: [255, 233, 168], edge: [255, 159, 28], trail: [], tl: 0
      });
      if (r.vy > -8) {
        burst(r.x, r.y, r.pal, r.type);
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
    // sky flash decay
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
  let clock = 0, autoT = .6, winAcc = 0;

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
      const a = Math.ceil((1 - f * f) * 4) / 4;           // stepped fade = crunchy pixels
      const col = colorAt(p, f);
      for (let k = 1; k < p.trail.length; k++) {
        plot(p.trail[k][0], p.trail[k][1], a * (1 - k / p.trail.length) * .55, col, refl);
      }
      plot(p.x, p.y, a, col, refl, p.big && f < .22 ? 2 : 1);
    }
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
      const x = Math.floor(((clock * (5 + i * 2) + i * 57) % (W + w)) - w);
      ctx.globalAlpha = .1;
      ctx.fillRect(x, y, w, 1);
    }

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

  // ---------- input ----------
  canvas.addEventListener('pointerdown', e => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    launch(x, y);
  });
  addEventListener('keydown', e => {
    if (e.code === 'Space') {
      e.preventDefault();
      for (let i = 0; i < 10; i++) after(i * .12, () => launch());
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
