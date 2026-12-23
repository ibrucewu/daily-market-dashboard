const periods = ['日变动','本周','7天','14天','1个月','3个月','6个月','12个月','YTD']
const stamp = d => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'numeric',minute:'2-digit',hour12:true,weekday:'short'}).formatToParts(d).map(x=>[x.type,x.value])); const wk={Sun:'日',Mon:'一',Tue:'二',Wed:'三',Thu:'四',Fri:'五',Sat:'六'}[p.weekday]; return `${p.year}-${p.month}-${p.day} · ${p.dayPeriod} ${p.hour}:${p.minute} · 星期${wk}` }
const time = iso => stamp(new Date(iso))
function change(x, key) {
  if (!Number.isFinite(x)) return '—'
  const unit = isRate(key) ? ' BP' : key === 'probability' ? ' 个百分点' : '%'
  return `<b class="${x>0?'up':x<0?'down':''}">${x>0?'+':''}${x.toFixed(2)}${unit}</b>`
}

const groups = {
  DEXCHUS: [['DEXCHUS','USD/CNY','元']],
  DGS10: [
    ['DGS1MO','1个月'],['DGS3MO','3个月'],['DGS6MO','6个月'],['DGS1','1年'],
    ['DGS2','2年'],['DGS5','5年'],['DGS10','10年'],['DGS30','30年'],
    ['DFEDTARL','政策下限'],['DFEDTARU','政策上限'],['DFF','有效联邦基金利率']
  ],
  DCOILWTICO: [['DCOILBRENTEU','Brent 原油','美元/桶'],['DCOILWTICO','WTI 原油','美元/桶']]
}
// Asia order: approximate index market-cap weight, high to low
// (exchange/index scale, not a live cap feed): SSE > CSI300 > Nikkei >
// SZSE > HSI > ChiNext > KOSPI > STAR50 > CN semi > KOSDAQ > ETFs.
const asiaItems = [
  ['SHANGHAI','上证指数','点'],['CSI300','沪深300','点'],['NIKKEI','日经225','点'],
  ['SHENZHEN','深证成指','点'],['HSI','恒生指数','点'],['CHINEXT','创业板指','点'],
  ['KOSPI','KOSPI','点'],['STAR50','科创50','点'],['CN_SEMI','中证全指半导体','点'],
  ['KOSDAQ','KOSDAQ','点'],['TOPIX','TOPIX ETF (1306.T)','JPY'],
  ['KR_SEMI','韩国半导体 ETF (091160.KS)','KRW']
]
const usItems = [
  ['SP500','标普500','点'],['NASDAQ','纳斯达克综合','点'],['NASDAQ100','纳斯达克100','点'],
  ['DOW','道琼斯','点'],['RUSSELL','罗素2000','点'],['SOX','费城半导体','点'],
  ['VIX','VIX 波动率','点'],['SPY','SPY','USD'],['QQQ','QQQ','USD'],['SMH','SMH','USD'],
  ['DAX','德国 DAX','点'],['STOXX50','欧洲斯托克 50','点']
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
  return value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
}
// Price units are CNY/USD only; index points and other currencies show no unit.
function displayUnit(unit) {
  if (!unit || unit === '%') return unit || ''
  if (unit === '元' || unit === 'CNY') return 'CNY'
  if (unit === 'USDT' || unit === 'USD' || unit.startsWith('美元')) return 'USD'
  return ''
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
  const digits = 2
  return row.value.toFixed(digits) + (row.unit === '%' ? '%' : ' ' + row.unit)
}
function formatMacroChange(row) {
  if (!row || !Number.isFinite(row.change)) return '—'
  const x = row.change
  const digits = (row.changeUnit === '亿元' || row.changeUnit === '千人') ? 1 : 2
  const cls = x > 0 ? 'up' : x < 0 ? 'down' : ''
  const unit = row.changeUnit ? ' ' + row.changeUnit : ''
  return `<b class="${cls}">${x>0?'+':''}${x.toFixed(digits)}${unit}</b>`
}
function sentimentColor(score) {
  if (score < 25) return 'var(--bad)'
  if (score < 45) return '#ff9500'
  if (score <= 55) return 'var(--muted)'
  if (score <= 75) return '#34c759'
  return 'var(--good)'
}
function sentimentGauge(score, label) {
  const cx = 130, cy = 122, r = 94
  const pt = pct => {
    const rad = Math.PI * (1 - pct / 100)
    return [cx + r * Math.cos(rad), cy - r * Math.sin(rad)]
  }
  const segs = [
    [0, 24.2, '#ff3b30'],
    [25.8, 44.2, '#ff9500'],
    [45.8, 54.2, '#8e8e93'],
    [55.8, 74.2, '#34c759'],
    [75.8, 100, '#248a3d'],
  ]
  const arcs = segs.map(([a, b, col]) => {
    const [x1, y1] = pt(a), [x2, y2] = pt(b)
    return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${col}" stroke-width="14" stroke-linecap="butt"/>`
  }).join('')
  const [nx, ny] = pt(Math.max(0, Math.min(100, score)))
  const col = sentimentColor(score)
  return `<svg class="gauge" viewBox="0 0 260 144" role="img" aria-label="${escapeText(label)} ${score.toFixed(1)} 分">
    ${arcs}
    <circle cx="${nx}" cy="${ny}" r="9" fill="currentColor" stroke="var(--paper)" stroke-width="3"/>
    <text x="26" y="139" class="gauge-end">0</text>
    <text x="234" y="139" class="gauge-end">100</text>
    <text x="${cx}" y="99" class="gauge-score" fill="${col}">${score.toFixed(1)}</text>
    <text x="${cx}" y="120" class="gauge-label" fill="${col}">${escapeText(label)}</text>
  </svg>`
}

