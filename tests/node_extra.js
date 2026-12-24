// Spacetime Spaghetti — test suite, part 1b (Node): exact theorems over the whole slider ranges.
// Run: node node_extra.js [path/to/physics.js]     Output: out/node_extra.json, out/random_lenses.json
const fs = require('fs'), path = require('path');
const P = require(path.resolve(process.argv[2] || '../js/physics.js'));
const R = []; let s = 12345; const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, U = (a, b) => a + (b - a) * rand();
const add = (group, name, what, value, tol, n, kind = 'count of failures', note = '') => R.push({ group, name, what, value, tol, pass: isFinite(value) && Math.abs(value) <= tol, n, kind, note });
const rel = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
const inPoly = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
const make = type => { const zl = U(0.05, 3), zs = U(zl + 0.05, Math.min(10, zl + 5)), round = rand() < 0.25;
  const par = { logM: U(0, 16), sig: U(30, 1500), logM200: U(11, 15.7), conc: U(2, 15), eSIS: round ? 0 : U(-0.6, 0.6), eNFW: round ? 0 : U(-0.25, 0.25) };
  const cs = P.cosmo(zl, zs); return { par, cs, zl, zs, L: P.lens(type, par, cs) }; };
const NAMES = { point: 'point mass', sis: 'isothermal', nfw: 'NFW' };
{ const G = 'J Whole slider range: image counts (parity theorem)';
  const want = { point: 'Σ = 0', sis: 'Σ = 0 inside the cut, 1 outside', nfw: 'Σ = 1' };
  for (const type of ['point', 'sis', 'nfw']) { let bad = 0, res = 0, n = 0, out = 0;
    for (let k = 0; k < 3000; k++) { const { L } = make(type); if (!(L.thE > 1e-12)) continue; n++;
      const b = U(0.02, 1.6) * L.thE * (type === 'nfw' ? 0.6 : 1), a = U(0, 2 * Math.PI), bx = b * Math.cos(a), by = b * Math.sin(a), im = P.images(L, bx, by).imgs, o = [0, 0];
      for (const i of im) { L.alpha(i.x, i.y, o); res = Math.max(res, Math.hypot(i.x - o[0] - bx, i.y - o[1] - by) / L.thE); }
      const sum = im.reduce((q, i) => q + Math.sign(i.mu), 0);
      if (sum !== (type === 'nfw' ? 1 : type === 'point' ? 0 : L.round ? (b < L.thE ? 0 : 1) : inPoly(L.cv.cut, bx, by) ? 0 : 1)) bad++;
      if (P.reach && im.some(i => i.r > P.reach(L, b) * (1 + 1e-9))) out++;
    }
    add(G, NAMES[type] + ': sum of the parities', 'positive minus negative images; exact: ' + want[type] + '. A missed or an invented image breaks it', bad, 0, n);
    add(G, NAMES[type] + ': lens equation solved', '|θ − α(θ) − β| / θE', res, 1e-8, n, 'max |difference| / θE');
    if (P.reach) add(G, NAMES[type] + ': search radius holds every image', 'images outside the radius that the galaxy analysis and the picture window rely on', out, 0, n);
  } }
{ const G = 'K Whole slider range: critical curves and masses'; let gaps = 0, n = 0, lam = 0, after = 0, sym = 0, dM = [], nI = 0;
  for (let k = 0; k < 400; k++) { const c = make('nfw'), L = c.L; if (L.round || !L.cv) continue; n++;
    if (L.cv.tan.length !== 360) gaps++;
    for (const [x, y] of L.cv.tan) lam = Math.max(lam, Math.abs(L.lams(x, y)[0]));
    let beyond = false; for (let a = 0; a < 360 && !beyond; a += 15) { const u = Math.cos(a * Math.PI / 180), v = Math.sin(a * Math.PI / 180), p = L.cv.tan.length === 360 ? Math.hypot(...L.cv.tan[a]) : 4 * L.thE0 / Math.sqrt(L.q);
      for (let r = p * 1.001; r < p * 1e4; r *= 1.1) if (L.lams(r * u, r * v)[0] < 0) { beyond = true; break; } }
    if (beyond) after++;
    if (nI < 60) { nI++; let K = 0; const NI = 3000, dl = 26 / NI, m = L.cv.tan.length;                    // 2-D integral of kappa on a log-polar grid
      for (let i = 0; i < 360 && m === 360; i++) { const rt = Math.hypot(...L.cv.tan[i]), u = Math.cos(i * Math.PI / 180), v = Math.sin(i * Math.PI / 180); for (let j = 0; j < NI; j++) { const r = rt * Math.exp(-26 + (j + 0.5) * dl); K += L.kappa(r * u, r * v) * r * r * dl * Math.PI / 180; } }
      dM.push(m === 360 ? rel(L.cv.Menc, K * L.Scr * L.kL ** 2) : 1); }
  }
  add(G, 'elliptical NFW: critical curve closed', 'lenses whose curve misses some of its 360 directions (M200 = 10¹¹–10^15.7 M☉)', gaps, 0, n);
  add(G, 'elliptical NFW: no critical point farther out', '1 − κ − γ stays positive outside the curve, out to 10⁴ times its radius', after, 0, n);
  add(G, 'elliptical NFW: 1 − κ − γ = 0 on the curve', 'at every curve point', lam, 1e-8, n, 'max |λt|');
  add(G, 'elliptical NFW: mass inside the critical curve', 'app vs a separate 2-D integral of κ', Math.max(...dM), 1e-3, dM.length, 'max |relative difference|'); }
{ const G = 'L Special cases'; let bad = 0, n = 0, cont = [];
  for (let k = 0; k < 200; k++) { const cs = P.cosmo(U(0.1, 1.5), U(2, 5)), L = P.lens('nfw', { logM200: U(11, 11.6), conc: U(2, 6), eNFW: 0 }, cs); if (L.thE > 0) continue; n++;
    const r = P.images(L, 0, 0); if (r.ring || r.imgs.length !== 1 || !(r.imgs[0].mu >= 1) || !isFinite(r.imgs[0].mu)) bad++; }
  add(G, 'halo too light for a ring, source exactly behind it', 'exactly one image with a finite μ ≥ 1', bad, 0, n);
  const d = []; for (let k = 0; k < 300; k++) { const z = U(0.001, 10); d.push(Math.abs(P.zOf(P.Dc(z)) - z)); }
  add(G, 'typed distance → redshift', 'z(D(z)) − z at 300 random redshifts', Math.max(...d), 1e-9, 300, 'max |difference|');
  if (P.SOURCES.spiral.in) for (const type of ['elliptical', 'spiral']) { let b = 0, m = 0;
    for (const e of [-0.5, 0, 0.3]) { const S = P.source(type, e); for (let i = 0; i < 30000; i++) { const u = U(-20, 20), v = U(-20, 20), o = S.m(u, v) > S.tm ? S.f(u, v) : 0, q = S.in(u, v); m++; if ((o === 0) !== (q === 0) || Math.abs(o - q) > 1e-12 * o) b++; } }
    add(G, type + ' galaxy: fast outline test', 'the one-pass brightness-inside-the-outline function vs the plain definition', b, 0, m); } }
{ const out = []; for (const type of ['point', 'sis', 'nfw']) for (let k = 0; k < 60; k++) { const { L, par, cs } = make(type); if (!(L.thE > 1e-9)) { k--; continue; }
    const p = [0, 0, 0, 0].map(() => U(-2, 2) * L.thE), o = [0, 0], h = [0, 0, 0]; L.alpha(p[0], p[1], o); L.hess(p[0], p[1], h);
    out.push({ t: type, par, cs, thE: L.thE, thE0: L.thE0 || L.thE, Scr: L.Scr, x: p[0], y: p[1], x2: p[2], y2: p[3], a: o.slice(), h: h.slice(), dpsi: L.psi(p[0], p[1]) - L.psi(p[2], p[3]), d: L.daysPerAs2, ks: L.ks, ts: L.ts, r200: L.r200, round: L.round }); }
  fs.writeFileSync('out/random_lenses.json', JSON.stringify(out)); }
fs.writeFileSync('out/node_extra.json', JSON.stringify(R, null, 1));
console.log(R.filter(r => r.pass).length, 'of', R.length, 'checks passed'); for (const r of R) if (!r.pass) console.log('FAIL', r.group, '|', r.name, '|', r.value);
