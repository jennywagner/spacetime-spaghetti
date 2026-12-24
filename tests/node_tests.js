// Spacetime Spaghetti — physics test suite, part 1 (Node): exact formulas, consistency, symmetries, limits,
// an independent brute-force image search, sources, distances and the numbers quoted in the app's texts.
// Run: node node_tests.js [path/to/physics.js]     Output: out/node_results.json, out/configs.json (for the lenstronomy part)
const fs = require('fs'), path = require('path');
const P = require(path.resolve(process.argv[2] || (fs.existsSync('../js/physics.js') ? '../js/physics.js' : '../app3/js/physics.js')));
const R = [];                                 // results
let rng = 20261221; const rand = () => (rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296;
const U = (a, b) => a + (b - a) * rand();
function add(group, name, what, value, tol, extra = {}) {
  const pass = extra.pass !== undefined ? extra.pass : (isFinite(value) && Math.abs(value) <= tol);
  R.push({ group, name, what, value, tol, pass, n: extra.n || 1, note: extra.note || '', kind: extra.kind || 'max |relative difference|' });
}
const rel = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
const maxOf = arr => arr.reduce((m, v) => Math.max(m, isFinite(v) ? v : Infinity), 0);

// ---------- 1 · Constants and units ----------
const GM_SUN = 1.3271244e20, KPC = 3.0856775814913673e19, MPC = KPC * 1e3, C_SI = 299792458;
add('1 Constants', 'G in kpc (km/s)² / M☉', 'app value vs GM☉ (IAU 2015) / kpc', rel(P.G, GM_SUN / (KPC * 1e6)), 1e-5);
add('1 Constants', 'speed of light', 'app value vs SI definition', rel(P.C, C_SI / 1e3), 1e-12);
add('1 Constants', 'arcseconds per radian', 'app value vs 180·3600/π', rel(P.ARC, 180 * 3600 / Math.PI), 1e-8);
const sunDefl = 4 * GM_SUN / (C_SI ** 2 * 6.957e8) * P.ARC;
add('1 Constants', 'Sun: light bending at the limb', `4GM☉/(c²R☉) = ${sunDefl.toFixed(3)}″ vs 1.75″ quoted in the app`, Math.abs(sunDefl - 1.75), 0.005, { kind: '|difference| (″)' });

// ---------- 2 · Cosmological distances (internal) ----------
{ // high-accuracy reference: adaptive Simpson on the same integrand
  const Ez = z => Math.sqrt(P.OM * (1 + z) ** 3 + 1 - P.OM);
  const simpson = (f, a, b, n) => { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h); return s * h / 3; };
  const zs = [0.05, 0.1, 0.3, 0.5, 1, 1.5, 2, 3, 5, 10];
  const d = zs.map(z => rel(P.Dc(z), P.C / P.H0 * simpson(t => 1 / Ez(t), 0, z, 20000)));
  add('2 Distances', 'comoving distance (512-step Simpson)', 'vs 20 000-step integration, z = 0.05…10', maxOf(d), 1e-8, { n: zs.length });
  const inv = zs.map(z => Math.abs(P.zOf(P.Dc(z)) - z));
  add('2 Distances', 'typed Mpc → z', 'z(Dc(z)) − z for z = 0.05…10', maxOf(inv), 1e-9, { n: zs.length, kind: 'max |difference|' });
  // angular-diameter distance has its maximum near z = 1.6 (quoted in the Medium text)
  let best = 0, zb = 0; for (let z = 0.5; z < 3; z += 0.001) { const DA = P.Dc(z) / (1 + z); if (DA > best) { best = DA; zb = z; } }
  add('2 Distances', 'D_A is largest near z ≈ 1.6', `maximum at z = ${zb.toFixed(2)}`, Math.abs(zb - 1.6), 0.05, { kind: '|difference| in z' });
}

// ---------- helpers ----------
const ARC = P.ARC;
function cfg(type, par, zl, zs) { const cs = P.cosmo(zl, zs); return { type, par, zl, zs, cs, L: P.lens(type, par, cs) }; }
const alpha = (L, x, y) => L.alpha(x, y, [0, 0]);
function fdJac(L, x, y, h) {                 // numerical Jacobian of the lens map beta(theta) = theta - alpha
  const ax1 = alpha(L, x + h, y), ax0 = alpha(L, x - h, y), ay1 = alpha(L, x, y + h), ay0 = alpha(L, x, y - h);
  const a11 = 1 - (ax1[0] - ax0[0]) / (2 * h), a21 = -(ax1[1] - ax0[1]) / (2 * h), a12 = -(ay1[0] - ay0[0]) / (2 * h), a22 = 1 - (ay1[1] - ay0[1]) / (2 * h);
  return [a11, a12, a21, a22];
}
function randomLens(kind) {                  // kind: point | sis | sie | nfw | enfw
  const zl = U(0.1, 1.0), zs = U(zl + 0.4, 4);
  if (kind === 'point') return cfg('point', { logM: U(10, 13.5) }, zl, zs);
  if (kind === 'sis') return cfg('sis', { sig: U(100, 400), eSIS: 0 }, zl, zs);
  if (kind === 'sie') return cfg('sis', { sig: U(100, 400), eSIS: (rand() < 0.5 ? -1 : 1) * U(0.05, 0.6) }, zl, zs);
  if (kind === 'nfw') return cfg('nfw', { logM200: U(14.3, 15.6), conc: U(4, 9), eNFW: 0 }, zl, Math.min(4, zs + 0.5));
  return cfg('nfw', { logM200: U(14.3, 15.6), conc: U(4, 9), eNFW: (rand() < 0.5 ? -1 : 1) * U(0.03, 0.25) }, zl, Math.min(4, zs + 0.5));
}
const configs = [];                           // exported for the lenstronomy comparison

