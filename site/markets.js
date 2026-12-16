// Display provider-hosted quotes only. No reading or copying widget values.
const markets = {
  equities: ['美国股指', [
    ['SP:SPX','标普500'],['NASDAQ:IXIC','纳斯达克综合'],
    ['DJ:DJI','道琼斯工业'],['TVC:RUT','罗素2000']
  ]],
  dollar: ['美元指数', [['TVC:DXY','美元指数 DXY']]],
  crypto: ['美元现货', [
    ['COINBASE:BTCUSD','BTC/USD'],['COINBASE:ETHUSD','ETH/USD'],['COINBASE:SOLUSD','SOL/USD']
  ]],
  metals: ['贵金属', [['COMEX:GC1!','黄金连续期货'],['COMEX:SI1!','白银连续期货']]],
  asia: ['亚洲股指', [
    ['SSE:000001','上证指数'],['SZSE:399001','深证成指'],['SZSE:399006','创业板指'],
    ['SSE:000300','沪深300'],['HSI:HSI','恒生指数'],['TVC:NI225','日经225'],
    ['TSE:TOPIX','TOPIX'],['KRX:KOSPI','KOSPI'],['KRX:KOSDAQ','KOSDAQ']
  ]]
}

function loadQuotes(host) {
  const [name,assets] = markets[host.dataset.quotes]
  const note = document.createElement('p')
  note.className = 'coverage'
  note.textContent = 'TradingView 提供 · 可能延迟，报价时点及涨跌口径以组件为准。'
  const container = document.createElement('div')
  container.className = 'tradingview-widget-container'
  container.innerHTML = '<div class="tradingview-widget-container__widget"></div><div class="tradingview-widget-copyright"><a href="https://www.tradingview.com/" rel="noopener nofollow" target="_blank"><span class="blue-text">Track all markets on TradingView</span></a></div>'
  const links = document.createElement('details')
  links.innerHTML = '<summary>查看各品种来源</summary>'
  for (const [symbol,label] of assets) {
    const a = document.createElement('a')
    a.href = 'https://www.tradingview.com/symbols/'+symbol.replace(':','-')+'/'
    a.textContent = label+' ↗'
    links.append(a)
  }
  host.replaceChildren(note,container,links)
  const script = document.createElement('script')
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-market-quotes.js'
  script.async = true
  script.textContent = JSON.stringify({
    width:'100%',height:Math.max(220,130+assets.length*55),locale:'zh_CN',
    colorTheme:document.documentElement.classList.contains('dark')?'dark':'light',
    isTransparent:true,showSymbolLogo:true,
    symbolsGroups:[{name,symbols:assets.map(([originalName,displayName])=>({originalName,displayName}))}]
  })
  script.onerror = ()=>{
    note.textContent = 'TradingView 行情加载失败，可打开来源查看。'
    links.open = true
    container.remove()
  }
  container.append(script)
}

const observer = new IntersectionObserver(entries=>{
  for (const entry of entries) {
    if (!entry.isIntersecting) continue
    observer.unobserve(entry.target)
    loadQuotes(entry.target)
  }
},{rootMargin:'250px'})
document.querySelectorAll('[data-quotes]').forEach(host=>observer.observe(host))
document.querySelector('#theme').addEventListener('click',()=>{
  document.querySelectorAll('[data-quotes]:has(script)').forEach(loadQuotes)
})
