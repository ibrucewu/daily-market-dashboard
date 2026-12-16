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

let loaded = new Date()
document.querySelector('#refresh').textContent = time(loaded)

// Match the build's 21-day observation limit even when all fetches fail
// and Pages continues serving a previously valid snapshot.
function state(row) {
  if (!row) return '数据缺失'
  const today = loaded.toLocaleDateString('sv-SE', {timeZone:'Asia/Shanghai'})
  const stale = Date.parse(today) - Date.parse(row.date) > 21 * 86400000
  if (row.status === 'fallback') return stale ? '沿用上期 · 已陈旧' : '更新失败 · 沿用上期'
  return stale ? '观测已陈旧' : '发布滞后'
}

function render(data) {
  const expanded = Array.from(document.querySelectorAll('article details'), d=>d.open)
  document.querySelector('#cards').replaceChildren()
  const rows = series.map(([key]) => data?.rows?.[key] ?? null)
  const status = document.querySelector('#status')
  const oldSnapshot = loaded - Date.parse(data?.updated) > 86400000
  const problems = instruments.filter(([id]) => state(data?.rows[id]) !== '发布滞后').length
  status.textContent = !instruments.some(([id])=>data?.rows[id]) ? '数据缺失'
    : oldSnapshot ? '快照超过 24 小时未更新'
    : problems ? `${problems} 项更新异常` : '抓取正常 · 非实时'
  status.classList.toggle('warning', oldSnapshot || problems > 0)
  if (data?.updated) document.querySelector('#stamp').textContent = time(data.updated)

  const facts = series.map(([key,name],i) => {
    const row = rows[i]
    if (state(row) !== '发布滞后') return name+' '+state(row)
    return '<span>'+name+' '+change(row.changes[0],key)+'</span>'
  })
  document.querySelector('#summary').innerHTML = oldSnapshot || !rows.some(Boolean)
    ? '市场摘要待更新。' : '与各自前次观测相比，'+facts.join('，')+'。'

  // Keep the report order independent of fetch success and snapshot key order.
  series.forEach(([key,name,label,unit,author,freq],i) => {
    const row = rows[i]
    const value = row ? row.value.toFixed(key==='DEXCHUS'?4:2)+'<small>'+unit+'</small>' : '—'
    const message = state(row)
    const badge = `<span class="${message==='发布滞后'?'lag':'warning'}">${message}</span>`
    const card = document.createElement('article')
    card.innerHTML = `
      <div><h3>${name}</h3><small>${label}</small></div>
      <div class="quote"><strong>${value}</strong>${change(row?.changes[0],key)}</div>
      <div class="meta"><time></time> · <a href="https://fred.stlouisfed.org/series/${key}">${author} / FRED ↗</a> · ${badge}</div>
      <details><summary>更新详情</summary>${key} · ${freq}<br>上次成功抓取（北京）<br>${row?time(row.fetched):'—'}</details>`
    card.querySelector('time').textContent = row?.date ?? '—'
    card.querySelector('details').open = !!expanded[i]
    document.querySelector('#cards').append(card)
    if (key === 'DGS10') {
      document.querySelector('#yield').innerHTML = value+' '+badge
      document.querySelector('#ten').innerHTML = row
        ? '<strong>'+value+'</strong>'+change(row.changes[0],key) : '数据缺失'
      document.querySelector('#ten').previousElementSibling.textContent = row
        ? (message === '发布滞后' ? '日度 · '+row.date.slice(5) : message) : '日度收益率'
    }

  })
  renderMarkets(data?.rows ?? {})
}

const groups = {
  DEXCHUS: [
    ['DEXUSEU','EUR/USD','美元'],['DEXJPUS','USD/JPY','日元'],
    ['DEXUSUK','GBP/USD','美元'],['DEXSZUS','USD/CHF','瑞郎'],['DEXCHUS','USD/CNY','元']
  ],
  DGS10: [
    ['DGS1MO','1个月'],['DGS3MO','3个月'],['DGS6MO','6个月'],['DGS1','1年'],
    ['DGS2','2年'],['DGS5','5年'],['DGS10','10年'],['DGS30','30年'],
    ['DFEDTARL','政策下限'],['DFEDTARU','政策上限']
  ],
  DCOILWTICO: [['DCOILBRENTEU','Brent 原油','美元/桶'],['DCOILWTICO','WTI 原油','美元/桶']]
}
const instruments = Object.values(groups).flat()
const isRate = key => key.startsWith('DG') || key.startsWith('DF')