// ---------- 3 · Round lenses vs exact formulas ----------
{
  const dE = [], dImg = [], dMu = [], dDt = [], dM = [];
  for (let k = 0; k < 150; k++) {
    const c = randomLens('point'), L = c.L, M = 10 ** c.par.logM;
    // independent Einstein radius in SI units
    const DL = c.cs.DL * MPC, DS = c.cs.DS * MPC, DLS = c.cs.DLS * MPC;
    const tE = Math.sqrt(4 * GM_SUN * M / C_SI ** 2 * DLS / (DL * DS)) * ARC; dE.push(rel(L.thE, tE));
    const T = L.thE, b = U(0.02, 2.5) * T, ph = U(0, 2 * Math.PI), im = P.images(L, b * Math.cos(ph), b * Math.sin(ph)).imgs;
    const tp = 0.5 * (b + Math.sqrt(b * b + 4 * T * T)), tm = 0.5 * (b - Math.sqrt(b * b + 4 * T * T)), u = b / T;
    const mup = 0.5 + (u * u + 2) / (2 * u * Math.sqrt(u * u + 4)), mum = 0.5 - (u * u + 2) / (2 * u * Math.sqrt(u * u + 4));
    const p = im.find(i => i.x * Math.cos(ph) + i.y * Math.sin(ph) > 0), m = im.find(i => i.x * Math.cos(ph) + i.y * Math.sin(ph) < 0);
    dImg.push(im.length === 2 ? Math.max(rel(p.r, tp), rel(m.r, -tm)) : Infinity);
    dMu.push(im.length === 2 ? Math.max(rel(p.mu, mup), rel(m.mu, mum)) : Infinity);
    const dtau = 0.5 * (tp * tp - tm * tm) + T * T * Math.log(Math.abs(tp / tm));
    const DDt = (1 + c.zl) * c.cs.DL * c.cs.DS / c.cs.DLS * MPC / C_SI / 86400 / ARC ** 2;  // days per arcsec^2, from SI
    dDt.push(im.length === 2 ? rel(Math.abs(L.fermat(m.x, m.y) - L.fermat(p.x, p.y)) * L.daysPerAs2, dtau * DDt) : Infinity);
    dM.push(rel(L.Menc, M));                 // mass inside the Einstein radius = the point mass itself
    if (k < 40) configs.push({ kind: 'point', zl: c.zl, zs: c.zs, par: c.par, thE: L.thE, bx: b * Math.cos(ph), by: b * Math.sin(ph), imgs: im, fermat: im.map(i => L.fermat(i.x, i.y)), dpa: L.daysPerAs2, Scr: L.Scr, DL: c.cs.DL, DS: c.cs.DS, DLS: c.cs.DLS, Menc: L.Menc });
  }
  add('3 Round lenses', 'point mass: Einstein radius', 'vs √(4GM D_LS/(c² D_L D_S)) in SI units (GM☉ from IAU 2015)', maxOf(dE), 1e-5, { n: 150, note: 'limited by the 6-digit G in the app (see 1)' });
  add('3 Round lenses', 'point mass: image positions', 'vs θ± = ½[β ± √(β² + 4θE²)]', maxOf(dImg), 1e-8, { n: 150 });
  add('3 Round lenses', 'point mass: magnifications', 'vs μ± = ½ ± (u²+2)/(2u√(u²+4))', maxOf(dMu), 1e-6, { n: 150 });
  add('3 Round lenses', 'point mass: time delays', 'vs ½(θ+² − θ−²) + θE² ln|θ+/θ−| times D_Δt/c (SI)', maxOf(dDt), 1e-6, { n: 150 });
  add('3 Round lenses', 'point mass: mass inside θE', 'π Σcr (D_L θE)² vs M', maxOf(dM), 1e-6, { n: 150 });
  const sE = [], sImg = [], sMu = [], sDt = [], sN = [];
  for (let k = 0; k < 150; k++) {
    const c = randomLens('sis'), L = c.L, sig = c.par.sig;
    const tE = 4 * Math.PI * (sig * 1e3 / C_SI) ** 2 * c.cs.DLS / c.cs.DS * ARC; sE.push(rel(L.thE, tE));
    const T = L.thE, b = U(0.02, 1.8) * T, ph = U(0, 2 * Math.PI), im = P.images(L, b * Math.cos(ph), b * Math.sin(ph)).imgs;
    const nExp = b < T ? 2 : 1; sN.push(im.length === nExp ? 0 : 1);
    if (im.length !== nExp) continue;
    const p = im.find(i => i.x * Math.cos(ph) + i.y * Math.sin(ph) > 0);
    sImg.push(rel(p.r, b + T)); sMu.push(rel(p.mu, 1 + T / b));
    if (nExp === 2) {
      const m = im.find(i => i !== p); sImg.push(rel(m.r, T - b)); sMu.push(rel(m.mu, 1 - T / b));
      const DDt = (1 + c.zl) * c.cs.DL * c.cs.DS / c.cs.DLS * MPC / C_SI / 86400 / ARC ** 2;
      sDt.push(rel((L.fermat(m.x, m.y) - L.fermat(p.x, p.y)) * L.daysPerAs2, 2 * T * b * DDt));
    }
    if (k < 40) configs.push({ kind: 'sis', zl: c.zl, zs: c.zs, par: c.par, thE: L.thE, bx: b * Math.cos(ph), by: b * Math.sin(ph), imgs: im, fermat: im.map(i => L.fermat(i.x, i.y)), dpa: L.daysPerAs2, Scr: L.Scr, Menc: L.Menc });
  }
  add('3 Round lenses', 'isothermal sphere: Einstein radius', 'vs 4π(σ/c)² D_LS/D_S', maxOf(sE), 1e-8, { n: 150 });
  add('3 Round lenses', 'isothermal sphere: number of images', '2 inside the Einstein radius, 1 outside', sN.reduce((a, b) => a + b, 0), 0, { n: 150, kind: 'wrong counts' });
  add('3 Round lenses', 'isothermal sphere: image positions', 'vs θ± = β ± θE', maxOf(sImg), 1e-8, { n: sImg.length });
  add('3 Round lenses', 'isothermal sphere: magnifications', 'vs μ± = 1 ± θE/β', maxOf(sMu), 1e-6, { n: sMu.length });
  add('3 Round lenses', 'isothermal sphere: time delays', 'vs 2 θE β · D_Δt/c (SI), outer image first', maxOf(sDt), 1e-6, { n: sDt.length });
}

