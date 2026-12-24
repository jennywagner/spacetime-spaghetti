"""Regression tests for zoom, near-caustic images, accessibility and offline playback."""
from pathlib import Path
import tempfile, shutil, sys
from playwright.sync_api import sync_playwright
root=Path(sys.argv[1] if len(sys.argv)>1 else '..').resolve()
with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
    path=Path(d)/'app'
    shutil.copytree(root,path,ignore=shutil.ignore_patterns('tests','music'))
    js=path/'js/app.js'
    js.write_text(js.read_text().rstrip()[:-1]+"""window.test={st,G,LO,P,draw,startGame,endGame,get lens(){return L},get res(){return result}};}""")
    b=pw.chromium.launch()
    g=b.new_page(viewport={'width':1366,'height':768})
    errors=[]
    g.on('pageerror',lambda e: errors.append(str(e)))
    g.goto((path/'index.html').as_uri())
    g.wait_for_timeout(500)
    g.evaluate("""()=>{let {st,draw}=test;Object.assign(st,{lens:'nfw',src:'point',zl:.5,zs:2,bx:6.6202513496650255,by:0});draw(false)}""")
    def values():return g.evaluate('[test.st.bx,test.st.by,test.res.imgs.map(i=>i.mu)]')
    before=values()
    assert len(before[2])==1
    for z in ['0.5','0.5','2','2']:
        g.click('[data-z=src][data-f="'+z+'"]')
        g.wait_for_timeout(150)
        assert before==values()
    print('PASS source zoom')
    assert g.evaluate("""()=>{const {P,lens:L}=test;return [1-1e-7,1+1e-7].map(x=>P.images(L,x*L.betaR,0).imgs.length)}""")==[3,1]
    print('PASS radial fold')
    g.focus('#cvSrc')
    g.keyboard.press('Shift+ArrowUp')
    assert values()[1]>0
    print('PASS exploration keyboard')
    for game in ['gold','find','ring','model']:
        g.evaluate("game=>test.startGame(game,'easy')",game)
        g.wait_for_function('!test.G.busy')
        target='#cvSide' if game=='gold' else '#cvSrc'
        g.focus(target)
        key='test.st.zl' if game=='gold' else 'test.st.bx'
        x=g.evaluate(key)
        g.keyboard.press('ArrowRight')
        if game=='find':
            assert g.evaluate('test.G.cur.x')>0
            g.keyboard.press('Enter')
            assert g.evaluate('test.G.tries.length')==1
        else: assert g.evaluate(key)!=x
        if game=='model':
            g.focus('#cvLens')
            x=g.evaluate('test.LO.x')
            g.keyboard.press('ArrowRight')
            assert x!=g.evaluate('test.LO.x')
        g.evaluate('test.endGame(false)')
        print('PASS keyboard',game)
    g.click('#helpBtn')
    assert g.evaluate("document.activeElement.closest('#help')!==null")
    g.keyboard.press('Escape')
    assert g.evaluate("document.activeElement.id")== 'helpBtn'
    print('PASS dialog focus')
    g.click('#helpBtn')
    g.click('#demoBtn')
    g.wait_for_timeout(700)
    if g.locator('#demoSound').count():
        for muted in [True,False]:
            g.focus('#demoSound')
            g.keyboard.press('Space')
            assert g.evaluate('document.querySelector("#demoMusic").muted')==muted
            assert g.get_attribute('#demoSound','aria-pressed')==str(not muted).lower()
        print('PASS offline mute and unmute')
    g.keyboard.press('Escape')
    assert not errors,errors
    print('PASS no JavaScript errors')
    b.close()
