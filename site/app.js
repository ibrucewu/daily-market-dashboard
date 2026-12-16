const series = [
  ['DEXCHUS','美元兑人民币','USD/CNY · 参考汇率','元','美联储理事会','日度 · 每周发布'],
  ['DGS10','美国 10 年期国债','10Y · 收益率','%','美联储理事会','工作日发布'],
  ['DCOILWTICO','WTI 原油','WTI · 库欣现货','美元/桶','美国能源信息署 EIA','日度 · 滞后发布']
]
const periods = ['今日','本周','7天','14天','1月','3月','6月','12月','YTD']
const time = iso => new Date(iso).toLocaleString('zh-CN', {timeZone:'Asia/Shanghai',hour12:false})
function change(x, key) {
  if (!Number.isFinite(x)) return '—'
  const unit = key === 'DGS10' ? ' BP' : key === 'probability' ? ' 个百分点' : '%'
  return `<b class="${x>0?'up':x<0?'down':''}">${x>0?'+':''}${x.toFixed(2)}${unit}</b>`
}
function render(data) {
  document.querySelector('#stamp').textContent = data ?
    '快照生成于 '+time(data.updated)+' 北京时间 · 非实时报价' : '快照缺失 · 暂无可用数据'
  const table = document.querySelector('table')
  table.innerHTML = '<tr><th>品种</th>'+periods.map(p=>'<th>'+p+'</th>').join('')+'</tr>'
  for (const [key,name,label,unit,author,freq] of series) {
    const row = data?.rows[key]
    const status = !row ? '数据缺失' : row.status==='fallback' ? '更新失败 · 沿用上期' : '已抓取 · 发布滞后'
    const card = document.createElement('article')
    card.innerHTML = `<small>${label}</small><h3>${name}</h3>
      <div class="price">${row ? row.value.toFixed(key==='DEXCHUS'?4:2)+' <em>'+unit+'</em>' : '—'}</div>
      今日 ${change(row?.changes[0],key)}
      <hr><span>${status}</span>
      <p>观测日 <time></time>　报价时间未提供<br>上次成功抓取 ${row?time(row.fetched):'—'}</p>
      <a href="https://fred.stlouisfed.org/series/${key}">${author} / FRED ↗</a><br>${key} · ${freq}`
    card.querySelector('time').textContent = row?.date ?? '—'
    document.querySelector('#cards').append(card)
    table.insertAdjacentHTML('beforeend','<tr><th>'+label.split(' ·')[0]+'</th>'+
      periods.map((_,i)=>'<td>'+change(row?.changes[i],key)+'</td>').join('')+'</tr>')
  }
}
for (const group of ['美股','中日韩','港股与台湾','欧洲','加密','半导体','预测市场']) {
  document.querySelector('#pending').insertAdjacentHTML('beforeend',`<div>${group}<aside>未接入</aside></div>`)
}
fetch('snapshot.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(render)
