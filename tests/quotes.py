"""Check provider frame rendering without exporting third-party quote values."""
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='site'))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    sockets = []
    def track(socket):
        sockets.append(socket)
        socket.on('socketerror', lambda _: print('widget connection failed'))
    page.on('websocket', track)
    page.goto(f'http://127.0.0.1:{server.server_port}/', wait_until='domcontentloaded')

    for host in page.locator('[data-quotes]').all():
        host.scroll_into_view_if_needed()
        page.wait_for_timeout(10000)
        name = host.get_attribute('data-quotes')
        iframe = host.locator('iframe').first
        if not iframe.count():
            print(name, 'frame unavailable')
            continue
        frame = iframe.element_handle().content_frame()
        # TradingView may use a CSS grid instead of a native table.
        frame.locator('body').wait_for(state='attached')
        body = frame.locator('body').inner_text()
        # Count numeric fields only. Do not log any quote or provider text.
        count = len(re.findall(r'\d+[.,]\d+', body))
        if not count:
            print('::warning::No numeric quotes verified for '+name)
        print(name, 'frame decimal fields', count, 'links', frame.locator('a').count(),
              'missing markers', body.count('—'))
    print('frame socket count', len(sockets))
    assert page.locator('[data-quotes] iframe').count() >= 5
    assert page.locator('[data-quotes]').count() == 5
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    browser.close()
