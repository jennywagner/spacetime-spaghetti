"""Spacetime Spaghetti — physics test suite, part 3 (browser): extended sources and the numbers the app shows.
Loads the app in headless Chromium, sets lens and source through the app's own state, and reads its results."""
import asyncio, json, math, re, sys
from playwright.async_api import async_playwright
import shutil, os
SRC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ('..' if os.path.exists('../js/app.js') else '../app3'))
# work on a copy with a test hook: app.js runs inside a block, so its state is exposed only in the copy
import tempfile; work = tempfile.TemporaryDirectory(); TMP = os.path.join(work.name, 'app'); shutil.copytree(SRC, TMP)
js = open(TMP + '/js/app.js').read().rstrip()
assert js.endswith('}'), 'app.js should end with the closing brace of its block'
js = js[:-1] + "window.__T = { st, get L() { return L; }, get result() { return result; }, update, renderTable, computeModel, draw, analyzeExtended, get fov() { return fov; } };\n}\n"
open(TMP + '/js/app.js', 'w').write(js)
APP = TMP + '/index.html'
R = []
def add(group, name, what, value, tol, n=1, kind='max |relative difference|', note=''):
    R.append(dict(group=group, name=name, what=what, value=float(value), tol=tol, pass_=bool(math.isfinite(value) and abs(value) <= tol), n=n, kind=kind, note=note))
