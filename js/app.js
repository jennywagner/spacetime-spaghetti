// Spacetime Spaghetti — the app: controls, drawing of the views, table, games. Uses PHYS from physics.js.
{
const P = PHYS;
const $ = id => document.getElementById(id);
const st = {
  mode: 'z', zl: 0.5, zs: 2,
  lens: 'sis', src: 'elliptical',
  par: { logM: 12, sig: 250, logM200: 15, conc: 5, eSIS: 0, eNFW: 0, eEll: 0.25, eSpi: 0, reEll: 4 },
  bx: 0, by: 0, zoomL: 1, zoomS: 1, dragging: false, flash: false
};
let cs, L, fov = { lens: 1, src: 1 }, result = null, srcInfo;
// game state: on, level, hidden source (hx, hy), tolerance, tries, current finger position, revealed
const G = { on: false, lvl: 'easy', hx: 0, hy: 0, tol: 0, dmax: 1, tries: [], cur: null, revealed: false, won: false, busy: false };
const finding = () => G.on && G.game === 'find', golden = () => G.on && G.game === 'gold';
const gameHidden = () => finding() && !G.revealed;
const hideZ = () => golden() && G.lvl === 'hard' && !G.revealed;
const ringing = () => G.on && G.game === 'ring';
// model the lens: the player's lens can sit anywhere in the sky (LO, arcsec); everywhere else it stays at the centre
const LO = { x: 0, y: 0 };
const modeling = () => G.on && G.game === 'model', noLens = () => modeling() && G.mType === 'none';
const quiet = () => golden() || ringing() || modeling();   // games without image counts          // golden distance, hard: no lens distance shown

// ---------- formatting ----------
const sup = s => String(s).replace(/[-0-9]/g, c => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
function fnum(x, d = 3) {
  if (!isFinite(x)) return '–';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e5 || a < 1e-3) { const e = Math.floor(Math.log10(a)); return (x / 10 ** e).toFixed(2) + '×10' + sup(e); }
  return Number(x.toPrecision(d)).toLocaleString('en-US', { maximumFractionDigits: 6 });
}
function fmass(m) { const e = Math.floor(Math.log10(m)); return (m / 10 ** e).toFixed(2) + ' × 10' + sup(e) + ' M☉'; }
function flen(kpc) {
  const a = Math.abs(kpc);
  if (a >= 1000) return fnum(kpc / 1000) + ' Mpc';
  if (a < 0.1 && a > 0) return fnum(kpc * 1000) + ' pc';
  return fnum(kpc) + ' kpc';
}
function fdist(mpc) { return mpc >= 1000 ? fnum(mpc / 1000) + ' Gpc' : fnum(mpc) + ' Mpc'; }
function nice(v) { const e = Math.floor(Math.log10(v)), f = v / 10 ** e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * 10 ** e; }

// ---------- lens parameter controls ----------
// ellipticity sliders: e > 0 long along x, e < 0 long along y, axis ratio q = 1 - |e|
const ellTxt = v => +v === 0 ? 'round' : 'q = ' + (1 - Math.abs(v)).toFixed(2) + ' · long along ' + (v > 0 ? 'x' : 'y');
const tiltTxt = v => +v === 0 ? 'seen from above' : 'tilted ' + Math.round(Math.acos(1 - Math.abs(v)) * 180 / Math.PI) + '° · long along ' + (v > 0 ? 'x' : 'y');
const PARS = {
  point: [{ k: 'logM', lab: 'mass M', min: 0, max: 15, step: 0.05, show: v => fmass(10 ** v) }],
  sis: [{ k: 'sig', lab: 'velocity dispersion σ', min: 30, max: 1500, step: 5, show: v => v + ' km/s' },
        { k: 'eSIS', lab: 'ellipticity', min: -0.6, max: 0.6, step: 0.05, show: ellTxt }],
  nfw: [{ k: 'logM200', lab: 'mass M₂₀₀', min: 11, max: 15.7, step: 0.05, show: v => fmass(10 ** v) },
        { k: 'conc', lab: 'concentration c', min: 2, max: 15, step: 0.1, show: v => (+v).toFixed(1) },
        { k: 'eNFW', lab: 'ellipticity', min: -0.25, max: 0.25, step: 0.01, show: ellTxt }]
};
const SPARS = {
  point: [],
  elliptical: [{ k: 'eEll', lab: 'ellipticity', min: -0.6, max: 0.6, step: 0.05, show: ellTxt }],
  spiral: [{ k: 'eSpi', lab: 'tilt of the disc', min: -0.8, max: 0.8, step: 0.05, show: tiltTxt }]
};
function sliders(box, list, pre) {
  box.innerHTML = pre + list.map(p =>
    `<div class="rng"><div class="top"><label for="p_${p.k}">${p.lab}</label><output id="o_${p.k}"></output></div>
     <input type="range" id="p_${p.k}" min="${p.min}" max="${p.max}" step="${p.step}" value="${st.par[p.k]}"></div>`).join('');
  for (const p of list) {
    const el = $('p_' + p.k), out = $('o_' + p.k);
    out.textContent = p.show(st.par[p.k]);
    el.addEventListener('input', () => { st.par[p.k] = +el.value; out.textContent = p.show(+el.value); update(true); });
    el.addEventListener('change', () => update(false));
  }
}
function buildPars() {
  sliders($('lensPars'), PARS[st.lens], '');            // the lens models are explained in How → How lensing works
}
function buildSrcPars() { sliders($('srcPars'), SPARS[st.src], ''); }

// ---------- distances (typed under the planes, or set by dragging the planes) ----------
const ZMAX = 10, DCMAX = P.Dc(ZMAX), ZMIN = 0.005;
// side-view axis length (comoving Mpc): up to z = 10, or in golden distance just beyond the source
const dcAxis = () => G.on && G.game === 'gold' ? Math.min(DCMAX, 1.12 * P.Dc(st.zs)) : DCMAX;
const fz = z => String(+z.toFixed(3));
const PHONE = matchMedia('(max-height:560px) and (orientation:landscape), (max-width:700px) and (orientation:portrait)');
function syncInputs() {
  // every distance box (under the planes, and inside the menus on phones) shows the current values
  document.querySelectorAll('input[data-k]').forEach(el => {
    if (document.activeElement === el) return;
    const z = el.dataset.p === 'L' ? st.zl : st.zs;
    el.value = el.dataset.k === 'z' ? fz(z) : Math.round(P.Dc(z));
  });
  $('czL').textContent = ' · z ' + fz(st.zl); $('czS').textContent = ' · z ' + fz(st.zs);
  const dL = $('labL').querySelector('.dist');
  dL.style.visibility = hideZ() ? 'hidden' : '';
  if (golden()) {    // golden distance: lens distance in z and Mpc (hidden on "hard"), no profile names
    $('czL').textContent = hideZ() ? '' : ' · z ' + fz(st.zl) + ' · ' + Math.round(P.Dc(st.zl)) + ' Mpc';
    $('pickLv').textContent = ''; $('pickSv').textContent = '';
  }
}
function distErr(t) { $('distErr').textContent = t; document.querySelectorAll('.perr').forEach(p => p.textContent = t); return false; }
function applyTyped(el) {
  const id = el.dataset.k + el.dataset.p;                  // 'zL', 'dL', 'zS' or 'dS'
  const v = parseFloat(el.value.replace(',', '.'));        // accept 0,5 as well as 0.5
  if (!(v > 0)) return distErr('Please type a number bigger than 0.');
  let z;
  if (id[0] === 'z') { if (v > ZMAX) return distErr('Please use redshifts up to ' + ZMAX + '.'); z = v; }
  else { if (v > DCMAX) return distErr('Please use distances up to ' + Math.round(DCMAX) + ' Mpc.'); z = P.zOf(v); }
  const zl = id[1] === 'L' ? z : st.zl, zs = id[1] === 'S' ? z : st.zs;
  if (zl >= zs) return distErr('The lens must be closer to us than the source.');
  distErr(''); st.zl = zl; st.zs = zs; syncInputs(); update(false); return true;
}

// ---------- model + field of view ----------
function srcRadiusAs() { return srcInfo.R * P.ARC / (cs.DS * 1e3); }
let lensKey = '', fovKey = '';
const FB = { lens: 1, src: 1 };                         // the two windows before zooming, kept while lens and galaxy stay the same
const maxR = pts => pts.reduce((a, [x, y]) => Math.max(a, Math.hypot(x, y)), 0);
function computeModel() {
  const p = st.par, none = noLens(), key = JSON.stringify([none ? 'none' : st.lens, st.zl, st.zs, p.logM, p.sig, p.logM200, p.conc, p.eSIS, p.eNFW]);
  if (key !== lensKey) { cs = P.cosmo(st.zl, st.zs); L = none ? P.lens('point', { logM: -30 }, cs) : P.lens(st.lens, st.par, cs); lensKey = key; }
  srcInfo = P.source(st.src, st.src === 'elliptical' ? p.eEll : st.src === 'spiral' ? p.eSpi : 0, p.reEll || 4);
  const fk = lensKey + '|' + st.src + '|' + srcInfo.R + '|' + srcInfo.Ro;
  if (fk !== fovKey) {
    fovKey = fk;
    const as = P.ARC / (cs.DS * 1e3), R = srcInfo.R * as, tE = L.round ? L.thE : maxR(L.cv.tan);
    // source window: the caustics (for the isothermal lens and the point mass the whole Einstein radius) and the galaxy
    const caus = L.round ? L.betaR * 1.5 : 1.2 * Math.max(maxR(L.cv.tanC), maxR(L.cv.radC), maxR(L.cv.cut));
    FB.src = Math.max((st.lens === 'nfw' ? 0.5 : 1.05) * L.thE, 1.2 * R, caus);
    if (!(FB.src > 0)) FB.src = 1;
    // lens window: big enough for the images of a source anywhere in the source window (but the ring stays easy to see)
    const all = none ? 0 : 1.03 * P.reach(L, 0.98 * FB.src + srcInfo.Ro * as);
    FB.lens = Math.max(1.6 * tE, tE + 1.1 * R, 1.6 * R, tE > 0 ? Math.min(all, 4 * tE) : 0);
    if (!(FB.lens > 0)) FB.lens = 1;
  }
  fov.lens = FB.lens * st.zoomL; fov.src = FB.src * st.zoomS;
  if (golden() && G.fovKpc > 0) { fov.lens = G.fovKpc / L.kL * st.zoomL; fov.src = G.fovSrc * st.zoomS; }
  if (ringing() && G.fovL > 0) { fov.lens = G.fovL * st.zoomL; fov.src = G.fovS * st.zoomS; }
  if (modeling() && G.fovL > 0) { fov.lens = G.fovL; fov.src = G.fovS; }
}
function centreSource() {
  if (st.lens === 'nfw' && L.betaR > 0) { st.bx = 0.5 * L.betaR; st.by = 0.25 * L.betaR; return; }
  const s = L.thE > 0 ? L.thE : fov.src * 0.5;
  st.bx = 0.55 * s; st.by = 0.28 * s;
}
// A zoom or a change of lens must never change the physical source.
const frame = { x: 0, y: 0 };
function frameSource() {
  const h = fov.src;
  if (G.on || (Math.abs(st.bx) <= .90*h && Math.abs(st.by) <= .90*h && !st.dragging)) {
    frame.x = frame.y = 0;
  } else if (!st.dragging && (Math.abs(st.bx-frame.x) > .94*h || Math.abs(st.by-frame.y) > .94*h)) {
    frame.x = st.bx; frame.y = st.by;
  }
}

// ---------- colour maps ----------
function lut(stops) {
  const out = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255 * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)), f = t - k;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(stops[k][c] + (stops[k + 1][c] - stops[k][c]) * f);
  }
  return out;
}
const KLUT = lut([[6, 8, 26], [58, 20, 24], [140, 36, 26], [184, 50, 31], [226, 130, 50], [246, 207, 87], [255, 244, 220]]);
const LLUT = lut([[0, 0, 0], [60, 110, 190], [140, 200, 255], [214, 236, 255], [255, 255, 255]]);
const kIndex = k => { if (!(k > 0)) return 0; const v = (Math.log10(k) + 2.3) / 3.3; return v <= 0 ? 0 : v >= 1 ? 255 : (v * 255) | 0; };
const lIndex = r => { if (!(r > 0)) return 0; const v = Math.asinh(2.5 * r) / Math.asinh(2.5 * 6); return v >= 1 ? 255 : (v * 255) | 0; };

// ---------- canvases ----------
const offL = document.createElement('canvas'), offS = document.createElement('canvas');
function prep(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: r.width, h: r.height, W, H };
}

// ---------- maps of the lens (kept while the lens and the window stay the same, so that dragging the source is fast) ----------
// Every lens is mirror-symmetric in x and y, so a quarter of the square is enough: deflection alpha, colour index of kappa,
// and on request the sign of det A (parity) plus a mark where that sign changes within the neighbouring pixels.
const MAPS = new Map();
function lensMap(n, half, parity) {
  // Keep analysis and display grids separate, even at identical widths.
  const slot = parity ? 'analysis'+n : n <= 132 ? 'preview' : 'display';
  let m = MAPS.get(slot);
  if (m && m.ax.length !== n*n/4) m = null;
  const key = lensKey + '|' + half, h = n >> 1;
  if (!m) { m = { key: '', ax: new Float32Array(h * h), ay: new Float32Array(h * h), ki: null, sg: null, mix: null }; MAPS.set(slot, m); }
  if (m.key === key) return m;
  m.key = key;
  const pix = 2 * half / n, a = [0, 0], isPoint = st.lens === 'point';
  if (parity && !m.sg) { m.sg = new Uint8Array(h * h); m.mix = new Uint8Array(h * h); }
  if (!parity && !m.ki) m.ki = new Uint8Array(h * h);
  for (let j = 0, p = 0; j < h; j++) { const y = (j + 0.5) * pix;
    for (let i = 0; i < h; i++, p++) { const x = (i + 0.5) * pix;
      L.alpha(x, y, a); m.ax[p] = a[0]; m.ay[p] = a[1];
      if (parity) m.sg[p] = L.det(x, y) > 0 ? 1 : 0; else m.ki[p] = isPoint ? 0 : kIndex(L.kappa(x, y)); } }
  if (parity) for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < h; i++, p++) {
    let mix = i < 2 && j < 2;                                       // the centre always counts as mixed
    for (let dj = -1; dj <= 1 && !mix; dj++) for (let di = -1; di <= 1; di++) {
      const ii = Math.min(h - 1, Math.abs(i + di)), jj = Math.min(h - 1, Math.abs(j + dj)); if (m.sg[jj * h + ii] !== m.sg[p]) { mix = true; break; } }
    m.mix[p] = mix ? 1 : 0;
  }
  return m;
}
// colour index of the elliptical galaxy straight from its squared elliptical radius w (in units of R_e):
// GW[k] is the largest w that still has index k (the same steps as lIndex, without exp and asinh for every pixel)
const GW = new Float64Array(256);
for (let k = 1; k < 256; k++) GW[k] = Math.max(0, 1 - Math.log(Math.sinh(k * Math.asinh(15) / 255) / 2.5) / P.SER.b) ** 8;
function gIndex(w) { if (w > GW[1]) return 0; let lo = 1, hi = 255; while (lo < hi) { const m = (lo + hi + 1) >> 1; w <= GW[m] ? lo = m : hi = m - 1; } return lo; }
const pictures = {};                                               // one reusable pixel buffer per square and size
function pixels(cv, n) {
  if (cv.width !== n) cv.width = cv.height = n;
  const k = (cv === offL ? 'L' : 'S') + (n <= 132 ? 'preview' : 'display');
  if (pictures[k]?.width !== n) pictures[k] = cv.getContext('2d').createImageData(n, n);
  return pictures[k];
}

