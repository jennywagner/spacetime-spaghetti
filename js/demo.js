// Spacetime Spaghetti — 52-second demo, drawn live on a canvas (no video file, no sound).
// It opens from the "Demo" button in the How panel.
//
// Change the timing in T (seconds) and the few words in WORDS.
// Part 1: a flat grid of light rays and light fronts; a galaxy curves it; one flash follows the curved grid; A arrives first, B 417 days later;
// then the two images on the sky, and a glide into the app.
// The picture is drawn on a 1280 × 720 sheet and scaled to the screen; sizes below are on that sheet.
// Part 1 uses the real twin quasar Q0957+561:
//   image positions from Hubble (CASTLES survey): A = (0, 0), B = (+1.229″ E, −6.048″ N), lens galaxy G1 = (+1.406″ E, −5.027″ N);
//   A and B are about equally bright; a flicker of A is seen again in B 417 ± 3 days later (Kundić et al. 1997).
// Part 2 shows the app; its images are computed with the same physics as the app (PHYS from physics.js).
(() => {
  const P = PHYS;
  const W = 1280, H = 720, DUR = 52;

  // ---------------- timeline (seconds) ----------------
  const T = {
    title: [0, 1.5],
    grid: [1.5, 3.4],         // you, the quasar and a flat grid of light rays and light fronts appear
    test: [3.4, 5.6],         // a test flash in empty space: straight lines, one front reaches you
    mass: [5.6, 8.8],         // the galaxy appears and the grid bends around it
    delay: [8.8, 17.6],       // one flash; its front follows the bent grid; A arrives first, B 417 days later (slow motion)
    flash: 8.8, go: 9.1, arriveA: 12.4, arriveB: 15.9,
    sky: [17.6, 20.5],        // what we see on the sky: two images (real positions)
    trans: [20.5, 23.0],      // you, the galaxy and the quasar glide into the app's side view
    phone: [23.0, 23.4],      // the app
    drag: [23.4, 27.4],       // drag the lens plane
    lens: [27.4, 33.9],       // tap Lens, see the lens choices, squash it: four images
    source: [33.9, 37.9],     // tap Source, see the source choices
    move: [37.9, 44.9],       // drag the source and watch the images change
    big: [44.9, 47.4],        // Sky: big pictures
    nums: [47.4, 49.9],       // Numbers
    end: [49.9, 52]
  };
  const WORDS = {
    title: 'Spacetime Spaghetti', empty: 'Empty space: a flat grid', straight: 'Light goes straight', curve: 'Mass curves spacetime',
    flash: 'One flash', bend: 'Mass bends and delays light', later: '417 days later!', sky: 'What we see', app: 'Now make your own!',
    drag: 'Drag', tap: 'Tap', pickL: 'Pick a lens', squash: 'Ellipticity', pickS: 'Pick a source', move: 'Drag the source', change: 'Images change',
    big: 'Look closer', nums: 'Read', end: 'Your turn!'
  };
  const C = { tomato: '#B8321F', noodle: '#F6CF57', cream: '#FFF4DC', ink: '#1E1A17', night: '#06081A', sky: '#BFE0FF', moon: '#F3EEDF', meat: '#7A3B22' };

  // ---------------- helpers ----------------
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const seg = (t, [a, b]) => clamp((t - a) / (b - a));
  const ease = x => x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
  const lerp = (a, b, x) => a + (b - a) * x;
  const inS = (t, [a, b]) => t >= a && t < b;
  const fade = (t, a, b, f = 0.3) => seg(t, [a, a + f]) * (1 - seg(t, [b - f, b]));   // fade in at a, out at b
  let ctx;
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function text(s, x, y, size, col, font = 'Bangers', align = 'center', stroke = true) {
    ctx.font = (font === 'Bangers' ? '' : '700 ') + size + 'px ' + (font === 'Bangers' ? 'Bangers, Impact, sans-serif' : '"Comic Neue", sans-serif');
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size / 6); ctx.strokeStyle = C.ink; ctx.strokeText(s, x, y); }
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  function bubble(s, x, y, a = 1) {           // a word in a big yellow pill (always drawn on the screen sheet)
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '52px Bangers, Impact, sans-serif'; const w = ctx.measureText(s).width + 52;
    x = clamp(x, w / 2 + 10, W - w / 2 - 10); y = clamp(y, 44, H - 44);
    rr(x - w / 2 + 5, y - 36 + 5, w, 72, 36); ctx.fillStyle = C.ink; ctx.fill();
    rr(x - w / 2, y - 36, w, 72, 36); ctx.fillStyle = C.noodle; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke();
    text(s, x, y + 2, 52, C.ink, 'Bangers', 'center', false);
    ctx.restore();
  }
  function meatball(x, y, r, a = 1) {
    ctx.save(); ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 3);
    g.addColorStop(0, 'rgba(184,50,31,.55)'); g.addColorStop(1, 'rgba(184,50,31,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, 7); ctx.fill();
    const g2 = ctx.createRadialGradient(x - r * .3, y - r * .3, 2, x, y, r);
    g2.addColorStop(0, '#C9683F'); g2.addColorStop(1, '#6B2E19');
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = g2; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.fillStyle = '#4B2214'; for (const [dx, dy, s] of [[-.35, -.2, .16], [.3, .25, .13], [.15, -.4, .1]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, s * r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function quasar(x, y, r, glow = 0) {
    const R = r * (2.2 + 3 * glow);
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.25, 'rgba(191,224,255,.95)'); g.addColorStop(1, 'rgba(140,200,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - R * 0.9, y); ctx.lineTo(x + R * 0.9, y); ctx.moveTo(x, y - R * 0.9); ctx.lineTo(x, y + R * 0.9); ctx.stroke();
  }
  function earth(x, y, r) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#3E7FCB'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - r * .25, y - r * .15, r * .45, r * .3, -.5, 0, 7); ctx.fillStyle = '#2F7D43'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + r * .35, y + r * .35, r * .25, r * .18, .4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.lineWidth = 3.5; ctx.strokeStyle = C.ink; ctx.stroke();
  }
  function finger(x, y, press = 0, a = 1) {   // a fingertip; press 0..1 shows a ripple (screen sheet)
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    if (press > 0) { ctx.beginPath(); ctx.arc(x, y, 30 + 36 * press, 0, 7); ctx.strokeStyle = `rgba(246,207,87,${1 - press})`; ctx.lineWidth = 7; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(x, y, 28, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.fill(); ctx.lineWidth = 4.5; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.restore();
  }
  const STARS = Array.from({ length: 160 }, (_, i) => [((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * W, ((Math.sin(i * 78.233) * 12543.1) % 1 + 1) % 1 * H, (i % 3) * .6 + .8]);
  function space() {
    ctx.fillStyle = C.night; ctx.fillRect(0, 0, W, H);
    for (const [x, y, r] of STARS) { ctx.fillStyle = 'rgba(243,238,223,.5)'; ctx.fillRect(x, y, r, r); }
  }
  function checks(col1, col2) {              // tomato tablecloth, like the app header
    ctx.fillStyle = col1; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = col2;
    for (let x = 0; x < W; x += 80) ctx.fillRect(x, 0, 40, H);
    ctx.globalAlpha = 0.5; for (let y = 0; y < H; y += 80) ctx.fillRect(0, y, W, 40); ctx.globalAlpha = 1;
  }
  function logo(x, y, s) {                    // meatball with a noodle, as in the app header
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineCap = 'round';
    const p = new Path2D('M4 40 C14 8, 30 6, 34 22 S52 54, 60 18');
    ctx.lineWidth = 9; ctx.strokeStyle = C.ink; ctx.stroke(p); ctx.lineWidth = 5; ctx.strokeStyle = C.noodle; ctx.stroke(p);
    ctx.beginPath(); ctx.arc(32, 36, 14, 0, 7); ctx.fillStyle = C.meat; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.restore();
  }

  // ---------------- part 1: a grid of light rays and light fronts, bent and delayed by a mass ----------------
  // Side view (not to scale). Light from the far-away quasar (right) reaches the galaxy as parallel rays and travels left to you.
  // The grid is made of light itself:
  //   lines from right to left = light rays (paths of light),
  //   lines from top to bottom = light fronts: where one flash is at the same moment.
  // Empty space: a square grid. With the galaxy, every ray is traced through the galaxy's gravity
  // (refractive index n = 1 + 2GM/(c² √(r² + a²)), a Plummer sphere; bending angle k·b/(b² + a²), k = 4GM/c²).
  // Rays bend towards the mass and fronts lag behind near it (Shapiro delay). The front folds, so two rays, A and B,
  // reach you: B passes closer to the galaxy and arrives later. Bending and delay are exaggerated for the picture.
  const GR = { LX: 700, LY: 330, a: 50, X0: 1140, XEND: 40, xE: 150, sp: 48, bA: -4 * 48, bB: 2 * 48, db: 4, bMax: 300 };
  function trace(b, k) {                       // one ray, entering at the right edge at height b above (−) or below (+) the galaxy
    const { LX, LY, a } = GR, ds = 4;
    const nAt = (x, y) => 1 + 0.5 * k / Math.sqrt((x - LX) ** 2 + (y - LY) ** 2 + a * a);
    const grad = (x, y) => { const dx = x - LX, dy = y - LY, r2 = dx * dx + dy * dy + a * a, f = -0.5 * k / (r2 * Math.sqrt(r2)); return [f * dx, f * dy]; };
    let x = GR.X0, y = LY + b, px = -nAt(x, y), py = 0, T = 0;
    const X = [x], Y = [y], TT = [0];
    for (let i = 0; i < 600 && x > GR.XEND; i++) {      // midpoint steps: dr/ds = p/n, dp/ds = ∇n, travel time dT = n ds
      const n1 = nAt(x, y), g1 = grad(x, y);
      const xm = x + 0.5 * ds * px / n1, ym = y + 0.5 * ds * py / n1, pxm = px + 0.5 * ds * g1[0], pym = py + 0.5 * ds * g1[1];
      const nm = nAt(xm, ym), gm = grad(xm, ym);
      x += ds * pxm / nm; y += ds * pym / nm; px += ds * gm[0]; py += ds * gm[1];
      const nn = nAt(x, y), pl = Math.hypot(px, py); px *= nn / pl; py *= nn / pl;
      T += ds * nm; X.push(x); Y.push(y); TT.push(T);
    }
    return { X, Y, T: TT };
  }
  function atX(r, xq) {                         // height and travel time where a ray crosses x = xq
    let i = 1; while (i < r.X.length - 1 && r.X[i] > xq) i++;
    const f = (r.X[i - 1] - xq) / (r.X[i - 1] - r.X[i]);
    return { y: lerp(r.Y[i - 1], r.Y[i], f), T: lerp(r.T[i - 1], r.T[i], f) };
  }
  function atT(r, Tq) {                         // where the light on a ray is at travel time Tq (null if not on the ray)
    const n = r.T.length; if (Tq < 0 || Tq > r.T[n - 1]) return null;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.T[m] < Tq) lo = m; else hi = m; }
    const f = (Tq - r.T[lo]) / (r.T[hi] - r.T[lo] || 1);
    return [lerp(r.X[lo], r.X[hi], f), lerp(r.Y[lo], r.Y[hi], f)];
  }
  // the mass is chosen so that rays A and B (two grid lines) meet exactly at you
  const KL = (() => {
    let lo = 0, hi = 200;
    for (let it = 0; it < 50; it++) { const k = (lo + hi) / 2; if (atX(trace(GR.bA, k), GR.xE).y < atX(trace(GR.bB, k), GR.xE).y) lo = k; else hi = k; }
    return lo;
  })();
  const NR = Math.round(2 * GR.bMax / GR.db) + 1, iOf = b => Math.round((b + GR.bMax) / GR.db);
  const rayCache = new Map();
  function rays(s) {                            // all rays for a mass s × the full mass (0 = empty space)
    const key = Math.round(s * 400);
    if (rayCache.has(key)) return rayCache.get(key);
    const R = []; for (let i = 0; i < NR; i++) R.push(trace(-GR.bMax + i * GR.db, KL * key / 400));
    if (key === 0 || key === 400) rayCache.set(key, R);
    return R;
  }
  const R1 = rays(1), EY = atX(R1[iOf(GR.bA)], GR.xE).y;          // your height
  const TA = atX(R1[iOf(GR.bA)], GR.xE).T, TB = atX(R1[iOf(GR.bB)], GR.xE).T, TFLAT = GR.X0 - GR.xE;
  const E = { x: GR.xE, y: EY }, G = { x: GR.LX, y: GR.LY }, Q = { x: 1228, y: GR.LY };
  const GRID_B = []; for (let j = -5; j <= 6; j++) GRID_B.push(j * GR.sp);
  const FRONTS = []; for (let T0 = 30; T0 < 1240; T0 += GR.sp) FRONTS.push(T0);   // in empty space one front passes through you
  function front(R, Tq, draw) {                 // a light front: the points of all rays at travel time Tq, joined in order
    let prev = null;
    for (let i = 0; i < R.length; i++) {
      const p = atT(R[i], Tq);
      if (p && prev) {
        const st = Math.hypot(p[0] - prev[0], p[1] - prev[1]) / GR.db;     // how much the front is stretched here
        if (st < 25) draw(prev, p, Math.min(1, 1 / st));                     // light spread thin is faint
      }
      prev = p;
    }
  }
  function grid(R, a, reveal = 1) {             // the grid: rays (right to left) and fronts (top to bottom)
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.rect(lerp(GR.X0, 0, reveal), 0, W, H); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineWidth = 2.6;
    for (const b of GRID_B) {                    // each ray: faint where its light is spread thin (far from its neighbour ray)
      const i = iOf(b), r = R[i], nb = R[i + 1], bins = [[], [], [], []];
      for (let k = 1; k < r.X.length; k++) {
        const q = atT(nb, r.T[k]); if (!q) continue;
        const f = Math.min(1, GR.db / Math.max(1e-6, Math.hypot(q[0] - r.X[k], q[1] - r.Y[k])));
        bins[Math.min(3, Math.floor(f * 4))].push([r.X[k - 1], r.Y[k - 1]], [r.X[k], r.Y[k]]);
      }
      bins.forEach((segs, k) => {
        if (!segs.length) return;
        ctx.beginPath(); for (let m = 0; m < segs.length; m += 2) { ctx.moveTo(...segs[m]); ctx.lineTo(...segs[m + 1]); }
        ctx.strokeStyle = `rgba(191,224,255,${0.12 + 0.43 * (k + 1) / 4})`; ctx.stroke();
      });
    }
    for (const T0 of FRONTS) {
      const bins = [[], [], [], []];
      front(R, T0, (p, q, f) => bins[Math.min(3, Math.floor(f * 4))].push(p, q));
      bins.forEach((segs, k) => {
        if (!segs.length) return;
        ctx.beginPath(); for (let m = 0; m < segs.length; m += 2) { ctx.moveTo(...segs[m]); ctx.lineTo(...segs[m + 1]); }
        ctx.strokeStyle = `rgba(191,224,255,${0.12 + 0.43 * (k + 1) / 4})`; ctx.stroke();
      });
    }
    ctx.restore();
    // the light comes from far away: a break mark between the grid and the quasar
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = C.moon; ctx.lineWidth = 4;
    for (const dx of [-8, 8]) { ctx.beginPath(); ctx.moveTo(1176 + dx - 10, GR.LY + 22); ctx.lineTo(1176 + dx + 10, GR.LY - 22); ctx.stroke(); }
    ctx.restore();
  }
  function flashFront(R, Tq, a) {               // the flash: a bright front moving along the grid
    if (a <= 0) return;
    ctx.save(); ctx.lineCap = 'round';
    for (const [lw, col] of [[16, 'rgba(140,200,255,'], [6, 'rgba(255,255,255,']]) {
      ctx.lineWidth = lw;
      front(R, Tq, (p, q, f) => { ctx.strokeStyle = col + (a * Math.max(0.18, f) * (lw > 10 ? 0.45 : 1)) + ')'; ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.stroke(); });
    }
    ctx.restore();
  }
  function noodleTo(r, Tq, xStop) {            // a light path in noodle style, drawn as far as the light got
    const pts = [];
    for (let k = 0; k < r.X.length && r.T[k] <= Tq && r.X[k] >= xStop; k++) pts.push([r.X[k], r.Y[k]]);
    const p = atT(r, Tq); if (p && p[0] >= xStop) pts.push(p);
    if (pts.length < 2) return pts[pts.length - 1] || null;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [col, lw] of [[C.ink, 13], [C.noodle, 7]]) { ctx.beginPath(); pts.forEach((q, k) => k ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
    ctx.restore();
    return pts[pts.length - 1];
  }
  function pulse(x, y, a = 1) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 34);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.4, `rgba(191,224,255,${.9 * a})`); g.addColorStop(1, 'rgba(140,200,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 34, 0, 7); ctx.fill();
  }
  function ripple(t, t0) { if (t > t0 && t < t0 + 0.8) { ctx.beginPath(); ctx.arc(E.x, E.y, 40 + 60 * (t - t0) / 0.8, 0, 7); ctx.strokeStyle = `rgba(191,224,255,${1 - (t - t0) / 0.8})`; ctx.lineWidth = 6; ctx.stroke(); } }
  function dayBox(d, slow) {
    const bx = 40, by = 432, bw = 220, bh = 120;
    rr(bx + 6, by + 6, bw, bh, 20); ctx.fillStyle = C.ink; ctx.fill();
    rr(bx, by, bw, bh, 20); ctx.fillStyle = C.cream; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.save(); rr(bx, by, bw, bh, 20); ctx.clip(); ctx.fillStyle = C.tomato; ctx.fillRect(bx, by, bw, 36); ctx.restore();
    text('day', bx + bw / 2, by + 19, 28, C.cream, 'Comic', 'center', false);
    text(String(d), bx + bw / 2, by + 80, 68, C.ink, 'Bangers', 'center', false);
    if (slow > 0) { ctx.save(); ctx.globalAlpha *= slow; text('slow motion', bx + bw / 2, by + bh + 30, 30, C.moon, 'Comic', 'center'); ctx.restore(); }
  }
  // where the flash is (travel time on the rays) at time t: normal speed, slow motion between A and B, then normal again
  function flashT(t) {
    const v = TA / (T.arriveA - T.go);
    if (t < T.arriveA) return v * (t - T.go);
    if (t < T.arriveB) return lerp(TA, TB, (t - T.arriveA) / (T.arriveB - T.arriveA));
    return TB + v * (t - T.arriveB);
  }

  // the telescope view of Q0957+561 (north up, east left), real positions in arcsec
  const SKY = { x: 640, y: 318, r: 232, k: 30 };
  const IMG = { A: [0, 0], B: [1.229, -6.048], G1: [1.406, -5.027] };
  const MID = [(IMG.A[0] + IMG.B[0]) / 2, (IMG.A[1] + IMG.B[1]) / 2];
  const skyXY = ([ra, dec]) => [SKY.x - (ra - MID[0]) * SKY.k, SKY.y - (dec - MID[1]) * SKY.k];
  function skyView(a, glowA, glowB) {
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(SKY.x + 8, SKY.y + 8, SKY.r, 0, 7); ctx.fillStyle = C.ink; ctx.fill();
    ctx.beginPath(); ctx.arc(SKY.x, SKY.y, SKY.r, 0, 7); ctx.fillStyle = '#0B0F2E'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = C.moon; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(SKY.x, SKY.y, SKY.r - 3, 0, 7); ctx.clip();
    const [gx, gy] = skyXY(IMG.G1);
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 40);
    g.addColorStop(0, 'rgba(246,207,87,.95)'); g.addColorStop(.35, 'rgba(226,130,50,.7)'); g.addColorStop(1, 'rgba(184,50,31,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(gx, gy, 40, 32, 0.6, 0, 7); ctx.fill();
    for (const [k, gl] of [['A', glowA], ['B', glowB]]) {
      const [x, y] = skyXY(IMG[k]); quasar(x, y, 13, gl);
      text(k, x + 48, y - 30, 56, C.noodle);
    }
    // scale bar: 1 arcsecond
    ctx.strokeStyle = C.moon; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(SKY.x + 92, SKY.y + 160); ctx.lineTo(SKY.x + 92 + SKY.k, SKY.y + 160); ctx.stroke();
    text('1″', SKY.x + 92 + SKY.k / 2, SKY.y + 134, 36, C.moon, 'Comic', 'center');
    ctx.restore();
    text('Q0957+561', SKY.x, SKY.y + SKY.r + 42, 46, C.moon);
    ctx.restore();
  }

  function scene(t, gridA = 1, actors = true) {                // the side view with the grid, at time t (no words)
    space();
    const ap = ease(seg(t, [T.grid[0], T.grid[0] + 0.6]));
    const sMass = ease(seg(t, [T.mass[0] + 0.4, T.mass[0] + 2.6]));
    const R = rays(sMass);
    grid(R, gridA * ap, ease(seg(t, [T.grid[0] + 0.2, T.grid[1] - 0.2])));
    const mA = ease(seg(t, [T.mass[0], T.mass[0] + 0.6]));
    if (!actors) return R;
    if (mA > 0) meatball(G.x, G.y, 46 * mA, mA);
    ctx.save(); ctx.globalAlpha = ap;
    earth(E.x, E.y, 38); text('You', E.x, E.y + 72, 46, C.noodle);
    const fl = t > T.test[0] && t < T.test[0] + 0.8 ? Math.sin((t - T.test[0]) / 0.8 * Math.PI) : t > T.flash && t < T.flash + 0.8 ? Math.sin((t - T.flash) / 0.8 * Math.PI) : 0;
    quasar(Q.x, Q.y, 15, fl);
    ctx.restore();
    return R;
  }
  function part1(t) {
    const R = scene(t);
    // a test flash in empty space: the light goes straight, one front reaches you
    if (inS(t, [T.test[0] + 0.2, T.test[1]])) {
      const Tq = TFLAT * seg(t, [T.test[0] + 0.2, T.test[1] - 0.6]), a = 1 - seg(t, [T.test[1] - 0.4, T.test[1]]);
      ctx.save(); ctx.globalAlpha = a;
      const r = trace(E.y - GR.LY, 0), tip = noodleTo(r, Tq, E.x);
      flashFront(R, Tq, 1);
      if (tip && Tq < TFLAT) pulse(tip[0], tip[1]);
      ripple(t, T.test[1] - 0.6);
      ctx.restore();
    }
    // the real flash: the front follows the bent grid; A reaches you first, B later
    if (t >= T.go && t < T.delay[1]) {
      const Tq = flashT(t), a = 1 - seg(t, [T.delay[1] - 0.6, T.delay[1]]);
      ctx.save(); ctx.globalAlpha = a;
      flashFront(R, Tq, 1);
      ctx.restore();
    }
    if (t >= T.go) {
      const Tq = t < T.delay[1] ? flashT(t) : 1e9;
      for (const [b, arr, k, dy] of [[GR.bA, T.arriveA, 'A', -40], [GR.bB, T.arriveB, 'B', 44]]) {
        const r = R1[iOf(b)], tip = noodleTo(r, Tq, E.x);
        const atLens = atX(r, G.x);
        if (tip && tip[0] < G.x) text(k, G.x - 20, atLens.y + dy, 52, C.noodle);
        if (tip && t < arr + 0.3 && t < T.delay[1]) pulse(tip[0], tip[1], t < arr ? 1 : 1 - (t - arr) / 0.3);
        ripple(t, arr);
      }
    }
    if (t > T.arriveA && t < T.delay[1] + 0.3) {     // day counter, in slow motion between A and B
      ctx.save(); ctx.globalAlpha = seg(t, [T.arriveA, T.arriveA + 0.3]) * (1 - seg(t, [T.delay[1], T.delay[1] + 0.3]));
      dayBox(Math.round(417 * seg(t, [T.arriveA, T.arriveB])), fade(t, T.arriveA + 0.1, T.arriveB + 0.2));
      ctx.restore();
    }
    bubble(WORDS.empty, 640, 672, fade(t, T.grid[0] + 0.5, T.test[0] + 0.3));
    bubble(WORDS.straight, 640, 672, fade(t, T.test[0] + 0.3, T.test[1]));
    bubble(WORDS.curve, 640, 672, fade(t, T.mass[0] + 0.2, T.mass[1]));
    bubble(WORDS.flash, Q.x - 60, Q.y + 130, fade(t, T.flash, T.go + 1.2));
    bubble(WORDS.bend, 640, 672, fade(t, T.go + 0.6, T.arriveB));
    bubble(WORDS.later, 640, 672, fade(t, T.arriveB, T.delay[1]));
    // then: what we see on the sky
    const s = ease(seg(t, [T.sky[0], T.sky[0] + 0.6])) * (1 - ease(seg(t, [T.trans[0], T.trans[0] + 0.5])));
    if (s > 0) {
      ctx.fillStyle = `rgba(6,8,26,${0.72 * s})`; ctx.fillRect(0, 0, W, H);
      skyView(s, 0.35, 0.35);
      bubble(WORDS.sky, 200, SKY.y, fade(t, T.sky[0] + 0.4, T.sky[1] + 0.3));
    }
  }
  // from the explanation to the app: you, the galaxy and the quasar glide into the side view of the app
  let off = null, offCtx = null;
  function trans(t) {
    const p = ease(seg(t, [T.trans[0] + 0.3, T.trans[1] - 0.2]));
    if (t < T.trans[0] + 0.5) part1(t);                       // the sky view fades away
    else { scene(T.delay[1] + 1, 1 - ease(seg(t, [T.trans[0] + 0.3, T.trans[0] + 1.2])), false); }
    // the app, faded in, drawn into a second sheet
    if (!off || off.width !== ctx.canvas.width || off.height !== ctx.canvas.height) { off = document.createElement('canvas'); off.width = ctx.canvas.width; off.height = ctx.canvas.height; offCtx = off.getContext('2d'); }
    const main = ctx; ctx = offCtx; ctx.setTransform(main.getTransform()); ctx.clearRect(0, 0, W, H); part2(T.phone[0]); ctx = main;
    const a2 = ease(seg(t, [T.trans[0] + 0.5, T.trans[1] - 0.1]));
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a2; ctx.drawImage(off, 0, 0); ctx.restore();
    // the three actors move into their places in the app
    const S = stripPlaces();
    const q = (1 - p) * (1 - seg(t, [T.trans[1] - 0.3, T.trans[1]]));
    if (q > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, q * 3);
      quasar(lerp(Q.x, S.xS, p), lerp(Q.y, S.ay, p), lerp(15, 6, p));
      ctx.restore();
    }
    meatball(lerp(G.x, S.xL, p), lerp(G.y, S.ay, p), lerp(46, 9, p));
    earth(lerp(E.x, S.xE, p), lerp(E.y, S.ay, p), lerp(38, 13, p));
    ctx.save(); ctx.globalAlpha = 1 - seg(t, [T.trans[0] + 0.3, T.trans[0] + 0.8]); text('You', E.x, E.y + 72, 46, C.noodle); ctx.restore();
  }

  // ---------------- part 2: the app on a phone, with a camera that zooms in ----------------
  const PH = { x: 150, y: 70, w: 980, h: 580 };                              // phone body
  const SC = { x: PH.x + 50, y: PH.y + 40, w: PH.w - 100, h: PH.h - 80 };    // screen
  const STRIP = { x: SC.x + 12, y: SC.y + 12, w: SC.w - 24, h: 150 };
  const BOX1 = { x: SC.x + 12, y: SC.y + 176, s: 290 }, BOX2 = { x: SC.x + 314, y: SC.y + 176, s: 290 };
  const COL = { x: SC.x + 618, y: SC.y + 176 };
  const cache = new Map();
  function lensAt(zl, e) {
    const key = zl.toFixed(2) + '|' + e.toFixed(2);
    if (!cache.has(key)) cache.set(key, P.lens('sis', { sig: 250, eSIS: e }, P.cosmo(zl, 2)));
    return cache.get(key);
  }
  function imagesAt(L, bx, by, key) {
    const k = 'i' + key + '|' + bx.toFixed(3) + '|' + by.toFixed(3);
    if (!cache.has(k)) cache.set(k, P.images(L, bx, by).imgs);
    return cache.get(k);
  }
  // scripted settings over time
  const W_DRAG = [T.drag[0] + 1.0, T.drag[1] - 0.4];                // lens plane goes nearer and back
  const W_TAP = [T.lens[0] + 0.5, T.lens[0] + 1.1];                 // tap on "Lens"
  const W_MENU = [T.lens[0] + 1.0, T.lens[1] - 0.2];                // lens menu open
  const W_PICK = [T.lens[0] + 1.4, T.lens[0] + 2.9];                // the finger shows the three lenses
  const W_SQ = [T.lens[0] + 3.3, T.lens[0] + 5.6];                  // squash slider pulled
  const W_STAP = [T.source[0] + 0.3, T.source[0] + 0.9];            // tap on "Source"
  const W_SMENU = [T.source[0] + 0.8, T.source[1] - 0.2];           // source menu open
  const W_SPICK = [T.source[0] + 1.3, T.source[0] + 3.1];           // the finger shows the three sources
  const W_MOVE = [T.move[0] + 0.7, T.move[1] - 0.4];                // source moved
  function appState(t) {
    const d = seg(t, W_DRAG);
    let zl = 0.5 - 0.22 * Math.sin(Math.PI * ease(d));
    const sq = ease(seg(t, W_SQ));
    const e = 0.4 * sq;
    let bx = lerp(0.30, 0.04, sq), by = lerp(0.12, 0.03, sq);
    const mv = seg(t, W_MOVE);
    if (mv > 0) { const s = ease(mv), ang = 0.64 + 2.6 * s, r = 0.05 + 0.5 * Math.sin(Math.PI * s); bx = r * Math.cos(ang); by = r * 0.75 * Math.sin(ang); }   // out of the diamond and back
    // round the settings so that each step is computed only once
    return { zl: Math.round(zl * 100) / 100, e: Math.round(e * 50) / 50, bx: Math.round(bx * 200) / 200, by: Math.round(by * 200) / 200 };
  }
  // camera: [time, centre x, centre y, zoom]; it holds between keys and glides from one key to the next
  const CAM = [
    [T.phone[0], 640, 360, 1.0], [T.phone[1], 640, 360, 1.0],
    [T.drag[0] + 0.8, 640, STRIP.y + 86, 1.42], [T.drag[1] - 0.2, 640, STRIP.y + 86, 1.42],
    [T.lens[0] + 0.4, 640, 372, 1.24], [T.source[1], 640, 372, 1.24],
    [T.move[0] + 0.6, BOX1.x + 296, BOX1.y + 145, 1.72], [T.move[1] - 0.2, BOX1.x + 296, BOX1.y + 145, 1.72],
    [T.big[0] + 0.6, 640, 360, 1.12], [DUR, 640, 360, 1.12]
  ];
  function camAt(t) {
    let k = 0; while (k < CAM.length - 1 && CAM[k + 1][0] <= t) k++;
    const a = CAM[k], b = CAM[Math.min(k + 1, CAM.length - 1)];
    const f = b[0] > a[0] ? ease(clamp((t - a[0]) / (b[0] - a[0]))) : 0;
    return { x: lerp(a[1], b[1], f), y: lerp(a[2], b[2], f), s: lerp(a[3], b[3], f) };
  }
  function kappaImg(L, half) {                 // small picture of the lens mass, cached
    const k = 'k' + L.thE.toFixed(4) + '|' + L.q + '|' + half;
    if (cache.has(k)) return cache.get(k);
    const n = 140, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -half + (i + .5) * 2 * half / n, y = half - (j + .5) * 2 * half / n;
      const v = clamp((Math.log10(L.kappa(x, y)) + 1.3) / 2);
      const o = (j * n + i) * 4;
      d[o] = lerp(58, 246, v); d[o + 1] = lerp(20, 207, v ** 1.6); d[o + 2] = lerp(24, 87, v ** 2); d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); cache.set(k, c); return c;
  }
  function curve(pts, cx, cy, s, col, dash) {
    if (!pts || pts.length < 3) return;
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(cx + x * s, cy - y * s) : ctx.moveTo(cx + x * s, cy - y * s)); ctx.closePath();
    ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
  }
  function squares(st, L, box1, box2, trail) {
    const half = 2.2, halfS = 1.0;
    // lens plane: mass in red-yellow, images as blue dots
    ctx.save(); rr(box1.x, box1.y, box1.s, box1.s, 14); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.drawImage(kappaImg(L, half), box1.x, box1.y, box1.s, box1.s);
    const s = box1.s / (2 * half), cx = box1.x + box1.s / 2, cy = box1.y + box1.s / 2;
    if (L.round) { ctx.setLineDash([9, 7]); ctx.strokeStyle = C.noodle; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, L.thE * s, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    else curve(L.cv.tan, cx, cy, s, C.noodle, [9, 7]);
    const imgs = imagesAt(L, st.bx, st.by, st.zl + '|' + st.e);
    imgs.forEach(im => { const r = clamp(6 + 3.5 * Math.sqrt(Math.abs(im.mu)), 6, 20) * box1.s / 290; ctx.beginPath(); ctx.arc(cx + im.x * s, cy - im.y * s, r, 0, 7); ctx.fillStyle = C.sky; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke(); });
    ctx.restore();
    rr(box1.x, box1.y, box1.s, box1.s, 14); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke();
    // source plane: caustic in yellow, the source as a star
    ctx.save(); rr(box2.x, box2.y, box2.s, box2.s, 14); ctx.fillStyle = C.night; ctx.fill(); ctx.clip();
    const s2 = box2.s / (2 * halfS), cx2 = box2.x + box2.s / 2, cy2 = box2.y + box2.s / 2;
    if (L.round) { ctx.setLineDash([9, 7]); ctx.strokeStyle = C.noodle; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx2, cy2, L.thE * s2, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    else { curve(L.cv.cut, cx2, cy2, s2, C.noodle, [9, 7]); curve(L.cv.tanC, cx2, cy2, s2, C.noodle, []); }
    if (trail && trail.length > 1) {          // where the source has been dragged
      ctx.setLineDash([4, 9]); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(191,224,255,.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); trail.forEach(([x, y], k) => k ? ctx.lineTo(cx2 + x * s2, cy2 - y * s2) : ctx.moveTo(cx2 + x * s2, cy2 - y * s2)); ctx.stroke();
      ctx.setLineDash([]); ctx.lineCap = 'butt';
    }
    const sx = cx2 + st.bx * s2, sy = cy2 - st.by * s2;
    ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = (k % 2 ? 6 : 14) * box2.s / 290; ctx.lineTo(sx + r * Math.cos(a), sy + r * Math.sin(a)); }
    ctx.closePath(); ctx.fillStyle = C.sky; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.restore();
    rr(box2.x, box2.y, box2.s, box2.s, 14); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke();
    // titles on the squares, as in the app
    for (const [b, s0] of [[box1, 'Lens plane'], [box2, 'Source plane']]) {
      ctx.font = '22px Bangers, Impact, sans-serif'; const w = ctx.measureText(s0).width + 18;
      rr(b.x + 8, b.y + 8, w, 32, 8); ctx.fillStyle = 'rgba(6,8,26,.75)'; ctx.fill();
      text(s0, b.x + 8 + w / 2, b.y + 25, 22, C.moon, 'Bangers', 'center', false);
    }
    return { s2, cx2, cy2, imgs };
  }
  function pill(s, x, y, w, h, fill, fsz = 24) {
    rr(x + 3, y + 3, w, h, h / 2); ctx.fillStyle = C.ink; ctx.fill();
    rr(x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
    text(s, x + w / 2, y + h / 2 + 1, fsz, C.ink, 'Bangers', 'center', false);
  }
  function stripPlaces(zl = 0.5) {            // where you, the lens and the source sit in the app's side view
    const cs = P.cosmo(zl, 2), DCM = P.Dc(3), x0 = STRIP.x + 70, x1 = STRIP.x + STRIP.w - 40, X = dc => x0 + (x1 - x0) * dc / DCM;
    return { xE: X(0) - 14, xL: X(cs.DcL), xS: X(cs.DcS), ay: STRIP.y + 68 };
  }
  function menu(title, items, sel, hover, h, tx = 34) {  // a Lens or Source menu with its choices; returns its corner
    const mx = SC.x + SC.w - 350, my = SC.y + 12, mw = 334;
    rr(mx + 5, my + 5, mw, h, 16); ctx.fillStyle = C.ink; ctx.fill();
    rr(mx, my, mw, h, 16); ctx.fillStyle = '#FFFBF0'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke();
    text(title, mx + 22, my + 38, 42, C.tomato, 'Bangers', 'left', false);
    items.forEach((s, k) => {
      rr(mx + 18, my + 72 + k * 60, mw - 36, 50, 12); ctx.fillStyle = k === sel ? C.noodle : C.cream; ctx.fill();
      ctx.lineWidth = k === hover ? 6 : 3; ctx.strokeStyle = k === hover ? C.tomato : C.ink; ctx.stroke();
      text(s + (k === sel ? ' ✓' : ''), mx + tx, my + 98 + k * 60, 24, C.ink, 'Comic', 'left', false);
    });
    return { mx, my, mw };
  }
  function srcIcon(k, x, y) {                  // small pictures: point source, elliptical galaxy, spiral galaxy
    ctx.save();
    if (k === 0) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 12; ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } ctx.closePath(); ctx.fillStyle = C.sky; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke(); }
    else {
      ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fillStyle = C.night; ctx.fill();
      if (k === 1) { const g = ctx.createRadialGradient(x, y, 0, x, y, 16); g.addColorStop(0, '#FFF4DC'); g.addColorStop(.4, 'rgba(246,207,87,.8)'); g.addColorStop(1, 'rgba(246,207,87,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 17, 11, -0.4, 0, 7); ctx.fill(); }
      else {
        ctx.strokeStyle = C.sky; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        for (const ph of [0, Math.PI]) { ctx.beginPath(); for (let u = 0; u <= 1; u += 0.05) { const a = ph + u * 3.4, r = 3 + 13 * u; ctx.lineTo(x + r * Math.cos(a), y + 0.75 * r * Math.sin(a)); } ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fillStyle = '#FFF4DC'; ctx.fill();
      }
    }
    ctx.restore();
  }
  const pickAt = (t, w) => Math.min(2, Math.floor(3 * seg(t, w)));
  function part2(t) {
    checks(C.tomato, '#C4472F');
    const cam = camAt(t), dy = 0;
    const toScreen = (x, y) => [(x - cam.x) * cam.s + W / 2, (y - cam.y) * cam.s + H / 2 + dy];
    ctx.save();
    ctx.translate(W / 2, H / 2 + dy); ctx.scale(cam.s, cam.s); ctx.translate(-cam.x, -cam.y);
    rr(PH.x + 10, PH.y + 10, PH.w, PH.h, 60); ctx.fillStyle = C.ink; ctx.fill();
    rr(PH.x, PH.y, PH.w, PH.h, 60); ctx.fillStyle = '#2A2522'; ctx.fill();
    rr(SC.x, SC.y, SC.w, SC.h, 18); ctx.fillStyle = C.cream; ctx.fill();
    ctx.save(); rr(SC.x, SC.y, SC.w, SC.h, 18); ctx.clip();
    const st = appState(t), L = lensAt(st.zl, st.e), cs = P.cosmo(st.zl, 2);
    // ---- side view strip with the two planes ----
    rr(STRIP.x, STRIP.y, STRIP.w, STRIP.h, 14); ctx.fillStyle = C.night; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke();
    const DCM = P.Dc(3), x0 = STRIP.x + 70, x1 = STRIP.x + STRIP.w - 40, X = dc => x0 + (x1 - x0) * dc / DCM, ay = STRIP.y + 68;
    ctx.strokeStyle = 'rgba(243,238,223,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), STRIP.y + 32); ctx.lineTo(X(DCM), STRIP.y + 32); ctx.stroke();
    for (const z of [0.5, 1, 2, 3]) { const x = X(P.Dc(z)); ctx.beginPath(); ctx.moveTo(x, STRIP.y + 27); ctx.lineTo(x, STRIP.y + 37); ctx.stroke(); text('z=' + z, x, STRIP.y + 15, 19, C.moon, 'Comic', 'center', false); }
    const xL = X(cs.DcL), xS = X(cs.DcS);
    const planeD = x => { ctx.beginPath(); ctx.moveTo(x - 10, ay + 30); ctx.lineTo(x + 10, ay + 19); ctx.lineTo(x + 10, ay - 30); ctx.lineTo(x - 10, ay - 19); ctx.closePath(); ctx.fillStyle = 'rgba(140,200,255,.12)'; ctx.fill(); ctx.strokeStyle = C.moon; ctx.lineWidth = 2.5; ctx.stroke(); };
    planeD(xS); planeD(xL);
    ctx.lineWidth = 3; ctx.strokeStyle = C.noodle;
    for (const d of (L.round ? [-12, 9] : [-14, -5, 5, 14])) { ctx.beginPath(); ctx.moveTo(xS, ay); ctx.quadraticCurveTo(xL + 40, ay + d, xL, ay + d); ctx.quadraticCurveTo(xL - 60, ay + d, X(0) - 6, ay); ctx.stroke(); }
    meatball(xL, ay, 9);
    earth(X(0) - 14, ay, 13);
    pill('Lens ' + (st.e ? 'SIE' : 'SIS') + ' · z ' + st.zl.toFixed(2) + ' ▾', xL - 110, STRIP.y + 106, 220, 36, C.noodle, 22);
    pill('Source · z 2 ▾', xS - 90, STRIP.y + 106, 180, 36, C.noodle, 22);
    // ---- the two squares and the right column ----
    const bigF = ease(seg(t, [T.big[0] + 0.5, T.big[0] + 1.1])) * (1 - ease(seg(t, [T.nums[0], T.nums[0] + 0.5])));
    const sq = lerp(290, 420, bigF), top = lerp(BOX1.y, SC.y + 22, bigF);
    const box1 = { x: BOX1.x, y: top, s: sq }, box2 = { x: lerp(BOX2.x, SC.x + 446, bigF), y: top, s: sq };
    let trail = null;
    if (t > W_MOVE[0] && t < T.move[1] + 0.5) { trail = []; const t1 = Math.min(t, W_MOVE[1]); for (let k = 0; k <= 40; k++) { const q = appState(lerp(W_MOVE[0], t1, k / 40)); trail.push([q.bx, q.by]); } }
    const out = squares(st, L, box1, box2, trail);
    if (bigF < 0.99) {
      ctx.save(); ctx.globalAlpha = 1 - bigF;
      const cx = COL.x, y0 = COL.y;
      pill('All', cx, y0, 92, 44, C.noodle); pill('Sky', cx + 100, y0, 92, 44, C.cream); pill('?', cx + 200, y0, 42, 44, C.cream);
      pill('Numbers', cx, y0 + 52, 116, 44, C.cream); pill('Games', cx + 124, y0 + 52, 118, 44, C.cream);
      rr(cx, y0 + 108, 242, 182, 14); ctx.fillStyle = '#FFFBF0'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
      text('θE = ' + L.thE.toFixed(2) + '″', cx + 16, y0 + 140, 26, C.ink, 'Comic', 'left', false);
      text(out.imgs.length + (out.imgs.length === 1 ? ' image' : ' images'), cx + 16, y0 + 182, 34, C.tomato, 'Bangers', 'left', false);
      out.imgs.slice(0, 4).forEach((im, k) => text('μ ' + (im.mu > 0 ? '+' : '−') + Math.abs(im.mu).toFixed(1), cx + 16 + (k % 2) * 118, y0 + 222 + Math.floor(k / 2) * 32, 23, C.ink, 'Comic', 'left', false));
      ctx.restore();
    }
    // ---- numbers screen ----
    const nf = ease(seg(t, [T.nums[0] + 0.6, T.nums[0] + 1.0]));
    if (nf > 0) {
      ctx.save(); ctx.globalAlpha = nf;
      rr(SC.x + 50, SC.y + 170, SC.w - 100, 300, 16); ctx.fillStyle = '#FFFBF0'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke();
      text('Lens characteristics', SC.x + 80, SC.y + 208, 38, C.tomato, 'Bangers', 'left', false);
      ['image', 'x', 'y', 'μ'].forEach((h, k) => text(h, SC.x + 90 + k * 185, SC.y + 256, 24, '#5A4D42', 'Comic', 'left', false));
      out.imgs.slice(0, 4).forEach((im, r) => [String(r + 1), im.x.toFixed(2) + '″', im.y.toFixed(2) + '″', (im.mu > 0 ? '+' : '−') + Math.abs(im.mu).toFixed(2)]
        .forEach((v, k) => text(v, SC.x + 90 + k * 185, SC.y + 300 + r * 42, 30, C.ink, 'Comic', 'left', false)));
      ctx.restore();
    }
    // ---- the menu that opens from "Lens ▾" ----
    const mOpen = ease(seg(t, [W_MENU[0], W_MENU[0] + 0.35])) * (1 - ease(seg(t, [W_MENU[1] - 0.35, W_MENU[1]])));
    let knob = null, opt = null;
    if (mOpen > 0) {
      ctx.save(); ctx.globalAlpha = mOpen;
      const hov = inS(t, W_PICK) ? pickAt(t, W_PICK) : -1;
      const { mx, my, mw } = menu('Lens', ['Point mass', 'Isothermal sphere', 'NFW profile'], 1, hov, 430);
      if (hov >= 0) opt = [mx + mw - 50, my + 97 + hov * 60];
      text('ellipticity', mx + 22, my + 276, 26, C.ink, 'Comic', 'left', false);
      text(st.e ? 'q = ' + (1 - st.e).toFixed(2) : 'round', mx + mw - 22, my + 276, 24, C.ink, 'Comic', 'right', false);
      const sx0 = mx + 30, sx1 = mx + mw - 30, sy = my + 322, kx = lerp(sx0 + (sx1 - sx0) / 2, sx1 - 40, st.e / 0.4);
      ctx.lineCap = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = '#D9D2C3'; ctx.beginPath(); ctx.moveTo(sx0, sy); ctx.lineTo(sx1, sy); ctx.stroke();
      ctx.strokeStyle = C.tomato; ctx.beginPath(); ctx.moveTo(sx0, sy); ctx.lineTo(kx, sy); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(kx, sy, 16, 0, 7); ctx.fillStyle = C.tomato; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
      ctx.restore();
      knob = [kx, sy];
    }
    // ---- the menu that opens from "Source ▾": three kinds of source ----
    const sOpen = ease(seg(t, [W_SMENU[0], W_SMENU[0] + 0.35])) * (1 - ease(seg(t, [W_SMENU[1] - 0.35, W_SMENU[1]])));
    if (sOpen > 0) {
      ctx.save(); ctx.globalAlpha = sOpen;
      const hov = inS(t, W_SPICK) ? pickAt(t, W_SPICK) : -1;
      const { mx, my, mw } = menu('Source', ['Point source', 'Elliptical galaxy', 'Spiral galaxy'], 0, hov, 270, 76);
      for (let k = 0; k < 3; k++) srcIcon(k, mx + 48, my + 97 + k * 60);
      if (hov >= 0) opt = [mx + mw - 44, my + 97 + hov * 60];
      ctx.restore();
    }
    ctx.restore();   // screen clip
    ctx.restore();   // camera
    // ---- finger and words, drawn at screen size (not zoomed) ----
    const F = (x, y, press, a) => { const [u, v] = toScreen(x, y); finger(u, v, press, a); };
    const B = (s, x, y, a, du = 0, dv = 0) => { const [u, v] = toScreen(x, y); bubble(s, u + du, v + dv, a); };
    if (inS(t, T.drag)) {                       // drag the lens plane
      const a = fade(t, W_DRAG[0] - 0.5, T.drag[1]);
      F(xL, ay + 4, 0, a); B(WORDS.drag + ' ↔', xL, ay, a, 0, 170);
    }
    if (inS(t, T.lens)) {                       // tap "Lens ▾", see the three lenses, then pull the squash slider
      const a = fade(t, T.lens[0] + 0.2, T.lens[1]);
      if (t < W_PICK[0]) { const p = seg(t, W_TAP); F(xL, STRIP.y + 124, p > 0 && p < 1 ? p : 0, a); B(WORDS.tap, xL, STRIP.y + 124, a, 0, 110); }
      else if (t < W_SQ[0] - 0.3 || !knob) { if (opt) { F(opt[0], opt[1], 0, a); B(WORDS.pickL, 545, opt[1], a); } }
      else { F(knob[0], knob[1], 0, a); B(WORDS.squash, knob[0], knob[1], a, -60, 120); }
    }
    if (inS(t, T.source)) {                     // tap "Source ▾", see the three sources
      const a = fade(t, T.source[0] + 0.1, T.source[1]);
      if (t < W_SPICK[0] || !opt) { const p = seg(t, W_STAP); F(xS, STRIP.y + 124, p > 0 && p < 1 ? p : 0, a); B(WORDS.tap, xS, STRIP.y + 124, a, 0, 110); }
      else { F(opt[0], opt[1], 0, a); B(WORDS.pickS, 545, opt[1], a); }
    }
    if (inS(t, T.move)) {                       // move the source in the source plane
      const a = fade(t, T.move[0] + 0.3, T.move[1]);
      const st2 = appState(t), x = BOX2.x + BOX2.s / 2 + st2.bx * out.s2, y = BOX2.y + BOX2.s / 2 - st2.by * out.s2;
      F(x, y, 0, a); B(WORDS.move, BOX2.x + BOX2.s / 2, BOX2.y + BOX2.s, a, 0, 60);
      B(WORDS.change, BOX1.x + BOX1.s / 2, BOX1.y + BOX1.s, fade(t, T.move[0] + 1.4, T.move[1]), 0, 60);
      // how many images right now, written big on the lens plane
      const n = out.imgs.length, [u0, v] = toScreen(BOX1.x + 8, BOX1.y + 8);     // top-left corner: images never sit there
      ctx.save(); ctx.globalAlpha = fade(t, T.move[0] + 0.6, T.move[1]);
      ctx.font = '44px Bangers, Impact, sans-serif'; const s0 = n + (n === 1 ? ' image' : ' images'), w = ctx.measureText(s0).width + 36;
      const u = u0 + w / 2;
      rr(u - w / 2 + 4, v + 4, w, 58, 16); ctx.fillStyle = C.ink; ctx.fill();
      rr(u - w / 2, v, w, 58, 16); ctx.fillStyle = n >= 4 ? C.noodle : C.cream; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke();
      text(s0, u, v + 30, 44, C.ink, 'Bangers', 'center', false);
      ctx.restore();
    }
    if (inS(t, T.big)) {                        // tap "Sky"
      const a = fade(t, T.big[0], T.big[1], 0.25), p = seg(t, [T.big[0] + 0.15, T.big[0] + 0.6]);
      if (p < 1) F(COL.x + 146, COL.y + 22, p > 0 ? p : 0, a);
      bubble(WORDS.big, 640, 670, a);
    }
    if (inS(t, T.nums)) {                       // tap "Numbers"
      const a = fade(t, T.nums[0], T.nums[1], 0.25), p = seg(t, [T.nums[0] + 0.15, T.nums[0] + 0.6]);
      if (p < 1) F(COL.x + 58, COL.y + 74, p > 0 ? p : 0, a);
      bubble(WORDS.nums, 640, 670, a);
    }
  }

  // ---------------- title and end cards ----------------
  function card(words, sub) {
    checks(C.tomato, '#C4472F');
    logo(640 - 112, 110, 3.5);
    text(words, 640, 420, 120, C.cream);
    if (sub) text(sub, 640, 540, 56, C.noodle);
  }

  // ---------------- one frame at time t ----------------
  function frame(t) {
    ctx.save();
    if (t < T.title[1]) card(WORDS.title, '');
    else if (t < T.trans[0]) part1(t);
    else if (t < T.phone[0]) trans(t);
    else if (t < T.end[0]) part2(t);
    else card(WORDS.end, 'Cook your own lens');
    bubble(WORDS.app, 640, 672, fade(t, T.trans[0] + 0.7, T.phone[1] + 0.3));
    for (const b of [T.title[1], T.end[0]]) { const f = 1 - Math.abs(t - b) / 0.3; if (f > 0) { ctx.fillStyle = `rgba(6,8,26,${f * 0.8})`; ctx.fillRect(0, 0, W, H); } }
    ctx.restore();
  }

  // ---------------- player ----------------
  const $ = id => document.getElementById(id);
  const cv = $('demoCv'), box = $('demo'); ctx = cv.getContext('2d');
  const turned = matchMedia('(orientation: portrait) and (max-width: 700px)');   // upright phone: the player is turned sideways
  let t = 0, playing = false, last = 0, raf = 0, hideT = 0;
  function size() {                                   // layout size (not affected by the turn)
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(cv.clientWidth * dpr)); cv.height = Math.max(1, Math.round(cv.clientHeight * dpr));
  }
  function paint() {
    ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    frame(t);
    $('demoFill').style.width = (100 * t / DUR) + '%'; $('demoKnob').style.left = (100 * t / DUR) + '%';
    const s = Math.floor(t); $('demoTime').textContent = '0:' + String(s).padStart(2, '0') + ' / 0:' + DUR;
    $('demoBar').setAttribute('aria-valuenow', s);
  }
  function loop(now) {
    if (!playing) return;
    const ct = audioClock();                          // with music: the music is the clock, so it never has to jump
    t = ct !== null ? Math.min(DUR, ct) : Math.min(DUR, t + Math.min(0.1, (now - last) / 1000));
    last = now;
    paint(); if (ct === null) musicSync(false);
    if (t >= DUR) { setPlaying(false); return; }
    raf = requestAnimationFrame(loop);
  }
  function showCtl() {                                // controls show, and fade away after 2.5 s while playing
    box.classList.remove('idle'); clearTimeout(hideT);
    if (playing) hideT = setTimeout(() => box.classList.add('idle'), 2500);
  }
  function setPlaying(on) {
    playing = on; $('demoPlay').textContent = on ? '❚❚' : '▶'; $('demoPlay').setAttribute('aria-label', on ? 'Pause' : 'Play');
    cancelAnimationFrame(raf);
    if (on) { if (t >= DUR) t = 0; last = performance.now(); raf = requestAnimationFrame(loop); }
    musicSync(true); showCtl();
  }
  // ---- music: Tarantella Napoletana, played along with the demo ----
  // Main way: Web Audio. The whole file is decoded once into memory and played from there, so it never stops to load,
  // and jumping is instant. While it plays, the demo's clock is the music's clock (see loop): a slow frame only makes
  // the picture skip ahead, the music is never moved. Fallback (no Web Audio): the <audio> element, re-synced only if it
  // drifts by more than 0.5 s.
  const music = $('demoMusic');
  const AC = window.AudioContext || window.webkitAudioContext;
  let soundOn = true, actx = null, gain = null, abuf = null, src = null, aStart = 0, aOff = 0, useEl = !AC || location.protocol === "file:";
  try { soundOn = localStorage.getItem('ssDemoMusic') !== 'off'; } catch (e) { }
  window.__demoAudio = { starts: 0, mode: () => useEl ? 'element' : abuf ? 'webaudio' : 'loading' };   // for tests
  function audioInit() {                              // called from a tap (needed on iPhones)
    if (useEl) return;
    if (!actx) {
      try {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }   // play like a video, also with the silent switch on
        actx = new AC(); gain = actx.createGain(); gain.gain.value = soundOn ? 1 : 0; gain.connect(actx.destination);
        fetch(music.getAttribute('src')).then(r => r.arrayBuffer())
          .then(data => new Promise((ok, no) => actx.decodeAudioData(data, ok, no)))
          .then(buf => { abuf = buf; if (playing && !scrub) startSrc(); })
          .catch(() => { useEl = true; gain = null; const ctx = actx; actx = null; ctx?.close().catch(() => {}); musicSync(true); });
      } catch (e) { useEl = true; actx = null; return; }
    }
    if (actx.state !== 'running') { const p = actx.resume(); if (p && p.catch) p.catch(() => { }); }
  }
  function stopSrc() { if (src) { try { src.stop(); } catch (e) { } try { src.disconnect(); } catch (e) { } src = null; } }
  function startSrc() {                               // play the music from the demo's time t
    stopSrc(); if (!abuf || t >= DUR) return;
    src = actx.createBufferSource(); src.buffer = abuf; src.connect(gain);
    aOff = t; aStart = actx.currentTime + 0.02; src.start(aStart, t); window.__demoAudio.starts++;
  }
  function audioClock() {                             // demo time from the music, or null if the music does not run
    if (useEl || !src || !actx || actx.state !== 'running') return null;
    return aOff + Math.max(0, actx.currentTime - aStart);
  }
  function setSound(on) {
    soundOn = on; music.muted = !on;
    if (gain && actx) gain.gain.setTargetAtTime(on ? 1 : 0, actx.currentTime, 0.02);   // muted music keeps running silently, so the clock stays
    const b = $('demoSound'); b.textContent = on ? '🔊' : '🔇';
    b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Music on, tap to mute' : 'Music off, tap to play music');
    try { localStorage.setItem('ssDemoMusic', on ? 'on' : 'off'); } catch (e) { }
  }
  function musicSync(force) {                         // start, stop or move the music to match the demo
    if (!useEl) {
      if (!playing || scrub) { stopSrc(); return; }
      audioInit();
      if (force || !src) startSrc();
      return;
    }
    if (!playing || scrub) { if (!music.paused) music.pause(); return; }
    if (force || Math.abs(music.currentTime - t) > 0.5) { try { music.currentTime = t; } catch (e) { } }
    if (music.paused && t < DUR) { const p = music.play(); if (p && p.catch) p.catch(() => { }); }
  }
  setSound(soundOn);
  function open() { box.classList.add('on'); size(); t = 0; paint(); setPlaying(true); }
  function close() { setPlaying(false); box.classList.remove('on'); }
  $('demoBtn').addEventListener('click', () => { $('help').classList.remove('on'); open(); });
  $('demoClose').addEventListener('click', close);
  $('demoPlay').addEventListener('click', () => setPlaying(!playing));
  $('demoSound').addEventListener('click', () => { audioInit(); setSound(!soundOn); if (useEl) musicSync(true); showCtl(); });
  $('demoRestart').addEventListener('click', () => { t = 0; paint(); setPlaying(true); });
  cv.addEventListener('pointerdown', showCtl);        // a tap on the picture brings the controls back
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') showCtl(); });
  // ---- the progress bar: tap to jump, or drag (scrub) forwards and backwards; the demo pauses while you drag ----
  const bar = $('demoBar');
  let scrub = null, seekRaf = 0;
  const seek = e => {
    const r = bar.getBoundingClientRect();
    const f = turned.matches ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;   // turned: the bar runs top to bottom
    t = clamp(f) * DUR;
    if (!seekRaf) seekRaf = requestAnimationFrame(() => { seekRaf = 0; paint(); });
    showCtl();
  };
  bar.addEventListener('pointerdown', e => {
    e.preventDefault(); try { bar.setPointerCapture(e.pointerId); } catch (err) { }
    scrub = { was: playing }; if (playing) setPlaying(false);
    box.classList.add('scrub'); seek(e);
  });
  bar.addEventListener('pointermove', e => { if (scrub) seek(e); });
  const endScrub = () => {
    if (!scrub) return;
    const was = scrub.was; scrub = null; box.classList.remove('scrub');
    if (was && t < DUR) setPlaying(true); else { paint(); showCtl(); }
  };
  bar.addEventListener('pointerup', endScrub); bar.addEventListener('pointercancel', endScrub); bar.addEventListener('lostpointercapture', endScrub);
  bar.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.stopPropagation(); e.preventDefault(); t = clamp(t + (e.key === 'ArrowRight' ? 2 : -2), 0, DUR); paint(); musicSync(true); showCtl(); } });
  document.addEventListener('keydown', e => { if (!box.classList.contains('on')) return; if (e.key === 'Escape') close(); if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); setPlaying(!playing); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) setPlaying(false); });
  new ResizeObserver(() => { if (box.classList.contains('on')) { size(); paint(); } }).observe(cv);
  // for testing: draw any moment, e.g. window.demoFrame(12.5)
  window.demoFrame = s => { box.classList.add('on'); size(); t = s; paint(); };
})();
