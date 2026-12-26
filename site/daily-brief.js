'use strict';
(() => {
const officialOrigin='https://ibrucewu.github.io';
const officialPath='/daily-market-dashboard/daily-brief.html';
const embedded=document.getElementById('daily-brief');
const officialRoot='/daily-market-dashboard/';
const validPath=embedded?[officialRoot,officialRoot+'index.html'].includes(location.pathname):location.pathname===officialPath;
const host=embedded||document;
const EN=(()=>{try{const v=JSON.parse(localStorage.getItem('atlas-language'));if(v==='en')return true;if(v==='zh')return false}catch{}return !/^zh/i.test(navigator.language||'zh')})();
if(EN)document.documentElement.lang='en';
const $=s=>host.querySelector(embedded&&['#status','#archive'].includes(s)?s.replace('#','#brief-'):s);
if(location.origin!==officialOrigin||!validPath||window.self!==window.top){
    const tb=$('.toolbar');if(tb)tb.hidden=true;
    const report=$('#report');
    report.replaceChildren();
    report.hidden=true;
    const status=$('#status');
    status.textContent='未经授权的访问。ATLAS 简报仅支持在官方网站直接打开。';
    const link=document.createElement('a');
    link.href=officialOrigin+officialRoot+'#daily-brief';
    link.target='_top';
    link.textContent='前往官方网站';
    status.append(document.createElement('br'),link);
    if(!embedded)document.querySelector('.back').href=officialOrigin+officialRoot;
    return;
}
const advisory=/买入|卖出|加仓|减仓|增持|减持|建仓|清仓|抄底|逃顶|看多|看空|做多|做空|止损|止盈|逢低|追高|抛售|布局|建议|推荐|值得关注|可以关注|谨慎参与|积极参与/;
const clean=v=>String(v??'').split(/(?<=[。；\n])/).filter(p=>!advisory.test(p)).join('').replace(/[；;，,]?\s*行情数据存在延迟[^。]*。/g,'。').replace(/缺少足够证据，待核实/g,'缺少足够证据').replace(/延迟(发布|数据|报价)?/g,'').replace(/待核实/g,'').replace(/([，。；])\1+/g,'$1').replace(/，([。；])/g,'$1');
const esc=v=>clean(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const money=(v,d=2)=>finite(v)?v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})+' USD':'—';
const fmt=(v,d=2)=>finite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';
const pct=(v,u='%')=>finite(v)?(v>0?'+':'')+v.toFixed(2)+(u==='BP'?' BP':'%'):'—';
const cls=v=>finite(v)&&v!==0?v>0?'up':'down':'';
const val=r=>{if(!finite(r?.value))return '—';
if(r.unit==='USD'||r.unit==='USDT'||/^美元\//.test(r.unit||''))return money(r.value);
if(r.unit==='元'||r.unit==='CNY')return fmt(r.value)+' CNY';
return fmt(r.value)+(r.unit==='%'?'%':'');};
const cap=t=>`<p class="caption">${esc(t)}</p>`;
const para=t=>t?String(t).split('\n').filter(Boolean).map(x=>`<p>${esc(x)}</p>`).join(''):'';
const card=(title,body)=>`<div class="card">${title?`<div class="card-title">${esc(title)}</div>`:''}${body}</div>`;
const empty=t=>`<div class="empty">${esc(t)}</div>`;
const section=(n,title,body)=>`<section id="section-${Number(n)}"><h2>${esc(title)}</h2>${body}</section>`;
const status=r=>r.status==='stale'||r.status==='fallback'?'上期':r.status==='intraday'||r.status==='live'?'盘中':r.status==='closed'?'休市':'';
const marketTag=r=>{if(r.marketStatus==='closed'){const m=String(r.closeDate||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return '休市'+(m?' · '+Number(m[2])+'月'+Number(m[3])+'日收盘':'')}if(r.marketStatus==='early')return '提前收盘'+(r.earlyClose?.time?'（'+r.earlyClose.time+'）':'');return ''};
const selectRows=(rows,ids)=>ids.map(id=>rows.find(r=>r.id===id)).filter(Boolean);
const stockIds=['SP500','NASDAQ','DOW','SOX','SHANGHAI','CSI300','CHINEXT','STAR50','HSI','HSTECH','NIKKEI','KOSPI','TAIEX','DAX'];
const chartIds=['TAIEX','KOSPI','NIKKEI','HSI','DAX','SP500','DOW','NASDAQ','SHANGHAI','SOX'];
const fxIds=['DXY','DEXJPUS','DEXUSEU','DGS2','DGS5','DGS10','DGS30'];
const cgbIds=['CGB2','CGB5','CGB10','CGB30'];
function table(rows,kind='fx'){const market=kind==='stocks';const flags={};
return `<div class="table-scroll"><table><thead><tr>${market?'<th>市场</th>':''}<th>${market?'指数':kind==='commodities'?'资产':'指标'}</th><th class="num">${market?'最新点位':kind==='commodities'?'最新核实价格':'最新核实数据'}</th><th class="num">${market?'涨跌幅':kind==='commodities'?'涨跌':'变化'}</th></tr></thead><tbody>${rows.map(r=>`<tr>${market?`<td>${esc(flags[r.market]||r.market)}</td>`:''}<td>${esc(r.name)}<small>${esc(r.date||'')}${status(r)}</small></td><td class="num">${finite(r.value)?val(r):esc(r.displayValue||'—')}</td><td class="num ${cls(r.change)}">${pct(r.change,r.changeUnit)}</td></tr>`).join('')}</tbody></table></div>`;}
function stockChart(rows){const usable=rows.filter(r=>finite(r.change)).sort((a,b)=>b.change-a.change);if(!usable.length)return empty('暂缺有效涨跌幅');const max=Math.max(.01,...usable.map(r=>Math.abs(r.change)));return usable.map(r=>{const w=Math.abs(r.change)/max*50;return `<div class="bar-row"><span>${esc(r.name)}</span><div class="diverge"><i class="${r.change>=0?'positive':'negative'}" style="left:${r.change>=0?50:50-w}%;width:${w}%"></i></div><span class="${cls(r.change)}">${pct(r.change)}</span></div>`}).join('');}
function yieldChart(rows,prefix='DGS'){const a=rows.filter(r=>r.id.startsWith(prefix)&&finite(r.value));if(!a.length)return empty('暂无已核实收益率');const max=Math.max(1,...a.map(r=>r.value)),min=Math.min(0,...a.map(r=>r.value)),y=v=>144-(v-min)/(max-min)*114;return `<svg class="chart" role="img" aria-label="${prefix==='CGB'?'中国国债':'美国国债'}收益率柱状图" viewBox="0 0 340 175"><line class="gridline" x1="20" x2="330" y1="${y(0)}" y2="${y(0)}"/>${a.map((r,i)=>{const x=(i+.5)*320/a.length+10;return `<rect x="${x-18}" y="${Math.min(y(0),y(r.value))}" width="36" height="${Math.abs(y(r.value)-y(0))}" rx="3" fill="var(--link)" opacity=".78"/><text x="${x}" y="${Math.min(y(0),y(r.value))-6}" text-anchor="middle">${fmt(r.value)}%</text><text x="${x}" y="163" text-anchor="middle">${esc(r.id.slice(3))}Y</text>`}).join('')}</svg>`;}
function btcRange(r){if(!finite(r?.value)||!finite(r.low)||!finite(r.high)||r.high<=r.low||r.value<r.low||r.value>r.high)return empty('日内最高价与最低价暂未取得。');const x=18+(r.value-r.low)/(r.high-r.low)*284;return `<svg class="chart range" viewBox="0 0 320 80" role="img" aria-label="BTC 日内价格区间"><rect x="18" y="37" width="284" height="6" rx="3" fill="var(--track)"/><rect x="18" y="37" width="${x-18}" height="6" rx="3" fill="var(--bad)"/><circle cx="${x}" cy="40" r="5" style="fill:var(--bad)"/><text x="${Math.max(36,Math.min(280,x))}" y="18" text-anchor="middle">${money(r.value)}</text><text x="18" y="65">${money(r.low)}</text><text x="302" y="65" text-anchor="end">${money(r.high)}</text></svg><div class="prob-line"><small>日内最低价</small><small>日内最高价</small></div>`;}
function probabilityChart(points){if(points.length<2)return empty('同一合约尚无足够历史快照，暂不绘制趋势。');const P=points.filter(a=>finite(a[1]));if(P.length<2)return empty('历史数据不足');const x=i=>36+i*280/(P.length-1),y=v=>112-v*0.87;return `<svg class="chart" viewBox="0 0 340 150" role="img" aria-label="同一预测合约概率历史">${[0,50,100].map(v=>`<line x1="34" x2="320" y1="${y(v)}" y2="${y(v)}" class="gridline"/><text x="1" y="${y(v)+4}">${v}%</text>`).join('')}<polyline class="trace" points="${P.map((a,i)=>x(i)+','+y(a[1])).join(' ')}"/>${P.map((a,i)=>`<circle cx="${x(i)}" cy="${y(a[1])}" r="2.5"/>${i===0||i===P.length-1?`<text x="${x(i)}" y="137" text-anchor="middle">${esc(a[0].slice(5))}</text>`:''}`).join('')}</svg>`;}
const badge=(t,c='neutral')=>`<span class="badge ${c}">${esc(t)}</span>`;
const tone=t=>{t=String(t||'');return /待核实|无数据|缺失|暂无|中性|尚待|待进一步|低收益率/.test(t)?'neutral':/阶段性反弹|短线反弹|反弹未确认/.test(t)?'warning':/已确认|已触发|已逆转/.test(t)?'success':/尚未确认|未确认|未触发|震荡|分化|谨慎|高位/.test(t)?'warning':/承压|紧缩|偏紧|高风险|避险|下跌|走弱|弱势|暴跌|恐慌|加息|触发/.test(t)?'danger':/转强|宽松|上涨|走强|回暖|向好|修复|扩张|降息|反弹/.test(t)?'success':'neutral'};
const metric=(v,c='')=>`<strong class="metric ${c}">${esc(v)}</strong>`;
const compact=v=>finite(v)?v>=1e12?'$'+(v/1e12).toFixed(2)+'T':v>=1e9?'$'+(v/1e9).toFixed(2)+'B':money(v):'—';
const briefStamp=(d,edition)=>{const week=['日','一','二','三','四','五','六'][new Date(d.date+'T12:00:00Z').getUTCDay()];const t=String(d.generatedAt||'').slice(11,16);const h=+t.slice(0,2);const clock=t?` · ${h<12?'AM':'PM'} ${h%12||12}:${t.slice(3)}`:'';return `${d.date}${clock} · 星期${week} · ${edition}`};
function track(n,c='negative'){return finite(n)?`<div class="track"><i class="${c}" style="width:${Math.max(0,Math.min(100,n))}%"></i></div>`:empty('暂无概率数据')}
function curveCard(c,title,prefix){return card(title,c?.rows?.length?cap('同日收益率曲线')+yieldChart(c.rows,prefix):empty('暂无同一交易日完整收益率曲线'))}
function spreadCard(curves){const us=curves.us,cn=curves.cn,a=us?.rows?.find(r=>r.id==='DGS10'),b=cn?.rows?.find(r=>r.id==='CGB10');if(!a||!b||us.date!==cn.date||!finite(a.value)||!finite(b.value))return card('中美10年期国债收益率差',empty('同日可比数据不足，暂不计算。'));const max=Math.max(1,a.value,b.value);return card('中美10年期国债收益率差',metric((a.value-b.value).toFixed(2)+' 个百分点')+cap('同日数据')+[['美国',a.value,'#007aff'],['中国',b.value,'#ff9500']].map(([label,v,color])=>`<div class="spread-row"><span>${label}</span><div class="track"><i style="background:${color};width:${Math.max(0,v/max*100)}%"></i></div><b>${fmt(v)}%</b></div>`).join(''))}
function predictionCards(d){const p=d.policyRate||{},f=d.fedWatch||[],x=d.predictions||[];let body=cap('美联储当前政策利率')+metric(finite(p.lower)&&finite(p.upper)?p.lower.toFixed(2)+'% – '+p.upper.toFixed(2)+'%':'—')+cap(finite(p.change)?pct(p.change,'BP'):'')+'<hr>'+cap('CME FedWatch');if(f.length)body+=f.map((z,i)=>(i?'<hr>':'')+cap(z.title)+metric(fmt(z.probability,2)+'%','bad')+track(z.probability)).join('');else body+=empty('暂无已核实的 CME FedWatch 报价。');return card('',body)+card('Polymarket · 美联储利率预测',x.length?x.map(z=>para(z.title)+metric(fmt(z.probability,2)+'%')+track(z.probability,'neutral')+cap(z.status==='fallback'?'上期':'')).join(''):empty('暂无已核实的预测合约'))+((d.predictionTrend||[]).length>=2?card('同一合约概率变化',probabilityChart(d.predictionTrend)):cap('概率历史趋势暂缺完整数据，不绘制虚构走势。'))}
const flags={};
const mainStocks=['SP500','NASDAQ','DOW','RUSSELL','SOX','SHANGHAI','SHENZHEN','CHINEXT','CSI300','HSI','HSTECH','NIKKEI','KOSPI'];
const chartStocks=['KOSPI','HSTECH','NIKKEI','CHINEXT','SHENZHEN','HSI','SP500','NASDAQ','DOW','SHANGHAI','CSI300','SOX'];
const stockNames=['标普 500','纳斯达克','道琼斯','罗素 2000','费城半导体','上证指数','深证成指','创业板指','沪深 300','恒生指数','恒生科技','日经 225','KOSPI'];
const by=(rows,id,name)=>rows.find(x=>x.id===id)||{id,name,value:null,change:null,status:'missing'};
const datum=r=>marketTag(r)||status(r);
const hasData=r=>finite(r?.value)&&r.status!=='missing';
const delta=r=>finite(r.change)?'<span class="'+cls(r.change)+'">'+pct(r.change,r.changeUnit)+'</span>':'';
const field=(label,r,value)=>{const v=value??val(r);const d=finite(r.change)&&v!==pct(r.change,r.changeUnit)?'<div class="field-change">'+delta(r)+' <small>'+(status(r)==='上期'?'上期 · ':'')+'日变动</small></div>':'';return '<strong class="field-name">'+esc(label)+'</strong>'+metric(v)+d};
const titled=(label,r,value)=>'<div class="card field">'+field(label,r,value)+'</div>';
function simpleTable(rows,head,change=true,stock=false){const shown=rows.filter(hasData);if(!shown.length)return '';return '<div class="table-scroll"><table><thead><tr><th>'+esc(head[0])+'</th><th class="num">'+esc(head[1])+'</th>'+(change?'<th class="num">'+esc(head[2])+'</th>':'')+'</tr></thead><tbody>'+shown.map(r=>'<tr><td>'+esc(r.name)+(datum(r)?'<small>'+datum(r)+'</small>':'')+'</td><td class="num">'+(stock?fmt(r.value):val(r))+'</td>'+(change?'<td class="num">'+delta(r)+'</td>':'')+'</tr>').join('')+'</tbody></table></div>'}
function comparison(d){
 const fx=d.fx||[],curves=d.yieldCurves||{};
 const pick=(id,curve)=>{const r=fx.find(x=>x.id===id);if(finite(r?.value))return r;const c=(curve?.rows||[]).find(x=>x.id===id);return finite(c?.value)?{value:c.value,date:c.date||curve.date}:null};
 let rows=[2,5,10,30].map(n=>{const us=pick('DGS'+n,curves.us),cn=pick('CGB'+n,curves.cn);return finite(us?.value)&&finite(cn?.value)?{term:n,us:us.value,cn:cn.value,usDate:us.date,cnDate:cn.date}:null}).filter(Boolean);
 if(!rows.length){const c=d.yieldComparison;rows=(c?.rows||[]).filter(x=>finite(x.us)&&finite(x.cn));}
 if(!rows.length)return card('中美国债收益率对比',empty('暂无可比收益率数据。'));
 const max=Math.max(6,...rows.flatMap(x=>[x.us,x.cn])),x=i=>45+i*285/Math.max(1,rows.length-1),y=v=>154-v/max*133;
 const line=(key,color)=>'<polyline fill="none" stroke="'+color+'" stroke-width="2.5" points="'+rows.map((r,i)=>x(i)+','+y(r[key])).join(' ')+'"/>'+rows.map((r,i)=>'<circle cx="'+x(i)+'" cy="'+y(r[key])+'" r="3.5" style="fill:'+color+'"/>').join('');
 const svg='<svg class="chart comparison" viewBox="0 0 355 185" role="img" aria-label="中美国债收益率对比">'+[0,2,4,6].map(v=>'<line x1="38" x2="330" y1="'+y(v)+'" y2="'+y(v)+'" class="gridline"/><text x="2" y="'+(y(v)+4)+'">'+v+'%</text>').join('')+line('us','#007aff')+line('cn','#ff9500')+rows.map((r,i)=>'<text x="'+x(i)+'" y="177" text-anchor="middle">'+r.term+'Y</text>').join('')+'</svg>';
 const t=rows.find(r=>r.term===10)||rows.at(-1);
 const note=[t.usDate?'美国 '+t.usDate:'',t.cnDate?'中国 '+t.cnDate:''].filter(Boolean).join(' · ');
 return card('中美国债收益率对比',cap('%')+svg+'<div class="legend"><span>美国国债</span><span>中国国债</span></div><hr>'+cap('中美 '+t.term+' 年期国债利差（参考）')+metric(((t.us-t.cn)*100).toFixed(1)+' BP')+(note?cap(note):''));
}
const BRIEF_EN={'全球股票市场':'Global equities','半导体板块':'Semiconductors','加密货币':'Crypto','加密货币市场':'Crypto market','美元指数':'US dollar index','美债收益率':'US Treasury yields','国际原油':'Crude oil','美联储政策':'Fed policy','全球流动性':'Global liquidity','市场底部':'Market bottom','美元、外汇、美债和国债':'Dollar, FX and bonds','黄金及大宗商品':'Gold & commodities','美联储利率':'Fed rates','全球流动性转向预警':'Liquidity turn watch','重要宏观事件日历':'Macro calendar','AI 数据小结':'AI data summary','数据小结':'Data summary','数据描述':'Data description','标普 500':'S&P 500','纳斯达克':'Nasdaq','道琼斯':'Dow Jones','罗素 2000':'Russell 2000','费城半导体':'PHLX Semiconductor','费城半导体指数':'PHLX Semiconductor','上证指数':'Shanghai Composite','深证成指':'Shenzhen Component','创业板指':'ChiNext','沪深 300':'CSI 300','恒生指数':'Hang Seng','恒生科技':'Hang Seng Tech','日经 225':'Nikkei 225','台湾加权指数':'Taiwan Weighted','德国 DAX':'DAX','欧洲斯托克 50':'Euro Stoxx 50','美元指数 DXY':'Dollar index DXY','美元 / 离岸人民币':'USD / CNH','美元 / 日元':'USD / JPY','欧元 / 美元':'EUR / USD','美国 10 年期国债收益率':'US 10Y Treasury yield','布伦特原油':'Brent crude','布伦特原油（期货）':'Brent futures','布伦特原油（现货）':'Brent spot','WTI 原油（期货）':'WTI futures','黄金':'Gold','白银':'Silver','国际铜（COMEX 期货）':'Copper (COMEX)','加密总市值':'Total crypto market cap','加密市场总市值':'Total crypto market cap','市场 / 指数':'Market / index','最新点位':'Level','涨跌幅':'Change','资产':'Asset','最新价格':'Price','涨跌':'Change','指标':'Indicator','最新核实数据':'Latest','变化':'Change','期限':'Term','收益率':'Yield','变动':'Change','全球主要股指涨跌幅':'Global index changes','各市场最近有效观测 · %':'Latest valid observation by market · %','美股年度表现':'US equities YTD','半导体板块观察':'Semiconductor watch','日内价格区间':'Intraday range','日内最低价':'Intraday low','日内最高价':'Intraday high','中国国债收益率':'China bond yields','中美国债收益率对比':'US vs China bond yields','美国国债':'US Treasuries','中国国债':'China bonds','国际现货黄金 XAU/USD':'Spot gold XAU/USD','年内高点':'YTD high','较高点回撤':'Drawdown from high','美联储当前基准利率':'Fed policy rate','三大核心转向信号':'Three core turn signals','已确认转向':'Turn confirmed','尚未确认转向':'Turn not confirmed','国际油价持续回落':'Sustained oil decline','美联储快速降息':'Rapid Fed cuts','全球央行同步宽松':'Coordinated global easing','已触发':'Triggered','未确认':'Not confirmed','已逆转':'Reversed','未触发':'Not triggered','北京时间。':'Beijing time.','高影响':'High impact','观察维度':'Dimension','当前状态':'Status','仅供参考，不构成投资建议。':'For reference only, not investment advice.','市场状态':'Market status','规则摘要模式 · 未调用 AI。':'Rules summary mode · no AI call.','排版样例 · 固定验收快照':'Layout sample','暂无已核实的本周宏观事件。':'No verified macro events this week.','暂缺有效涨跌幅':'No valid change data','休市':'Closed','提前收盘':'Early close','上期':'Previous','盘中':'Intraday','日变动':'Daily','早报':'Morning brief','午报':'Midday brief','晚报':'Evening brief','夜报':'Night brief','美股':'US equities','半导体':'Semiconductors','美元':'Dollar','补充行情':'More markets'};
function translateBrief(root){
 const walk=n=>{if(n.nodeType===3){let t=n.data;const k=t.trim();
   if(BRIEF_EN[k])t=t.replace(k,BRIEF_EN[k]);
   t=t.replace(/休市 · (\d+)月(\d+)日收盘/g,'Closed · $1/$2 close').replace(/下一交易日 (\d+)月(\d+)日/g,'Next trading day $1/$2')
      .replace(/星期[日一二三四五六]/g,'').replace(/(\d+) 年期/g,'$1Y').replace(/中美 (\d+) 年期国债利差（参考）/g,'US–China $1Y spread (ref.)')
      .replace(/补充行情：/g,'More markets: ').replace(/（/g,' (').replace(/）/g,') ')
      .replace(/行情为各数据源最近有效观测值，并非同一时刻；上期数据及缺失项均标注。黄金回撤按现有年度日度序列计算；财经日历当前仅覆盖 BLS，非完整宏观日程。/g,'Quotes are the latest valid observations from each source, not simultaneous; previous-period and missing items are labeled. Gold drawdown uses the available daily series this year; the calendar currently covers BLS only.')
      .replace(/较近 90 日高点下跌至少 20%，持续约 5 个交易日/g,'Down at least 20% from the 90-day high for about 5 sessions')
      .replace(/单次降息至少 50 BP 或连续会议累计降息至少 75 BP/g,'One cut of 50 bp+ or 75 bp+ across consecutive meetings')
      .replace(/主要央行同步宽松、扩表或大规模流动性投放/g,'Coordinated easing, balance-sheet expansion or large liquidity operations')
      .replace(/最近核验日 /g,'Last verified ').replace(/缺少完整有效原油历史序列。/g,'Complete valid oil history is unavailable.')
      .replace(/现有数据接口不含逐次会议决议，不能由利率预期推断已实施降息。/g,'Available data do not include meeting-by-meeting decisions; implemented cuts cannot be inferred from rate expectations.')
      .replace(/尚无五家央行完整60天政策及资产负债表证据。/g,'Complete 60-day policy and balance-sheet evidence for five central banks is unavailable.');
   n.data=t;return}
  n.childNodes.forEach(walk)};
 walk(root);
}
function render(d){
 const a=(EN&&d.analysisEn)?d.analysisEn:(d.analysis||{}),r=d.crypto[0]||{},stockRows=mainStocks.map((id,i)=>({...by(d.stocks,id,stockNames[i]),name:stockNames[i]})),fx=d.fx||[],g=d.goldDrawdown,alerts=d.alerts||[],hit=alerts.filter(x=>x.state==='triggered').length,notes=d.notes||{},market=d.marketStatus||{};
 const core=d.core,stockYtd=stockRows.slice(0,4),fxCards=[['DXY','美元指数 DXY'],['CNH','美元 / 离岸人民币'],['DEXJPUS','美元 / 日元'],['DEXUSEU','欧元 / 美元']];
 const pending=['2027 年 1 月美联储加息','核心 CPI 环比','核心 PCE 环比','美国失业率','美国非农就业人数','美国 GDP 增速','美国国债收益率预测'];
 const p=d.policyRate||{},f=d.fedWatch||[],jan=f[0],mar=f[1],pr=(d.predictions||[]).find(x=>/January 2027.*25 bps/i.test(x.id||'')&&x.status==='ok');
 const states={triggered:'已触发',monitoring:'未确认',reversed:'已逆转',unverified:'未确认',not_triggered:'未触发'};
 const statusBadge=x=>badge(states[x.state]||'未确认',tone(states[x.state]||'未确认'));
 const thresholds=['较近 90 日高点下跌至少 20%，持续约 5 个交易日','单次降息至少 50 BP 或连续会议累计降息至少 75 BP','主要央行同步宽松、扩表或大规模流动性投放'];
 const reg=[['全球股票市场','美股'],['半导体板块','半导体'],['加密货币','BTC'],['美元指数','美元'],['美债收益率','美债收益率'],['国际原油','国际原油'],['美联储政策','美联储政策'],['全球流动性','全球流动性'],['市场底部','市场底部']];
 const phase=['货币紧缩','经济降温','政策转向','底部修复','新一轮扩张'];
 const conclusion=String(a.conclusion||'').split('\n');
 const supp=(d.supplementalStocks||d.stocks.filter(x=>['TAIEX','DAX','STOXX50'].includes(x.id))).map(x=>esc(x.name)+' '+fmt(x.value)+'（'+pct(x.change)+'）').join('、');
 const gold=d.commodities[0]||{},steps=market.active;
 const edition={早间版:'早报',午间版:'午报',晚间版:'晚报',夜间版:'夜报',凌晨版:'夜报'}[(String(d.edition||'').match(/(早间版|午间版|晚间版|夜间版|凌晨版)/)||[])[1]]||(()=>{const h=+(String(d.generatedAt||'').slice(11,13)||12);return h<5?'夜报':h<11?'早报':h<17?'午报':'晚报'})();
 if(archiveEl.parentNode!==archiveHome)archiveHome.append(archiveEl);
 const cal=d.marketCalendar||{},short=!!cal.allClosed;
 $('#report').innerHTML='<p class="brief-stamp"><span class="brief-stamp-text">'+esc(briefStamp(d,edition))+(d.preview?' · 排版样例':'')+'</span><span class="brief-chevrons" aria-hidden="true"></span></p>'+
 (cal.summary?'<p class="brief-market-status">'+esc(cal.summary)+(short&&cal.nextTradingDay?' · 下一交易日 '+esc(cal.nextTradingDay.slice(5).replace('-','月'))+'日':'')+'</p>':'')+
 (d.preview?'<div class="notice">排版样例 · 固定验收快照</div>':'')+(d.analysisMode==='rules'?'<div class="notice">规则摘要模式 · 未调用 AI。</div>':'')+
 card('','<div class="grid core-grid">'+core.map((x,i)=>({x,i})).filter(({x})=>finite(x.value)||finite(x.change)).map(({x,i})=>titled(['标普 500','费城半导体指数','美国 10 年期国债收益率',(x.id==='DCOILBRENTEU'?'布伦特原油（现货）':'布伦特原油')][i],x,i===1?(finite(x.value)?fmt(x.value):pct(x.change)):i===3?money(x.value):i===2?(finite(x.value)?x.value.toFixed(2)+'%':'—'):fmt(x.value))).join('')+'</div>'+((market.sentiment||a.sentiment)?'<hr><div class="prob-line">市场状态'+badge(market.sentiment||a.sentiment,tone(market.sentiment||a.sentiment))+'</div>':'') )+
 section('01','全球股票市场',simpleTable(stockRows,['市场 / 指数','最新点位','涨跌幅'],true,true)+card('全球主要股指涨跌幅',cap('各市场最近有效观测 · %')+stockChart(chartStocks.map(id=>by(stockRows,id,''))))+'<h3>美股年度表现</h3><div class="grid">'+stockYtd.filter(x=>finite(x.ytd)).map(x=>card('',cap(x.name+' · YTD')+metric(pct(x.ytd),cls(x.ytd)))).join('')+'</div><h3>半导体板块观察</h3>'+para(a.stocks))+
 section('02','加密货币市场',card('',cap(r.name||'Bitcoin · BTC')+metric(val(r))+delta(r)+'<hr>'+cap('日内价格区间')+btcRange(r)+'<hr><div class="grid inner-grid">'+d.crypto.slice(1).filter(hasData).map(x=>'<div class="field">'+field(x.id==='TOTAL'?'加密总市值':x.name,x,x.id==='TOTAL'?compact(x.value):val(x))+'</div>').join('')+'</div>')+'<p><b>数据描述：</b>'+esc(a.crypto||'')+'</p>')+
 section('03','美元、外汇、美债和国债','<div class="grid">'+fxCards.map(([id,n])=>({r:by(fx,id,n),n})).filter(({r})=>hasData(r)).map(({r,n})=>titled(n,r)).join('')+'</div><h3>美债收益率</h3>'+simpleTable([2,5,10,30].map(n=>({...by(fx,'DGS'+n,n+' 年期'),name:n+' 年期'})),['期限','收益率','变动'])+'<h3>中国国债收益率</h3>'+simpleTable([1,2,3,5,10,30].map(n=>({...by(fx,'CGB'+n,n+' 年期'),name:n+' 年期'})),['期限','收益率'],false)+comparison(d)+'<h3>数据描述</h3>'+para(a.fx))+
 section('04','黄金及大宗商品',card('',cap('国际现货黄金 XAU/USD')+metric(val(gold))+delta(gold)+'<hr>'+(g?'<div class="prob-line"><div>'+cap('年内高点'+(g.approximate?'（约）':''))+'<b>'+money(g.high)+'</b></div><div>'+cap('较高点回撤')+metric(pct(g.percent),'bad')+'</div></div>'+track(Math.abs(g.percent)) : ''))+simpleTable(d.commodities,['资产','最新价格','涨跌幅'])+'<p><b>数据描述：</b>'+esc(a.commodities||'')+'</p>')+
 section('05','美联储利率',card('',cap('美联储当前基准利率')+metric(finite(p.lower)&&finite(p.upper)?p.lower.toFixed(2)+'% – '+p.upper.toFixed(2)+'%':'—')+(finite(p.change)?'<div class="prob-line">最近一次利率决议'+badge((p.change>0?'加息 ':'降息 ')+Math.abs(p.change)+' BP',tone(p.change>0?'加息':'降息'))+'</div>':''))+para(a.prediction))+
 section('06','全球流动性转向预警',card('', '<div class="prob-line">'+cap('三大核心转向信号')+badge(hit===3?'已确认转向':'尚未确认转向',tone(hit===3?'已确认转向':'尚未确认转向'))+'</div><div class="prob-line">'+metric(hit+' / 3',hit===3?'good':'bad')+'<b>'+Math.round(hit/3*100)+'%</b></div><div class="segmented">'+[0,1,2].map(i=>'<i class="'+(i<hit?'hit':'')+'"></i>').join('')+'</div>'+alerts.map((x,i)=>'<div class="signal"><div><b>'+esc(x.name)+'</b><small>'+thresholds[i]+'</small><p class="caption">'+esc(x.note)+'</p></div>'+statusBadge(x)+'</div>').join('')))+
 section('07','重要宏观事件日历',cap('北京时间。')+card('',d.events.length?d.events.map(e=>{const dt=e.displayDate||e.date||'',wk=dt?['日','一','二','三','四','五','六'][new Date(dt.slice(0,10)+'T12:00:00Z').getUTCDay()]:'';return '<div class="event"><div class="event-date"><small>'+esc(dt.slice(5,7))+' 月</small>'+metric(dt.slice(8,10))+'<small>星期'+wk+'</small></div><div><b>'+esc((e.date?.length>10?e.date.slice(11,16)+' · ':'')+e.title)+'</b><div>'+(e.priority==='high'?badge('高影响','warning'):'')+'</div>'+para(e.note)+'</div></div>'}).join(''):empty('暂无已核实的本周宏观事件。')))+
 section('08','AI 数据小结','<table class="regime"><thead><tr><th>观察维度</th><th>当前状态</th></tr></thead><tbody>'+reg.map(([n,k])=>({n,v:a.regime?.[n]||a.regime?.[k]})).filter(({v})=>v&&v!=='待核实'&&v!=='缺少足够证据，待核实。').map(({n,v})=>'<tr><td>'+n+'</td><td>'+badge(v,tone(v))+'</td></tr>').join('')+'</tbody></table><h3>数据小结</h3>'+para(conclusion[0])+(conclusion.length>1?'<ul>'+conclusion.slice(1,-1).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+para(conclusion.at(-1)):'') )+
 '<footer>'+cap(supp?'补充行情：'+supp:'')+cap(d.limitations||'')+cap('仅供参考，不构成投资建议。')+'</footer>';
 if(short)['section-1','section-3','section-4','section-5','section-6'].forEach(id=>document.getElementById(id)?.remove());
 const stampEl=$('#report .brief-stamp');if(stampEl)stampEl.append(archiveEl);
 if(EN)translateBrief($('#report'));
 $('#report').hidden=false;
}
const syncThemeColor=mode=>{const dark=mode==='dark'||(mode!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{m.removeAttribute('media');m.content=dark?'#000000':'#ffffff'});const sb=document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');if(sb)sb.content=dark?'black-translucent':'default'};
syncThemeColor(document.documentElement.dataset.mode||'auto');
const theme=$('#theme');if(theme){theme.value=document.documentElement.dataset.mode||'auto';theme.addEventListener('change',()=>{document.documentElement.dataset.mode=theme.value;syncThemeColor(theme.value);try{localStorage.setItem('atlas-theme',JSON.stringify(theme.value))}catch{}});}
const path='api/v1/daily-brief/';
async function json(url){const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error('load');return r.json()}
const archive=$('#archive');const archiveEl=archive,archiveHome=archive.parentNode;let latest='',ticket=0;
function showError(text,retry){const st=$('#status');st.hidden=false;st.textContent=text+' ';const b=document.createElement('button');b.type='button';b.className='brief-retry';b.textContent='重试';b.addEventListener('click',retry);st.append(b)}
async function load(date){const t=++ticket;$('#status').hidden=false;$('#status').textContent='正在加载日报…';$('#report').hidden=true;
try{const d=await json(date?path+date+'.json':path+'latest.json');if(t!==ticket)return;if(!d)throw Error('empty');render(d);$('#status').textContent='';$('#status').hidden=true;}catch{if(t!==ticket)return;showError('暂未发布有效日报，或网络加载失败。',()=>load(date))}}
let started=false;async function start(){if(started)return;started=true;if(new URLSearchParams(location.search).get('preview')==='1'){try{render(await json('daily-brief-preview.json'));$('#status').hidden=true;archive.innerHTML='<option>设计样例</option>'}catch{$('#status').textContent='排版样例加载失败'}return}try{const manifest=await json(path+'index.json');latest=manifest.latest; const dates=manifest.dates.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x));archive.replaceChildren(...dates.map(d=>new Option(d,d)));archive.disabled=!dates.length;if(!dates.length)archive.append(new Option('暂无归档'));archive.addEventListener('change',()=>load(archive.value));await load(latest)}catch{showError('暂未发布有效日报。',()=>{started=false;start()});archive.innerHTML='<option>暂无归档</option>'}}
if(embedded){document.addEventListener('atlas:brief-open',start);if(!embedded.hidden)start()}else start();

})();