// The lens picture is computed once into LC; paintLens() draws it. The flash replays it in order of arrival time.
let LC = { n: 0, key: '' };
const FL = { on: false, t0: 0, dur: 0, a: 0, b: 0, raf: 0 };     // flash: running, start time, length (s), first and last arrival (arcsec^2)
const flashOn = () => st.flash && !G.on;
const FLASH_LEAD = 0.4, FLASH_TAIL = 0.7, GLOW = 0.5;             // seconds: before the first light, after the last, glow of new light
function renderLens(fast) {
  const cv = $('cvLens'), { W } = prep(cv);
  const n = (fast ? Math.min(112, W) : Math.min(640, W, cv.clientWidth)) & ~1 || 2;
  const half = fov.lens, pix = 2 * half / n, f = srcInfo.f, kpcS = cs.DS * 1e3 / P.ARC, t = srcInfo.t;
  const none = noLens(), isPoint = st.lens === 'point' || none, bx = st.bx, by = st.by, fl = flashOn() && !!f, ox = LO.x, oy = LO.y;
  const key = [lensKey, half, n, ox, oy, fl, f ? [st.src, srcInfo.R, st.par.eEll, st.par.eSpi, bx, by] : ''].join('|');
  if (key !== LC.key) {
    const img = pixels(offL, n), d = img.data, h = n >> 1, N = n * n;
    if (fl && (!LC.tau || LC.tau.length !== N)) { LC.base = new Uint8ClampedArray(N * 3); LC.lit = new Uint8ClampedArray(N * 3); LC.li8 = new Uint8Array(N); LC.tau = new Float32Array(N); }
    if (!fl) LC.base = LC.lit = LC.li8 = LC.tau = null;
    const shifted = ox !== 0 || oy !== 0, m = shifted ? null : lensMap(n, half), draw = srcInfo.draw, q2 = srcInfo.q2;   // a shifted lens (model the lens) never has a galaxy as source
    for (let j = 0, p = 0; j < n; j++) {
      const y = half - (j + 0.5) * pix, up = j < h, row = (up ? h - 1 - j : j - h) * h;
      for (let i = 0; i < n; i++, p++) {
        const x = -half + (i + 0.5) * pix, rt = i >= h, k = row + (rt ? i - h : h - 1 - i);
        const ki = isPoint ? 0 : shifted ? kIndex(L.kappa(x - ox, y - oy)) : m.ki[k];
        let R = KLUT[ki * 3] * 0.8, G = KLUT[ki * 3 + 1] * 0.8, B = KLUT[ki * 3 + 2] * 0.8;
        if (fl) { LC.base[p * 3] = R; LC.base[p * 3 + 1] = G; LC.base[p * 3 + 2] = B; LC.li8[p] = 0; }
        if (f) {
          const ax = rt ? m.ax[k] : -m.ax[k], ay = up ? m.ay[k] : -m.ay[k], u = (x - ax - bx) * kpcS, v = (y - ay - by) * kpcS;
          const li = q2 ? gIndex(q2(u, v)) : lIndex(draw(u, v) / t);
          if (li) { const w = li / 255; R = R * (1 - w) + LLUT[li * 3] * w; G = G * (1 - w) + LLUT[li * 3 + 1] * w; B = B * (1 - w) + LLUT[li * 3 + 2] * w;
            if (fl) { LC.li8[p] = li; LC.tau[p] = 0.5 * (ax * ax + ay * ay) - L.psi(x, y); } }     // arrival time of the light through this spot
        }
        if (fl) { LC.lit[p * 3] = R; LC.lit[p * 3 + 1] = G; LC.lit[p * 3 + 2] = B; }
        const o = p * 4; d[o] = R; d[o + 1] = G; d[o + 2] = B; d[o + 3] = 255;
      }
    }
    LC.key = key; LC.n = n; LC.fl = fl; LC.fresh = true;
  }
  LC.half = half;
  paintLens();
}
// flash: seconds after the start when light that arrives at Fermat time tau shows up
const flashSec = tau => FL.b > FL.a ? FLASH_LEAD + (FL.dur - FLASH_LEAD - FLASH_TAIL) * Math.min(1, Math.max(0, (tau - FL.a) / (FL.b - FL.a))) : FLASH_LEAD;
function paintLens() {
  const cv = $('cvLens'), { ctx, w, h } = prep(cv), { n, half } = LC;
  if (!n) return;
  const img = pixels(offL, n), d = img.data;
  const el = FL.on ? (performance.now() - FL.t0) / 1000 : Infinity;
  if (LC.fl && (FL.on || !LC.fresh)) {
    for (let p = 0, N = n * n; p < N; p++) {
      let src = LC.lit, g = 0;
      if (FL.on && LC.li8[p]) {
        const s = flashSec(LC.tau[p]);
        if (el < s) src = LC.base; else if (el - s < GLOW) g = (1 - (el - s) / GLOW) * LC.li8[p] / 255;   // not here yet / just arrived: bright light glows
      }
      const o = p * 4, q = p * 3;
      d[o] = src[q] + (255 - src[q]) * g * 0.8; d[o + 1] = src[q + 1] + (255 - src[q + 1]) * g * 0.8; d[o + 2] = src[q + 2] + (255 - src[q + 2]) * g * 0.8;
    }
    LC.fresh = !FL.on;
  }
  offL.getContext('2d').putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.clearRect(0, 0, w, h);
  ctx.drawImage(offL, 0, 0, w, h);
  const s = w / (2 * half), cx = w / 2 + LO.x * s, cy = h / 2 - LO.y * s, none = noLens();
  const P2 = (x, y) => [cx + x * s, cy - y * s];
  const isPoint = st.lens === 'point';
  // point mass: draw the "meatball"
  if (isPoint && !none) { blob(ctx, cx, cy, 7); }
  if (modeling()) drawGalaxy(ctx, w, s);
  // critical curves (hidden while playing hide and seek on "hard")
  ctx.lineWidth = 2;
  const showCC = !(gameHidden() && G.lvl === 'hard');
  if (!showCC || none) { /* nothing */ }
  else if (L.round) {
    if (L.thE > 0) { ring(ctx, cx, cy, L.thE * s, '#F6CF57', [7, 5]); label(ctx, cx, cy - L.thE * s - 6, 'critical curve θE', '#F6CF57', 1); }
    if (L.thR > 0) ring(ctx, cx, cy, L.thR * s, '#8CC8FF', [3, 4]);
  } else {
    poly(ctx, L.cv.tan, s, cx, cy, '#F6CF57', [7, 5]);
    poly(ctx, L.cv.rad, s, cx, cy, '#8CC8FF', [3, 4]);
    const top = L.cv.tan.reduce((a, p) => p[1] > a ? p[1] : a, 0);
    label(ctx, cx, cy - top * s - 6, 'critical curve', '#F6CF57', 1);
  }
  // mass centre
  if (!none) cross(ctx, cx, cy, 6, '#FFF4DC');
  if (modeling()) drawTargets(ctx, w, s);
  // images
  if (result) {
    if (result.ring && !(FL.on && el < FLASH_LEAD)) { ring(ctx, cx, cy, L.thE * s, '#BFE0FF', []); }
    shownImgs().forEach((im, k) => {
      if (im.closed) return;                                              // a closed ring: the light itself shows where it is
      const [px, py] = P2(im.x, im.y);
      if (modeling() && Math.abs(im.mu) < MU_VIS) return;                // model the lens: very faint images are not shown
      const s0 = FL.on && im.tau !== undefined ? flashSec(im.tau) : -1;
      if (FL.on && el < s0) return;                                    // its light is not here yet
      if (im.out && !gameHidden() && !quiet()) { outArrow(ctx, w, px, py, k + 1); return; }
      if (st.src === 'point') {
        const rad = Math.max(4, Math.min(16, 4 + 3.2 * Math.sqrt(Math.abs(im.mu))));
        if (FL.on && el - s0 < GLOW) {                                 // just arrived: a flash ring
          const g = (el - s0) / GLOW; ctx.beginPath(); ctx.arc(px, py, rad + 26 * g, 0, 7); ctx.strokeStyle = `rgba(255,255,255,${1 - g})`; ctx.lineWidth = 4; ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(px, py, rad, 0, 7); ctx.fillStyle = '#BFE0FF'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#1E1A17'; ctx.stroke();
      } else if (gameHidden() || quiet()) return;      // while playing, only the light shows where the images are
      else { cross(ctx, px, py, 5, '#1E1A17', 4); cross(ctx, px, py, 5, '#F6CF57', 2); }
      if (!gameHidden() && !quiet()) tag(ctx, px + 10, py - 10, String(k + 1));
    });
  }
  if (!modeling()) scalebar(ctx, w, h, half, cs.DL * 1e3 / P.ARC);
  // golden distance, easy: the frame turns from red (far from the golden distance) to blue (close)
  cv.parentElement.style.outline = golden() && G.lvl === 'easy' && !G.revealed ? '6px solid ' + hintCol(closeness(goldErr())) : '';
  cv.parentElement.style.outlineOffset = '-6px';
  $('radLeg').hidden = L.round ? !(L.thR > 0) : !L.cv.rad.length;
  $('ringLeg').textContent = 'tangential critical curve' + (showCC ? '' : ' (hidden in this game)');
  if (FL.on) $('lensInfo').textContent = '⚡ ' + flashClock(el);
  $('lensInfo').classList.toggle('show', FL.on);         // phones hide this label; the clock shows while flashing
  $('flashBtn').hidden = !flashOn();
  $('lensInfo').classList.toggle('withflash', flashOn());
}

// ---------- flash: the source lights up at one moment; the images appear in the order their light arrives ----------
function fdays(d) {                        // a time delay in words
  if (!(d > 0.0005)) return '0';
  if (d < 2) return fnum(d * 24, 2) + ' hours';
  if (d < 1000) return fnum(d, 3) + ' days';
  return fnum(d / 365.25, 3) + ' years';
}
const fdaysShort = d => fdays(d).replace(' hours', ' h').replace(' days', ' d').replace(' years', ' yr');   // for the table
function flashClock(el) {                  // time since the first light arrived, as a clock under the lens picture
  const tn = FL.b > FL.a ? FL.a + (FL.b - FL.a) * Math.min(1, Math.max(0, (el - FLASH_LEAD) / (FL.dur - FLASH_LEAD - FLASH_TAIL))) : FL.a;
  if (el < FLASH_LEAD) return 'flash!';
  const dd = (tn - FL.a) * L.daysPerAs2;
  return dd < 2 ? 'hour ' + Math.round(dd * 24) : dd < 1000 ? 'day ' + Math.round(dd) : 'year ' + (dd / 365.25).toFixed(1);
}
function startFlash() {
  if (!flashOn()) return;
  if (!LC.fl && st.src !== 'point') draw(false);        // the picture was made without arrival times
  stopFlash();
  // first and last arrival: images of a point source; for a galaxy, the spread of arrival times over its bright light
  let a = Infinity, b = -Infinity;
  if (st.src === 'point') for (const im of result.imgs) { a = Math.min(a, im.tau); b = Math.max(b, im.tau); }
  else if (LC.tau) {
    const v = []; for (let p = 0; p < LC.li8.length; p++) if (LC.li8[p] >= 40) v.push(LC.tau[p]);
    v.sort((x, y) => x - y);
    if (v.length) { a = v[Math.floor(0.005 * (v.length - 1))]; b = v[Math.ceil(0.995 * (v.length - 1))]; }
  }
  if (!isFinite(a)) { a = b = 0; }
  const nI = result.ring ? 1 : shownImgs().length;
  FL.a = a; FL.b = b; FL.dur = nI <= 3 ? 4.5 : nI <= 5 ? 8.5 : 9.5;      // at most 5 s for up to three images, 10 s for up to five
  FL.on = true; FL.t0 = performance.now();
  const sf = $('srcFlash'), r = fov.src;                              // the source flashes in the source plane
  sf.style.left = (50 + 50 * (st.bx-frame.x) / r) + '%'; sf.style.top = (50 - 50 * (st.by-frame.y) / r) + '%';
  sf.classList.remove('go'); void sf.offsetWidth; sf.classList.add('go');
  const step = () => {
    if (!FL.on) return;
    paintLens();
    if ((performance.now() - FL.t0) / 1000 >= FL.dur) { stopFlash(); paintLens(); renderTable(); return; }
    FL.raf = requestAnimationFrame(step);
  };
  FL.raf = requestAnimationFrame(step);
}
function stopFlash() { if (FL.on) { FL.on = false; cancelAnimationFrame(FL.raf); renderTable(); } }

let SC = '';
function renderSrc(fast) {
  const cv = $('cvSrc'), { ctx, w, h, W } = prep(cv);
  const half = fov.src, s = w / (2 * half), cx0 = w / 2 - frame.x*s, cy0 = h / 2 + frame.y*s, cx = cx0 + LO.x * s, cy = cy0 - LO.y * s, none = noLens();
  ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#06081A'; ctx.fillRect(0, 0, w, h);
  const f = srcInfo.f;
  if (f && !gameHidden()) {
    const n = fast ? Math.min(104, W) : Math.min(520, W, cv.clientWidth), kpcS = cs.DS * 1e3 / P.ARC, key = [n, half, st.src, srcInfo.R, st.par.eEll, st.par.eSpi, st.bx-frame.x, st.by-frame.y, kpcS].join('|');
    if (key !== SC) {                                   // drawn again only when the galaxy or the window has changed
      SC = key;
      const img = pixels(offS, n), d = img.data, pix = 2 * half / n, t = srcInfo.t, draw = srcInfo.draw, q2 = srcInfo.q2;
      for (let j = 0, o = 0; j < n; j++) {
        const y = (half - (j + 0.5) * pix - (st.by-frame.y)) * kpcS;
        for (let i = 0; i < n; i++, o += 4) {
          const x = (-half + (i + 0.5) * pix - (st.bx-frame.x)) * kpcS, li = q2 ? gIndex(q2(x, y)) : lIndex(draw(x, y) / t);
          d[o] = 6 + (LLUT[li * 3] - 6) * li / 255; d[o + 1] = 8 + (LLUT[li * 3 + 1] - 8) * li / 255; d[o + 2] = 26 + (LLUT[li * 3 + 2] - 26) * li / 255; d[o + 3] = 255;
        }
      }
      offS.getContext('2d').putImageData(img, 0, 0);
    }
    ctx.imageSmoothingEnabled = true; ctx.drawImage(offS, 0, 0, w, h);
  }
  // caustics
  ctx.lineWidth = 2.5;
  if (none) { /* no lens yet: no caustics */ }
  else if (L.round) {
    if (st.lens === 'nfw' && L.betaR > 0) { ring(ctx, cx, cy, L.betaR * s, '#F6CF57', []); if (!quiet()) label(ctx, cx, cy - L.betaR * s - 6, 'caustic: 3 images inside', '#F6CF57', 1); }
    if (st.lens === 'sis' && L.thE > 0) { ring(ctx, cx, cy, L.thE * s, '#F6CF57', [7, 5]); if (!quiet()) label(ctx, cx, cy - L.thE * s - 6, 'cut · inside: 2 images', '#F6CF57', 1); }
    if (L.thE > 0) { ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fillStyle = '#F6CF57'; ctx.fill(); }
  } else {
    poly(ctx, L.cv.cut, s, cx, cy, '#F6CF57', [7, 5]);
    poly(ctx, L.cv.radC, s, cx, cy, '#F6CF57', []);
    poly(ctx, L.cv.tanC, s, cx, cy, '#F6CF57', []);
    const top = L.cv.tanC.reduce((a, p) => p[1] > a ? p[1] : a, 0);
    if (!quiet()) {
      label(ctx, cx, cy - top * s - 6, 'caustic', '#F6CF57', 1);
      const ct = L.cv.cut.reduce((a, p) => Math.max(a, p[1]), 0);
      if ((ct - top) * s > 24) label(ctx, cx, cy - ct * s - 6, 'cut', '#F6CF57', 1);
    }
  }
  if ((!ringing() || G.revealed) && !none) cross(ctx, cx, cy, 9, '#FFF4DC');      // ring master: find the axis from the ring, not from the +
  const px = cx0 + st.bx * s, py = cy0 - st.by * s;
  if (finding()) drawGuesses(ctx, s, cx0, cy0);
  if (finding() && G.revealed) {   // where it really was, and how close you had to be
    ring(ctx, px, py, G.tol * s, '#FFFFFF', [5, 4]);
  }
  if (!gameHidden()) {
    if (!f) star(ctx, px, py, G.on ? 13 : 10);
    else { ctx.beginPath(); ctx.arc(px, py, 14, 0, 7); ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(246,207,87,.85)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); }
  }
  if (!ringing() && !modeling()) scalebar(ctx, w, h, half, cs.DS * 1e3 / P.ARC);
  $('srcZ').innerHTML = modeling() ? 'z<sub>S</sub> ' + fz(st.zs) : '';
  $('srcTitle').textContent = modeling() ? 'Source' : 'Source plane';
  $('lensTitle').textContent = modeling() ? 'Lens' : 'Lens plane';
  $('srcLegend').textContent = finding() ? (G.revealed ? 'star or dotted circle = the hidden source · dashed white circle = close enough · dots = your tries' : 'tap where you think the source is hiding · ' + lineTxt())
    : ringing() ? 'drag the galaxy or use the arrows' + (G.lvl === 'hard' ? ' · pinch or use the ruler to change its size' : '')
    : modeling() ? ''
    : frame.x || frame.y ? 'View follows the source · zoom out to see the lens axis' : '+ = straight behind the lens centre' + (golden() ? '' : st.lens === 'point' ? ' · a point mass gives 2 images off axis' : ' · ' + lineTxt());
}

// what the yellow lines in the source plane mean. The cut of an isothermal lens is not a caustic: one image appears there, faintly.
const lineTxt = () => st.lens === 'point' ? 'a point mass gives 2 images off axis'
  : (L.round && st.lens === 'sis' ? 'caustic = the point in the centre' : 'solid line = caustic (2 images come or go)') + (st.lens === 'sis' ? ' · dashed line = cut (1 image comes or goes)' : '');

