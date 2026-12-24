// ===== Spacetime Spaghetti: physics core (no DOM) =====
// Units: angles in arcsec, lengths in kpc unless named Mpc, masses in solar masses.
const PHYS = (() => {
  const C = 299792.458;            // speed of light, km/s
  const G = 4.30091e-6;            // gravitational constant, kpc (km/s)^2 / Msun
  const ARC = 206264.806;          // arcsec per radian
  const H0 = 67.4, OM = 0.315, OL = 1 - OM;   // Planck 2018 (flat LambdaCDM)
  const DH = C / H0;               // Hubble distance, Mpc
  const C2_4PIG = C * C / (4 * Math.PI * G);  // Msun / kpc

  const Ez = z => { const a = 1 + z; return Math.sqrt(OM * a * a * a + OL); };
  // comoving distance in Mpc (Simpson rule)
  let DCZ = new Map();             // the last distances: every redraw asks for the same few
  function Dc(z) {
    if (z <= 0) return 0;
    const known = DCZ.get(z); if (known !== undefined) return known;
    const n = 512, h = z / n;
    let s = 1 + 1 / Ez(z);
    for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) / Ez(i * h);
    if (DCZ.size > 200) DCZ.clear();
    const D = DH * s * h / 3; DCZ.set(z, D);
    return D;
  }
  // redshift of a comoving distance: Newton steps (dDc/dz = c / H(z)), kept inside a bracket
  function zOf(d) {
    if (d <= 0) return 0;
    let a = 0, b = 20;
    if (Dc(b) < d) return NaN;
    let z = Math.min(10, d / DH);
    for (let i = 0; i < 60; i++) {
      const f = Dc(z) - d; f < 0 ? a = z : b = z;
      let n = z - f * Ez(z) / DH; if (!(n > a && n < b)) n = (a + b) / 2;
      if (Math.abs(n - z) < 1e-13 * (1 + z)) return n;
      z = n;
    }
    return z;
  }
  function cosmo(zl, zs) {
    const DcL = Dc(zl), DcS = Dc(zs);
    return { zl, zs, DcL, DcS, DL: DcL / (1 + zl), DS: DcS / (1 + zs), DLS: (DcS - DcL) / (1 + zs) };
  }

  // ---- NFW helper functions (Bartelmann 1996; Wright & Brainerd 2000) ----
  function nfwF(x) {
    if (Math.abs(x - 1) < 1e-6) return 1 - 2 * (x - 1) / 3;
    if (x < 1) return Math.acosh(1 / x) / Math.sqrt(1 - x * x);
    return Math.acos(1 / x) / Math.sqrt(x * x - 1);
  }
  // mean convergence inside x, divided by kappa_s: 4 g(x)/x^2
  function nfwMean(x) {
    if (x < 1e-3) return 2 * Math.log(2 / x) - 1;
    return 4 * (Math.log(x / 2) + nfwF(x)) / (x * x);
  }
  // local convergence divided by kappa_s
  // lensing potential divided by 2 kappa_s theta_s^2: ln^2(x/2) - arccosh^2(1/x) (x < 1), ln^2(x/2) + arccos^2(1/x) (x > 1)
  function nfwQ(x) {
    if (x < 1e-3) return x * x / 2 * Math.log(2 / x);
    if (Math.abs(x - 1) < 1e-6) return Math.log(0.5) ** 2;
    if (x < 1) return Math.log(x / 2) ** 2 - Math.acosh(1 / x) ** 2;
    return Math.log(x / 2) ** 2 + Math.acos(1 / x) ** 2;
  }
  function nfwKap(x) {
    if (x < 1e-3) return 2 * (Math.log(2 / x) - 1);
    if (Math.abs(x - 1) < 1e-4) return 2 / 3;
    return 2 * (1 - nfwF(x)) / (x * x - 1);
  }

  // ---- lens models (all axisymmetric) ----
  // par: {logM} point; {sig} SIS; {logM200, conc} NFW
  function lens(type, par, cs) {
    const DLk = cs.DL * 1e3, DSk = cs.DS * 1e3, DLSk = cs.DLS * 1e3;
    const Scr = C2_4PIG * DSk / (DLk * DLSk);       // critical surface density, Msun/kpc^2
    const kL = DLk / ARC;                           // kpc per arcsec in the lens plane
    const L = { type, Scr, kL, kS: DSk / ARC };
    if (type === 'point') {
      const M = 10 ** par.logM;
      const tE = Math.sqrt(4 * G * M / (C * C) * DLSk / (DLk * DSk)) * ARC;
      L.thE = tE; L.M = M;
      L.kbar = r => tE * tE / (r * r);
      L.psir = r => tE * tE * Math.log(r);            // lensing potential (arcsec^2)
      L.kap = () => 0;
    } else if (type === 'sis') {
      const tE = 4 * Math.PI * (par.sig / C) ** 2 * DLSk / DSk * ARC;
      L.thE = tE;
      L.kbar = r => tE / r;
      L.psir = r => tE * r;
      L.kap = r => tE / (2 * r);
    } else {
      const M = 10 ** par.logM200, c = par.conc;
      const H = H0 * Ez(cs.zl) / 1000;                 // km/s/kpc
      const rhoc = 3 * H * H / (8 * Math.PI * G);       // Msun/kpc^3
      const r200 = Math.cbrt(3 * M / (4 * Math.PI * 200 * rhoc));
      const rs = r200 / c;
      const dc = 200 / 3 * c ** 3 / (Math.log(1 + c) - c / (1 + c));
      const ks = dc * rhoc * rs / Scr;
      const ts = rs / kL;                               // scale radius in arcsec
      Object.assign(L, { r200, rs, ks, ts, rhoc });
      L.kbar = r => ks * nfwMean(r / ts);
      L.psir = r => 2 * ks * ts * ts * nfwQ(r / ts);
      L.kap = r => ks * nfwKap(r / ts);
      // Einstein radius: mean convergence = 1 (mean convergence falls with radius)
      let lo = Math.log(1e-9 * ts), hi = Math.log(1e3 * ts);
      if (L.kbar(Math.exp(lo)) < 1) L.thE = 0;
      else {
        for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; L.kbar(Math.exp(m)) > 1 ? lo = m : hi = m; }
        L.thE = Math.exp((lo + hi) / 2);
      }
    }
    // projected mass inside the Einstein radius: pi * Scr * (D_L thE)^2 (mean kappa = 1 there)
    L.Menc = L.thE > 0 ? Math.PI * Scr * (kL * L.thE) ** 2 : 0;
    L.detr = r => { const kb = L.kbar(r); return (1 - kb) * (1 + kb - 2 * L.kap(r)); };
    // radial critical curve (NFW only): 1 + kbar - 2 kappa = 0 inside thE
    L.thR = 0; L.betaR = 0;
    if (type === 'nfw' && L.thE > 0) {
      const f = r => 1 + L.kbar(r) - 2 * L.kap(r);
      const N = 2000, a = Math.log(1e-6 * L.thE), b = Math.log(L.thE);
      let rp = Math.exp(a), fp = f(rp);
      for (let i = 1; i <= N; i++) {
        const r = Math.exp(a + (b - a) * i / N), fr = f(r);
        if (fp * fr < 0) {
          let lo = rp, hi = r;
          for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; (f(m) * fp > 0) ? lo = m : hi = m; }
          L.thR = (lo + hi) / 2; L.betaR = L.thR * (L.kbar(L.thR) - 1); break;
        }
        rp = r; fp = fr;
      }
    }
    // ---- 2D description used everywhere: deflection alpha, convergence kappa, second derivatives of the potential ----
    // round lenses: alpha = theta * mean kappa;  psi_ij = kbar delta_ij + 2 (kappa - kbar) x_i x_j / r^2
    L.round = true; L.q = 1;
    let m = {
      psi(x, y) { return L.psir(Math.hypot(x, y)); },
      alpha(x, y, o) { const kb = L.kbar(Math.hypot(x, y)); o[0] = x * kb; o[1] = y * kb; return o; },
      kappa(x, y) { return L.kap(Math.hypot(x, y)); },
      hess(x, y, o) { const r2 = x * x + y * y, r = Math.sqrt(r2), kb = L.kbar(r), d = 2 * (L.kap(r) - kb) / r2;
        o[0] = kb + d * x * x; o[1] = kb + d * y * y; o[2] = d * x * y; return o; }
    };
    const e = type === 'sis' ? (par.eSIS || 0) : type === 'nfw' ? (par.eNFW || 0) : 0;
    if (e !== 0 && L.thE > 0) {
      const q = 1 - Math.abs(e);
      L.round = false; L.q = q; L.e = e;
      if (type === 'sis') {
        // singular isothermal ellipsoid, long axis along x: kappa = thE / (2 sqrt(q x^2 + y^2/q)).
        // Deflection: Kormann, Schneider & Bartelmann (1994); Keeton (2001). Area inside the critical curve stays pi thE^2.
        const tE = L.thE, b = tE / Math.sqrt(q), qp = Math.sqrt(1 - q * q), c = b * q / qp;
        const oo = [0, 0];
        m = {
          // isothermal: the potential is x alpha_x + y alpha_y
          psi(x, y) { this.alpha(x, y, oo); return x * oo[0] + y * oo[1]; },
          alpha(x, y, o) { const pe = Math.sqrt(q * q * x * x + y * y); o[0] = c * Math.atan(qp * x / pe); o[1] = c * Math.atanh(qp * y / pe); return o; },
          kappa(x, y) { return tE / (2 * Math.sqrt(q * x * x + y * y / q)); },
          hess(x, y, o) { const pe = Math.sqrt(q * q * x * x + y * y), f = b * q / (pe * (x * x + y * y));
            o[0] = f * y * y; o[1] = f * x * x; o[2] = -f * x * y; return o; }
        };
      } else {
        // pseudo-elliptical NFW (elliptical potential, Golse & Kneib 2002): psi(x,y) = psi_NFW(r_e), r_e^2 = q x^2 + y^2/q
        m = {
          psi(x, y) { return L.psir(Math.sqrt(q * x * x + y * y / q)); },
          alpha(x, y, o) { const kb = L.kbar(Math.sqrt(q * x * x + y * y / q)); o[0] = kb * q * x; o[1] = kb * y / q; return o; },
          kappa(x, y) { const r2 = q * x * x + y * y / q, r = Math.sqrt(r2), kb = L.kbar(r), k = L.kap(r);
            const G = (q * q * x * x + y * y / (q * q)) / r2; return 0.5 * ((2 * k - kb) * G + kb * (q + 1 / q - G)); },
          hess(x, y, o) { const r2 = q * x * x + y * y / q, r = Math.sqrt(r2), kb = L.kbar(r), f2 = 2 * L.kap(r) - kb;
            const gx = q * x / r, gy = y / (q * r);
            o[0] = f2 * gx * gx + kb * (q - q * q * x * x / r2);
            o[1] = f2 * gy * gy + kb * (1 / q - y * y / (q * q * r2));
            o[2] = f2 * gx * gy - kb * x * y / r2; return o; }
        };
      }
      if (e < 0) {   // long axis along y: swap x and y
        const m0 = m;
        m = {
          psi(x, y) { return m0.psi(y, x); },
          alpha(x, y, o) { m0.alpha(y, x, o); const t = o[0]; o[0] = o[1]; o[1] = t; return o; },
          kappa(x, y) { return m0.kappa(y, x); },
          hess(x, y, o) { m0.hess(y, x, o); const t = o[0]; o[0] = o[1]; o[1] = t; return o; }
        };
      }
    }
    L.alpha = m.alpha; L.kappa = m.kappa; L.hess = m.hess; L.psi = (x, y) => m.psi(x, y);
    // arrival time of the light that passes the lens plane at (x, y): Fermat potential 1/2 |alpha|^2 - psi (arcsec^2),
    // since theta - beta = alpha. Times in days: (1 + z_L) / c * D_L D_S / D_LS (angular-diameter distances) * Fermat potential.
    const AT = [0, 0];
    L.fermat = (x, y) => { L.alpha(x, y, AT); return 0.5 * (AT[0] * AT[0] + AT[1] * AT[1]) - m.psi(x, y); };
    L.daysPerAs2 = (1 + cs.zl) * cs.DL * cs.DS / cs.DLS * 3.0856775814913673e22 / 299792458 / 86400 / (ARC * ARC);
    const H = [0, 0, 0];
    L.det = (x, y) => { L.hess(x, y, H); return (1 - H[0]) * (1 - H[1]) - H[2] * H[2]; };
    L.lams = (x, y, out = [0,0]) => { L.hess(x, y, H); const k = (H[0] + H[1]) / 2, g = Math.hypot((H[0] - H[1]) / 2, H[2]); out[0] = 1-k-g; out[1] = 1-k+g; return out; };
    if (!L.round) { L.thE0 = L.thE; L.cv = curves(L, 4 * L.thE0 / Math.sqrt(L.q)); L.thE = L.cv.thEeff; L.Menc = L.cv.Menc; }
    return L;
  }

  // ---- critical curves and caustics of an elliptical lens, found along 360 rays from the centre ----
  // tangential critical curve: lambda_t = 1 - kappa - gamma = 0; radial: lambda_r = 1 - kappa + gamma = 0
  // Every lens is mirror-symmetric in x and y, so only the rays from 0 to 90 degrees are computed.
  const NRAY = 360, QRAY = NRAY / 4, RC = new Float64Array(NRAY), RS = new Float64Array(NRAY);
  for (let a = 0; a < NRAY; a++) { RC[a] = Math.cos(2 * Math.PI * a / NRAY); RS[a] = Math.sin(2 * Math.PI * a / NRAY); }
  const foldRay = a => { a %= 2 * QRAY; return a > QRAY ? 2 * QRAY - a : a; };     // ray number -> its mirror ray in 0..90 degrees
  function curves(L, rmax) {
    const rtQ = new Float64Array(QRAY + 1), rrQ = new Float64Array(QRAY + 1), o = [0, 0];
    if (L.type === 'sis') {
      // isothermal ellipsoid: gamma = kappa, so the critical curve is the contour kappa = 1/2; there is no radial one
      for (let a = 0; a <= QRAY; a++) rtQ[a] = L.kappa(RC[a], RS[a]) * 2;
    } else {
      // light halos: the curve can reach far beyond 4 Einstein radii, so go out until every ray has left it
      const rmin0 = 1e-5 * rmax;
      for (let k = 0; k < 60; k++) { let inside = false; for (let i = 0; i <= QRAY && !inside; i += 5) inside = L.lams(rmax * RC[i], rmax * RS[i])[0] < 0; if (!inside) break; rmax *= 2; }
      const NR = Math.ceil(250 * Math.log(rmax / rmin0) / Math.log(1e5)), rmin = rmin0, step = Math.pow(rmax / rmin, 1 / NR);
      const pair = [0,0], last = [0,0], tmp = [0,0];
      const lam = (r, a, k) => L.lams(r * RC[a], r * RS[a],tmp)[k];
      const root = (lo, hi, a, k) => { for (let j = 0; j < 48; j++) { const m = Math.sqrt(lo * hi); lam(m, a, k) < 0 ? lo = m : hi = m; } return Math.sqrt(lo * hi); };
      for (let a = 0; a <= QRAY; a++) {
        let rp = rmin, lp = L.lams(rp * RC[a], rp * RS[a],last);
        for (let i = 1, r = rmin * step; i <= NR; i++, r *= step) {
          const l = L.lams(r * RC[a], r * RS[a],pair);
          if (lp[0] < 0 && l[0] >= 0) rtQ[a] = root(rp, r, a, 0);                    // the outermost crossing counts
          if (!rrQ[a] && lp[1] < 0 && l[1] >= 0) rrQ[a] = root(rp, r, a, 1);         // the first one
          rp = r; lp[0] = l[0]; lp[1] = l[1];
        }
      }
    }
    const tan = [], rad = [];
    let closed = true;
    for (let a = 0; a < NRAY; a++) {
      const q = foldRay(a), rt = rtQ[q], rr = rrQ[q];
      if (rt) tan.push([rt * RC[a], rt * RS[a]]); else closed = false;
      if (rr) rad.push([rr * RC[a], rr * RS[a]]);
    }
    const toSrc = pts => pts.map(([x, y]) => { L.alpha(x, y, o); return [x - o[0], y - o[1]]; });
    // area inside the tangential critical curve -> effective Einstein radius; mass inside it: by Gauss's theorem the integral
    // of kappa over the area is half of the flux of alpha through the curve, 1/2 (alpha_x dy - alpha_y dx) added up around it
    const dph = 2 * Math.PI / NRAY;
    let A = 0, K = 0;
    for (let a = 0; a < NRAY; a++) { const rt = rtQ[foldRay(a)]; A += 0.5 * rt * rt * dph; }
    if (L.type === 'sis') K = A;                                                     // mean kappa inside the curve is exactly 1
    else if (closed) for (let a = 0; a < NRAY; a++) {
      const p = k => tan[(a + k + NRAY) % NRAY], d = i => (8 * (p(1)[i] - p(-1)[i]) - (p(2)[i] - p(-2)[i])) / 12;    // 4th-order difference
      L.alpha(tan[a][0], tan[a][1], o); K += 0.5 * (o[0] * d(1) - o[1] * d(0));
    } else K = A;
    const thEeff = Math.sqrt(A / Math.PI);
    // isothermal lens: the centre is mapped onto the "cut", beta = -alpha(direction)
    let cut = [];
    if (L.type === 'sis') for (let a = 0; a <= NRAY; a++) { const k = a % NRAY; L.alpha(RC[k], RS[k], o); cut.push([-o[0], -o[1]]); }
    return { tan, rad, tanC: toSrc(tan), radC: toSrc(rad), cut, thEeff, Menc: L.Scr * K * L.kL * L.kL };
  }

  // ---- images of a point source for any lens: triangles of a grid mapped to the source plane, then Newton steps ----
  // Image finder for elliptical lenses: a square grid of triangles over |x|, |y| <= R, mapped to the source plane;
  // every triangle that contains the source gives a start point for Newton's method.
  // Two extra searches on polar grids (only when needed): an outer ring for halos whose images lie beyond R,
  // and a fine grid around the centre of the isothermal ellipsoid, where its faint inner image sits.
  function newtonImage(L, x, y, bx, by, tol, cap, o, H) {
    for (let it = 0; it < 40; it++) {
      L.alpha(x, y, o); const fx = x - o[0] - bx, fy = y - o[1] - by;
      if (Math.hypot(fx, fy) < tol) return [x, y];
      L.hess(x, y, H); const a11 = 1 - H[0], a22 = 1 - H[1], a12 = -H[2], dt = a11 * a22 - a12 * a12;
      let dx = (a22 * fx - a12 * fy) / dt, dy = (a11 * fy - a12 * fx) / dt;
      const c = typeof cap === 'function' ? cap(x, y) : cap, st = Math.hypot(dx, dy); if (st > c) { dx *= c / st; dy *= c / st; }
      x -= dx; y -= dy;
      if (!isFinite(x) || !isFinite(y)) return null;
    }
    return null;
  }
  // triangle (p, q, s) of a mesh with lens-plane points PX, PY and source-plane points SX, SY: start point if it holds the source
  function triStart(PX, PY, SX, SY, p, q, s, bx, by, cand) {
    const x1 = SX[p], y1 = SY[p], x2 = SX[q], y2 = SY[q], x3 = SX[s], y3 = SY[s];
    const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3); if (!d || !isFinite(d)) return;
    const l1 = ((y2 - y3) * (bx - x3) + (x3 - x2) * (by - y3)) / d, l2 = ((y3 - y1) * (bx - x3) + (x1 - x3) * (by - y3)) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) return;
    cand.push([l1 * PX[p] + l2 * PX[q] + l3 * PX[s], l1 * PY[p] + l2 * PY[q] + l3 * PY[s]]);
  }
  // polar mesh: NR + 1 rings from r0 to r1 (equal steps in log r), NA directions
  function polarStarts(L, bx, by, r0, r1, NR, NA, cand) {
    const n = (NR + 1) * NA, PX = new Float64Array(n), PY = new Float64Array(n), SX = new Float64Array(n), SY = new Float64Array(n), o = [0, 0];
    for (let i = 0; i <= NR; i++) { const r = r0 * Math.pow(r1 / r0, i / NR);
      for (let j = 0; j < NA; j++) { const k = i * NA + j, ph = 2 * Math.PI * j / NA, x = r * Math.cos(ph), y = r * Math.sin(ph);
        PX[k] = x; PY[k] = y; L.alpha(x, y, o); SX[k] = x - o[0]; SY[k] = y - o[1]; } }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
      const a = i * NA + j, b = i * NA + (j + 1) % NA, c = a + NA, d = b + NA;
      triStart(PX, PY, SX, SY, a, b, c, bx, by, cand); triStart(PX, PY, SX, SY, d, c, b, bx, by, cand);
    }
  }
  function inPolygon(poly, x, y) {
    let ins = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }
  // elliptical NFW: beyond this radius there is no image. With rho^2 = q x^2 + y^2/q (r sqrt q <= rho <= r / sqrt q)
  // and kbar falling, |alpha| = kbar(rho) |(q x, y/q)| <= rho kbar(rho) / sqrt q <= r kbar(r sqrt q) / q.
  // An image needs r - |alpha| <= beta.
  function outerLimit(L, b) {
    const q = L.q, sq = Math.sqrt(q), d = r => r * L.kbar(r);            // d: deflection of the round halo
    const amax = r => {                                                    // largest |alpha| on the circle of radius r
      let m = 0; for (let k = 0; k <= 6; k++) m = Math.max(m, d(r * sq * Math.pow(1 / q, k / 6)));
      return Math.min(1.02 * m / sq, r * L.kbar(r * sq) / q);
    };
    let r1 = Math.max(L.thE0, b, 1e-9);                       // r1: from here on kbar(r sqrt q)/q <= 1/2, so r - |alpha| >= r/2
    for (let i = 0; i < 200 && L.kbar(r1 * sq) / q > 0.5; i++) r1 *= 1.5;
    let r = Math.max(r1, 2 * b) * 1.01;
    for (let i = 0; i < 2000 && r > 1e-9; i++) { const rn = r / 1.02; if (rn - amax(rn) <= b) return r * 1.05; r = rn; }
    return 0;
  }
  let GRID = null;
  // a radius (arcsec) that holds every image of a source up to b arcsec from the lens centre
  function reach(L, b) {
    if (L.type === 'point') return (b + Math.sqrt(b * b + 4 * L.thE * L.thE)) / 2;
    if (L.type === 'sis') return b + (L.round ? L.thE : L.cv.cut.reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1])), 0));
    if (!L.round) return Math.max(outerLimit(L, b), L.thE0 / Math.sqrt(L.q));
    let lo = Math.max(L.thE, b), hi = Math.max(2 * lo, 1e-9);                 // round halo: theta (1 - mean kappa) = b
    for (let i = 0; i < 80 && hi * (1 - L.kbar(hi)) < b; i++) hi *= 2;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; m * (1 - L.kbar(m)) < b ? lo = m : hi = m; }
    return hi;
  }
  function imagesGeneral(L, bx, by) {
    const b = Math.hypot(bx, by);
    const R = 1.6 * (L.thE0 / Math.sqrt(L.q) + b) + 1e-9;
    const N = 241, h = 2 * R / N, M = N + 1, o = [0, 0], H = [0, 0, 0];
    if (!GRID) GRID = [0, 1, 2, 3].map(() => new Float64Array(M * M));       // one set of buffers, used again for every search
    const [PX, PY, SX, SY] = GRID;
    // Both elliptical models are reflection symmetric in each coordinate.
    // N is odd. The even-sized node grid contains no singular central node.
    for (let j = 0; j < M/2; j++) for (let i = 0; i < M/2; i++) {
      const k = j*M+i, right = j*M+N-i, down = (N-j)*M+i, opposite = (N-j)*M+N-i;
      const x = -R+i*h, y = -R+j*h;
      L.alpha(x,y,o);
      PX[k] = PX[down] = x; PX[right] = PX[opposite] = -x;
      PY[k] = PY[right] = y; PY[down] = PY[opposite] = -y;
      SX[k] = SX[down] = x-o[0]; SX[right] = SX[opposite] = -SX[k];
      SY[k] = SY[right] = y-o[1]; SY[down] = SY[opposite] = -SY[k];
    }
    const cand = [];
    // A mapped cell can contain the source only if it spans its x coordinate.
    // Pad the interval more than the barycentric tolerance in triStart.
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j*M+i, c = a+M;
      const lo = Math.min(SX[a],SX[a+1],SX[c],SX[c+1]), hi = Math.max(SX[a],SX[a+1],SX[c],SX[c+1]);
      const pad = 1e-8*(R+hi-lo);
      if (bx < lo-pad || bx > hi+pad) continue;
      triStart(PX,PY,SX,SY,a,a+1,c,bx,by,cand);
      triStart(PX,PY,SX,SY,c+1,c,a+1,bx,by,cand);
    }
    const nGrid = cand.length, NA = 240, dph = 2 * Math.PI / NA;
    // outer ring (elliptical NFW): images beyond the square
    if (L.type === 'nfw') {
      const Rout = outerLimit(L, b);
      if (Rout > R) { const r0 = 0.9 * R; polarStarts(L, bx, by, r0, Rout, Math.max(8, Math.ceil(Math.log(Rout / r0) / dph)), NA, cand); }
    }
    // centre of the isothermal ellipsoid: the faint inner image exists only for a source inside the cut
    if (L.type === 'sis' && L.cv && L.cv.cut.length && inPolygon(L.cv.cut, bx, by)) {
      const r0 = 1e-3 * L.thE0, r1 = 0.25 * L.thE0, NAc = 96;
      polarStarts(L, bx, by, r0, r1, Math.ceil(Math.log(r1 / r0) / (2 * Math.PI / NAc)), NAc, cand);
      // extremely close to the cut the image is extremely close to the centre (theta -> 0, so beta = -alpha(direction) + theta):
      // start on the ray whose cut point lies in the direction of the source
      let kb = 0, best = -2; for (let k = 0; k < L.cv.cut.length; k++) { const c = L.cv.cut[k], v = (c[0] * bx + c[1] * by) / (Math.hypot(c[0], c[1]) * b || 1); if (v > best) { best = v; kb = k; } }
      const ph = 2 * Math.PI * kb / NRAY, rc = Math.max(1e-9 * L.thE0, Math.hypot(L.cv.cut[kb][0], L.cv.cut[kb][1]) - b); cand.push([rc * Math.cos(ph), rc * Math.sin(ph)]);
    }
    const imgs = [];
    for (let k = 0; k < cand.length; k++) {
      // Newton steps are limited to the size of the cell the start point came from
      const cap = k < nGrid ? h : (x, y) => Math.max(1.5 * dph * Math.hypot(x, y), 1e-6 * L.thE0);
      const r = newtonImage(L, cand[k][0], cand[k][1], bx, by, 1e-10 * R, cap, o, H);
      if (!r) continue; const [x, y] = r;
      if (imgs.some(im => Math.hypot(im.x - x, im.y - y) < 1e-5 * R)) continue;
      imgs.push({ x, y, r: Math.hypot(x, y), mu: 1 / L.det(x, y) });
    }
    imgs.sort((p, q) => Math.abs(q.mu) - Math.abs(p.mu));
    return { ring: false, imgs };
  }
  function images(L, bx, by) { return L.round ? pointImages(L, bx, by) : imagesGeneral(L, bx, by); }

  // ---- images of a point source at (bx, by) arcsec: solve 1D lens equation along the source direction ----
  function pointImages(L, bx, by) {
    const b = Math.hypot(bx, by);
    if (L.thE > 0 && b < 1e-6 * L.thE) return { ring: true, imgs: [] };
    // a halo too light for an Einstein ring, source exactly behind it: one image, straight ahead
    if (!(L.thE > 0) && b < 1e-6 * (L.ts || 1)) return { ring: false, imgs: [{ x: 0, y: 0, r: 0, mu: 1 / L.detr(1e-6 * (L.ts || 1)) }] };
    const ux = b > 0 ? bx / b : 1, uy = b > 0 ? by / b : 0;
    const E = L.thE, roots = [];
    if (L.type === 'point') {
      // Use the product of the roots to avoid cancellation for distant sources.
      const outer = (b + Math.hypot(b, 2 * E)) / 2;
      roots.push(outer, -E * E / outer);
    } else if (L.type === 'sis') {
      roots.push(b + E);
      if (b < E) roots.push(b - E);
    } else {
      // The radial critical circle splits the negative branch into two
      // monotone intervals. A fixed grid can skip both roots near a fold.
      const solve = (lo, hi, target, increasing) => {
        for (let k = 0; k < 100; ++k) {
          const r = (lo + hi) / 2;
          if (r === lo || r === hi) break;
          if ((r * (1 - L.kbar(r)) < target) === increasing) lo = r;
          else hi = r;
        }
        return (lo + hi) / 2;
      };
      let hi = 3 * (E + b);
      while (hi * (1 - L.kbar(hi)) < b) hi *= 2;
      roots.push(solve(E, hi, b, true));
      if (b < L.betaR) {
        roots.push(-solve(0, L.thR, -b, false), -solve(L.thR, E, -b, true));
      } else if (b === L.betaR && L.thR > 0) roots.push(-L.thR);
    }
    const imgs = roots.map(t => {
      const r = Math.abs(t);
      return { x: t * ux, y: t * uy, r, mu: 1 / L.detr(r) };
    }).sort((p, q) => Math.abs(q.mu) - Math.abs(p.mu));
    return { ring: false, imgs };
  }

  // ---- sources: surface brightness in kpc coordinates relative to the source centre ----
  // Elliptical: Sersic n = 4 (de Vaucouleurs), R_e = 4 kpc, axis ratio 0.75
  const SER = { n: 4, Re: 4, q: 0.75, pa: 35 * Math.PI / 180 };
  SER.b = (n => 2 * n - 1 / 3 + 4 / (405 * n) + 46 / (25515 * n * n) + 131 / (1148175 * n ** 3) - 2194697 / (30690717750 * n ** 4))(SER.n);
  const cpa = Math.cos(SER.pa), spa = Math.sin(SER.pa);
  function sersic(u, v) {
    const x = u * cpa + v * spa, y = -u * spa + v * cpa;
    const R = Math.sqrt(SER.q * x * x + y * y / SER.q) / SER.Re;
    return Math.exp(-SER.b * (Math.sqrt(Math.sqrt(R)) - 1));      // I/I_e, n = 4
  }
  // total light (units of I_e kpc^2): Re^2 2 pi n e^b b^(-2n) Gamma(2n); Gamma(8) = 5040
  SER.Ltot = SER.Re ** 2 * 2 * Math.PI * SER.n * Math.exp(SER.b) * SER.b ** (-2 * SER.n) * 5040;

  // Milky-Way-like spiral seen face-on:
  // exponential disc R_d = 2.6 kpc (Bland-Hawthorn & Gerhard 2016), long bar half-length 5.0 kpc (same review),
  // 4 logarithmic arms, pitch angle 13.1 deg (Vallee 2015), arms start at R = 2.2 kpc (Vallee 2017).
  const MW = { Rd: 2.6, Rcut: 15, pitch: 13.1 * Math.PI / 180, R0: 2.2, Lbar: 5.0, qbar: 0.35, bang: 25 * Math.PI / 180 };
  const tanp = Math.tan(MW.pitch), cb = Math.cos(MW.bang), sb = Math.sin(MW.bang);
  function spiral(u, v) {
    const R = Math.sqrt(u*u + v*v);
    const disc = Math.exp(-R / MW.Rd) / (1 + Math.exp((R - MW.Rcut) / 0.8));
    let arm = 0;
    if (R > MW.R0) {
      const ph = Math.atan2(v, u);
      const s = Math.cos(4 * (ph - Math.log(R / MW.R0) / tanp));
      const z = 0.5 + 0.5 * s, w3 = z*z*z, w = w3 * w3;
      const ramp = Math.min(1, (R - MW.R0) / 2);
      arm = 2.5 * w * ramp * ramp;
    }
    const xb = u * cb + v * sb, yb = -u * sb + v * cb;
    const m2 = (xb / MW.Lbar) ** 2 + (yb / (MW.Lbar * MW.qbar)) ** 2;
    const bar = m2 < 1 ? 0.9 * (1 - m2) ** 2 : 0;
    return disc * (1 + arm) + bar;
  }
  // smooth version (disc + bar, no arms): used only to outline where an image is,
  // so that the arms do not cut one image into pieces
  function spiralSmooth(u, v) {
    const R = Math.sqrt(u*u + v*v);
    const xb = u * cb + v * sb, yb = -u * sb + v * cb;
    const m2 = (xb / MW.Lbar) ** 2 + (yb / (MW.Lbar * MW.qbar)) ** 2;
    return Math.exp(-R / MW.Rd) / (1 + Math.exp((R - MW.Rcut) / 0.8)) + (m2 < 1 ? 0.9 * (1 - m2) ** 2 : 0);
  }
  // half-light contours, found on a grid once
  (function () {
    const n = 600, h = 36 / n, N = n * n; const full = new Float64Array(N), sm = new Float64Array(N); let tot = 0, tsm = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = -18 + (i + 0.5) * h, v = -18 + (j + 0.5) * h;
      full[j * n + i] = spiral(u, v); sm[j * n + i] = spiralSmooth(u, v); tot += full[j * n + i]; tsm += sm[j * n + i];
    }
    const half = (arr, T) => { const s = Array.from(arr).sort((a, b) => b - a); let c = 0; for (const v of s) { c += v; if (c >= T / 2) return v; } return s[0]; };
    MW.t = half(full, tot); MW.tm = half(sm, tsm);
    let above = 0; for (let k = 0; k < N; k++) if (sm[k] > MW.tm) above += full[k];
    MW.Ltot = tot * h * h; MW.Liso = above * h * h;
  })();

  // f: brightness; t: brightness scale for the colours; m, tm: outline that defines an image; Liso: light inside it; R: size for the view
  // e > 0: long axis along x, e < 0: along y, axis ratio q = 1 - |e|
  // in(u, v): brightness if the point lies inside the outline, otherwise 0 (one pass instead of m and f)
  // draw(u, v): brightness for the pictures, 0 where the galaxy is too faint to be drawn at all (below DARK times the scale t)
  // q2(u, v): squared elliptical radius of the elliptical galaxy, in units of its half-light radius; Ro: radius that holds the outline
  const DARK = 0.0052;
  const MWI = {};
  MWI.R2 = (() => { let R = 40; while (R > 5 && 3.5 * Math.exp(-R / MW.Rd) / (1 + Math.exp((R - MW.Rcut) / 0.8)) < DARK * MW.t) R -= 0.05; return (R + 0.05) ** 2; })();
  MWI.O2 = (() => { let R = 15; const peak = R => { let m = 0; for (let k = 0; k < 720; k++) m = Math.max(m, spiralSmooth(R * Math.cos(k * Math.PI / 360), R * Math.sin(k * Math.PI / 360))); return m; };
    while (peak(R) < MW.tm) R -= 0.05; return (R + 0.1) ** 2; })();          // the outline lies inside this radius
  function source(type, e = 0, re = SER.Re) {
    if (type === 'point') return { f: null, t: 0, Liso: 0, R: 0, Ro: 0 };
    const q = 1 - Math.abs(e), sw = e < 0;
    if (type === 'elliptical') {
      // Sersic n = 4 with elliptical isophotes of fixed area: R^2 = q x^2 + y^2/q (total light does not change)
      const f = (u, v) => { const x = sw ? v : u, y = sw ? u : v, R = Math.sqrt(q * x * x + y * y / q) / re;
        return Math.exp(-SER.b * (Math.sqrt(Math.sqrt(R)) - 1)); };
      // the outline of the elliptical galaxy is the ellipse R = 1
      const re2 = re * re, inn = (u, v) => { const x = sw ? v : u, y = sw ? u : v, w = (q * x * x + y * y / q) / re2;
        return w < 1 ? Math.exp(-SER.b * (Math.sqrt(Math.sqrt(Math.sqrt(w))) - 1)) : 0; };
      return { f, in: inn, q2: (u, v) => { const x = sw ? v : u, y = sw ? u : v; return (q * x * x + y * y / q) / re2; }, t: 1, m: f, tm: 1, Liso: SER.Ltot / 2 * (re / SER.Re) ** 2, R: 2 * re / Math.sqrt(q), Ro: re / Math.sqrt(q), q };
    }
    // spiral: a thin disc tilted by angle i is shortened by q = cos i across the tilt axis; light inside the outline scales with q
    const map = (u, v) => sw ? [u / q, v] : [u, v / q];
    const f = (u, v) => { const [a, b] = map(u, v); return spiral(a, b); };
    const m = (u, v) => { const [a, b] = map(u, v); return spiralSmooth(a, b); };
    const inn = (u, v) => { const a = sw ? u / q : u, b = sw ? v : v / q; return a * a + b * b < MWI.O2 && spiralSmooth(a, b) > MW.tm ? spiral(a, b) : 0; };
    const fd = (u, v) => { const a = sw ? u / q : u, b = sw ? v : v / q; return a * a + b * b < MWI.R2 ? spiral(a, b) : 0; };
    return { f, in: inn, draw: fd, t: MW.t, m, tm: MW.tm, Liso: MW.Liso * q, R: 14, Ro: Math.sqrt(MWI.O2), q };
  }
  const SOURCES = { point: source('point'), elliptical: source('elliptical', 0.25), spiral: source('spiral') };

  return { C, G, ARC, H0, OM, Dc, zOf, cosmo, lens, pointImages, imagesGeneral, images, reach, source, SOURCES, SER, MW, nfwMean, nfwKap, sersic };
})();
if (typeof module !== 'undefined') module.exports = PHYS;
