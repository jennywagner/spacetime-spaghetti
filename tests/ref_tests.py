"""Spacetime Spaghetti — physics test suite, part 2 (Python): comparison with independent codes.
astropy (cosmological distances), lenstronomy (lens models, images, magnifications, time delays),
mpmath (NFW functions to 50 digits), scipy (Sersic constant). Reads out/configs.json and out/app_values.json
written by node_tests.js and export_values.js; writes out/py_results.json."""
import json, math, warnings
import numpy as np
warnings.filterwarnings('ignore')
from astropy.cosmology import FlatLambdaCDM, Planck18
import astropy.units as u
import mpmath as mp
from scipy.special import gammaincinv
from lenstronomy.Cosmo.lens_cosmo import LensCosmo
from lenstronomy.LensModel.lens_model import LensModel
from lenstronomy.LensModel.Solver.lens_equation_solver import LensEquationSolver

V = json.load(open('out/app_values.json')); CFG = json.load(open('out/configs.json'))
R = []
def add(group, name, what, value, tol, n=1, kind='max |relative difference|', note='', passed=None):
    ok = bool(np.isfinite(value) and abs(value) <= tol) if passed is None else bool(passed)
    R.append(dict(group=group, name=name, what=what, value=float(value), tol=tol, pass_=ok, n=n, kind=kind, note=note))
rel = lambda a, b: abs(a - b) / max(abs(b), 1e-300)
cosmo = FlatLambdaCDM(H0=V['H0'], Om0=V['OM'], Tcmb0=0)      # the same flat LCDM as the app, no radiation
MPC_M, C_SI, ARC = 3.0856775814913673e22, 299792458.0, 180 * 3600 / math.pi

# ---- A · distances vs astropy ----
G = 'A Distances vs astropy'
d = [rel(a, cosmo.comoving_distance(z).value) for z, a in zip(V['z'], V['Dc'])]
add(G, 'comoving distance', 'app vs astropy FlatLambdaCDM(67.4, 0.315), z = 0.01…10', max(d), 1e-7, len(d))
dl = []
for p in V['pairs']:
    dl += [rel(p['DL'], cosmo.angular_diameter_distance(p['zl']).value), rel(p['DS'], cosmo.angular_diameter_distance(p['zs']).value),
           rel(p['DLS'], cosmo.angular_diameter_distance_z1z2(p['zl'], p['zs']).value)]
add(G, 'angular-diameter distances D_L, D_S, D_LS', 'app vs astropy', max(dl), 1e-7, len(dl))
pl = [rel(a, Planck18.comoving_distance(z).value) for z, a in zip(V['z'], V['Dc'])]
add(G, 'effect of radiation and neutrinos (information)', 'app (flat ΛCDM, matter + Λ only) vs astropy Planck18 (with radiation, massive neutrinos)', max(pl), 0.01, len(pl),
    note='the app leaves out radiation and neutrinos; this changes distances by this much')

# ---- B · lensing distances and constants vs lenstronomy ----
G = 'B Lensing scales vs lenstronomy'
s_cr, ddt, tE = [], [], []
for p in V['pairs']:
    lc = LensCosmo(p['zl'], p['zs'], cosmo=cosmo)
    s_cr.append(rel(p['Scr'], lc.sigma_crit / 1e6))                 # Msun/Mpc^2 -> Msun/kpc^2
    ddt.append(rel(p['dpa'], lc.ddt * MPC_M / C_SI / 86400 / ARC ** 2))
    tE.append(rel(p['thE250'], lc.sis_sigma_v2theta_E(250.0)))
import astropy.constants as const
fp_s = []
for p in V['pairs']:
    DL = cosmo.angular_diameter_distance(p['zl']).to(u.kpc).value; DS = cosmo.angular_diameter_distance(p['zs']).to(u.kpc).value; DLS = cosmo.angular_diameter_distance(p['zl'], p['zs']).to(u.kpc).value
    fp_s.append(rel(p['Scr'], (const.c ** 2 / (4 * math.pi * const.G)).to(u.Msun / u.kpc).value * DS / (DL * DLS)))
add(G, 'critical surface density Σcr', 'app vs c² D_S / (4πG D_L D_LS) with astropy constants', max(fp_s), 1e-5, len(fp_s))
add(G, 'lenstronomy\'s Σcr (information)', 'app vs lenstronomy LensCosmo.sigma_crit', max(s_cr), 1e-3, len(s_cr), note='lenstronomy uses slightly older values of G and M☉ (2.8 × 10⁻⁴)')
add(G, 'time-delay distance D_Δt', 'days per arcsec² of Fermat potential: app vs lenstronomy LensCosmo.ddt', max(ddt), 1e-7, len(ddt))
add(G, 'isothermal Einstein radius from σ', 'app vs lenstronomy sis_sigma_v2theta_E (σ = 250 km/s)', max(tE), 1e-6, len(tE))
rs, ars = [], []
for h in V['halos']:
    lc = LensCosmo(h['zl'], h['zs'], cosmo=cosmo)
    Rs, aRs = lc.nfw_physical2angle(10 ** h['logM200'], h['c'])
    rs.append(rel(h['ts'], Rs)); ars.append(rel(h['alphaTs'], aRs))