// ---------- small drawing helpers ----------
function ring(ctx, x, y, r, col, dash) { if (!(r > 0.5)) return; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.stroke(); ctx.setLineDash([]); }
function poly(ctx, pts, s, cx, cy, col, dash) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(cx + x * s, cy - y * s) : ctx.moveTo(cx + x * s, cy - y * s)); ctx.closePath();
  ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
}
function cross(ctx, x, y, r, col, lw = 2) { ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
function label(ctx, x, y, t, col, r) {
  if (ctx.canvas.clientWidth < 260) return;   // small squares on phones: no labels, they would cover the images
  if (r && y < 56) y += 32;   /* too close to the title chip: put it just inside the circle */
  ctx.font = '700 13px "Comic Neue", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#06081A'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); }
function tag(ctx, x, y, t) {
  ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fillStyle = '#F6CF57'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1E1A17'; ctx.stroke();
  ctx.fillStyle = '#1E1A17'; ctx.font = '15px Bangers, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y + 1); ctx.textBaseline = 'alphabetic';
}
// an image outside the picture: an arrow at the edge points to it (tap − to zoom out)
function outArrow(ctx, w, x, y, k) {
  const c = w / 2, dx = x - c, dy = y - c, f = (c - 16) / Math.max(Math.abs(dx), Math.abs(dy)), px = c + dx * f, py = c + dy * f, a = Math.atan2(dy, dx);
  ctx.save(); ctx.translate(px, py); ctx.rotate(a);
  ctx.beginPath(); for (const [u, v] of [[14, 0], [2, -9], [2, -4], [-12, -4], [-12, 4], [2, 4], [2, 9]]) ctx.lineTo(u, v); ctx.closePath(); ctx.fillStyle = '#F6CF57'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1E1A17'; ctx.stroke(); ctx.restore();
  tag(ctx, px - 19 * Math.cos(a), py - 19 * Math.sin(a), String(k));
}
function blob(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * .3, y - r * .3, 1, x, y, r);
  g.addColorStop(0, '#C9683F'); g.addColorStop(1, '#6B2E19');
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1E1A17'; ctx.stroke();
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * .45 : r; ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); }
  ctx.closePath(); ctx.fillStyle = '#BFE0FF'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1E1A17'; ctx.stroke();
}
function scalebar(ctx, w, h, half, kpcPerAs) {
  const kOnly = golden(), len = kOnly ? nice(half * kpcPerAs * 0.45) / kpcPerAs : nice(half * 0.45), px = len / (2 * half) * w;
  const x1 = w - 12, x0 = x1 - px, y = h - 14;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.strokeStyle = '#06081A'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = '#FFF4DC'; ctx.lineWidth = 3; ctx.stroke(); ctx.lineCap = 'butt';
  const t1 = fnum(len) + '″', t2 = flen(len * kpcPerAs);
  ctx.textAlign = 'right'; ctx.font = '700 13px "Comic Neue", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = '#06081A';
  const tt = kOnly ? t2 : t1 + '  =  ' + t2;
  ctx.strokeText(tt, x1, y - 8); ctx.fillStyle = '#FFF4DC'; ctx.fillText(tt, x1, y - 8);
}

