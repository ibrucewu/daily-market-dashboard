// Presentation and navigation for the shared market panels.
const aliases={DOW:['道指','道琼斯','DJI','Dow Jones'],NASDAQ:['纳斯达克','纳指','IXIC'],SP500:['标普500','标普 500','S&P 500','SPX'],NIKKEI:['日经225','日经指数'],BTC:['比特币','BTC'],XAUUSD:['黄金现货','现货黄金','XAU/USD'],DEXCHUS:['美元兑人民币','USD/CNY','在岸人民币']}
const marketOf=k=>Object.keys(lists).find(id=>lists[id].some(([code])=>k===code))
const price=(k,v)=>number(v,formatPrice(v,k).split('.')[1]?.length??2)
const palette=()=>Array.from({length:5},(_,i)=>getComputedStyle(main).getPropertyValue('--c'+i).trim())

function spark(pts,live){
  if(!pts||pts.length<2)return ''
  const vals=pts.map(a=>a[1]),min=Math.min(...vals),span=Math.max(...vals)-min
  const path=pts.map(([d,v],i)=>(!i||Date.parse(d)-Date.parse(pts[i-1][0])>5*day?'M':'L')+(i*89/(vals.length-1)).toFixed(1)+' '+(span?26-24*(v-min)/span:14).toFixed(1)).join(' ')
  return `<svg class="spark ${vals.at(-1)>vals[0]?'up':vals.at(-1)<vals[0]?'down':''}" viewBox="-1 0 91 28" aria-label="区间走势"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="89" cy="${span?26-24*(vals.at(-1)-min)/span:14}" r="2" fill="currentColor" class="${live&&Date.parse(pts.at(-1)[0])>=Date.now()-4*day?'live':''}"/></svg>`
}
function masthead(){
  const d=today()
  $('#date').textContent=new Date(d).toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long',timeZone:'UTC'})
  const changes=lists.stocks.map(([k])=>snapshot.quotes[k]?.returns?.['1D']).filter(Number.isFinite)
  const up=changes.filter(v=>v>0).length,down=changes.filter(v=>v<0).length
  $('#breadth').innerHTML=changes.length?`<b class="up">↑ ${up} 涨</b><b class="down">↓ ${down} 跌</b><span>${changes.length-up-down} 平</span>`:''
  for(const btn of all('.quote')){
    const k=btn.dataset.go,q=snapshot.quotes[k]
    btn.title=(q?.asOf||'暂无报价')+' · 缺少同源滚动 24 小时基准'
    btn.innerHTML=`<span>${{BTC:'BTC/USDT',XAUUSD:'黄金现货',DEXCHUS:'USD/CNY'}[k]}</span>
      <strong>${price(k,q?.price)}<small>${{BTC:'USDT',XAUUSD:'美元/盎司',DEXCHUS:'元'}[k]}</small></strong>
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
    const stamp=(snapshot.us?.[k]||snapshot.asia?.[k])?.quoteTime
    const box=`<label><input type="checkbox" data-key="${k}" aria-label="对比 ${name}" ${idx>=0?'checked':''}></label>`
    const label=`${box}<button data-single="${k}">${name}</button>`
    const detail=`<button class="asset" data-id="${k}" title="查看来源和九周期">${price(k,q.price)} <small>${assets[k].unit}</small>${q.dataStatus==='stale'?' · 上期':''}</button>`
    const val=idx>=0&&keys.length>1&&!isRate(k)?common.get(k):r.delta
    const fixed=['7D','1M','YTD','WTD','14D','3M','6M','1Y'].map(t=>change(q.returns[t],k))
    const size=p.id==='fx'?snapshot.moneyRanking?.usd[q.symbol.slice(0,3)]:snapshot.caps?.[k]
    const extra=showSize?[size?`<span data-value="${size}">${formatUsdCompact(size)}</span>`:'—']:[]
    entries.push([k,label,detail,...extra,change(q.returns['1D'],k),change(val,k),...fixed.slice(0,3),spark(r.pts,r.status==='ok'&&p.range.value!=='custom'),esc(stamp||q.asOf),...fixed.slice(3)])
  }
  table(p,['对比　名称','最新价',...(showSize?[p.id==='fx'?'广义货币（美元）':'市值（美元）']:[]),'日涨跌','区间涨跌','7日','1月','YTD','走势','观测时间','本周','14天','3月','6月','12月'],entries)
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
    p.coverage.textContent=multi||p.range.value==='custom'?(multi?'共同区间 ':'区间 ')+first+' — '+last:''
    if(!multi&&keys.length===1&&last!==snapshot.quotes[keys[0]]?.asOf)p.coverage.textContent+=(p.coverage.textContent?' · ':last+' ')+'期末 '+price(keys[0],points[0].get(last))+' '+assets[keys[0]].unit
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
      lines.push({key:k,name:assets[k].name,points:pts,delta:multi?common.get(k):rows[k]?.delta})
    })
    if(p.id!=='rates')plot(p.plot,lines,multi?'区间累计涨跌（%）':'价格走势（'+assets[keys[0]].unit+'）',p.id==='crypto'&&!multi?'area':'line')
  }
  return common
}
function openFinder(p){
  const dlg=$('#finder'),query=$('#query'),list=$('#matches')
  dlg.classList.toggle('search-page',!p)
  async function openResult(hash){
    dlg.close()
    await navigate(hash,true)
    await refresh()
  }
  const renderList=()=>{
    const term=query.value.trim().toLowerCase()
    const match=s=>s.toLowerCase().includes(term)
    $('#finderTitle').textContent=p?'添加对比 · '+p.keys.length+' / 5':'搜索市场、模块及快讯'
    list.replaceChildren()
    function option(name,run,disabled=false){
      const b=document.createElement('button');b.textContent=name;b.disabled=disabled
      b.onclick=run;list.append(b)
    }
    for(const [k] of (lists[p?.id]||Object.values(lists).flat())){
      const q=snapshot.quotes[k]
      if(!q)continue
      if(p&&marketOf(k)!==p.id||!match([k,q.symbol,q.name,assets[k].name,...aliases[k]||[]].join(' ')))continue
      const on=p?.keys.includes(k)
      option((on?'✓ ':'')+assets[k].name+'　'+q.symbol,()=>{
        if(p){changeKeys(p,on?p.keys.filter(v=>v!==k):[...p.keys,k]);renderList();query.focus()}
        else openResult('#'+marketOf(k)+'/'+k)
      },!!p&&!on&&p.keys.length>=5)
    }
    if(p?.keys.length>=5)list.prepend(limitText)
    if(!p){
      for(const id of defaults){
        const name=$('#'+id+' h2')?.textContent||'总览'
        if(id==='calendar' && matchMedia('(max-width:767px)').matches)continue
        if(match(name))option(name,()=>openResult('#'+id))
      }
      for(const n of snapshot.news||[])if(match(n.titleZh||n.title)&&n.url?.startsWith('https://'))option(n.titleZh||n.title,()=>window.open(n.url,'_blank','noopener'))
    }
    if(!list.childNodes.length)list.textContent='未找到该资产'
  }
  query.value='';query.oninput=renderList;renderList();dlg.showModal();query.focus()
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
    label.append(box,$('#'+id+' h2')?.textContent||'总览')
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
function readNews(data){
  const incoming=data.news||[]
  const fresh=incoming.filter(n=>!newsData.some(o=>n.id===o.id))
  if(newsData.length&&fresh.length){
    pendingNews=incoming
    $('#incoming').hidden=false
    $('#incoming').textContent='有 '+fresh.length+' 条新消息'
  }else newsData=incoming
}
function syncAnchor(){
  const top=$('header').getBoundingClientRect().height+16
  document.documentElement.style.setProperty('--offset',top+'px')
  return top
}
function mark(id){
  const nav=$('nav')
  const active=nav.querySelector('a[href="#'+id+'"]')
  if(!active)return
  for(const item of $('#contents').children){
    if(item.hash===active.hash)item.setAttribute('aria-current','location')
    else item.removeAttribute('aria-current')
  }
  for(const link of nav.children)link.classList.toggle('active',link===active)
  const box=active.getBoundingClientRect(), rail=nav.getBoundingClientRect()
  if(box.left<rail.left || box.right>rail.right)nav.scrollLeft+=box.left-rail.left-(rail.width-box.width)/2
}
function initReader(){
  const nav=$('nav'), marker=document.createComment('desktop navigation')
  nav.before(marker)
  const mobile=matchMedia('(max-width:767px)')
  const original=Array.from(nav.children)
  const storageKey='atlas-mobile-tab-order'
  const editor=$('#tabEditor')
  function applyOrder(saved){
    const keys=Array.isArray(saved)?saved:[]
    const sorted=new Set(keys.map(hash=>original.find(link=>link.hash===hash)).filter(Boolean))
    const ordered=[...new Set([...sorted,...original])]
    const brief=original.find(link=>link.hasAttribute('data-external'))
    if(brief&&!keys.includes(brief.hash)){
      const i=ordered.indexOf(brief)
      if(i>=0)ordered.splice(i,1)
      const overview=ordered.findIndex(link=>link.hash==='#overview')
      ordered.splice(Math.max(0,overview+1),0,brief)
    }
    nav.append(...ordered)
  }
  function openTabEditor(){
    let draft=Array.from(nav.children).filter(link=>link.offsetWidth)
    function draw(){
      const rows=draft.map((link,index)=>{
        const row=document.createElement('div')
        const name=document.createElement('span')
        name.textContent=link.textContent
        const icon=link.querySelector("img")
        if(icon)row.append(icon.cloneNode())
        row.append(name)
        for(const step of [-1,1]){
          const button=document.createElement('button')
          button.textContent=step<0?'↑':'↓'
          button.setAttribute('aria-label',link.textContent+(step<0?'上移':'下移'))
          button.disabled=!draft[index+step]
          button.onclick=()=>{
            draft.splice(index,1)
            draft.splice(index+step,0,link)
            draw()
          }
          row.append(button)
        }
        return row
      })
      $('#tabChoices').replaceChildren(...rows)
    }
    $('#tabCancel').onclick=()=>editor.close()
    $('#tabReset').onclick=()=>{draft=original.filter(link=>draft.includes(link));draw()}
    $('#tabDone').onclick=()=>{
      const hashes=draft.map(link=>link.hash)
      save(storageKey,hashes)
      applyOrder(hashes)
      editor.close()
      mark($('.mobile-current').id)
    }
    draw()
    editor.showModal()
  }
  let hold, touched, dragging=false, moved=false, originX, originY, suppressClick=0
  nav.addEventListener('touchstart',event=>{
    if(!mobile.matches)return
    touched=event.target.closest('a')
    if(!touched)return
    originX=event.touches[0].clientX
    originY=event.touches[0].clientY
    moved=false
    hold=setTimeout(()=>{dragging=true;touched.classList.add('reordering')},450)
  },{passive:true})
  nav.addEventListener('touchmove',event=>{
    const point=event.touches[0]
    if(!dragging){
      if(Math.hypot(point.clientX-originX,point.clientY-originY)>7)clearTimeout(hold)
      return
    }
    event.preventDefault()
    if(Math.abs(point.clientX-originX)<7 && !moved)return
    moved=true
    if(point.clientX<32)nav.scrollLeft-=18
    if(point.clientX>innerWidth-32)nav.scrollLeft+=18
    const target=document.elementFromPoint(point.clientX,point.clientY)?.closest('nav a')
    if(target && target!==touched){
      const after=target.compareDocumentPosition(touched)&Node.DOCUMENT_POSITION_PRECEDING
      nav.insertBefore(touched,after?target.nextSibling:target)
    }
  },{passive:false})
  function finishGesture(event){
    clearTimeout(hold)
    if(dragging){
      suppressClick=Date.now()+700
      touched.classList.remove('reordering')
      if(event.type==='touchcancel')applyOrder(read(storageKey,[]))
      else if(moved){save(storageKey,Array.from(nav.children,a=>a.hash));notify('调整成功')}
      else openTabEditor()
    }
    dragging=false
    touched=null
  }
  nav.addEventListener('touchend',finishGesture)
  nav.addEventListener('touchcancel',finishGesture)
  nav.addEventListener('contextmenu',event=>{if(mobile.matches)event.preventDefault()})
  nav.addEventListener('click',event=>{
    if(Date.now()<suppressClick){event.preventDefault();event.stopImmediatePropagation()}
  },true)
  const desktopEdit=$('#edit').onclick
  function placeNavigation(){
    $('#edit').onclick=mobile.matches?openTabEditor:desktopEdit
    $('#edit').textContent=mobile.matches?'编辑导航':'编辑布局'
    applyOrder(mobile.matches?read(storageKey,[]):[])
    if(editor.open)editor.close()
    if(mobile.matches)document.body.append(nav)
    else marker.after(nav)
  }
  const contents=$('#contents')
  function syncContents(){
    const links=[]
    for(const section of main.querySelectorAll('section[id]')){
      const source=nav.querySelector('a[href="#'+section.id+'"]')
      if(!source||section.hidden||section.classList.contains('concealed'))continue
      const link=document.createElement('a')
      link.href=source.hash
      link.textContent=source.textContent.trim()
      if(source.classList.contains('active'))link.setAttribute('aria-current','location')
      links.push(link)
    }
    contents.replaceChildren(...links)
  }
  const layoutObserver=new MutationObserver(syncContents)
  layoutObserver.observe(main,{childList:true})
  for(const section of main.querySelectorAll('section[id]')){
    layoutObserver.observe(section,{attributeFilter:['hidden','class']})
  }
  syncContents()
  placeNavigation()
  mobile.addEventListener('change',placeNavigation)
  $('#overview').classList.add('mobile-current')
  visibility(read(hideKey(),[]))
  $('#search').onclick=()=>{if(snapshot)openFinder()}
  $('#incoming').onclick=()=>{newsData=pendingNews;pendingNews=null;$('#incoming').hidden=true;update(news)}
  $('#mobileNav').onclick=()=>$('nav').classList.toggle('open')
  new ResizeObserver(syncAnchor).observe($('header'))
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
  window.addEventListener('scroll',()=>{
    if(matchMedia('(max-width:767px)').matches)return
    const top=$('header').offsetHeight+24
    const visible=all('main section').filter(s=>s.offsetHeight&&s.getBoundingClientRect().top<=top&&s.getBoundingClientRect().bottom>top)
    const target=visible.find(s=>location.hash.split('/')[0]==='#'+s.id)||visible[0]
    if(target)mark(target.id)
  },{passive:true})
}
function savedState(){
  return {y:scrollY,active:activePanel?.id,selection:Object.fromEntries(Object.values(panels).filter(p=>lists[p.id]).map(p=>[p.id,{keys:p.keys,region:p.category?.value,range:p.range.value,start:p.start.value,end:p.end.value}]))}
}
let routeId=0
async function navigate(hash,remember=false,state=null){
  const ticket=++routeId
  $('nav').classList.remove('open')
  const [path,params]=hash.slice(1).split('?')
  const [id,key]=path.split('/')
  const stock=['us','asia'].includes(id)
  const el=document.getElementById(stock?'stocks':id)
  if(!el||el.tagName!=='SECTION')return
  if(remember){
    history.replaceState(savedState(),'',location.href)
    history.pushState({},'',hash)
  }
  if(matchMedia('(max-width:767px)').matches && el.id==='calendar')return navigate('#overview')
  for(const section of all('main section'))section.classList.toggle('mobile-current',section===el)
  visibility(hiddenIds,el.id)
  const p=panels[el.id]
  if(state?.selection){
    activePanel=panels[state.active]||null
    if(!activePanel){news.linked=null;update(news)}
    await Promise.all(Object.entries(state.selection).map(([k,v])=>{
      const m=panels[k];m.keys=v.keys
      if(m.category)m.category.value=v.region
      m.range.value=v.range;m.start.value=v.start;m.end.value=v.end;m.dates.hidden=v.range!=='custom'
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
    if(a&&b&&a<=b&&b<=today()&&Number.isFinite(Date.parse(a))&&Number.isFinite(Date.parse(b))){
      p.range.value='custom';p.start.value=a;p.end.value=b
    }
    p.dates.hidden=p.range.value!=='custom';applyRange(p)
    await update(p)
  }else if(el.id==='news'||el.id==='overview'){
    activePanel=null;news.linked=null;update(news)
  }
  if(ticket!==routeId)return
  syncAnchor()
  if(state?.selection)scrollTo(0,state.y)
  else {
    const title=el.querySelector('.focus:not([hidden]) h3')||el.querySelector('h2,h1')
    if(title){title.tabIndex=-1;title.focus({preventScroll:true})}
    el.scrollIntoView({block:'start',behavior:'instant'})
  }
  mark(el.id)
}

document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('#finder').open){e.preventDefault();$('#finder').close()}
})

const topButton=$('#toTop')
function syncTopButton(){
  topButton.hidden=scrollY<=innerHeight*1.5
}
window.addEventListener('scroll',syncTopButton,{passive:true})
window.addEventListener('resize',syncTopButton)
syncTopButton()
topButton.onclick=()=>{
  document.querySelector('.brand').focus({preventScroll:true})
  window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}

