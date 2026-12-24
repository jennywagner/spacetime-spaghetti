"""Spacetime Spaghetti — test suite, part 4 (browser): what pupils see. Rings and image counts, zoom, instructions, layout,
games, buttons, network, memory and speed. Works on a copy of the app with a test hook. Run: python3 app_tests.py [app folder]"""
import json, math, os, re, shutil, statistics, sys
from playwright.sync_api import sync_playwright
SRC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '..'); import tempfile; work = tempfile.TemporaryDirectory(); TMP = os.path.join(work.name, 'app')
shutil.copytree(SRC, TMP, ignore=shutil.ignore_patterns('tests', 'music'))
js = open(TMP + '/js/app.js').read().rstrip(); assert js.endswith('}')
opt = lambda n: f"{n}:typeof {n}==='undefined'?null:{n}"
js = js[:-1] + "window.T={st,G,LO,P,draw,computeModel,startGame,endGame,modelEval,hideModel,hideSource,hideGold,hideRing,ringFrac,analyzeExtended,startFlash,get L(){return L},get cs(){return cs},get fov(){return fov},get result(){return result},FL," + opt('shownImgs') + ',' + opt('gIndex') + ',' + opt('lIndex') + "};}\n"
open(TMP + '/js/app.js', 'w').write(js)
R = []
def add(group, name, what, value, tol, n=1, kind='count of failures', note='', info=False):
    R.append(dict(group=group, name=name, what=what, value=float(value), tol=tol, pass_=bool(math.isfinite(value) and value <= tol), n=n, kind=kind, note=note, info=info))
SET = """a=>{const {st}=T;Object.assign(st,{zoomL:1,zoomS:1,flash:false,zl:.5,zs:2},a.st);Object.assign(st.par,{logM:12,sig:250,logM200:15,conc:5,eSIS:0,eNFW:0,eEll:.25,eSpi:0,reEll:4},a.par||{});
 T.computeModel();const k=a.unit==='win'?T.fov.src:T.L.thE;st.bx=a.x*k;st.by=a.y*k;T.draw(false);
 return {keys:document.getElementById('keyNums').innerText,kv:document.getElementById('kv').textContent,mu:T.result.imgs.map(i=>i.mu),legend:document.getElementById('srcLegend').textContent}}"""
