// exports the app's own numbers for the comparison with astropy, lenstronomy and 50-digit arithmetic
const fs = require('fs'), path = require('path');
const P = require(path.resolve(process.argv[2] || (fs.existsSync('../js/physics.js') ? '../js/physics.js' : '../app3/js/physics.js')));
const out = { H0: P.H0, OM: P.OM, z: [], Dc: [], pairs: [], nfw: { x: [], kap: [], mean: [], Q: [] }, SERb: P.SER.b, SERn: P.SER.n, halos: [], sis: [] };
for (const z of [0.01, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 2.5, 3, 4, 5, 7, 10]) { out.z.push(z); out.Dc.push(P.Dc(z)); }
for (const [zl, zs] of [[0.1, 0.5], [0.2, 1], [0.3, 1.5], [0.5, 2], [0.7, 2.5], [1, 3], [1.5, 4], [0.36, 1.41]]) {
  const c = P.cosmo(zl, zs), L = P.lens('sis', { sig: 250, eSIS: 0 }, c);
  out.pairs.push({ zl, zs, DL: c.DL, DS: c.DS, DLS: c.DLS, Scr: L.Scr, dpa: L.daysPerAs2, thE250: L.thE });
}
// NFW functions: use a halo with ks = 1, ts = 1 through psir: psi = 2 ks ts^2 Q(x)
const L = P.lens('nfw', { logM200: 15, conc: 5, eNFW: 0 }, P.cosmo(0.5, 2));
for (let i = 0; i <= 120; i++) { const x = 10 ** (-4 + 7 * i / 120); out.nfw.x.push(x); out.nfw.kap.push(P.nfwKap(x)); out.nfw.mean.push(P.nfwMean(x)); out.nfw.Q.push(L.psir(x * L.ts) / (2 * L.ks * L.ts * L.ts)); }
for (const [lm, c, zl, zs] of [[13, 7, 0.3, 1.5], [14, 6, 0.4, 2], [14.5, 5, 0.5, 2], [15, 5, 0.5, 2], [15.5, 4, 0.3, 3], [15.7, 4, 0.8, 3.5]]) {
  const Lh = P.lens('nfw', { logM200: lm, conc: c, eNFW: 0 }, P.cosmo(zl, zs));
  out.halos.push({ logM200: lm, c, zl, zs, ts: Lh.ts, ks: Lh.ks, rs: Lh.rs, r200: Lh.r200, thE: Lh.thE, alphaTs: Lh.alpha(Lh.ts, 0, [0, 0])[0] });
}
fs.writeFileSync('out/app_values.json', JSON.stringify(out));
console.log('exported');
