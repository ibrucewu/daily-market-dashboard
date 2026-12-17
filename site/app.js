const series = [
  ['DEXCHUS','USD/CNY','美元兑人民币 · 日度参考汇率','元','美联储理事会','日度 · 每周发布'],
  ['DGS10','10 年美债','日度恒定期限收益率','%','美联储理事会','工作日发布'],
  ['DCOILWTICO','WTI 原油','库欣日度现货价','美元/桶','EIA','日度 · 滞后发布']
]
const periods = ['日变动','本周','7天','14天','1个月','3个月','6个月','12个月','YTD']
const time = iso => new Date(iso).toLocaleString('zh-CN', {timeZone:'Asia/Shanghai',hour12:false})
function change(x, key) {
  if (!Number.isFinite(x)) return '—'
  const unit = isRate(key) ? ' BP' : key === 'probability' ? ' 个百分点' : '%'
  return `<b class="${x>0?'up':x<0?'down':''}">${x>0?'+':''}${x.toFixed(2)}${unit}</b>`
}

const groups = {
  DEXCHUS: [
    ['DEXUSEU','EUR/USD','美元'],['DEXJPUS','USD/JPY','日元'],
    ['DEXUSUK','GBP/USD','美元'],['DEXSZUS','USD/CHF','瑞郎'],['DEXCHUS','USD/CNY','元'],['DEXKOUS','USD/KRW','韩元']
  ],
  DGS10: [
    ['DGS1MO','1个月'],['DGS3MO','3个月'],['DGS6MO','6个月'],['DGS1','1年'],
    ['DGS2','2年'],['DGS5','5年'],['DGS10','10年'],['DGS30','30年'],
    ['DFEDTARL','政策下限'],['DFEDTARU','政策上限'],['DFF','有效联邦基金利率']
  ],
  DCOILWTICO: [['DCOILBRENTEU','Brent 原油','美元/桶'],['DCOILWTICO','WTI 原油','美元/桶']]
}
const asiaItems = [
  ['SHANGHAI','上证指数','点'],['SHENZHEN','深证成指','点'],['CHINEXT','创业板指','点'],
  ['CSI300','沪深300','点'],['STAR50','科创50','点'],['HSI','恒生指数','点'],
  ['NIKKEI','日经225','点'],['TOPIX','TOPIX ETF (1306.T)','JPY'],
  ['KOSPI','KOSPI','点'],['KOSDAQ','KOSDAQ','点'],
  ['CN_SEMI','中证全指半导体','点'],['KR_SEMI','韩国半导体 ETF (091160.KS)','KRW']
]
const instruments = Object.values(groups).flat()
const isRate = key => key.startsWith('DG') || key.startsWith('DF')

