'use strict';
/* ATLAS global brief paywall. Subscription state shared with /bsc/ page:
   localStorage bsc-wallet + bsc-sub:<address> (same origin).
   Payment: 4.99 USDT/year (launch price; pre-change >=1 USDT payments grandfathered) on BSC to the frozen, hash-verified address below.
   Front-end gate only: brief JSON is public; a real paywall needs a backend. */
(() => {
const PAY_ADDRESS='0x4E114713DdC00fd36F74ca8771079DC8d32b1145';
const PAY_ADDRESS_SHA256='c73a14a4d42847f82ab6494c83a1c447b88c5c342e67325624d592bc190fae5d';
const USDT_BSC='0x55d398326f99059ff775485246999027b3197955';
const BSC_CHAIN='0x38';
const SUB_INDEX_URL='api/v1/subscribers.json';
const TRANSFER_TOPIC='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const BSC_RPCS=['https://bsc-rpc.publicnode.com','https://bsc-dataseed.binance.org'];
const RPC_RECENT_BLOCKS=5000;
const PRICE_USDT=4.99,PRICE_WEI=499n*10n**16n,LEGACY_WEI=10n**18n,COUPON=Object.freeze({code:'ATLAS3',offUsdt:3,wei:199n*10n**16n});let couponApplied=false;const effUsdt=()=>couponApplied?1.99:4.99,effWei=()=>couponApplied?COUPON.wei:PRICE_WEI,PRICE_CHANGE_AT=Date.parse('2026-12-25T02:55:00+08:00'); /* 改价前 >=1 USDT 历史付款祖父保留 */
const CHAIN_NAMES={'0x38':'BSC（BNB Chain）','0x1':'以太坊 Ethereum','0x89':'Polygon','0xa4b1':'Arbitrum','0x2105':'Base','0xa':'Optimism'};
const $=s=>document.querySelector(s);
const PW_EN=(()=>{try{const v=JSON.parse(localStorage.getItem('atlas-language'));if(v==='en')return true;if(v==='zh')return false}catch{}return !/^zh/i.test(navigator.language||'zh')})();
const T=(zh,en)=>PW_EN?en:zh;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=a=>a?a.slice(0,6)+'…'+a.slice(-4):'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let walletAddr=(localStorage.getItem('bsc-wallet')||'').toLowerCase()||null;
let lastPayment=null; /* fresh verified payment only, for analytics; never whitelist/recovery */
const subKey=()=>walletAddr?('bsc-sub:'+walletAddr):null;
function subState(){try{const k=subKey();return k?JSON.parse(localStorage.getItem(k)||'null'):null}catch(e){return null}}
function subActive(){if(isWhitelisted())return true;const st=subState();return !!(st&&st.expiry&&new Date(st.expiry)>new Date())}


/* Synchronous SHA-256 (ASCII input): wallet in-app browsers may lack
   crypto.subtle, and async verification raced the payment sheet, so a
   whitelisted address could still be prompted to pay. Verify inline. */
function sha256Sync(ascii){
 const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
 let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
 const bytes=[];for(let i=0;i<ascii.length;i++)bytes.push(ascii.charCodeAt(i)&0xff);
 const bitLen=bytes.length*8;bytes.push(0x80);
 while(bytes.length%64!==56)bytes.push(0);
 for(let i=7;i>=0;i--)bytes.push(Math.floor(bitLen/Math.pow(2,i*8))&0xff);
 const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
 for(let b=0;b<bytes.length;b+=64){
  const w=new Array(64);
  for(let i=0;i<16;i++)w[i]=(bytes[b+i*4]<<24)|(bytes[b+i*4+1]<<16)|(bytes[b+i*4+2]<<8)|bytes[b+i*4+3];
  for(let i=16;i<64;i++){const s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3),s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)|0}
  let[a,bb,c,d,e,f,g,h]=H;
  for(let i=0;i<64;i++){
   const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+K[i]+w[i])|0;
   const S0=rotr(a,2)^rotr(a,13)^rotr(a,22),maj=(a&bb)^(a&c)^(bb&c),t2=(S0+maj)|0;
   h=g;g=f;f=e;e=(d+t1)|0;d=c;c=bb;bb=a;a=(t1+t2)|0;
  }
  H=H.map((v,i)=>(v+[a,bb,c,d,e,f,g,h][i])|0);
 }
 return H.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
}

