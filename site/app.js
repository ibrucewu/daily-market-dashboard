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
const loaded = new Date()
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
    document.querySelector('#cards').append(card)
    if (key === 'DGS10') document.querySelector('#yield').innerHTML = value+' '+badge

    const columns = ['指标','最新值',...periods,'观测日']
    const entries = pending[key].map(asset=>unavailable(asset,columns))
    entries.push([name+'<br>'+badge,value,...periods.map((_,j)=>change(row?.changes[j],key)),
      card.querySelector('time').outerHTML])
    drawTable(document.getElementById(key),columns,entries)
  })
}

const pending = {DEXCHUS:['DXY'], DGS10:[], DCOILWTICO:['黄金','白银']}
const stocks = ['市场','最新值','日变动','盘中','开盘','前收','收盘','本周']
const layouts = {
  equities:[stocks,['标普 500','纳指']],
  asia:[stocks,['中国','日本','韩国']],
  crypto:[['资产','最新值','日内','滚动 24 小时','本周'],['BTC']],
  events:[['事件','概率','变化（百分点）','截止时间（北京）'],['']]
}

function unavailable(name,columns) {
  return [name+' <span class="pending">未接入</span>',...columns.slice(1).map(()=>'—')]
}

function drawTable(host,columns,entries) {
  const title = host.closest('section').querySelector('h2').textContent
  host.innerHTML = `<div class="scroll" tabindex="0" role="region" aria-label="${title}">
    <table><thead><tr>${columns.map(c=>'<th scope="col">'+c+'</th>').join('')}</tr></thead>
    <tbody>${entries.map(([name,...cells])=>`<tr><th scope="row">${name}</th>
      ${cells.map(c=>'<td>'+c+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`
}

document.querySelectorAll('[data-table]').forEach(host=>{
  const [columns,assets] = layouts[host.dataset.table]
  drawTable(host,columns,assets.map(name=>unavailable(name,columns)))
})
document.querySelectorAll('#report section').forEach(section=>{
  section.insertAdjacentHTML('beforeend','<p class="reading">解读　待更新</p>')
})
fetch('snapshot.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(render)