// ---------- 4 · NFW halo ----------
{
  // independent implementation of the NFW lensing functions (Wright & Brainerd 2000, eqs. 11 and 13)
  const kapWB = x => x < 1 ? 2 / (x * x - 1) * (1 - 2 / Math.sqrt(1 - x * x) * Math.atanh(Math.sqrt((1 - x) / (1 + x))))
                   : x > 1 ? 2 / (x * x - 1) * (1 - 2 / Math.sqrt(x * x - 1) * Math.atan(Math.sqrt((x - 1) / (1 + x)))) : 2 / 3;
  const kbarWB = x => x < 1 ? 4 / (x * x) * (2 / Math.sqrt(1 - x * x) * Math.atanh(Math.sqrt((1 - x) / (1 + x))) + Math.log(x / 2))
                    : x > 1 ? 4 / (x * x) * (2 / Math.sqrt(x * x - 1) * Math.atan(Math.sqrt((x - 1) / (1 + x))) + Math.log(x / 2)) : 4 * (1 + Math.log(0.5));
  const xs = []; for (let i = 0; i <= 400; i++) xs.push(10 ** (-2.9 + 5.4 * i / 400));
  add('4 NFW halo', 'convergence κ(x)/κs', 'vs Wright & Brainerd (2000) eq. 11, x = 0.001…300', maxOf(xs.filter(x => Math.abs(x - 1) > 1e-3).map(x => rel(P.nfwKap(x), kapWB(x)))), 1e-9, { n: xs.length });
  add('4 NFW halo', 'mean convergence κ̄(x)/κs', 'vs Wright & Brainerd (2000) eq. 13', maxOf(xs.filter(x => Math.abs(x - 1) > 1e-3).map(x => rel(P.nfwMean(x), kbarWB(x)))), 1e-7, { n: xs.length, note: 'both sides lose digits to cancellation at small x; exact values: see the 50-digit check' });
  // mean convergence = average of kappa inside x (numerical integral on a log grid)
  const dmean = [];
  for (const x of [0.01, 0.1, 0.5, 1.5, 3, 10, 50]) {
    const n = 20000, a = Math.log(1e-9), b = Math.log(x); let s = 0;
    for (let i = 0; i < n; i++) { const t = Math.exp(a + (i + 0.5) * (b - a) / n); s += P.nfwKap(t) * t * t * (b - a) / n; }
    dmean.push(rel(2 * s / (x * x), P.nfwMean(x)));
  }
  add('4 NFW halo', 'κ̄ = average of κ inside x', 'numerical integral of κ vs κ̄', maxOf(dmean), 1e-4, { n: 7 });
  // series used near the centre join smoothly: compare at the switch point x = 1e-3
  const xa = 0.999e-3, xb = 1.001e-3;
  add('4 NFW halo', 'small-x series join smoothly', 'κ and κ̄ just below / above x = 0.001', Math.max(rel(P.nfwKap(xa), P.nfwKap(xb)), rel(P.nfwMean(xa), P.nfwMean(xb))), 2e-3);
  // M200 definition: 3D mass inside r200 from the profile = M200; Einstein radius: mean kappa = 1
  const dM2 = [], dE = [], dMen = [];
  for (let k = 0; k < 60; k++) {
    const c = randomLens('nfw'), L = c.L, M = 10 ** c.par.logM200, cc = c.par.conc;
    const rhos = 200 / 3 * cc ** 3 / (Math.log(1 + cc) - cc / (1 + cc)) * L.rhoc;
    dM2.push(rel(4 * Math.PI * rhos * L.rs ** 3 * (Math.log(1 + cc) - cc / (1 + cc)), M));
    if (L.thE > 0) {
      dE.push(Math.abs(L.kbar(L.thE) - 1));
      // mass inside thE by integrating kappa (independent of the kbar formula)
      const n = 20000, a = Math.log(1e-9 * L.thE), b = Math.log(L.thE); let s = 0;
      for (let i = 0; i < n; i++) { const t = Math.exp(a + (i + 0.5) * (b - a) / n); s += L.kap(t) * t * t * (b - a) / n; }
      dMen.push(rel(2 * Math.PI * s * L.Scr * L.kL ** 2, L.Menc));
      const b0 = U(0.02, 1.2) * L.thE, ph = U(0, 2 * Math.PI);
      const im = P.images(L, b0 * Math.cos(ph), b0 * Math.sin(ph)).imgs;
      if (k < 30) configs.push({ kind: 'nfw', zl: c.zl, zs: c.zs, par: c.par, thE: L.thE, ts: L.ts, ks: L.ks, bx: b0 * Math.cos(ph), by: b0 * Math.sin(ph), imgs: im, fermat: im.map(i => L.fermat(i.x, i.y)), dpa: L.daysPerAs2, Scr: L.Scr, Menc: L.Menc, rs_kpc: L.rs, r200: L.r200 });
    }
  }
  add('4 NFW halo', 'M200: mass inside r200', '4π ρs rs³ [ln(1+c) − c/(1+c)] vs M200', maxOf(dM2), 1e-10, { n: 60 });
  add('4 NFW halo', 'Einstein radius', 'mean convergence at θE − 1', maxOf(dE), 1e-9, { n: dE.length, kind: 'max |difference|' });
  add('4 NFW halo', 'mass inside θE', '2π Σcr ∫ κ θ dθ vs π Σcr (D_L θE)²', maxOf(dMen), 1e-4, { n: dMen.length });
}