/* 白名单：免付费访问，与 BSC 页同一份名单 + 同一指纹防篡改 */
const WHITELIST=Object.freeze([
 '0xEECb44e70e8Db5BEF787de1b1Bf33afb84C1796b',
 '0x4E114713DdC00fd36F74ca8771079DC8d32b1145',
 '0x83A3C7309c7A8d2D39A9a038EcF393200A8674B0',
 '0x46b96C583F2a1c06F13b418c3F2b1FDE81A4Ba21'
]);
const WHITELIST_SHA256='7550ce264bc4e8f277cbd5f3074416947fae0e2b5ba34024cf600da8e7db1829';
let whitelistVerified=false;
function verifyWhitelist(){
 try{
  if(WHITELIST.some(a=>!/^0x[0-9a-fA-F]{40}$/.test(a)))return whitelistVerified=false;
  const norm=WHITELIST.map(a=>a.toLowerCase()).sort().join(',');
  whitelistVerified=sha256Sync(norm)===WHITELIST_SHA256;
 }catch(e){whitelistVerified=false}
 return whitelistVerified;
}
const isWhitelisted=()=>whitelistVerified&&!!walletAddr&&WHITELIST.some(a=>a.toLowerCase()===walletAddr.toLowerCase());
verifyWhitelist();

async function verifyPayAddress(){
 try{
  return sha256Sync(PAY_ADDRESS.toLowerCase())===PAY_ADDRESS_SHA256;
 }catch(e){return false}
}
function addOneYear(date){
 const d=new Date(date.getTime());
 const m=d.getUTCMonth();
 d.setUTCFullYear(d.getUTCFullYear()+1);
 if(d.getUTCMonth()!==m)d.setUTCDate(0);
 return d;
}
async function bscRpc(method,params){
 if(window.ethereum&&flow.chainId===BSC_CHAIN){
  try{return await window.ethereum.request({method,params})}catch(e){}
 }
 let lastErr=null;
 for(const url of BSC_RPCS){
  try{
   const resp=await fetch(url,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
   });
   if(!resp.ok)throw new Error('HTTP '+resp.status);
   const data=await resp.json();
   if(!data||data.error)throw new Error((data&&data.error&&data.error.message)||'RPC error');
   return data.result;
  }catch(e){lastErr=e}
 }
 throw lastErr||new Error('BSC RPC unavailable');
}
let subIndexPromise=null;
function loadSubIndex(){
 if(!subIndexPromise){
  subIndexPromise=(async()=>{
   try{
    const resp=await fetch(SUB_INDEX_URL,{cache:'no-cache'});
    if(!resp.ok)return null;
    const data=await resp.json();
    return (data&&typeof data.subscribers==='object'&&data.subscribers)||null;
   }catch(e){return null}
  })();
 }
 return subIndexPromise;
}
function verifyReceipt(receipt){
 if(!receipt||receipt.status!=='0x1')return false;
 if((receipt.to||'').toLowerCase()!==USDT_BSC)return false;
 const pad=a=>'0x'+a.toLowerCase().replace('0x','').padStart(64,'0');
 return (receipt.logs||[]).some(l=>(l.address||'').toLowerCase()===USDT_BSC
  &&l.topics&&l.topics[0]===TRANSFER_TOPIC
  &&(l.topics[1]||'').toLowerCase()===pad(walletAddr)
  &&(l.topics[2]||'').toLowerCase()===pad(PAY_ADDRESS)
  &&BigInt(l.data)>=effWei());
}
function verifyHistoricalReceipt(receipt,paidAtMs){
 if(!receipt||receipt.status!=='0x1')return{ok:false,reason:'not_pay_tx'};
 if((receipt.to||'').toLowerCase()!==USDT_BSC)return{ok:false,reason:'not_pay_tx'};
 const pad=a=>'0x'+a.toLowerCase().replace('0x','').padStart(64,'0');
 const toPay=(receipt.logs||[]).filter(l=>(l.address||'').toLowerCase()===USDT_BSC
  &&l.topics&&l.topics[0]===TRANSFER_TOPIC
  &&(l.topics[2]||'').toLowerCase()===pad(PAY_ADDRESS));
 if(!toPay.length)return{ok:false,reason:'not_pay_tx'};
 const fromMe=toPay.filter(l=>(l.topics[1]||'').toLowerCase()===pad(walletAddr));
 if(!fromMe.length)return{ok:false,reason:'wrong_wallet'};
 const eligible=fromMe.find(l=>{
  const amt=BigInt(l.data);
  return amt>=COUPON.wei||(amt>=LEGACY_WEI&&paidAtMs<PRICE_CHANGE_AT);
 });
 if(!eligible)return{ok:false,reason:'insufficient'};
 const paidAt=new Date(paidAtMs);
 const expiry=addOneYear(paidAt);
 if(expiry<=new Date())return{ok:false,reason:'expired',expiry};
 return{ok:true,amountUsdt:Number(BigInt(eligible.data))/1e18,paidAt,expiry};
}
let chainCheckFor=null;
async function checkOnChainPayment(){
 if(!walletAddr||subActive()||chainCheckFor===walletAddr)return;
 chainCheckFor=walletAddr;
 const checkingFor=walletAddr;
 try{
  const subs=await loadSubIndex();
  if(walletAddr!==checkingFor||subActive())return;
  if(subs){
   const hash=sha256Sync(walletAddr.toLowerCase());
   const rec=subs[hash];
   if(rec&&rec.expiry&&new Date(rec.expiry)>new Date()){
    localStorage.setItem(subKey(),JSON.stringify({plan:'annual',expiry:rec.expiry,paidAt:rec.paidAt||null,verifiedOnChain:true,source:'index'}));
    applyGate();renderSheet();return;
   }
  }
 }catch(e){}
 try{
  if(walletAddr!==checkingFor||subActive())return;
  const pad=a=>'0x'+a.toLowerCase().replace('0x','').padStart(64,'0');
  const latestHex=await bscRpc('eth_blockNumber',[]);
  const latest=parseInt(latestHex,16);
  const logs=await bscRpc('eth_getLogs',[{
   address:USDT_BSC,fromBlock:'0x'+Math.max(0,latest-RPC_RECENT_BLOCKS).toString(16),toBlock:'latest',
   topics:[TRANSFER_TOPIC,pad(walletAddr),pad(PAY_ADDRESS)]}]);
  let hit=null,paidAt=null;
  for(const l of (logs||[]).filter(x=>BigInt(x.data)>=LEGACY_WEI).reverse()){
   const blk=await bscRpc('eth_getBlockByNumber',[l.blockNumber,false]);
   if(!blk||!blk.timestamp)continue;
   const at=new Date(parseInt(blk.timestamp,16)*1000);
   if(BigInt(l.data)>=COUPON.wei||at.getTime()<PRICE_CHANGE_AT){hit=l;paidAt=at;break} /* 历史 1 USDT 祖父保留 */
  }
  if(!hit||walletAddr!==checkingFor)return;
  const expiry=addOneYear(paidAt);
  if(expiry>new Date()){
   localStorage.setItem(subKey(),JSON.stringify({plan:'annual',priceUsdt:Number(BigInt(hit.data))/1e18,txHash:hit.transactionHash,paidAt:paidAt.toISOString(),expiry:expiry.toISOString(),verifiedOnChain:true,source:'rpc'}));
   applyGate();renderSheet();
  }
 }catch(e){}
}