add(G, 'NFW scale radius in arcsec', 'app θs vs lenstronomy nfw_physical2angle (M200 relative to 200 ρcrit(z_L))', max(rs), 2e-5, len(rs))
# NFW halo from M200 and c, computed from first principles (astropy critical density and constants)
import astropy.constants as const
fp_t, fp_a, fp_r = [], [], []
for h in V['halos']:
    M, c, zl, zs = 10 ** h['logM200'], h['c'], h['zl'], h['zs']
    rhoc = cosmo.critical_density(zl).to(u.Msun / u.kpc ** 3).value
    r200 = (3 * M / (4 * math.pi * 200 * rhoc)) ** (1 / 3); rs_ = r200 / c; dc = 200 / 3 * c ** 3 / (math.log(1 + c) - c / (1 + c))
    DL = cosmo.angular_diameter_distance(zl).to(u.kpc).value; DS = cosmo.angular_diameter_distance(zs).to(u.kpc).value; DLS = cosmo.angular_diameter_distance(zl, zs).to(u.kpc).value
    Scr = (const.c ** 2 / (4 * math.pi * const.G)).to(u.Msun / u.kpc).value * DS / (DL * DLS)
    ks = dc * rhoc * rs_ / Scr; ts = rs_ / DL * ARC; aTs = 4 * ks * ts * (math.log(0.5) + 1)
    fp_t.append(rel(h['ts'], ts)); fp_a.append(rel(h['alphaTs'], aTs)); fp_r.append(rel(h['r200'], r200))
add(G, 'NFW halo from M200 and c: r200, θs', 'app vs first-principles calculation (astropy ρcrit(z_L), G, c, M☉)', max(fp_t + fp_r), 1e-5, len(fp_t) * 2)
add(G, 'NFW halo from M200 and c: deflection at θs', 'app vs first-principles calculation', max(fp_a), 1e-5, len(fp_a))
add(G, 'lenstronomy\'s own conversion (information)', 'lenstronomy alpha_Rs vs the same first-principles value', max(rel(a * 0 + b, b) for a, b in [(0, 0)]) if False else max(rel(LensCosmo(h['zl'], h['zs'], cosmo=cosmo).nfw_physical2angle(10 ** h['logM200'], h['c'])[1], h['alphaTs']) for h in V['halos']), 1e-3, len(V['halos']),
    note='lenstronomy uses slightly older values of G and M☉ in this conversion; the NFW comparisons below therefore use the app\'s angular parameters')

# ---- C · NFW functions to 50 digits ----
G = 'C NFW functions vs 50-digit arithmetic'
mp.mp.dps = 50
def F(x): x = mp.mpf(x); return mp.acosh(1 / x) / mp.sqrt(1 - x * x) if x < 1 else (mp.acos(1 / x) / mp.sqrt(x * x - 1) if x > 1 else mp.mpf(1))
def kap(x): x = mp.mpf(x); return mp.mpf(2) / 3 if x == 1 else 2 * (1 - F(x)) / (x * x - 1)
def mean(x): x = mp.mpf(x); return 4 * (mp.log(x / 2) + F(x)) / (x * x)
def Q(x): x = mp.mpf(x); return mp.log(x / 2) ** 2 - mp.acosh(1 / x) ** 2 if x < 1 else mp.log(x / 2) ** 2 + mp.acos(1 / x) ** 2
dk, dm, dq, xs = [], [], [], V['nfw']['x']
for x, a, b, c in zip(xs, V['nfw']['kap'], V['nfw']['mean'], V['nfw']['Q']):
    dk.append(float(abs(a - kap(x)) / abs(kap(x)))); dm.append(float(abs(b - mean(x)) / abs(mean(x)))); dq.append(float(abs(c - Q(x)) / abs(Q(x))))
