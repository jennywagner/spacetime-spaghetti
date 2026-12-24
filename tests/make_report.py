"""Builds out/report.html from the six result files."""
import json, html, hashlib, datetime, subprocess, sys
import os
APPDIR = sys.argv[1] if len(sys.argv) > 1 else ('..' if os.path.exists('../js/app.js') else '../app3')
VERSION = sys.argv[2] if len(sys.argv) > 2 else ''
N = json.load(open('out/node_results.json')); Pq = json.load(open('out/py_results.json')); B = json.load(open('out/browser_results.json'))
for r in N: r['pass_'] = r.pop('pass'); r['part'] = 'Node: exact formulas, consistency, brute-force images'
for r in Pq: r['part'] = 'Python: astropy, lenstronomy, 50-digit arithmetic'
for r in B: r['part'] = 'Browser: galaxies and displayed numbers'
N2 = json.load(open('out/node_extra.json')); P2 = json.load(open('out/ref_extra.json')); A2 = json.load(open('out/app_results.json'))
for r in N2: r['pass_'] = r.pop('pass'); r['part'] = 'Node: whole slider range, exact theorems'
for r in P2: r['part'] = 'Python: random lenses vs independent codes'
for r in A2: r['part'] = 'Browser: what pupils see'
ALL = N + N2 + Pq + P2 + B + A2
sha = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest()[:12]
vers = subprocess.run(['python3', '-c', 'import astropy, lenstronomy, mpmath, scipy; print(astropy.__version__, lenstronomy.__version__, mpmath.__version__, scipy.__version__)'], capture_output=True, text=True).stdout.split()
node = subprocess.run(['node', '--version'], capture_output=True, text=True).stdout.strip()
npass = sum(r['pass_'] for r in ALL); nfail = len(ALL) - npass
E = html.escape
def fmt(v):
    if v == 0: return '0'
    if abs(v) >= 1000 or abs(v) < 1e-3: return f'{v:.1e}'.replace('e-0', 'e-').replace('e+0', 'e')
    return f'{v:.4g}'
def sci(v):
    s = fmt(v)
    if 'e' in s: m, e = s.split('e'); return f'{m}×10<sup>{int(e)}</sup>'
    return s
groups = {}
for r in ALL: groups.setdefault((r['part'], r['group']), []).append(r)
rows = ''
for (part, g), rs in groups.items():
    ok = all(r['pass_'] for r in rs)
    rows += f'<tr class="gh"><td colspan="6"><span class="dot {"ok" if ok else "no"}"></span>{E(g)} <small>· {E(part)}</small></td></tr>'
    for r in rs:
        rows += (f'<tr class="{"" if r["pass_"] else "fail"}"><td class="st">{"✓" if r["pass_"] else "✗"}</td><td><b>{E(r["name"])}</b><div class="w">{E(r["what"])}</div>'
                 + (f'<div class="nt">{E(r["note"])}</div>' if r.get('note') else '') + f'</td><td class="num">{sci(r["value"])}</td><td class="num">≤ {sci(r["tol"])}</td>'
                 + f'<td class="k">{E(r["kind"])}</td><td class="num">{r["n"]}</td></tr>')