// ---------- side view: observer, lens plane, source plane; planes can be dragged ----------
const STARS = Array.from({ length: 90 }, (_, i) => [(Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1, (Math.sin(i * 78.233) * 12543.1 % 1 + 1) % 1, (i % 3) * .5 + .6]);
const SV = { ok: false };
function placeLabels(xL, xS, w, xO) {
  // centre each label under its plane, but never on top of each other or of "You"
  const a = $('labL'), b = $('labS'), wa = a.offsetWidth, wb = b.offsetWidth, gap = 8;
  const minA = 4 + wa / 2, maxB = w - 4 - wb / 2, need = (wa + wb) / 2 + gap;
  let ca = Math.max(xL, minA), cb = Math.min(xS, maxB);
  if (cb - ca < need) {
    const mid = (ca + cb) / 2; ca = mid - need / 2; cb = mid + need / 2;
    if (ca < minA) { ca = minA; cb = ca + need; }
    if (cb > maxB) { cb = maxB; ca = cb - need; }
  }
  a.style.left = (ca + 3) + 'px'; b.style.left = (cb + 3) + 'px';   // +3: panel border
  return { ca, cb, ha: a.offsetHeight, hb: b.offsetHeight };
}
function renderSide() {
  const { ctx, w, h } = prep($('cvSide'));
  ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#06081A'; ctx.fillRect(0, 0, w, h);
  for (const [a, b, r] of STARS) { ctx.fillStyle = 'rgba(243,238,223,.55)'; ctx.fillRect(a * w, b * h, r, r); }
  const ph = PHONE.matches;
  const top = ph ? 30 : 44, bot = h - (ph ? 44 : 52);
  const xO = Math.max(28, w * 0.045);
  const hh = Math.max(20, (bot - top) * 0.42);
  const eu = { x: hh * 0.42, y: -hh * 0.2 }, ev = { x: 0, y: -hh };
  const cy = (top + bot) / 2, x0 = xO + 30, xEnd = w - eu.x - 12;
  const X = dc => x0 + (xEnd - x0) * dc / dcAxis();
  const xL = X(cs.DcL), xS = X(cs.DcS);
  Object.assign(SV, { ok: true, x0, xEnd, xL, xS, eu, ptop: cy - hh * 1.2, pbot: cy + hh * 1.2 });
  const Lsc = fov.lens;
  const Pt = (cx, u, v) => ({ x: cx + u * eu.x + v * ev.x, y: cy + u * eu.y + v * ev.y });
  const plane = (cx, fill, edge, lw) => {
    const c = [Pt(cx, -1, -1), Pt(cx, 1, -1), Pt(cx, 1, 1), Pt(cx, -1, 1)];
    ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw || 2.5; ctx.strokeStyle = edge; ctx.stroke();
  };
  // ruler: distance today, marked in redshift
  const ry = ph ? 22 : 34;
  ctx.strokeStyle = 'rgba(243,238,223,.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(X(0), ry); ctx.lineTo(X(dcAxis()), ry); ctx.stroke();
  ctx.font = '700 12px "Comic Neue", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(243,238,223,.8)';
  let lastX = -99;
  if (!hideZ()) for (const z of golden() ? [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5].filter(z => P.Dc(z) <= dcAxis()) : [0, 0.5, 1, 2, 3, 5, 10]) {
    const x = X(P.Dc(z)); ctx.beginPath(); ctx.moveTo(x, ry - 4); ctx.lineTo(x, ry + 4); ctx.stroke();
    if (x - lastX > 40) { ctx.fillText('z=' + z, x, ry - 7); lastX = x; }
  }
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(243,238,223,.75)';
  if (!ph) ctx.fillText(golden() ? 'drag lens or use ← →' : 'distance today · drag a plane ↔', 10, 13);
  // optical axis
  ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(243,238,223,.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(xO, cy); ctx.lineTo(xS + eu.x, cy); ctx.stroke(); ctx.setLineDash([]);
  const act = SV.drag;
  plane(xS, 'rgba(140,200,255,.10)', act === 'S' ? '#F6CF57' : '#F3EEDF');
  const hintL = golden() && G.lvl === 'easy' && !G.revealed;
  plane(xL, 'rgba(184,50,31,.16)', hintL ? hintCol(closeness(goldErr())) : act === 'L' ? '#F6CF57' : '#F3EEDF', hintL ? 5 : 2.5);
  if (golden() && G.revealed) {          // where the golden distance is
    const xg = X(P.Dc(G.zopt)), c = [Pt(xg, -1, -1), Pt(xg, 1, -1), Pt(xg, 1, 1), Pt(xg, -1, 1)];
    ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath();
    ctx.setLineDash([6, 4]); ctx.lineWidth = 3; ctx.strokeStyle = '#F6CF57'; ctx.stroke(); ctx.setLineDash([]);
    // a gold mark on the ruler, labelled just under it
    ctx.beginPath(); ctx.moveTo(xg, ry + 2); ctx.lineTo(xg - 7, ry + 12); ctx.lineTo(xg + 7, ry + 12); ctx.closePath(); ctx.fillStyle = '#F6CF57'; ctx.fill();
    ctx.font = (ph ? 14 : 16) + 'px Bangers, Impact, sans-serif'; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = '#06081A';
    ctx.strokeText('golden', xg + 9, ry + 14); ctx.fillStyle = '#F6CF57'; ctx.fillText('golden', xg + 9, ry + 14);
  }
  // lens content
  const C0 = Pt(xL, 0, 0);
  const lr = Math.max(5, Math.min(hh * 0.28, 9 + 4 * Math.log10(1 + L.Menc / 1e10)));
  blob(ctx, C0.x, C0.y, lr);
  if (L.thE > 0 && L.thE / Lsc < 1.05) {
    ctx.beginPath();
    for (let k = 0; k <= 64; k++) { const a = k / 64 * 2 * Math.PI, p = Pt(xL, L.thE / Lsc * Math.cos(a), L.thE / Lsc * Math.sin(a)); k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#F6CF57'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
  }
  // source and rays (noodles) from the source via each image to us
  const cl = v => Math.max(-1, Math.min(1, v));
  const S0 = Pt(xS, cl(st.bx / Lsc), cl(st.by / Lsc));
  const O = { x: xO, y: cy };
  // a ring: eight light paths around the lens, through the critical curve; otherwise one path for each image
  const imgs = !result ? [] : result.ring || result.closed ? Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4, r = rcTable()[k * 45]; return { x: r * Math.cos(a), y: r * Math.sin(a) }; }).concat(shownImgs().filter(im => !im.closed)) : result.imgs;
  ctx.setLineDash([2, 5]); ctx.strokeStyle = 'rgba(191,224,255,.7)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(S0.x, S0.y); ctx.stroke(); ctx.setLineDash([]);
  for (const im of imgs) {
    const I = Pt(xL, cl(im.x / Lsc), cl(im.y / Lsc));
    for (const [col, lw] of [['#1E1A17', 6], ['#F6CF57', 3]]) {
      ctx.beginPath(); ctx.moveTo(S0.x, S0.y); ctx.arcTo(I.x, I.y, O.x, O.y, Math.min(26, Math.hypot(I.x - O.x, I.y - O.y) * 0.3)); ctx.lineTo(O.x, O.y);
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
  if (srcInfo.f) {
    const g = ctx.createRadialGradient(S0.x, S0.y, 1, S0.x, S0.y, 13);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(.5, '#BFE0FF'); g.addColorStop(1, 'rgba(140,200,255,0)');
    ctx.beginPath(); ctx.ellipse(S0.x, S0.y, 14, st.src === 'spiral' ? 8 : 11, -0.4, 0, 7); ctx.fillStyle = g; ctx.fill();
  } else star(ctx, S0.x, S0.y, 8);
  // observer (Earth) and its label
  ctx.beginPath(); ctx.arc(O.x, O.y, 11, 0, 7); ctx.fillStyle = '#3E7FCB'; ctx.fill();
  ctx.beginPath(); ctx.arc(O.x - 3, O.y - 2, 5, 0, 7); ctx.fillStyle = '#2F7D43'; ctx.fill();
  ctx.beginPath(); ctx.arc(O.x, O.y, 11, 0, 7); ctx.lineWidth = 2.5; ctx.strokeStyle = '#1E1A17'; ctx.stroke();
  ctx.textAlign = 'center'; ctx.font = (ph ? 16 : 19) + 'px Bangers, Impact, sans-serif'; ctx.fillStyle = '#F6CF57';
  if (ph) ctx.fillText('You', O.x, cy - 16);
  else {
    ctx.fillText('You', O.x, cy + 34);
    ctx.font = '700 13px "Comic Neue", sans-serif'; ctx.fillStyle = '#F3EEDF'; ctx.fillText('z = 0', O.x, cy + 50);
  }
  // labels with the typed distances; a dotted leader when a label had to move aside
  const lp = placeLabels(xL, xS, w, xO);
  ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(246,207,87,.8)'; ctx.lineWidth = 1.5;
  for (const [x, c, lh] of [[xL, lp.ca, lp.ha], [xS, lp.cb, lp.hb]]) {
    ctx.beginPath(); ctx.moveTo(x, cy + hh * 1.2 + 2); ctx.lineTo(c, h - 9 - lh - 2); ctx.stroke();
  }
  ctx.setLineDash([]);
}

// ---------- images of extended sources ----------
// The search does not depend on the zoom: its square is just big enough for every image of the galaxy (P.reach).
const WK = new Map();                                              // work buffers, one set per grid size
function analyzeExtended(Nc) {
  const f = srcInfo.f, inn = srcInfo.in, kpcS = cs.DS * 1e3 / P.ARC, bx = st.bx, by = st.by, NN = Nc * Nc, a = [0, 0];
  const Ro = srcInfo.Ro / kpcS, need = 1.02 * P.reach(L, Math.hypot(bx, by) + Ro);
  const half = 1.1 ** Math.ceil(Math.log(need) / Math.log(1.1)), pix = 2 * half / Nc;       // in steps of 10 %, so that the lens map can be kept
  const M = lensMap(Nc, half, true), h = Nc >> 1, fine = Nc >= 360;
  const quad = (i, j) => (j < h ? h - 1 - j : j - h) * h + (i < h ? h - 1 - i : i - h);
  let wk = WK.get(Nc); if (!wk) WK.set(Nc, wk = { mask: new Uint8Array(NN), lab: new Int32Array(NN), stack: new Int32Array(NN), dl: new Int32Array(NN) });
  // For the outline we need a yes/no answer, not the flux in the spiral arms.
  // Brightness is evaluated only within each component during integration.
  const inside = srcInfo.q2 ? (u,v) => srcInfo.q2(u,v) < 1 :
    (u,v) => u*u+v*v <= srcInfo.Ro*srcInfo.Ro && srcInfo.m(u,v) > srcInfo.tm;
  const { mask, lab, stack, dl } = wk; lab.fill(0);                // mask: 0 = no light, 1 = negative parity, 2 = positive parity
  for (let j = 0, p = 0; j < Nc; j++) { const y = half - (j + 0.5) * pix, up = j < h;
    for (let i = 0; i < Nc; i++, p++) { const x = -half + (i + 0.5) * pix, k = quad(i, j), ax = i < h ? -M.ax[k] : M.ax[k], ay = up ? M.ay[k] : -M.ay[k];
      mask[p] = inside((x - ax - bx) * kpcS, (y - ay - by) * kpcS) ? 1 + M.sg[k] : 0; } }
  // connected parts (8 neighbours), never across a critical curve (where the parity flips);
  // touch: the part borders on another one along the tangential critical curve (the parts of a ring do)
  const comps = [];
  for (let p = 0; p < NN; p++) {
    if (!mask[p] || lab[p]) continue;
    const id = comps.length + 1, s = mask[p]; let sp = 0, n = 0, i0 = Nc, i1 = -1, j0 = Nc, j1 = -1, touch = false;
    stack[sp++] = p; lab[p] = id;
    while (sp) {
      const q = stack[--sp], i = q % Nc, j = (q / Nc) | 0; n++;
      if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= Nc || nj >= Nc) continue;
        const nq = nj * Nc + ni; if (!mask[nq]) continue;
        if (mask[nq] !== s) { if (!touch) { const l = L.lams(-half + (i + 0.5) * pix, half - (j + 0.5) * pix); touch = Math.abs(l[0]) < Math.abs(l[1]); } }
        else if (!lab[nq]) { lab[nq] = id; stack[sp++] = nq; }
      }
    }
    comps.push({ id, i0, i1, j0, j1, s: s - 1, touch, n });
  }
  // a very small galaxy can give an image smaller than one pixel, which the grid above may not hit at all:
  // every image of the source centre that has no part yet gets a small box of its own
  if (srcRadiusAs() < 3 * pix) {
    for (const im of P.images(L, bx, by).imgs) {
      const ic = Math.floor((im.x + half) / pix), jc = Math.floor((half - im.y) / pix);
      if (ic < 0 || jc < 0 || ic >= Nc || jc >= Nc) continue;
      let hit = false;
      for (let dj = -2; dj <= 2 && !hit; dj++) for (let di = -2; di <= 2; di++) {
        const ni = ic + di, nj = jc + dj; if (ni < 0 || nj < 0 || ni >= Nc || nj >= Nc) continue;
        const l = lab[nj * Nc + ni]; if (l && comps[l - 1].s === (im.mu > 0 ? 1 : 0)) { hit = true; break; }
      }
      if (hit) continue;
      const id = comps.length + 1, i0 = Math.max(0, ic - 1), i1 = Math.min(Nc - 1, ic + 1), j0 = Math.max(0, jc - 1), j1 = Math.min(Nc - 1, jc + 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!lab[j * Nc + i]) lab[j * Nc + i] = id;
      comps.push({ id, i0, i1, j0, j1, s: im.mu > 0 ? 1 : 0, touch: false, n: Infinity });
    }
  }
  // grow labels by 3 pixels so fine sampling can catch edges (stack serves as the list of new pixels)
  dl.set(lab);
  let na = 0; for (let p = 0; p < NN; p++) if (lab[p]) {
    const i = p % Nc; if (i > 0 && i < Nc - 1 && p >= Nc && p < NN - Nc && lab[p - 1] && lab[p + 1] && lab[p - Nc] && lab[p + Nc]) continue;     // inside: nothing to grow
    stack[na++] = p; }
  for (let step = 1, from = 0; step <= 3; step++) {
    const to = na;
    for (let k = from; k < to; k++) { const q = stack[k], i = q % Nc;
      if (i + 1 < Nc && !dl[q + 1]) { dl[q + 1] = dl[q]; stack[na++] = q + 1; }
      if (i > 0 && !dl[q - 1]) { dl[q - 1] = dl[q]; stack[na++] = q - 1; }
      if (q + Nc < NN && !dl[q + Nc]) { dl[q + Nc] = dl[q]; stack[na++] = q + Nc; }
      if (q >= Nc && !dl[q - Nc]) { dl[q - Nc] = dl[q]; stack[na++] = q - Nc; } }
    from = to;
  }
  const Fiso = srcInfo.Liso / (kpcS * kpcS);          // source flux inside half-light contour, arcsec^2 units
  const imgs = [], maxS = fine ? 260 : Nc === 112 ? 72 : 130;
  // parts that hold an image of the galaxy's centre (labels after growing)
  let held = null;
  const holds = id => { if (!held) { held = new Set(); for (const q of P.images(L, bx, by).imgs) { const i = Math.floor((q.x + half) / pix), j = Math.floor((half - q.y) / pix); if (i >= 0 && j >= 0 && i < Nc && j < Nc) held.add(dl[j * Nc + i]); } } return held.has(id); };
  if (comps.length > 30) for (const c of comps) if (holds(c.id)) c.n = Infinity;
  for (const c of comps.sort((a, b) => b.n === a.n ? 0 : b.n - a.n).slice(0, 30)) {                  // these and the largest parts first
    const I0 = Math.max(0, c.i0 - 3), I1 = Math.min(Nc - 1, c.i1 + 3), J0 = Math.max(0, c.j0 - 3), J1 = Math.min(Nc - 1, c.j1 + 3);
    // sub-sampling: at most 260 x 260 points per image (72 x 72 while dragging); on the full-quality pass an image
    // at most 4 pixels wide gets up to 32 x 32 points per pixel, otherwise up to 8 x 8
    const tiny = fine && c.i1 - c.i0 < 4 && c.j1 - c.j0 < 4;
    const ff = Math.max(1, Math.min(tiny ? 32 : 8, Math.floor(maxS / Math.max(I1 - I0 + 1, J1 - J0 + 1))));
    const fp = pix / ff; let F = 0, sx = 0, sy = 0, best = -1, bxp = 0, byp = 0;
    // light in the pixels i0..i1, j0..j1, n x n points each: the parity is tested only where it can change
    const sample = (i0, i1, j0, j1, n, peak) => { const g = pix / n; let Fq = 0, xq = 0, yq = 0;
      for (let cj = j0; cj <= j1; cj++) for (let ci = i0; ci <= i1; ci++) { if (dl[cj * Nc + ci] !== c.id) continue;
        const k = quad(ci, cj), mix = M.mix[k]; if (!mix && M.sg[k] !== c.s) continue;
        for (let kj = 0; kj < n; kj++) { const y = half - cj * pix - (kj + 0.5) * g;
          for (let ki = 0; ki < n; ki++) { const x = -half + ci * pix + (ki + 0.5) * g;
            L.alpha(x, y, a); const v = inn((x - a[0] - bx) * kpcS, (y - a[1] - by) * kpcS);
            if (!(v > 0) || (mix && (L.det(x, y) > 0 ? 1 : 0) !== c.s)) continue;
            Fq += v; xq += v * x; yq += v * y; if (peak && v > best) { best = v; bxp = x; byp = y; } } } }
      return [Fq, xq, yq]; };
    [F, sx, sy] = sample(I0, I1, J0, J1, ff, true);
    if (F <= 0) continue;
    if (fine) {
      // the centre of an elliptical (Sersic) galaxy is a sharp peak: sample the 3 x 3 pixels around the brightest point
      // 4 times finer and replace their share (this removes most of the sampling noise of the peak)
      const pi = Math.floor((bxp + half) / pix), pj = Math.floor((half - byp) / pix);
      const i0 = Math.max(I0, pi - 1), i1 = Math.min(I1, pi + 1), j0 = Math.max(J0, pj - 1), j1 = Math.min(J1, pj + 1), ffr = Math.min(64, 4 * ff);
      const [F0, x0, y0] = sample(i0, i1, j0, j1, ff), [Fr, xr, yr] = sample(i0, i1, j0, j1, ffr), w = (ff / ffr) ** 2;
      F += Fr * w - F0; sx += xr * w - x0; sy += yr * w - y0;
    }
    const mu = F * fp * fp / Fiso, x = sx / F, y = sy / F, W = fov.lens;
    const xa = -half + c.i0 * pix, xb = -half + (c.i1 + 1) * pix, ya = half - (c.j1 + 1) * pix, yb = half - c.j0 * pix;
    imgs.push({ id: c.id, x, y, r: Math.hypot(x, y), mu: (c.s ? 1 : -1) * mu, touch: c.touch, edge: xa < -W || xb > W || ya < -W || yb > W, out: Math.max(Math.abs(x), Math.abs(y)) > W, tau: L.fermat(bxp, byp) });
  }
  imgs.sort((a, b) => Math.abs(b.mu) - Math.abs(a.mu));
  // Where a long arc gets thinner than a pixel, the grid breaks it into crumbs. A part with less than 1 % of the light of the
  // brightest image, close to the tangential critical curve and without an image of the galaxy's centre, is such a crumb (elsewhere: less than 0.2 %): its light goes to the nearest part of the same parity.
  if (imgs.length > 1) {
    const lim = 0.01 * Math.max(...imgs.map(im => Math.abs(im.mu)));
    const near = im => { const f = im.r / rcTable()[(Math.round(Math.atan2(im.y, im.x) * 180 / Math.PI) + 360) % 360]; return f > 0.6 && f < 1.6; };
    const small = imgs.filter(im => Math.abs(im.mu) < (near(im) ? lim : 0.2 * lim));
    if (small.length) {
      for (const im of small) {
        if (holds(im.id)) continue;
        let to = null, dm = Infinity;
        for (const q of imgs) if (Math.abs(q.mu) >= lim && q.mu * im.mu > 0) { const e = Math.hypot(q.x - im.x, q.y - im.y); if (e < dm) { dm = e; to = q; } }
        if (!to) continue;
        const m = to.mu + im.mu; to.x = (to.x * to.mu + im.x * im.mu) / m; to.y = (to.y * to.mu + im.y * im.mu) / m; to.r = Math.hypot(to.x, to.y); to.mu = m;
        to.touch = to.touch || im.touch; to.edge = to.edge || im.edge; to.out = Math.max(Math.abs(to.x), Math.abs(to.y)) > fov.lens; im.mu = 0;
      }
      imgs.sort((a, b) => Math.abs(b.mu) - Math.abs(a.mu));
    }
  }
  const res = { ring: false, imgs: imgs.filter(im => Math.abs(im.mu) > 1e-3) };
  // a closed ring: the galaxy's image goes all the way round the critical curve. The critical curve cuts it into an outer and
  // an inner part of opposite parity; they are shown as one ring, not as separate images.
  if (L.thE > 0 && res.imgs.filter(im => im.touch).length > 1 && ringClosed(bx, by, kpcS)) {
    const parts = res.imgs.filter(im => im.touch);
    parts.forEach(im => im.part = true);
    res.closed = { closed: true, r: L.thE, mu: parts.reduce((s, im) => s + Math.abs(im.mu), 0), tau: Math.min(...parts.map(im => im.tau)), edge: parts.some(im => im.edge) };
  }
  return res;
}
// Is the ring closed? Round lens: exactly when the galaxy's outline covers the point behind the lens centre (the tangential caustic),
// because then the whole critical curve is lit. Oval lens: when the outline covers the whole tangential caustic, or when there is light
// in every direction around the lens (the ring can pass a small dark piece of the critical curve).
const ringClosed = (bx, by, kpcS) => L.round ? srcInfo.in(-bx * kpcS, -by * kpcS) > 0
  : L.cv.tanC.every(([x, y]) => srcInfo.in((x - bx) * kpcS, (y - by) * kpcS) > 0) || ringFrac(bx, by) === 1;
// what the player sees: a closed ring counts as one thing, then the other images
const shownImgs = () => !result ? [] : result.closed ? [result.closed, ...result.imgs.filter(im => !im.part)] : result.imgs;

// ---------- table ----------
function renderTable() {
  const kL = cs.DL * 1e3 / P.ARC;
  const tE = L.thE, list = shownImgs(), closed = !!result.closed, more = list.length - (closed ? 1 : 0);
  const cntTxt = n => n + (n === 1 ? ' image' : ' images'), ringTxt = 'a ring' + (more ? ' + ' + cntTxt(more) : '');
  const tEtxt = tE > 0 ? fnum(tE) + '″ = ' + flen(tE * kL) : 'none';
  const Mtxt = tE > 0 ? fmass(L.Menc) : '–';
  $('kv').innerHTML =
    `<div><span>Einstein radius θ<sub>E</sub></span><b>${tEtxt}</b></div>` +
    `<div><span>Mass inside θ<sub>E</sub></span><b>${Mtxt}</b></div>` +
    `<div><span>Number of images</span><b>${result.ring ? 'a ring' : closed ? ringTxt : list.length}</b></div>` +
    // two kinds of distance (hidden while the lens distance is the secret of a Golden distance game)
    (hideZ() ? '' :
      `<div class="wide"><span>Distance today (comoving χ): lens · source</span><b>${Math.round(cs.DcL)} Mpc · ${Math.round(cs.DcS)} Mpc</b></div>` +
      `<div class="wide"><span>Distances for lensing (angular-diameter): D<sub>L</sub> · D<sub>S</sub> · D<sub>LS</sub></span><b>${Math.round(cs.DL)} Mpc · ${Math.round(cs.DS)} Mpc · ${Math.round(cs.DLS)} Mpc</b></div>`);
  const z0 = v => Math.abs(v) < 1e-6 * Math.max(tE, fov.lens) ? 0 : v;   // rounding noise of the image finder shows as 0
  const tdOn = flashOn() && !result.ring && list.length > 0;        // flash: time delays after the first image
  const tFirst = tdOn ? Math.min(...list.map(im => im.tau)) : 0;
  const dtOf = im => fdays((im.tau - tFirst) * L.daysPerAs2);
  let rows = '';
  if (result.ring) rows = `<tr><td>ring</td><td colspan="5">Source exactly behind the lens: an Einstein ring of radius ${fnum(tE)}″ (μ is infinite for a point source)</td></tr>`;
  else list.forEach((im, k) => {
    rows += `<tr><td>${im.closed ? 'ring' : k + 1}${im.edge ? ' *' : ''}</td><td>${im.closed ? '–' : fnum(z0(im.x))}</td><td>${im.closed ? '–' : fnum(z0(im.y))}</td><td>${fnum(im.r)}″</td><td>${flen(im.r * kL)}</td><td>${im.closed ? fnum(im.mu) : (im.mu > 0 ? '+' : '−') + fnum(Math.abs(im.mu))}</td>${tdOn ? '<td>' + fdaysShort((im.tau - tFirst) * L.daysPerAs2) + '</td>' : ''}</tr>`;
  });
  $('imgTbl').innerHTML = `<thead><tr><th>Image</th><th>x (″)</th><th>y (″)</th><th colspan="2">d<sub>c</sub></th><th>μ</th>${tdOn ? '<th>Δt</th>' : ''}</tr></thead><tbody>${rows}</tbody>`;
  const tot = result.imgs.reduce((a, im) => a + Math.abs(im.mu), 0);
  const nI = list.length, rest = list.filter(im => !im.closed);
  const muList = result.ring ? 'Einstein ring' : (closed ? 'Einstein ring: μ = ' + fnum(result.closed.mu, 2) + ' in total' + (more ? ' · ' + cntTxt(more) : '') : cntTxt(nI)) + (rest.length ? ': μ = ' + rest.map(im => (im.mu > 0 ? '+' : '−') + fnum(Math.abs(im.mu), 2)).join(', ') : '');
  $('keyNums').innerHTML =
    `<div><span>Einstein radius θ<sub>E</sub></span><b><i>θ<sub>E</sub> = </i>${tEtxt}</b></div>` +
    `<div><span>Mass inside θ<sub>E</sub></span><b><i>M(&lt;θ<sub>E</sub>) = </i>${Mtxt}</b></div>` +
    `<div><span>Images · model μ</span><b>${muList}</b></div>` +
    (tdOn && nI > 1 ? `<div><span>Time delays Δt (after the first image)</span><b><i>Δt: </i>${list.map(dtOf).join(', ')}</b></div>` : '');
  if (!FL.on) $('lensInfo').textContent = gameHidden() || quiet() ? '' : (tE > 0 ? 'θE = ' + fnum(tE) + '″ · ' : '') + (result.ring || closed ? 'Einstein ring!' : cntTxt(nI)) + (list.some(im => im.out) ? ' · zoom out to see all' : '');
  $('srcOv').textContent = gameHidden() ? 'tap or arrows + Enter' : finding() ? 'here it was!' : quiet() ? '' : 'drag or use arrow keys';
  // golden distance: only the Einstein radius in kpc (4 digits, so that small changes near the top can be seen)
  $('hudVal').innerHTML = golden() && !G.busy ? '<span>Einstein radius </span>' + ((L.round ? L.thE : L.thE0) * L.kL).toPrecision(4) + ' kpc'
    : ringing() && !G.busy ? '<span>Ring </span>' + Math.round(100 * ringFrac(st.bx, st.by)) + ' % complete'
    : modeling() && !G.busy ? modelStatus() : '';
  const ext = st.src !== 'point';
  $('tblNote').innerHTML =
    (result.imgs.length > 1 ? 'The model predicts ' + fnum(tot) + ' times the unlensed flux in all images combined. ' : '') +
    'x, y: position of the ' + (ext ? 'centre of light' : 'image') + ' seen from the lens centre (x to the right, y up). d<sub>c</sub>: distance from the lens centre. The lens model predicts a flux ratio |μ| relative to the unlensed source. A minus sign indicates a mirror image. Observed ratios can differ.' +
    (closed ? ' Ring: the image of the galaxy goes all the way round the lens; d<sub>c</sub> is the Einstein radius and μ is the model flux ratio for the whole ring.' : '') +
    (list.some(i => i.edge) ? ' * partly or completely outside the picture: zoom out to see all.' : '') +
    (tdOn ? ' Δt: how much later the light of a flash arrives in this image than in the first image' + (ext ? ' (light from the centre of the galaxy)' : '') + ' (h = hours, d = days, yr = years).' : '') +
    (hideZ() ? '<br>' : '<br>Two kinds of distance: the Mpc boxes and the side view show the distance today (comoving distance χ). Lensing uses angular-diameter distances, D = χ/(1 + z) and D<sub>LS</sub> = (χ<sub>S</sub> − χ<sub>L</sub>)/(1 + z<sub>S</sub>), so D<sub>LS</sub> is not D<sub>S</sub> − D<sub>L</sub>. ') +
    `Σ<sub>cr</sub> = ${fnum(L.Scr / 1e6)} M☉/pc².` +
    (st.lens === 'nfw' ? ` Halo: r<sub>200</sub> = ${flen(L.r200)}, scale radius r<sub>s</sub> = ${flen(L.rs)}.` : '') +
    (L.round ? '' : ' Elliptical lens: θ<sub>E</sub> is the radius of a circle with the same area as the critical curve, and the mass is the mass inside the critical curve.');
}

// ---------- update loop ----------
let raf = 0, fastPending = false, timer = 0;
function update(fast) {
  if (FL.on) stopFlash();
  fastPending = fast;
  if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(fastPending); });
  clearTimeout(timer);
  if (fast) timer = setTimeout(() => update(false), 250);
}
function draw(fast) {
  computeModel(); frameSource();
  if (noLens()) result = { ring: false, imgs: [{ x: st.bx - LO.x, y: st.by - LO.y, r: Math.hypot(st.bx - LO.x, st.by - LO.y), mu: 1, tau: 0 }] };
  else if (st.src === 'point') { result = P.images(L, st.bx - LO.x, st.by - LO.y); for (const im of result.imgs) { im.tau = im.r > 0 ? L.fermat(im.x, im.y) : 0; im.edge = im.out = !modeling() && Math.max(Math.abs(im.x), Math.abs(im.y)) > fov.lens; } }
  else result = analyzeExtended(fast ? 112 : 360);
  if (modeling()) G.ev = modelEval();
  const vis = id => $(id).offsetWidth > 0;
  if (vis('cvSide')) renderSide();
  if (vis('cvLens')) renderLens(fast);
  if (vis('cvSrc')) renderSrc(fast);
  renderTable();
}