function renderMarkets(rows) {
  for (const [id,items] of Object.entries(groups)) {
    const entries = items.map(([key,name,unit='%'])=>{
      const row = rows[key]
      const digits = key.startsWith('DEX') ? 4 : 2
      const value = row ? row.value.toFixed(digits)+' '+unit : '—'
      const source = key.startsWith('DCOIL') ? 'EIA' : '美联储'
      const link = '<a href="https://fred.stlouisfed.org/series/'+key+'">'+name+' ↗</a>'
      const metadata = '<small class="row-state">'+(row?.date ?? '—')+'<br>'+state(row)+'</small>'
      return [link+metadata,value,...periods.map((_,j)=>change(row?.changes[j],key)),
        source+' / FRED',row ? time(row.fetched) : '—']
    })
    drawTable(document.getElementById(id),['指标 / 观测日','最新值',...periods,'来源','抓取（北京）'],entries)
  }

  function aligned(keys) {
    const points = keys.map(k=>rows[k])
    return points.every(p=>p && p.date===points[0].date && state(p)==='发布滞后')
  }
  const spread = document.querySelector('#spread')
  spread.textContent = '— 暂无同日有效值'
  if (aligned(['DGS10','DGS2'])) {
    spread.innerHTML = change(Math.round((rows.DGS10.value-rows.DGS2.value)*100),'DGS10')
    spread.append(' · '+rows.DGS10.date)
  }
  const target = document.querySelector('#target')
  target.textContent = '— 暂无同日有效值'
  if (aligned(['DFEDTARL','DFEDTARU']) && rows.DFEDTARL.value<=rows.DFEDTARU.value) {
    target.textContent = rows.DFEDTARL.value.toFixed(2)+'–'+rows.DFEDTARU.value.toFixed(2)+'% · '+rows.DFEDTARL.date
  }
  const terms = groups.DGS10.slice(0,8)
  const curve = document.querySelector('#curve')
  curve.textContent = '期限数据不足或观测日不一致，暂不绘制曲线。'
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
  const title = host.closest('section').querySelector('h2').textContent
  const left = host.firstElementChild?.scrollLeft ?? 0
  host.innerHTML = `<div class="scroll" tabindex="0" role="region" aria-label="${title}">
    <table><thead><tr>${columns.map(c=>'<th scope="col">'+c+'</th>').join('')}</tr></thead>
    <tbody>${entries.map(([name,...cells])=>`<tr><th scope="row">${name}</th>
      ${cells.map(c=>'<td>'+c+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`
  host.firstElementChild.scrollLeft = left
}

const events = document.querySelector('[data-table="events"]')
events.insertAdjacentHTML('beforebegin','<p class="coverage">未接入实时合约。以下为监测主题，尚无已核实概率。</p>')
drawTable(events,['监测主题','概率','变化（百分点）','截止时间（北京）'],
  ['美联储下次利率决议','美国核心 CPI','美国核心 PCE','美国非农就业','美国失业率',
   '美国 GDP','10 年期美债收益率','30 年期美债收益率'].map(name=>[name,'—','—','—']))
document.querySelectorAll('#report section').forEach(section=>{
  section.insertAdjacentHTML('beforeend','<p class="reading">解读　待更新</p>')
})
const theme = document.querySelector('#theme')
theme.addEventListener('click', () => {
  const dark = document.documentElement.classList.toggle('dark')
  theme.setAttribute('aria-pressed', String(dark))
})

const menu = document.querySelector('.jump select')
const shortNames = ['美股','外汇','美债','加密','商品','亚洲','预测','预警','日历','研判']
document.querySelectorAll('#report section').forEach((section,i)=>{
  section.id ||= 'part-'+i
  const link = document.createElement('a')
  link.href = '#'+section.id
  link.textContent = shortNames[i]
  document.querySelector('.links').append(link)
  menu.add(new Option(section.querySelector('h2').textContent,link.hash))
})
menu.onchange = () => {
  if (menu.value) location.hash = menu.value
  menu.selectedIndex = 0
}
const links = [...document.querySelectorAll('.jump a')]
function highlight() {
  const current = links.filter(a=>document.querySelector(a.hash).getBoundingClientRect().top<=90).pop()
  for (const link of links) link.classList.toggle('active',link===current)
}
window.addEventListener('scroll',highlight,{passive:true})
highlight()

let snapshot = null
let selected = 0
const choices = document.querySelector('#choices')
series.forEach(([,name],i)=>{
  const button = document.createElement('button')
  button.textContent = name
  button.onclick = () => {
    selected = i
    chart()
  }
  choices.append(button)
})

function chart() {
  const [key,name] = series[selected]
  const row = snapshot?.rows[key]
  Array.from(choices.children).forEach((button,i)=>button.setAttribute('aria-pressed',i===selected))
  document.querySelector('#caption').textContent =
    name+' · '+(key==='DGS10'?'基点 BP':'百分比')+' · 观测日 '+(row?.date ?? '—')+' · '+state(row)
  const values = row?.changes ?? []
  const scale = Math.max(0,...values.filter(Number.isFinite).map(Math.abs)) || 1
  document.querySelector('#bars').innerHTML = periods.map((period,i)=>{
    const value = values[i]
    const width = Number.isFinite(value) ? 50*Math.abs(value)/scale : 0
    return `<div class="bar"><span>${period}</span>
      <div class="track" aria-hidden="true"><i class="${value<0?'down':'up'}"
        style="width:${width}%;left:${value<0?50-width:50}%"></i></div>
      <div>${change(value,key)}</div></div>`
  }).join('')
}

async function refresh() {
  let failed = false
  try {
    const response = await fetch('snapshot.json',{cache:'no-store',signal:AbortSignal.timeout(20000)})
    const next = await response.json()
    if (!response.ok || !next?.rows || !Number.isFinite(Date.parse(next.updated))
        || (snapshot && Date.parse(next.updated)<Date.parse(snapshot.updated))) throw Error()
    if (!instruments.every(([key]) => {
      const row = next.rows[key]
      return row == null || (Number.isFinite(row?.value) && Array.isArray(row.changes)
        && row.changes.length === periods.length && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && Number.isFinite(Date.parse(row.date)))
    })) throw Error('Invalid snapshot')
    snapshot = next
  } catch {
    failed = true
  }
  loaded = new Date()
  document.querySelector('#refresh').textContent = time(loaded)
  render(snapshot)
  chart()
  highlight()
  if (failed && snapshot) {
    const status = document.querySelector('#status')
    status.textContent = '刷新失败 · 沿用快照'
    status.classList.add('warning')
  }
}
refresh()
setInterval(refresh, 5*60*1000)
