let currency='CNY'
let english=false
let languagePreference='auto'
let gainColors='intl'

function referencePrice(key){
  const q=snapshot.quotes[key]
  if(!Number.isFinite(q?.price))return ''
  const tether=q.currency==='USDT'
  if(!tether&&q.currency!=='USD')return ''
  if(!tether&&currency==='USD')return ''
  const fx=snapshot.quotes.DEXCHUS
  if(currency==='CNY'&&(!fx?.source||!fx.asOf))return ''
  const rate=currency==='USD'?1:snapshot.quotes.DEXCHUS?.price
  if(!Number.isFinite(rate)||rate<=0)return ''
  return price(key,q.price*rate)
}

function referenceLabel(key){
  if(!['crypto','oil'].includes(marketOf(key)))return ''
  const value=referencePrice(key)
  if(!value)return ''
  return '<small class="estimate">'+value+' '+currency+'</small>'
}

function rateNote(){
  const fx=snapshot.quotes.DEXCHUS
  const basis=english?'Estimates assume 1 USDT = 1 USD.':'估算价按 1 USDT = 1 USD。'
  if(currency==='USD')return basis
  if(!Number.isFinite(fx?.price)||fx.price<=0||!fx.source||!fx.asOf)return english?'FX unavailable · Original quotes':'汇率不可用，显示原始报价'
  const source=english?fx.source.replace('欧洲央行 · 同日参考汇率折算','ECB · same-day cross rate'):fx.source
  return basis+' USD/CNY '+fx.price.toFixed(2)+' · '+source+' · '+fx.asOf+(fx.dataStatus==='stale'?(english?' (previous)':'（上期）'):'')
}