// ---------- events ----------
// distance boxes
for (const el of document.querySelectorAll('input[data-k]')) {
  el.addEventListener('input', () => applyTyped(el));
  el.addEventListener('keydown', e => { if (e.key === 'Enter') el.blur(); });
  el.addEventListener('blur', () => { syncInputs(); distErr(''); });   // a wrong value is put back to the last good one
}
// dragging the planes left and right; a tap on a plane opens its menu
const cvSd = $('cvSide'); let pd = null;
cvSd.addEventListener('keydown', e => {
  if (!golden() || G.busy || G.revealed || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const dz = (e.shiftKey ? .002 : .02) * (e.key === 'ArrowRight' ? 1 : -1);
  st.zl = Math.min(st.zs-.002, Math.max(ZMIN, st.zl + dz));
  clearFb(); syncInputs(); update(false);
});
function dcFromX(x) { return Math.max(0, (x - SV.x0) / (SV.xEnd - SV.x0) * dcAxis()); }
cvSd.addEventListener('pointerdown', e => {
  if (!SV.ok) return;
  const r = cvSd.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const reach = SV.eu.x + 18, inY = y > SV.ptop - 14 && y < SV.pbot + 14;
  const dL = Math.abs(x - SV.xL), dS = Math.abs(x - SV.xS);
  let k = null;
  if (inY && dL < reach && (dS >= reach || dL <= dS)) k = 'L'; else if (inY && dS < reach) k = 'S';
  if (G.on) { if (G.busy || !(inY && dL < reach + 14)) return; k = 'L'; }   // golden distance: only the lens moves
  if (!k) return;
  pd = { k, x0: x, moved: false }; cvSd.setPointerCapture(e.pointerId);
});
cvSd.addEventListener('pointermove', e => {
  if (!pd) return;
  const r = cvSd.getBoundingClientRect(), x = e.clientX - r.left;
  if (!pd.moved && Math.abs(x - pd.x0) < 6) return;
  pd.moved = true; SV.drag = pd.k;
  const step = golden() ? 0.002 : 0.01;
  let z = Math.round(P.zOf(dcFromX(x)) / step) * step;
  if (pd.k === 'L') { st.zl = Math.max(ZMIN, Math.min(st.zs - step, z)); if (golden()) clearFb(); }   // lens: only z_L changes
  else st.zs = Math.max(st.zl + step, Math.min(ZMAX, z));                                               // source: only z_S changes
  distErr(''); syncInputs(); update(true);
});
const endPlane = () => {
  if (!pd) return;
  const k = pd.k, moved = pd.moved; pd = null; SV.drag = null;
  if (moved) update(false); else if (!G.on) openPop(k);
};
cvSd.addEventListener('pointerup', endPlane); cvSd.addEventListener('pointercancel', () => { pd = null; SV.drag = null; update(false); });
// Lens and Source menus
const SHORT = { point: 'point mass', sis: 'SIS', nfw: 'NFW' }, SSHORT = { point: 'point', elliptical: 'elliptical', spiral: 'spiral' };
function markOpts() {
  document.querySelectorAll('[data-lens]').forEach(b => b.setAttribute('aria-checked', b.dataset.lens === st.lens));
  document.querySelectorAll('[data-src]').forEach(b => b.setAttribute('aria-checked', b.dataset.src === st.src));
  $('pickLv').textContent = SHORT[st.lens]; $('pickSv').textContent = SSHORT[st.src];
  buildSrcPars();
}
function openPop(k) {
  closePop(k === 'L' ? 'S' : 'L');
  const pop = $('pop' + k), sb = $('sidebox');
  pop.hidden = false; pop.querySelector('button').focus({preventScroll:true}); $('pick' + k).setAttribute('aria-expanded', 'true');
  const cx = parseFloat($('lab' + k).style.left) || sb.clientWidth / 2, pw = pop.offsetWidth;
  pop.style.left = Math.max(6, Math.min(sb.clientWidth - pw - 6, cx - pw / 2)) + 'px';   // phones: overridden by CSS
}
function closePop(k) { const restore = $('pop'+k).contains(document.activeElement); $('pop' + k).hidden = true; if (restore) $('pick'+k).focus(); $('pick' + k).setAttribute('aria-expanded', 'false'); }
for (const k of ['L', 'S']) $('pick' + k).onclick = () => { if (!G.on) $('pop' + k).hidden ? openPop(k) : closePop(k); };
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closePop(b.dataset.close));
document.addEventListener('pointerdown', e => {
  for (const k of ['L', 'S']) { const p = $('pop' + k); if (!p.hidden && !p.contains(e.target) && !$('pick' + k).contains(e.target)) closePop(k); }
}, true);
document.querySelectorAll('[data-lens]').forEach(b => b.onclick = () => {
  st.lens = b.dataset.lens; st.zoomL = st.zoomS = 1; buildPars(); markOpts(); computeModel(); centreSource(); update(false);
});
document.querySelectorAll('[data-src]').forEach(b => b.onclick = () => {
  st.src = b.dataset.src; st.zoomL = st.zoomS = 1; markOpts(); update(false);
});
$('alignBtn').onclick = () => { st.bx = 0; st.by = 0; update(false); };
$('flashChk').onchange = e => {
  st.flash = e.target.checked; $('flashBtn').hidden = !st.flash;
  if (FL.on) stopFlash();
  draw(false); if (st.flash) startFlash();
};
$('flashBtn').onclick = () => startFlash();
document.querySelectorAll('.zoom button[data-z]').forEach(b => b.onclick = () => {
  const k = b.dataset.z === 'lens' ? 'zoomL' : 'zoomS';
  st[k] = Math.max(1 / 64, Math.min(64, st[k] * +b.dataset.f)); update(false);
});
const cvS = $('cvSrc');
for (const cv of [cvS, $('cvLens')]) {
  cv.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || G.busy) return;
    const lens = cv !== cvS;
    const dir = {ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if (e.key === 'Enter' && !lens && gameHidden()) {
      e.preventDefault(); if (!e.repeat) { G.cur ||= {x:0,y:0}; commitGuess(); } return;
    }
    if (!dir || (lens && !modelFree())) return;
    e.preventDefault(); e.stopPropagation();
    const [dx,dy] = dir, step = fov.src * (e.shiftKey ? .002 : .04);
    let pos;
    if (gameHidden()) {
      const last = G.cur || G.tries.at(-1) || {x:0,y:0};
      const bound = v => Math.max(-fov.src,Math.min(fov.src,v));
      pos = G.cur = {x:bound(last.x+step*dx),y:bound(last.y+step*dy)};
      renderSrc(false);
    } else if (modelFree() || ringFree()) {
      nudge(dx,dy,lens?'L':'S')(); update(false);
    } else if (!G.on) {
      st.bx += dx*step; st.by += dy*step; update(false);
    } else return;
    pos ||= lens ? LO : {x:st.bx,y:st.by};
    $('coordinates').textContent = (gameHidden()?'Guess':lens?'Lens':'Source') +
      ' x '+fnum(pos.x,4)+', y '+fnum(pos.y,4)+' arcseconds';
  });
}
function dragTo(e) {
  const r = cvS.getBoundingClientRect(), half = fov.src;
  st.bx = frame.x + half * Math.max(-.98, Math.min(.98, 2*(e.clientX-r.left)/r.width-1));
  st.by = frame.y + half * Math.max(-.98, Math.min(.98, 1-2*(e.clientY-r.top)/r.height));
  // snap to the exact centre when very close, so a perfect ring is easy to make
  if (Math.hypot(st.bx, st.by) < 0.02 * half) { st.bx = 0; st.by = 0; }
  update(true);
}
cvS.addEventListener('pointerdown', e => {
  if (modeling()) { mDown(e, 'S', cvS); return; }
  if (ringing()) { ringDown(e); return; }
  if (G.on) { if (gameHidden() && !G.busy) { G.cur = guessAt(e); cvS.setPointerCapture(e.pointerId); renderSrc(false); } return; }
  st.dragging = true; cvS.setPointerCapture(e.pointerId); dragTo(e);
});
// a finger on the source square never starts text selection or the long-press menu; dragging uses pointer events and is unaffected
cvS.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('selectstart', e => {
  const el = e.target.nodeType === 1 ? e.target : e.target.parentElement;
  if (el && el.closest('.v-sky, .cvwrap') ) e.preventDefault();
});
cvS.addEventListener('pointermove', e => {
  if (modeling()) { mMove(e, cvS); return; }
  if (ringing()) { ringMove(e); return; }
  if (G.on) { if (G.cur) { G.cur = guessAt(e); renderSrc(false); } return; }
  if (st.dragging) dragTo(e);
});
const endDrag = () => { if (st.dragging) { st.dragging = false; update(false); } };
cvS.addEventListener('pointerup', e => { if (modeling()) { mUp(e); return; } if (ringing()) { ringUp(e); return; } if (G.on) { if (G.cur) { G.cur = guessAt(e); commitGuess(); } return; } endDrag(); });
cvS.addEventListener('pointercancel', e => { if (modeling()) { mUp(e); return; } if (ringing()) { ringUp(e); return; } if (G.on) { G.cur = null; renderSrc(false); return; } endDrag(); });
$('helpBtn').onclick = () => { closePop('L'); closePop('S'); helpShow(null); $('help').classList.add('on'); };
// tabs (phones)
const app = $('app');
function setTab(t) {
  app.dataset.tab = t;
  document.querySelectorAll('button[data-tab]').forEach(o => o.setAttribute('aria-pressed', o.dataset.tab === t));
  $('gameBtn').setAttribute('aria-pressed', t === 'game' || t === 'gold');
  app.classList.toggle('playing', t === 'game' || t === 'gold');
  closePop('L'); closePop('S'); update(false);
}
document.querySelectorAll('button[data-tab]').forEach(b => b.onclick = () => setTab(b.dataset.tab));
$('helpClose').onclick = () => $('help').classList.remove('on');
// How panel: a list (Demo, Use the app, How lensing works), then one page each; the theory page has three levels
function helpShow(p) {                 // p = null: the list; otherwise "use", "theory", "teachers" or "credits"
  $('hList').hidden = !!p;
  document.querySelectorAll('.hpage').forEach(s => s.hidden = s.dataset.h !== p);
  $('help').classList.toggle('page', !!p);
  $('help').querySelector('.dlg').scrollTop = 0;
}
function helpLevel(lv) {
  document.querySelectorAll('.hlv [data-lv]').forEach(b => b.setAttribute('aria-selected', b.dataset.lv === lv));
  document.querySelectorAll('.lvtext').forEach(d => d.hidden = d.dataset.lv !== lv);
  try { localStorage.setItem('ssHowLevel', lv); } catch (e) { }
}
document.querySelectorAll('[data-hopen]').forEach(b => b.onclick = () => helpShow(b.dataset.hopen));
document.querySelectorAll('.hback').forEach(b => b.onclick = () => helpShow(null));
document.querySelectorAll('.hlv [data-lv]').forEach(b => b.onclick = () => {
  helpLevel(b.dataset.lv);
  const d = $('help').querySelector('.dlg'), g = $('help').querySelector('.hpage[data-h=theory] .gtop'), top = g.offsetTop + g.offsetHeight;
  if (d.scrollTop > top) d.scrollTop = top;          // start reading the new level at its beginning
});
try { const lv = localStorage.getItem('ssHowLevel'); if (lv === 'medium' || lv === 'hard') helpLevel(lv); } catch (e) { }
$('help').addEventListener('click', e => { if (e.target.id === 'help') $('help').classList.remove('on'); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('help').classList.remove('on'); $('games').classList.remove('on'); closePop('L'); closePop('S'); } });
const ro = new ResizeObserver(() => update(false));
PHONE.addEventListener('change', () => { closePop('L'); closePop('S'); update(false); });
ro.observe($('cvSide')); ro.observe($('cvLens')); ro.observe($('cvSrc'));
if (document.fonts) document.fonts.ready.then(() => update(false));


// ---------- games: find the source ----------
// The computer hides a source behind a random lens. Only configurations with at least two clearly visible images
// (|mu| >= 0.1 for a point source at the hidden position) are used, all images inside the lens window,
// and the hidden source well inside the source window: so every game has a solution that can be seen and tapped.
const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }, GAMES = { find: 'Find the source', gold: 'Golden distance', ring: 'Ring master', model: 'Model the lens' };
const rnd = (a, b) => a + (b - a) * Math.random();
const snap = (v, step) => Math.round(v / step) * step;
const sgn = () => Math.random() < 0.5 ? -1 : 1;
function causticSize() {
  if (L.round) return st.lens === 'nfw' ? 0.95 * L.betaR : st.lens === 'sis' ? 0.95 * L.thE : 0.9 * L.thE;
  return Math.max(maxR(L.cv.tanC), maxR(L.cv.radC), maxR(L.cv.cut));
}
function tryLens(lvl) {
  const p = st.par, u = Math.random();
  st.lens = u < 0.22 ? 'point' : u < 0.68 ? 'sis' : 'nfw';
  st.zl = snap(rnd(0.25, 0.75), 0.01); st.zs = snap(rnd(Math.max(1.2, st.zl + 0.7), 3.2), 0.01);
  const big = lvl !== 'easy';                 // galaxies as sources need a bigger Einstein radius
  p.logM = snap(rnd(big ? 11.9 : 11.4, big ? 13 : 12.6), 0.05);
  p.sig = snap(rnd(big ? 280 : 210, big ? 480 : 360), 5);
  p.logM200 = snap(rnd(14.8, 15.4), 0.05); p.conc = snap(rnd(4, 8), 0.1);
  const squash = Math.random() < 0.75;
  p.eSIS = squash ? snap(sgn() * rnd(0.2, 0.6), 0.05) : 0;
  p.eNFW = squash ? snap(sgn() * rnd(0.1, 0.25), 0.01) : 0;
  st.src = lvl === 'easy' ? 'point' : Math.random() < 0.5 ? 'elliptical' : 'spiral'; p.reEll = 4;
  p.eEll = snap(rnd(-0.5, 0.5), 0.05); p.eSpi = snap(rnd(-0.7, 0.7), 0.05);
  st.zoomL = st.zoomS = 1;
  computeModel();
  if (!(L.thE > 0) || !(causticSize() > 0)) return false;
  if (st.src !== 'point') { const r = srcRadiusAs() / L.thE; if (r > 0.9 || r < 0.1) return false; }
  return true;
}
function trySource(lvl, want4) {
  const Rb = want4 ? maxR(L.cv.tanC) : causticSize(), tol = 0.13 * fov.src;   // want4: inside the diamond caustic
  const r = Rb * Math.sqrt(Math.random()), a = 2 * Math.PI * Math.random();
  const bx = r * Math.cos(a), by = r * Math.sin(a);
  if (Math.hypot(bx, by) < 1.3 * tol) return false;                          // not simply "the + in the middle"
  if (Math.abs(bx) > 0.8 * fov.src || Math.abs(by) > 0.8 * fov.src) return false;
  const pi = P.images(L, bx, by);
  if (pi.ring) return false;
  if (pi.imgs.filter(im => Math.abs(im.mu) >= 0.1).length < 2) return false; // a real multiple-image configuration
  if (want4 && pi.imgs.length < 4) return false;
  if (pi.imgs.some(im => Math.abs(im.x) > 0.9 * fov.lens || Math.abs(im.y) > 0.9 * fov.lens)) return false;
  st.bx = bx; st.by = by;
  if (st.src !== 'point') {                                                   // all lensed light inside the window
    const ex = analyzeExtended(160);
    if (!ex.imgs.length || ex.imgs.some(im => im.edge)) return false;
  }
  return true;
}
function hideSource(lvl) {
  for (let k = 0; k < 60; k++) {
    if (!tryLens(lvl)) continue;
    const want4 = !L.round && Math.random() < 0.5;    // squashed lenses: crosses half of the time
    for (let j = 0; j < 40; j++) if (trySource(lvl, want4 && j < 20)) { G.fb = false; return true; }
  }
  G.fb = true;
  // fallback (practically never used): a squashed isothermal lens with a cross
  Object.assign(st, { lens: 'sis', zl: 0.5, zs: 2, zoomL: 1, zoomS: 1 }); st.par.sig = 300; st.par.eSIS = 0.4;
  if (lvl === 'easy') st.src = 'point';
  computeModel(); st.bx = 0.25 * L.thE; st.by = 0.15 * L.thE;
  return true;
}
function startGame(game, lvl) {
  $('games').classList.remove('on');
  if (!G.on) G.saved = { st: JSON.parse(JSON.stringify(st)), tab: app.dataset.tab };
  Object.assign(G, { on: true, game, lvl, tries: [], cur: null, revealed: false, won: false, busy: true, fovKpc: 0, fovL: 0, usedArrows: false, ptr: new Map(), gest: null, sols: [], start: null });
  renderSols();
  app.classList.toggle('ring', game === 'ring'); app.classList.toggle('ringhard', game === 'ring' && lvl === 'hard');
  app.classList.toggle('model', game === 'model'); G.ev = null; G.mg = null; G.targets = null; G.truth = null; LO.x = LO.y = 0;
  $('hudTitle').innerHTML = '<span class="hs">' + GAMES[game] + ' · </span>' + LEVELS[lvl];
  hud('…', []);
  document.querySelectorAll('input[data-k]').forEach(el => el.readOnly = game === 'gold');   // use the side view to move the lens
  closePop('L'); closePop('S');
  setTab(game === 'gold' ? 'gold' : 'game');
  const run = G.run = (G.run || 0) + 1;
  setTimeout(() => {
    if (!G.on || G.run !== run) return;             // the player has quit or started another game in the meantime
    if (game === 'model') {
      hideModel(lvl);
      G.start = { lens: st.lens, par: { ...st.par }, zl: st.zl, zs: st.zs, bx: st.bx, by: st.by, lx: LO.x, ly: LO.y, mType: G.mType };   // for "More"
      G.busy = false; buildModelCtl();
      hud('', ['check', 'show', 'new', 'quit'], 'check'); update(false);
      return;
    }
    if (game === 'ring') {
      hideRing(lvl);
      G.busy = false; syncSize();
      hud('', ['check', 'show', 'new', 'quit'], 'check'); update(false);
      return;
    }
    if (game === 'gold') {
      hideGold(lvl);
      G.busy = false; syncInputs();
      hud('Drag the lens ↔', ['check', 'show', 'new', 'quit'], 'check'); update(false);
      return;
    }
    hideSource(lvl);
    G.hx = st.bx; G.hy = st.by;
    computeModel();
    // 6.5 % of the width of the source square, and never less than 18 screen pixels (a fingertip) on small phones
    G.tol = Math.max(0.13, 36 / Math.max(120, cvS.clientWidth || 300)) * fov.src;
    G.dmax = 6 * G.tol;
    G.busy = false;
    hudPlay(); update(false);
  }, 40);
}