function renderMarkets(rows) {
  for (const [id,items] of Object.entries(groups)) {
    const entries = items.filter(([key])=>rows[key]).map(([key,name,unit='%'])=>{
      const row = rows[key]
      const digits = key.startsWith('DEX') ? 4 : 2
      const value = row ? row.value.toFixed(digits)+' '+unit : '—'
      const label = '<button class="asset" data-id="'+key+'">'+name+'</button>'+'<small class="row-state">'+row.date+(row.status==='fallback'?' · 上期':'')+'</small>'
      return [label,value,...row.changes.map(x=>change(x,key))]
    })
    drawTable(document.getElementById(id),['指标 / 观测日','最新值',...periods],entries)
  }
  const yieldBox = document.querySelector('#yield')
  yieldBox.parentElement.hidden = !rows.DGS10
  if (rows.DGS10) yieldBox.textContent = rows.DGS10.value.toFixed(2)+'%'
  function aligned(keys) {
    const points = keys.map(k=>rows[k])
    return points.every(p=>p && p.date===points[0].date && p.status==='ok')
  }
  const spread = document.querySelector('#spread')
  spread.parentElement.hidden = true
  if (aligned(['DGS10','DGS2'])) {
    spread.parentElement.hidden = false
    spread.innerHTML = change(Math.round((rows.DGS10.value-rows.DGS2.value)*100),'DGS10')
    spread.append(' · '+rows.DGS10.date)
  }
  const target = document.querySelector('#target')
  target.parentElement.hidden = true
  if (aligned(['DFEDTARL','DFEDTARU']) && rows.DFEDTARL.value<=rows.DFEDTARU.value) {
    target.parentElement.hidden = false
    target.textContent = rows.DFEDTARL.value.toFixed(2)+'–'+rows.DFEDTARU.value.toFixed(2)+'% · '+rows.DFEDTARL.date
  }
  const terms = groups.DGS10.slice(0,8)
  const curve = document.querySelector('#curve')
  curve.replaceChildren()
  if (!aligned(terms.map(([id])=>id))) return
  const yields = terms.map(([id])=>rows[id].value)
  const min = Math.min(...yields)
  const range = Math.max(...yields)-min || 1
  const points = yields.map((v,i)=>[34+i*80,150-112*(v-min)/range])
  curve.innerHTML = `<svg viewBox="0 0 628 196" role="img" aria-label="美国国债收益率，各期限等距排列">
    <polyline fill="none" stroke="currentColor" stroke-width="2" points="${points.join(' ')}"/>
    ${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4"/>
      <text x="${x}" y="${y-12}">${yields[i].toFixed(2)}%</text>
      <text x="${x}" y="184">${terms[i][1]}</text>`).join('')}</svg>`
  curve.prepend('美债收益率 · '+rows.DGS10.date+' · 各期限等距排列')
}
function drawTable(host,columns,entries) {
  host.closest('section').hidden = !entries.length && host.id==='releases'
  if (!entries.length) { host.textContent='暂无可核实数据'; return }
  const title = host.closest('section').querySelector('h2').textContent
  const left = host.firstElementChild?.scrollLeft ?? 0
  host.innerHTML = `<div class="scroll" tabindex="0" role="region" aria-label="${title}">
    <table><thead><tr>${columns.map(c=>'<th scope="col">'+c+'</th>').join('')}</tr></thead>
    <tbody>${entries.map(([name,...cells])=>`<tr><th scope="row">${name}</th>
      ${cells.map(c=>'<td>'+c+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`
  host.firstElementChild.scrollLeft = left
}

const $ = selector => document.querySelector(selector)
const escapeText = text => {
  const node = document.createElement('span')
  node.textContent = text
  return node.innerHTML
}
let snapshot
let selected = 'DGS10'
function render(data) {
  const now = Date.now()
  const rows = {}
  for (const [id] of instruments) {
    const r = data?.rows?.[id]
    if (r && Number.isFinite(r.value) && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
        && now-Date.parse(r.date)<22*86400000 && Array.isArray(r.changes) && r.changes.length===9)
      rows[id] = r
  }
  renderMarkets(rows)
  const asiaRows = {}
  for (const [id] of asiaItems) {
    const r = data?.asia?.[id]
    if (r && Number.isFinite(r.value) && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
        && now-Date.parse(r.date)<22*86400000 && Array.isArray(r.changes) && r.changes.length===9)
      asiaRows[id] = r
  }
  const asiaEntries = asiaItems.filter(([key])=>asiaRows[key]).map(([key,name,unit])=>{
    const row = asiaRows[key]
    const value = row.value.toFixed(2)+' '+unit
    const label = '<button class="asset" data-id="'+key+'">'+name+'</button>'+'<small class="row-state">'+row.date+(row.status==='fallback'?' · 上期':'')+'</small>'
    return [label,value,...row.changes.map(x=>change(x,key))]
  })
  drawTable($('#ASIA'),['指标 / 观测日','最新值',...periods],asiaEntries)
  const alert = data?.alerts
  const fresh = now-Date.parse(data?.updated)<86400000 && rows.DCOILWTICO?.status==='ok' && rows.DCOILBRENTEU?.status==='ok'
  $('#signal').textContent = fresh && ({monitoring:'监测中',triggered:'已触发',reversed:'已逆转'})[alert?.oil] || '待核实'
  $('#proof').replaceChildren()
  for(const day of alert?.evidence ?? []){
    const line=document.createElement('small')
    line.textContent=day.date+'　WTI '+day.values.DCOILWTICO.drawdown.toFixed(2)+'%　布伦特 '+day.values.DCOILBRENTEU.drawdown.toFixed(2)+'%'
    $('#proof').append(line)
  }
  const predictions = (data?.predictions ?? []).filter(e=>e && Date.parse(e.end)>now &&
    now-Date.parse(e.fetched)<21600000 && Number.isFinite(e.probability) &&
    e.probability>=0 && e.probability<=1 && /^[a-zA-Z0-9_-]+$/.test(e.slug) && e.question)
  drawTable($('#events'),['合约事件','事件发生概率','24 小时变化','截止（北京）'],predictions.map(e=>[
    '<a href="https://polymarket.com/event/'+e.slug+'">'+escapeText(contractTitle(e.question))+'</a>'+(e.status==='fallback'?' · 上期':''),
    (100*e.probability).toFixed(1)+'%', Number.isFinite(e.change)?change(e.change*100,'probability'):'—',time(e.end)
  ]))
  if (!predictions.length) {
    $('#predictions').hidden=false
    $('#events').textContent='暂无相关市场'
  }
  const calendar = (data?.calendar ?? []).filter(e=>e?.title && Date.parse(e.start)>now)
  drawTable($('#releases'),['经济指标','公布时间（北京）'],calendar.map(e=>[escapeText(e.title),time(e.start)]))

  const picks = ['DGS10','DEXCHUS','DCOILWTICO','DEXUSEU','DEXJPUS','DCOILBRENTEU']
  const active = [...picks,...Object.keys(rows).filter(id=>!picks.includes(id))].filter(id=>rows[id]).slice(0,6)
  $('#overview').hidden = !active.length
  $('#watch').innerHTML = active.map(id=>{
    const [,name,unit='%'] = instruments.find(([k])=>k===id)
    const r=rows[id]
    const section = isRate(id)?'rates':id.startsWith('DEX')?'fx':'oil'
    return `<a href="#${section}"><span>${name}${id.startsWith('DGS')?'美债':''}</span>
      <small>${r.date}${r.status==='fallback'?' · 上期':''}</small>
      <em><strong>${r.value.toFixed(section==='fx'?4:2)}<small>${unit}</small></strong>${change(r.changes[0],id)}</em></a>`
  }).join('')
  $('#summary').textContent = '日度参考行情 · 涨跌相对各自前次观测'
  const available = series.filter(([id])=>rows[id]?.changes.some(Number.isFinite))
  $('#chart').hidden = !available.length
  if (available.length) {
    if (!available.some(([id])=>id===selected)) selected=available[0][0]
    $('#choices').replaceChildren()
    for (const [id,name] of available) {
      const button=document.createElement('button')
      button.textContent=name
      button.onclick=()=>{selected=id; chart()}
      $('#choices').append(button)
    }
    chart()
  }
  const sections=[...document.querySelectorAll('[data-nav]:not([hidden])')]
  $('main').hidden = $('.jump').hidden = !sections.length
  $('.links').innerHTML=sections.map(s=>`<a href="#${s.id}">${s.dataset.nav}</a>`).join('')
  menu.replaceChildren(new Option('全部分区',''),...sections.map(s=>new Option(s.dataset.nav,'#'+s.id)))
  const status=$('#status')
  status.textContent=!sections.length?'行情暂不可用，稍后自动重试':now-Date.parse(data.updated)>86400000?'快照已陈旧':'非实时行情'
  status.classList.toggle('warning',status.textContent!=='非实时行情')
  highlight()

  function chart(){
    const index=available.findIndex(([id])=>id===selected)
    const [key,name]=available[index]
    const row=rows[key]
    const choices=$('#choices')
  Array.from(choices.children).forEach((button,i)=>button.setAttribute('aria-pressed',i===index))
  document.querySelector('#caption').textContent =
    name+' · '+(key==='DGS10'?'基点 BP':'百分比')+' · 观测日 '+(row?.date ?? '—')
  const values = row?.changes ?? []
  const scale = Math.max(0,...values.filter(Number.isFinite).map(Math.abs)) || 1
  document.querySelector('#bars').innerHTML = periods.map((period,i)=>{
    const value = values[i]
    if (!Number.isFinite(value)) return ""
    const width = Number.isFinite(value) ? 50*Math.abs(value)/scale : 0
    return `<div class="bar"><span>${period}</span>
      <div class="track" aria-hidden="true"><i class="${value<0?'down':'up'}"
        style="width:${width}%;left:${value<0?50-width:50}%"></i></div>
      <div>${change(value,key)}</div></div>`
  }).join('')
}

}
const menu=$('.jump select')
menu.onchange=()=>{if(menu.value) location.hash=menu.value;menu.selectedIndex=0}
function highlight(){
  const links=[...document.querySelectorAll('.jump a')]
  const current=links.filter(a=>$(a.hash).getBoundingClientRect().top<=90).pop()
  links.forEach(a=>a.classList.toggle('active',a===current))
}
window.addEventListener('scroll',highlight,{passive:true})
async function refresh() {
  let failed = false
  if(snapshot) $('#status').textContent='刷新中'
  try {
    const response = await fetch('snapshot.json',{cache:'no-store',signal:AbortSignal.timeout(20000)})
    const next = await response.json()
    if (!response.ok || !next?.rows || !Number.isFinite(Date.parse(next.updated))
        || (snapshot && Date.parse(next.updated)<Date.parse(snapshot.updated))) throw Error()
    snapshot = next
    try { localStorage.setItem('market-v3',JSON.stringify(next)) } catch {}
  } catch {
    failed = true
  }
  $('#loading').hidden=true
  if(!snapshot) {
    render({rows:{}})
    $('#status').textContent='行情加载失败，稍后重试'
    return
  }
  render(snapshot)
  if (failed && snapshot) {
    const status = document.querySelector('#status')
    status.textContent = navigator.onLine?'刷新失败 · 沿用快照':'离线 · 已缓存'
    status.classList.add('warning')
  }
}
try {
  const cached=JSON.parse(localStorage.getItem('market-v3'))
  if(cached?.rows && Number.isFinite(Date.parse(cached.updated))) {
    snapshot=cached
    render(snapshot)
    $('#loading').hidden=true
  }
} catch {}
refresh()
setInterval(refresh, 60000)
window.addEventListener('online',refresh)
window.addEventListener('offline',()=>{ $('#status').textContent='离线 · 已缓存' })

document.addEventListener('click',event=>{
  const key=event.target.closest('.asset')?.dataset.id
  const q=snapshot?.quotes?.[key]
  const row=snapshot?.rows?.[key] || snapshot?.asia?.[key]
  if(!q || !row) return
  const panel=$('#detail')
  panel.innerHTML='<h2></h2><p></p>'+periods.map((label,i)=>
    '<article><span>'+label+'<small> '+escapeText(q.baseDates?.[i] || '')+'</small></span>'+change(row.changes[i],key)+'</article>').join('')
  const unit = q.unit ? ' '+q.unit : isRate(key)?'%':key.startsWith('DEX')?' '+q.currency:' 美元/桶'
  panel.querySelector('h2').textContent=q.name+' · '+q.price.toFixed(key.startsWith('DEX')?4:2)+unit
  panel.querySelector('p').textContent=q.source+' · 观测日 '+q.asOf+' · '+(q.dataStatus==='stale'?'上期':'延迟发布')+'。下列日期为比较基准日。'
  $('dialog').showModal()
})

// Only translate complete matching contracts. Preserve unknown terms verbatim.
function contractTitle(question) {
  const months = 'january february march april may june july august september october november december'.split(' ')
  const month = word => months.findIndex(m=>m===word || m.slice(0,3)===word)+1
  const text = question.trim().toLowerCase().replace(/\s+/g,' ')
  const meeting = text.match(/^will (?:there be no change in fed interest rates|the fed (increase|decrease) interest rates by (\d+)(\+?) bps) after the ([a-z]+) (\d{4}) meeting\?$/)
  if (meeting && month(meeting[4])) {
    const [,direction,size,plus,name,year] = meeting
    const action = direction
      ? (direction==='increase'?'加息':'降息')+(plus?'至少':'')+size+'个基点'
      : '维持利率不变'
    return `美联储会在${year}年${month(name)}月的议息会议上${action}吗？`
  }
  const path = text.match(/^will the fed ([a-z]+-[a-z]+-[a-z]+) in the next three decisions \(([a-z]+-[a-z]+-[a-z]+)\)\?$/)
  if (path) {
    const verbs = new Map([['pause','维持利率不变'],['hike','加息'],['cut','降息']])
    const actions = path[1].split('-').map(x=>verbs.get(x))
    const dates = path[2].split('-').map(month)
    if (actions.every(Boolean) && dates.every(Boolean)) {
      const steps = dates.map((m,i)=>m+'月'+actions[i])
      return '美联储会在'+steps.join('、')+'吗？'
    }
  }
  return question
}