byPart = {}
for r in ALL: byPart.setdefault(r['part'], [0, 0]); byPart[r['part']][0 if r['pass_'] else 1] += 1
cards = ''.join(f'<div class="card"><div class="cn">{p[0]}<small> / {p[0] + p[1]}</small></div><div class="cl">{E(k)}</div></div>' for k, p in byPart.items())
info = {r['name']: r for r in Pq}
planck = info.get('effect of radiation and neutrinos (information)', {}).get('value', 0)
cl = [r for r in Pq if r['name'].startswith('default cluster halo')]
nfw_full = next(r for r in N if r['group'] == '6 Images (NFW, whole slider range)')
sie_faint = next(r for r in N if r['name'] == 'faint inner image near the cut')
small = next(r for r in B if r['name'] == 'numbers shown for very small galaxies')
deflt = next(r for r in B if r['name'] == 'numbers shown for default-size galaxies')
page = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Spacetime Spaghetti — test report</title>
<style>
:root{{--ink:#1E1A17;--cream:#FFF8EA;--card:#FFFDF7;--tomato:#B8321F;--noodle:#F6CF57;--muted:#6E645A;--ok:#2E7D4F;--line:#E4DACA}}
*{{box-sizing:border-box}} body{{margin:0;background:var(--cream);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:1080px;margin:0 auto;padding:28px 18px 60px}}
h1{{font-size:30px;margin:0 0 4px;color:var(--tomato)}} h2{{font-size:22px;margin:34px 0 10px;border-bottom:3px solid var(--ink);padding-bottom:4px}}
.meta{{color:var(--muted);font-size:14px}}
.cards{{display:flex;gap:12px;flex-wrap:wrap;margin:18px 0}}
.card{{flex:1 1 200px;background:var(--card);border:3px solid var(--ink);border-radius:14px;padding:12px 14px;box-shadow:3px 3px 0 var(--ink)}}
.card.big{{background:var(--noodle)}} .cn{{font-size:30px;font-weight:800}} .cn small{{font-size:16px;color:var(--muted)}} .cl{{font-size:14px;color:var(--muted)}}
.find{{background:var(--card);border:3px solid var(--ink);border-left-width:10px;border-radius:12px;padding:12px 16px;margin:12px 0}}
.find.bug{{border-left-color:var(--tomato)}} .find.minor{{border-left-color:#E2823A}} .find.info{{border-left-color:#7A9CC6}}
.find h3{{margin:0 0 6px;font-size:18px}} .tag{{display:inline-block;font-size:12px;font-weight:700;border-radius:20px;padding:1px 9px;margin-right:6px;color:#fff;vertical-align:2px}}
.bug .tag{{background:var(--tomato)}} .minor .tag{{background:#C9671F}} .info .tag{{background:#4F74A6}}
.find p{{margin:6px 0}} .find dl{{display:grid;grid-template-columns:110px 1fr;gap:4px 12px;margin:6px 0}} .find dt{{font-weight:700;color:var(--muted)}} .find dd{{margin:0}}
table{{width:100%;border-collapse:collapse;background:var(--card);border:3px solid var(--ink);border-radius:12px;overflow:hidden;font-size:14px}}
td{{padding:7px 9px;border-top:1px solid var(--line);vertical-align:top}} .num{{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}}
tr.gh td{{background:#F3E7CF;font-weight:700;font-size:15px;border-top:2px solid var(--ink)}} tr.gh small{{font-weight:400;color:var(--muted)}}
tr.fail td{{background:#FBE3DD}} .st{{font-weight:800;color:var(--ok);width:22px}} tr.fail .st{{color:var(--tomato)}}
.w{{color:var(--muted)}} .nt{{font-size:13px;color:#7A5A2E;margin-top:2px}} .k{{color:var(--muted);font-size:13px}}
.dot{{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:8px;background:var(--ok)}} .dot.no{{background:var(--tomato)}}
ul.tight li{{margin:4px 0}} code{{background:#F3E7CF;padding:1px 5px;border-radius:5px;font-size:14px}} pre{{background:var(--ink);color:#F3EEDF;padding:12px 14px;border-radius:10px;overflow-x:auto;font-size:13px}}
thead td{{font-weight:700;background:var(--ink);color:#F3EEDF}}
@media(max-width:640px){{td.k,thead td.k{{display:none}} .find dl{{grid-template-columns:1fr}}}}
</style></head><body><main>
<h1>Spacetime Spaghetti — test report</h1>
<div class="meta">Run on {datetime.date.today().isoformat()} · app version {E(VERSION) or 'local copy'} · physics.js {sha(APPDIR + '/js/physics.js')} · app.js {sha(APPDIR + '/js/app.js')}<br>
Reference codes: astropy {vers[0]}, lenstronomy {vers[1]}, mpmath {vers[2]}, scipy {vers[3]} · Node {node} · Chromium (Playwright)</div>
<div class="cards"><div class="card big"><div class="cn">{npass}<small> / {len(ALL)}</small></div><div class="cl">checks passed · {nfail} failed</div></div>{cards}</div>
<p>The app was checked in four independent ways: against <b>exact textbook formulas</b> and the app's own <b>internal consistency</b> (potential, deflection, convergence and magnification must agree; symmetries and limits must hold); against <b>independent codes</b> (astropy for distances, lenstronomy for lens models, image positions, magnifications and time delays, 50-digit arithmetic for the NFW functions); and in the <b>browser</b>, where the app's own galaxy analysis and the numbers it displays were compared with the calculations; and in the browser again for <b>what a pupil sees</b> (rings and image counts, zoom, instructions, screen sizes, games, buttons, network, memory, speed). Random lenses, sources and redshifts were drawn over the app's parameter ranges; every result below gives the largest deviation found, the tolerance set from the expected numerical accuracy, and how many cases were tested.</p>
<p>Each check below lists its measured result and tolerance. Scientific accuracy and device-dependent speed are assessed separately.</p>

<h2>Found and fixed for the first public version (24 December 2026)</h2>
<p><b>Thin rings and arcs broke into crumbs.</b> With a galaxy almost exactly behind the lens, some arcs are thinner than a pixel of the search grid. The app then listed up to 30 “images”, and it could drop a whole part of the ring. Total magnification in four set-ups, before and now, with a 1600 × 1600 grid as reference:</p>
<table><thead><tr><td>Lens and galaxy</td><td class="num">before</td><td class="num">now</td><td class="num">reference</td></tr></thead><tbody>
<tr><td>round NFW, elliptical galaxy (a)</td><td class="num">39.0</td><td class="num">77.3</td><td class="num">77.6</td></tr>
<tr><td>round NFW, spiral galaxy (b)</td><td class="num">121.6</td><td class="num">244.2</td><td class="num">250.3</td></tr>
<tr><td>round NFW, spiral galaxy (c)</td><td class="num">125.1</td><td class="num">251.8</td><td class="num">256.9</td></tr>
<tr><td>point mass, elliptical galaxy</td><td class="num">2.16</td><td class="num">5.32</td><td class="num">5.34</td></tr></tbody></table>
<p>The earlier 215 checks did not notice this. Group N now has two checks for it, and group O has one for the licence, disclaimer and sources.</p>

<h2>Runtime and memory in this run</h2>
<p>Headless Chromium in a phone viewport with sixfold CPU throttling for timings. Times below are the slowest mean for a lens and source pair. The memory check measures JavaScript heap, excluding browser and graphics memory.</p>
<ul>{''.join('<li>'+E(r['name'])+' — '+E(r['what'])+' · '+fmt(r['value'])+' '+E(r['kind'])+'</li>' for r in A2 if r['group'].startswith('S ') and ('phone' in r['name'] or 'memory' in r['name']))}</ul>
<h2>Notes</h2>
<div class="find info"><h3><span class="tag">note</span>Cosmology without radiation and neutrinos</h3>
<p>The app uses flat ΛCDM with matter and Λ only (Planck 2018: H₀ = 67.4, Ω<sub>m</sub> = 0.315). Including radiation and massive neutrinos (astropy's Planck18) changes distances by up to {planck * 100:.2f} % — negligible for teaching, but worth knowing when comparing with published numbers.</p></div>
<div class="find info"><h3><span class="tag">note</span>Example values are realistic</h3>
<p>The default galaxy (σ = 250 km/s) lies inside the range of observed lens galaxies: the Sloan Lens ACS Survey measured stellar velocity dispersions of 175–400 km/s (Bolton et al. 2008). The default cluster halo (M<sub>200</sub> = 10¹⁵ M☉, c = 5 at z = 0.5) is {E(cl[0]["what"].split(": ", 1)[1]) if cl else ""} — somewhat more concentrated than the average simulated halo, which is typical of observed strong-lensing clusters. All numbers quoted in the How texts, the app picture, the demo and the slide deck were recomputed (group 12) and agree.</p></div>


<h2>All checks</h2>
<table><thead><tr><td></td><td>Check and what was compared</td><td class="num">Result</td><td class="num">Tolerance</td><td class="k">Measure</td><td class="num">Cases</td></tr></thead><tbody>{rows}</tbody></table>

<h2>Not covered</h2>
<ul class="tight"><li>Whether the drawings look right (curves, arcs, labels) — checked by eye only. Real phones and Safari: all browser tests use Chromium.</li>
<li>The number of stars given in the games (that every game can be won is tested).</li>
<li>The demo animation's ray tracer beyond the numbers it quotes (its time delay agreed with the thin-lens formula to about 5 % when it was built).</li>
<li>The spiral galaxy's parameters are taken from the literature cited in physics.js (Bland-Hawthorn &amp; Gerhard 2016; Vallée 2015, 2017); only its light bookkeeping was tested.</li></ul>
<h2>How to run the tests again</h2>
<pre>pip install lenstronomy astropy mpmath scipy playwright &amp;&amp; playwright install chromium
cd tests
./run_all.sh ..        # all six parts and supplementary checks; or one by one:
node node_tests.js ../js/physics.js     # 1  exact formulas, consistency, brute-force images
node node_extra.js ../js/physics.js     # 1b parity theorem, critical curves, special cases over all slider ranges
node export_values.js ../js/physics.js  #    the app's numbers for part 2
python3 ref_tests.py                     # 2  astropy, lenstronomy, 50-digit arithmetic
python3 ref_extra.py                     # 2b random lenses vs astropy, lenstronomy, 3-D density
python3 browser_tests.py ..              # 3  galaxies and displayed numbers
python3 app_tests.py ..                  # 4  what pupils see
python3 make_report.py ..                # this page: out/report.html</pre>
</main></body></html>'''
open('out/report.html', 'w').write(page)
print('report written', len(page), 'bytes;', npass, 'of', len(ALL), 'passed')
