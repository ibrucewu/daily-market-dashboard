'use strict'
const all=(s,root=document)=>Array.from(root.querySelectorAll(s))
const esc=v=>escapeText(String(v??'')).replaceAll('"','&quot;')
const number=(n,digits=2)=>Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'—'
const day=86400000
const iso=t=>new Date(t).toISOString().slice(0,10)
const beijing=t=>iso(+new Date(t)+8*3600000)
const today=()=>beijing(Date.now())
const shift=(s,n)=>iso(Date.parse(s)+n*day)
const colors=['#9154ff','#ff791c','#00afa8','#467bff','#de559f']
const lists={stocks:[...usItems,...asiaItems],crypto:cryptoItems,oil:commodityItems,fx:groups.DEXCHUS,rates:groups.DGS10}
const assets=Object.fromEntries(Object.values(lists).flat().map(([k,name,unit])=>[k,{name,unit:unit||'%'}]))
const panels={}
const main=$('main')
const defaults=all('main section').map(s=>s.id)
let timer
function notify(msg){
  $('#toast').textContent=msg
  $('#toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').hidden=true,3200)
}
function read(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{notify('无法保存到本机')}}
function theme(mode){
  document.documentElement.dataset.mode=mode
  all('[data-mode]',$('#themes')).forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
}
theme(read('atlas-theme','auto'))
document.addEventListener('click',e=>{
  all('#pins details[open]').forEach(d=>{if(!d.contains(e.target))d.open=false})
  const b=e.target.closest('button[data-mode]')
  if(b){theme(b.dataset.mode);save('atlas-theme',b.dataset.mode)}
  $('#themes').hidden=!e.target.closest('#settings')||!$('#themes').hidden
  $('#settings').setAttribute('aria-expanded',!$('#themes').hidden)
})
const wide=matchMedia('(min-width:1200px)')
const layoutKey=()=>wide.matches?'atlas-layout-v1-wide':'atlas-layout-v1-small'
const order=()=>all('main section').map(s=>s.id)
function arrange(ids){
  for(const id of new Set([...(Array.isArray(ids)?ids:[]),...defaults]))
    if(defaults.includes(id)) main.append(document.getElementById(id))
  const idsNow=order(), i=idsNow.indexOf('stocks')
  const pair=idsNow.slice(i+1,i+3)
  main.classList.toggle('paired',wide.matches&&pair.includes('news')&&pair.includes('calendar'))
}
let before
function edit(on){
  if(on) before=order()
  main.classList.toggle('editing',on)
  $('#editing').hidden=!on
  $('#edit').textContent=on?'完成布局':'编辑布局'
}
$('#edit').onclick=()=>{
  if($('#editing').hidden) edit(true)
  else {save(layoutKey(),order());edit(false)}
}
$('#cancel').onclick=()=>{arrange(before);edit(false)}
$('#reset').onclick=()=>arrange(defaults)
wide.onchange=()=>{edit(false);arrange(read(layoutKey(),defaults))}
function handles(section){
  const box=document.createElement('div')
  box.className='handles'
  box.innerHTML='<button aria-label="拖动模块">⠿</button><button aria-label="上移">↑</button><button aria-label="下移">↓</button>'
  section.prepend(box)
  const [grip,up,down]=box.children
  function move(by){
    const ids=order(),i=ids.indexOf(section.id)
    if(!ids[i+by])return
    ids.splice(i,1);ids.splice(i+by,0,section.id)
    arrange(ids);section.scrollIntoView({block:'nearest'})
  }
  up.onclick=()=>{move(-1);up.focus()}
  down.onclick=()=>{move(1);down.focus()}
  grip.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(e.key==='ArrowUp'?-1:1);grip.focus()}}
  grip.onpointerdown=e=>{
    if(e.button!==0)return
    grip.setPointerCapture(e.pointerId)
    let target,scroll,active=false
    const start=setTimeout(()=>{active=true;section.classList.add('moving')},e.pointerType==='touch'?300:0)
    grip.onpointermove=m=>{
      if(!active)return
      clearInterval(scroll)
      const y=m.clientY
      if(y<110||y>innerHeight-60)scroll=setInterval(()=>window.scrollBy(0,y<110?-15:15),20)
      target?.classList.remove('drop')
      target=document.elementFromPoint(m.clientX,y)?.closest('main section')
      if(target!==section)target?.classList.add('drop')
    }
    grip.onpointerup=grip.onpointercancel=ev=>{
      clearTimeout(start);clearInterval(scroll);grip.onpointermove=null
      section.classList.remove('moving');target?.classList.remove('drop')
      if(ev.type==='pointerup'&&target&&target!==section)move(order().indexOf(target.id)-order().indexOf(section.id))
    }
  }
}
all('main section').forEach(handles)
arrange(read(layoutKey(),defaults))