// ---------- 5 · Every model: potential, deflection, convergence, second derivatives agree ----------
{
  const kinds = ['point', 'sis', 'sie', 'nfw', 'enfw'], names = { point: 'point mass', sis: 'isothermal sphere', sie: 'isothermal ellipsoid', nfw: 'NFW', enfw: 'elliptical NFW' };
  for (const kd of kinds) {
    const dG = [], dDiv = [], dCurl = [], dH = [];
    for (let k = 0; k < 40; k++) {
      const c = randomLens(kd), L = c.L; if (!(L.thE > 0)) continue;
      const s = L.thE0 || L.thE;
      for (let j = 0; j < 25; j++) {
        const r = s * 10 ** U(-1.3, 0.7), ph = U(0, 2 * Math.PI), x = r * Math.cos(ph), y = r * Math.sin(ph), h = 1e-4 * r;
        if ((kd === 'nfw' || kd === 'enfw') && r < 0.01 * L.ts) { j--; continue; }
        const a = alpha(L, x, y), sc = Math.hypot(a[0], a[1]) + 1e-12;
        const gx = (L.psi(x + h, y) - L.psi(x - h, y)) / (2 * h), gy = (L.psi(x, y + h) - L.psi(x, y - h)) / (2 * h);
        dG.push(Math.hypot(gx - a[0], gy - a[1]) / sc);
        const J = fdJac(L, x, y, h), H = L.hess(x, y, [0, 0, 0]);
        const divA = 2 - J[0] - J[3], curl = J[1] - J[2];           // div alpha = psi_xx + psi_yy, curl = alpha_y,x - alpha_x,y
        const kap = L.kappa(x, y), hs = Math.abs(H[0]) + Math.abs(H[1]) + Math.abs(H[2]) + 1e-12;
        dDiv.push(kd === 'point' ? Math.abs(divA) / hs : Math.abs(divA - 2 * kap) / (2 * Math.abs(kap) + 1e-12));
        dCurl.push(Math.abs(curl) / hs);
        dH.push(Math.max(Math.abs(1 - J[0] - H[0]), Math.abs(1 - J[3] - H[1]), Math.abs(-J[1] - H[2]), Math.abs(-J[2] - H[2])) / hs);
      }
    }
    add('5 Consistency of each model', `${names[kd]}: deflection = gradient of the potential`, '∇ψ (finite differences) vs α', maxOf(dG), 1e-6, { n: dG.length, note: kd.includes('nfw') ? 'r > 0.01 r_s; the centre is covered by the 50-digit check' : '' });
    add('5 Consistency of each model', `${names[kd]}: ½ div α = κ`, kd === 'point' ? 'div α = 0 away from the point' : 'finite-difference divergence of α vs 2κ', maxOf(dDiv), 1e-5, { n: dDiv.length });
    add('5 Consistency of each model', `${names[kd]}: curl α = 0`, 'α comes from a potential', maxOf(dCurl), 1e-6, { n: dCurl.length, kind: 'max |curl| / |Hessian|' });
    add('5 Consistency of each model', `${names[kd]}: second derivatives (Hessian)`, 'analytic Hessian vs finite differences of α', maxOf(dH), 1e-6, { n: dH.length, kind: 'max |difference| / |Hessian|' });
  }
  // SIE: area inside the critical curve is pi thE^2 (so thE and the mass inside stay fixed)
  const dA = [], dMs = [], dLim = [];
  for (let k = 0; k < 40; k++) {
    const c = randomLens('sie'), L = c.L;
    dA.push(rel(L.thE, L.thE0));
    dMs.push(rel(L.Menc, Math.PI * L.Scr * (L.kL * L.thE0) ** 2));
  }
  add('5 Consistency of each model', 'isothermal ellipsoid: Einstein radius kept', 'θE from the area inside the critical curve vs input θE', maxOf(dA), 2e-4, { n: 40, note: 'critical curve sampled along 360 rays' });
  add('5 Consistency of each model', 'isothermal ellipsoid: mass inside the critical curve', 'numerical integral vs π Σcr (D_L θE)²', maxOf(dMs), 2e-3, { n: 40, note: 'integral on a 360 × 300 grid' });
  for (let k = 0; k < 20; k++) {        // ellipticity -> 0 gives back the round lens
    const zl = U(0.2, 0.8), zs = U(zl + 0.5, 3), sig = U(150, 350), cs = P.cosmo(zl, zs);
    const L0 = P.lens('sis', { sig, eSIS: 0 }, cs), L1 = P.lens('sis', { sig, eSIS: 1e-6 }, cs);
    const x = U(0.3, 2) * L0.thE, y = U(-1, 1) * L0.thE, a0 = alpha(L0, x, y), a1 = alpha(L1, x, y);
    dLim.push(Math.hypot(a0[0] - a1[0], a0[1] - a1[1]) / Math.hypot(a0[0], a0[1]));
  }
  add('5 Consistency of each model', 'ellipticity → 0 gives the round lens', 'isothermal ellipsoid with e = 10⁻⁶ vs sphere', maxOf(dLim), 1e-5, { n: 20 });
}