const interfaceText={
  '首页':'Home','一份简报，读懂全球市场':'Global markets in one brief','今日简报':'Today\'s brief','阅读简报 →':'Read the brief →','早报':'Morning','午报':'Midday','晚报':'Evening','夜报':'Night','订阅':'Subscribe','数据小结':'Data summary','亚盘':'Asia','全球':'Global','最近搜索':'Recent searches','热门市场':'Popular markets','搜索市场、资产或快讯':'Search markets, assets or news','全球行情、市场洞察与重要动态':'Markets, insights and updates','中国、日本、韩国及亚太市场':'China, Japan, Korea and Asia Pacific','欧美股市、加密资产与宏观市场':'US and Europe, crypto and macro',
  '返回顶部':'Back to top','页面模块':'Sections','ATLAS · 总览':'ATLAS · Home','加载中…':'Loading…','历史数据不足':'Limited history',
  '暂无走势':'No trend','走势区间':'Period','财经日历':'Calendar','贵金属与原油':'Metals & oil','外汇兑人民币':'FX vs CNY','✦ AI 总结':'✦ AI summary',
  '市值（美元）':'Market cap (USD)','广义货币（美元）':'Broad money (USD)','对比　名称':'Compare　Name','区间累计涨跌（%）':'Cumulative return (%)',
  '政策上限':'Upper bound','政策下限':'Lower bound','有效联邦基金利率':'Effective fed funds rate','利率':'Rates','地缘':'Geopolitics','通胀':'Inflation',
  '收益率 / 利率 %':'Yield / rate %','近1日':'1D','近5日':'5D','下周':'Next week','明日':'Tomorrow','· 上期':'· Previous',
  '纳指综合':'Nasdaq','纳指100':'Nasdaq 100','中证半导体':'CSI Semi','韩国半导体':'KR Semi','费城半导体':'PHLX Semi','中证全指半导体':'CSI Semiconductors',
  '韩国半导体 ETF (091160.KS)':'Korea Semi ETF (091160.KS)','罗素2000':'Russell 2000','VIX 波动率':'VIX',
  '极度恐慌':'Extreme fear','极度恐惧':'Extreme fear','恐惧':'Fear','中性':'Neutral','贪婪':'Greed','极度贪婪':'Extreme greed',
  '美股恐贪指数':'US sentiment','A 股恐贪指数':'China sentiment','加密恐贪指数':'Crypto sentiment','0 极度恐惧 — 100 极度贪婪':'0 Extreme fear — 100 Extreme greed',
  '待核实':'Unconfirmed','原油持续回撤':'Oil drawdown','美联储快速降息':'Rapid Fed cuts','主要央行同步宽松':'Coordinated easing',
  '该区间暂无数据':'No data in this period','该区间暂无符合条件的快讯':'No matching news','前一天':'Previous day','前收盘':'Previous close',
  '制造业 PMI':'Manufacturing PMI','非制造业 PMI':'Non-manufacturing PMI','新增人民币贷款':'New RMB loans','GDP 累计同比':'GDP YTD YoY',
  '黄金现货 (XAU/USD)':'Spot gold (XAU/USD)','白银现货 (XAG/USD)':'Spot silver (XAG/USD)','黄金期货 (GC=F)':'Gold futures (GC=F)',
  '白银期货 (SI=F)':'Silver futures (SI=F)','布伦特原油期货 (BZ=F)':'Brent futures (BZ=F)','WTI 原油期货 (CL=F)':'WTI futures (CL=F)',
  '布伦特原油现货 (FRED)':'Brent spot (FRED)','WTI 原油现货 (FRED)':'WTI spot (FRED)',
  '总览':'Overview','资讯':'News','简报':'Brief','简报 ↗':'Brief ↗','AI研判':'AI outlook','✦ AI 研判':'✦ AI outlook','快讯':'Updates','日历':'Calendar',
  '市场':'Markets','全球市场':'Indices','周期涨跌':'Returns','恐贪指标':'Sentiment','资产':'Assets','加密货币':'Crypto','商品':'Commodities','外汇':'FX',
  '利率与宏观':'Macro','美国国债':'US bonds','中国国债':'CN bonds','宏观数据':'Economy','风险':'Risk','风险监控':'Risk monitor','预测市场':'Predictions',
  '更多':'More','全部模块':'Browse','编辑常用入口':'Edit shortcuts','关闭':'Close','外观':'Appearance','语言':'Language','货币':'Currency','跟随系统':'System',
  '浅色':'Light','深色':'Dark','涨跌色':'Gain/loss colors','绿涨红跌':'Green up, red down','红涨绿跌':'Red up, green down','点击与图表音效':'Sound effects','刻度导航':'Tick navigation','关闭设置':'Close settings','最新简报':'Latest brief','图表触感':'Haptics','模块吸附':'Snap to section','编辑布局':'Edit layout','完成布局':'Done','确认':'Confirm',
  '管理模块':'Manage sections','恢复默认':'Reset','取消':'Cancel','保存':'Save','全球行情':'Global markets','黄金现货':'Spot gold','日变动':'Daily','上期 · 日变动':'Previous · Daily',
  '涨':'up','跌':'down','平':'flat','全部':'All','美洲':'Americas','亚太':'Asia Pacific','添加对比':'Compare','＋ 添加对比':'+ Compare','自定义':'Custom',
  '名称':'Name','对比':'Compare','最新价':'Price','日涨跌':'Day','区间涨跌':'Return','走势':'Trend','观测时间':'As of','本周':'Week','上期':'Previous','较前收':'vs close',
  '今日快讯':"Today's news",'宏观经济':'Economy','市场恐贪指标':'Market sentiment','美国国债与流动性':'US Treasuries & liquidity','中国国债与流动性':'China bonds & liquidity',
  'AI 数据小结':'AI data summary','数据小结':'Data summary','数据描述':'Data description','全球流动性预警':'Liquidity alerts','预测市场 · Polymarket':'Predictions · Polymarket',
  '搜索':'Search','页面设置':'Page Settings','设置':'Settings','实际':'Actual','前值':'Previous','预期':'Forecast','公布日':'Release','较上期':'Change','查看走势':'View trend','指标 / 统计期':'Indicator / period',
  '最新快照':'Latest','最新':'Latest','今日':'Today','突发':'Breaking','高影响':'High impact','美国':'US','中国':'China','国内':'China','海外':'Global','加密':'Crypto',
  '点':'pts','元':'CNY','美元/盎司':'USD/oz','美元/桶':'USD/bbl','标普500':'S&P 500','纳斯达克综合':'Nasdaq Composite','纳斯达克100':'Nasdaq 100','道琼斯':'Dow Jones',
  '上证指数':'Shanghai Composite','深证成指':'Shenzhen Component','沪深300':'CSI 300','恒生指数':'Hang Seng','日经225':'Nikkei 225','创业板指':'ChiNext','科创50':'STAR 50',
  '合约事件':'Contract','发生概率':'Probability','截止时间':'Deadline','24 小时变化':'24h change','搜索资产':'Search assets','重磅':'Major','暂无报价':'No quote','近1天':'1D','近3天':'3D','近7天':'7D','近30天':'30D','近60天':'60D','近90天':'90D','近180天':'180D','近1年':'1Y','近2年':'2Y','年初至今':'YTD',
  '与上一交易日收盘价相比的涨跌幅（利率为基点变化）':'Change vs previous trading day close (rates in bp)','与 7 个自然日前最近一个观测值相比的涨跌幅':'Change vs latest observation 7 calendar days ago','与 1 个月前最近一个观测值相比的涨跌幅':'Change vs latest observation 1 month ago','与上年末最后一个观测值相比的年初至今涨跌幅':'Year-to-date change vs last observation of previous year','与上周最后一个观测值相比的本周涨跌幅':'Week-to-date change vs last observation of previous week','与 14 个自然日前最近一个观测值相比的涨跌幅':'Change vs latest observation 14 calendar days ago','与 3 个月前最近一个观测值相比的涨跌幅':'Change vs latest observation 3 months ago','与 6 个月前最近一个观测值相比的涨跌幅':'Change vs latest observation 6 months ago','与 12 个月前最近一个观测值相比的涨跌幅':'Change vs latest observation 12 months ago'
}
function translateNode(node){
  if(node.nodeType===Node.TEXT_NODE){
    const original=node.data.trim()
    if(!original||!node.parentElement||node.parentElement.closest('script,style,textarea'))return
    const period=original.match(/^(\d+)(日|天|个月|月|年|小时)$/)
    const translated=interfaceText[original]|| (period&&period[1]+({'日':'D','天':'D','月':'M','个月':'M','年':'Y','小时':'h'})[period[2]])||original
      .replace(/^([↑↓] \d+) 涨$/,'$1 up').replace(/^([↑↓] \d+) 跌$/,'$1 down').replace(/^(\d+) 平$/,'$1 flat')
      .replace(/^快照陈旧 · /,'Stale snapshot · ').replace(/^数据截至 /,'As of ')
      .replace(/^(CPI|PPI|M1|M2) 同比$/,'$1 YoY').replace(/^共同区间 /,'Shared period ')
      .replace(/^([+-]?[0-9.]+) 个百分点$/,'$1 pp').replace(/^(\d+) 年收益率$/,'$1Y yield')
      .replace(/^([0-9-]+) 至 ([0-9-]+)$/,'$1 to $2').replace(/^价格走势（(.+)）$/,(_,unit)=>'Price ('+(interfaceText[unit]||unit)+')')
    if(translated&&translated!==original){
      const parent=node.parentElement
      if(parent.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.value=parent.text
      node.data=node.data.replace(original,translated)
    }
    return
  }
  if(node.nodeType!==Node.ELEMENT_NODE)return
  for(const attribute of ['aria-label','placeholder','title']){
    const value=node.getAttribute(attribute)
    if(interfaceText[value])node.setAttribute(attribute,interfaceText[value])
  }
  node.childNodes.forEach(translateNode)
}

function initPreferences(){
  const savedLanguage=read('atlas-language',null)
  languagePreference=['auto','zh','en'].includes(savedLanguage)?savedLanguage:'auto'
  english=languagePreference==='auto'?!/^zh/i.test(navigator.language||'zh'):languagePreference==='en'
  currency=read('atlas-currency','CNY')==='USD'?'USD':'CNY'
  gainColors=read('atlas-colors','intl')==='cn'?'cn':'intl'
  document.documentElement.dataset.colors=gainColors
  $('#language').value=languagePreference
  $('#currency').value=currency
  const colors=$('#gainColors');if(colors)colors.value=gainColors
  // Language/currency are staged in the dialog and applied only on 确认;
  // closing via X or scrim discards them (openSettings resets the selects).
  if(!english)return
  document.documentElement.lang='en'
  document.title='ATLAS Market Brief – Global Market Dashboard'
  for(const [sel,val] of [['meta[name="description"]','Global markets in one brief. Follow stocks, crypto, currencies, bonds, commodities and macro events with four bilingual market briefs a day.'],['meta[property="og:title"]','ATLAS Market Brief – Global Market Dashboard'],['meta[property="og:description"]','Global markets in one brief. Follow stocks, crypto, currencies, bonds, commodities and macro events with four bilingual market briefs a day.'],['meta[name="twitter:title"]','ATLAS Market Brief – Global Market Dashboard'],['meta[name="twitter:description"]','Global markets in one brief. Follow stocks, crypto, currencies, bonds, commodities and macro events with four bilingual market briefs a day.']])document.querySelector(sel)?.setAttribute('content',val)
  translateNode(document.body)
  new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='characterData')translateNode(record.target)
      else record.addedNodes.forEach(translateNode)
    }
  }).observe(document.body,{childList:true,subtree:true,characterData:true})
}


