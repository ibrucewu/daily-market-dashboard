"""Responsive and history navigation checks, no external API calls."""
import json
import os
from pathlib import Path
from threading import Thread
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from playwright.sync_api import sync_playwright

out=Path("screenshots")
out.mkdir(exist_ok=True)
fixture=json.loads(Path("site/daily-brief-preview.json").read_text())
fixture["preview"]=False
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory="site"))
Thread(target=server.serve_forever,daemon=True).start()
url="http://127.0.0.1:"+str(server.server_port)+"/daily-brief.html"
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv("CHROME"),args=["--no-sandbox"])
        for w,h,mode in [(1440,1000,"light"),(390,844,"dark"),(320,700,"light")]:
            page=browser.new_page(viewport={"width":w,"height":h},color_scheme=mode)
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(url+"?preview=1")
            page.locator("#report").wait_for(state="visible")
            assert page.locator("#report section").count()==8
            assert page.locator("#report a[href^='http'], #report .sources").count()==0
            assert page.locator("#section-1 tbody tr").count()==14
            assert page.locator("#section-3 tbody tr").count()==11
            assert page.locator("#section-4 tbody tr").count()==5
            assert page.locator("#section-2 table").count()==0
            assert page.locator("#section-2 .grid .card").count()==2
            assert page.locator("#section-3 .card").count()==3
            assert page.locator("#section-5 .card").count()==2
            assert page.locator("#section-8 tbody tr").count()==10
            assert page.locator("#section-6 .metric").inner_text()=="0 / 3"
            assert page.locator("main").bounding_box()["width"]<=768
            assert page.locator("#section-1 thead").inner_text().split()==["市场","指数","最新点位","涨跌幅"]
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.select_option("#theme",mode)
            page.screenshot(path=out/f"daily-brief-{w}-{mode}.png",full_page=True)
            def mock(route):
                name=route.request.url.rsplit("/",1)[-1]
                if name=="index.json":
                    data={"dates":["2026-12-22","2026-12-21"],"latest":"2026-12-22"}
                else:
                    data=dict(fixture,date=name.removesuffix(".json") if name!="latest.json" else "2026-12-22")
                route.fulfill(json=data)
            if Path("site/api/v1/daily-brief/latest.json").is_file():
                page.goto(url)
                page.locator("#report").wait_for(state="visible")
                assert page.locator("#report section").count()==8
                assert page.locator("#report a[href^='http']").count()==0
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.route("**/api/v1/daily-brief/**",mock)
            page.goto(url)
            page.locator("#report").wait_for(state="visible")
            page.select_option("#archive","2026-12-21")
            page.locator("#report .meta").first.filter(has_text="2026-12-21").wait_for()
            assert page.locator("#report section").count()==8
            assert page.locator("#report a[href^='http'], #report .sources").count()==0
            assert page.locator("#section-1 tbody tr").count()==14
            assert page.locator("#section-3 tbody tr").count()==11
            assert page.locator("#section-4 tbody tr").count()==5
            assert page.locator("#section-2 table").count()==0
            assert page.locator("#section-2 .grid .card").count()==2
            assert page.locator("#section-3 .card").count()==3
            assert page.locator("#section-5 .card").count()==2
            assert page.locator("#section-8 tbody tr").count()==10
            assert page.locator("#section-6 .metric").inner_text()=="0 / 3"
            assert page.locator("main").bounding_box()["width"]<=768
            assert page.locator("#section-1 thead").inner_text().split()==["市场","指数","最新点位","涨跌幅"]
            assert not errors,errors
            page.close()
        browser.close()
finally:
    server.shutdown()