/* ---- gate over #report ---- */
let wrap=null,prompt=null;
function ensureWrap(){
 const report=$('#report');if(!report)return null;
 if(wrap&&wrap.contains(report))return wrap;
 wrap=document.createElement('div');wrap.className='pw-wrap';wrap.id='pwWrap';
 report.parentNode.insertBefore(wrap,report);wrap.appendChild(report);
 prompt=document.createElement('div');prompt.className='pw-prompt';prompt.id='pwPrompt';prompt.hidden=true;
 prompt.innerHTML='<h3>'+T('订阅后查看完整简报','Subscribe to read the full brief')+'</h3>'
  +'<ul class="pw-values">'
  +'<li>'+T('每日四期简报全文：早报、午报、晚报、夜报','Four editions daily: morning, midday, evening, night')+'</li>'
  +'<li>'+T('全部栏目：全球股票、加密货币、美元与美债、黄金能源、美联储利率、宏观日历','All sections: global equities, crypto, dollar & Treasuries, gold & energy, Fed rates, macro calendar')+'</li>'
  +'<li>'+T('全球市场联动解读','Cross-market linkage read')+'</li>'
  +'<li>'+T('BSC 链上行情（即将上线）','BSC on-chain markets (coming soon)')+'</li>'
  +'</ul>'
  +'<div class="pw-price">'+T('首发价','Launch price')+' 4.99 <small>USDT / '+T('年','year')+'</small></div>'
  +'<button type="button" id="pwOpenBtn">'+T('订阅','Subscribe')+' · 4.99 USDT/'+T('年','year')+'</button>'
  +'<button type="button" class="pw-alt" id="pwConnectBtn">'+T('已订阅？连接钱包解锁','Already subscribed? Connect wallet')+'</button>'
  +'<p class="pw-note">'+T('老用户续费保价 · 支付前请核对 BSC 网络与金额','Renewal price locked for existing users · Check BSC network and amount before paying')+'</p>';
 wrap.after(prompt);
 $('#pwOpenBtn').onclick=()=>openSheet();
 $('#pwConnectBtn').onclick=()=>openSheet();
 return wrap;
}
function applyGate(){
 const report=$('#report');if(!report||report.hidden||!report.children.length)return;
 ensureWrap();if(!wrap)return;
 const unlocked=!!walletAddr&&subActive();
 wrap.classList.toggle('pw-locked',!unlocked);
 if(prompt)prompt.hidden=unlocked;
 if(walletAddr&&!unlocked)checkOnChainPayment();
}