let curveRows
function renderMarkets(rows) {
  curveRows=rows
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
  const width = Math.max(288,curve.clientWidth)
  const compact=width<460
  const inset=compact?20:34
  const spacing=(width-2*inset)/(yields.length-1)
  const points = yields.map((v,i)=>[inset+i*spacing,150-112*(v-min)/range])
  curve.innerHTML = `<svg viewBox="0 0 ${width} 196" role="img" aria-label="美国国债收益率，各期限等距排列">
    <polyline fill="none" stroke="currentColor" stroke-width="2" points="${points.join(' ')}"/>
    ${points.map(([x,y],i)=>`<g><rect x="${x-spacing/2}" width="${spacing}" height="196" fill="transparent"/><circle cx="${x}" cy="${y}" r="4"/>
      <text x="${x}" y="${compact?16:y-12}">${yields[i].toFixed(2)}${compact?"":"%"}</text>
      <text x="${x}" y="184">${terms[i][1]}</text></g>`).join('')}</svg>`
  curve.prepend('美债收益率（%） · '+rows.DGS10.date+' · 各期限等距排列')
}
const $ = selector => document.querySelector(selector)
const escapeText = text => {
  const node = document.createElement('span')
  node.textContent = text
  return node.innerHTML
}
let snapshot

document.addEventListener('click',event=>{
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
  const row=snapshot?.crosses?.[key] || snapshot?.rows?.[key] || snapshot?.asia?.[key] || snapshot?.us?.[key] || snapshot?.crypto?.rows?.[key] || snapshot?.commodities?.[key]
  if(!q || !row) return
  const panel=$('#detail')
  panel.innerHTML='<h2></h2><p></p>'+periods.map((label,i)=>
    '<article><span>'+label+'<small> '+escapeText(q.baseDates?.[i] || '')+'</small></span>'+change(row.changes[i],key)+'</article>').join('')
  const unit = displayUnit(q.unit) ? ' '+displayUnit(q.unit) : isRate(key)?'%':key.startsWith('DEX')?' '+displayUnit(q.currency):' USD'
  panel.querySelector('h2').textContent=q.name+' · 最新 '+formatPrice(q.price,key)+unit
  panel.querySelector('p').textContent=q.source+" · "+(q.marketStatus==="24/7"?"全天交易":q.marketStatus==="closed"?"休市":q.marketStatus==="open"?"盘中":"日度观测 · 开闭市状态未知")+(row.quoteTime?" · 当地报价 "+row.quoteTime+" "+q.timezone:" · 报价时刻未提供 · 观测日 "+q.asOf)+(q.dataStatus==='stale'?' · 上期':'')+'。下列日期为比较基准日。'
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
  const bond=text.match(/^will the (\d+)-year treasury yield (hit|dip below) (\d+(?:\.\d+)?%) before (\d{4})\?$/)
  if(bond)return `${bond[1]} 年期美债收益率会在 ${bond[4]} 年前${bond[2]==='hit'?'触及':'跌破'} ${bond[3]} 吗？`

  const normalized=text.replaceAll('’',"'")
  const inflation=normalized.match(/^will inflation reach more than (\d+(?:\.\d+)?%) in (\d{4})\?$/)
  if(inflation)return inflation[2]+' 年通胀率会超过 '+inflation[1]+' 吗？'
  const growth=normalized.match(/^will world gdp growth be (-?\d+(?:\.\d+)?%) in (\d{4})\?$/)
  if(growth)return growth[2]+' 年全球 GDP 增速会是 '+growth[1]+' 吗？'
  const canada=normalized.match(/^will canada's gdp growth rate mom in ([a-z]+) (\d{4}) be between (-?\d+(?:\.\d+)?%) and (-?\d+(?:\.\d+)?%)\?$/)
  if(canada && month(canada[1]))return '加拿大 '+canada[2]+' 年 '+month(canada[1])+' 月 GDP 环比增速会在 '+canada[3]+' 至 '+canada[4]+' 之间吗？'
  const jobs=normalized.match(/^will india's unemployment rate increase in ([a-z]+)\?$/)
  if(jobs && month(jobs[1]))return '印度 '+month(jobs[1])+' 月失业率会上升吗？'
  const uk=normalized.match(/^will uk annual inflation be between (-?\d+(?:\.\d+)?%) and (-?\d+(?:\.\d+)?%) in ([a-z]+)\?$/)
  if(uk && month(uk[3]))return '英国 '+month(uk[3])+' 月同比通胀率会在 '+uk[1]+' 至 '+uk[2]+' 之间吗？'
  const monthlyRate=normalized.match(/^will canada's monthly inflation be (-?\d+(?:\.\d+)?%) or higher in ([a-z]+)\?$/)
  if(monthlyRate && month(monthlyRate[2]))return '加拿大 '+month(monthlyRate[2])+' 月环比通胀率会达到或超过 '+monthlyRate[1]+' 吗？'

  const macro=text.replaceAll('’',"'").match(/^will (?:the )?([a-z]+)(?:'s)? (.+?) be (between -?\d+(?:\.\d+)?% and -?\d+(?:\.\d+)?%|(?:less than or equal to|greater than or equal to|above|below) -?\d+(?:\.\d+)?%)\?$/)
  if(macro){
    const [,country,indicator,condition]=macro
    const region=new Map([['china','中国'],['uk','英国'],['japan','日本'],['mexico','墨西哥'],['argentina','阿根廷'],['us','美国'],['canada','加拿大'],['brazil','巴西'],['germany','德国'],['india','印度']]).get(country)
    const annual=indicator.match(/^(?:(\d{4}) )?((?:annual )?inflation|annual gdp growth|unemployment rate)(?: in (\d{4}))?$/)
    const monthly=indicator.match(/^(?:([a-z]+) (unemployment rate|inflation)|monthly inflation in ([a-z]+))(?: (\d{4}))?$/)
    const quarter=indicator.match(/^q([1-4]) gdp growth \(annualized\)$/)
    let subject
    if(annual&&!(annual[1]&&annual[3])){
      const year=annual[1]||annual[3]
      subject=(year?year+' 年':'')+({'annual inflation':'年度通胀率',inflation:'通胀率','annual gdp growth':'全年 GDP 增速','unemployment rate':'失业率'})[annual[2]]
    }else if(monthly&&month(monthly[1]||monthly[3])){
      subject=(monthly[4]?monthly[4]+' 年 ':'')+month(monthly[1]||monthly[3])+' 月'+(monthly[3]?'环比通胀率':monthly[2]==='inflation'?'通胀率':'失业率')
    }else if(quarter)subject='第 '+quarter[1]+' 季度 GDP 年化增速'
    const target=condition.replace(/^between (.+) and (.+)$/,'介于 $1 和 $2 之间')
      .replace('less than or equal to','不高于').replace('greater than or equal to','不低于')
      .replace('above','高于').replace('below','低于')
    if(region&&subject)return region+' '+subject.replace('年年度','年').replace('年全年','年')+'是否'+target+'？'
  }
  return question
}
