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
def check_mobile(page, width, height, errors):
    nav=page.locator("body>nav.v5-nav")
    nav.wait_for(state="visible")
    box=nav.bounding_box()
    assert box and 0<=height-(box["y"]+box["height"])<=50,box
    entries=nav.locator('a')
    texts=entries.all_inner_texts()
    assert texts[:3]==["首页","全球","亚盘"] and texts[3].startswith("简报") and texts[4]=="搜索",texts
    assert all(e.is_visible() for e in entries.all())
    assert nav.evaluate('el=>el.scrollWidth<=el.clientWidth')
    nav.locator('[href="#asia"]').click()
    page.wait_for_selector("#cnrates.mobile-current",state="visible")
    assert page.locator("#stocks").is_visible()
    assert page.locator("#crypto").is_hidden()
    nav.locator('[href="#global"]').click()
    page.wait_for_selector("#crypto.mobile-current",state="visible")
    assert page.locator("#rates").is_visible()
    assert page.locator("#cnrates").is_hidden()
    nav.locator('[href="#daily-brief"]').click()
    page.wait_for_url("**/#daily-brief")
    page.locator("#brief-status").filter(has_text="未经授权的访问").wait_for()
    assert page.locator("#report").is_hidden()
    assert nav.is_visible()
    assert page.locator('header').count()==0
    assert page.locator('.daily-brief-entry,#readBrief').count()==0
    nav.locator('[href="#home"]').click()
    page.wait_for_selector("#overview.mobile-current",state="visible")
    settings_entry=page.locator('#settings') if width>=600 else page.locator('#settingsGear')
    settings_entry.scroll_into_view_if_needed()
    settings_entry.click()
    assert page.locator('#settingsDialog[open]').count()==1
    page.locator('#settingsDone').click()
    assert page.locator('#settingsDialog[open]').count()==0
    nav.locator('[href="#search"]').click()
    page.wait_for_timeout(300)
    # V0.5.7: no 页面设置 footer entry on the search page.
    assert page.locator('.page-footer').is_hidden()
    assert page.locator('.search-cat').count()==8
    assert page.locator('.search-cat .cat-icon').count()==8
    page.locator('#inline-query').click()
    page.locator('#inline-query').fill('BT')
    assert page.locator('#searchClear').is_visible()
    assert page.locator('#inline-matches button').count()>=1
    page.locator('#searchClear').click()
    assert page.locator('#inline-query').input_value()==''
    page.evaluate("localStorage.setItem('atlas-recent-search',JSON.stringify(['BTC']))")
    page.locator('#searchCancel').click(); page.wait_for_timeout(350)
    nav.locator('[href="#home"]').click(); page.wait_for_selector("#overview.mobile-current",state="visible")
    nav.locator('[href="#search"]').click(); page.wait_for_timeout(300)
    assert page.locator('.recent-clear').is_visible()
    page.locator('.recent-clear').click()
    assert page.locator('.recent-clear').count()==0
    page.locator('#inline-query').fill('不存在的词xyz')
    page.wait_for_selector('.search-empty')
    assert '未找到' in page.locator('.search-empty').inner_text()
    assert page.locator('#searchClear').is_visible()
    page.locator('#searchClear').click()
    assert page.locator('#inline-query').input_value()==''
    assert page.locator('#searchCancel').is_visible()
    page.locator('#searchCancel').click(); page.wait_for_timeout(300)
    assert page.locator('#searchCancel').is_hidden()
    page.locator('#inline-query').fill('BTC')
    page.locator('#inline-matches button').filter(has_text='BTC').first.click()
    page.wait_for_url("**/#crypto/BTC")
    assert page.locator("#crypto").is_visible()
    nav.locator('[href="#home"]').click()
    page.wait_for_selector("#overview.mobile-current",state="visible")
    assert page.locator("#alerts").count()==0
    assert page.locator("#news").is_visible()
    # The search test deliberately selected a single asset; reset the app before
    # independently testing default three-asset comparisons.
    page.goto(url,wait_until='networkidle')
    page.wait_for_selector('#overview.mobile-current')
    def go(module):
        # Existing deep links remain supported independently of primary navigation.
        page.evaluate("id=>navigate('#'+id,true)",module)
        page.wait_for_selector(f"#{module}.mobile-current",state="visible")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for module in ("stocks","rates","crypto","oil","fx"):
        go(module)
        rows=page.locator(f'#{module} tbody tr[data-key]')
        order=lambda:rows.evaluate_all('(rs)=>rs.map(r=>r.dataset.key)')
        before=order()
        assert before,(module,errors)
        assert rows.locator('input:checked').evaluate_all('(rs)=>rs.map(r=>r.dataset.key)')==before[:3]
        if len(before)>3:
            for selected in (True,False):
                rows.nth(3).locator("input").click()
                page.wait_for_selector(f'#{module} tbody input[data-key="{before[3]}"]'+(':checked' if selected else ':not(:checked)'))
                assert order()==before
        if module=="fx":
            assert all(n.endswith("/CNY") for n in rows.locator("[data-single]").all_inner_texts())
        if module=="rates":
            assert page.locator("#rates .rate-tabs button").count()==11
    go("chart")
    assert page.locator("#chart .comparison").count()==3
    go("predictions")
    ends=page.locator("#predictions time").evaluate_all("els=>els.map(el=>el.dateTime)")
    assert ends==sorted(ends)
    go("macro")
    for region in ("美国","中国"):
        page.locator(f'#macro .regions button[value="{region}"]').click()
        assert page.locator('#macro .regions [aria-pressed=true]').inner_text()==region
    go("overview")
    assert page.locator("#cards button:visible").count()==3
    for mode in ("light","dark"):
        page.evaluate("theme",mode)
        page.evaluate("document.fonts.ready")
        page.screenshot(path=out/f"{width}-{mode}.png")
        go("stocks")
        page.screenshot(path=out/f"{width}-{mode}-markets.png")
        go("overview")
    assert nav.locator('a').count()==5
    assert not errors,errors

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for width, height in [(1440,900), (1280,800), (390,844), (320,760)]:
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=width<600, locale='zh-CN')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='networkidle')
        if width in (320,1440):
            assert page.input_value('#currency')=='CNY'
            assert page.locator('.quote').evaluate_all('(cards)=>cards.every(c=>c.scrollWidth<=c.clientWidth)')
            (page.locator('#settings') if width>=600 else page.locator('#settingsGear')).scroll_into_view_if_needed()
            (page.locator('#settings') if width>=600 else page.locator('#settingsGear')).click()
            # V0.1.4 staged settings: apply only on Confirm （确认）.
            page.select_option('#currency','USD')
            page.select_option('#language','en')
            with page.expect_navigation():
                page.locator('#settingsDone').click()
            page.wait_for_selector('.quote strong')
            assert 'USD' in page.locator('.quote[data-go="XAUUSD"] strong').inner_text()
            assert page.input_value('#currency')=='USD'
            assert page.locator('html').get_attribute('lang')=='en'
            (page.locator('#settings') if width>=600 else page.locator('#settingsGear')).scroll_into_view_if_needed()
            (page.locator('#settings') if width>=600 else page.locator('#settingsGear')).click()
            assert page.locator('#settingsDialog[open]').count()==1
            assert page.locator('#settingsDone').inner_text().strip()=='Confirm'
            page.select_option('#currency','CNY')
            page.select_option('#language','zh')
            with page.expect_navigation():
                page.locator('#settingsDone').click()
            page.wait_for_load_state('networkidle')
        if width<600:
            check_mobile(page,width,height,errors)
            page.close()
            continue
        def visit(section):
            page.evaluate("id=>navigate('#'+id)",section)
            page.wait_for_selector('#'+section+'.mobile-current')
            assert page.locator('main section:visible').count()==1
        for module in ('stocks','rates','crypto','oil','fx'):
            visit(module)
            rows=page.locator(f'#{module} tbody tr[data-key]')
            order=lambda: rows.evaluate_all('(rs)=>rs.map(r=>r.dataset.key)')
            before=order()
            assert before, (module, errors)
            assert rows.locator('input:checked').evaluate_all('(rs)=>rs.map(r=>r.dataset.key)')==before[:3]
            if module=='fx':
                assert all(name.endswith('/CNY') for name in rows.locator('[data-single]').all_inner_texts())
            if len(before)>3:
                for _ in range(2):
                    rows.nth(3).locator('input').click()
                    page.wait_for_selector(f'#{module} tbody input[data-key="{before[3]}"]')
                    assert order()==before
        visit('stocks')
        page.locator('#stocks thead button').nth(1).click()
        market_rows=page.locator('#stocks tbody tr')
        sorted_keys=market_rows.evaluate_all('(rs)=>rs.map(r=>r.dataset.key)')
        for _ in range(2):
            market_rows.nth(2).locator('input').click()
            page.wait_for_selector('#stocks tbody input')
            assert market_rows.evaluate_all('(rs)=>rs.map(r=>r.dataset.key)')==sorted_keys
        page.reload(wait_until='networkidle')
        visit('overview')
        page.evaluate('scrollTo(0,0)')
        assert page.locator('#page-heading h1').inner_text()=='首页'
        assert page.locator('#pins details').count()==0
        assert page.locator('#contents').count()==0
        top=page.locator('nav.v5-nav')
        entries=top.locator('a')
        texts=entries.all_inner_texts()
        assert texts[:3]==["首页","全球","亚盘"] and texts[3].startswith("简报") and texts[4]=="搜索",texts
        assert all(e.is_visible() for e in entries.all())
        assert page.locator('header').count()==0
        assert page.locator('.daily-brief-entry,#readBrief').count()==0
        assert top.locator('a .ui-icon').count()==5
        assert page.locator('#settings').is_visible()
        assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") in ('#007aff','#0a84ff')
        assert top.locator('.nav-indicator').count()==1
        assert 'blur' in page.evaluate("getComputedStyle(document.querySelector('.v5-nav')).backdropFilter")
        title_home=page.locator('#page-heading h1').bounding_box()
        lens_home=page.evaluate("document.querySelector('.nav-indicator').getBoundingClientRect().x+document.querySelector('.nav-indicator').getBoundingClientRect().y")
        top.locator('[href="#global"]').click()
        page.wait_for_selector('#crypto.mobile-current',state='visible')
        assert page.locator('#fx').is_visible()
        assert page.locator('#predictions').is_visible()
        assert page.locator('#subnav').is_hidden()
        top.locator('[href="#asia"]').click()
        page.wait_for_selector('#cnrates.mobile-current',state='visible')
        page.wait_for_timeout(600)
        title_asia=page.locator('#page-heading h1').bounding_box()
        assert abs(title_asia['x']-title_home['x'])<=2 and abs(title_asia['y']-title_home['y'])<=2,(title_home,title_asia)
        lens_asia=page.evaluate("document.querySelector('.nav-indicator').getBoundingClientRect().x+document.querySelector('.nav-indicator').getBoundingClientRect().y")
        assert lens_asia!=lens_home
        # V0.1.2: no demo entry, version line, unified title edge, 1920 app cap.
        assert page.locator('#brief-preview,#preview').count()==0
        assert '查看排版样例' not in page.locator('body').inner_text()
        assert page.evaluate("window.ATLAS_VERSION.release+'/'+window.ATLAS_VERSION.iteration")=='1.0.0/V0.5.3'
        # V0.4.4: quote tables drop 区间涨跌/观测时间, time headers
        # carry info tooltips, latest price shows its unit, and
        # settings dropdowns have no blue focus box.
        assert page.evaluate("""(()=>{const heads=[...document.querySelectorAll('#stocks thead th button')];const labels=heads.map(b=>b.textContent.trim());return !labels.includes('区间涨跌')&&!labels.includes('观测时间')&&['日涨跌','7日','1月','YTD','本周','14天','3月','6月','12月'].every(t=>heads.find(b=>b.textContent.trim()===t)?.title.length>4)&&[...document.querySelectorAll('#stocks tbody .asset small')].some(s=>s.textContent.trim()==='点')})()""")
        page.locator('#settings').click()
        page.locator('#settingsDialog select').first.focus()
        assert page.evaluate("(()=>{const s=document.querySelector('#settingsDialog select');const c=getComputedStyle(s);return c.outlineStyle==='none'&&c.boxShadow==='none'})()")
        page.locator('#settingsDone').click()
        # V0.4.9: left tick TOC, settings switch default off, no blue.
        assert page.locator('.toc-nav').count()==1
        assert not page.locator('.toc-nav').is_visible()
        assert page.evaluate("document.querySelector('#tocNav').checked") is False
        # V0.5.2: settings switch off=grey, on=green.
        page.locator('#settings').click()
        assert page.evaluate("getComputedStyle(document.querySelector('#tocNav')).backgroundColor") in ('rgb(233, 233, 234)','rgb(57, 57, 61)')
        page.locator('#tocNav').click();page.wait_for_timeout(300)
        assert page.evaluate("getComputedStyle(document.querySelector('#tocNav')).backgroundColor")=='rgb(52, 199, 89)'
        page.locator('#settingsDone').click()
        assert page.locator('.toc-nav').is_visible()
        assert page.evaluate("(()=>{const n=document.querySelector('.toc-nav');return n.getBoundingClientRect().x<60&&!getComputedStyle(n.querySelector('button.active')||n).color.includes('0, 122')})()")
        # V0.5.2: no blue focus line on TOC buttons while scrolling.
        page.locator('.toc-nav button').first.focus()
        assert page.evaluate("(()=>{const c=getComputedStyle(document.querySelector('.toc-nav button'));return c.outlineStyle==='none'&&c.boxShadow==='none'})()")
        # V0.5.3: no accent ::after underline on TOC active button
        # (style.css nav .active:after must not leak into .toc-nav).
        assert page.evaluate("(()=>{const b=document.querySelector('.toc-nav button.active');if(!b)return false;const c=getComputedStyle(b,'::after');return c.content==='none'||c.display==='none'})()")
        # V0.5.2: TOC titles follow the current page after switching.
        top.locator('[href="#global"]').click();page.wait_for_timeout(600)
        assert '加密货币' in page.evaluate("[...document.querySelectorAll('.toc-nav button span')].map(s=>s.textContent)")
        top.locator('[href="#home"]').click();page.wait_for_timeout(600)
        assert '今日快讯' in page.evaluate("[...document.querySelectorAll('.toc-nav button span')].map(s=>s.textContent)")
        # V0.5.3: TOC order follows visual page order, 今日快讯 last.
        assert page.evaluate("[...document.querySelectorAll('.toc-nav button span')].map(s=>s.textContent)")[-1]=='今日快讯'
        assert '平' not in page.locator('#breadth').inner_text()
        # V0.4.1: no 全球市场 module title; home date/breadth not bold.
        assert page.locator('#stocks h2').count()==0
        assert page.evaluate("['#date','#breadth','#breadth b'].every(s=>{const e=document.querySelector(s);return !e||getComputedStyle(e).fontWeight==='400'})")
        # V0.4.1 batch: alerts/fxNote/briefing-meta gone, europe in list, sticky head, left align.
        assert page.locator('#alerts,#fxNote,#briefing-meta,.regional-brief').count()==0
        assert page.evaluate("getComputedStyle(document.querySelector('#crypto .head')).position")=='sticky'
        assert page.evaluate("(()=>{const t=document.querySelector('#page-heading h1').getBoundingClientRect().x;const c=document.querySelector('#stocks .compare-price');return !c||Math.abs(c.getBoundingClientRect().x-t)<=2})()")
        # V0.2.8: 页面设置 text entry, one-line stamp, selected tab visible.
        assert page.locator('#settings').inner_text().strip()=='页面设置'
        assert page.locator('.page-settings').inner_text().strip()=='页面设置'
        assert page.locator('#settingsDone').inner_text().strip()=='确认'
        import re as _re
        assert _re.match(r'^\d{4}-\d{2}-\d{2} · (AM|PM) \d{1,2}:\d{2} · 星期[日一二三四五六]$',page.locator('#date').inner_text().strip())
        assert page.evaluate("(()=>{const b=document.querySelector('#macro .periods button[aria-pressed=true]');return !!b&&getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)'})()")
        assert page.evaluate("getComputedStyle(document.querySelector('#crypto .head>h2')).position") in ('sticky','static')
        # V0.1.8: nav order home/global/asia/brief/search.
        assert page.evaluate("[...document.querySelectorAll('.v5-nav a')].map(a=>a.dataset.page)")==['home','global','asia','daily-brief','search']
        # V0.1.9: hero icons (data URI), unit inline with price, full-width spark.
        top.locator('[href="#home"]').click(); page.wait_for_timeout(600)
        assert page.evaluate("[...document.querySelectorAll('#cards .quote')].every(c=>getComputedStyle(c,'::before').backgroundImage.includes('data:image'))")
        assert page.evaluate("[...document.querySelectorAll('#cards .quote strong')].every(s=>{const u=s.querySelector('small');return !u||Math.abs(u.getBoundingClientRect().top-s.getBoundingClientRect().top)<s.getBoundingClientRect().height})")
        assert page.evaluate("[...document.querySelectorAll('#cards .quote')].every(c=>{const sp=c.querySelector('.spark');return !sp||sp.getBoundingClientRect().width>=c.clientWidth-41})")
        # V0.1.7: unified range labels, no custom range anywhere.
        assert page.locator('text=自定义').count()==0
        assert page.locator('#stocks .periods button').all_inner_texts()==['近1天','近3天','近7天','近30天','近60天','近90天','近180天','近1年']
        # V0.2.0: news has no tabs, today only, important first; no disclaimer; 2-decimal CNY/USD prices.
        assert not page.locator('#news .tools').is_visible()
        assert page.locator('#news .topics').count()==0
        assert page.locator('#briefing-meta,#fxNote').count()==0
        assert '共同区间' not in page.locator('body').inner_text()
        assert page.locator('#macro .periods button').all_inner_texts()==['近180天','近1年','近2年']
        # V0.2.1: theme-color matches page bg; segments single-row scrollable.
        assert page.locator('meta[name=theme-color]').count()==2
        assert page.evaluate("getComputedStyle(document.querySelector('#stocks .periods')).flexWrap")=='nowrap'
        assert page.evaluate("getComputedStyle(document.querySelector('#stocks .periods')).overflowX")=='auto'
        # V0.2.2: defaults near 30d; light table hairlines; cnrates month-end table.
        assert page.evaluate("Object.fromEntries(['stocks','crypto','oil','fx','rates'].map(id=>[id,panels[id].range.value]))")==dict.fromkeys(['stocks','crypto','oil','fx','rates'],'30')
        assert page.evaluate("panels.macro.range.value")=='180' and page.evaluate("panels.cnrates.range.value")=='180'
        assert page.evaluate("(()=>{const th=document.querySelector('#daily-brief th');return !th||getComputedStyle(th).borderTopColor===getComputedStyle(th).borderBottomColor})()")
        assert 0<page.locator('#cnrates .month-end .month-row').count()<=24
        title_xs=[];title_gaps=[]
        for pg in ('home','asia','global','daily-brief','search'):
            top.locator(f'[href="#{pg}"]').click(); page.wait_for_timeout(350)
            title_xs.append(page.locator('#page-heading h1').bounding_box()['x'])
            # V0.4.7: title -> tabs 12px on asia/global (BW), other
            # pages keep the 28px home gap; tabs carry no vertical
            # margin anywhere.
            sel={'home':'#date','asia':'#stocks .segments','global':'#stocks .segments','daily-brief':'#daily-brief','search':'.v5-search-field'}[pg]
            hb=page.locator('#page-heading h1').bounding_box();fb=page.locator(sel).bounding_box()
            title_gaps.append(round(fb['y']-(hb['y']+hb['height'])))
        assert max(title_xs)-min(title_xs)<=2,title_xs
        assert title_gaps==[28,30,30,28,28],title_gaps
        # V0.5.2 (BW): H5 title -> first-content gap 24px on all
        # five pages; Web gaps above unchanged.
        page.set_viewport_size(dict(width=390,height=844)); page.wait_for_timeout(300)
        h5_gaps=[]
        for pg in ('home','asia','global','daily-brief','search'):
            top.locator(f'[href="#{pg}"]').click(); page.wait_for_timeout(350)
            sel={'home':'#date','asia':'#stocks .segments.periods','global':'#stocks .segments.periods','daily-brief':'#daily-brief','search':'.v5-search-field'}[pg]
            hb=page.locator('#page-heading h1').bounding_box();fb=page.locator(sel).first.bounding_box()
            h5_gaps.append(round(fb['y']-(hb['y']+hb['height'])))
        assert h5_gaps==[24,24,24,24,24],h5_gaps
        page.set_viewport_size(dict(width=width,height=height)); page.wait_for_timeout(300)
        assert page.evaluate("[...document.querySelectorAll('.segments,.rate-tabs')].every(e=>{const c=getComputedStyle(e);return c.marginTop==='0px'&&c.marginBottom==='0px'})")
        page.locator('#settings').click()
        assert page.locator('#appVersion,#edit').count()==0
        assert '编辑布局' not in page.locator('#settingsDialog').inner_text()
        page.locator('#settingsDone').click()
        top.locator('[href="#home"]').click(); page.wait_for_timeout(350)
        page.set_viewport_size(dict(width=2560,height=1200)); page.wait_for_timeout(300)
        cap=page.evaluate("""()=>{const nav=document.querySelector('.v5-nav').getBoundingClientRect();
          const main=document.querySelector('main').getBoundingClientRect();
          return {left:nav.left,right:main.right,total:main.right-nav.left+18}}""")
        assert cap["total"]<=1440+2,cap
        assert abs(cap['left']-(2560-1440)/2-18)<=2,cap
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.set_viewport_size(dict(width=width,height=height)); page.wait_for_timeout(300)
        # Drag the glass lens across tabs and release on 全球.
        nav_box=top.bounding_box(); asia_box=top.locator('[href="#asia"]').bounding_box(); global_box=top.locator('[href="#global"]').bounding_box()
        vertical=nav_box['height']>nav_box['width']
        sx,sy=asia_box['x']+asia_box['width']/2,asia_box['y']+asia_box['height']/2
        tx,ty=global_box['x']+global_box['width']/2,global_box['y']+global_box['height']/2
        page.mouse.move(sx,sy); page.mouse.down()
        for i in range(1,9): page.mouse.move(sx+(tx-sx)*i/8,sy+(ty-sy)*i/8)
        assert page.evaluate("document.querySelector('.v5-nav').classList.contains('dragging')")
        assert page.evaluate('document.querySelector(".v5-nav a[data-page=global]").classList.contains("preview")')
        page.mouse.up()
        page.wait_for_selector('#crypto.mobile-current',state='visible')
        assert page.evaluate("document.body.dataset.page")=='global'
        assert page.locator('#stocks').is_visible()
        if width==1440:
            page.set_viewport_size(dict(width=768,height=900))
            page.wait_for_timeout(100)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            for e in entries.all():
                box=e.bounding_box()
                assert box and box['x']>=0 and box['x']+box['width']<=768,box
            page.set_viewport_size(dict(width=width,height=height))
        page.evaluate("history.replaceState(null,'',location.pathname);scrollTo(0,0)")
        visit('overview')
        assert page.evaluate('''()=>{
          const panels=[...document.querySelectorAll('main section:not(#overview)')]
          return panels.every(el=>{
            const css=getComputedStyle(el)
            // V0.3.9 Web flat: no card surface, content flush with
            // the title edge (padding-inline 0), hairline on top.
            return css.backgroundColor==='rgba(0, 0, 0, 0)'&&css.borderLeftWidth==='0px'&&css.borderRightWidth==='0px'&&css.borderBottomWidth==='0px'&&css.borderTopLeftRadius==='0px'&&css.boxShadow==='none'&&(innerWidth<768||(css.paddingLeft==='0px'&&css.paddingRight==='0px'))
          })&&(innerWidth<768||[...document.querySelectorAll('#cards .quote')].every(el=>{const css=getComputedStyle(el);return css.borderTopWidth==='1px'&&css.borderTopLeftRadius!=='0px'})) && [...document.querySelectorAll('.scroll tr')].every(r=>
            !r.offsetHeight || r.offsetHeight >= (r.closest('#macro tbody,#predictions tbody')?72:64)
          ) && getComputedStyle(document.querySelector('.dot-tag em')).fontSize==='11px'
        }''')
        assert page.evaluate("""()=>{
          globeState.paused=true
          const seen=new Set()
          for(let i=0;i<24;i++){
            syncGlobe(i/24)
            for(const item of globeState.items)if(item.vis>.5)seen.add(item.id)
          }
          syncGlobe(0)
          globeState.paused=false
          return lists.stocks.every(([key])=>!snapshot.quotes[key]||seen.has(key))
        }""")
        visit('stocks')
        sizes=page.evaluate("""async()=>{
          const p=panels.stocks, sizes=[]
          for(const group of ['全部','美洲','亚太','全部']){
            p.category.value=group
            const keys=stockList(p).slice(0,3).map(a=>a[0])
            for(const selection of [keys.slice(0,1),keys]){
              await changeKeys(p,selection)
              const c=p.plot.querySelector('canvas')
              sizes.push([p.plot.offsetTop,p.plot.offsetHeight,c?.offsetHeight])
            }
          }
          return sizes
        }""")
        assert len(set(tuple(s[:2]) for s in sizes))==1 and len({s[2] for s in sizes if s[2]})==1,sizes
        print('Stable plot',width,sizes[0],flush=True)
        for mode in ['light','dark']:
            visit('overview')
            page.evaluate('theme',mode)
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(200)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.evaluate("""() => {
                const map = document.getElementById('map').getBoundingClientRect();
                const globe = document.getElementById('globe');
                const gr = globe.getBoundingClientRect();
                const ratio = (globe.width / gr.width) / (globe.height / gr.height);
                return Math.abs(gr.width - map.width) < 1 && Math.abs(gr.height - map.height) < 1 && Math.abs(ratio - 1) < 0.01;
            }""")
            assert page.locator('#cards button:visible').count()==3
            if width==390:
                # V0.2.5: hero trio three centred columns on one row, price fits its column.
                assert page.evaluate("(()=>{const r=[...document.querySelectorAll('#cards .quote')].map(c=>c.getBoundingClientRect());return r.length===3&&Math.abs(r[0].top-r[1].top)<1&&Math.abs(r[1].top-r[2].top)<1&&r.every(c=>c.width>90&&c.width<160)&&[...document.querySelectorAll('#cards .quote strong')].every(el=>el.scrollWidth<=el.clientWidth+1)})()")
                # V0.2.5: tabs web height (30px buttons), no row fills, tooltip follows theme.
                assert page.evaluate("[...document.querySelectorAll('.segments button')].filter(b=>b.offsetParent).every(b=>b.offsetHeight===30)")
                assert page.evaluate("[...document.querySelectorAll('.picked td')].every(td=>getComputedStyle(td).backgroundColor==='rgba(0, 0, 0, 0)')")
                assert page.evaluate("(()=>{const o=document.querySelector('.plot output');if(!o)return true;const c=getComputedStyle(o);return document.documentElement.dataset.mode==='dark'?c.backgroundColor==='rgb(28, 28, 30)':c.backgroundColor==='rgb(255, 255, 255)'})()")
                if mode=='light':
                    assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(255, 255, 255)'
                    assert page.evaluate("document.querySelector('meta[name=theme-color]').content")=='#ffffff'
                assert page.evaluate("[...document.querySelectorAll('.segments')].filter(s=>s.offsetParent).every(s=>{const b=[...s.querySelectorAll('button')];return !b.length||new Set(b.map(x=>x.offsetTop)).size===1})")
                # V0.2.6: hero trio no top hairline, spark dot live pulse,
                # inner blocks radius 16, nav selected neutral capsule.
                assert page.evaluate("[...document.querySelectorAll('#cards .quote')].every(c=>getComputedStyle(c).borderTopWidth==='0px')")
                assert page.evaluate("(()=>{const d=document.querySelector('#cards .spark-dot');return d&&getComputedStyle(d,'::after').animationName==='spark-live'})()")
                assert page.evaluate("[...document.querySelectorAll('.sentiment-card,.briefing-card,.tiles>div')].filter(e=>e.offsetParent).every(e=>getComputedStyle(e).borderTopLeftRadius==='16px')")
                assert page.evaluate("(()=>{const a=document.querySelector('.v5-nav a.active');const pill=getComputedStyle(document.querySelector('.nav-indicator'),'::before').backgroundImage;return a&&!pill.includes('0, 122, 255')&&getComputedStyle(a).color!==getComputedStyle(document.querySelector('.v5-nav a:not(.active)')).color})()")
                assert '≈' not in page.evaluate("document.body.innerText")
                # V0.2.3: H5 flat, no card style (section/hero quote transparent, no side border/radius/inset).
                assert page.evaluate("""(()=>{const flat=el=>{const c=getComputedStyle(el);return c.backgroundColor==='rgba(0, 0, 0, 0)'&&c.borderLeftWidth==='0px'&&c.borderRightWidth==='0px'&&c.borderBottomWidth==='0px'&&c.borderTopLeftRadius==='0px'&&c.marginLeft==='0px'};return flat(document.querySelector('#stocks'))&&[...document.querySelectorAll('#cards .quote')].every(flat)})()""")
                # V0.2.4: one 16px H5 side gutter across title/overview/sections/brief/search/footer.
                assert page.evaluate("""(()=>{const pad=sel=>{const c=getComputedStyle(document.querySelector(sel));return [c.paddingLeft,c.paddingRight,c.marginLeft,c.marginRight]};const gutter=sel=>JSON.stringify(pad(sel))===JSON.stringify(['16px','16px','0px','0px']);const cell=document.querySelector('.scroll th:first-child');return pad('#page-heading')[0]==='16px'&&gutter('#overview')&&gutter('#stocks')&&gutter('#search-pane')&&gutter('#daily-brief')&&gutter('.page-footer')&&getComputedStyle(document.querySelector('.page-settings')).paddingLeft==='16px'&&getComputedStyle(document.querySelector('#cards .quote')).paddingLeft==='4px'&&getComputedStyle(document.querySelector('#settingsDialog')).paddingLeft==='20px'&&(!cell||getComputedStyle(cell).paddingLeft==='0px')})()""")
            assert page.evaluate("""() => {
                const tabs = [...document.querySelectorAll("#macro .segments button[aria-pressed=true]")];
                return tabs.length===2 && new Set(tabs.map(el=>getComputedStyle(el).backgroundColor)).size===1;
            }""")
            first='#cards'
            assert page.locator(first).bounding_box()['y'] < height
            assert page.evaluate("""() => {
                const rects = Array.from(document.querySelectorAll('.dot, #pins summary'))
                    .filter(e=>parseFloat(getComputedStyle(e).opacity||'1')>0.2)
                    .map(e=>e.getBoundingClientRect()).filter(r=>r.width);
                return rects.every((r,i)=>r.left>=0 && r.right<=innerWidth && rects.slice(i+1).every(
                    s=>r.right<=s.left||s.right<=r.left||r.bottom<=s.top||s.bottom<=r.top))
            }""")
            page.screenshot(path=out/f'{width}-{mode}.png')
            visit('stocks')
            page.locator('#stocks').scroll_into_view_if_needed()
            page.evaluate("document.querySelector('#stocks').scrollIntoView()")
            page.screenshot(path=out/f'{width}-{mode}-markets.png')
            assert page.locator('.insights #briefing + #sentiment').count()==1
            if page.evaluate("!document.querySelector('#briefing').hidden"):
                visit('briefing')
            page.wait_for_timeout(100)
            page.screenshot(path=out/f'{width}-{mode}-insights.png')
            if page.locator('#briefing').is_visible():
                assert page.locator('#briefing h2').bounding_box()['y'] >= 0
            for section in ['briefing','sentiment']:
                if not page.locator('#'+section).evaluate('el=>el.hidden'):
                    visit(section)
                block = page.locator('#'+section)
                if block.is_visible() and width in (390,1440):
                    block.screenshot( path=out/f'{width}-{mode}-{section}.png')
            visit('sentiment')
            assert not page.locator('.sentiment-asset').count()
            assert page.locator('.comp-row:visible').count()==page.evaluate('Object.values(snapshot.sentiment).reduce((n,s)=>n+(s?.components?.length||0),0)')
            if page.evaluate('!!snapshot.sentiment.crypto'):
                assert page.locator('#crypto-history .end-label').is_visible()
            if width < 600:
                assert page.locator('.segments button:visible,select:visible').evaluate_all('els=>els.every(el=>el.offsetHeight<=36)')
            page.evaluate('scrollTo(0,0)')
        visit('chart')
        page.locator('#chart .comparison').nth(2).wait_for()
        assert page.locator('#chart .bar').count()==27
        if width in (390,1440):
            page.locator('#chart').screenshot(path=out/f'{width}-periods.png')
        page.locator('#chart .groups button').first.click()
        page.locator('#chart .instruments button[value=ETH]').click()
        page.locator('#chart .instruments button[value=ETH][aria-pressed=true]').wait_for()
        assert page.locator('#chart .comparison').count()==2
        page.locator('#chart .groups button').first.click()
        page.locator('#chart .comparison').nth(2).wait_for()
        assert page.locator('#stocks .end-label').count()
        visit('news')
        assert page.evaluate("""()=>{const tags=[...document.querySelectorAll('#news .feed article .important')];const arts=[...document.querySelectorAll('#news .feed article')];return !tags.length||arts.slice(0,tags.length).every(a=>a.querySelector('.important'))}""")
        visit('stocks')
        page.evaluate('scrollTo(0, innerHeight*0.4)')
        page.wait_for_selector('#toTop',state='hidden')
        page.evaluate('scrollTo(0, 2*innerHeight)')
        page.locator('#toTop').click()
        page.wait_for_function('scrollY===0')
        assert page.locator('#toTop').is_hidden()
        visit('rates')
        tabs=page.locator('#rates .rate-tabs button')
        assert tabs.count()==11
        for tab in tabs.all():
            if tab.is_disabled():
                continue
            key=tab.get_attribute('value')
            tab.click()
            page.wait_for_selector(f'#rates input[data-key="{key}"]:checked')
            assert tab.get_attribute('aria-pressed')=='true'
            assert tab.inner_text() in page.locator('#rates .focus h3').inner_text()
        page.locator('#rates .rate-tabs button[value=DGS10]').click()
        page.wait_for_selector('#rates input[data-key=DGS10]:checked')
        page.goto(url,wait_until='networkidle')
        visit('macro')
        for region in ['美国','中国']:
            page.locator(f'#macro .regions button[value="{region}"]').click()
            assert page.locator('#macro .regions [aria-pressed=true]').inner_text()==region
        visit('news')
        assert not page.locator('#news .range').is_visible()
        visit('predictions')
        ends=page.locator('#predictions time').evaluate_all('els=>els.map(el=>el.dateTime)')
        assert ends==sorted(ends)
        if width in (1440,390):
            for section in ['predictions','rates','macro']:
                visit(section)
                panel=page.locator('#'+section)
                if panel.is_visible():
                    canvas=panel.locator('canvas').first
                    if canvas.is_visible():
                        canvas.hover()
                        tip=panel.locator('output').first
                        assert tip.is_visible() and tip.locator('time').count()==1
                        assert tip.locator('strong').count()>=1
                        assert tip.bounding_box()['x']+tip.bounding_box()['width']<=width
                        assert '收益率 / 利率' not in tip.inner_text()
                        if section=='rates' and panel.locator('.secondary canvas').count():
                            panel.locator('.secondary canvas').hover()
                            assert panel.locator('.secondary output strong').first.inner_text().endswith('BP')
                            page.screenshot(path=out/f'{width}-hover.png')
                    panel.screenshot(path=out/f'{width}-{section}.png')
            page.locator('#settings').click()
            assert page.evaluate("(()=>{const g=document.querySelector('#settingsDialog .settings-group'),r=document.querySelector('#settingsDialog .settings-row'),c=getComputedStyle(g),rc=getComputedStyle(r);const sep=getComputedStyle(document.querySelector('#settingsDialog .settings-row+.settings-row'),'::before');return c.borderTopLeftRadius==='32px'&&c.paddingLeft==='0px'&&rc.paddingLeft==='16px'&&rc.paddingRight==='16px'&&sep.left==='16px'&&sep.right==='0px'&&(()=>{const x=getComputedStyle(document.querySelector('#settingsClose'));return x.backgroundColor==='rgb(242, 242, 247)'&&x.borderTopColor==='rgb(229, 229, 234)'&&x.boxShadow==='none'})()})()")
            page.locator('#haptic').uncheck()
            assert not page.evaluate("JSON.parse(localStorage.getItem('atlas-haptic'))")
            page.locator('#haptic').check()
            page.locator('#clickTone').uncheck()
            assert page.locator('#snapPages').is_hidden()
            assert page.evaluate("getComputedStyle(document.documentElement).scrollSnapType==='none'")
            page.locator('#clickTone').check()
            page.locator('#settingsDone').click()
            assert page.locator('#settingsDialog[open]').count()==0
            page.evaluate('scrollTo(0,0)')
        print('Checking data',width,flush=True)
        keys = page.evaluate('Object.keys(snapshot.quotes).sort()')
        visible = page.locator('tbody input[data-key]').evaluate_all('els=>els.map(e=>e.dataset.key).sort()')
        assert not page.locator('tbody tr[hidden],button.expand,.focus .meta,.focus h3 small').count()
        assert keys == visible, set(keys)-set(visible)
        if page.evaluate('!!snapshot.briefing && Date.now()-Date.parse(snapshot.briefing.generatedAt)<25*3600000'):
            visit('briefing')
            assert page.locator('#briefing').is_visible()
        visit('overview')
        for key, module in [('NIKKEI','stocks'),('BTC','crypto'),('XAUUSD','oil'),('DEXCHUS','fx')]:
            if not page.evaluate('k=>!!snapshot.quotes[k]', key):
                print('Missing, skipped',key)
                continue
            print(width,key,module,flush=True)
            if key == 'NIKKEI':
                page.evaluate('globeState.paused=true;syncGlobe(0)')
                dot = page.locator('.dot[data-go="NIKKEI"]')
                dot.hover()
                assert page.locator('#mapTip').is_visible()
                assert '日经225' in page.locator('#mapTip').inner_text()
            page.locator(f'.dot[data-go="{key}"], .quote[data-go="{key}"]').click()
            page.wait_for_function('([id,k])=>location.hash==="#"+id+"/"+k && document.getElementById(id).querySelector("input[data-key="+k+"]:checked")!==null',arg=[module,key])
            page.go_back()
            page.wait_for_function('!location.hash')
            page.evaluate('scrollTo(0,0);globeState.paused=false')
        L = page.locator
        page.set_default_timeout(6000)
        if width == 1440 and len(keys)>=5:
            assert L("#cards").evaluate("el=>el.getBoundingClientRect().bottom") <= height
            visit('stocks')
            L("#stocks").evaluate("el=>el.scrollIntoView()")
            box = L('#stocks tbody tr').nth(2).bounding_box()
            assert box['y']+box['height']<=height,box
        if 'DOW' not in keys:
            print('No DOW quote for this build')
            page.close()
            continue
        page.goto(url+'#stocks/DOW',wait_until='networkidle')
        page.reload(wait_until='networkidle')
        page.wait_for_selector('#stocks.solo .headline')
        page.wait_for_function("document.querySelector('#stocks .focus img')?.naturalWidth>0")
        assert not page.locator('[data-home]').count()
        for mode in ['light','dark']:
            page.evaluate('theme',mode)
            page.wait_for_timeout(150)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            y=L('#stocks').bounding_box()['y']
            assert 10<=y<=18,y
            if L('#stocks canvas').count():
                chart=L('#stocks canvas').bounding_box()
                assert chart['y']+chart['height']<=height,chart
                assert '价格走势（点）' in L('#stocks .legend').inner_text()
            page.screenshot(path=out/f'{width}-{mode}-DOW.png')
        if width in (1440,390) and {'DOW','SP500','NASDAQ'}<=set(keys):
            L('#stocks [data-compare]').click()
            for k in ['SP500','NASDAQ']:
                L('#query').fill(k)
                L('#matches button').first.click()
            page.keyboard.press('Escape')
            page.wait_for_selector('#stocks input[data-key="NASDAQ"]:checked')
            if L('#stocks canvas').count():
                assert '区间累计涨跌' in L('#stocks .legend').inner_text()
                for k in ['SP500','NASDAQ','DOW']:
                    assert page.evaluate("assets['"+k+"'].name") in L('#stocks .legend').inner_text()
            page.screenshot(path=out/f'{width}-compare.png')
            L('#stocks .ai').click()
            page.wait_for_timeout(200)
            assert L('#stocks aside').is_visible()
            page.screenshot(path=out/f'{width}-AI.png')
            L('#stocks .ai').click()
            for k in ['SP500','NASDAQ']:
                L('#stocks input[data-key="'+k+'"]').click()
            page.wait_for_selector('#stocks.solo .headline')
            for v in ['90','30','7']:
                L(f'#stocks .periods button[value="{v}"]').click()
                assert L('#stocks .periods [aria-pressed=true]').get_attribute('value')==v
            assert L('#stocks .range').input_value()=='7'
            assert L('#stocks input:checked').count()==1
            L('#stocks input[data-key=DOW]').click()
            L('#stocks [data-restore]').click()
        assert not errors, errors
        page.close()
server.shutdown()


