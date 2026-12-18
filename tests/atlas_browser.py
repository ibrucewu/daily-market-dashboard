"""Run against a freshly built site with real snapshot and history files."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

out = Path('screenshots')
out.mkdir(exist_ok=True)
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='site'))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for width, height in [(1440,900), (1280,800), (390,844), (320,760)]:
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=width<600)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='networkidle')
        for mode in ['light','dark']:
            page.emulate_media(color_scheme=mode)
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(200)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.locator('#cards button:visible').count()==3
            assert page.locator('#stocks h2').bounding_box()['y'] < height
            assert page.evaluate("""() => {
                const rects = Array.from(document.querySelectorAll('.pin, #pins summary, .europe'))
                    .map(e=>e.getBoundingClientRect()).filter(r=>r.width);
                return rects.every((r,i)=>r.left>=0 && r.right<=innerWidth && rects.slice(i+1).every(
                    s=>r.right<=s.left||s.right<=r.left||r.bottom<=s.top||s.bottom<=r.top))
            }""")
            page.screenshot(path=out/f'{width}-{mode}.png')
            page.locator('#stocks').scroll_into_view_if_needed()
            page.evaluate("document.querySelector('#stocks').scrollIntoView()")
            page.screenshot(path=out/f'{width}-{mode}-markets.png')
            page.evaluate('scrollTo(0,0)')
        print('Checking data',width,flush=True)
        keys = page.evaluate('Object.keys(snapshot.quotes).sort()')
        visible = page.locator('tbody input[data-key]').evaluate_all('els=>els.map(e=>e.dataset.key).sort()')
        assert keys == visible, set(keys)-set(visible)
        if page.evaluate('!!snapshot.briefing && Date.now()-Date.parse(snapshot.briefing.generatedAt)<25*3600000'):
            assert page.locator('#briefing').is_visible()
        for key, module in [('NIKKEI','stocks'),('BTC','crypto'),('XAUUSD','oil'),('DEXCHUS','fx')]:
            if not page.evaluate('k=>!!snapshot.quotes[k]', key):
                print('Missing, skipped',key)
                continue
            print(width,key,module,flush=True)
            page.locator(f'.pin[data-go="{key}"], .quote[data-go="{key}"]').click()
            page.wait_for_function('([id,k])=>location.hash==="#"+id+"/"+k && document.getElementById(id).querySelector("input[data-key="+k+"]:checked")!==null',arg=[module,key])
            page.go_back()
            page.wait_for_function('!location.hash')
            page.evaluate('scrollTo(0,0)')
        assert not errors, errors
        page.close()
server.shutdown()
