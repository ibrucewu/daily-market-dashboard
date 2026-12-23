// Presentation and navigation for the shared market panels.
const aliases={DOW:['道指','道琼斯','DJI','Dow Jones'],NASDAQ:['纳斯达克','纳指','IXIC'],SP500:['标普500','标普 500','S&P 500','SPX'],NIKKEI:['日经225','日经指数'],BTC:['比特币','BTC'],XAUUSD:['黄金现货','现货黄金','XAU/USD'],DEXCHUS:['美元兑人民币','USD/CNY','在岸人民币']}
const marketOf=k=>Object.keys(lists).find(id=>lists[id].some(([code])=>k===code))
const price=(k,v)=>number(v,formatPrice(v,k).split('.')[1]?.length??2)
const palette=()=>Array.from({length:5},(_,i)=>getComputedStyle(main).getPropertyValue('--c'+i).trim())

function spark(pts,live){
  if(!pts||pts.length<2)return ''
  const vals=pts.map(a=>a[1]),min=Math.min(...vals),span=Math.max(...vals)-min
  const y=v=>span?25-22*(v-min)/span:14
  const path=pts.map(([d,v],i)=>(!i||Date.parse(d)-Date.parse(pts[i-1][0])>5*day?'M':'L')+(3+i*84/(vals.length-1)).toFixed(1)+' '+y(v).toFixed(1)).join(' ')
  const dir=vals.at(-1)>vals[0]?'up':vals.at(-1)<vals[0]?'down':''
  return `<span class="spark-wrap ${dir}"><svg class="spark ${dir}" viewBox="0 0 90 28" preserveAspectRatio="none" aria-label="区间走势"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.7" vector-effect="non-scaling-stroke"/></svg><i class="spark-dot" style="left:96.7%;top:${(y(vals.at(-1))/28*100).toFixed(1)}%"></i></span>`
}
function masthead(){
  const d=today()
  $('#date').textContent=stamp(new Date())
  const changes=lists.stocks.map(([k])=>snapshot.quotes[k]?.returns?.['1D']).filter(Number.isFinite)
  const up=changes.filter(v=>v>0).length,down=changes.filter(v=>v<0).length
  $('#breadth').innerHTML=changes.length?`<b class="up">↑ ${up} 涨</b><b class="down">↓ ${down} 跌</b><span>${changes.length-up-down} 平</span>`:''
  for(const btn of all('.quote')){
    const k=btn.dataset.go,q=snapshot.quotes[k]
    const unit={BTC:'USD',XAUUSD:'USD',DEXCHUS:'CNY'}[k]
    const original=price(k,q?.price)+' '+unit
    const estimate=referencePrice(k)
    btn.title=original+' · '+(q?.asOf||'暂无报价')+' · 缺少同源滚动 24 小时基准'
    btn.innerHTML=`<span>${{BTC:'BTC/USDT',XAUUSD:'黄金现货',DEXCHUS:'USD/CNY'}[k]}</span>
      <strong>${estimate||price(k,q?.price)}<small>${estimate?currency:unit}</small></strong>
      <small class="original">${estimate?original:''}</small>
      <div>${q?change(q.returns['1D'],k):'暂无报价'}<small>${q?.dataStatus==='stale'?'上期 · ':''}日变动</small></div>`
    const trend=document.createElement('div')
    trend.className='card-trend'
    trend.textContent=q?'加载中…':'暂无走势'
    btn.append(trend)
    if(q)seriesFor(k).then(pts=>{
      const recent=pts?.filter(([d])=>d<q.asOf).slice(-21)||[]
      recent.push([q.asOf,q.price])
      trend.innerHTML=spark(recent,q.dataStatus!=='stale')||'历史数据不足'
    })
  }
}
function describe(p){
  const key=p.keys.length===1?p.keys[0]:null
  const q=snapshot.quotes[key],el=p.el
  const focus=el.querySelector('.focus')
  if(!focus)return
  focus.hidden=false
  el.classList.toggle('solo',!!key)
  if(!key){
    focus.innerHTML=p.keys.map(k=>{
      const quote=snapshot.quotes[k]
      return `<div class="compare-price"><strong>${esc(assets[k].name)}</strong><span>${price(k,quote?.price)} <small>${esc(assets[k].unit)}</small></span><div>${change(quote?.returns['1D'],k)} <small>${quote?.dataStatus==='stale'?'上期':'日变动'}</small></div></div>`
    }).join('')||'勾选下方资产查看走势'
    return
  }
  const item=assets[key]
  const name=key==='DOW'?'道琼斯工业平均指数':item.name
  const icon=({stocks:'equity',crypto:'coin',fx:'cash',rates:'bank',oil:/OIL|WTI|BRENT/.test(key)?'barrel':'gold'})[p.id]
  focus.innerHTML=`<h3><img src="${icon}.svg" alt="" width="32" height="32">${esc(name)}</h3>`
  if(!q){focus.insertAdjacentHTML('beforeend','<p>该资产暂无可核实报价</p>');return}
  const v=q.change
  const diff=Number.isFinite(v)&&!isRate(key)?(v>0?'+':v<0?'-':'')+price(key,Math.abs(v)):''
  focus.insertAdjacentHTML('beforeend',`<div class="headline"><strong>${price(key,q.price)} <small>${item.unit}</small></strong>
    <span class="${v>0?'up':v<0?'down':''}">${diff}</span> ${change(q.returns['1D'],key)} <small>${p.id==='stocks'?'较前收':'日变动'}</small></div>
    ${q.dataStatus==='stale'?`<small>沿用上期 · ${esc(q.asOf)}</small>`:''}
    <div class="metrics">${[['7D','近7日'],['1M','近1月'],['3M','近3月'],['YTD','年初至今']].map(([r,n])=>`<span>${n} ${change(q.returns[r],key)}</span>`).join('')}</div>`)
}
const limitText='最多对比5项，请先移除一项'
function changeKeys(p,keys){
  p.keys=keys
  if(p.id==='stocks'&&keys.some(k=>!stockList(p).some(([id])=>id===k)))p.category.value='全部'
  return update(p)
}
function quoteTable(p,items,rows,common){
  const keys=p.keys
  const showSize=p.id==='fx'&&snapshot.moneyRanking||p.id==='crypto'&&Object.keys(snapshot.caps||{}).length
  const entries=[]
  for(const [k,name] of items){
    const q=snapshot.quotes[k]
    if(!q)continue
    const idx=keys.indexOf(k),r=rows[k]
    const box=`<label><input type="checkbox" data-key="${k}" aria-label="对比 ${name}" ${idx>=0?'checked':''}></label>`
    const label=`${box}<button data-single="${k}">${name}</button>`
    const detail=`<button class="asset" data-id="${k}" title="查看来源和九周期">${price(k,q.price)} <small>${assets[k].unit||assets[k].rawUnit||''}</small>${referenceLabel(k)}${q.dataStatus==='stale'?' · 上期':''}</button>`
    const fixed=['7D','1M','YTD','WTD','14D','3M','6M','1Y'].map(t=>change(q.returns[t],k))
    const size=p.id==='fx'?snapshot.moneyRanking?.usd[q.symbol.slice(0,3)]:snapshot.caps?.[k]
    const extra=showSize?[size?`<span data-value="${size}">${formatUsdCompact(size)}</span>`:'—']:[]
    entries.push([k,label,detail,...extra,change(q.returns['1D'],k),...fixed.slice(0,3),spark(r.pts,r.status==='ok'&&p.range.value!=='custom'),...fixed.slice(3)])
  }
  table(p,['对比　名称','最新价',...(showSize?[p.id==='fx'?'广义货币（美元）':'市值（美元）']:[]),'日涨跌','7日','1月','YTD','走势','本周','14天','3月','6月','12月'],entries)
  for(const tr of all('tbody tr',p.body)){
    const k=tr.dataset.key,i=keys.indexOf(k)
    if(i>=0){tr.classList.add('picked');tr.style.setProperty('--series','var(--c'+i+')')}
    tr.onmouseenter=()=>{p.plot.active=k;p.plot.redraw?.()}
    tr.onmouseleave=()=>{p.plot.active=null;p.plot.redraw?.()}
    tr.querySelector('input').onchange=e=>{
      if(e.target.checked&&keys.length>=5){e.target.checked=false;notify(limitText);return}
      const left=tr.closest('.scroll').scrollLeft
      const before=scrollY
      changeKeys(p,e.target.checked?[...keys,k]:keys.filter(id=>id!==k)).then(()=>{
        const input=p.body.querySelector('input[data-key="'+k+'"]')
        if(!input)return
        notify('调整成功')
        input.closest('.scroll').scrollLeft=left
        input.focus({preventScroll:true})
        window.scrollTo({top:before,behavior:'instant'})
      })
    }
  }
}
function marketPlot(p,rows,lines){
  const keys=p.keys,multi=keys.length>1&&!isRate(keys[0])
  const common=new Map()
  let points=keys.map(k=>new Map(rows[k]?.pts||[]))
  const dates=points.length?[...points[0].keys()].filter(d=>points.every(s=>s.has(d))):[]
  const first=dates[0],last=dates.at(-1)
  if(first&&last){
    p.coverage.textContent=''
    if(!multi&&keys.length===1&&last!==snapshot.quotes[keys[0]]?.asOf)p.coverage.textContent=last+' 期末 '+price(keys[0],points[0].get(last))+(assets[keys[0]].unit?' '+assets[keys[0]].unit:'')
  }
  if(!keys.length){
    p.plot.innerHTML='选择资产查看走势　<button data-restore>恢复默认</button>'
    p.coverage.textContent=''
  }else if(dates.length<2||multi&&points.some(s=>!s.get(first))){
    p.plot.textContent=multi?'共同有效观测不足两个或起点为零，请调整周期或移除资产。':'区间内不足两个观测点，仅展示明细。'
  }else{
    keys.forEach((k,i)=>{
      const s=points[i]
      const pts=dates.map(d=>[d,multi?(s.get(d)/s.get(first)-1)*100:s.get(d)])
      if(multi)common.set(k,pts.at(-1)[1])
      lines.push({key:k,name:assets[k].name,points:pts,prices:multi?dates.map(d=>[d,s.get(d)]):null,delta:multi?common.get(k):rows[k]?.delta})
    })
    if(p.id!=='rates')plot(p.plot,lines,multi?'区间累计涨跌（%）':'价格走势（'+assets[keys[0]].unit+'）',p.id==='crypto'&&!multi?'area':'line')
  }
  return common
}
function openFinder(p,inline=false){
  const dlg=$('#finder'),query=$(inline?'#inline-query':'#query'),list=$(inline?'#inline-matches':'#matches')
  dlg.classList.toggle('search-page',!p)
  async function openResult(hash){
    if(!inline)dlg.close()
    if(inline&&query.value.trim()){const value=query.value.trim();save('atlas-recent-search',[value,...read('atlas-recent-search',[]).filter(x=>x!==value)].slice(0,8))}
    await navigate(hash,true)
    await refresh()
  }
  let scope='all'
  const renderList=()=>{
    const term=query.value.trim().toLowerCase()
    const match=s=>s.toLowerCase().includes(term)
    $('#finderTitle').textContent=p?'添加对比 · '+p.keys.length+' / 5':'搜索市场、模块及快讯'
    list.replaceChildren()
    function option(name,run,disabled=false,sub=''){
      const b=document.createElement('button');b.disabled=disabled
      const label=document.createElement('span');label.className='result-label';label.textContent=name;b.append(label)
      if(sub){const small=document.createElement('small');small.textContent=sub;b.append(small)}
      b.onclick=run;list.append(b);return b
    }
    if(inline&&!term){
      const recent=read('atlas-recent-search',[])
      if(recent.length){
        const head=document.createElement('div');head.className='recent-head'
        const title=document.createElement('h3');title.textContent='最近搜索'
        const clear=document.createElement('button');clear.className='recent-clear';clear.textContent='清除'
        clear.onclick=()=>{save('atlas-recent-search',[]);renderList();query.focus()}
        head.append(title,clear);list.append(head)
        for(const value of recent)option(value,()=>{query.value=value;renderList();query.focus()})
      }
      const cats=document.createElement('div');cats.className='search-cats'
      for(const [name,hash,color,icon] of [['全球','#global','#34c759','<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.6 4 5.7 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.7-4-9s1.3-6.4 4-9Z"/>'],
        ['亚盘','#asia','#007aff','<path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 5V2.5M5.6 7.6 3.8 5.8M18.4 7.6l1.8-1.8M2.5 21h19M6 17h12"/>'],
        ['加密货币','#crypto','#ff9500','<path d="M9 4v16M9 4h5.5a3.5 3.5 0 0 1 0 7H9m0 0h6.5a3.5 3.5 0 0 1 0 7H9M12 2.5V4m0 16v1.5"/>'],
        ['商品','#oil','#ff3b30','<path d="M7 9h10l2 7H5L7 9Z"/><path d="M9.5 9 11 4h2l1.5 5M5 20h14"/>'],
        ['外汇','#fx','#32ade6','<path d="M7 5v14M4.5 8.5 7 5l2.5 3.5M17 19V5m-2.5 10.5L17 19l2.5-3.5"/>'],
        ['国债','#rates','#00c7be','<circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="16.5" r="3"/><path d="M18.5 5.5 5.5 18.5"/>'],
        ['宏观','#macro','#ff2d55','<path d="M4 20h16"/><path d="M7 20v-6M12 20V8M17 20v-9" stroke-width="3"/>'],
        ['预测市场','#predictions','#30b0c7','<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>']]){
        const card=document.createElement('button');card.className='search-cat';card.style.background=color
        card.innerHTML='<span>'+name+'</span><svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icon+'</svg>'
        card.onclick=()=>openResult(hash);cats.append(card)
      }
      list.append(cats)
      const title=document.createElement('h3');title.textContent='热门市场';list.append(title)
    }
    let resultCount=0
    if(inline&&term){const sug=document.createElement('div');sug.className='search-suggest';sug.innerHTML='<span class="ui-icon" style="--icon:url(search.svg)" aria-hidden="true"></span>';const t=document.createElement('span');t.textContent=query.value.trim();sug.append(t);list.append(sug)}
    for(const [k] of (inline&&scope==='news'?[]:(lists[p?.id]||Object.values(lists).flat()))){
      const q=snapshot.quotes[k]
      if(!q)continue
      if(p&&marketOf(k)!==p.id||!match([k,q.symbol,q.name,assets[k].name,...aliases[k]||[]].join(' ')))continue
      const on=p?.keys.includes(k)
      option((on?'✓ ':'')+assets[k].name,()=>{
        if(p){changeKeys(p,on?p.keys.filter(v=>v!==k):[...p.keys,k]);renderList();query.focus()}
        else openResult('#'+marketOf(k)+'/'+k)
      },!!p&&!on&&p.keys.length>=5,String(q.symbol||'').replace(/^\^/,''));resultCount++
    }
    if(p?.keys.length>=5)list.prepend(limitText)
    if(!p){
      if(scope!=='news'&&inline&&match('简报 Daily Brief')){option('简报',()=>openResult('#daily-brief'));resultCount++}
      for(const id of defaults){
        const name=$('#'+id+' h2')?.textContent||(id==='stocks'?'全球市场':'总览')
        
        if(scope!=='news'&&match(name)){option(name,()=>openResult('#'+id),false,'模块');resultCount++}
      }
      const seenNews=new Set();for(const n of snapshot.news||[]){const k=String(n.titleZh||n.title||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');if(k&&!seenNews.has(k)&&seenNews.add(k)&&scope!=='market'&&match(n.titleZh||n.title)&&n.url?.startsWith('https://')){option(n.titleZh||n.title,()=>window.open(n.url,'_blank','noopener'),false,'快讯');resultCount++}}
    }
    if(inline&&term&&!resultCount){
      const empty=document.createElement('div');empty.className='search-empty'
      empty.innerHTML='<span class="ui-icon" style="--icon:url(search.svg)" aria-hidden="true"></span>'
      const h=document.createElement('strong');h.textContent=`未找到“${query.value.trim()}”的相关结果`
      const sub=document.createElement('small');sub.textContent='检查拼写或尝试新搜索词。'
      empty.append(h,sub);list.append(empty)
    }else if(!list.childNodes.length)list.textContent='未找到该资产'
  }
  if(inline){
    const clear=$('#searchClear')
    const syncClear=()=>{clear.hidden=!query.value}
    query.onfocus=()=>document.body.classList.add('search-focus')
    query.onblur=()=>setTimeout(()=>{if(document.activeElement!==query)document.body.classList.remove('search-focus')},120)
    clear.onclick=()=>{query.value='';syncClear();renderList();query.focus()}
    const cancel=$('#searchCancel'),scopeEl=$('#searchScope')
    const syncFocus=()=>{const on=document.body.classList.contains('search-focus');cancel.hidden=!on;scopeEl.hidden=!on;if(on){initSegmented();setTimeout(()=>window.dispatchEvent(new Event('resize')),60)}}
    query.addEventListener('focus',()=>setTimeout(syncFocus,0))
    query.addEventListener('blur',()=>setTimeout(syncFocus,160))
    cancel.onclick=()=>{query.value='';syncClear();renderList();query.blur();document.body.classList.remove('search-focus');syncFocus()}
    if(window.visualViewport&&!window.__kbBound){
      window.__kbBound=true
      const vv=window.visualViewport
      const syncKb=()=>{
        const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop)
        document.documentElement.style.setProperty('--kb',kb+'px')
        document.body.classList.toggle('keyboard-open',kb>120&&document.body.classList.contains('search-focus'))
      }
      vv.addEventListener('resize',syncKb);vv.addEventListener('scroll',syncKb)
    }
    for(const b of scopeEl.querySelectorAll('button'))b.onclick=()=>{scope=b.dataset.scope;for(const x of scopeEl.querySelectorAll('button'))x.setAttribute('aria-pressed',x===b);renderList();query.focus()}
    query.addEventListener('input',syncClear);syncClear()
  }
  if(!inline)query.value='';query.oninput=renderList;renderList();if(!inline){dlg.showModal();query.focus()}
}

const hideKey=()=>layoutKey()+'-hidden'
let hiddenIds=[],temporary=null
function visibility(ids,show=null){
  hiddenIds=Array.isArray(ids)?ids.filter(k=>defaults.includes(k)):[]
  temporary=show
  for(const id of defaults){
    const el=document.getElementById(id)
    el.classList.toggle('concealed',hiddenIds.includes(id)&&id!==show)
    el.querySelector('.pin-module')?.remove()
    if(hiddenIds.includes(id)&&id===show){
      const b=document.createElement('button')
      b.className='pin-module';b.textContent='临时查看 · 固定显示'
      b.onclick=()=>{visibility(hiddenIds.filter(k=>k!==id));save(hideKey(),hiddenIds)}
      el.prepend(b)
    }
  }
  $('#modules').replaceChildren()
  for(const id of defaults){
    const label=document.createElement('label'),box=document.createElement('input')
    label.dataset.module=id
    box.type='checkbox';box.checked=!hiddenIds.includes(id)
    box.onchange=()=>visibility(box.checked?hiddenIds.filter(k=>k!==id):[...hiddenIds,id])
    label.append(box,$('#'+id+' h2')?.textContent||(id==='stocks'?'全球市场':'总览'))
    $('#modules').append(label)
  }
}
function matchingNews(items,keys){
  return items.filter(n=>keys.some(k=>(aliases[k]||[assets[k].name]).some(word=>(n.title+' '+(n.summary||'')).toLowerCase().includes(word.toLowerCase()))))
}
let activePanel=null,newsData=[],pendingNews=null
function related(p,start=p.start.value,end=p.end.value){
  if(p!==activePanel||pendingNews&&p.lastNewsKey===JSON.stringify([p.keys,start,end]))return
  p.lastNewsKey=JSON.stringify([p.keys,start,end])
  news.linked=p.keys.length?{keys:p.keys.slice(),start,end}:null
  update(news)
}
const newsTitleKey=n=>String(n.titleZh||n.title||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')
function readNews(data){
  const seen=new Set(),incoming=(data.news||[]).filter(n=>{const k=newsTitleKey(n);return k&&!seen.has(k)&&seen.add(k)})
  const known=new Set(newsData.map(newsTitleKey)),fresh=incoming.filter(n=>!known.has(newsTitleKey(n)))
  if(newsData.length&&fresh.length){
    pendingNews=incoming
    $('#incoming').hidden=false
    $('#incoming').textContent='有 '+fresh.length+' 条新消息'
  }else newsData=incoming
}
function syncAnchor(){
  const top=16
  document.documentElement.style.setProperty('--offset',top+'px')
  return top
}
const pageGroups={
  home:['overview','briefing','sentiment','news'],
  asia:['stocks','cnrates'],
  global:['stocks','crypto','oil','fx','rates','chart','macro','predictions'],
  'daily-brief':[],search:[]
}
const pageNames={home:['首页',''],global:['全球',''],asia:['亚盘',''],'daily-brief':['简报',''],search:['搜索','']}
let closeNav=()=>{}
/* Liquid Glass nav: sliding lens indicator + drag-to-select (Apple Music style). */
let navLens=null,navLensPlaced=false,navDrag=null,navSuppressClick=false
const navTabs=()=>all('.v5-nav a')
const navVertical=()=>getComputedStyle($('.v5-nav')).flexDirection==='column'
function placeLens(tab,animate=true){
  if(!navLens||!tab)return
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  navLens.classList.toggle('no-anim',!animate||reduced||!navLensPlaced)
  navLens.style.width=tab.offsetWidth+'px'
  navLens.style.height=tab.offsetHeight+'px'
  navLens.style.transform=`translate(${tab.offsetLeft}px,${tab.offsetTop}px)`
  navLens.classList.add('placed')
  if(!navLensPlaced){navLensPlaced=true;requestAnimationFrame(()=>navLens.classList.remove('no-anim'))}
}
function activeTab(){return navTabs().find(a=>a.classList.contains('active'))}
function previewTab(tab){
  for(const a of navTabs())a.classList.toggle('preview',a===tab)
  if(tab&&navDrag&&navDrag.preview!==tab){
    navDrag.preview=tab
    const haptic=$('#haptic')
    if(haptic?.checked&&navigator.vibrate){try{navigator.vibrate(5)}catch{}}
  }
}
function initNavLens(){
  const nav=$('.v5-nav');navLens=$('.nav-indicator',nav)
  if(!nav||!navLens)return
  placeLens(activeTab()||navTabs()[0],false)
  nav.addEventListener('dragstart',e=>e.preventDefault())
  nav.addEventListener('pointerdown',e=>{
    if(e.button>0||e.pointerType==='mouse'&&e.buttons!==1)return
    const tab=e.target.closest('a');if(!tab)return
    navDrag={id:e.pointerId,x:e.clientX,y:e.clientY,dragging:false,preview:null}
  })
  nav.addEventListener('pointermove',e=>{
    if(!navDrag||e.pointerId!==navDrag.id)return
    const vertical=navVertical()
    const delta=vertical?e.clientY-navDrag.y:e.clientX-navDrag.x
    if(!navDrag.dragging){
      if(Math.abs(delta)<8)return
      navDrag.dragging=true;nav.classList.add('dragging')
      try{nav.setPointerCapture(e.pointerId)}catch{}
    }
    e.preventDefault()
    const tabs=navTabs(),rect=nav.getBoundingClientRect()
    const first=tabs[0],last=tabs.at(-1)
    const size=vertical?first.offsetHeight:first.offsetWidth
    const minC=(vertical?first.offsetTop:first.offsetLeft)+size/2
    const maxC=(vertical?last.offsetTop:last.offsetLeft)+size/2
    const pos=vertical?e.clientY-rect.top:e.clientX-rect.left
    const center=Math.max(minC,Math.min(maxC,pos))
    const cross=vertical?first.offsetLeft:first.offsetTop
    navLens.classList.add('no-anim')
    navLens.style.width=(vertical?first.offsetWidth:size)+'px'
    navLens.style.height=(vertical?size:first.offsetHeight)+'px'
    navLens.style.transform=vertical?`translate(${cross}px,${center-size/2}px) scale(1.1)`:`translate(${center-size/2}px,${cross}px) scale(1.12)`
    let nearest=tabs[0],best=1e9
    for(const a of tabs){const c=(vertical?a.offsetTop:a.offsetLeft)+size/2;const d=Math.abs(c-center);if(d<best){best=d;nearest=a}}
    previewTab(nearest)
  })
  const endDrag=(e,cancelled)=>{
    if(!navDrag||e.pointerId!==navDrag.id)return
    const wasDragging=navDrag.dragging,target=navDrag.preview
    navDrag=null;nav.classList.remove('dragging');previewTab(null)
    navLens.classList.remove('no-anim')
    if(!wasDragging)return
    navSuppressClick=true;setTimeout(()=>navSuppressClick=false,350)
    if(cancelled||!target){placeLens(activeTab());return}
    placeLens(target)
    if(target.dataset.page!==document.body.dataset.page)location.hash=target.getAttribute('href')
  }
  nav.addEventListener('pointerup',e=>endDrag(e,false))
  nav.addEventListener('pointercancel',e=>endDrag(e,true))
  nav.addEventListener('click',e=>{
    if(navSuppressClick){e.preventDefault();e.stopPropagation();return}
    const tab=e.target.closest('a');if(tab)placeLens(tab)
  },true)
  let resizeTimer
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!navDrag?.dragging)placeLens(activeTab(),false)},60)})
  document.fonts?.ready.then(()=>{if(!navDrag?.dragging)placeLens(activeTab(),false)})
}