// ---------- 6 · Image finder vs an independent brute-force search ----------
function bruteImages(L, bx, by) {            // log-polar grid + Newton with a numerical Jacobian; independent of the app's finder
  const s = (L.thE0 || L.thE) / Math.sqrt(L.q || 1), b = Math.hypot(bx, by), Rmax = 50 * (s + b), Rmin = 1e-6 * s;
  const NR = 900, NA = 1080, roots = [];
  const F = (x, y) => { const a = alpha(L, x, y); return [x - a[0] - bx, y - a[1] - by]; };
  const g = new Float64Array((NR + 1) * (NA + 1) * 2);
  const pt = (i, j) => { const r = Rmin * (Rmax / Rmin) ** (i / NR), ph = 2 * Math.PI * j / NA; return [r * Math.cos(ph), r * Math.sin(ph)]; };
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) { const [x, y] = pt(i, j), f = F(x, y); g[(i * (NA + 1) + j) * 2] = f[0]; g[(i * (NA + 1) + j) * 2 + 1] = f[1]; }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    let sx = 0, sy = 0;
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((i + di) * (NA + 1) + j + dj) * 2; sx |= g[k] > 0 ? 1 : 2; sy |= g[k + 1] > 0 ? 1 : 2; }
    if (sx !== 3 || sy !== 3) continue;
    let [x, y] = pt(i + 0.5, j + 0.5), ok = false;
    for (let it = 0; it < 60; it++) {
      const f = F(x, y); if (Math.hypot(f[0], f[1]) < 1e-12 * s) { ok = true; break; }
      const h = 1e-7 * Math.max(Math.hypot(x, y), 1e-6 * s), J = fdJac(L, x, y, h), d = J[0] * J[3] - J[1] * J[2];
      x -= (J[3] * f[0] - J[1] * f[1]) / d; y -= (J[0] * f[1] - J[2] * f[0]) / d;
      if (!isFinite(x) || !isFinite(y)) break;
    }
    if (ok && !roots.some(r => Math.hypot(r[0] - x, r[1] - y) < 1e-6 * s)) roots.push([x, y]);
  }
  return roots.map(([x, y]) => { const J = fdJac(L, x, y, 1e-4 * Math.max(Math.hypot(x, y), 1e-4 * s)); return { x, y, mu: 1 / (J[0] * J[3] - J[1] * J[2]) }; });
}
function inPoly(pts, x, y) {                 // winding number (non-zero rule)
  let w = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    if (y1 <= y) { if (y2 > y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) > 0) w++; }
    else if (y2 <= y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) < 0) w--;
  }
  return w !== 0;
}
function distToPoly(pts, x, y) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
  }
  return d;
}
{
  const kinds = ['point', 'sis', 'sie', 'nfw', 'enfw'], names = { point: 'point mass', sis: 'isothermal sphere', sie: 'isothermal ellipsoid', nfw: 'NFW', enfw: 'elliptical NFW' };
  const t0 = Date.now();
  for (const kd of kinds) {
    const N = kd === 'sie' || kd === 'enfw' ? 60 : 30;
    let missed = 0, missedVisible = 0, extra = 0, res = [], dmu = [], dmuFD = [], first = 0, nimg = 0, countBad = 0, countN = 0, near = 0;
    for (let k = 0; k < N; k++) {
      const c = randomLens(kd), L = c.L; if (!(L.thE > 0)) { k--; continue; }
      const s = (L.thE0 || L.thE);
      let bx, by;
      if (kd === 'sie' || kd === 'enfw') {    // half the sources inside the diamond caustic
        const tc = L.cv.tanC, mx = Math.max(...tc.map(p => Math.abs(p[0]))), my = Math.max(...tc.map(p => Math.abs(p[1])));
        if (rand() < 0.5) { bx = U(-mx, mx) * 0.8; by = U(-my, my) * 0.8; } else { const r = U(0.05, 1.3) * s, ph = U(0, 2 * Math.PI); bx = r * Math.cos(ph); by = r * Math.sin(ph); }
      } else { const r = U(0.02, 1.5) * s, ph = U(0, 2 * Math.PI); bx = r * Math.cos(ph); by = r * Math.sin(ph); }
      const app = P.images(L, bx, by).imgs, ref = bruteImages(L, bx, by);
      nimg += app.length;
      for (const im of app) {
        const a = alpha(L, im.x, im.y); res.push(Math.hypot(im.x - a[0] - bx, im.y - a[1] - by) / s);
        const J = fdJac(L, im.x, im.y, 1e-4 * Math.max(im.r, 1e-3 * s)); dmuFD.push(rel(1 / (J[0] * J[3] - J[1] * J[2]), im.mu));
        if (!ref.some(r => Math.hypot(r.x - im.x, r.y - im.y) < 1e-5 * s)) extra++;
      }
      for (const r of ref) {
        const m = app.find(im => Math.hypot(r.x - im.x, r.y - im.y) < 1e-5 * s);
        if (!m) { if (Math.abs(r.mu) > 1e-4) missed++; if (Math.abs(r.mu) > 0.01) missedVisible++; }
        else dmu.push(rel(m.mu, r.mu));
      }
      // first light to arrive comes from a minimum of the arrival time (both eigenvalues of A positive)
      if (app.length) {
        const f = app.map(im => L.fermat(im.x, im.y)), i0 = f.indexOf(Math.min(...f)), H = L.hess(app[i0].x, app[i0].y, [0, 0, 0]);
        const tr = 2 - H[0] - H[1], dt = (1 - H[0]) * (1 - H[1]) - H[2] * H[2]; if (!(dt > 0 && tr > 0)) first++;
      }
      // image counts from the caustics: singular isothermal N = 1 + [inside cut] + 2 [inside tangential caustic];
      // NFW (non-singular): N = 1 + 2 [inside radial caustic] + 2 [inside tangential caustic]; point mass: always 2
      if (kd === 'sie' || kd === 'enfw') {
        const cv = L.cv, dmin = Math.min(distToPoly(cv.tanC, bx, by), cv.radC.length ? distToPoly(cv.radC, bx, by) : Infinity, cv.cut.length ? distToPoly(cv.cut, bx, by) : Infinity);
        if (dmin < 3e-3 * s) { near++; } else {
          const nExp = kd === 'sie' ? 1 + (inPoly(cv.cut, bx, by) ? 1 : 0) + (inPoly(cv.tanC, bx, by) ? 2 : 0)
                                    : 1 + (cv.radC.length > 2 && inPoly(cv.radC, bx, by) ? 2 : 0) + (inPoly(cv.tanC, bx, by) ? 2 : 0);
          countN++; if (app.length !== nExp) countBad++;
        }
      }
      if ((kd === 'sie' || kd === 'enfw') && k < 30) configs.push({ kind: kd, zl: c.zl, zs: c.zs, par: c.par, thE0: L.thE0, thE: L.thE, ts: L.ts, ks: L.ks, q: L.q, e: L.e, bx, by, imgs: app, fermat: app.map(i => L.fermat(i.x, i.y)), dpa: L.daysPerAs2, Scr: L.Scr });
    }
    const G = '6 Images (' + names[kd] + ')';
    add(G, 'lens equation solved', 'max |θ − α(θ) − β| / θE over all images found', maxOf(res), 1e-8, { n: res.length });
    add(G, 'no image missed', `images of the brute-force search not found by the app (|μ| > 10⁻⁴; of these with |μ| > 0.01: ${missedVisible})`, missed, 0, { n: N, kind: 'count', pass: missedVisible === 0, note: missed && !missedVisible ? 'only extremely faint central images missed' : missedVisible ? 'see the finding on faint inner images' : '' });
    add(G, 'no false image', 'images found by the app but not by the brute-force search', extra, 0, { n: nimg, kind: 'count' });
    add(G, 'magnifications', 'app μ vs μ from the finite-difference Jacobian', maxOf(dmuFD), 1e-5, { n: dmuFD.length });
    if (kd !== 'point') add(G, 'magnifications vs brute force', 'app μ vs μ of the matching brute-force image', maxOf(dmu), 1e-5, { n: dmu.length });
    add(G, 'first image is a minimum', 'the earliest image has det A > 0 and tr A > 0', first, 0, { n: N, kind: 'count of failures' });
    if (countN) add(G, 'number of images follows the caustics', kd === 'sie' ? 'N = 1 + [inside cut] + 2·[inside diamond]' : 'N = 1 + 2·[inside radial caustic] + 2·[inside diamond]', countBad, 0, { n: countN, kind: 'wrong counts', note: near ? `${near} sources within 0.3 % of θE of a caustic skipped` : '' });
  }
  console.error('image tests', (Date.now() - t0) / 1000, 's');
}

// ---------- 6b · Faint inner images of the isothermal ellipsoid near its cut ----------
{
  let worstFound = Infinity, brightestMissed = 0, tested = 0, missedN = 0;
  for (let k = 0; k < 40; k++) {
    const c = randomLens('sie'), L = c.L, cut = L.cv.cut, ph = U(0, 2 * Math.PI);
    // walk along a ray from the centre towards the cut, find the cut radius in that direction
    let lo = 0, hi = 10 * L.thE0; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; inPoly(cut, m * Math.cos(ph), m * Math.sin(ph)) ? lo = m : hi = m; }
    for (const f of [0.5, 0.7, 0.8, 0.9, 0.95, 0.98]) {
      const bx = f * lo * Math.cos(ph), by = f * lo * Math.sin(ph);
      if (inPoly(L.cv.tanC, bx, by)) continue;
      const ref = bruteImages(L, bx, by).sort((p, q) => Math.abs(q.mu) - Math.abs(p.mu)), app = P.images(L, bx, by).imgs;
      if (ref.length !== 2) continue; tested++;
      const inner = ref[1], found = app.some(im => Math.hypot(im.x - inner.x, im.y - inner.y) < 1e-5 * L.thE0);
      if (found) worstFound = Math.min(worstFound, Math.abs(inner.mu)); else { missedN++; brightestMissed = Math.max(brightestMissed, Math.abs(inner.mu)); }
    }
  }
  add('6 Images (isothermal ellipsoid)', 'faint inner image near the cut', `sources inside the cut, outside the diamond: ${missedN} of ${tested} inner images missed; brightest missed |μ| = ${brightestMissed.toFixed(3)}, faintest found |μ| = ${worstFound.toFixed(3)}`, brightestMissed, 0.01, { n: tested, kind: 'brightest missed |μ|', note: 'an image this faint lies within ~0.05″ of the centre, inside the lens galaxy' });
}