SET = """(a) => { const T = window.__T; Object.assign(T.st, {lens: a.lens, src: a.src, zl: a.zl, zs: a.zs, flash: false});
  Object.assign(T.st.par, a.par); T.computeModel(); T.st.bx = a.bx; T.st.by = a.by; T.draw(false);
  return {thE: T.L.thE0 || T.L.thE, imgs: T.result.imgs.map(i => ({x: i.x, y: i.y, mu: i.mu, tau: i.tau})), dpa: T.L.daysPerAs2}; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + APP); await pg.wait_for_timeout(1000)
        import random; rnd = random.Random(11); res_small = []
        dtot, dimg, dpos, ncase, skipped = [], [], [], 0, 0
        for lens, par in [('sis', {'sig': 250, 'eSIS': 0}), ('sis', {'sig': 250, 'eSIS': 0.3}), ('sis', {'sig': 300, 'eSIS': -0.45}),
                          ('nfw', {'logM200': 15, 'conc': 5, 'eNFW': 0}), ('nfw', {'logM200': 15, 'conc': 6, 'eNFW': 0.15})]:
            base = dict(lens=lens, zl=0.5, zs=2, par=dict(par, eEll=0))
            r0 = await pg.evaluate(SET, dict(base, src='point', bx=0, by=0, par=dict(base['par'], reEll=4)))
            th = r0['thE']; kS = await pg.evaluate("__T.L.kS")
            re_kpc = 0.02 * th * kS; Ras = 2 * re_kpc / kS          # galaxy scaled with the lens: half-light radius 0.02 thE
            caus = await pg.evaluate("(()=>{const c = __T.L.cv; return c ? [...c.tanC, ...c.radC, ...c.cut] : []})()")
            betaR = await pg.evaluate("__T.L.betaR || 0")
            if lens == 'sis' and par['eSIS'] == 0: betaR = th          # round isothermal lens: its cut is the circle beta = thE
            tries = 0
            while tries < 60 and ncase < 1000:
                tries += 1
                rr, ph = rnd.uniform(0.25, 0.9) * th, rnd.uniform(0, 2 * math.pi); bx, by = rr * math.cos(ph), rr * math.sin(ph)
                dmin = min([math.hypot(bx - x, by - y) for x, y in caus] + [abs(math.hypot(bx, by) - betaR) if betaR else 1e9])
                if dmin < 6 * Ras: skipped += 1; continue
                pt = await pg.evaluate(SET, dict(base, src='point', bx=bx, by=by, par=dict(base['par'], reEll=re_kpc)))
                ex = await pg.evaluate(SET, dict(base, src='elliptical', bx=bx, by=by, par=dict(base['par'], reEll=re_kpc)))
                fov = await pg.evaluate("__T.fov.lens")
                P_ = [i for i in pt['imgs'] if abs(i['mu']) > 0.05 and max(abs(i['x']), abs(i['y'])) < 0.9 * fov]
                if not P_: continue
                E360 = ex['imgs']; E_ = await pg.evaluate("__T.analyzeExtended(1440).imgs.map(i => ({x: i.x, y: i.y, mu: i.mu}))"); ncase += 1
                res_small.append((E360, E_, fov))
                E_ = [i for i in E_ if max(abs(i['x']), abs(i['y'])) < 0.9 * fov]          # the same window for both
                tp = sum(abs(i['mu']) for i in P_); te = sum(abs(i['mu']) for i in E_)
                dtot.append(abs(te / tp - 1))
                for i in P_:
                    m = min(E_, key=lambda e: math.hypot(e['x'] - i['x'], e['y'] - i['y']), default=None)
                    if m and math.hypot(m['x'] - i['x'], m['y'] - i['y']) < 0.05 * th:
                        dimg.append(abs(m['mu'] / i['mu'] - 1)); dpos.append(math.hypot(m['x'] - i['x'], m['y'] - i['y']) / th)
                    else: dimg.append(float('inf'))
                if tries >= 12 and ncase % 6 == 0: break
        G = 'H Extended sources in the app (browser)'
        def resol(pairs):          # app's normal grid (360) vs converged grid (1440): total and per-image magnification
            dt_, di_ = [], []
            for E360, E1440, fov in pairs:
                a = [i for i in E360 if max(abs(i['x']), abs(i['y'])) < 0.9 * fov]; c = [i for i in E1440 if max(abs(i['x']), abs(i['y'])) < 0.9 * fov]
                if not c: continue
                dt_.append(abs(sum(abs(i['mu']) for i in a) / sum(abs(i['mu']) for i in c) - 1))
                for i in c:
                    if abs(i['mu']) < 0.1: continue
                    m = min(a, key=lambda e: math.hypot(e['x'] - i['x'], e['y'] - i['y']), default=None)
                    di_.append(abs(m['mu'] / i['mu'] - 1) if m else float('inf'))
            return dt_, di_
        # default-size galaxies: elliptical (half-light radius 4 kpc) and spiral, random positions
        res_def = []
        for lens, par in [('sis', {'sig': 250, 'eSIS': 0}), ('sis', {'sig': 250, 'eSIS': 0.3}), ('nfw', {'logM200': 15, 'conc': 5, 'eNFW': 0})]:
            for srcname in ['elliptical', 'spiral']:
                for k in range(5):
                    base = dict(lens=lens, zl=0.5, zs=2, par=dict(par, eEll=0.25, eSpi=0, reEll=4))
                    th = (await pg.evaluate(SET, dict(base, src='point', bx=0, by=0)))['thE']
                    rr, ph = rnd.uniform(0.1, 1.0) * th, rnd.uniform(0, 2 * math.pi)
                    ex = await pg.evaluate(SET, dict(base, src=srcname, bx=rr * math.cos(ph), by=rr * math.sin(ph)))
                    fine = await pg.evaluate("__T.analyzeExtended(1440).imgs.map(i => ({x: i.x, y: i.y, mu: i.mu}))")
                    res_def.append((ex['imgs'], fine, await pg.evaluate("__T.fov.lens")))
        st_, si_ = resol(res_small); dt2, di2 = resol(res_def)
        add(G, 'numbers shown for default-size galaxies', f'app\'s normal 360 grid vs converged 1440 grid, elliptical (4 kpc) and spiral galaxies, {len(dt2)} set-ups: total μ; per image (|μ| > 0.1) max {max(di2):.3f}', max(dt2), 0.02, len(dt2),
            note='accuracy of the magnifications the app displays for galaxies of the default size')
        add(G, 'numbers shown for very small galaxies', f'same for galaxies with half-light radius 0.02 θE: total μ; per image max {max(si_):.3f}', max(st_), 0.02, len(st_),
            note='small images cover only a few pixels of the app\'s grid')
        add(G, 'small galaxy ≈ point source: total magnification', f'app\'s galaxy analysis on a fine 1440 grid: Sérsic galaxy (half-light radius 0.02 θE) vs point source, {ncase} set-ups (round and elliptical isothermal, round and elliptical NFW)', max(dtot), 0.02, ncase,
            note=f'sources at least 6 galaxy radii from every caustic ({skipped} positions skipped); a finite source is magnified slightly differently, ≤ 2 % expected')
        add(G, 'small galaxy ≈ point source: each image', 'μ of each galaxy image vs μ of the matching point image', max(dimg), 0.03, len(dimg))
        add(G, 'small galaxy ≈ point source: image positions', 'centre of light vs point image position, in units of θE', max(dpos), 0.01, len(dpos), kind='max |difference| / θE')
        # numbers displayed in the Numbers table = the physics results
        await pg.evaluate(SET, dict(lens='sis', src='point', zl=0.5, zs=2, bx=0.4, by=0, par=dict(sig=250, eSIS=0)))
        await pg.evaluate('__T.renderTable()'); await pg.wait_for_timeout(100)
        rows = await pg.evaluate("[...document.querySelectorAll('#imgTbl tbody tr')].map(r => [...r.children].map(c => c.textContent))")
        res = await pg.evaluate("__T.result.imgs.map(i => [i.x, i.y, i.r, i.mu])")
        num = lambda s: float(s.replace('−', '-').replace('″', '').replace('+', '').split()[0])
        dshow = [max(abs(num(r[1]) - a[0]), abs(num(r[2]) - a[1]), abs(num(r[3]) - a[2]), abs(num(r[5]) - a[3])) / max(1, abs(a[3])) for r, a in zip(rows, res)]
        add('I Numbers shown', 'table = computed values', 'x, y, d_c and μ in the Numbers table vs the physics results (3 significant digits)', max(dshow), 0.006, len(rows), kind='max |difference|')
        keys = await pg.evaluate("document.getElementById('keyNums').innerText")
        thE = await pg.evaluate("__T.L.thE"); m = re.search(r'([0-9.]+)″', keys)
        add('I Numbers shown', 'Einstein radius shown', f'key numbers show "{m.group(0) if m else "?"}" for θE = {thE:.4f}″', abs(float(m.group(1)) - thE) / thE if m else 1, 0.005, kind='|relative difference|')
        # flash: time delays in the table vs Fermat potential
        await pg.evaluate("__T.st.flash = true; __T.draw(false)"); await pg.wait_for_timeout(200)
        await pg.evaluate("__T.renderTable()")
        cells = await pg.evaluate("[...document.querySelectorAll('#imgTbl tbody tr')].map(r => r.lastElementChild.textContent)")
        taus = await pg.evaluate("(()=>{const t = __T.result.imgs.map(i => i.tau), m = Math.min(...t); return t.map(v => (v - m) * __T.L.daysPerAs2)})()")
        def days(s):
            s = s.strip(); v = float(re.sub(r'[^0-9.]', '', s) or 0)
            return v / 24 if s.endswith('h') else v * 365.25 if s.endswith('yr') else v
        dd = [abs(days(c) - t) / max(t, 1) for c, t in zip(cells, taus)]
        add('I Numbers shown', 'time delays shown (⚡ Flash)', f'table Δt ({", ".join(c.strip() for c in cells)}) vs Fermat potential × D_Δt/c', max(dd), 0.006, len(dd), kind='max |relative difference|')
        add('I Numbers shown', 'no JavaScript errors', 'errors while running all browser tests', len(errs), 0, kind='count')
        await b.close()
    json.dump(R, open('out/browser_results.json', 'w'), indent=1)
    print(sum(r['pass_'] for r in R), 'of', len(R), 'checks passed')
    for r in R:
        if not r['pass_']: print('FAIL', r['group'], '|', r['name'], '|', r['what'], '|', r['value'])
asyncio.run(main())
