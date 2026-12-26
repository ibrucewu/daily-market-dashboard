"""Responsive and history navigation checks, no external API calls."""
import json
import os
import mimetypes
from urllib.parse import urlsplit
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
local_url="http://127.0.0.1:"+str(server.server_port)+"/daily-brief.html"
url="https://ibrucewu.github.io/daily-market-dashboard/daily-brief.html"
def official_fixture(route):
    prefix="/daily-market-dashboard/"
    path=urlsplit(route.request.url).path
    if not path.startswith(prefix):
        return route.fulfill(status=404)
    f=Path("site") / path[len(prefix):]
    if f.is_dir(): f=f / "index.html"
    if not f.is_file():
        return route.fulfill(status=404)
    route.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv("CHROME"),args=["--no-sandbox"])
        # Use the exact production URL with locally served fixtures, keeping
        # the production whitelist strict (no localhost or query bypass).
        context=browser.new_context(locale="zh-CN")
        context.route("https://ibrucewu.github.io/**",official_fixture)
        blocked=context.new_page()
        requests=[]
        blocked.on("request",lambda request:requests.append(request.url))
        for denied_url in [local_url,local_url+"?preview=1",Path("site/daily-brief.html").resolve().as_uri()]:
            requests.clear()
            blocked.goto(denied_url)
            blocked.locator("#status").filter(has_text="未经授权的访问").wait_for()
            assert blocked.locator("#report").is_hidden()
            assert blocked.locator(".toolbar").count()==0
            assert not any("daily-brief-preview.json" in u or "/api/v1/daily-brief/" in u for u in requests)
        blocked.goto(local_url)
        blocked.set_content('<iframe src="'+url+'?preview=1"></iframe>')
        frame=blocked.frame_locator("iframe")
        frame.locator("#status").filter(has_text="未经授权的访问").wait_for()
        assert frame.locator("#report").is_hidden()
        context.close()
        for w,h,mode in [(1440,1000,"light"),(390,844,"dark"),(320,700,"light")]:
            page=browser.new_page(viewport={"width":w,"height":h},color_scheme=mode,locale="zh-CN")
            page.route("https://ibrucewu.github.io/**",official_fixture)
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(url+"?preview=1")
            page.locator("#report").wait_for(state="visible")
            assert page.locator("#report section").count()==8
            assert page.locator("#report a[href^='http'], #report .sources").count()==0
            assert page.locator("#section-1 tbody tr").count()==12
            assert page.locator("#section-3 tbody tr").count()==9
            assert page.locator("#section-4 tbody tr").count()==4
            assert page.locator("#section-2 table").count()==0
            assert page.locator("#section-2 .grid > div").count()==1
            assert page.locator("#section-3 .card").count()==5
            assert page.locator("#section-5 .card").count()==1
            assert page.locator("#section-8 tbody tr").count()==9
            assert page.locator("#section-6 .metric").first.inner_text()=="0 / 3"
            assert page.locator("main").bounding_box()["width"]<=1120
            assert page.locator("#section-1 thead").inner_text().split()==["市场","/","指数","最新点位","涨跌幅"]
            # V0.1.8: dynamic edition title, no emoji/flags, no data-date lines, missing hidden.
            stamp=page.locator("#report .brief-stamp").inner_text()
            assert any(e in stamp for e in ("早报","午报","晚报","夜报")) and page.locator("#report h1").count()==0
            # V0.3.1: no toolbar row; stamp carries date select + chevron;
            # section 5 retitled, section 8 inner cycle card gone.
            assert page.locator(".toolbar").count()==0
            assert page.locator("#report .brief-stamp select").count()==1
            assert page.locator("#report .brief-stamp .brief-chevrons").count()==1
            # V0.4.3: brief date size matches home time (16 Web/14 H5).
            assert page.evaluate("getComputedStyle(document.querySelector('#report .brief-stamp')).fontSize")==('16px' if w>=768 else '14px')
            # V0.4.3: core field style matches compare-price.
            assert page.locator('#report .field').count()>=1
            assert page.evaluate("getComputedStyle(document.querySelector('#report .field-name')).fontWeight")=='700'
            assert page.evaluate("document.querySelector('#report .field .metric').className.trim()")=='metric'
            assert page.locator("#section-5 h2").inner_text()=="美联储利率"
            # V0.5.3: sticky brief title has opaque background cover.
            assert page.evaluate("(()=>{const c=getComputedStyle(document.querySelector('#section-5 h2'));return c.position==='sticky'&&c.backgroundColor!=='rgba(0, 0, 0, 0)'})()")
            assert page.locator("#section-8 .card").count()==0
            report_text=page.locator("#report").inner_text()
            for gone in ["全球市场行情日报","V4.0","数据日期","报价快照","国际铜","加密总市值","缺失","延迟","待核实","与预测市场","美联储下次利率预测","历史日报","今日市场主旋律","当前风险资产尚未形成一致的上涨趋势"]:
                assert gone not in report_text,gone
            assert not any(ord(c)>=0x1F000 for c in report_text)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if w==390:
                # V0.2.3: H5 flat brief, sections have no card border/radius/background.
                assert page.evaluate("""(()=>{const c=getComputedStyle(document.querySelector('#report section'));return c.backgroundColor==='rgba(0, 0, 0, 0)'&&c.borderLeftWidth==='0px'&&c.borderRightWidth==='0px'&&c.borderTopLeftRadius==='0px'})()""")
                # V0.2.4: standalone brief shares the 16px H5 side gutter.
                assert page.evaluate("""(()=>{const pad=sel=>{const c=getComputedStyle(document.querySelector(sel));return [c.paddingLeft,c.paddingRight]};const cell=document.querySelector('#report th:first-child');const last=document.querySelector('#report th:last-child');return JSON.stringify(pad('main'))===JSON.stringify(['16px','16px'])&&JSON.stringify(pad('.bar'))===JSON.stringify(['16px','16px'])&&JSON.stringify(pad('#report section'))===JSON.stringify(['0px','0px'])&&JSON.stringify(pad('#report>.card'))===JSON.stringify(['0px','0px'])&&(!cell||getComputedStyle(cell).paddingLeft==='0px')&&(!last||getComputedStyle(last).paddingRight==='0px')})()""")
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
                # Built data is date-dependent: the short weekend edition
                # (all markets closed) keeps only sections 02/07/08.
                assert 3<=page.locator("#report section").count()<=8
                assert page.locator("#report a[href^='http']").count()==0
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.route("**/api/v1/daily-brief/**",mock)
            page.goto(url)
            page.locator("#report").wait_for(state="visible")
            page.select_option("#archive","2026-12-21")
            page.locator("#report .brief-stamp").first.filter(has_text="2026-12-21").wait_for()
            assert page.locator("#report section").count()==8
            assert page.locator("#report a[href^='http'], #report .sources").count()==0
            assert page.locator("#section-1 tbody tr").count()==12
            assert page.locator("#section-3 tbody tr").count()==9
            assert page.locator("#section-4 tbody tr").count()==4
            assert page.locator("#section-2 table").count()==0
            assert page.locator("#section-2 .grid > div").count()==1
            assert page.locator("#section-3 .card").count()==5
            assert page.locator("#section-5 .card").count()==1
            assert page.locator("#section-8 tbody tr").count()==9
            assert page.locator("#section-6 .metric").first.inner_text()=="0 / 3"
            assert page.locator("main").bounding_box()["width"]<=1120
            assert page.locator("#section-1 thead").inner_text().split()==["市场","/","指数","最新点位","涨跌幅"]
            # V0.1.8: dynamic edition title, no emoji/flags, no data-date lines, missing hidden.
            assert "早报" in page.locator("#report .brief-stamp").inner_text() and page.locator("#report h1").count()==0
            report_text=page.locator("#report").inner_text()
            # V0.2.8 stamp legitimately carries the archive date; data-date lines stay gone.
            for gone in ["全球市场行情日报","V4.0","数据日期","报价快照","国际铜","加密总市值","缺失","延迟","待核实","与预测市场","美联储下次利率预测","历史日报","今日市场主旋律","当前风险资产尚未形成一致的上涨趋势"]:
                assert gone not in report_text,gone
            assert "2026-12-21" in page.locator("#report .brief-stamp").inner_text()
            assert not any(ord(c)>=0x1F000 for c in report_text)
            assert not errors,errors
            # The embedded route uses the same canonical renderer and archive data.
            page.goto("https://ibrucewu.github.io/daily-market-dashboard/#daily-brief")
            page.locator("#report").wait_for(state="visible")
            assert page.locator("#report section:visible").count()==8
            assert page.locator(".v5-nav a").count()==5
            assert page.locator(".v5-nav a[aria-current=page]").get_attribute("href")=="#daily-brief"
            assert page.locator("#daily-brief").bounding_box()["width"]<=1120
            page.select_option("#brief-archive","2026-12-21")
            page.locator("#report .brief-stamp").filter(has_text="2026-12-21").wait_for()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert not errors,errors
            page.screenshot(path=out/f"v5-brief-{w}-{mode}.png")
            page.close()
        # V0.5.38 QA P0: English brief fully translated; historical
        # fixture has no analysisEn -> unavailable notice, no Chinese body.
        page=browser.new_page(viewport={"width":390,"height":844},locale="en-US")
        page.route("https://ibrucewu.github.io/**",official_fixture)
        page.goto(url+"?preview=1")
        page.locator("#report").wait_for(state="visible")
        text=page.locator("#report").inner_text()
        assert "Morning Brief" in text and "Beijing time (UTC+8)" in text,text[:300]
        assert "English version unavailable" in text
        assert "Market summary" in text and "USDT" in text
        import re
        assert not re.search(r"[\u4e00-\u9fff]",text),[c for c in text if '\u4e00'<=c<='\u9fff'][:20]
        page.screenshot(path=out/"daily-brief-en-390.png",full_page=True)
        page.close()
        browser.close()
finally:
    server.shutdown()