/* ---- payment sheet ---- */
const flow={phase:'idle',chainId:null,balance:null,busy:false,error:'',txHash:null};
const PW_DICT={'订阅 ATLAS':'Subscribe to ATLAS','解锁全球简报全文，BSC 链上行情即将上线':'Unlock the full global brief. BSC on-chain markets coming soon.','首发价 · 一年 · BSC 网络':'Launch price · 1 year · BSC','应用':'Apply','钱包':'Wallet','未连接':'Not connected','待连接':'Not connected','网络':'Network','待检测':'Pending','收款地址':'Pay to','复制':'Copy','USDT 余额':'USDT balance','连接钱包':'Connect wallet','BSC 网络':'BSC network','支付 4.99 USDT':'Pay 4.99 USDT','链上确认':'On-chain confirmation','暂不订阅':'Not now','换设备或清缓存了？用交易哈希恢复订阅':'New device or cleared cache? Restore with tx hash','验证恢复':'Verify & restore','支付成功 · 已开通':'Payment successful · Active','年度订阅已生效':'Annual subscription active','查看行情简报':'Read the brief','已连接':'Connected','连接后检测':'After connecting','✓ 正确网络':'✓ Correct network','需切换到 BSC':'Switch to BSC','检测中':'Checking','连接后显示':'After connecting','读取中…':'Loading…','已复制':'Copied','复制失败':'Copy failed','白名单 · 免费访问':'Whitelist · Free access','已开通':'Active','链上确认中…':'Confirming on-chain…','等待钱包确认…':'Waiting for wallet…','切换网络中…':'Switching network…','连接钱包中…':'Connecting…','安装 / 打开小狐狸钱包':'Install / open MetaMask','切换到 BSC 网络':'Switch to BSC'};
function translatePw(root){if(!PW_EN||!root)return;const walk=n=>{if(n.nodeType===3){const k=n.data.trim();if(PW_DICT[k])n.data=n.data.replace(k,PW_DICT[k]);
 n.data=n.data.replace(/请核对后再在钱包确认 · USDT 合约/,'Verify before confirming in wallet · USDT contract')
 .replace(/连接时的签名只证明地址归属，不授权转账、不花 Gas；点「支付」后才会在钱包里发起一笔真实的 4.99 USDT 转账，不可逆。本页不会索取私钥或助记词。订阅为行情信息服务，不构成投资建议。首发价：老用户续费保价，后续涨价不影响已开通用户续费。/,'The connection signature only proves address ownership; it does not authorize transfers or spend gas. Tapping Pay starts a real, irreversible 4.99 USDT transfer in your wallet. This page never asks for private keys or seed phrases. Market information service, not investment advice. Renewal price is locked for existing users.')
 .replace(/优惠码（选填）/,'Coupon (optional)').replace(/粘贴 BSC 付款交易哈希 0x…/,'Paste BSC payment tx hash 0x…');return}
 if(n.nodeType===1){for(const a of ['placeholder','aria-label']){const v=n.getAttribute(a);if(v&&PW_DICT[v])n.setAttribute(a,PW_DICT[v]);if(v==='优惠码（选填）')n.setAttribute(a,'Coupon (optional)');if(v&&v.startsWith('粘贴 BSC'))n.setAttribute(a,'Paste BSC payment tx hash 0x…')}}
 n.childNodes.forEach(walk)};walk(root)}
