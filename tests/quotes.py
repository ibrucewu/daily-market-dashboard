"""Check provider frame rendering without exporting third-party quote values."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='site'))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.goto(f'http://127.0.0.1:{server.server_port}/', wait_until='domcontentloaded')
    for widget in page.locator('[data-quotes]').all():
        widget.scroll_into_view_if_needed()
        page.wait_for_timeout(1000)
    page.wait_for_timeout(12000)
    for host in page.locator('[data-quotes]').all():
        name = host.get_attribute('data-quotes')
        iframe = host.locator('iframe').first
        if not iframe.count():
            print(name, 'frame unavailable')
            continue
        frame = iframe.element_handle().content_frame()
        # TradingView may use a CSS grid instead of a native table.
        frame.locator('body').wait_for(state='attached')
        count = frame.locator('body').inner_text().count('%')
        print(name, 'frame percentage markers', count, 'links', frame.locator('a').count())
    assert page.locator('[data-quotes] iframe').count() >= 5
    assert page.locator('[data-quotes]').count() == 5
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    browser.close()