matchMedia('(max-width:760px)').onchange=()=>{if(snapshot)renderMap()}
const pins=[
 ['NASDAQ','纳斯达克',13,25,23,30],['SP500','标普500',16,64,22,36],
 ['DOW','道琼斯',34,43,24,33],['SHANGHAI','上证指数',66,37,79,41],
 ['HSI','恒生指数',72,76,78,47],['NIKKEI','日经225',91,36,85,36],
 ['KOSPI','韩国综合',79,12,82,33]
]
function renderMap(){
  const quotes=snapshot.quotes
  const live=pins.filter(([id])=>Number.isFinite(quotes[id]?.price))
  $('#pins').innerHTML=live.map(([id,name,x,y,px,py])=>{
    const q=quotes[id],v=q.returns['1D']
    return `<button class="pin ${v>0?'rise':v<0?'fall':''}" style="--x:${x}%;--y:${y}%" data-go="${id}">${name}<strong>${number(q.price)}</strong>${change(v,id)}${q.dataStatus==='stale'?' · 上期':q.marketStatus==='closed'?' · 休市':''}</button>
      <button tabindex="-1" aria-label="${name}" data-go="${id}" class="dot ${v>0?'rise':v<0?'fall':''}" style="left:${px}%;top:${py}%"></button>`
  }).join('')+'<small class="europe">欧洲 · 暂无报价</small>'
  for(const [key,title,ids] of [['amer','美洲',usItems],['pac','亚太',asiaItems]]){
    const others=ids.filter(([k])=>quotes[k]&&!(matchMedia('(max-width:760px)').matches?['NASDAQ','NIKKEI']:pins.map(a=>a[0])).includes(k))
    if(others.length)$('#pins').insertAdjacentHTML('beforeend',`<details class="${key}"><summary>${title} +${others.length}</summary><div>${others.map(([k,n])=>`<button data-go="${k}">${n} ${number(quotes[k].price)} ${change(quotes[k].returns['1D'],k)}</button>`).join('')}</div></details>`)
  }
  $('#cards').innerHTML=[['BTC','BTC/USDT','₿'],['XAUUSD','黄金现货','◆'],['DEXCHUS','USD/CNY','¥']].map(([id,n,icon])=>{
    const q=quotes[id]
    return `<button data-go="${id}" class="quote"><span><i>${icon}</i>${n}</span>
      <strong>${number(q?.price,id==='DEXCHUS'?4:2)}</strong>
      <div>${q?change(q.returns['1D'],id):'暂无报价'} <small>日变动</small></div>
      <small title="日度序列没有同源滚动基准">24h — <span>缺少基准</span></small>
      <small>${q?.asOf||''}${q?.dataStatus==='stale'?' · 上期':''}</small></button>`
  }).join('')
}
const historyCache=new Map()
async function seriesFor(k){
  if(!historyCache.has(k)){
    const promise=fetch('api/v1/assets/'+k+'/history/index.json',{signal:AbortSignal.timeout(15000),cache:'no-cache'})
      .then(r=>{if(!r.ok)throw Error();return r.json()})
      .then(a=>a.filter(([d,v])=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(v)))
      .catch(()=>{historyCache.delete(k);return null})
    historyCache.set(k,promise)
  }
  return historyCache.get(k)
}
function plot(host,lines,unit,mode='line'){
  lines=lines.filter(l=>l.points.length)
  if(!lines.length){host.textContent='所选区间暂无有效观测';return}
  const dates=[...new Set(lines.flatMap(l=>l.points.map(p=>p[0])))].sort()
  const values=lines.flatMap(l=>l.points.map(p=>p[1]))
  if(mode==='bar'||mode==='spread')values.push(0)
  const low=Math.min(...values),high=Math.max(...values)
  const pad=(high-low)*.1||.01
  host.innerHTML=`<div class="legend">${lines.map((l,i)=>`<span style="--c:${l.color||colors[i]}">${esc(l.name)}</span>`).join('')} · ${esc(unit)}</div><canvas role="img" aria-label="${esc(lines.map(l=>l.name).join('、')+' '+dates[0]+' 至 '+dates.at(-1))}"></canvas><output hidden></output>`
  const c=host.querySelector('canvas'),tip=host.querySelector('output')
  const xIndex=new Map(dates.map((d,i)=>[d,i]))
  const ctx=c.getContext('2d')
  function draw(){
    const w=c.clientWidth,h=c.clientHeight,dpr=devicePixelRatio
    if(!w)return
    c.width=w*dpr;c.height=h*dpr;ctx.scale(dpr,dpr)
    const left=low>1000?65:49
    const x=i=>left+(w-left-13)*(dates.length===1?.5:i/(dates.length-1))
    const y=v=>12+(h-42)*(high+pad-v)/(high-low+2*pad)
    const style=getComputedStyle(host)
    ctx.font='11px system-ui';ctx.fillStyle=style.getPropertyValue('--muted')
    for(let i=0;i<=4;i++){
      const v=low+(high-low)*i/4
      if(i&&low===high)break
      ctx.strokeStyle=style.getPropertyValue('--line')
      ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(w-10,y(v));ctx.stroke()
      ctx.fillText(number(v,Math.abs(v)>100?0:2),0,y(v)+4)
    }
    if(low<=0&&high>=0){ctx.fillRect(left,y(0),w-left-10,.7)}
    ctx.textAlign='center'
    const ticks=Math.min(w<480?4:7,dates.length)
    for(let i=0;i<ticks;i++){
      const j=Math.round(i*(dates.length-1)/Math.max(1,ticks-1))
      ctx.fillText(dates[j].slice(-5),Math.min(w-20,x(j)),h-5)
    }
    lines.forEach(({points},i)=>{
      ctx.strokeStyle=ctx.fillStyle=lines[i].color||colors[i];ctx.lineWidth=2.4;ctx.lineJoin='round'
      ctx.beginPath()
      let prev=-2
      points.forEach(([d,v],j)=>{
        const idx=xIndex.get(d),a=x(idx),b=y(v)
        if(mode==='bar'){ctx.fillRect(a-3,y(0),6,b-y(0));return}
        const gap=idx!==prev+1||Date.parse(d)-Date.parse(points[j-1]?.[0])>5*day
        if(gap)ctx.moveTo(a,b)
        else ctx.lineTo(a,b)
        if(gap||j===points.length-1)ctx.fillRect(a-2,b-2,4,4)
        prev=idx
      })
      ctx.stroke()
      if(mode==='area'&&points.length===dates.length&&points.length>1&&points.every(([d],i)=>!i||Date.parse(d)-Date.parse(points[i-1][0])<=day)){
        ctx.lineTo(x(dates.length-1),h-30);ctx.lineTo(left,h-30);ctx.globalAlpha=.1;ctx.fill();ctx.globalAlpha=1
      }
    })
    c.onpointerdown=c.onpointermove=e=>{
      const d=dates[Math.max(0,Math.min(dates.length-1,Math.round((e.offsetX-left)/(w-left-13)*(dates.length-1))))]
      tip.hidden=false
      tip.textContent=d+'\n'+lines.map(l=>l.name+' '+number(l.points.find(p=>p[0]===d)?.[1],unit==='汇率'?4:2)+' '+unit).join('\n')
      tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,e.offsetX+10))+'px'
    }
    c.onpointerleave=()=>tip.hidden=true
  }
  host.redraw=draw;draw()
}
const observer=new ResizeObserver(items=>items.forEach(({target})=>target.redraw?.()))
const ranges={
  stocks:[['近1月',30],['1日',1],['5日',5],['3月',90],['1年',365]],
  crypto:[['近7日',7],['30日',30],['90日',90]],
  rates:[['近3月',90],['1月',30],['1年',365]],
  macro:[['近3年',1095],['1年',365],['5年',1825],['10年',3650]],
  news:[['今日',0],['1小时','hour'],['24小时','24h'],['7日',6]],
  calendar:[['今日',0],['明日','tomorrow'],['本周','week'],['下周','next']],
  alerts:[['近30日',30],['7日',7],['90日',90],['1年',365]],
  predictions:[['最新快照',0]],chart:[['最新',0]]
}
const initial={stocks:['SP500','NASDAQ','DOW'],crypto:['BTC'],oil:['XAUUSD'],fx:['DEXCHUS'],rates:['DGS10'],chart:['DGS10']}
function applyRange(p){
  const v=p.range.value
  let end=today(),start=end
  if(v==='custom')return
  if(v==='tomorrow')start=end=shift(end,1)
  else if(v==='next'||v==='week'){
    start=shift(end,(v==='next'?7:0)-(new Date(end).getUTCDay()+6)%7);end=shift(start,6)
  }else if(v==='hour'||v==='24h')start=shift(end,-1)
  else start=shift(end,-Number(v))
  p.start.value=start;p.end.value=end
}
function initPanel(el){
  const id=el.id
  const p=panels[id]={el,id,keys:[...(initial[id]||[])],revision:0}
  const options=ranges[id]||[['近1月',30],['1日',1],['7日',7],['3月',90],['1年',365]]
  const filters={stocks:['全部','美洲','亚太'],macro:['中国','美国'],news:['全部','高影响','突发']}
  const head=document.createElement('div')
  head.className='head'
  head.append(el.querySelector('h2'))
  el.querySelector('.handles').after(head)
  head.insertAdjacentHTML('beforeend',`<div class="tools">
  ${filters[id]?`<select class="category" aria-label="分类">${filters[id].map(t=>'<option>'+t+'</option>').join('')}</select>`:''}
  ${id==='chart'?`<select class="metric" aria-label="周期指标">${Object.entries(assets).map(([k,a])=>`<option value="${k}">${a.name}</option>`).join('')}</select>`:''}
  <select class="range" aria-label="选择日期">${options.map(([n,v])=>`<option value="${v}">${n}</option>`).join('')}<option value="custom">自定义</option></select>
  <button class="ai" aria-expanded="false">✦ AI 总结</button></div>`)
  head.insertAdjacentHTML('afterend',`<div class="dates" hidden><input type="date" aria-label="起日"> 至 <input type="date" aria-label="止日"></div>`)
  el.insertAdjacentHTML('beforeend','<div class="coverage"></div><div class="plot"></div><div class="body"></div><aside hidden></aside>')
  for(const k of ['range','category','metric','dates','ai','plot','body','coverage'])p[k]=el.querySelector('.'+k)
  p.aside=el.querySelector('aside')
  ;[p.start,p.end]=all('input',p.dates)
  if(id!=='calendar')p.start.max=p.end.max=today()
  if(p.metric)p.metric.value=p.keys[0]
  if(id==='rates')head.querySelector('.tools').insertAdjacentHTML('afterbegin','<span>利差走势</span>')
  if(id==='chart'||id==='predictions'){p.dates.childNodes[1].textContent='截至 ';p.start.hidden=true}
  applyRange(p)
  p.range.onchange=()=>{p.dates.hidden=p.range.value!=='custom';applyRange(p);update(p)}
  p.dates.onchange=()=>update(p)
  if(p.category)p.category.onchange=()=>{if(id==='stocks')p.keys=stockList(p).slice(0,3).map(a=>a[0]);update(p)}
  if(p.metric)p.metric.onchange=()=>{p.keys=[p.metric.value];update(p)}
  p.ai.onclick=()=>summary(p)
  observer.observe(p.plot)
}
function stockList(p){
  return p.category.value==='亚太'?asiaItems:p.category.value==='美洲'?usItems:lists.stocks
}
function table(p,labels,entries){
  const box=document.createElement('div')
  box.className='scroll'
  if(!entries.length){p.body.insertAdjacentHTML('beforeend','<p>该区间暂无数据</p>');return}
  box.innerHTML=`<table><thead><tr>${labels.map(t=>`<th><button>${t}</button></th>`).join('')}</tr></thead><tbody>${entries.map(([key,...cells])=>`<tr data-key="${esc(key)}">${cells.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  p.body.append(box)
  all('thead button',box).forEach((b,i)=>b.onclick=()=>{
    const dir=b.dataset.dir==='1'?-1:1
    b.dataset.dir=dir
    const rows=all('tbody tr',box)
    const get=r=>r.cells[i].textContent.replaceAll(',','')
    rows.sort((a,b)=>dir*(i&&Number.isFinite(parseFloat(get(a)))&&Number.isFinite(parseFloat(get(b)))?parseFloat(get(a))-parseFloat(get(b)):get(a).localeCompare(get(b),'zh')))
    box.querySelector('tbody').append(...rows)
  })
}
async function market(p,rev){
  const {id,keys}=p
  const items=id==='stocks'?stockList(p):id==='chart'?[[keys[0],assets[keys[0]].name]]:lists[id]
  const quotes=snapshot.quotes
  const list=items.filter(([k])=>Number.isFinite(quotes[k]?.price))
  const results=await Promise.all(list.map(([k])=>seriesFor(k)))
  if(p.revision!==rev)return
  const rows={},lines=[],entries=[]
  let start=p.start.value,end=p.end.value
  if(p.range.value!=='custom'&&id!=='chart'){
    const dates=list.filter(([k])=>keys.includes(k)).map(([k])=>quotes[k].asOf).sort()
    end=dates.at(-1)||end
    start=shift(end,-Number(p.range.value))
  }
  for(const [i,[k,name]] of list.entries()){
    const q=quotes[k],a=assets[k]
    const hist=(results[i]||[]).filter(([d])=>(p.range.value!=='custom'||d<=end)&&d<q.asOf)
    if(q.asOf<=end||p.range.value!=='custom')hist.push([q.asOf,q.price])
    const base=hist.filter(([d])=>d<=start).at(-1)
    const pts=hist.filter(([d])=>d>=start)
    if(!pts.length&&p.range.value!=='custom'&&hist.length)pts.push(hist.at(-1))
    if(base&&base[0]<start&&p.range.value!=='custom'&&pts.length)pts.unshift(base)
    if(p.range.value==='1')pts.splice(0,pts.length,...hist.slice(-2))
    const [date,value]=(id==='chart'?hist:pts).at(-1)||[]
    const delta=pts.length>1&&pts[0][1]?(isRate(k)?100*(value-pts[0][1]):100*(value/pts[0][1]-1)):null
    rows[k]={date,value,status:q.dataStatus==='stale'?'fallback':'ok',pts,delta}
    if(!date)continue
    const stamp=date===q.asOf&&(snapshot.us?.[k]?.quoteTime||snapshot.asia?.[k]?.quoteTime)
    const ci=keys.indexOf(k)
    const selected=ci!==-1
    const box=`<input type="checkbox" style="accent-color:${colors[ci]||'auto'}" aria-label="对比 ${name}" data-key="${k}" ${selected?'checked':''}>`
    const label=`${box}<button class="asset" data-id="${k}">${name}</button><small>${stamp?esc(stamp)+" 当地":date}${q.dataStatus==='stale'?' · 上期':q.marketStatus==='closed'?' · 休市':''}</small>`
    entries.push([k,label,number(value,formatPrice(value,k).split('.')[1]?.length??2)+' '+a.unit,change(delta,k),...Object.values(q.returns).map(v=>date===q.asOf?change(v,k):'—')])
  }
  const observed=keys.flatMap(k=>rows[k]?.pts.map(a=>a[0])||[]).sort()
  p.coverage.textContent=observed.length?'实际覆盖 '+observed[0]+' 至 '+observed.at(-1)+' · 日度观测':'所选 '+start+' 至 '+end
  if(results.includes(null))p.coverage.insertAdjacentHTML('beforeend',' 历史加载失败 <button class="retry">重试</button>')
  if(id==='chart'){
    const k=keys[0],q=quotes[k],r=rows[k]
    if(!r?.date){p.body.textContent='暂无该日及之前的快照';return}
    const h=results[0]||[]
    const d=new Date(r.date)
    const month=n=>{
      const t=new Date(d);t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()-n)
      t.setUTCDate(Math.min(d.getUTCDate(),new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate()))
      return iso(t)
    }
    const targets=[shift(r.date,-1),shift(r.date,-(d.getUTCDay()||7)),shift(r.date,-7),shift(r.date,-14),...[1,3,6,12].map(month),(d.getUTCFullYear()-1)+'-12-31']
    const changes=r.date===q.asOf?Object.values(q.returns):targets.map(t=>{
      const v=h.filter(([dt])=>dt<=t).at(-1)?.[1]
      return v?100*(isRate(k)?r.value-v:r.value/v-1):null
    })
    const max=Math.max(...changes.filter(Number.isFinite).map(Math.abs))||1
    p.coverage.textContent='截至 '+r.date+' · '+assets[k].name
    p.body.innerHTML=changes.map((v,i)=>`<div class="bar"><span>${periods[i]}</span><div><i style="left:${50+Math.min(v||0,0)*50/max}%;width:${50*Math.abs(v||0)/max}%" class="${v<0?'down':'up'}"></i></div><span>${change(v,k)}</span></div>`).join('')
    return
  }
  if(id==='rates')renderMarkets(Object.fromEntries(Object.entries(rows).filter(([,r])=>r.date)))
  const valid=keys.filter(k=>rows[k]?.pts.length>1)
  const multi=(valid.length>1||id==='stocks')&&!isRate(valid[0])
  const origin=valid.length?rows[valid[0]].pts.find(([d])=>valid.every(k=>rows[k].pts.some(([t,v])=>t===d&&v)))?.[0]:null
  for(const k of valid){
    const pts=rows[k].pts
    const base=pts.find(([d])=>d===origin)?.[1]
    const points=multi?(base?pts.filter(([d])=>d>=origin).map(([d,v])=>[d,100*(v/base-1)]):[]):pts
    if(multi){
      const entry=entries.find(r=>r[0]===k)
      entry[3]=points.length>1?change(points.at(-1)[1],k):'—'
    }
    lines.push({name:assets[k].name,points,color:colors[keys.indexOf(k)]})
  }
  if(multi&&origin)p.coverage.textContent='共同起点 '+origin+' · 截至 '+observed.at(-1)+' · 日度观测'
  if(id==='rates'&&rows.DGS2&&rows.DGS10){
    const two=new Map(rows.DGS2.pts)
    const points=rows.DGS10.pts.filter(([d])=>two.has(d)).map(([d,v])=>[d,100*(v-two.get(d))])
    plot(p.plot,[{name:'10 年 − 2 年利差',points}],'BP','spread')
    if(lines.length){
      const extra=document.createElement('div')
      extra.className='plot secondary'
      p.body.prepend(extra)
      plot(extra,lines,'收益率 / 利率 %')
      observer.observe(extra)
    }
  }else if(valid.length)plot(p.plot,lines,multi?'累计涨跌 %':id==='fx'?'汇率':assets[valid[0]].unit,id==='crypto'?'area':'line')
  else p.plot.textContent=keys.length?'区间内不足两个观测点，仅展示明细':'勾选下方资产查看走势'
  if(id==='crypto'){
    const g=snapshot.crypto?.global
    p.coverage.textContent+=' · 无滚动 24h 基准'
    if(g&&p.range.value!=='custom')p.body.innerHTML=`<p>总市值 ${formatUsdCompact(g.marketCapUsd)} ${change(g.marketCapChange24h,'BTC')} · 24h 成交额 ${formatUsdCompact(g.volume24hUsd)} · BTC / ETH 市占率 ${number(g.btcDominance)}% / ${number(g.ethDominance)}%</p>`
  }
  table(p,['资产 / 观测日','价格','区间',...periods],entries)
  all('input',p.body).forEach(box=>box.onchange=()=>{
    if(box.checked&&keys.length===5){box.checked=false;notify('最多同时对比 5 项');return}
    p.keys=box.checked?[...keys,box.dataset.key]:keys.filter(k=>k!==box.dataset.key)
    update(p)
  })
}
function other(p){
  const {id,body,start,end}=p
  const inRange=d=>d>=start.value&&d<=end.value
  const periodDate=d=>d.replace(/^(\d{4})(?:[- ]?Q|年第(?:1-)?)([1-4])(?:季度)?$/,(_,y,q)=>y+'-'+String(q*3).padStart(2,'0')).slice(0,7)+'-01'
  p.coverage.textContent=start.value+' 至 '+end.value
  if(id==='news'){
    const news=(snapshot.news||[]).filter(n=>n.url?.startsWith('https://')&&inRange(beijing(n.published)))
    const min=Date.now()-({'hour':3600000,'24h':day}[p.range.value]||Infinity)
    const items=news.filter(n=>Date.parse(n.published)>=min&&(!p.high.checked||n.importance==='high')&&(p.category.value==='全部'||/突发|快讯/.test(n.title+n.category))&&(!p.topic.value||p.topic.value===n.category))
    const bins=Array(24).fill(0)
    items.forEach(n=>bins[new Date(Date.parse(n.published)+8*3600000).getUTCHours()]++)
    body.innerHTML=items.length?'<div class="hist">'+bins.map((v,i)=>`<i title="${i} 时 · ${v} 条" style="height:${v/Math.max(...bins)*100}%"></i>`).join('')+'</div><div class="feed">'+items.map(n=>`<article><time>${time(n.published).slice(-8,-3)}</time><div><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)} ↗</a>${n.summary?'<p>'+esc(n.summary)+'</p>':''}<small>${n.importance==='high'?'重磅 · ':''}${esc(n.source)} · ${esc(n.category)} · ${beijing(n.published)}${n.status==='fallback'?' · 上期':''}</small></div></article>`).join('')+'</div>':'该区间暂无符合条件的快讯'
  }
  if(id==='calendar'){
    body.innerHTML=(snapshot.calendar||[]).filter(e=>inRange(beijing(e.start))).map(e=>`<details><summary>${time(e.start)} · ${esc(e.title)}</summary>来源未提供历史、实际与预期对比</details>`).join('')||'所选日期暂无已核实日程'
  }
  if(id==='predictions'){
    const items=(snapshot.predictions||[]).filter(e=>Date.parse(e.end)>Date.now()&&Date.now()-Date.parse(e.fetched)<21600000&&Number.isFinite(e.probability)&&/^[\w-]+$/.test(e.slug)&&beijing(e.fetched)===end.value)
    p.coverage.textContent='仅有最近 6 小时内的有效快照 · 无历史概率'
    table(p,['合约事件','发生概率','24 小时变化','截止（北京）'],items.map(e=>[e.slug,`<a href="https://polymarket.com/event/${e.slug}">${esc(contractTitle(e.question))}</a>`,`<meter min="0" max="1" value="${e.probability}"></meter> ${number(e.probability*100,1)}%`,change(Number.isFinite(e.change)?e.change*100:null,'probability'),time(e.end)]))
  }
  if(id==='macro'){
    const rows=(p.category.value==='中国'?macroCnOrder:macroUsOrder).map(k=>snapshot.macro?.[k]).filter(Boolean)
    const data=rows.map(m=>[m,(m.history||[]).filter(([d])=>inRange(periodDate(d)))]).filter(([,h])=>h.length)
    const pair=data.find(([m])=>m.id===p.macro)||data[0]
    if(pair)p.coverage.textContent='实际覆盖 '+pair[1][0][0]+' 至 '+pair[1].at(-1)[0]+' · 按统计期'
    if(pair)plot(p.plot,[{name:pair[0].name,points:pair[1]}],pair[0].unit,'bar')
    table(p,['指标 / 统计期','实际','前值','较上期','预期','公布日','走势'],data.map(([m,h])=>[m.id,`<button class="asset macro-asset" data-macro-id="${m.id}">${esc(m.name)}</button><small>${esc(h.at(-1)[0])}</small>`,formatMacroValue({...m,value:h.at(-1)[1]}),formatMacroValue({...m,value:h.at(-2)?.[1]??(h.at(-1)[0]===m.period?m.previous:null)}),h.at(-1)[0]===m.period?formatMacroChange(m):'—','—','—',`<button data-series="${m.id}">查看走势</button>`]))
    all('[data-series]',body).forEach(b=>b.onclick=()=>{p.macro=b.dataset.series;update(p)})
  }
  if(id==='alerts'){
    const a=snapshot.alerts||{}
    const evidence=(a.evidence||[]).filter(e=>inRange(e.date))
    const status=end.value===today()&&Date.now()-Date.parse(snapshot.updated)<day&&({monitoring:'监测中',triggered:'已触发',reversed:'已逆转'})[a.oil]||'待核实'
    if(evidence.length)plot(p.plot,[...['DCOILWTICO','DCOILBRENTEU'].map(k=>({name:assets[k].name,points:evidence.map(e=>[e.date,e.values[k].drawdown])})),{name:'20% 阈值',points:evidence.map(e=>[e.date,20])}],'回撤 %')
    body.innerHTML=`<h3>原油持续回撤 · ${status}</h3>WTI 与布伦特连续 5 个有效交易日均较各自 90 日高位回撤至少 20%。
    <h3>美联储快速降息 · 待核实</h3>单次至少 50 BP 或连续会议累计至少 75 BP。缺少逐次<a href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm">会议决议</a>。
    <h3>主要央行同步宽松 · 待核实</h3>60 天内至少三家实质宽松。缺少美欧英日中完整政策记录。<p>信号不代表市场必然见底。</p>`
    if(evidence.length)table(p,['观测日','WTI 回撤','布伦特回撤'],evidence.map(e=>[e.date,esc(e.date),number(e.values.DCOILWTICO.drawdown)+'%',number(e.values.DCOILBRENTEU.drawdown)+'%']))
    for(const h of snapshot.alertHistory||[])if(inRange(h.date))body.insertAdjacentHTML('beforeend',`<p>${esc(h.date)} 原油 · ${{triggered:'触发',monitoring:'监测中',reversed:'逆转'}[h.status]||'待核实'}</p>`)
  }
}
async function update(p){
  const rev=++p.revision
  p.controller?.abort()
  p.result=null
  if(!p.aside.hidden)p.aside.innerHTML='数据已变化，重新总结 <button class="again">重新总结</button>'
  const extra=p.body.querySelector('.secondary')
  if(extra)observer.unobserve(extra)
  p.plot.replaceChildren();p.plot.redraw=null;p.body.replaceChildren()
  p.coverage.textContent='正在载入…'
  if(p.id==='rates')renderMarkets({})
  if(p.start.hidden)p.start.value=p.end.value
  if(!p.start.value||!p.end.value||p.start.value>p.end.value||(p.id!=='calendar'&&p.end.value>today())){
    p.coverage.textContent='请选择有效日期，起日不得晚于止日，历史不可选未来';return
  }
  try{
    if(lists[p.id]||p.id==='chart')await market(p,rev)
    else other(p)
  }catch(err){
    console.error(err)
    if(rev===p.revision)p.coverage.innerHTML='加载失败 <button class="retry">重试</button>'
  }
}
// Only use a configured same-origin server. Never put credentials in the client.
const summaryEndpoint=''
async function summary(p,retry=false){
  if(!retry&&!p.aside.hidden){
    p.controller?.abort()
    p.aside.hidden=true;p.ai.textContent='✦ AI 总结';p.ai.setAttribute('aria-expanded',false);return
  }
  p.aside.hidden=false;p.ai.textContent='收起分析';p.ai.setAttribute('aria-expanded',true)
  if(p.result){p.aside.textContent=p.result;return}
  if(!summaryEndpoint){
    p.aside.textContent='所选区间的 AI 服务未配置。'
    if(!$('#briefing').hidden){
      const link=document.createElement('a')
      link.href='#briefing'
      link.textContent='查看全市场 AI 研判 ↗'
      link.onclick=e=>{e.preventDefault();navigate(link.hash,true)}
      p.aside.append(link)
    }
    return
  }
  const rev=p.revision
  const title=p.el.querySelector('h2').textContent
  const facts=p.body.querySelector('table')?all('tbody tr',p.body).filter(r=>!lists[p.id]||p.keys.includes(r.dataset.key)).map(r=>all('td',r).map(c=>c.innerText)):p.body.innerText.slice(0,6000)
  if(!facts.length||facts.includes('暂无')||p.coverage.textContent.includes('失败')){p.aside.textContent='可用数据不足';return}
  p.aside.textContent='正在分析所选区间…'
  const controller=p.controller=new AbortController()
  const keys=p.keys.map(k=>({id:k,source:snapshot.quotes[k]?.sourceUrl}))
  try{
    const res=await fetch(summaryEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),
      body:JSON.stringify({module:p.id,keys,category:p.category?.value,period:p.coverage.textContent,updated:snapshot.updated,facts})})
    const result=await res.json()
    if(!res.ok||typeof result.summary!=='string'||!result.summary.trim())throw Error()
    if(p.revision===rev&&!controller.signal.aborted)p.aside.textContent=p.result=title+' · '+p.coverage.textContent+' · 截至 '+time(snapshot.updated)+'\n'+result.summary
  }catch{
    if(!controller.signal.aborted&&p.revision===rev)p.aside.innerHTML='分析失败 <button class="again">重试</button>'
  }
}
all('main section:not(#overview):not(#briefing):not(#sentiment)').forEach(initPanel)
const news=panels.news
news.topic=document.createElement('select')
news.topic.setAttribute('aria-label','快讯主题')
news.category.after(news.topic)
news.topic.onchange=()=>update(news)
news.category.innerHTML='<option>全部</option><option>突发</option>'
news.topic.insertAdjacentHTML('afterend','<label><input type="checkbox">高影响</label>')
news.high=news.el.querySelector('label input')
news.high.onchange=()=>update(news)
async function navigate(hash,remember=false){
  const [id,key]=hash.slice(1).split('/')
  const stock=['us','asia'].includes(id)
  const el=document.getElementById(stock?'stocks':id)
  if(!el||el.tagName!=='SECTION')return
  if(remember){
    history.replaceState({y:scrollY},'',location.href)
    history.pushState({},'',hash)
  }
  const p=panels[el.id]
  if(stock||lists[el.id]?.some(([k])=>k===key)){
    if(p.category)p.category.value=id==='asia'||asiaItems.some(([k])=>k===key)?'亚太':'美洲'
    p.keys=key?[key]:stockList(p).slice(0,3).map(a=>a[0])
    if(p.range.selectedIndex!==0)notify('已切回最近可用区间')
    p.range.selectedIndex=0;p.dates.hidden=true;applyRange(p)
    await update(p)
    const row=all('tr',p.body).find(r=>r.dataset.key===key)
    if(row){row.parentElement.closest('.scroll').scrollTop=row.offsetTop-44;row.animate([{background:'var(--tint)'},{background:'transparent'}],1800)}
  }
  el.scrollIntoView()
  all('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+el.id))
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-go],header a,.again,.retry')
  if(!b||!snapshot)return
  e.preventDefault()
  const p=panels[b.closest('section')?.id]
  if(b.matches('.again'))return summary(p,true)
  if(b.matches('.retry'))return update(p)
  all('#map details').forEach(d=>d.open=false)
  const k=b.dataset.go
  const id=Object.keys(lists).find(i=>lists[i].some(([key])=>k===key))
  navigate(k?'#'+id+'/'+k:b.hash,true)
})
window.onpopstate=e=>e.state?.y!=null?scrollTo(0,e.state.y):navigate(location.hash||'#overview')
function render(data){
  const initialLoad=!snapshot
  const freshQuotes=Object.entries(data.quotes).filter(([k,q])=>assets[k]&&q&&Number.isFinite(q.price)&&q.returns&&Date.parse(q.asOf)<=Date.now()&&Date.now()-Date.parse(q.asOf)<(q.assetType==='crypto'?10:22)*day)
  data={...data,quotes:Object.fromEntries(freshQuotes)}
  if(snapshot?.updated===data.updated)return
  snapshot=data
  historyCache.clear()
  main.hidden=false;$('#loading').hidden=true
  const now=Date.now()
  const b = data?.briefing
  const bValid = b && b.headline && b.summary && Array.isArray(b.highlights) && b.highlights.length
    && Number.isFinite(Date.parse(b.generatedAt)) && now - Date.parse(b.generatedAt) < 25 * 3600 * 1000
  $('#briefing').hidden = !bValid
  if (bValid) {
    const sent = $('#briefing-sentiment')
    sent.textContent = b.sentiment || ''
    sent.hidden = !b.sentiment
    sent.className = 'badge' + (/回暖/.test(b.sentiment) ? ' badge-up' : /避险|通胀/.test(b.sentiment) ? ' badge-down' : '')
    $('#briefing-headline').textContent = b.headline
    $('#briefing-summary').textContent = b.summary
    $('#briefing-highlights').innerHTML = b.highlights.map(h=>
      `<div class="briefing-card"><strong>${escapeText(h.topic || '')}</strong><p>${escapeText(h.text || '')}</p></div>`
    ).join('')
    const wp = (b.watchpoints || []).filter(Boolean)
    $('#briefing-watch').innerHTML = wp.length
      ? '<h4>近期关注焦点</h4><ul>' + wp.map(w=>'<li>'+escapeText(w)+'</li>').join('') + '</ul>'
      : ''
    const statusLabel = b.status === 'fallback' ? ' · 沿用上期' : b.status === 'cached' ? ' · 3小时内缓存' : ''
    const who = (b.providerName || b.provider || 'AI') + (b.model ? ' (' + b.model + ')' : '')
    $('#briefing-meta').textContent = `由 ${who} 生成 · 更新于 ${time(b.generatedAt)}（北京）${statusLabel} · ${b.disclaimer || '仅供参考，不构成投资建议。'}`
  }
  $('#readBrief').hidden=!bValid
  const sentHost = $('#SENTIMENT')
  const sentCards = [['us', data?.sentiment?.us], ['cn', data?.sentiment?.cn]]
    .filter(([, item]) => item && Number.isFinite(item.score) && item.ratingLabel)
  if (!sentCards.length) {
    sentHost.innerHTML = '<p class="sentiment-empty">暂无可核实恐贪数据</p>'
  } else {
    sentHost.innerHTML = sentCards.map(([key, item]) => {
      const comps = [
        ['前收盘', item.previousClose],
        ['1 周前', item.previous1Week],
        ['1 月前', item.previous1Month],
        ['1 年前', item.previous1Year],
      ].map(([lbl, val]) => {
        const txt = Number.isFinite(val) ? val.toFixed(1) : '—'
        const diff = Number.isFinite(val) ? item.score - val : null
        const delta = diff !== null ? `<small class="${diff>0?'up':diff<0?'down':''}">${diff>0?'+':''}${diff.toFixed(1)}</small>` : ''
        return `<div><span>${lbl}</span><b>${txt}</b>${delta}</div>`
      }).join('')
      const stamp = item.quoteTime || item.date || ''
      const stale = item.status === 'fallback' ? ' · 上期' : ''
      const detailBtn = Array.isArray(item.components) && item.components.length
        ? `<button class="asset sentiment-asset" data-sentiment-key="${key}">查看分项构成 (${item.components.length})</button>`
        : ''
      return `<div class="sentiment-card">
        <div class="sentiment-head">
          <h3>${esc(item.name)}</h3>
          <span class="sentiment-badge" style="color:${sentimentColor(item.score)}">${esc(item.ratingLabel)}</span>
        </div>
        ${sentimentGauge(item.score, item.ratingLabel)}
        <div class="sentiment-hist">${comps}</div>
        <div class="sentiment-foot">
          <small>${esc(item.source || '')} · ${esc(stamp)}${stale}</small>
          ${detailBtn}
        </div>
      </div>`
    }).join('')
  }
  renderMap()
  const prior=news.topic.value
  news.topic.replaceChildren(new Option('全部主题',''),...[...new Set((snapshot.news||[]).map(n=>n.category).filter(Boolean))].map(s=>new Option(s,s)))
  news.topic.value=prior
  if(news.topic.selectedIndex<0)news.topic.selectedIndex=0
  for(const p of Object.values(panels)){
    applyRange(p)
    if(p.id!=='calendar')p.start.max=p.end.max=today()
    update(p)
  }
  if(initialLoad)navigate(location.hash||'#overview')
}
async function refresh(){
  try{
    const response=await fetch('snapshot.json',{cache:'no-store',signal:AbortSignal.timeout(20000)})
    const data=await response.json()
    if(!response.ok||!data.quotes||!Number.isFinite(Date.parse(data.updated))||Date.parse(data.updated)<Date.parse(snapshot?.updated))throw Error()
    render(data)
    save('atlas-data',data)
    $('#status').textContent=(Date.now()-Date.parse(data.updated)>day?'快照陈旧 · ':'数据截至 ')+time(data.updated).slice(0,-3)+' 北京时间'
  }catch{
    if(snapshot)$('#status').textContent='刷新失败 · 沿用 '+time(snapshot.updated)
    else{$('#loading').innerHTML='行情加载失败 <button>重试</button>';$('#loading button').onclick=refresh}
  }
}
const cache=read('atlas-data',null)
if(cache?.quotes){render(cache);$('#status').textContent='缓存 · '+time(cache.updated)}
refresh()
setInterval(refresh,60000)
window.addEventListener('online',refresh)
window.addEventListener('offline',()=>$('#status').textContent='离线 · 已缓存')
new MutationObserver(()=>all('.plot').forEach(el=>el.redraw?.())).observe(document.documentElement,{attributes:true,attributeFilter:['data-mode']})
matchMedia('(prefers-color-scheme: dark)').onchange=()=>all('.plot').forEach(el=>el.redraw?.())