// ---------- 6c · NFW halos over the app's whole slider range: images far outside the Einstein radius ----------
{
  let n = 0, missN = 0, worst = null, missFrac = { round: [0, 0], ell: [0, 0] }, inWin = 0, farthest = 0, massStat = [[0, 0], [0, 0]];
  for (let k = 0; k < 160; k++) {
    const zl = U(0.1, 1), zs = Math.min(4, U(zl + 0.4, 4) + 0.5), ell = k % 2 === 1;
    const par = { logM200: U(11, 15.7), conc: U(2, 15), eNFW: ell ? (rand() < 0.5 ? -1 : 1) * U(0.03, 0.25) : 0 };
    const L = P.lens('nfw', par, P.cosmo(zl, zs)); if (!(L.thE > 0)) { k--; continue; }
    const s = L.thE0 || L.thE, r = U(0.05, 1.5) * s, ph = U(0, 2 * Math.PI), bx = r * Math.cos(ph), by = r * Math.sin(ph);
    const app = P.images(L, bx, by).imgs, ref = bruteImages(L, bx, by); n++;
    const miss = ref.filter(q => Math.abs(q.mu) > 0.01 && !app.some(im => Math.hypot(im.x - q.x, im.y - q.y) < 1e-5 * s));
    const key = ell ? 'ell' : 'round'; missFrac[key][1]++;
    const win = 1.6 * (L.round ? L.thE : Math.max(...L.cv.tan.map(p => Math.hypot(p[0], p[1]))));   // the app's default lens window (point source)
    if (miss.some(q => Math.max(Math.abs(q.x), Math.abs(q.y)) < win)) inWin++;
    for (const q of miss) farthest = Math.max(farthest, Math.hypot(q.x, q.y) / s);
    const heavy = par.logM200 >= 14 ? 1 : 0; massStat[heavy][1]++; if (miss.length) massStat[heavy][0]++;
    if (miss.length) { missN++; missFrac[key][0]++; const m = miss.sort((a, b) => Math.abs(b.mu) - Math.abs(a.mu))[0];
      if (!worst || Math.abs(m.mu) > Math.abs(worst.mu)) worst = { mu: m.mu, r: Math.hypot(m.x, m.y) / s, logM: par.logM200, c: par.conc, thE: s, ts: L.ts, nApp: app.length, nRef: ref.length }; }
  }
  R.nfwWorst = worst;
  add('6 Images (NFW, whole slider range)', 'no image missed (M200 = 10¹¹…10^15.7 M☉, c = 2…15)',
    `set-ups with a missed image (|μ| > 0.01): round ${missFrac.round[0]} of ${missFrac.round[1]}, elliptical ${missFrac.ell[0]} of ${missFrac.ell[1]}` + (worst ? `; worst: an image with μ = ${worst.mu.toFixed(2)} at ${worst.r.toFixed(1)} θE (M200 = 10^${worst.logM.toFixed(1)}, c = ${worst.c.toFixed(1)}, θE = ${worst.thE.toFixed(2)}″, θs = ${worst.ts.toFixed(0)}″; app found ${worst.nApp} of ${worst.nRef} images)` : '') + `; missed images inside the default window: ${inWin}; by mass: M200 < 10¹⁴ M☉ ${massStat[0][0]} of ${massStat[0][1]}, ≥ 10¹⁴ M☉ ${massStat[1][0]} of ${massStat[1][1]}`,
    missN, 0, { n, kind: 'set-ups with a missed image', note: 'the app searches until no image can lie farther out (round: until θ(1 − κ̄) > β; elliptical: a polar ring out to the radius where |α| bounds rule images out)' });
}

// ---------- 7 · Critical curves and caustics ----------
{
  const dLam = [], dMap = [];
  for (let k = 0; k < 30; k++) {
    const c = randomLens(k % 2 ? 'sie' : 'enfw'), L = c.L, cv = L.cv;
    for (let i = 0; i < cv.tan.length; i += 7) { const [x, y] = cv.tan[i]; dLam.push(Math.abs(L.lams(x, y)[0])); const a = alpha(L, x, y); dMap.push(Math.hypot(x - a[0] - cv.tanC[i][0], y - a[1] - cv.tanC[i][1]) / L.thE0); }
  }
  add('7 Critical curves', 'points on the tangential critical curve', '|1 − κ − γ| at the curve points', maxOf(dLam), 1e-8, { n: dLam.length, kind: 'max |λt|' });
  add('7 Critical curves', 'caustic = image of the critical curve', '|β(θ_crit) − caustic point| / θE', maxOf(dMap), 1e-12, { n: dMap.length, kind: 'max |difference|' });
  // round NFW: radial critical curve
  const dR = [];
  for (let k = 0; k < 30; k++) { const c = randomLens('nfw'), L = c.L; if (L.thR > 0) dR.push(Math.abs(1 + L.kbar(L.thR) - 2 * L.kap(L.thR))); }
  add('7 Critical curves', 'NFW radial critical curve', '|1 + κ̄ − 2κ| at the radial critical radius', maxOf(dR), 1e-8, { n: dR.length, kind: 'max |λr|' });
}