with sync_playwright() as pw:
    exe = next((p for p in ('/usr/bin/google-chrome',) if os.path.exists(p)), None)
    b = pw.chromium.launch(executable_path=exe, args=['--no-sandbox', '--enable-precise-memory-info', '--js-flags=--expose-gc']); errs, urls = [], []
    def page(w, h, phone=False):
        c = b.new_context(viewport={'width': w, 'height': h}, **(dict(device_scale_factor=2, is_mobile=True, has_touch=True) if phone else {})); g = c.new_page()
        g.on('pageerror', lambda e: errs.append(str(e))); g.on('request', lambda r: urls.append(r.url)); g.goto('file://' + TMP + '/index.html', wait_until='domcontentloaded'); g.wait_for_timeout(700); return g
    g = page(1366, 768); S = lambda **a: g.evaluate(SET, a)
    G = 'N What the app says about the images'
    bad = 0; n = 0
    for lens, e in (('point', 0), ('sis', 0), ('sis', .1), ('nfw', 0)):
        for src in ('elliptical', 'spiral'):
            r = S(st=dict(lens=lens, src=src), par=dict(eSIS=e), x=0, y=0); n += 1
            closed = g.evaluate('()=>T.ringFrac(0,0)===1')
            if closed != ('ring' in r['keys'].split('magnification')[-1].lower()): bad += 1
    add(G, 'a closed ring is called a ring', 'galaxy exactly behind the lens: the key numbers say "Einstein ring" whenever the light goes all the way round', bad, 0, n)
    bad = 0
    for lens in ('point', 'sis'):
        for x in (.7, .85):
            r = S(st=dict(lens=lens, src='elliptical', zs=4), par=dict(sig=350, logM=12.7), x=x, y=0); bad += '2 images' not in r['keys']
    add(G, 'separate images are still counted', 'galaxy 0.7 and 0.85 θE off: "2 images"', bad, 0, 4)
    g.evaluate("()=>{window.ARC=[];const o=CanvasRenderingContext2D.prototype.arcTo;CanvasRenderingContext2D.prototype.arcTo=function(...a){if(this.canvas.id==='cvSide')ARC.push(a);return o.apply(this,a)}}")
    S(st=dict(lens='sis', src='elliptical'), x=0, y=0); ys = [a[1] for a in g.evaluate('()=>ARC')]
    add(G, 'light paths of a ring go around the lens', f'side view: bends of the light paths spread over {max(ys) - min(ys):.0f} pixels (0 = straight through the lens)', 0 if max(ys) - min(ys) > 10 else 1, 0)
    bad = 0; n = 0; dev = 0
    for lens, x in (('sis', .5), ('point', .6), ('nfw', .1)):
        base = [abs(m) for m in S(st=dict(lens=lens, src='elliptical'), x=x, y=.05)['mu']]
        for z in (.5, .25, .125, 2, 8, 64):
            m = [abs(v) for v in g.evaluate('z=>{T.st.zoomL=z;T.draw(false);return T.result.imgs.map(i=>i.mu)}', z)]; n += 1
            if len(m) != len(base): bad += 1
            else: dev = max([dev] + [abs(p / q - 1) for p, q in zip(m, base)])
    add(G, 'zooming does not change the numbers', f'image count and μ at 6 zooms from 1/8 to 64 (largest change of μ: {dev:.1e})', bad + (dev > 1e-9), 0, n)
    zero = hid = n = off = 0
    for lens, zoom in [(l, z) for l in ('point', 'sis', 'nfw') for z in (1, .4)]:
        for src in ('point', 'elliptical', 'spiral'):
            q = g.evaluate("""a=>{const {st}=T;Object.assign(st,{lens:a[0],src:a[1],zl:.5,zs:2,zoomL:1,zoomS:1});Object.assign(st.par,{logM:12,sig:250,logM200:15,conc:5,eSIS:0,eNFW:0,eEll:.25,eSpi:0,reEll:4});st.zoomL=a[2];T.computeModel();let n=0,zero=0,hid=0,off=0;
             for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){st.bx=i/4*.97*T.fov.src;st.by=j/4*.97*T.fov.src;T.draw(true);n++;const W=T.fov.lens,p=T.P.images(T.L,st.bx,st.by);
              if(!p.ring&&!T.result.ring&&p.imgs.some(m=>Math.abs(m.mu)>.3)&&!T.result.imgs.length)zero++;const o=p.imgs.filter(m=>Math.abs(m.mu)>.3&&Math.max(Math.abs(m.x),Math.abs(m.y))>W*1.05).length;if(o)off++;
              if(o&&!T.result.imgs.some(m=>m.out||m.edge))hid++}return [n,zero,hid,off]}""", [lens, src, zoom]); n += q[0]; zero += q[1]; hid += q[2]; off += q[3] if zoom == 1 else 0; shown = locals().get('shown', 0) + (q[3] if zoom < 1 else 0)
    add(G, 'never "0 images" when there is one', '9 lens–source pairs, 81 source positions each over the whole source square, normal view and zoomed in 2.5×', zero, 0, n)
    add(G, 'images outside the picture are announced', f'a bright image (|μ| > 0.3) outside the lens square without an arrow or note; outside in the normal view: {off} of {n // 2} positions, zoomed in 2.5×: {shown} of {n // 2}', hid, 0, n)
    r = S(st=dict(lens='nfw', src='point'), par=dict(logM200=11), x=0, y=0)
    add(G, 'halo without a ring, source behind it', f'shows: {r["keys"].split(chr(10))[-1]}', 0 if '1 image' in r['keys'] and '+–' not in r['keys'] else 1, 0)
    # a galaxy almost exactly behind the lens makes arcs thinner than a grid pixel: they must neither break into crumbs nor lose light
    q = g.evaluate("""()=>{const {st}=T;let n=0,many=0,mx=0,worst=0,m=0;for(const [l,e] of [['point',0],['sis',0],['sis',.4],['nfw',0],['nfw',.2]])for(const s of ['elliptical','spiral'])for(let i=0;i<40;i++){
      Object.assign(st,{lens:l,src:s,zl:.5,zs:2,zoomL:1,zoomS:1,flash:false});Object.assign(st.par,{logM:12,sig:250,logM200:i%2?15:14.6,conc:5,eSIS:e,eNFW:e,eEll:.25,eSpi:i%3?0:.4,reEll:i%5?4:8});T.computeModel();
      const r=T.fov.src*.12*((i*.618)%1),a=i*2.4;st.bx=r*Math.cos(a);st.by=r*Math.sin(a);T.draw(false);const k=(T.shownImgs?T.shownImgs():T.result.imgs).length;n++;mx=Math.max(mx,k);if(k>5)many++;
}
      const S=x=>x.imgs.reduce((p,q)=>p+Math.abs(q.mu),0);               // set-ups that failed before 24 Dec 2026, and their neighbours
      for(const [l,s,k] of [['nfw','elliptical',45],['nfw','elliptical',155],['nfw','spiral',57],['nfw','spiral',201],['point','elliptical',78]])for(const f of [1,.97,1.03,.9]){
       Object.assign(st,{lens:l,src:s});Object.assign(st.par,{logM:12,logM200:k%2?15:14.6,conc:5,eNFW:0,eEll:.25,eSpi:k%3?0:.4,reEll:k%5?4:8});T.computeModel();
       const r=T.fov.src*(k%2?.12:.95)*((k*.618)%1)*f,a=k*2.4;st.bx=r*Math.cos(a);st.by=r*Math.sin(a);T.draw(false);m++;worst=Math.max(worst,Math.abs(S(T.result)/S(T.analyzeExtended(1600))-1))}return [n,many,mx,m,worst]}""")
    add(G, 'thin arcs do not break into crumbs', f'galaxy almost behind the lens: more than 5 images shown (highest number: {q[2]})', q[1], 0, q[0])
    add(G, 'thin arcs lose no light', 'total μ of rings and thin arcs vs a 1600 × 1600 grid; includes set-ups in which half of the light was lost before', q[4], 0.06, q[3], 'max |relative difference|')
    G = 'O Instructions match what happens'
    cnt = lambda e, x: g.evaluate('a=>{const L=T.P.lens("sis",{sig:250,eSIS:a[0]},T.P.cosmo(.5,2)),c=L.cv;const s=a[1]*(a[2]?Math.max(...c.tanC.map(p=>p[0])):c?Math.max(...c.cut.map(p=>p[0])):L.thE);return T.P.images(L,s,1e-4).imgs.length}', [e, x[0], x[1]])
    ch = [cnt(.4, (.95, 1)) - cnt(.4, (1.05, 1)), cnt(.4, (.98, 0)) - cnt(.4, (1.02, 0)), cnt(0, (.98, 0)) - cnt(0, (1.02, 0))]
    add(G, 'solid line: 2 images, dashed line: 1 image', f'change of the image count across the diamond, the cut of the ellipsoid, the cut of the sphere: {ch}', 0 if ch == [2, 1, 1] else 1, 0, 3)
    t = re.sub(r'<[^>]+>', '', open(SRC + '/index.html').read())
    pats = ['dashed line is the caustic', 'across the dashed line: two', 'light path is stretched', 'light path has been stretched', 'light path got stretched', 'closer to the dashed line']
    hit = [p for p in pats if p in t]; add(G, 'no wrong sentences in the texts', 'known wrong statements about the caustic and the redshift' + (': ' + '; '.join(hit) if hit else ''), len(hit), 0, len(pats))
    r = S(st=dict(lens='sis', src='point'), par=dict(eSIS=.4), x=.2, y=.1); add(G, 'legend names both yellow lines', r['legend'], 0 if 'cut' in r['legend'] and 'caustic' in r['legend'] else 1, 0)
    need = [w for w in ('CC BY-ND 4.0', 'without warranty', 'Luigi Ricci', 'Tarantella.abc') if w not in t] + [f for f in ('LICENSE.txt', 'music/SOURCES.md', 'fonts/OFL-Bangers.txt', 'fonts/OFL-ComicNeue.txt') if not os.path.exists(os.path.join(SRC, f))]
    add(G, 'licence, disclaimer and sources are there', 'credits and files' + (': missing ' + ', '.join(need) if need else ''), len(need), 0, 8)
    G = 'P Games'
    q = g.evaluate("""()=>{const {G,st}=T,o=[];for(const [g,f] of [['model','hideModel'],['find','hideSource'],['gold','hideGold'],['ring','hideRing']])for(const l of ['easy','medium','hard']){let fb=0,bad=0,mx=0;const N=g==='ring'?25:50;
      for(let i=0;i<N;i++){Object.assign(G,{on:true,game:g,lvl:l,targets:null,truth:null,fb:false,revealed:false,busy:false,fovL:0,fovKpc:0});T.LO.x=T.LO.y=0;const t=performance.now();T[f](l);mx=Math.max(mx,performance.now()-t);if(G.fb)fb++;
       if(g==='model'){if(!G.targets){bad++;continue}Object.assign(st.par,G.truth.par);st.lens=G.truth.type;G.mType=st.lens;st.zl=G.truth.zl;T.LO.x=G.truth.lx;T.LO.y=G.truth.ly;st.bx=G.truth.bx;st.by=G.truth.by;T.draw(true);if(!T.modelEval().win)bad++}
       if(g==='find'){T.computeModel();const p=T.P.images(T.L,st.bx,st.by).imgs.filter(m=>Math.abs(m.mu)>=.1);if(p.length<2||p.some(m=>Math.max(Math.abs(m.x),Math.abs(m.y))>T.fov.lens))bad++}
       if(g==='gold'){const s=st.zl;st.zl=G.zopt;const e=T.P.Dc(G.zopt),D=T.P.Dc(st.zs),v=z=>{const d=T.P.Dc(z);return d*(D-d)/(1+z)};if(v(G.zopt)<v(G.zopt*1.01)||v(G.zopt)<v(G.zopt*.99))bad++;st.zl=s}
       if(g==='ring'){if(l==='hard')st.par.reEll=G.rmin*1.01;st.bx=st.by=0;T.computeModel();if(1-T.ringFrac(0,0)>G.tol+1e-9)bad++}}
      o.push([g,l,N,fb,bad,mx])}G.on=false;return o}""")
    add(G, 'every generated game can be won', 'all four games, three levels: the hidden solution meets the goals', sum(x[4] for x in q), 0, sum(x[2] for x in q))
    add(G, 'no fallback games', 'random generator gave up and used the reserve game', sum(x[3] for x in q), 0, sum(x[2] for x in q)); add(G, 'games start quickly', 'slowest of all generated games (computer of this run)', max(x[5] for x in q), 500, sum(x[2] for x in q), 'ms')
    bad = g.evaluate("""async()=>{T.st.zoomL=1;const w=t=>new Promise(r=>setTimeout(r,t));let bad=0;for(const game of ['find','gold','ring','model']){T.G.on=false;const k=()=>JSON.stringify([T.st.par,T.st.lens,T.st.src,T.st.zl,T.st.zs,T.st.bx]);const a=k();T.startGame(game,'easy');T.endGame(false);await w(150);if(k()!==a||T.G.on)bad++}return bad}""")
    add(G, 'Quit at once restores the settings', 'Quit pressed before the game has finished starting', bad, 0, 4)
    bad = 0
    for game in ('find', 'gold', 'ring', 'model'):
        for lvl in ('easy', 'medium', 'hard'):
            g.evaluate('a=>T.startGame(a[0],a[1])', [game, lvl]); g.wait_for_function('()=>!T.G.busy'); g.wait_for_timeout(60)
            for t_ in ('Check ✓', 'Show me', 'New', 'Show me', 'Explore'):
                k = g.locator('#hudBtns button', has_text=t_)
                if k.count(): k.first.click(); g.wait_for_timeout(120)
                elif t_ != 'Check ✓': bad += 1
            bad += g.evaluate('()=>T.G.on?1:0')
    add(G, 'all buttons of all games', 'Check, Show me, New, Show me, Explore in each game and level', bad, 0, 12)
    G = 'Q Pictures and menus'
    if g.evaluate('()=>!!T.gIndex'):
        k = g.evaluate("()=>{const S=T.P.source('elliptical',.3);let b=0;for(let i=0;i<200000;i++){const r=10**(Math.random()*4-2.5),a=Math.random()*6.283,u=r*Math.cos(a),v=r*Math.sin(a);if(T.gIndex(S.q2(u,v))!==T.lIndex(S.f(u,v)/S.t))b++}const M=T.P.source('spiral',-.4);for(let i=0;i<200000;i++){const u=Math.random()*80-40,v=Math.random()*80-40;if(T.lIndex(M.draw(u,v)/M.t)!==T.lIndex(M.f(u,v)/M.t))b++}return b}")
        add(G, 'fast galaxy colours = plain formula', 'colour index of 400 000 random points, elliptical and spiral galaxy', k, 0, 400000)
    d = g.evaluate("""async()=>{const {st}=T;Object.assign(st,{lens:'sis',src:'elliptical',zl:.5,zs:2,zoomL:1,zoomS:1});st.par.eSIS=.3;T.computeModel();st.bx=.3;st.by=.1;T.draw(false);const c=document.getElementById('cvLens'),k=()=>Array.from(c.getContext('2d').getImageData(0,c.height*.15|0,c.width,c.height*.6|0).data);
      const a=k();st.flash=true;T.draw(false);T.startFlash();await new Promise(r=>setTimeout(r,1500));const m=k();await new Promise(r=>setTimeout(r,9000));const z=k();st.flash=false;const df=(p,q)=>p.reduce((s,v,i)=>s+(Math.abs(v-q[i])>2),0)/p.length;return [df(a,z),df(a,m),T.FL.on]}""")
    add(G, 'picture after ⚡ Flash = still picture', f'share of changed pixels after the flash; during the flash {d[1] * 100:.0f} % differ', d[0] + (1 if d[2] or d[1] == 0 else 0), 0.002, 1, 'share of pixels')
    bad = 0
    for sel in ('#pickL', '[data-close=L]', '#pickS', '[data-close=S]', '#helpBtn', '[data-hopen=use]', '.hpage[data-h=use] .hback', '[data-hopen=theory]', '.hlv [data-lv=medium]', '.hlv [data-lv=hard]', '.hlv [data-lv=easy]', '.hpage[data-h=theory] .hback', '[data-hopen=teachers]', '.hpage[data-h=teachers] .hback', '[data-hopen=credits]', '.hpage[data-h=credits] .hback', '#demoBtn'):
        try: g.locator(sel).first.click(timeout=3000)
        except Exception: bad += 1
    g.wait_for_timeout(1500); g.evaluate("()=>document.getElementById('demoClose').click()"); add(G, 'every menu and How page opens', 'clicked one after the other, ending with the demo', bad, 0, 17)
    G = 'R Screen sizes'
    bad = []
    for w, h, ph in ((1920, 1080, 0), (1366, 768, 0), (1280, 720, 0), (1280, 650, 0), (1024, 768, 0), (768, 1024, 0), (390, 664, 1), (375, 553, 1), (430, 740, 1), (844, 390, 1), (667, 320, 1)):
        k = page(w, h, bool(ph)); v = k.evaluate("()=>{const f=i=>document.getElementById(i).getBoundingClientRect();return Math.max(f('cvSide').bottom,f('cvLens').bottom,f('cvSrc').bottom)<=innerHeight&&f('cvSide').top>=0&&document.documentElement.scrollWidth<=innerWidth}")
        if not v: bad.append(f'{w}×{h}')
        k.context.close()
    add(G, 'side view and both squares visible together', 'projector, laptops, tablets and phones, without scrolling' + (': not at ' + ', '.join(bad) if bad else ''), len(bad), 0, 11)
    G = 'S Privacy, memory, speed'
    ext = sorted({u.split('/')[2] for u in urls if not u.startswith(('file:', 'data:', 'blob:'))}); add(G, 'nothing is loaded from other servers', 'requests to other hosts' + (': ' + ', '.join(ext) if ext else ''), len(ext), 0, len(urls))
    add(G, 'fonts come with the app', 'Bangers and Comic Neue available without internet', 0 if g.evaluate("()=>[...document.fonts].filter(f=>f.status==='loaded').length>=2") else 1, 0)
    k = page(390, 664, True)
    m = k.evaluate("""()=>{const {st}=T,h=()=>performance.memory.usedJSHeapSize/1e6;st.src='elliptical';const run=n=>{let p=0;for(let i=0;i<n;i++){st.lens=['point','sis','nfw'][i%3];st.par.eSIS=.3;st.par.sig=200+i;st.par.logM200=14.5+i*.005;st.bx=.3+i*.001;T.draw(i%4>0);p=Math.max(p,h())}return p};run(120);gc();gc();const a=h(),p=run(240);gc();gc();return [a,h(),p]}""")
    add(G, 'no memory leak', f'after a warm-up of 120 pictures (all reusable buffers exist then), JavaScript memory before and after 240 more: {m[0]:.1f} → {m[1]:.1f} MB (highest value in between {m[2]:.1f} MB)', max(0, m[1] - m[0]), 1.5, 240, 'MB gained')
    c = k.context.new_cdp_session(k); c.send('Emulation.setCPUThrottlingRate', {'rate': 6})
    t = k.evaluate("""()=>{const {st}=T,o={drag:[],slider:[],full:[]},m=(n,f,k)=>{f();const t=performance.now();for(let i=0;i<k;i++)f();o[n].push((performance.now()-t)/k)};
      for(const [l,e] of [['point',0],['sis',0],['sis',.4],['nfw',0],['nfw',.2]])for(const s of ['point','elliptical','spiral']){Object.assign(st,{lens:l,src:s,zl:.5,zs:2});Object.assign(st.par,{logM:12,sig:250,logM200:15,conc:5,eSIS:e,eNFW:e});T.computeModel();st.bx=.2*T.L.thE;st.by=.1;T.draw(false);let k=0;
        m('drag',()=>{st.bx*=1.003;T.draw(true)},5);m('full',()=>{st.bx*=1.003;T.draw(false)},2);m('slider',()=>{k++;st.par.sig=250+k*5;st.par.logM200=15+k*.01;st.par.logM=12+k*.01;T.draw(true)},5)}return o}"""); c.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    for name, lab, tol in (('drag', 'one picture while the source is dragged', 150), ('slider', 'one picture while a slider is moved', 200), ('full', 'final sharp picture', 600)):
        add(G, 'slow phone: ' + lab, f'processor slowed down 6×, 15 lens–source pairs: median {statistics.median(t[name]):.0f} ms, slowest shown', max(t[name]), tol, 15, 'ms')
    add('Q Pictures and menus', 'no JavaScript errors', 'during all tests of this part' + (': ' + errs[0][:80] if errs else ''), len(errs), 0, 1, 'count')
    b.close()
json.dump(R, open('out/app_results.json', 'w'), indent=1)
print(sum(r['pass_'] for r in R), 'of', len(R), 'checks passed')
for r in R:
    if not r['pass_']: print('FAIL', r['group'], '|', r['name'], '|', r['what'][:230], '|', r['value'])