function mark(id,key){
  const current=pageGroups[id]?id:id==='stocks'?(panels.stocks?.category?.value==='亚太'?'asia':'global'):id==='cnrates'?'asia':pageGroups.home.includes(id)?'home':'global'
  document.body.dataset.page=current
  for(const a of all('.v5-nav a')){
    const active=a.dataset.page===current
    a.classList.toggle('active',active)
    if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
  }
  if(navLens&&!navDrag?.dragging)placeLens(activeTab())
  if(typeof initSegmented==='function')initSegmented()
}

/* Right TOC tick nav (Web only, Framer dynamic side nav style):
   small horizontal ticks; current module is a blue tick + title;
   hovering expands all titles and magnifies ticks near the
   cursor; click jumps to the module. */
const tocLabels={overview:'总览',stocks:'股票市场',briefing:'AI 数据小结',sentiment:'市场恐贪指标',news:'今日快讯',crypto:'加密货币',oil:'贵金属与原油',fx:'外汇兑人民币',rates:'美国国债',cnrates:'中国国债',chart:'周期涨跌',macro:'宏观经济',predictions:'预测市场'}
let tocEl=null,tocItems=[],tocTicking=false
function tocTargets(pageId,ids){
  if(pageId==='daily-brief')return all('#daily-brief #report section[id^="section-"]').map(el=>({el,label:el.querySelector('h2')?.textContent.trim()||el.id}))
  return (ids||[]).map(id=>document.getElementById(id)).filter(el=>el&&!el.hidden).map(el=>({el,label:tocLabels[el.id]||el.querySelector('h2')?.textContent.trim()||el.id}))
}
function syncToc(pageId,ids){
  if(!tocEl){
    tocEl=document.createElement('nav');tocEl.className='toc-nav';tocEl.setAttribute('aria-label','本页导航')
    document.body.append(tocEl)
    tocEl.addEventListener('mousemove',e=>{
      for(const b of tocItems){
        const r=b.getBoundingClientRect(),d=Math.abs(e.clientY-(r.top+r.height/2))
        const s=1+0.9*Math.exp(-(d*d)/(2*36*36))
        b.style.setProperty('--toc-scale',s.toFixed(3))
      }
    })
    tocEl.addEventListener('mouseleave',()=>tocItems.forEach(b=>b.style.removeProperty('--toc-scale')))
    new MutationObserver(()=>{if(document.body.dataset.page==='daily-brief')syncToc('daily-brief',[])}).observe($('#daily-brief'),{childList:true,subtree:true})
  }
  const targets=tocTargets(pageId,ids)
  tocEl.hidden=targets.length<2
  tocEl.replaceChildren()
  tocItems=targets.map(({el,label})=>{
    const b=document.createElement('button');b.type='button';b.dataset.target=el.id
    b.setAttribute('aria-label','跳转到'+label)
    b.innerHTML=`<span>${esc(label)}</span><i></i>`
    b.onclick=()=>el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})
    tocEl.append(b);return b
  })
  tocSpy()
}
function tocSpy(){
  if(!tocItems.length)return
  let active=tocItems[0]
  for(const b of tocItems){
    const el=document.getElementById(b.dataset.target)
    if(el&&el.getBoundingClientRect().top<=innerHeight*0.35)active=b
  }
  for(const b of tocItems){b.classList.toggle('active',b===active);if(b===active)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')}
}
window.addEventListener('scroll',()=>{if(!tocTicking){tocTicking=true;requestAnimationFrame(()=>{tocTicking=false;tocSpy()})}},{passive:true})
function pageView(id,ids){
  for(const key of defaults){const section=document.getElementById(key);section.classList.toggle('mobile-current',ids.includes(key));if(pageGroups[id])section.classList.remove('concealed')}
  const heading=$('#page-heading')
  const pageId=id==='overview'?'home':id
  heading.hidden=!pageGroups[pageId]
  heading.querySelector('h1').textContent=pageNames[pageId]?.[0]||''
  heading.querySelector('p').textContent=pageNames[pageId]?.[1]||''
  heading.querySelector('p').hidden=!pageNames[pageId]?.[1]
  $('#daily-brief').hidden=id!=='daily-brief'
  $('#search-pane').hidden=id!=='search'
  main.classList.toggle('grouped-page',!!pageGroups[id])
  for(const [i,key] of ids.entries()){const el=document.getElementById(key);el.style.setProperty('--page-order',i+1);el.classList.toggle('page-first',i===0)}
  mark(id)
  const h1=heading.querySelector('h1');h1.classList.remove('title-in');void h1.offsetWidth;h1.classList.add('title-in')
  main.classList.remove('page-in');void main.offsetWidth;main.classList.add('page-in')
  syncToc(pageId,ids)
}
// Europe (DAX/STOXX50) lives only in the Daily Brief snapshot; inject
// it into the global stocks list instead of a separate module (V0.4.1).
let regionalBrief;
async function regionalQuotes(id){
  if(id!=='global'||!snapshot)return;
  if(location.origin!=='https://ibrucewu.github.io'||!['/daily-market-dashboard/','/daily-market-dashboard/index.html'].includes(location.pathname)||window.top!==window.self)return;
  regionalBrief??=fetch('api/v1/daily-brief/latest.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
  const data=await regionalBrief;
  const available=[...(data?.stocks||[]),...(data?.supplementalStocks||[])];
  const quotes={};
  for(const key of ['DAX','STOXX50']){
    const r=available.find(x=>x.id===key);
    if(r&&Number.isFinite(r.value))quotes[key]={price:r.value,change:r.change,returns:{'1D':r.change},asOf:String(r.date||'').slice(0,10),dataStatus:(r.status==='stale'||r.status==='fallback')?'stale':'ok'};
  }
  if(!Object.keys(quotes).length)return;
  window.__europeQuotes=quotes;
  Object.assign(snapshot.quotes,quotes);
  if(document.body.dataset.page==='global')update(panels.stocks);
}
function initSegmented(){
  for(const seg of all('.segments')){
    if(seg.querySelector('.seg-lens'))continue
    const lens=document.createElement('span');lens.className='seg-lens';lens.setAttribute('aria-hidden','true');seg.prepend(lens)
    const place=()=>{const b=seg.querySelector('[aria-pressed=true]');if(!b){lens.style.opacity=0;return}
      lens.style.opacity=1;lens.style.width=b.offsetWidth+'px';lens.style.height=b.offsetHeight+'px'
      lens.style.transform=`translate(${b.offsetLeft}px,${b.offsetTop}px)`;seg.scrollTo({left:Math.max(0,b.offsetLeft-(seg.clientWidth-b.offsetWidth)/2),behavior:'smooth'})}
    new MutationObserver(place).observe(seg,{attributes:true,subtree:true,attributeFilter:['aria-pressed']})
    seg.addEventListener('click',()=>requestAnimationFrame(place))
    window.addEventListener('resize',place);requestAnimationFrame(place);setTimeout(place,400)
    /* Lens measured while the page was hidden is 0-wide (macro tabs
       looked unselected); re-place when the segment becomes visible. */
    new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting))requestAnimationFrame(place)}).observe(seg)
  }
}
function initReader(){
  initNavLens();initSegmented()
  /* Segments created later (comparison instruments) get lenses too. */
  new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&(n.classList?.contains('segments')||n.querySelector?.('.segments')))))initSegmented()}).observe(document.querySelector('main'),{childList:true,subtree:true})
  visibility(read(hideKey(),[]))
  pageView('home',pageGroups.home)
  $('#incoming').onclick=()=>{newsData=pendingNews;pendingNews=null;$('#incoming').hidden=true;update(news)}
  syncAnchor()
  document.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    const p=panels[b.closest('section')?.id]
    if(b.dataset.single){
      history.replaceState(null,'','#'+p.id+'/'+b.dataset.single)
      changeKeys(p,[b.dataset.single])
    }
    if(b.hasAttribute('data-compare'))openFinder(p)
    if(b.dataset.remove)changeKeys(p,p.keys.filter(k=>k!==b.dataset.remove))
    if(b.hasAttribute('data-restore')){
      if(p.id==='stocks')p.category.value='全部'
      changeKeys(p,initial[p.id].slice())
    }
    if(b.hasAttribute('data-unlink')){activePanel=null;news.linked=null;update(news)}
    if(b.hasAttribute('data-week')){p.range.value='week';p.range.onchange()}
  })
  history.scrollRestoration='manual'
}
function savedState(){
  return {y:scrollY,active:activePanel?.id,selection:Object.fromEntries(Object.values(panels).filter(p=>lists[p.id]).map(p=>[p.id,{keys:p.keys,region:p.category?.value,range:p.range.value,start:p.start.value,end:p.end.value}]))}
}
let routeId=0
async function navigate(hash,remember=false,state=null){
  const ticket=++routeId
  closeNav()
  const [path,params]=hash.slice(1).split('?')
  const [id,key]=path.split('/')
  if(pageGroups[id]&&!key){
    if(remember){history.replaceState(savedState(),'',location.href);history.pushState({},'',hash)}
    pageView(id,pageGroups[id])
    if(id==='home'){activePanel=null;news.linked=null;if(snapshot)update(news)}
    if(id==='asia'||id==='global'){
      const p=panels.stocks
      p.category.value=id==='asia'?'亚太':'美洲'
      p.sortBy=null
      p.keys=stockList(p).slice(0,3).map(a=>a[0])
      if(all('option',p.range).some(o=>o.value==='30')){p.range.value='30';applyRange(p)}
      p.syncSegments?.forEach(sync=>sync())
      await update(p)
      if(ticket===routeId)regionalQuotes(id)
    }
    if(id==='search'&&snapshot)openFinder(undefined,true)
    if(id==='daily-brief')document.dispatchEvent(new Event('atlas:brief-open'))
    if(ticket!==routeId)return
    syncAnchor();scrollTo(0,state?.y||0);return
  }
  const stock=['us','asia'].includes(id)
  const el=document.getElementById(stock?'stocks':id)
  if(!el||el.tagName!=='SECTION')return
  if(remember){
    history.replaceState(savedState(),'',location.href)
    history.pushState({},'',hash)
  }
  pageView(el.id,[el.id])
  if(el.id==='stocks')regionalQuotes('detail')
  if(el.hidden)return navigate('#overview')
  visibility(hiddenIds,el.id)
  mark(el.id)
  syncAnchor()
  if(!state)scrollTo({top:0,behavior:'instant'})
  const p=panels[el.id]
  if(state?.selection){
    activePanel=panels[state.active]||null
    if(!activePanel){news.linked=null;update(news)}
    await Promise.all(Object.entries(state.selection).map(([k,v])=>{
      const m=panels[k];m.keys=v.keys
      if(m.category)m.category.value=v.region
      m.range.value=all('option',m.range).some(o=>o.value===v.range)?v.range:m.range.options[0].value;m.start.value=v.start;m.end.value=v.end;m.dates.hidden=true
      return update(m)
    }))
  }else if(stock||key&&lists[el.id]){
    const known=key&&marketOf(key)===el.id
    if(key&&!known)notify('未找到该资产')
    if(p.category)p.category.value=id==='asia'||asiaItems.some(([k])=>k===key)?'亚太':known||stock?'美洲':'全部'
    p.keys=known?[key]:el.id==='stocks'?stockList(p).slice(0,3).map(a=>a[0]):[]
    if(!known&&el.id!=='stocks')p.keys=initial[el.id].slice()
    activePanel=p
    if(p.range.selectedIndex>0&&!params)notify('已切回最近可用区间')
    p.range.selectedIndex=0
    const q=new URLSearchParams(params),r=q.get('range'),a=q.get('start'),b=q.get('end')
    const period=({'1W':'7','7D':'7','1M':'30','3M':'90','1Y':'365'})[r?.toUpperCase()]||r
    if(period!=='custom'&&all('option',p.range).some(o=>o.value===period))p.range.value=period
    p.dates.hidden=true;applyRange(p)
    await update(p)
  }else if(el.id==='news'||el.id==='overview'){
    activePanel=null;news.linked=null;update(news)
  }
  if(ticket!==routeId)return
  mark(el.id)
  syncAnchor()
  if(state?.selection)scrollTo(0,state.y)
  else {
    const title=el.querySelector('.focus:not([hidden]) h3')||el.querySelector('h2,h1')
    if(title){title.tabIndex=-1;title.focus({preventScroll:true})}
    scrollTo({top:0,behavior:'instant'})
  }
}

document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('#finder').open){e.preventDefault();$('#finder').close()}
})

const topButton=$('#toTop')
function syncTopButton(){
  topButton.hidden=scrollY<=innerHeight*0.65
}
window.addEventListener('scroll',syncTopButton,{passive:true})
window.addEventListener('resize',syncTopButton)
syncTopButton()
topButton.onclick=()=>{
  document.querySelector('.v5-nav a[data-page=home]')?.focus({preventScroll:true})
  window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}