// ---------- 8 · Symmetries ----------
{
  const dRef = [], dSwap = [], dRot = [];
  for (let k = 0; k < 30; k++) {
    const kd = k % 2 ? 'sie' : 'enfw', c = randomLens(kd), L = c.L, s = L.thE0;
    const bx = U(-0.5, 0.5) * s * 0.4, by = U(-0.5, 0.5) * s * 0.4;
    const A = P.images(L, bx, by).imgs, B = P.images(L, bx, -by).imgs;   // mirror in the x axis
    for (const a of A) { const m = B.find(b => Math.hypot(b.x - a.x, b.y + a.y) < 1e-6 * s); dRef.push(m ? rel(m.mu, a.mu) : Infinity); }
    const par2 = Object.assign({}, c.par); if (kd === 'sie') par2.eSIS = -par2.eSIS; else par2.eNFW = -par2.eNFW;
    const L2 = P.lens(c.type, par2, c.cs), C2 = P.images(L2, by, bx).imgs;   // flip the sign of e and swap x and y
    for (const a of A) { const m = C2.find(b => Math.hypot(b.x - a.y, b.y - a.x) < 1e-6 * s); dSwap.push(m ? rel(m.mu, a.mu) : Infinity); }
  }
  for (let k = 0; k < 30; k++) {
    const c = randomLens(k % 2 ? 'sis' : 'nfw'), L = c.L, b = U(0.1, 0.9) * L.thE, p1 = U(0, 6.283), p2 = U(0, 6.283);
    const A = P.images(L, b * Math.cos(p1), b * Math.sin(p1)).imgs, B = P.images(L, b * Math.cos(p2), b * Math.sin(p2)).imgs, d = p2 - p1;
    for (const a of A) { const xr = a.x * Math.cos(d) - a.y * Math.sin(d), yr = a.x * Math.sin(d) + a.y * Math.cos(d); const m = B.find(q => Math.hypot(q.x - xr, q.y - yr) < 1e-7 * L.thE); dRot.push(m ? rel(m.mu, a.mu) : Infinity); }
  }
  add('8 Symmetries', 'mirror symmetry', 'source mirrored → images mirrored, same μ (elliptical lenses)', maxOf(dRef), 1e-6, { n: dRef.length });
  add('8 Symmetries', 'sign of the ellipticity', 'e → −e with x ↔ y gives the same images', maxOf(dSwap), 1e-6, { n: dSwap.length });
  add('8 Symmetries', 'rotation (round lenses)', 'source rotated → images rotated, same μ', maxOf(dRot), 1e-8, { n: dRot.length });
}

// ---------- 9 · Limits ----------
{
  const d = [];
  for (const kd of ['point', 'sis']) for (let k = 0; k < 10; k++) {
    const c = randomLens(kd), L = c.L, u = 300;
    const mu = P.images(L, u * L.thE, 0).imgs.reduce((s, i) => s + Math.abs(i.mu), 0);
    const exact = kd === 'point' ? (u * u + 2) / (u * Math.sqrt(u * u + 4)) : 1 + 1 / u;
    d.push(rel(mu, exact));
  }
  add('9 Limits', 'far-away source (300 θE)', 'total μ vs exact far-field value (point: (u²+2)/(u√(u²+4)), isothermal: 1 + 1/u)', maxOf(d), 1e-8, { n: d.length });
  const dn = [];
  for (let k = 0; k < 10; k++) { const c = randomLens('nfw'), L = c.L; if (!(L.thE > 0)) continue; dn.push(Math.abs(P.images(L, 300 * L.thE, 0).imgs.reduce((s, i) => s + Math.abs(i.mu), 0) - 1)); }
  add('9 Limits', 'far-away source, NFW', 'total μ − 1 for a source 300 θE away (should be small)', maxOf(dn), 0.01, { n: dn.length, kind: 'max |difference|' });
  const dz = [];
  for (let k = 0; k < 10; k++) { const zs = U(1, 3), L = P.lens('sis', { sig: 250, eSIS: 0 }, P.cosmo(zs - 1e-4, zs)); dz.push(L.thE); }
  add('9 Limits', 'lens right next to the source', 'θE (″) for z_L = z_S − 10⁻⁴', maxOf(dz), 1e-3, { n: 10, kind: 'max θE (″)' });
}

// ---------- 10 · Sources ----------
{
  const S = P.SER, f = (x, y) => P.sersic(x, y);
  // total light and half light of the Sersic source by numerical integration (polar grid in elliptical radius)
  const tot = (Rmax) => { const n = 4000, a = Math.log(1e-6), b = Math.log(Rmax); let s = 0; for (let i = 0; i < n; i++) { const R = Math.exp(a + (i + 0.5) * (b - a) / n); s += Math.exp(-S.b * (Math.sqrt(Math.sqrt(R / S.Re)) - 1)) * R * R * (b - a) / n; } return 2 * Math.PI * s; };
  add('10 Sources', 'Sérsic n = 4: total light formula', '2π n Re² e^b b^−2n Γ(2n) vs numerical integral', rel(S.Ltot, tot(1e5)), 1e-5);
  add('10 Sources', 'Sérsic n = 4: half of the light inside Re', 'light inside Re / total', Math.abs(tot(S.Re) / tot(1e5) - 0.5), 1e-4, { kind: '|difference|' });
  const src = P.source('elliptical', 0.4), src0 = P.source('elliptical', 0);
  const integ = (fn) => { const n = 3000, h = 120 / n; let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s += fn(-60 + (i + 0.5) * h, -60 + (j + 0.5) * h); return s * h * h; };
  const polar = (fn) => { const nr = 3000, na = 720, a = Math.log(1e-5), b = Math.log(1e4); let s = 0;
    for (let i = 0; i < nr; i++) { const r = Math.exp(a + (i + 0.5) * (b - a) / nr); let t = 0; for (let j = 0; j < na; j++) { const p = 2 * Math.PI * (j + 0.5) / na; t += fn(r * Math.cos(p), r * Math.sin(p)); } s += t * r * r; }
    return s * (b - a) / nr * 2 * Math.PI / na; };
  add('10 Sources', 'ellipticity keeps the total light', 'light of the e = 0.4 galaxy / round galaxy', Math.abs(polar(src.f) / polar(src0.f) - 1), 1e-4, { kind: '|difference|', note: 'polar integral out to 10⁴ kpc' });
  // spiral: the light inside its outline scales with q = cos i (tilted thin disc)
  const sp0 = P.source('spiral', 0), sp = P.source('spiral', 0.5);
  add('10 Sources', 'tilted spiral keeps its surface brightness', 'total light ratio (tilted / face-on) vs q', Math.abs(integ(sp.f) / integ(sp0.f) - 0.5), 3e-3, { kind: '|difference|' });
}