iw = int(np.argmax(dk)); im_ = int(np.argmax(dm)); iq = int(np.argmax(dq))
add(G, 'convergence κ/κs', f'x = 10⁻⁴…10³ (worst at x = {xs[iw]:.2g})', max(dk), 1e-5, len(xs), note='the app switches to a short series below x = 0.001')
add(G, 'mean convergence κ̄/κs', f'(worst at x = {xs[im_]:.2g})', max(dm), 1e-5, len(xs))
add(G, 'lensing potential', f'(worst at x = {xs[iq]:.2g})', max(dq), 1e-5, len(xs))
# the potential formula itself: dQ/dx = x kbar / 2 (so that alpha = grad psi)
dd = [float(abs(mp.diff(Q, x) - x * mean(x) / 2) / abs(x * mean(x) / 2)) for x in [1e-3, 0.01, 0.1, 0.5, 0.9, 1.1, 2, 10, 100]]
add(G, 'potential formula is right', 'dQ/dx = x κ̄/2 (exact, 50 digits)', max(dd), 1e-30, len(dd))

# ---- D · Sersic constant ----
G = 'D Sources'
b_exact = float(gammaincinv(2 * V['SERn'], 0.5))
add(G, 'Sérsic n = 4 constant b', f'app series {V["SERb"]:.10f} vs exact root of γ(8, b) = Γ(8)/2: {b_exact:.10f}', rel(V['SERb'], b_exact), 1e-6)

# ---- E · lens models, images, magnifications, time delays vs lenstronomy ----
def lt_model(c):
    """the same lens in lenstronomy; NFW halos and isothermal Einstein radii converted from physical units by lenstronomy itself"""
    lc = LensCosmo(c['zl'], c['zs'], cosmo=cosmo); k = c['kind']; p = c['par']
    if k == 'point': return LensModel(['POINT_MASS']), [dict(theta_E=c['thE'])], lc
    if k == 'sis': return LensModel(['SIS']), [dict(theta_E=lc.sis_sigma_v2theta_E(p['sig']))], lc
    e = p.get('eSIS', 0) if k == 'sie' else p.get('eNFW', 0); q = 1 - abs(e); e1 = (1 - q) / (1 + q) * (1 if e > 0 else -1)
    if k == 'sie': return LensModel(['SIE']), [dict(theta_E=lc.sis_sigma_v2theta_E(p['sig']), e1=e1, e2=0.0)], lc
    Rs, aRs = c['ts'], 4 * c['ks'] * c['ts'] * (1 + math.log(0.5))       # the app's halo in angular units (conversion tested above)
    if k == 'nfw': return LensModel(['NFW']), [dict(Rs=Rs, alpha_Rs=aRs)], lc
    s = 2 * q / (1 + q * q)                          # lenstronomy's elliptical radius^2 = s (q x^2 + y^2/q)
    return LensModel(['NFW_ELLIPSE_POTENTIAL']), [dict(Rs=Rs * math.sqrt(s), alpha_Rs=aRs / math.sqrt(s), e1=e1, e2=0.0)], lc
