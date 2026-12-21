'use strict';
(() => {
const officialOrigin='https://ibrucewu.github.io';
const officialPath='/daily-market-dashboard/daily-brief.html';
if(location.origin!==officialOrigin||location.pathname!==officialPath||window.self!==window.top){
    document.querySelector('.toolbar').hidden=true;
    const report=document.querySelector('#report');
    report.replaceChildren();
    report.hidden=true;
    const status=document.querySelector('#status');
    status.textContent='未经授权的访问。ATLAS 简报仅支持在官方网站直接打开。';
    const link=document.createElement('a');
    link.href=officialOrigin+officialPath;
    link.target='_top';
    link.textContent='前往官方网站';
    status.append(document.createElement('br'),link);
    document.querySelector('.back').href=officialOrigin+'/daily-market-dashboard/';
    return;
}
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const money=(v,d=2)=>finite(v)?'$'+v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'待核实';
const fmt=(v,d=2)=>finite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:0}):'—';
const pct=(v,u='%')=>finite(v)?(v>0?'+':'')+v.toFixed(2)+(u==='BP'?' BP':'%'):'待核实';
const cls=v=>finite(v)&&v!==0?v>0?'up':'down':'';
const val=r=>{if(!finite(r?.value))return '待核实';const digits=/^(DGS|CGB)/.test(r.id||'')?4:['DEXCHUS','DEXJPUS','DEXUSEU'].includes(r.id)?4:2;
if(r.unit==='USD')return money(r.value);
if(r.unit==='USDT')return money(r.value)+' USDT';
if(r.unit==='美元/桶'||r.unit==='美元/盎司'||r.unit==='美元/吨')return '$'+r.value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' / '+esc(r.unit.split('/')[1]);
return fmt(r.value,digits)+(r.unit==='%'?'%':r.unit?' '+esc(r.unit):'');};
const cap=t=>`<p class="caption">${esc(t)}</p>`;
const para=t=>t?String(t).split('\n').filter(Boolean).map(x=>`<p>${esc(x)}</p>`).join(''):'';
const card=(title,body)=>`<div class="card">${title?`<div class="card-title">${esc(title)}</div>`:''}${body}</div>`;
const empty=t=>`<div class="empty">${esc(t)}</div>`;
const section=(n,title,body)=>`<section id="section-${n}"><h2>${n}. ${esc(title)}</h2>${body}</section>`;
const status=r=>r.status==='stale'||r.status==='fallback'?' · 上期':r.status==='missing'?' · 缺失':'';
const selectRows=(rows,ids)=>ids.map(id=>rows.find(r=>r.id===id)).filter(Boolean);
const stockIds=['SP500','NASDAQ','DOW','SOX','SHANGHAI','CSI300','CHINEXT','STAR50','HSI','HSTECH','NIKKEI','KOSPI','TAIEX','DAX'];
const chartIds=['TAIEX','KOSPI','NIKKEI','HSI','DAX','SP500','DOW','NASDAQ','SHANGHAI','SOX'];
const fxIds=['DXY','DEXJPUS','DEXUSEU','DGS2','DGS5','DGS10','DGS30'];
const cgbIds=['CGB2','CGB5','CGB10','CGB30'];
function table(rows,kind='fx'){const market=kind==='stocks';const flags={US:'🇺🇸 美国',CN:'🇨🇳 中国',HK:'🇭🇰 香港',JP:'🇯🇵 日本',KR:'🇰🇷 韩国',TW:'🇹🇼 台湾',DE:'🇩🇪 德国',EU:'🇪🇺 欧洲'};
return `<div class="table-scroll"><table><thead><tr>${market?'<th>市场</th>':''}<th>${market?'指数':kind==='commodities'?'资产':'指标'}</th><th class="num">${market?'最新点位':kind==='commodities'?'最新核实价格':'最新核实数据'}</th><th class="num">${market?'涨跌幅':kind==='commodities'?'涨跌':'变化'}</th></tr></thead><tbody>${rows.map(r=>`<tr>${market?`<td>${esc(flags[r.market]||r.market)}</td>`:''}<td>${esc(r.name)}<small>${esc(r.date||'待核实')}${status(r)}</small></td><td class="num">${finite(r.value)?val(r):esc(r.displayValue||'待核实')}</td><td class="num ${cls(r.change)}">${pct(r.change,r.changeUnit)}</td></tr>`).join('')}</tbody></table></div>`;}
function stockChart(rows){const usable=rows.filter(r=>finite(r.change)).sort((a,b)=>b.change-a.change);if(!usable.length)return empty('暂缺有效涨跌幅');const max=Math.max(.01,...usable.map(r=>Math.abs(r.change)));return usable.map(r=>{const w=Math.abs(r.change)/max*50;return `<div class="bar-row"><span>${esc(r.name)}</span><div class="diverge"><i class="${r.change>=0?'positive':'negative'}" style="left:${r.change>=0?50:50-w}%;width:${w}%"></i></div><span class="${cls(r.change)}">${pct(r.change)}</span></div>`}).join('');}
function yieldChart(rows,prefix='DGS'){const a=rows.filter(r=>r.id.startsWith(prefix)&&finite(r.value));if(!a.length)return empty('暂无已核实收益率');const max=Math.max(1,...a.map(r=>r.value)),min=Math.min(0,...a.map(r=>r.value)),y=v=>144-(v-min)/(max-min)*114;return `<svg class="chart" role="img" aria-label="${prefix==='CGB'?'中国国债':'美国国债'}收益率柱状图" viewBox="0 0 340 175"><line class="gridline" x1="20" x2="330" y1="${y(0)}" y2="${y(0)}"/>${a.map((r,i)=>{const x=(i+.5)*320/a.length+10;return `<rect x="${x-18}" y="${Math.min(y(0),y(r.value))}" width="36" height="${Math.abs(y(r.value)-y(0))}" rx="3" fill="var(--link)" opacity=".78"/><text x="${x}" y="${Math.min(y(0),y(r.value))-6}" text-anchor="middle">${fmt(r.value,3)}%</text><text x="${x}" y="163" text-anchor="middle">${esc(r.id.slice(3))}Y</text>`}).join('')}</svg>`;}
function btcRange(r){if(!finite(r?.value)||!finite(r.low)||!finite(r.high)||r.high<=r.low||r.value<r.low||r.value>r.high)return empty('日内最高价与最低价暂未取得，待核实。');const x=18+(r.value-r.low)/(r.high-r.low)*284;return `<svg class="chart range" viewBox="0 0 320 80" role="img" aria-label="BTC 日内价格区间"><rect x="18" y="37" width="284" height="6" rx="3" fill="var(--track)"/><rect x="18" y="37" width="${x-18}" height="6" rx="3" fill="var(--down)"/><circle cx="${x}" cy="40" r="5" style="fill:var(--down)"/><text x="${Math.max(36,Math.min(280,x))}" y="18" text-anchor="middle">${money(r.value,0)}</text><text x="18" y="65">${money(r.low,0)}</text><text x="302" y="65" text-anchor="end">${money(r.high,0)}</text></svg><div class="prob-line"><small>日内最低价</small><small>日内最高价</small></div>`;}
function probabilityChart(points){if(points.length<2)return empty('同一合约尚无足够历史快照，暂不绘制趋势。');const P=points.filter(a=>finite(a[1]));if(P.length<2)return empty('历史数据不足');const x=i=>36+i*280/(P.length-1),y=v=>112-v*0.87;return `<svg class="chart" viewBox="0 0 340 150" role="img" aria-label="同一预测合约概率历史">${[0,50,100].map(v=>`<line x1="34" x2="320" y1="${y(v)}" y2="${y(v)}" class="gridline"/><text x="1" y="${y(v)+4}">${v}%</text>`).join('')}<polyline class="trace" points="${P.map((a,i)=>x(i)+','+y(a[1])).join(' ')}"/>${P.map((a,i)=>`<circle cx="${x(i)}" cy="${y(a[1])}" r="2.5"/>${i===0||i===P.length-1?`<text x="${x(i)}" y="137" text-anchor="middle">${esc(a[0].slice(5))}</text>`:''}`).join('')}</svg>`;}
const badge=(t,c='neutral')=>`<span class="badge ${c}">${esc(t)}</span>`;
const tone=t=>/偏紧|承压|高位运行|弱势|未触发/.test(t)?'danger':/低收益率/.test(t)?'neutral':/上涨|宽松|已触发/.test(t)?'success':'warning';
const metric=(v,c='')=>`<strong class="metric ${c}">${esc(v)}</strong>`;
const compact=v=>finite(v)?v>=1e12?'$'+(v/1e12).toFixed(2)+'T':v>=1e9?'$'+(v/1e9).toFixed(2)+'B':money(v):'待核实';
const dateLabel=d=>{const [y,m,day]=d.split('-');let week=['日','一','二','三','四','五','六'][new Date(d+'T12:00:00Z').getUTCDay()];return `${y} 年 ${+m} 月 ${+day} 日｜星期${week}`};
function track(n,c='negative'){return finite(n)?`<div class="track"><i class="${c}" style="width:${Math.max(0,Math.min(100,n))}%"></i></div>`:empty('概率待核实')}
function curveCard(c,title,prefix){return card(title,c?.rows?.length?cap(c.date+' · 同日收益率曲线')+yieldChart(c.rows,prefix):empty('暂无同一交易日完整收益率曲线'))}
function spreadCard(curves){const us=curves.us,cn=curves.cn,a=us?.rows?.find(r=>r.id==='DGS10'),b=cn?.rows?.find(r=>r.id==='CGB10');if(!a||!b||us.date!==cn.date||!finite(a.value)||!finite(b.value))return card('中美10年期国债收益率差',empty('同日可比数据不足，暂不计算。'));const max=Math.max(1,a.value,b.value);return card('中美10年期国债收益率差',metric((a.value-b.value).toFixed(2)+' 个百分点')+cap('采用 '+us.date+' 同日数据')+[['美国',a.value,'#3978d6'],['中国',b.value,'#d49b35']].map(([label,v,color])=>`<div class="spread-row"><span>${label}</span><div class="track"><i style="background:${color};width:${Math.max(0,v/max*100)}%"></i></div><b>${fmt(v,4)}%</b></div>`).join(''))}
function predictionCards(d){const p=d.policyRate||{},f=d.fedWatch||[],x=d.predictions||[];let body=cap('美联储当前政策利率')+metric(finite(p.lower)&&finite(p.upper)?p.lower.toFixed(2)+'% – '+p.upper.toFixed(2)+'%':'待核实')+cap(p.date?esc(p.date)+(finite(p.change)?' · '+pct(p.change,'BP'):''):'尚无有效政策利率数据')+'<hr>'+cap('CME FedWatch');if(f.length)body+=f.map((z,i)=>(i?'<hr>':'')+cap(z.title)+metric(fmt(z.probability,2)+'%','down')+track(z.probability)+cap(z.date||'')).join('');else body+=empty('暂无已核实的 CME FedWatch 报价。');return card('',body)+card('Polymarket · 美联储利率预测',x.length?x.map(z=>para(z.title)+metric(fmt(z.probability,2)+'%')+track(z.probability,'neutral')+cap((z.date||'')+(z.status==='fallback'?' · 上期':''))).join(''):empty('暂无已核实的预测合约'))+((d.predictionTrend||[]).length>=2?card('同一合约概率变化',probabilityChart(d.predictionTrend)):cap('概率历史趋势暂缺完整数据，不绘制虚构走势。'))}
function render(d){
const a=d.analysis||{},r=d.crypto[0]||{},stocks=selectRows(d.stocks,stockIds),fx=selectRows(d.fx,fxIds),cgb=cgbIds.map(id=>d.fx.find(r=>r.id===id)||{id,name:'中国'+id.slice(3)+'年期国债',unit:'%',changeUnit:'BP',status:'missing'}),g=d.goldDrawdown,alerts=d.alerts||[],hit=alerts.filter(x=>x.state==='triggered').length,curves=d.yieldCurves||{},notes=d.notes||{};
const names={triggered:'已触发',monitoring:'待确认',reversed:'已逆转',unverified:'待确认',not_triggered:'未触发'};
const statusBadge=x=>badge(names[x.state]||'待确认',x.state==='triggered'?'success':x.state==='not_triggered'||x.state==='reversed'?'danger':'warning');
const regime=['全球流动性','美股','A股','半导体','美元','美债收益率','中国国债','黄金','BTC','市场底部'];
const conclusion=String(a.conclusion||'待核实').split('\n');
$('#report').innerHTML=`<h1>全球市场行情日报 V4.0</h1><div class="meta" data-date="${esc(d.date)}">${esc(dateLabel(d.date))}｜${esc(d.edition||'北京时间')}${d.preview?' · 排版样例':''}<small class="sr">${esc(d.date)}</small></div>
${d.preview?'<div class="notice">排版样例 · 固定验收快照</div>':''}${d.analysisMode==='rules'?'<div class="notice">规则摘要模式 · 未调用 AI。</div>':''}
<p class="theme"><b>${esc(a.theme||'市场主题：待核实')}</b></p><div class="grid">${d.core.map(x=>card('',cap(x.name)+metric(x.id==='SP500'||x.id==='SOX'?pct(x.change):x.unit==='美元/桶'?money(x.value):val(x),x.id==='SP500'||x.id==='SOX'?cls(x.change):'')+cap((x.note|| (finite(x.change)?pct(x.change,x.changeUnit):x.date||'待核实'))+status(x)))).join('')}</div>
<p class="status-line"><b>市场状态：</b>${String(a.sentiment||'待核实').split('｜').map(t=>badge(t,t.includes('偏紧')?'danger':'warning')).join('')}</p>${para(a.overview)}
${section(1,'全球股票市场',table(stocks,'stocks')+cap(notes.stocks||'各市场观测时间不同，盘中与上期数据按日期区分。')+card('全球主要股指表现',stockChart(selectRows(stocks,chartIds)))+'<h3>半导体板块观察</h3>'+para(a.stocks))}
${section(2,'加密货币市场',card('',cap(r.name)+metric(val(r))+ `<p class="${cls(r.change)}">${pct(r.change)}</p><hr>`+cap('日内价格区间')+btcRange(r))+'<div class="grid">'+d.crypto.slice(1).map(x=>card('',cap(x.name)+metric(x.id==='TOTAL'?compact(x.value):val(x))+ `<span class="${cls(x.change)}">${pct(x.change)}</span>`)).join('')+'</div>'+cap(notes.crypto||'报价及总市值的时间和计算口径可能不同。')+'<h3>加密市场判断</h3>'+para(a.crypto))}
${section(3,'美元、外汇、美债和国债',table([...fx,...cgb])+cap(notes.fx||'观测时间见各项日期。100 BP 等于1个百分点。')+curveCard(curves.us,'美国国债收益率','DGS')+curveCard(curves.cn,'中国国债收益率','CGB')+spreadCard(curves)+'<h3>宏观观察</h3>'+para(a.fx))}
${section(4,'黄金及大宗商品',table(d.commodities,'commodities')+cap(notes.commodities||'现货与期货按实际报价口径展示。')+card('',cap('黄金 · 距'+d.date.slice(0,4)+'年最高价回撤')+(g?metric(pct(g.percent),'down')+`<div class="gold-values"><div>${cap('年内高点'+(g.approximate?'（约）':''))}<b>${money(g.high,0)}</b></div><div>${cap('当前价格')}<b>${money(g.value)}</b></div></div><div class="track"><i style="background:#c5a15a;width:${Math.max(0,100+g.percent)}%"></i><i class="negative" style="width:${Math.min(100,Math.abs(g.percent))}%"></i></div>`+cap('黄金当前价格约为年内高点的'+(100+g.percent).toFixed(1)+'%。'):empty('年内有效价格序列不足，待核实')))+'<h3>大宗商品判断</h3>'+para(a.commodities))}
${section(5,'宏观利率预测',predictionCards(d)+para(a.prediction))}
${section(6,'全球流动性转向预警',card('',cap('GLOBAL LIQUIDITY MONITOR')+`<div class="prob-line">${metric(hit+' / 3')}${badge(hit===3?'已确认转向':'尚未确认转向',hit===3?'success':'warning')}</div><div class="segmented">${[0,1,2].map(i=>`<i class="${i<hit?'hit':''}"></i>`).join('')}</div>${alerts.map(x=>`<div class="signal"><span class="marker ${x.state==='triggered'?'up':x.state==='not_triggered'?'down':'warn'}">${x.state==='triggered'?'✓':x.state==='not_triggered'?'⊗':'◷'}</span><div><b>${esc(x.name)}</b><small>${esc(x.note)}</small></div>${statusBadge(x)}</div>`).join('')}`)+`<p><b>预警结论：</b>${esc(d.alertConclusion||'当前确认 '+hit+' 项条件，不将历史触发视作当前触发。')}</p>`)}
${section(7,'本周宏观事件',card('',d.events.length?d.events.map(e=>{const dt=e.displayDate||e.date||'',wk=dt?['日','一','二','三','四','五','六'][new Date(dt.slice(0,10)+'T12:00:00Z').getUTCDay()]:'';return `<div class="event"><div class="event-date"><small>${esc(dt.slice(5,7))}月</small>${metric(dt.slice(8,10))}<small>周${wk||'—'}</small></div><div><b>${esc(e.title)}</b>${e.priority==='high'?'<div>'+badge('重点关注','danger')+'</div>':''}<p class="meta">${esc(e.timeLabel||('北京时间 '+(e.date?.slice(11,16)||'待核实')))}</p>${para(e.note)}</div></div>`}).join(''):empty('暂无已核实的本周宏观事件。'))+para(a.events))}
${section(8,'AI 市场周期研判',`<table class="regime"><thead><tr><th>观察维度</th><th>当前判断</th></tr></thead><tbody>${regime.map(k=>`<tr><td>${esc(k)}</td><td>${badge(a.regime?.[k]||'待核实',tone(a.regime?.[k]||''))}</td></tr>`).join('')}</tbody></table><h3>今日核心结论</h3>${card(conclusion[0],para(conclusion.slice(1).join('\n')))}`)}
<footer>${cap('各项行情的观测时间可能不同；上期数据及缺失项已标注。宏观事件日程可能不完整。')}${cap('仅供参考，不构成投资建议。')}</footer>`;
$('#report').hidden=false;
}
const theme=$('#theme');theme.value=document.documentElement.dataset.mode||'auto';theme.addEventListener('change',()=>{document.documentElement.dataset.mode=theme.value;try{localStorage.setItem('atlas-theme',JSON.stringify(theme.value))}catch{}});
const path='api/v1/daily-brief/';
async function json(url){const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error('load');return r.json()}
const archive=$('#archive');let latest='',ticket=0;
async function load(date){const t=++ticket;$('#status').hidden=false;$('#status').textContent='正在加载日报…';$('#report').hidden=true;
try{const d=await json(date?path+date+'.json':path+'latest.json');if(t!==ticket)return;if(!d)throw Error('empty');render(d);$('#status').textContent=d.date===new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())?'':'历史日报 · '+d.date+'（尚未发布今日新版）';$('#status').hidden=!$('#status').textContent;}catch{if(t!==ticket)return;$('#status').textContent='暂未发布有效日报，或网络加载失败。可查看排版样例。'}}
(async()=>{if(new URLSearchParams(location.search).get('preview')==='1'){try{render(await json('daily-brief-preview.json'));$('#status').hidden=true;archive.innerHTML='<option>设计样例</option>';$('#preview').href='daily-brief.html';$('#preview').textContent='返回正式日报'}catch{$('#status').textContent='排版样例加载失败'}return}try{const manifest=await json(path+'index.json');latest=manifest.latest; const dates=manifest.dates.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x));archive.replaceChildren(...dates.map(d=>new Option(d,d)));archive.disabled=!dates.length;if(!dates.length)archive.append(new Option('暂无归档'));archive.addEventListener('change',()=>load(archive.value));await load(latest)}catch{$('#status').textContent='暂未发布有效日报。可查看排版样例。';archive.innerHTML='<option>暂无归档</option>'}})();

})();