// ---------- 11 · Golden distance ----------
{
  const quoted = { 1: 0.35, 2: 0.51, 3: 0.61, 4: 0.67 }, d = [];
  for (const zs of [1, 2, 3, 4]) {
    let best = 0, zb = 0; for (let z = 0.01; z < zs; z += 0.0005) { const c = P.cosmo(z, zs), v = c.DL * c.DLS / c.DS; if (v > best) { best = v; zb = z; } }
    d.push(Math.abs(zb - quoted[zs])); R.golden = R.golden || {}; R.golden[zs] = zb;
  }
  add('11 Golden distance', 'z_L of the biggest ring', `maximum of D_L D_LS / D_S: ${[1, 2, 3, 4].map(z => R.golden[z].toFixed(3)).join(', ')} vs quoted 0.35, 0.51, 0.61, 0.67`, maxOf(d), 0.006, { kind: 'max |difference| in z' });
  // the expansion factor moves it closer than halfway (in comoving distance)
  const fr = [1, 2, 3, 4].map(zs => P.Dc(R.golden[zs]) / P.Dc(zs));
  add('11 Golden distance', 'closer than halfway', `comoving fraction of the way: ${fr.map(f => f.toFixed(2)).join(', ')}`, Math.max(...fr) < 0.5 ? 0 : 1, 0, { kind: 'failures' });
}

// ---------- 12 · Numbers quoted in the app's texts, demo and slide deck ----------
{
  const T = '12 Numbers in the texts';
  const c = P.cosmo(0.5, 2), Ls = P.lens('sis', { sig: 250, eSIS: 0 }, c);
  add(T, 'θE of the example galaxy (σ = 250 km/s, z 0.5 / 2)', `${Ls.thE.toFixed(3)}″ vs 1.14″ in How and Use the app`, Math.abs(Ls.thE - 1.14), 0.005, { kind: '|difference| (″)' });
  add(T, 'θE in kpc', `${(Ls.thE * Ls.kL).toFixed(2)} kpc vs 7.2 kpc in the app picture`, Math.abs(Ls.thE * Ls.kL - 7.2), 0.05, { kind: '|difference| (kpc)' });
  add(T, 'mass inside θE', `${Ls.Menc.toExponential(2)} M☉ vs 3.3 × 10¹¹`, Math.abs(Ls.Menc / 3.3e11 - 1), 0.02, { kind: '|relative difference|' });
  const im = P.images(Ls, 0.4, 0).imgs;
  add(T, 'μ for β = 0.4″', `${im.map(i => i.mu.toFixed(2)).join(', ')} vs +3.9, −1.9 (picture)`, Math.max(Math.abs(im[0].mu - 3.85), Math.abs(im[1].mu + 1.85)), 0.01, { kind: '|difference|' });
  add(T, 'Σcr for z 0.5 / 2', `${(Ls.Scr / 1e6).toFixed(0)} M☉/pc² vs "about 2000" (Hard text)`, Math.abs(Ls.Scr / 1e6 / 2000 - 1), 0.03, { kind: '|relative difference|' });
  const Le = P.lens('sis', { sig: 250, eSIS: 0.4 }, c), tc = Le.cv.tanC;
  const hx = Math.max(...tc.map(p => Math.abs(p[0]))), hy = Math.max(...tc.map(p => Math.abs(p[1])));
  add(T, 'diamond caustic of the picture (q = 0.6)', `half-widths ${hx.toFixed(3)}″, ${hy.toFixed(3)}″ vs 0.45″, 0.33″`, Math.max(Math.abs(hx - 0.45), Math.abs(hy - 0.33)), 0.005, { kind: '|difference| (″)' });
  const ic = P.images(Le, 0, 1e-9).imgs.map(i => [Math.abs(i.x), Math.abs(i.y), Math.abs(i.mu)]);
  const yy = ic.filter(i => i[1] > i[0]), xx = ic.filter(i => i[0] > i[1]);
  add(T, 'Einstein cross of the picture', `images at ${yy[0][1].toFixed(2)}″ (μ ${yy[0][2].toFixed(1)}) and ${xx[0][0].toFixed(2)}″ (μ ${xx[0][2].toFixed(1)}) vs 1.21″ (3.7), 1.02″ (2.3)`, Math.max(Math.abs(yy[0][1] - 1.21), Math.abs(xx[0][0] - 1.02), Math.abs(yy[0][2] - 3.7) / 10, Math.abs(xx[0][2] - 2.3) / 10), 0.01, { kind: 'max |difference|' });
  const Lp = P.lens('point', { logM: 12 }, c), ip = P.images(Lp, 1, 0).imgs;
  add(T, 'slide deck toy model (10¹² M☉, β = 1″)', `θE ${Lp.thE.toFixed(2)}″, separation ${(ip[0].r + ip[1].r).toFixed(2)}″, flux ratio ${(Math.abs(ip[0].mu / ip[1].mu)).toFixed(2)} vs 1.99″, 4.10″, 2.70`, Math.max(Math.abs(Lp.thE - 1.99), Math.abs(ip[0].r + ip[1].r - 4.10), Math.abs(Math.abs(ip[0].mu / ip[1].mu) - 2.70)), 0.006, { kind: 'max |difference|' });
  const sep = Math.hypot(1.229, -6.048);
  add(T, 'Q0957+561 image separation (demo)', `${sep.toFixed(2)}″ from the CASTLES positions vs "about 6″"`, Math.abs(sep - 6.17), 0.01, { kind: '|difference| (″)' });
  add(T, '1 Mpc in light years', `${(MPC / 9.4607304725808e15 / 1e6).toFixed(3)} million vs "3.26 million"`, Math.abs(MPC / 9.4607304725808e15 / 1e6 - 3.26), 0.005, { kind: '|difference|' });
  add(T, 'a coin seen from 4 km', `2.3 cm coin: ${(0.023 / 4000 * ARC).toFixed(2)}″, 2 cm: ${(0.02 / 4000 * ARC).toFixed(2)}″ vs "about 1″"`, Math.abs(0.02 / 4000 * ARC - 1), 0.2, { kind: '|difference| (″)' });
  // D_Delta_t grows with the lens redshift (Model the lens, Hard text)
  let mono = 0; for (const zs of [1.5, 2.5, 3.5]) { let prev = 0; for (let z = 0.05; z < zs - 0.05; z += 0.01) { const cc = P.cosmo(z, zs), v = (1 + z) * cc.DL * cc.DS / cc.DLS; if (v <= prev) mono++; prev = v; } }
  add(T, 'time delays grow with lens distance', '(1+z_L) D_L D_S / D_LS increases with z_L', mono, 0, { kind: 'violations' });
}

fs.writeFileSync('out/node_results.json', JSON.stringify(R, null, 1));
fs.writeFileSync('out/configs.json', JSON.stringify(configs));
const npass = R.filter(r => r.pass).length;
console.log(`${npass} of ${R.length} checks passed`);
for (const r of R.filter(r => !r.pass)) console.log('FAIL', r.group, '|', r.name, '|', r.what, '|', r.value);