names = dict(point='point mass', sis='isothermal sphere', sie='isothermal ellipsoid', nfw='NFW', enfw='elliptical NFW')
for kind in ['point', 'sis', 'sie', 'nfw', 'enfw']:
    G = 'E vs lenstronomy: ' + names[kind]
    cs = [c for c in CFG if c['kind'] == kind]
    res, dmu, ddt_, missing, extra, nimg, lt_missed = [], [], [], 0, 0, 0, [0]
    for c in cs:
        lm, kw, lc = lt_model(c); s = c.get('thE0') or c['thE']
        xs_ = np.array([i['x'] for i in c['imgs']]); ys_ = np.array([i['y'] for i in c['imgs']])
        if len(xs_):
            bx, by = lm.ray_shooting(xs_, ys_, kw)
            res += list(np.hypot(bx - c['bx'], by - c['by']) / s)              # app images solve lenstronomy's lens equation?
            if kind == 'enfw':                  # lenstronomy's Hessian for this profile is a one-sided finite difference: use central differences of its deflections
                mu = []
                for x, y in zip(xs_, ys_):
                    h = 1e-4 * max(math.hypot(x, y), 1e-3)
                    ax1, ay1 = lm.alpha(x + h, y, kw); ax0, ay0 = lm.alpha(x - h, y, kw); bx1, by1 = lm.alpha(x, y + h, kw); bx0, by0 = lm.alpha(x, y - h, kw)
                    fxx, fyx, fxy, fyy = (ax1 - ax0) / (2 * h), (ay1 - ay0) / (2 * h), (bx1 - bx0) / (2 * h), (by1 - by0) / (2 * h)
                    mu.append(1 / ((1 - fxx) * (1 - fyy) - fxy * fyx))
            else: mu = lm.magnification(xs_, ys_, kw)
            dmu += [rel(a['mu'], m) for a, m in zip(c['imgs'], mu)]
            if len(xs_) > 1:
                f = lm.fermat_potential(xs_, ys_, kw, x_source=c['bx'], y_source=c['by'])
                dt_lt = (f - f.min()) * lc.ddt * MPC_M / C_SI / 86400 / ARC ** 2
                dt_app = (np.array(c['fermat']) - min(c['fermat'])) * c['dpa']
                for a, b in zip(dt_app, dt_lt):
                    if b > 1e-6 * dt_lt.max(): ddt_.append(rel(a, b))
        # independent image search by lenstronomy
        sol = LensEquationSolver(lm)
        win = 2 * 3.2 * (s / math.sqrt(1 - abs(c['par'].get('eSIS', c['par'].get('eNFW', 0)) or 0)) + math.hypot(c['bx'], c['by']))
        xl, yl = sol.image_position_from_source(c['bx'], c['by'], kw, search_window=win, min_distance=win / 600, precision_limit=1e-12, num_iter_max=200)
        mul = lm.magnification(xl, yl, kw) if len(xl) else []
        nimg += len(xs_)
        for x, y, m in zip(xl, yl, mul):
            if abs(m) > 0.01 and not any(math.hypot(x - a['x'], y - a['y']) < 1e-4 * s for a in c['imgs']): missing += 1
        for a in c['imgs']:                 # an app image counts as false only if it does not solve lenstronomy's lens equation
            if not any(math.hypot(x - a['x'], y - a['y']) < 1e-4 * s for x, y in zip(xl, yl)):
                bxx, byy = lm.ray_shooting(a['x'], a['y'], kw)
                if math.hypot(bxx - c['bx'], byy - c['by']) > 1e-6 * s: extra += 1
                else: lt_missed[0] += 1
    add(G, 'app images solve the lens equation of lenstronomy', '|β_lenstronomy(θ_app) − β| / θE', max(res), 1e-6, len(res), kind='max |difference|')
    add(G, 'magnifications', 'app μ vs lenstronomy μ at the same images', max(dmu), 1e-4, len(dmu), note='lenstronomy μ from central differences of its deflections (its own Hessian for this profile is approximate)' if kind == 'enfw' else '')
    if ddt_: add(G, 'time delays', 'app Δt vs lenstronomy Fermat potential × D_Δt', max(ddt_), 1e-5, len(ddt_))
    add(G, 'images found by lenstronomy but not by the app', 'lenstronomy image search (|μ| > 0.01)', missing, 0, len(cs), kind='count')
    add(G, 'no false images', 'app images that do not solve lenstronomy\'s lens equation', extra, 0, nimg, kind='count',
        note=f'{lt_missed[0]} faint central image(s) found by the app but missed by lenstronomy\'s grid search; they do solve its lens equation' if lt_missed[0] else '')

# ---- F · golden distance with astropy ----
G = 'F Golden distance vs astropy'
dg = []; found = {}
for zs, quoted in [(1, 0.35), (2, 0.51), (3, 0.61), (4, 0.67)]:
    zl = np.arange(0.01, zs, 0.0005)
    v = cosmo.angular_diameter_distance(zl).value * cosmo.angular_diameter_distance_z1z2(zl, zs).value / cosmo.angular_diameter_distance(zs).value
    found[zs] = float(zl[np.argmax(v)]); dg.append(abs(found[zs] - quoted))
add(G, 'z_L of the biggest Einstein ring', 'astropy: ' + ', '.join(f'{found[z]:.3f}' for z in [1, 2, 3, 4]) + ' vs quoted 0.35, 0.51, 0.61, 0.67', max(dg), 0.006, 4, kind='max |difference| in z')

# ---- G · are the example values realistic? ----
G = 'G Realistic examples'
add(G, 'default galaxy σ = 250 km/s', 'inside the SLACS range of lens galaxies (175–400 km/s, Bolton et al. 2008)', 0 if 175 <= 250 <= 400 else 1, 0, kind='outside range')
lc = LensCosmo(0.5, 2, cosmo=cosmo); h = cosmo.H0.value / 100
for M, cc, z, label in [(1e15, 5, 0.5, 'default cluster halo (M200 = 10¹⁵ M☉, c = 5, z_L = 0.5)')]:
    cpred = float(lc.nfw_param.c_M_z(M * h, z))
    add(G, label, f'concentration vs c(M, z) fit of Duffy et al. (2008) in lenstronomy: {cpred:.2f}; ratio {cc / cpred:.2f}', abs(math.log10(cc / cpred)), 0.3, kind='|log₁₀ ratio| (dex)',
        note='simulated halos scatter by about 0.1–0.15 dex; strong-lensing clusters tend to be more concentrated than average')
json.dump(R, open('out/py_results.json', 'w'), indent=1)
print(sum(r['pass_'] for r in R), 'of', len(R), 'checks passed')
for r in R:
    if not r['pass_']: print('FAIL', r['group'], '|', r['name'], '|', r['what'], '|', r['value'])