// ---------- games: golden distance ----------
// The Einstein radius in kpc, R_E = D_L theta_E, grows with D_L D_LS / D_S (isothermal lens) or with its square root
// (point mass); the lens mass is fixed. Both are largest at the same lens redshift: the golden distance.
// "Off by" = |D - D_golden| / D_golden, with D the distance today (comoving, the axis of the side view).
// A hit: off by at most 10 % (easy) or 5 % (medium, hard). Easy starts at least 30 % off where the ring is clearly
// smaller; medium and hard start on the flat top (ring 93-99 % of its largest size), at least 1.6 x the hit range off.
const GOLD_HIT = { easy: 0.10, medium: 0.05, hard: 0.05 };
const goldErr = () => Math.abs(P.Dc(st.zl) - G.Dopt) / G.Dopt;
function hideGold(lvl) {
  const p = st.par;
  st.zs = snap(rnd(1, 4), 0.01);
  st.lens = Math.random() < 0.35 ? 'point' : 'sis';
  p.logM = snap(rnd(11.6, 12.6), 0.05); p.sig = snap(rnd(200, 330), 5);
  p.eSIS = Math.random() < 0.5 ? snap(sgn() * rnd(0.2, 0.5), 0.05) : 0;
  st.src = ['point', 'elliptical', 'spiral'][Math.floor(3 * Math.random())]; p.reEll = 4;
  p.eEll = snap(rnd(-0.5, 0.5), 0.05); p.eSpi = snap(rnd(-0.7, 0.7), 0.05);
  st.zoomL = st.zoomS = 1;
  const DcS = P.Dc(st.zs), eff = z => { const d = P.Dc(z); return d / (1 + z) * (DcS - d); };
  let zb = 0.01, vb = 0;
  for (let z = 0.01; z < st.zs; z += 0.01) { const v = eff(z); if (v > vb) { vb = v; zb = z; } }
  let a = Math.max(ZMIN, zb - 0.01), b = zb + 0.01;
  for (let k = 0; k < 40; k++) { const m1 = b - 0.618 * (b - a), m2 = a + 0.618 * (b - a); eff(m1) > eff(m2) ? b = m2 : a = m1; }
  G.zopt = (a + b) / 2;
  const gmax = eff(G.zopt), pw = st.lens === 'point' ? 0.5 : 1, ratio = z => (eff(z) / gmax) ** pw;
  G.Dopt = P.Dc(G.zopt); G.tol = GOLD_HIT[lvl];
  // windows taken at the golden distance, then kept fixed: lens plane in kpc, source plane in arcsec
  st.zl = G.zopt; G.fovKpc = 0; computeModel();
  const tE = L.round ? L.thE : L.thE0;
  G.REmax = tE * L.kL; G.fovKpc = fov.lens * L.kL * 1.1; G.fovSrc = fov.src * 1.1;
  const r = rnd(0.25, 0.6) * tE, ang = 2 * Math.PI * Math.random();
  st.bx = r * Math.cos(ang); st.by = r * Math.sin(ang);
  const cand = [];
  for (let z = 0.02; z <= st.zs - 0.05 + 1e-9; z += 0.01) {
    const d = Math.abs(P.Dc(z) - G.Dopt) / G.Dopt, q = ratio(z);
    if (lvl === 'easy' ? d >= 3 * G.tol && q <= 0.85 : d >= 1.6 * G.tol && q >= 0.93 && q <= 0.99) cand.push(z);
  }
  const z0 = cand.length ? cand[Math.floor(Math.random() * cand.length)] : P.zOf(G.Dopt * (1 + 2.5 * G.tol));
  st.zl = snap(Math.max(0.02, Math.min(st.zs - 0.05, z0)), 0.01);
  G.dmax = Math.max(goldErr(), 3 * G.tol);
  G.fb = !cand.length;
}
function goldCheck() {
  if (G.busy || G.revealed) return;
  const e = goldErr();
  G.tries.push({ z: st.zl, e });
  if (e <= G.tol) { G.won = true; G.err = e; reveal(); return; }
  const msg = e > 0.5 ? 'Far off, try again!' : e > 0.25 ? 'Not there yet, try again!' : e > 0.15 ? 'Getting closer, try again!' : 'Almost there, try again!';
  hud(msg, ['check', 'show', 'new', 'quit'], 'check');
  G.fbMsg = true;
}
// stars for a hit: 5 when off by less than 30 % of the hit range, then 4, 3, 2, 1 (50, 70, 85, 100 % of the hit range)
const goldStars = e => { const f = e / G.tol; return f <= 0.3 ? 5 : f <= 0.5 ? 4 : f <= 0.7 ? 3 : f <= 0.85 ? 2 : 1; };

// ---------- games: ring master ----------
// Ring completeness: the share of 72 directions (5 degrees each) around the lens centre in which part of the galaxy's
// image lies near the critical curve (0.55 to 1.55 times its radius in that direction). As everywhere in this app, an
// image is the area brighter than the galaxy's half-light contour.
function rcTable() {                      // radius of the (tangential) critical curve, for every whole degree
  if (L._rc) return L._rc;
  const t = new Float64Array(360);
  if (L.round) t.fill(L.thE);
  else if (L.cv.tan.length === 360) L.cv.tan.forEach((p, k) => t[k] = Math.hypot(p[0], p[1]));     // one point per degree
  else {
    const poly = L.cv.tan, n = poly.length;
    for (let k = 0; k < 360; k++) {
      const ph = k * Math.PI / 180, ux = Math.cos(ph), uy = Math.sin(ph); let best = 0;
      for (let i = 0; i < n; i++) {
        const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n], dx = x2 - x1, dy = y2 - y1, den = ux * dy - uy * dx;
        if (Math.abs(den) < 1e-12) continue;
        const tt = (x1 * dy - y1 * dx) / den, sg = (x1 * uy - y1 * ux) / den;
        if (tt > 0 && sg >= 0 && sg <= 1 && tt > best) best = tt;
      }
      t[k] = best;
    }
  }
  return (L._rc = t);
}
function ringFrac(bx, by, info) {
  const sI = info || srcInfo, inn = sI.in;
  if (!inn) return 0;
  const rc = rcTable(), kpcS = cs.DS * 1e3 / P.ARC, a = [0, 0];
  let hit = 0;
  for (let b = 0; b < 72; b++) {
    let ok = false;
    for (let s3 = 0; s3 < 3 && !ok; s3++) {
      const deg = (b + (s3 + 0.5) / 3) * 5, ph = deg * Math.PI / 180, r0 = rc[Math.floor(deg) % 360], c = Math.cos(ph), sn = Math.sin(ph);
      for (let k = 0; k < 26 && !ok; k++) {
        const r = r0 * (0.55 + k / 25), x = r * c, y = r * sn;
        L.alpha(x, y, a);
        if (inn((x - a[0] - bx) * kpcS, (y - a[1] - by) * kpcS) > 0) ok = true;
      }
    }
    if (ok) hit++;
  }
  return hit / 72;
}
const RING_HIT = { easy: 0.10, medium: 0.05, hard: 0.05 };     // a hit: at most 10 % / 5 % of the ring missing
const ellInfo = re => P.source('elliptical', st.par.eEll, re);
// how far (smallest over 8 directions) the galaxy can be moved off the lens axis with the ring still complete enough
function ringWindow(need, info) {
  if (ringFrac(0, 0, info) < need) return 0;
  let w = Infinity;
  for (let d = 0; d < 8; d++) {
    const ph = d * Math.PI / 4 + 0.2; let lo = 0, hi = 2 * G.thE;
    for (let i = 0; i < 16; i++) { const md = (lo + hi) / 2; ringFrac(md * Math.cos(ph), md * Math.sin(ph), info) >= need ? lo = md : hi = md; }
    w = Math.min(w, lo);
  }
  return w;
}
// smallest half-light radius (kpc) that closes the ring when the galaxy sits exactly behind the lens
function ringMinSize(need) {
  let lo = 0.01, hi = 60;
  if (ringFrac(0, 0, ellInfo(hi)) < need) return Infinity;
  for (let i = 0; i < 26; i++) { const md = Math.sqrt(lo * hi); ringFrac(0, 0, ellInfo(md)) >= need ? hi = md : lo = md; }
  return hi;
}
// Easy: round lens, big galaxy (half-light radius 0.38-0.5 of the Einstein radius), arrows move 3 % of it.
// Medium: round lens, small galaxy (0.10-0.14), arrows move 1 %. Hard: squashed lens, the galaxy starts tiny and the
// player sets its size; the ring closes only once the galaxy covers the diamond caustic. Arrows move 1 %.
function hideRing(lvl) {
  const p = st.par;
  for (let k = 0; k < 40; k++) {
    st.zs = snap(rnd(1, 3.5), 0.01); st.zl = snap(rnd(0.2, Math.min(0.9, st.zs - 0.5)), 0.01);
    st.lens = lvl === 'hard' || Math.random() < 0.6 ? 'sis' : 'point';
    p.logM = snap(rnd(11.5, 12.5), 0.05); p.sig = snap(rnd(200, 320), 5);
    p.eSIS = lvl === 'hard' ? snap(sgn() * rnd(0.25, 0.5), 0.05) : 0;
    st.src = 'elliptical'; p.eEll = snap(sgn() * rnd(0.1, 0.4), 0.05);
    st.zoomL = st.zoomS = 1; G.fovL = 0; p.reEll = 4;
    computeModel();
    const tE = L.round ? L.thE : L.thE0, kpcS = cs.DS * 1e3 / P.ARC;
    if (!(tE > 0)) continue;
    G.thE = tE; G.tol = RING_HIT[lvl]; G.step = (lvl === 'easy' ? 0.03 : 0.01) * tE;
    if (lvl === 'hard') {
      G.rmin = ringMinSize(1 - G.tol);
      G.reLo = +Math.max(0.05, 0.02 * tE * kpcS).toFixed(2); G.reHi = Math.max(3 * G.rmin, 0.6 * tE * kpcS);
      if (!(G.rmin > 3 * G.reLo && G.rmin < G.reHi / 2.5)) continue;
      p.reEll = 1.6 * G.rmin;                         // window sizes for a galaxy a bit bigger than needed
    } else {
      p.reEll = +(rnd(...(lvl === 'easy' ? [0.38, 0.5] : [0.10, 0.14])) * tE * kpcS).toFixed(2);
      if (p.reEll > 10 || p.reEll < 0.3) continue;      // keep real galaxy sizes: half-light radius 0.3-10 kpc
    }
    computeModel(); G.fovL = fov.lens; G.fovS = fov.src;
    if (lvl !== 'hard') { G.w = ringWindow(1 - G.tol); if (!(G.w > 3 * G.step)) continue; }
    if (lvl === 'hard') p.reEll = G.reLo;              // start with a point-like galaxy
    computeModel();
    for (let j = 0; j < 80; j++) {                    // start well away from a complete ring
      const r = rnd(0.35, 0.8) * fov.src, ang = 2 * Math.PI * Math.random();
      st.bx = r * Math.cos(ang); st.by = r * Math.sin(ang);
      if (ringFrac(st.bx, st.by) <= 0.5) { G.fb = false; return; }
    }
  }
  G.fb = true;                                        // fallback, practically never used
  Object.assign(st, { lens: 'sis', zl: 0.5, zs: 2, src: 'elliptical' }); p.sig = 250; p.eSIS = lvl === 'hard' ? 0.3 : 0; p.eEll = 0.25;
  G.fovL = 0; computeModel(); G.thE = L.round ? L.thE : L.thE0; G.tol = RING_HIT[lvl]; G.step = 0.01 * G.thE;
  const kpcS = cs.DS * 1e3 / P.ARC;
  if (lvl === 'hard') { G.rmin = ringMinSize(1 - G.tol); G.reLo = 0.1; G.reHi = 3 * G.rmin; p.reEll = 1.6 * G.rmin; }
  else p.reEll = (lvl === 'easy' ? 0.45 : 0.12) * G.thE * kpcS;
  computeModel(); G.fovL = fov.lens; G.fovS = fov.src;
  if (lvl !== 'hard') G.w = ringWindow(1 - G.tol); else p.reEll = G.reLo;
  st.bx = 0.6 * G.fovS; st.by = 0.3 * G.fovS;
}
function ringCheck() {
  if (G.busy || G.revealed) return;
  const miss = 1 - ringFrac(st.bx, st.by);
  G.tries.push({ miss });
  if (miss <= G.tol + 1e-9) { G.won = true; reveal(); return; }
  hud(miss > 0.5 ? 'Far off, try again!' : miss > 0.25 ? 'Not there yet, try again!' : miss > 0.15 ? 'Getting closer, try again!' : 'Almost there, try again!',
      ['check', 'show', 'new', 'quit'], 'check');
  G.fbMsg = true;
}
// stars for a complete ring, out of 5. Easy, medium: how well the galaxy sits behind the lens, compared with how far it
// could be off with the ring still complete (30 / 50 / 70 / 85 % of that). Hard: how small the galaxy is, compared with
// the smallest one that closes the ring (1.15 / 1.3 / 1.5 / 1.8 times). Medium and hard: 5 stars only with the arrows.
function ringStars() {
  let k;
  if (G.lvl === 'hard') { const r = st.par.reEll / G.rmin; k = r <= 1.15 ? 5 : r <= 1.3 ? 4 : r <= 1.5 ? 3 : r <= 1.8 ? 2 : 1; }
  else { const f = Math.hypot(st.bx, st.by) / G.w; k = f <= 0.3 ? 5 : f <= 0.5 ? 4 : f <= 0.7 ? 3 : f <= 0.85 ? 2 : 1; }
  if (k === 5 && G.lvl !== 'easy' && !G.usedArrows) k = 4;
  return k;
}
const starsHtml = k => '<span class="stars" aria-label="' + k + ' of 5 stars">' + '★'.repeat(k) + '<i>' + '☆'.repeat(5 - k) + '</i></span>';
const fk = v => (+v.toPrecision(3)) + ' kpc';
// moving and resizing the galaxy
function clearFb() { if (G.fbMsg && !G.revealed) { $('hudMsg').textContent = ''; G.fbMsg = false; } }
function moveSrc(x, y) { clearFb(); const h = 0.98 * fov.src; st.bx = Math.max(-h, Math.min(h, x)); st.by = Math.max(-h, Math.min(h, y)); }
function setRe(v) { clearFb(); st.par.reEll = Math.max(G.reLo, Math.min(G.reHi, v)); syncSize(); }
function syncSize() {
  if (!(ringing() && G.lvl === 'hard')) return;
  $('hsVal').textContent = fk(st.par.reEll);
  $('hsRange').value = Math.round(1000 * Math.log(st.par.reEll / G.reLo) / Math.log(G.reHi / G.reLo));
}
const ringFree = () => ringing() && !G.busy && !G.revealed;
function ringGesture() {
  const pts = [...G.ptr.values()];
  if (pts.length >= 2 && G.lvl === 'hard') G.gest = { pinch: true, d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, re: st.par.reEll };
  else if (pts.length === 1) G.gest = { pinch: false, x: pts[0].x, y: pts[0].y, bx: st.bx, by: st.by };
  else G.gest = null;
}
function ringDown(e) {
  if (!ringFree()) return;
  cvS.setPointerCapture(e.pointerId);
  G.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); ringGesture();
}
function ringMove(e) {
  if (!G.ptr.has(e.pointerId)) return;
  G.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const g = G.gest, pts = [...G.ptr.values()];
  if (!g || !ringFree()) return;
  if (g.pinch) { if (pts.length < 2) return; setRe(g.re * Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / g.d); }
  else { const k = 2 * fov.src / cvS.getBoundingClientRect().width; moveSrc(g.bx + (pts[0].x - g.x) * k, g.by - (pts[0].y - g.y) * k); }
  update(true);
}
function ringUp(e) { if (!G.ptr.delete(e.pointerId)) return; ringGesture(); if (!G.ptr.size) update(false); }
function holdRepeat(btn, fn) {           // tap: one step; hold: keeps going
  let t1 = 0, t2 = 0, down = 0;
  const stop = () => { if (!t1 && !t2) return; clearTimeout(t1); clearInterval(t2); t1 = t2 = 0; update(false); };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); down = Date.now(); fn(); t1 = setTimeout(() => { t2 = setInterval(fn, 70); }, 380); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  btn.addEventListener('click', () => { if (Date.now() - down > 700) { fn(); update(false); } });     // keyboard
}
const nudge = (dx, dy, t) => () => {
  if (modelFree()) { if (t === 'L') setLO(LO.x + dx * G.stepL, LO.y + dy * G.stepL); else setSrcM(st.bx + dx * G.stepS, st.by + dy * G.stepS); update(true); return; }
  if (!ringFree() || t === 'L') return; moveSrc(st.bx + dx * G.step, st.by + dy * G.step); G.usedArrows = true; update(true);
};
document.querySelectorAll('.nudge button').forEach(b => { const [dx, dy] = b.dataset.n.split(',').map(Number); holdRepeat(b, nudge(dx, dy, b.closest('.nudge').dataset.t)); });
const resize = f => () => { if (!ringFree() || G.lvl !== 'hard') return; setRe(st.par.reEll * f); update(true); };
holdRepeat($('hsMinus'), resize(1 / 1.02)); holdRepeat($('hsPlus'), resize(1.02));
$('hsRange').addEventListener('input', e => { if (!ringFree()) return; setRe(G.reLo * (G.reHi / G.reLo) ** (e.target.value / 1000)); update(true); });
$('hsRange').addEventListener('change', () => update(false));
cvS.addEventListener('wheel', e => { if (!ringFree() || G.lvl !== 'hard') return; e.preventDefault(); setRe(st.par.reEll * Math.exp(-e.deltaY * 0.0015)); update(false); }, { passive: false });
document.addEventListener('keydown', e => {
  if (!ringFree() || e.target.closest('input, textarea, select, [role=dialog]')) return;
  const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (d) { e.preventDefault(); nudge(d[0], d[1])(); update(false); }
});

