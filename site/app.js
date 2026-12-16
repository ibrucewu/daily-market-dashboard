const series = [
  ['DEXCHUS','USD/CNY','美元兑人民币 · 日度参考汇率','元','美联储理事会','日度 · 每周发布'],
  ['DGS10','10 年美债','日度恒定期限收益率','%','美联储理事会','工作日发布'],
  ['DCOILWTICO','WTI 原油','库欣日度现货价','美元/桶','EIA','日度 · 滞后发布']
]
const periods = ['日变动','本周','7天','14天','1个月','3个月','6个月','12个月','YTD']
const time = iso => new Date(iso).toLocaleString('zh-CN', {timeZone:'Asia/Shanghai',hour12:false})
function change(x, key) {
  if (!Number.isFinite(x)) return '—'
  const unit = key === 'DGS10' ? ' BP' : key === 'probability' ? ' 个百分点' : '%'
  return `<b class="${x>0?'up':x<0?'down':''}">${x>0?'+':''}${x.toFixed(2)}${unit}</b>`
}

const icons = {
  DEXCHUS: 'M3 8h17l-5-5M21 16H4l5 5',
  DGS10: 'M2 8l10-5 10 5H2Zm3 3v7m5-7v7m4-7v7m5-7v7M2 21h20',
  DCOILWTICO: 'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13ZM9 15q0 3 3 3'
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
  const problems = rows.filter(row => state(row) !== '发布滞后').length
  status.textContent = rows.every(row => !row) ? '数据缺失'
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
      <div class="instrument">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>
        <h2>${name}</h2>
      </div>
      <div class="basis">${label}</div>
      <strong>${value}</strong>
      <div class="move">日变动　${change(row?.changes[0],key)}</div>
      <div class="meta">观测日 <time></time> ${badge}</div>
      <a href="https://fred.stlouisfed.org/series/${key}">${author} / FRED ↗</a>
      <details><summary>更新详情</summary>${key} · ${freq}<br>上次成功抓取（北京）<br>${row?time(row.fetched):'—'}</details>`
    card.querySelector('time').textContent = row?.date ?? '—'
    card.querySelector('details').open = !!expanded[i]
    document.querySelector('#cards').append(card)
    if (key === 'DGS10') document.querySelector('#yield').innerHTML = value+' '+badge

    const columns = ['指标','最新值',...periods,'观测日']
    const entries = pending[key].map(asset=>unavailable(asset,columns))
    entries.push([name+'<br>'+badge,value,...periods.map((_,j)=>change(row?.changes[j],key)),
      card.querySelector('time').outerHTML])
    drawTable(document.getElementById(key),columns,entries)
  })
}

const pending = {DEXCHUS:['美元指数 DXY','EUR/USD','USD/JPY','GBP/USD','USD/CHF'], DGS10:[], DCOILWTICO:['黄金期货','白银','Brent 原油']}
const layouts = {
  equities:[['指数','今日开盘','今日涨跌','昨日涨跌','年初至今（前收）'],
    ['标普500','纳斯达克','道琼斯','罗素2000']],
  crypto:[['资产','最新价（美元）','日内（UTC）','滚动 24 小时','本周'],['BTC','ETH','SOL']],
  events:[['监测主题','概率','变化（百分点）','截止时间（北京）'],
    ['美联储下次利率决议','美国核心 CPI','美国核心 PCE','美国非农就业','美国失业率',
      '美国 GDP','10 年期美债收益率','30 年期美债收益率']]
}

const asia = [
  ['中国','上证指数'],['中国','深证成指'],['中国','创业板指'],['中国','沪深300'],
  ['中国','半导体'],['中国香港','恒生指数'],['日本','日经225'],['日本','TOPIX'],
  ['韩国','KOSPI'],['韩国','KOSDAQ']
]

function unavailable(name,columns) {
  return [name+' <span class="pending">未接入</span>',...columns.slice(1).map(()=>'—')]
}

function drawTable(host,columns,entries) {
  if (host.dataset.table) {
    const note = document.createElement('p')
    note.className = 'coverage'
    note.textContent = host.dataset.table === 'events'
      ? '未接入实时合约。以下为监测主题，尚无已核实概率。' : '行情未接入'
    host.before(note)
  }
  const title = host.closest('section').querySelector('h2').textContent
  const left = host.firstElementChild?.scrollLeft ?? 0
  host.innerHTML = `<div class="scroll" tabindex="0" role="region" aria-label="${title}">
    <table><thead><tr>${columns.map(c=>'<th scope="col">'+c+'</th>').join('')}</tr></thead>
    <tbody>${entries.map(([name,...cells])=>`<tr><th scope="row">${name}</th>
      ${cells.map(c=>'<td>'+c+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`
  host.firstElementChild.scrollLeft = left
}

document.querySelectorAll('[data-table]').forEach(host=>{
  if (host.dataset.table === 'asia') {
    drawTable(host,['国家/地区','指数','收盘点位','涨跌'],
      asia.map(([region,index])=>[region,index,'—','—']))
    return
  }
  const [columns,assets] = layouts[host.dataset.table]
  drawTable(host,columns,assets.map(name=>[name,...columns.slice(1).map(()=>'—')]))
})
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
    if (!series.every(([key]) => {
      const row = next.rows[key]
      return row === null || (Number.isFinite(row?.value) && Array.isArray(row.changes)
        && row.changes.length === periods.length && Number.isFinite(Date.parse(row.date)))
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