function buildSheet(){
 if($('#pwSheet'))return;
 const mask=document.createElement('div');mask.className='pw-mask';mask.id='pwMask';
 const sheet=document.createElement('div');sheet.className='pw-sheet';sheet.id='pwSheet';
 sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-label','订阅支付');
 sheet.innerHTML=`
 <div class="pw-grab" id="pwGrab"></div>
 <div id="pwMain">
  <div class="pw-head"><div style="flex:1"><h3>订阅 ATLAS</h3><div class="pw-sub">解锁全球简报全文，BSC 链上行情即将上线</div></div>
  <button class="pw-close" id="pwClose" type="button" aria-label="关闭">✕</button></div>
  <div class="pw-amount"><b id="pwAmtV">4.99</b><span>USDT</span><span class="per">首发价 · 一年 · BSC 网络</span></div>
  <div class="pw-coupon"><input id="pwCouponInput" type="text" placeholder="优惠码（选填）" autocomplete="off" autocapitalize="characters"><button id="pwCouponApply" type="button">应用</button></div>
  <p class="pw-coupon-msg" id="pwCouponMsg"></p>
  <div class="pw-rows">
   <div class="pw-row"><span class="k">钱包</span><span class="v" id="pwWalletV">未连接</span><span class="tag" id="pwWalletTag">待连接</span></div>
   <div class="pw-row"><span class="k">网络</span><span class="v" id="pwChainV">BSC（BNB Chain）</span><span class="tag" id="pwChainTag">待检测</span></div>
   <div class="pw-row"><span class="k">收款地址</span><span class="v"><span id="pwAddrV"></span><small>请核对后再在钱包确认 · USDT 合约 0x55d3…7955</small></span><button class="mini" id="pwCopyAddr" type="button">复制</button></div>
   <div class="pw-row"><span class="k">USDT 余额</span><span class="v" id="pwBalV">—</span></div>
  </div>
  <div class="pw-steps" id="pwSteps">
   <div class="st">连接钱包</div><div class="st">BSC 网络</div><div class="st">支付 4.99 USDT</div><div class="st">链上确认</div>
  </div>
  <div class="pw-status" id="pwStatus" role="status" aria-live="polite"></div>
  <button class="pw-main" id="pwMainBtn" type="button">连接钱包</button>
  <button class="pw-cancel" id="pwCancelBtn" type="button">暂不订阅</button>
  <details class="pw-recover" id="pwRecover">
   <summary>换设备或清缓存了？用交易哈希恢复订阅</summary>
   <div class="pw-recover-body">
    <div class="pw-coupon"><input id="pwTxInput" type="text" placeholder="粘贴 BSC 付款交易哈希 0x…" autocomplete="off" spellcheck="false"><button id="pwTxBtn" type="button">验证恢复</button></div>
    <p class="pw-coupon-msg" id="pwTxMsg"></p>
   </div>
  </details>
  <p class="pw-note">连接时的签名只证明地址归属，不授权转账、不花 Gas；点「支付」后才会在钱包里发起一笔真实的 4.99 USDT 转账，不可逆。本页不会索取私钥或助记词。订阅为行情信息服务，不构成投资建议。首发价：老用户续费保价，后续涨价不影响已开通用户续费。</p>
 </div>
 <div class="pw-success" id="pwSuccess">
  <svg class="pw-check" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="40"/><path d="M27 43.5 38 54 58 31"/></svg>
  <h3>支付成功 · 已开通</h3><p id="pwSuccessInfo">年度订阅已生效</p>
  <div class="btns">
   <button class="b1" id="pwGoBrief" type="button">查看行情简报</button>
  </div>
 </div>`;
 document.body.append(mask,sheet);translatePw(sheet);
 $('#pwClose').onclick=closeSheet;$('#pwCancelBtn').onclick=closeSheet;mask.onclick=closeSheet;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheet.classList.contains('show'))closeSheet()});
 $('#pwMainBtn').onclick=mainAction;
 $('#pwCouponApply').onclick=()=>{
  const v=($('#pwCouponInput').value||'').trim().toUpperCase(),msg=$('#pwCouponMsg');
  if(v===COUPON.code){couponApplied=true;msg.className='pw-coupon-msg ok';
   msg.textContent='优惠码已应用：原价 4.99 − 优惠 3 = 1.99 USDT/年。老用户续费保价。';}
  else{couponApplied=false;msg.className='pw-coupon-msg err';msg.textContent='优惠码无效，请检查后重试（未应用优惠）。';}
  renderSheet();};
 $('#pwTxBtn').onclick=recoverByTxHash;
 $('#pwCopyAddr').onclick=async e=>{try{await navigator.clipboard.writeText(PAY_ADDRESS);e.target.textContent='已复制'}catch(err){e.target.textContent='复制失败'}};
 $('#pwGoBrief').onclick=()=>{closeSheet();applyGate();const r=$('#report');if(r)r.scrollIntoView({behavior:'smooth',block:'start'})};
 let y0=null,dy=0;const grab=$('#pwGrab');
 const start=e=>{y0=(e.touches?e.touches[0].clientY:e.clientY);dy=0;sheet.style.transition='none'};
 const move=e=>{if(y0==null)return;dy=Math.max(0,(e.touches?e.touches[0].clientY:e.clientY)-y0);sheet.style.transform='translateY('+dy+'px)'};
 const end=()=>{if(y0==null)return;sheet.style.transition='';sheet.style.transform='';if(dy>90)closeSheet();y0=null};
 grab.addEventListener('touchstart',start,{passive:true});grab.addEventListener('touchmove',move,{passive:true});grab.addEventListener('touchend',end);
 grab.addEventListener('pointerdown',start);addEventListener('pointermove',move);addEventListener('pointerup',end);
}
function stepState(){
 if(isWhitelisted())return{step:4,btn:'白名单 · 免费访问',action:'none'};
 if(flow.phase==='success')return{step:4,btn:'已开通',action:'none'};
 if(flow.phase==='confirming')return{step:3,btn:'链上确认中…',action:'busy'};
 if(flow.phase==='paying')return{step:2,btn:'等待钱包确认…',action:'busy'};
 if(flow.phase==='switching')return{step:1,btn:'切换网络中…',action:'busy'};
 if(flow.phase==='connecting')return{step:0,btn:'连接钱包中…',action:'busy'};
 if(!window.ethereum)return{step:0,btn:'安装 / 打开小狐狸钱包',action:'install'};
 if(!walletAddr)return{step:0,btn:'连接钱包',action:'connect'};
 if(flow.chainId&&flow.chainId!==BSC_CHAIN)return{step:1,btn:'切换到 BSC 网络',action:'switch'};
 if(flow.balance!=null&&flow.balance<effUsdt())return{step:2,btn:'USDT 余额不足（需 '+effUsdt()+' USDT）',action:'insufficient'};
 return{step:2,btn:'支付 '+effUsdt()+' USDT 开通一年',action:'pay'};
}
function renderSheet(){
 const _av=$('#pwAmtV');if(_av)_av.textContent=effUsdt();
 if(!$('#pwSheet'))return;
 const st=stepState();
 $('#pwAddrV').textContent=PAY_ADDRESS;
 const wt=$('#pwWalletTag');
 if(walletAddr){$('#pwWalletV').textContent=short(walletAddr);wt.textContent='已连接';wt.className='tag ok'}
 else{$('#pwWalletV').textContent=window.ethereum?'未连接':'未检测到钱包';wt.textContent='待连接';wt.className='tag warn'}
 const ct=$('#pwChainTag');
 if(!walletAddr){$('#pwChainV').textContent='BSC（BNB Chain）';ct.textContent='连接后检测';ct.className='tag'}
 else if(flow.chainId===BSC_CHAIN){$('#pwChainV').textContent='BSC（BNB Chain）';ct.textContent='✓ 正确网络';ct.className='tag ok'}
 else if(flow.chainId){$('#pwChainV').textContent='当前：'+(CHAIN_NAMES[flow.chainId]||('链 ID '+parseInt(flow.chainId,16)));ct.textContent='需切换到 BSC';ct.className='tag warn'}
 else{$('#pwChainV').textContent='BSC（BNB Chain）';ct.textContent='检测中';ct.className='tag'}
 $('#pwBalV').textContent=!walletAddr?'连接后显示':(flow.balance==null?'读取中…':flow.balance.toFixed(2)+' USDT'+(flow.balance<effUsdt()?'（不足 4.99 USDT）':''));
 document.querySelectorAll('#pwSteps .st').forEach((el,i)=>{
  el.classList.toggle('done',i<st.step||flow.phase==='success');
  el.classList.toggle('now',i===st.step&&flow.phase!=='success');
 });
 const status=$('#pwStatus');
 const msgs={
  connecting:'<span class="pw-spin"></span>请在钱包里确认连接并签名（只签名，不扣款）…',
  switching:'<span class="pw-spin"></span>请在钱包里确认切换到 BSC 网络…',
  paying:'<span class="pw-spin"></span>请在钱包里核对：BSC 网络 · '+effUsdt()+' USDT · 收款地址，然后确认。',
  confirming:'<span class="pw-spin"></span>已提交交易，正在等链上确认，不要重复支付…'+(flow.txHash?'<br>交易：'+esc(short(flow.txHash)):''),
 };
 if(flow.error){status.className='pw-status show err';status.textContent=flow.error}
 else if(msgs[flow.phase]){status.className='pw-status show';status.innerHTML=msgs[flow.phase]}
 else if(st.action==='insufficient'){status.className='pw-status show err';status.textContent='当前钱包 BSC 上的 USDT 不足 4.99，请先充值或换一个钱包，再重试。'}
 else if(st.action==='switch'){status.className='pw-status show';status.textContent='当前不在 BSC 网络。点下方按钮切换，切换本身不花 Gas。'}
 else if(st.action==='install'){status.className='pw-status show';status.textContent='当前浏览器没有小狐狸钱包。安装扩展后刷新，或在手机小狐狸内置浏览器打开本页。'}
 else{status.className='pw-status';status.textContent=''}
 const btn=$('#pwMainBtn');
 btn.innerHTML=(flow.busy?'<span class="pw-spin"></span>':'')+esc(st.btn);
 btn.disabled=flow.busy||st.action==='insufficient'||st.action==='none';
 btn.dataset.action=st.action;
 const success=flow.phase==='success'||isWhitelisted();
 $('#pwMain').style.display=success?'none':'';
 $('#pwSuccess').classList.toggle('show',success);
 translatePw($('#pwSheet'));
 if(success){
  const exp=subState()?.expiry;
  $('#pwSuccessInfo').innerHTML=isWhitelisted()?'白名单地址 · 免费访问，无需付费。<br>全球简报全文已解锁，BSC 链上行情即将上线。':'年度订阅已生效'+(exp?('，到期 '+esc(new Date(exp).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}))):'')+'<br>全球简报全文已解锁，BSC 链上行情即将上线。';
 }
}
async function recoverByTxHash(){
 const msg=$('#pwTxMsg'),btn=$('#pwTxBtn'),input=$('#pwTxInput');
 if(!msg||!btn||!input)return;
 if(!walletAddr){msg.className='pw-coupon-msg err';msg.textContent='请先点击上方「连接钱包」，连接付款时使用的钱包地址后再验证。';return}
 const tx=(input.value||'').trim();
 if(!/^0x[0-9a-fA-F]{64}$/.test(tx)){msg.className='pw-coupon-msg err';msg.textContent='交易哈希格式不正确，请输入 0x 开头的 66 位 BSC 交易哈希。';return}
 btn.disabled=true;msg.className='pw-coupon-msg';msg.textContent='正在 BSC 链上验证该笔交易…';
 try{
  const receipt=await bscRpc('eth_getTransactionReceipt',[tx]);
  if(!receipt||!receipt.blockNumber){msg.className='pw-coupon-msg err';msg.textContent='未在 BSC 链上查到该交易，请确认哈希无误且已上链确认。';return}
  const blk=await bscRpc('eth_getBlockByNumber',[receipt.blockNumber,false]);
  if(!blk||!blk.timestamp){msg.className='pw-coupon-msg err';msg.textContent='暂时无法读取该交易所在区块时间，请稍后重试。';return}
  const paidAtMs=parseInt(blk.timestamp,16)*1000;
  const res=verifyHistoricalReceipt(receipt,paidAtMs);
  if(!res.ok){
   const errs={
    wrong_wallet:'该笔交易的付款地址与当前已连接钱包不一致，请切换回付款钱包后再试。',
    insufficient:'该笔交易的 USDT 转账金额未达到订阅要求，无法恢复。',
    expired:'该笔付款已于 '+(res.expiry?new Date(res.expiry).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}):'')+' 到期，请重新订阅。',
    not_pay_tx:'该交易不是向 ATLAS 收款地址支付 BSC USDT 的成功交易，请检查哈希。'
   };
   msg.className='pw-coupon-msg err';msg.textContent=errs[res.reason]||'交易核验未通过，请确认后重试。';return;
  }
  localStorage.setItem(subKey(),JSON.stringify({plan:'annual',priceUsdt:res.amountUsdt,txHash:tx,paidAt:res.paidAt.toISOString(),expiry:res.expiry.toISOString(),verifiedOnChain:true,source:'txhash'}));
  msg.className='pw-coupon-msg ok';msg.textContent='验证通过，年度订阅已恢复。';
  flow.phase='success';applyGate();renderSheet();
 }catch(e){
  msg.className='pw-coupon-msg err';msg.textContent='BSC 链上查询失败，请检查网络或稍后重试。';
 }finally{btn.disabled=false}
}
async function refresh(){
 if(window.ethereum){try{flow.chainId=(await window.ethereum.request({method:'eth_chainId'})).toLowerCase()}catch(e){flow.chainId=null}}
 flow.balance=null;
 if(window.ethereum&&walletAddr&&flow.chainId===BSC_CHAIN){
  try{
   const data='0x70a08231'+walletAddr.replace('0x','').padStart(64,'0');
   const r=await window.ethereum.request({method:'eth_call',params:[{to:USDT_BSC,data},'latest']});
   flow.balance=Number(BigInt(r))/1e18;
  }catch(e){}
 }
 renderSheet();
}
function openSheet(){
 buildSheet();verifyWhitelist();
 if(walletAddr&&subActive()&&flow.phase!=='success')flow.phase='success';
 flow.error='';
 $('#pwMask').classList.add('show');$('#pwSheet').classList.add('show');
 document.body.style.overflow='hidden';
 renderSheet();refresh();
 verifyPayAddress().then(ok=>{if(!ok){flow.error='⚠️ 收款地址校验失败，已阻止支付。请勿付款，并联系站点管理员。';renderSheet()}});
}
function closeSheet(){
 const sheet=$('#pwSheet');if(!sheet)return;
 $('#pwMask').classList.remove('show');sheet.classList.remove('show');
 document.body.style.overflow='';
 if(flow.phase==='success')flow.phase='idle';
 applyGate();
}
function errText(e,fallback){
 const code=e&&e.code,msg=String(e&&e.message||'');
 if(code===4001||/reject|denied|cancel/i.test(msg))return'已取消，未扣款。想开通时再点下方按钮即可。';
 if(/insufficient/i.test(msg))return'余额不足：需要 4.99 USDT + 少量 BNB 作 Gas。请充值后重试。';
 if(code===4902)return'钱包里还没有 BSC 网络，请在钱包手动添加 BNB Chain 后重试。';
 return fallback+'（'+msg.slice(0,80)+'）';
}
async function mainAction(){
 verifyWhitelist();
 if(isWhitelisted()){flow.phase='success';applyGate();renderSheet();return}
 const action=$('#pwMainBtn').dataset.action;
 if(flow.busy)return;
 flow.error='';
 if(action==='install'){location.href='https://metamask.app.link/dapp/'+location.host+location.pathname;return}
 flow.busy=true;
 try{
  if(action==='connect'){
   flow.phase='connecting';renderSheet();
   const accounts=await window.ethereum.request({method:'eth_requestAccounts'});
   const addr=(accounts&&accounts[0]||'').toLowerCase();if(!addr)throw new Error('no account');
   const msg='ATLAS · 登录签名\n\n地址：'+addr+'\n时间：'+new Date().toISOString()+'\n\n只签名登录，不授权转账、不花 Gas。';
   await window.ethereum.request({method:'personal_sign',params:[msg,addr]});
   walletAddr=addr;localStorage.setItem('bsc-wallet',addr);verifyWhitelist();
   flow.phase='idle';await refresh();applyGate();
   if(!subActive())checkOnChainPayment();
   if(subActive())flow.phase='success';
  }else if(action==='switch'){
   flow.phase='switching';renderSheet();
   try{await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:BSC_CHAIN}]})}
   catch(e){
    if(e&&e.code===4902){
     await window.ethereum.request({method:'wallet_addEthereumChain',params:[{chainId:BSC_CHAIN,chainName:'BNB Smart Chain',
      nativeCurrency:{name:'BNB',symbol:'BNB',decimals:18},rpcUrls:['https://bsc-dataseed.binance.org'],
      blockExplorerUrls:['https://bscscan.com']}]});
    }else throw e;
   }
   flow.phase='idle';await refresh();
  }else if(action==='pay'){
   if(!(await verifyPayAddress())){flow.error='⚠️ 收款地址校验失败，已阻止支付。请勿付款。';flow.phase='idle';renderSheet();return}
   await refresh();
   if(flow.chainId!==BSC_CHAIN){flow.phase='idle';flow.error='网络已变化，请先切换到 BSC 再支付。';renderSheet();return}
   const data='0xa9059cbb'+PAY_ADDRESS.toLowerCase().replace('0x','').padStart(64,'0')+effWei().toString(16).padStart(64,'0');
   flow.phase='paying';renderSheet();
   const hash=await window.ethereum.request({method:'eth_sendTransaction',params:[{from:walletAddr,to:USDT_BSC,data}]});
   flow.txHash=hash;flow.phase='confirming';renderSheet();
   let receipt=null;
   for(let i=0;i<45&&!receipt;i++){
    receipt=await window.ethereum.request({method:'eth_getTransactionReceipt',params:[hash]}).catch(()=>null);
    if(!receipt)await sleep(2000);
   }
   if(verifyReceipt(receipt)){
    /* Analytics payload: amount + coupon + truncated SHA-256 of the payer
       address (first 16 hex chars). Raw address / tx hash never leave here. */
    lastPayment={amountUsdt:effUsdt(),couponUsed:couponApplied?1:0,
     payerHash:walletAddr?sha256Sync(walletAddr.toLowerCase()).slice(0,16):null,at:Date.now()};
    const expiry=new Date();expiry.setFullYear(expiry.getFullYear()+1);
    localStorage.setItem(subKey(),JSON.stringify({plan:'annual',priceUsdt:effUsdt(),coupon:couponApplied?COUPON.code:null,txHash:hash,expiry:expiry.toISOString(),verifiedOnChain:true}));
    flow.phase='success';applyGate();renderSheet();
   }else if(receipt){
    flow.phase='idle';flow.error='交易已上链但核验未通过（金额/收款方不符），未开通。如已扣款请保留交易哈希联系管理员。';
   }else{
    flow.phase='idle';flow.error='确认超时。不要重复支付：稍后重新打开本弹层，页面会自动查链上付款并解锁。';
    chainCheckFor=null;checkOnChainPayment();
   }
  }
 }catch(e){
  flow.phase='idle';
  flow.error=errText(e,action==='connect'?'连接失败，请重试':action==='switch'?'切换网络失败，请重试':'支付失败，未开通，请重试');
 }finally{flow.busy=false;renderSheet()}
}
if(window.ethereum&&window.ethereum.on){
 window.ethereum.on('accountsChanged',accs=>{
  walletAddr=(accs&&accs[0]||'').toLowerCase()||null;
  if(walletAddr)localStorage.setItem('bsc-wallet',walletAddr);else localStorage.removeItem('bsc-wallet');
  chainCheckFor=null;verifyWhitelist();applyGate();refresh();
 });
 window.ethereum.on('chainChanged',()=>refresh());
}
/* watch brief rendering (initial load, archive switch, embedded open) */
const report=$('#report');
if(report){
 new MutationObserver(()=>applyGate()).observe(report,{childList:true,attributes:true,attributeFilter:['hidden']});
 applyGate();
}
/* Direct visit: silently detect already-connected account, unlock whitelist/subscribers */
(async()=>{try{
 if(!window.ethereum)return;
 const accs=await window.ethereum.request({method:'eth_accounts'});
 const a=(accs&&accs[0]||'').toLowerCase()||null;
 if(a&&a!==walletAddr){walletAddr=a;localStorage.setItem('bsc-wallet',a)}
 verifyWhitelist();applyGate();
}catch(e){}})();
window.ATLAS_PAYWALL={open:openSheet,applyGate,subActive:()=>!!walletAddr&&subActive(),
 /* Consume-once fresh-payment payload for analytics (hash only, no address). */
 paymentEvent:()=>{const p=lastPayment;lastPayment=null;return p}};
})();
