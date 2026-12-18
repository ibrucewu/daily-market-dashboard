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
const usItems = [
  ['SP500','标普500','点'],['NASDAQ','纳斯达克综合','点'],['NASDAQ100','纳斯达克100','点'],
  ['DOW','道琼斯','点'],['RUSSELL','罗素2000','点'],['SOX','费城半导体','点'],
  ['VIX','VIX 波动率','点'],['SPY','SPY','USD'],['QQQ','QQQ','USD'],['SMH','SMH','USD']
]
const cryptoItems = [
  ['BTC','BTC / USDT','USDT'],['ETH','ETH / USDT','USDT'],['SOL','SOL / USDT','USDT'],
  ['BNB','BNB / USDT','USDT'],['DOGE','DOGE / USDT','USDT'],['XRP','XRP / USDT','USDT']
]
const commodityItems = [
  ['XAUUSD','黄金现货 (XAU/USD)','美元/盎司','commodities'],
  ['XAGUSD','白银现货 (XAG/USD)','美元/盎司','commodities'],
  ['GOLD_FUT','黄金期货 (GC=F)','美元/盎司','commodities'],
  ['SILVER_FUT','白银期货 (SI=F)','美元/盎司','commodities'],
  ['BRENT_FUT','布伦特原油期货 (BZ=F)','美元/桶','commodities'],
  ['WTI_FUT','WTI 原油期货 (CL=F)','美元/桶','commodities'],
  ['DCOILBRENTEU','布伦特原油现货 (FRED)','美元/桶','rows'],
  ['DCOILWTICO','WTI 原油现货 (FRED)','美元/桶','rows']
]
const macroCnOrder = ['CN_CPI','CN_PPI','CN_GDP','CN_PMI','CN_NON_PMI','CN_M1','CN_M2','CN_RMB_LOAN']
const macroUsOrder = ['US_CPI','US_CORE_CPI','US_PCE','US_CORE_PCE','US_GDP','US_NFP','US_UNRATE']
const instruments = Object.values(groups).flat()
const isRate = key => key.startsWith('DG') || key.startsWith('DF')
function formatPrice(value, key) {
  if (!Number.isFinite(value)) return '—'
  if (key.startsWith('DEX')) return value.toFixed(4)
  if (cryptoItems.some(([k])=>k===key)) {
    if (value < 0.1) return value.toFixed(5)
    if (value < 1) return value.toFixed(4)
    if (value < 10) return value.toFixed(3)
    return value.toFixed(2)
  }
  return value.toFixed(2)
}
function formatUsdCompact(amount) {
  if (!Number.isFinite(amount) || amount < 0) return '—'
  if (amount >= 1e12) return '$'+(amount/1e12).toFixed(2)+' 万亿'
  if (amount >= 1e8) return '$'+(amount/1e8).toFixed(1)+' 亿'
  return '$'+amount.toLocaleString('en-US',{maximumFractionDigits:0})
}
function formatMacroValue(row) {
  if (!row || !Number.isFinite(row.value)) return '—'
  if (row.unit === '亿元' || row.unit === '千人') {
    const sign = row.id === 'US_NFP' && row.value > 0 ? '+' : ''
    return sign + row.value.toLocaleString('en-US',{maximumFractionDigits:1}) + ' ' + row.unit
  }
  const digits = row.unit === '点' ? 1 : 2
  return row.value.toFixed(digits) + (row.unit === '%' ? '%' : ' ' + row.unit)
}
function formatMacroChange(row) {
  if (!row || !Number.isFinite(row.change)) return '—'
  const x = row.change
  const digits = (row.changeUnit === '亿元' || row.changeUnit === '千人') ? 1 : (row.changeUnit === '点' ? 1 : 2)
  const cls = x > 0 ? 'up' : x < 0 ? 'down' : ''
  const unit = row.changeUnit ? ' ' + row.changeUnit : ''
  return `<b class="${cls}">${x>0?'+':''}${x.toFixed(digits)}${unit}</b>`
}
function sentimentColor(score) {
  if (score < 25) return 'var(--down)'
  if (score < 45) return '#e07b24'
  if (score <= 55) return 'var(--secondary)'
  if (score <= 75) return '#2ca25f'
  return 'var(--up)'
}
function sentimentGauge(score, label) {
  const cx = 130, cy = 122, r = 94
  const pt = pct => {
    const rad = Math.PI * (1 - pct / 100)
    return [cx + r * Math.cos(rad), cy - r * Math.sin(rad)]
  }
  const segs = [
    [0, 24.2, '#c62931'],
    [25.8, 44.2, '#e07b24'],
    [45.8, 54.2, '#8e8e93'],
    [55.8, 74.2, '#2ca25f'],
    [75.8, 100, '#147944'],
  ]
  const arcs = segs.map(([a, b, col]) => {
    const [x1, y1] = pt(a), [x2, y2] = pt(b)
    return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${col}" stroke-width="14" stroke-linecap="butt"/>`
  }).join('')
  const rad = Math.PI * (1 - Math.max(0, Math.min(100, score)) / 100)
  const nx = cx + (r - 18) * Math.cos(rad)
  const ny = cy - (r - 18) * Math.sin(rad)
  const col = sentimentColor(score)
  return `<svg class="gauge" viewBox="0 0 260 144" role="img" aria-label="${escapeText(label)} ${score.toFixed(1)} 分">
    ${arcs}
    <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="5.5" fill="currentColor"/>
    <text x="26" y="139" class="gauge-end">0</text>
    <text x="234" y="139" class="gauge-end">100</text>
    <text x="${cx}" y="96" class="gauge-score" fill="${col}">${score.toFixed(1)}</text>
    <text x="${cx}" y="114" class="gauge-label" fill="${col}">${escapeText(label)}</text>
  </svg>`
}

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
let newsFilter = 'ALL'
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
  function renderDailySection(hostId, items, sourceMap, maxAgeDays = 22) {
    const valid = {}
    for (const [id] of items) {
      const r = sourceMap?.[id]
      if (r && Number.isFinite(r.value) && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
          && now-Date.parse(r.date)<maxAgeDays*86400000 && Array.isArray(r.changes) && r.changes.length===9)
        valid[id] = r
    }
    const entries = items.filter(([key])=>valid[key]).map(([key,name,unit])=>{
      const row = valid[key]
      const value = formatPrice(row.value,key)+' '+unit
      const stamp = row.quoteTime || row.date
      const label = '<button class="asset" data-id="'+key+'">'+escapeText(name)+'</button>'+'<small class="row-state">'+escapeText(stamp)+(row.status==='fallback'?' · 上期':'')+'</small>'
      return [label,value,...row.changes.map(x=>change(x,key))]
    })
    drawTable($('#'+hostId),['指标 / 观测日','最新值',...periods],entries)
  }
  renderDailySection('US', usItems, data?.us, 22)
  renderDailySection('ASIA', asiaItems, data?.asia, 22)
  renderDailySection('CRYPTO', cryptoItems, data?.crypto?.rows, 10)
  const commodityEntries = commodityItems.map(([key,name,unit,bucket])=>{
    const r = bucket === 'rows' ? rows[key] : data?.commodities?.[key]
    if (!r || !Number.isFinite(r.value) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)
        || now-Date.parse(r.date)>=22*86400000 || !Array.isArray(r.changes) || r.changes.length!==9)
      return null
    const value = formatPrice(r.value,key)+' '+unit
    const label = '<button class="asset" data-id="'+key+'">'+escapeText(name)+'</button>'+'<small class="row-state">'+r.date+(r.status==='fallback'?' · 上期':'')+'</small>'
    return [label,value,...r.changes.map(x=>change(x,key))]
  }).filter(Boolean)
  drawTable($('#DCOILWTICO'),['指标 / 观测日','最新值',...periods],commodityEntries)
  const cg = data?.crypto?.global
  const cgValid = cg && Number.isFinite(cg.marketCapUsd) && Number.isFinite(cg.volume24hUsd)
    && Number.isFinite(cg.btcDominance) && Number.isFinite(cg.ethDominance)
  $('#cg-mcap').parentElement.hidden = !cgValid
  $('#cg-vol').parentElement.hidden = !cgValid
  $('#cg-dom').parentElement.hidden = !cgValid
  if (cgValid) {
    $('#cg-mcap').innerHTML = formatUsdCompact(cg.marketCapUsd) + (Number.isFinite(cg.marketCapChange24h) ? ' ' + change(cg.marketCapChange24h, 'BTC') : '')
    $('#cg-vol').textContent = formatUsdCompact(cg.volume24hUsd)
    $('#cg-dom').textContent = 'BTC ' + cg.btcDominance.toFixed(1) + '% / ETH ' + cg.ethDominance.toFixed(1) + '%'
  }
  function renderMacroTable(hostId, order) {
    const macroMap = data?.macro || {}
    const entries = order.map(id=>macroMap[id]).filter(row=>
      row && Number.isFinite(row.value) && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && row.name
    ).map(row=>{
      const label = '<button class="asset macro-asset" data-macro-id="'+row.id+'">'+escapeText(row.name)+'</button>'
        + '<small class="row-state">'+escapeText(row.period || row.date)+(row.status==='fallback'?' · 上期':'')+'</small>'
      return [label, formatMacroValue(row), formatMacroChange(row), escapeText(row.detail || '—')]
    })
    drawTable($('#'+hostId),['指标 / 统计期','最新值','较上期','补充'],entries)
  }
  renderMacroTable('MACRO_CN', macroCnOrder)
  renderMacroTable('MACRO_US', macroUsOrder)
  const sentHost = $('#SENTIMENT')
  const sentCards = [['us', data?.sentiment?.us], ['cn', data?.sentiment?.cn]]
    .filter(([, item]) => item && Number.isFinite(item.score) && item.ratingLabel)
  if (!sentCards.length) {
    sentHost.innerHTML = '<p class="news-empty">暂无可核实恐贪数据</p>'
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
          <h3>${escapeText(item.name)}</h3>
          <span class="badge" style="color:${sentimentColor(item.score)}">${escapeText(item.ratingLabel)}</span>
        </div>
        ${sentimentGauge(item.score, item.ratingLabel)}
        <div class="sentiment-hist">${comps}</div>
        <div class="sentiment-foot">
          <small>${escapeText(item.source || '')} · ${escapeText(stamp)}${stale}</small>
          ${detailBtn}
        </div>
      </div>`
    }).join('')
  }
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
  const newsItems = (data?.news ?? []).filter(n=>n && n.title && n.url && n.url.startsWith('https://') && Number.isFinite(Date.parse(n.published)))
  const newsFilterHost = $('#news-filters')
  const newsListHost = $('#news-list')
  function renderNewsList() {
    const filtered = newsItems.filter(n=>{
      if (newsFilter === 'ALL') return true
      if (newsFilter === 'HIGH') return n.importance === 'high'
      return n.category === newsFilter
    })
    if (!filtered.length) {
      newsListHost.innerHTML = '<p class="news-empty">暂无符合条件的突发快讯</p>'
      return
    }
    newsListHost.innerHTML = filtered.map(n=>{
      const high = n.importance === 'high'
      const badge = high ? '<span class="badge badge-high">重磅</span>' : ''
      const cat = n.category ? '<span class="badge">'+escapeText(n.category)+'</span>' : ''
      const stale = n.status === 'fallback' ? ' · 上期' : ''
      const summary = n.summary ? '<p class="news-summary">'+escapeText(n.summary)+'</p>' : ''
      return `<article class="news-item${high?' high':''}">
        <div class="news-body">
          <div class="news-meta">${badge}${cat}<span>${escapeText(n.source || '')}</span><time>${time(n.published)}${stale}</time></div>
          <a class="news-title" href="${escapeText(n.url)}" target="_blank" rel="noopener noreferrer">${escapeText(n.title)} ↗</a>
          ${summary}
        </div>
      </article>`
    }).join('')
  }
  const availableCats = [...new Set(newsItems.map(n=>n.category).filter(Boolean))]
  const filterDefs = [['ALL','全部'], ...(newsItems.some(n=>n.importance==='high') ? [['HIGH','高影响']] : []), ...availableCats.map(c=>[c,c])]
  if (!filterDefs.some(([k])=>k===newsFilter)) newsFilter = 'ALL'
  newsFilterHost.replaceChildren()
  for (const [k, label] of filterDefs) {
    const btn = document.createElement('button')
    btn.textContent = label
    btn.setAttribute('aria-pressed', String(newsFilter === k))
    btn.onclick = () => {
      newsFilter = k
      Array.from(newsFilterHost.children).forEach(b=>b.setAttribute('aria-pressed', String(b===btn)))
      renderNewsList()
    }
    newsFilterHost.append(btn)
  }
  renderNewsList()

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
  const sentKey=event.target.closest('.sentiment-asset')?.dataset.sentimentKey
  if (sentKey) {
    const s=snapshot?.sentiment?.[sentKey]
    if(!s) return
    const panel=$('#detail')
    const comps = (s.components || []).map(c=>{
      const col = sentimentColor(c.score)
      return `<article class="comp-row">
        <div class="comp-head"><span>${escapeText(c.name)}</span><b style="color:${col}">${c.score.toFixed(1)} · ${escapeText(c.ratingLabel || '')}</b></div>
        <div class="comp-bar"><i style="width:${Math.max(0,Math.min(100,c.score))}%;background:${col}"></i></div>
      </article>`
    }).join('')
    panel.innerHTML='<h2></h2><p></p>'+comps
    panel.querySelector('h2').textContent=s.name+' · '+s.score.toFixed(1)+'（'+s.ratingLabel+'）'
    panel.querySelector('p').textContent=(s.methodology || s.source)+' · 观测 '+(s.quoteTime || s.date)+(s.status==='fallback'?' · 上期':'')+'。'
    if (s.sourceUrl && s.sourceUrl.startsWith('https://')) {
      const link=document.createElement('a')
      link.href=s.sourceUrl
      link.target='_blank'
      link.rel='noopener noreferrer'
      link.textContent='查看数据源 ↗'
      link.className='source-link'
      panel.querySelector('p').append(' ', link)
    }
    $('dialog').showModal()
    return
  }
  const macroKey=event.target.closest('.macro-asset')?.dataset.macroId
  if (macroKey) {
    const m=snapshot?.macro?.[macroKey]
    if(!m) return
    const panel=$('#detail')
    const hist=(m.history || []).slice().reverse()
    panel.innerHTML='<h2></h2><p></p>'+hist.map(([p,v])=>
      '<article><span>'+escapeText(String(p))+'</span><b>'+escapeText(formatMacroValue({...m,value:v}))+'</b></article>').join('')
    panel.querySelector('h2').textContent=m.name+' · '+formatMacroValue(m)
    const note = (m.detail ? m.detail + ' · ' : '') + m.source + ' · 统计期 ' + (m.period || m.date) + ' · ' + (m.status==='fallback'?'上期':'公开数据')
    panel.querySelector('p').textContent=note
    if (m.sourceUrl && m.sourceUrl.startsWith('https://')) {
      const link=document.createElement('a')
      link.href=m.sourceUrl
      link.target='_blank'
      link.rel='noopener noreferrer'
      link.textContent='查看数据源 ↗'
      link.className='source-link'
      panel.querySelector('p').append(' ', link)
    }
    $('dialog').showModal()
    return
  }
  const key=event.target.closest('.asset')?.dataset.id
  const q=snapshot?.quotes?.[key]
  const row=snapshot?.rows?.[key] || snapshot?.asia?.[key] || snapshot?.us?.[key] || snapshot?.crypto?.rows?.[key] || snapshot?.commodities?.[key]
  if(!q || !row) return
  const panel=$('#detail')
  panel.innerHTML='<h2></h2><p></p>'+periods.map((label,i)=>
    '<article><span>'+label+'<small> '+escapeText(q.baseDates?.[i] || '')+'</small></span>'+change(row.changes[i],key)+'</article>').join('')
  const unit = q.unit ? ' '+q.unit : isRate(key)?'%':key.startsWith('DEX')?' '+q.currency:' 美元/桶'
  panel.querySelector('h2').textContent=q.name+' · '+formatPrice(q.price,key)+unit
  const asOfLabel = row.quoteTime || q.asOf
  panel.querySelector('p').textContent=q.source+' · 观测时间 '+asOfLabel+' · '+(q.dataStatus==='stale'?'上期':'公开行情')+'。下列日期为比较基准日。'
  if (q.sourceUrl && q.sourceUrl.startsWith('https://')) {
    const link=document.createElement('a')
    link.href=q.sourceUrl
    link.target='_blank'
    link.rel='noopener noreferrer'
    link.textContent='查看数据源 ↗'
    link.className='source-link'
    panel.querySelector('p').append(' ', link)
  }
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