function resetSettingsPreferences(){
  const language=$('#language'),currencySelect=$('#currency'),colors=$('#gainColors')
  if(language)language.value=languagePreference
  if(currencySelect)currencySelect.value=currency
  if(colors)colors.value=gainColors
}
function applySettingsPreferences(){
  const selectedLanguage=$('#language')?.value
  const nextLanguage=['auto','zh','en'].includes(selectedLanguage)?selectedLanguage:languagePreference
  const nextCurrency=$('#currency')?.value==='USD'?'USD':'CNY'
  const nextColors=$('#gainColors')?.value==='cn'?'cn':'intl'
  const languageChanged=nextLanguage!==languagePreference
  const nextEnglish=nextLanguage==='auto'?!/^zh/i.test(navigator.language||'zh'):nextLanguage==='en'
  const currencyChanged=nextCurrency!==currency
  if(nextColors!==gainColors){gainColors=nextColors;save('atlas-colors',gainColors);document.documentElement.dataset.colors=gainColors}
  if(currencyChanged){currency=nextCurrency;save('atlas-currency',currency)}
  if(languageChanged){save('atlas-language',nextLanguage);languagePreference=nextLanguage;if(nextEnglish!==english){location.reload();return}}
  if(currencyChanged&&snapshot){
    masthead()
    for(const id of ['oil','crypto'])if(panels[id])update(panels[id])
  }
}
