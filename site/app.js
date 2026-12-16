const series = [
  ['DEXCHUS','美元兑人民币','USD/CNY · 参考汇率','元','美联储理事会','日度 · 每周发布'],
  ['DGS10','美国 10 年期国债收益率','US10Y · 恒定期限','%','美联储理事会','工作日发布'],
  ['DCOILWTICO','WTI 原油','WTI · 库欣现货','美元/桶','美国能源信息署 EIA','日度 · 滞后发布']
]
const periods = ['今日','本周','7天','14天','1个月','3个月','6个月','12个月','YTD']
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

  const table = document.querySelector('table')
  table.innerHTML = '<thead><tr><th>指标</th>' +
    periods.map(p => '<th scope="col">'+p+'</th>').join('') + '</tr></thead><tbody></tbody>'

  series.forEach(([key,name,label,unit,author,freq], i) => {
    const row = rows[i]
    const message = state(row)
    const warning = message !== '发布滞后'
    const card = document.createElement('article')
    card.innerHTML = `
      <div class="instrument">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>
        <h2>${name}</h2>
      </div>
      <div class="quote">
        <strong>${row ? row.value.toFixed(key==='DEXCHUS'?4:2) : '—'}<small>${unit}</small></strong>
        <div>今日 ${change(row?.changes[0],key)}</div>
      </div>
      <div class="meta">观测日 <time></time><span class="${warning?'warning':'lag'}">${message}</span></div>
      <div class="source">
        <a href="https://fred.stlouisfed.org/series/${key}">${author} / FRED ↗</a>
        <details>
          <summary>详情</summary>
          <div>${label} · ${key}<br>${freq}<br>上次成功抓取 ${row?time(row.fetched):'—'}</div>
        </details>
      </div>`
    card.querySelector('time').textContent = row?.date ?? '—'
    document.querySelector('#cards').append(card)
    table.tBodies[0].insertAdjacentHTML('beforeend',
      `<tr><th scope="row">${label.split(' ·')[0]}${warning?'<small>'+message+'</small>':''}</th>` +
      periods.map((_,i)=>'<td>'+change(row?.changes[i],key)+'</td>').join('')+'</tr>')
  })
}
fetch('snapshot.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(render)