// ---------- games: model the lens ----------
// The computer makes a lens (type, mass, squash, distance, position) and a point source, and shows only circles where
// the images are. The player builds a model that puts images into the circles. Any model that meets every target wins.
// Fair targets: every true image is either clearly visible (|mu| >= 0.3) or clearly invisible (|mu| < 0.04); no image is
// extremely bright (|mu| <= 15); the circles do not overlap. Model images count when |mu| >= 0.12 (drawn only then).
const MU_VIS = 0.12;
const M_RC = { easy: 0.17, medium: 0.15, hard: 0.11 };         // circle radius, share of the lens-plane half-width
const M_MU = 3;                                                // brightness: within a factor 3 of the target
const M_DT = 1.5;                                              // hard: time delay within a factor 1.5 of the target
const M_NAME = { none: 'no lens', point: 'point mass', sis: 'isothermal galaxy', nfw: 'dark-matter halo' };
const M_LABEL = { none: 'Pick a lens model', point: 'Point mass', sis: 'Isothermal (SIS)', nfw: 'Halo (NFW)' };   // short names on the button; full names in the list
const MDEF = { logM: 12, sig: 250, eSIS: 0, logM200: 15, conc: 5, eNFW: 0 };
const qTxt = v => +v === 0 ? 'round' : 'q ' + (1 - Math.abs(v)).toFixed(2) + (v > 0 ? ' ↔' : ' ↕');
const MPARS = {
  point: [{ k: 'logM', lab: 'mass', min: 9.5, max: 16, step: 0.01, show: v => fmass(10 ** v) }],
  sis: [{ k: 'sig', lab: 'speed σ', min: 80, max: 1500, step: 1, show: v => v + ' km/s' },
        { k: 'eSIS', lab: 'ellipticity', min: -0.6, max: 0.6, step: 0.01, show: qTxt }],
  nfw: [{ k: 'logM200', lab: 'mass', min: 12.5, max: 15.7, step: 0.01, show: v => fmass(10 ** v) },
        { k: 'conc', lab: 'concentration', min: 2, max: 15, step: 0.1, show: v => (+v).toFixed(1) },
        { k: 'eNFW', lab: 'ellipticity', min: -0.25, max: 0.25, step: 0.01, show: qTxt }]
};
function hideModel(lvl) {
  const p = st.par;
  for (let k = 0; k < 400; k++) {
    const u = Math.random(), type = lvl === 'easy' ? (u < 0.45 ? 'point' : 'sis') : u < 0.25 ? 'point' : u < 0.8 ? 'sis' : 'nfw';
    st.zl = snap(rnd(0.2, 0.8), 0.01); st.zs = snap(rnd(Math.max(1.2, st.zl + 0.6), 3), 0.01);
    st.lens = type; st.src = 'point'; G.mType = type; G.fovL = 0; LO.x = LO.y = 0;
    p.logM = snap(rnd(11.3, 12.8), 0.01); p.sig = Math.round(rnd(180, 330));
    p.logM200 = snap(rnd(14.7, 15.4), 0.01); p.conc = snap(rnd(4, 8), 0.1);
    const sq = type !== 'point' && lvl !== 'easy' && Math.random() < 0.6;          // easy: round lenses only
    p.eSIS = sq ? snap(sgn() * rnd(0.15, 0.5), 0.01) : 0; p.eNFW = sq ? snap(sgn() * rnd(0.1, 0.25), 0.01) : 0;
    computeModel();
    const tE = L.thE; if (!(tE > 0)) continue;
    const want4 = !L.round && Math.random() < 0.5;                  // squashed lenses: crosses half of the time
    // crosses: sources nearer the middle of the diamond, so the four images stay well apart
    const Rb = want4 ? maxR(L.cv.tanC) : causticSize(), r = Rb * (want4 ? Math.random() : Math.sqrt(Math.random())), a = 2 * Math.PI * Math.random();
    const brx = r * Math.cos(a), bry = r * Math.sin(a);
    if (L.round && Math.hypot(brx, bry) < 0.08 * tE) continue;      // not almost a ring
    const lx = rnd(-0.25, 0.25) * tE, ly = rnd(-0.25, 0.25) * tE;    // the lens is not exactly in the middle
    const res = P.images(L, brx, bry);
    if (res.ring) continue;
    const imgs = res.imgs.map(im => ({ x: im.x + lx, y: im.y + ly, mu: Math.abs(im.mu), tau: L.fermat(im.x, im.y) }));
    if (imgs.some(im => im.mu > 0.04 && im.mu < 0.3)) continue;
    const vis = imgs.filter(im => im.mu >= 0.3).sort((A, B) => B.mu - A.mu);
    // two images, a cross of four, or (halos only) two plus a visible central image
    if (!(vis.length === 2 || vis.length === 4 || (vis.length === 3 && type === 'nfw')) || vis[0].mu > 15) continue;
    const fovL = Math.max(1.75 * Math.max(...vis.map(im => Math.hypot(im.x, im.y))), 1.6 * tE), rc = M_RC[lvl] * fovL;   // room for the arrows at the edges
    let apart = true;
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) if (Math.hypot(vis[i].x - vis[j].x, vis[i].y - vis[j].y) < 2.3 * rc) apart = false;
    if (!apart) continue;
    const dt = (Math.max(...vis.map(im => im.tau)) - Math.min(...vis.map(im => im.tau))) * L.daysPerAs2;
    if (lvl === 'hard' && !(dt >= 1)) continue;
    const caus = L.round ? (type === 'nfw' ? L.betaR : type === 'sis' ? tE : 0.3 * tE) : Math.max(maxR(L.cv.tanC), maxR(L.cv.radC), maxR(L.cv.cut));
    G.fovL = fovL; G.rc = rc;
    G.fovS = Math.max(1.2 * (caus + Math.hypot(lx, ly)), 1.4 * Math.hypot(brx + lx, bry + ly), 0.6 * tE);
    G.targets = (lvl === 'easy' ? vis.slice(0, 2) : vis).map(im => ({ x: im.x, y: im.y, mu: im.mu }));
    G.truth = { type, par: { ...p }, zl: st.zl, lx, ly, bx: brx + lx, by: bry + ly, dt };
    G.stepL = 0.01 * G.fovL; G.stepS = 0.01 * G.fovS;
    // start: source in the middle of its square, lens in the middle of the sky; easy: the right lens type, wrong numbers
    st.bx = st.by = 0; LO.x = LO.y = 0;
    G.qGal = type === 'point' ? 1 : 1 - Math.abs(type === 'sis' ? p.eSIS : p.eNFW); G.eGal = type === 'sis' ? p.eSIS : type === 'nfw' ? p.eNFW : 0;
    Object.assign(p, MDEF);
    if (lvl === 'easy') {
      G.mType = type; st.lens = type; const t = G.truth.par;
      LO.x = lx; LO.y = ly;                                            // easy: the lens already sits on the lens galaxy
      if (type === 'point') p.logM = snap(t.logM + sgn() * rnd(0.12, 0.25), 0.01);                       // Einstein radius 7-15 % off
      if (type === 'sis') p.sig = Math.round(t.sig * (Math.random() < 0.5 ? rnd(0.88, 0.94) : rnd(1.06, 1.12)));   // Einstein radius 12-25 % off
      if (type === 'nfw') { p.logM200 = snap(Math.min(15.7, t.logM200 + sgn() * rnd(0.15, 0.3)), 0.01); p.conc = snap(t.conc * (Math.random() < 0.5 ? 0.7 : 1.4), 0.1); }
    } else G.mType = 'none';
    if (lvl === 'hard') { let z; do z = snap(rnd(0.1, st.zs - 0.15), 0.01); while (Math.abs(z - G.truth.zl) < 0.25); st.zl = z; }
    return;
  }
}
// The best one-to-one pairing of circles and model images (the sum of distances, in circle radii, capped at 10).
function modelEval() {
  const tg = G.targets || [], rc = G.rc;
  const mi = (result && !result.ring ? result.imgs : []).filter(im => Math.abs(im.mu) >= MU_VIS)
    .map(im => ({ x: im.x + LO.x, y: im.y + LO.y, mu: Math.abs(im.mu), tau: im.tau || 0 }));
  const n = tg.length, m = mi.length, d = (t, i) => Math.min(10, Math.hypot(t.x - i.x, t.y - i.y) / rc);
  let best = { cost: Infinity, as: [] };
  const as = [], used = [];
  (function rec(k, acc) {
    if (acc >= best.cost) return;
    if (k === n) { best = { cost: acc, as: as.slice() }; return; }
    for (let j = 0; j < m; j++) if (!used[j]) { used[j] = 1; as[k] = j; rec(k + 1, acc + d(tg[k], mi[j])); used[j] = 0; }
    as[k] = -1; rec(k + 1, acc + 10);
  })(0, 0);
  const t = tg.map((T, k) => { const j = best.as[k], im = j >= 0 ? mi[j] : null, dd = im ? d(T, im) : 10;
    return { d: dd, in: dd <= 1, muOk: !!im && Math.abs(Math.log(im.mu / T.mu)) <= Math.log(M_MU), j }; });
  const matched = t.filter(x => x.j >= 0).map(x => mi[x.j]);
  const extra = G.lvl === 'easy' ? 0 : m - matched.length;
  let dt = null, dtOk = true;
  if (G.lvl === 'hard') {
    dt = matched.length >= 2 ? (Math.max(...matched.map(i => i.tau)) - Math.min(...matched.map(i => i.tau))) * L.daysPerAs2 : 0;
    dtOk = dt > 0 && Math.abs(Math.log(dt / G.truth.dt)) <= Math.log(M_DT);
  }
  const inN = t.filter(x => x.in).length, muN = t.filter(x => x.in && x.muOk).length;
  const win = inN === n && (G.lvl === 'easy' || (muN === n && extra === 0 && dtOk));
  return { t, inN, muN, extra, dt, dtOk, win, dmean: t.reduce((a, x) => a + x.d, 0) / Math.max(1, n) };
}
function drawGalaxy(ctx, w, s) {
  if (G.lvl === 'hard' || !G.truth) return;
  const T = G.truth, x = w / 2 + T.lx * s, y = w / 2 - T.ly * s, r = 0.22 * G.fovL * s, q = G.qGal;
  const ax = G.eGal >= 0 ? r / Math.sqrt(q) : r * Math.sqrt(q), ay = G.eGal >= 0 ? r * Math.sqrt(q) : r / Math.sqrt(q);
  ctx.save(); ctx.translate(x, y); ctx.scale(ax / r, ay / r);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(255,214,150,.85)'); g.addColorStop(0.35, 'rgba(240,150,80,.35)'); g.addColorStop(1, 'rgba(240,150,80,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.restore();
}
function drawTargets(ctx, w, s) {
  const c = w / 2, ev = G.ev;
  if (G.busy || !G.targets) return;
  G.targets.forEach((T, k) => {
    const x = c + T.x * s, y = c - T.y * s, r = G.rc * s, e = ev && ev.t[k], ok = e && e.in && (G.lvl === 'easy' || e.muOk);
    ctx.lineWidth = ok ? 4 : 3;
    ring(ctx, x, y, r, '#06081A', []);                                       // dark edge so the circle shows on any colour
    ctx.lineWidth = ok ? 3 : 2;
    ring(ctx, x, y, r, ok ? '#8CC8FF' : e && e.in ? '#F6CF57' : '#FFF4DC', ok || (e && e.in) ? [] : [6, 4]);
    if (G.lvl !== 'easy') {                                                   // brightness goal: always shown, also on small squares
      const t = '×' + fnum(T.mu, 2), tx = Math.min(w - 4, x + r * 0.7 + 2), ty = Math.max(14, y - r * 0.7 - 3);
      ctx.font = '700 13px "Comic Neue", sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#06081A';
      ctx.strokeText(t, tx + ctx.measureText(t).width, ty); ctx.fillStyle = ok ? '#8CC8FF' : '#FFF4DC'; ctx.fillText(t, tx + ctx.measureText(t).width, ty);
      ctx.textAlign = 'center';
    }
  });
}
function modelStatus() {
  const ev = G.ev; if (!ev || !G.targets) return '';
  const n = G.targets.length;
  let h = `<span>In circles </span>${ev.inN} of ${n}`;
  if (G.lvl !== 'easy') h += ` · <span>brightness </span>${ev.muN} of ${n}` + (ev.extra ? ` · ${ev.extra} extra image${ev.extra > 1 ? 's' : ''}` : '');
  if (G.lvl === 'hard') h += ` · <span>delay </span>${ev.dt > 0 ? fdays(ev.dt) : '–'} <span>(goal ${fdays(G.truth.dt)})</span>`;
  return h;
}
function modelCheck() {
  if (G.busy || G.revealed) return;
  const ev = G.ev = modelEval();
  G.tries.push({ d: ev.dmean });
  if (ev.win) {
    const sol = modelSol(), k = G.sols.findIndex(o => sameSol(o, sol));
    if (k < 0) { G.won = true; G.sols.push(sol); renderSols(); reveal(); return; }
    hud(`That is solution ${k + 1} again: change the lens type, its distance or its numbers, and try again!`, ['check', 'show', 'new', 'quit'], 'check');
    G.fbMsg = true; return;
  }
  const n = G.targets.length;
  const msg = ev.inN === n && G.lvl !== 'easy' && ev.extra ? `Almost there: ${ev.extra === 1 ? 'one image' : ev.extra + ' images'} too many, try again!`
    : ev.inN === n && ev.muN < n ? 'Almost there: check the brightness, try again!'
    : ev.inN === n && !ev.dtOk ? 'Almost there: check the time delay, try again!'
    : ev.dmean > 6 ? 'Far off, try again!' : ev.dmean > 3 ? 'Not there yet, try again!' : ev.dmean > 1.5 ? 'Getting closer, try again!' : 'Almost there, try again!';
  hud(msg, ['check', 'show', 'new', 'quit'], 'check');
  G.fbMsg = true;
}
// stars for a win: how close the images sit to the circle centres (mean, in circle radii: 0.3 / 0.5 / 0.7 / 0.85 / 1)
// "More": play the same game again and collect different lenses that all meet the goals (lensing degeneracies).
// Two solutions count as the same if they have the same lens type, lens redshifts within 0.05, and numbers within
// 10 % in mass (5 % in sigma), 10 % in concentration and 0.05 in ellipticity.
// projected mass inside a circle of radius R (″) around the lens centre: for elliptical lenses R is the equivalent
// Einstein radius (the circle with the same area as the critical curve); for round lenses this is the usual M(<θE)
function massInCircle(R) {
  if (!(R > 0)) return 0;
  if (L.round) return L.Menc;
  const Nr = 200, Na = 144, dr = R / Nr, da = 2 * Math.PI / Na; let s = 0;
  for (let i = 0; i < Nr; i++) { const r = (i + 0.5) * dr;
    for (let j = 0; j < Na; j++) { const a = (j + 0.5) * da; s += L.kappa(r * Math.cos(a), r * Math.sin(a)) * r; } }
  return s * dr * da * L.Scr * L.kL * L.kL;
}
function modelSol() {
  const p = st.par, t = G.mType;
  return { type: t, zl: st.zl, beta: Math.hypot(st.bx - LO.x, st.by - LO.y), thE: L.thE, mE: massInCircle(L.thE),
    par: t === 'point' ? { logM: p.logM } : t === 'sis' ? { sig: p.sig, e: p.eSIS } : { logM: p.logM200, c: p.conc, e: p.eNFW } };
}
function sameSol(a, b) {
  if (a.type !== b.type || Math.abs(a.zl - b.zl) >= 0.05) return false;
  const A = a.par, B = b.par;
  if (A.logM !== undefined && Math.abs(A.logM - B.logM) >= 0.04) return false;
  if (A.sig !== undefined && Math.abs(A.sig - B.sig) >= 0.05 * Math.max(A.sig, B.sig)) return false;
  if (A.c !== undefined && Math.abs(A.c - B.c) >= 0.1 * Math.max(A.c, B.c)) return false;
  if (A.e !== undefined && Math.abs(A.e - B.e) >= 0.05) return false;
  return true;
}
// lenses of different types are compared by what they have in common: the mass inside the (equivalent) Einstein
// radius and how far the source is from the lens centre; the lens redshift sets the scale of that mass
// short names: PM point mass, SIS / SIE isothermal sphere / ellipsoid, NFW / NFE round / elliptical NFW halo
const solAbbr = o => o.type === 'point' ? 'PM' : o.type === 'sis' ? (o.par.e ? 'SIE' : 'SIS') : (o.par.e ? 'NFE' : 'NFW');
function solTxt(o, i) {
  const e = Math.floor(Math.log10(o.mE)), m = (o.mE / 10 ** e).toFixed(1) + '×10' + sup(e) + ' M☉';
  return `<div class="sol"><b>${i + 1} · ${solAbbr(o)}</b> · z<sub>L</sub> ${fz(o.zl)} · source ${fnum(o.beta)}″ off<br>M(&lt;θ<sub>E</sub>) ${m}</div>`;
}
function renderSols() {
  const box = $('mSols'), list = modeling() && G.sols ? G.sols : [];
  box.hidden = !list.length; document.querySelector('.app').classList.toggle('hassols', !!list.length);
  box.innerHTML = list.map(solTxt).slice(-2).join('');      // all are kept for the repeat check; the newest two are shown
  if (list.length) box.scrollTop = box.scrollHeight;          // newest at the bottom
}
function modelMore() {                 // the same circles and goals again, from the same start
  const S = G.start; if (!S || G.busy) return;
  Object.assign(st.par, S.par); st.lens = S.lens; st.zl = S.zl; st.zs = S.zs; st.bx = S.bx; st.by = S.by;
  LO.x = S.lx; LO.y = S.ly; G.mType = S.mType;
  Object.assign(G, { won: false, revealed: false, tries: [], usedArrows: false, ev: null, mg: null });
  buildModelCtl(); syncInputs();
  hud('Find another lens that works!', ['check', 'show', 'new', 'quit'], 'check'); G.fbMsg = true;
  renderSols(); update(false);
}
const modelStars = ev => { const f = ev.dmean; return f <= 0.3 ? 5 : f <= 0.5 ? 4 : f <= 0.7 ? 3 : f <= 0.85 ? 2 : 1; };
// controls in the game bar: lens type, its sliders, the lens distance
function buildModelCtl() {
  $('mLensTxt').textContent = M_LABEL[G.mType];
  $('mLensBtn').classList.toggle('empty', G.mType === 'none');
  $('mLensBtn').disabled = G.revealed;
  document.querySelectorAll('#mLensList [data-v]').forEach(b => b.setAttribute('aria-selected', b.dataset.v === G.mType));
  closeDrop();
  $('mSrcZ').textContent = 'source z ' + fz(st.zs);
  const dist = { k: 'zl', lab: 'distance', min: 0.05, max: +(st.zs - 0.05).toFixed(2), step: 0.01, show: z => 'z ' + fz(+z) + ' · ' + fdist(P.Dc(+z)) };
  const list = (G.mType === 'none' ? [] : MPARS[G.mType]).concat([dist]);
  const get = q => q.k === 'zl' ? st.zl : st.par[q.k];
  $('mPars').innerHTML = list.map(q =>
    `<div class="rng"><div class="top"><label for="m_${q.k}">${q.lab}</label><output id="mo_${q.k}"></output></div>
     <input type="range" id="m_${q.k}" min="${q.min}" max="${q.max}" step="${q.step}" value="${get(q)}"${G.revealed ? ' disabled' : ''}></div>`).join('');
  for (const q of list) {
    const el = $('m_' + q.k), out = $('mo_' + q.k);
    out.textContent = q.show(get(q));
    el.addEventListener('input', () => {
      if (!modelFree()) return;
      if (q.k === 'zl') st.zl = +el.value; else st.par[q.k] = +el.value;
      out.textContent = q.show(+el.value); clearFb(); update(true);
    });
    el.addEventListener('change', () => update(false));
  }
}
// the lens menu: a button that shows the choice, and a list that opens above or below it
function closeDrop() { $('mLensList').hidden = true; $('mLensBtn').setAttribute('aria-expanded', 'false'); }
$('mLensBtn').addEventListener('click', () => {
  if (!modelFree()) return;
  const list = $('mLensList'), open = list.hidden;
  if (!open) { closeDrop(); return; }
  const r = $('mLensBtn').getBoundingClientRect();
  list.classList.toggle('up', r.top > innerHeight / 2);
  list.hidden = false; $('mLensBtn').setAttribute('aria-expanded', 'true');
  (list.querySelector('[aria-selected=true]') || list.querySelector('[data-v]')).focus();
});
document.querySelectorAll('#mLensList [data-v]').forEach(b => b.addEventListener('click', () => {
  if (!modelFree()) return;
  G.mType = b.dataset.v; st.lens = G.mType;
  clearFb(); buildModelCtl(); $('mLensBtn').focus(); update(false);
}));
document.addEventListener('pointerdown', e => { if (!$('mLensList').hidden && !e.target.closest('#mDrop')) closeDrop(); });
$('mDrop').addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeDrop(); $('mLensBtn').focus(); }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !$('mLensList').hidden) {
    e.preventDefault(); e.stopPropagation();
    const opts = [...document.querySelectorAll('#mLensList [data-v]')], i = opts.indexOf(document.activeElement);
    opts[(i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length].focus();
  }
});
const modelFree = () => modeling() && !G.busy && !G.revealed;
function setLO(x, y) { clearFb(); const h = 0.95 * G.fovL; LO.x = Math.max(-h, Math.min(h, x)); LO.y = Math.max(-h, Math.min(h, y)); }
function setSrcM(x, y) { clearFb(); const h = 0.98 * G.fovS; st.bx = Math.max(-h, Math.min(h, x)); st.by = Math.max(-h, Math.min(h, y)); }
// dragging: the lens in the lens plane, the source in the source plane (both follow the finger)
const cvL = $('cvLens');
function mDown(e, t, cv) {
  if (!modelFree()) return;
  cv.setPointerCapture(e.pointerId);
  G.mg = { t, id: e.pointerId, x: e.clientX, y: e.clientY, ox: t === 'L' ? LO.x : st.bx, oy: t === 'L' ? LO.y : st.by };
}
function mMove(e, cv) {
  const g = G.mg; if (!g || g.id !== e.pointerId || !modelFree()) return;
  const k = 2 * (g.t === 'L' ? fov.lens : fov.src) / cv.getBoundingClientRect().width;
  const x = g.ox + (e.clientX - g.x) * k, y = g.oy - (e.clientY - g.y) * k;
  if (g.t === 'L') setLO(x, y); else setSrcM(x, y);
  update(true);
}
function mUp(e) { if (G.mg && G.mg.id === e.pointerId) { G.mg = null; update(false); } }
cvL.addEventListener('pointerdown', e => mDown(e, 'L', cvL));
cvL.addEventListener('pointermove', e => mMove(e, cvL));
cvL.addEventListener('pointerup', mUp); cvL.addEventListener('pointercancel', mUp);
cvL.addEventListener('touchstart', e => { if (modeling() && e.cancelable) e.preventDefault(); }, { passive: false });
function guessAt(e) {
  const r = cvS.getBoundingClientRect(), half = fov.src;
  return { x: -half + (e.clientX - r.left) / r.width * 2 * half, y: half - (e.clientY - r.top) / r.height * 2 * half };
}
// 0 = far away, 1 = on the spot (logarithmic between the tolerance and 6 times the tolerance)
function closeness(d) { return d <= G.tol ? 1 : Math.max(0, 1 - Math.log(d / G.tol) / Math.log(G.dmax / G.tol)); }
const hintCol = c => `hsl(${360 - 145 * c} 85% ${55 + 3 * c}%)`;
function drawGuesses(ctx, s, cx, cy) {
  const hint = G.lvl !== 'hard' || G.revealed;
  G.tries.forEach((g, i) => {
    const last = i === G.tries.length - 1 && !G.cur, x = cx + g.x * s, y = cy - g.y * s, r = last ? 11 : 6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = hint ? hintCol(g.c) : '#C9C3B4'; ctx.fill();
    ctx.lineWidth = last ? 3 : 2; ctx.strokeStyle = '#1E1A17'; ctx.stroke();
    if (last) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fillStyle = '#1E1A17'; ctx.fill(); }
  });
  if (G.cur) {                          // finger still down: a crosshair that follows it
    const x = cx + G.cur.x * s, y = cy - G.cur.y * s;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.setLineDash([4, 3]); ctx.lineWidth = 3; ctx.strokeStyle = '#FFFFFF'; ctx.stroke(); ctx.setLineDash([]);
    cross(ctx, x, y, 19, '#1E1A17', 4); cross(ctx, x, y, 19, '#FFFFFF', 2);
  }
}
function commitGuess() {
  const g = G.cur; G.cur = null;
  const d = Math.hypot(g.x - G.hx, g.y - G.hy);
  G.tries.push({ x: g.x, y: g.y, d, c: closeness(d) });
  const n = G.tries.length;
  if (d <= G.tol) { G.won = true; reveal(); return; }
  hud(`Tries: ${n}`, ['show', 'new', 'quit']);
  renderSrc(false);
}
function reveal() {
  G.revealed = true;
  const n = G.tries.length, stars = n === 1 ? '⭐⭐⭐' : n <= 3 ? '⭐⭐' : '⭐';
  if (G.game === 'model') {
    const T = G.truth;
    if (G.won) {
      const k = modelStars(G.ev);
      const n = G.sols.length;
      hud((n > 1 ? 'Solution ' + n + '! ' : 'Modelled! ') + starsHtml(k), ['more', 'new', 'explore', 'quit'], 'more', true);
    } else {                                          // show the lens that made the circles (one solution of many)
      Object.assign(st.par, T.par); st.lens = T.type; G.mType = T.type; st.zl = T.zl; LO.x = T.lx; LO.y = T.ly; st.bx = T.bx; st.by = T.by;
      hud('One solution: ' + M_NAME[T.type] + ', z ' + fz(T.zl), G.sols.length ? ['more', 'new', 'explore', 'quit'] : ['new', 'explore', 'quit'], 'new');
    }
    buildModelCtl(); syncInputs(); update(false); return;
  }
  if (G.game === 'ring') {
    if (G.won) {
      const k = ringStars();
      hud('Ring! ' + starsHtml(k) + '<br>' + (G.lvl === 'hard' ? `galaxy ${fk(st.par.reEll)} · smallest that closes it ${fk(G.rmin)}`
        : `off centre: ${Math.round(100 * Math.hypot(st.bx, st.by) / G.thE)} % of the Einstein radius`), ['new', 'explore', 'quit'], 'new', true);
    } else {                                          // show the best: exactly behind the lens (hard: the smallest galaxy that closes the ring)
      st.bx = st.by = 0; if (G.lvl === 'hard') { st.par.reEll = G.rmin; syncSize(); }
      hud('Best: exactly behind the lens' + (G.lvl === 'hard' ? `<br>smallest galaxy that closes the ring: ${fk(G.rmin)}` : ''), ['new', 'explore', 'quit'], 'new', true);
    }
    syncInputs(); update(false); return;
  }
  if (G.game === 'gold') {
    const k = G.won ? goldStars(G.err) : 0;
    hud((G.won ? 'Golden! <span class="stars" aria-label="' + k + ' of 5 stars">' + '★'.repeat(k) + '<i>' + '☆'.repeat(5 - k) + '</i></span>' : 'Golden distance:') +
      `<br>z = ${fz(G.zopt)} · biggest ring ${G.REmax.toPrecision(4)} kpc`, ['new', 'explore', 'quit'], 'new', true);
  }
  else hud(G.won ? `Found it! ${stars}` : 'Here it was!', ['new', 'explore', 'quit'], 'new');
  syncInputs(); update(false);
}
function hudPlay() { hud('Tries: 0', ['show', 'new', 'quit']); }
const HUDBTN = {
  check: ['Check ✓', () => G.game === 'ring' ? ringCheck() : G.game === 'model' ? modelCheck() : goldCheck()],
  show: ['Show me', () => { if (!G.busy && !G.revealed) reveal(); }],
  more: ['More', () => modelMore()],
  new: ['New', () => startGame(G.game, G.lvl)],
  explore: ['Explore', () => endGame(true)],
  quit: ['Quit', () => endGame(false)]
};
function hud(msg, btns, go, html) {
  if (html) $('hudMsg').innerHTML = msg; else $('hudMsg').textContent = msg;    // html only for texts written here
  const box = $('hudBtns'); box.innerHTML = '';
  for (const k of btns) { const [t, fn] = HUDBTN[k], b = document.createElement('button'); b.textContent = t; if (k === go) b.className = 'go'; b.onclick = fn; box.appendChild(b); }
}
function endGame(keep) {
  G.on = false; G.cur = null; G.fovKpc = 0; G.fovL = 0; G.gest = null; if (G.ptr) G.ptr.clear();
  app.classList.remove('ring', 'ringhard', 'model');
  if (keep && G.game === 'model') {
    st.bx -= LO.x; st.by -= LO.y;
    if (G.mType === 'none') { st.lens = 'sis'; Object.assign(st.par, MDEF); }
  }
  LO.x = LO.y = 0; G.mg = null; G.ev = null;
  document.querySelectorAll('input[data-k]').forEach(el => el.readOnly = false);
  $('cvLens').parentElement.style.outline = ''; $('hudVal').textContent = ''; G.sols = []; renderSols();
  if (!keep && G.saved) { const sv = G.saved.st; Object.assign(st, sv, { par: { ...sv.par }, dragging: false }); }
  buildPars(); markOpts(); syncInputs();
  setTab(keep || !G.saved ? 'all' : G.saved.tab);
}
function gamesShow(g) {                // g = null: the list of games; otherwise that game's page
  $('gList').hidden = !!g;
  document.querySelectorAll('.gpage').forEach(p => p.hidden = p.dataset.g !== g);
  $('games').classList.toggle('page', !!g);
}
$('gameBtn').onclick = () => { closePop('L'); closePop('S'); gamesShow(null); $('games').classList.add('on'); };
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => gamesShow(b.dataset.open));
document.querySelectorAll('.gback').forEach(b => b.onclick = () => gamesShow(null));
$('gamesClose').onclick = () => $('games').classList.remove('on');
$('games').addEventListener('click', e => { if (e.target.id === 'games') $('games').classList.remove('on'); });
document.querySelectorAll('[data-game][data-level]').forEach(b => b.onclick = () => startGame(b.dataset.game, b.dataset.level));

// ---------- start ----------
// Keep keyboard navigation inside the open dialog and return to the opener.
for (const [id, opener] of [['help','helpBtn'],['games','gameBtn'],['demo','helpBtn']]) {
  const panel = $(id);
  const controls = () => [...panel.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]')].filter(el=>el.getClientRects().length);
  let wasOpen = false;
  new MutationObserver(() => {
    const active = panel.classList.contains('on');
    if (active && (!wasOpen || !panel.contains(document.activeElement) || !document.activeElement.getClientRects().length)) {
      controls()[0]?.focus({preventScroll:true});
    } else if (wasOpen && !active && !document.querySelector('[aria-modal=true].on')) {
      (golden() ? cvSd : G.on ? cvS : $(opener)).focus({preventScroll:true});
    }
    wasOpen = active;
  }).observe(panel, {attributes:true,attributeFilter:['class','hidden'],subtree:true});
  panel.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const items = controls(), first = items[0], last = items.at(-1);
    if (e.target === (e.shiftKey ? first : last)) {
      e.preventDefault(); (e.shiftKey ? last : first)?.focus();
    }
  });
}
buildPars(); markOpts(); syncInputs();
computeModel(); centreSource(); draw(false);
}
