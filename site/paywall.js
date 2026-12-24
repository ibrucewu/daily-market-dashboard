'use strict';
/* ATLAS global brief paywall. Subscription state shared with /bsc/ page:
   localStorage bsc-wallet + bsc-sub:<address> (same origin).
   Payment: 1 USDT/year on BSC to the frozen, hash-verified address below.
   Front-end gate only: brief JSON is public; a real paywall needs a backend. */
(() => {
const PAY_ADDRESS='0x4E114713DdC00fd36F74ca8771079DC8d32b1145';
const PAY_ADDRESS_SHA256='c73a14a4d42847f82ab6494c83a1c447b88c5c342e67325624d592bc190fae5d';
const USDT_BSC='0x55d398326f99059ff775485246999027b3197955';
const BSC_CHAIN='0x38';
const CHAIN_NAMES={'0x38':'BSC（BNB Chain）','0x1':'以太坊 Ethereum','0x89':'Polygon','0xa4b1':'Arbitrum','0x2105':'Base','0xa':'Optimism'};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=a=>a?a.slice(0,6)+'…'+a.slice(-4):'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let walletAddr=(localStorage.getItem('bsc-wallet')||'').toLowerCase()||null;
const subKey=()=>walletAddr?('bsc-sub:'+walletAddr):null;
function subState(){try{const k=subKey();return k?JSON.parse(localStorage.getItem(k)||'null'):null}catch(e){return null}}
function subActive(){if(isWhitelisted())return true;const st=subState();return !!(st&&st.expiry&&new Date(st.expiry)>new Date())}

/* 白名单：免付费访问，与 BSC 页同一份名单 + 同一指纹防篡改 */
const WHITELIST=Object.freeze([
 '0xEECb44e70e8Db5BEF787de1b1Bf33afb84C1796b',
 '0x4E114713DdC00fd36F74ca8771079DC8d32b1145',
 '0x83A3C7309c7A8d2D39A9a038EcF393200A8674B0'
]);
const WHITELIST_SHA256='349b9276dc8872c9d9b958237e9bb0c90830f3322c860bf3faeec13903ca4c47';
let whitelistVerified=false;
async function verifyWhitelist(){
 try{
  if(WHITELIST.some(a=>!/^0x[0-9a-fA-F]{40}$/.test(a)))return whitelistVerified=false;
  const norm=WHITELIST.map(a=>a.toLowerCase()).sort().join(',');
  const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(norm));
  whitelistVerified=[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('')===WHITELIST_SHA256;
 }catch(e){whitelistVerified=false}
 if(whitelistVerified)applyGate();
 return whitelistVerified;
}
const isWhitelisted=()=>whitelistVerified&&!!walletAddr&&WHITELIST.some(a=>a.toLowerCase()===walletAddr.toLowerCase());
verifyWhitelist();

async function verifyPayAddress(){
 try{
  const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(PAY_ADDRESS.toLowerCase()));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('')===PAY_ADDRESS_SHA256;
 }catch(e){return false}
}
function verifyReceipt(receipt){
 if(!receipt||receipt.status!=='0x1')return false;
 if((receipt.to||'').toLowerCase()!==USDT_BSC)return false;
 const topic='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
 const pad=a=>'0x'+a.toLowerCase().replace('0x','').padStart(64,'0');
 return (receipt.logs||[]).some(l=>(l.address||'').toLowerCase()===USDT_BSC
  &&l.topics&&l.topics[0]===topic
  &&(l.topics[1]||'').toLowerCase()===pad(walletAddr)
  &&(l.topics[2]||'').toLowerCase()===pad(PAY_ADDRESS)
  &&BigInt(l.data)>=10n**18n);
}
let chainCheckFor=null;
async function checkOnChainPayment(){
 if(!walletAddr||subActive()||chainCheckFor===walletAddr||!window.ethereum)return;
 chainCheckFor=walletAddr;
 try{
  const topic='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
  const pad=a=>'0x'+a.toLowerCase().replace('0x','').padStart(64,'0');
  const latest=parseInt(await window.ethereum.request({method:'eth_blockNumber'}),16);
  const logs=await window.ethereum.request({method:'eth_getLogs',params:[{
   address:USDT_BSC,fromBlock:'0x'+Math.max(0,latest-1000000).toString(16),toBlock:'latest',
   topics:[topic,pad(walletAddr),pad(PAY_ADDRESS)]}]});
  const hit=(logs||[]).filter(l=>BigInt(l.data)>=10n**18n).pop();
  if(!hit)return;
  const blk=await window.ethereum.request({method:'eth_getBlockByNumber',params:[hit.blockNumber,false]});
  const expiry=new Date(parseInt(blk.timestamp,16)*1000);expiry.setFullYear(expiry.getFullYear()+1);
  if(expiry>new Date()){
   localStorage.setItem(subKey(),JSON.stringify({plan:'annual',priceUsdt:1,txHash:hit.transactionHash,expiry:expiry.toISOString(),verifiedOnChain:true}));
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
 prompt.innerHTML='<h3>订阅后查看完整简报</h3>'
  +'<p>免费预览到这里。开通后解锁全球简报全文、历史期次与 BSC 链上行情。</p>'
  +'<div class="pw-price">1 <small>USDT / 年（BSC 网络）</small></div>'
  +'<button type="button" id="pwOpenBtn">开通订阅 · 1 USDT / 年</button>'
  +'<button type="button" class="pw-alt" id="pwConnectBtn">已订阅？连接钱包解锁</button>';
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
function buildSheet(){
 if($('#pwSheet'))return;
 const mask=document.createElement('div');mask.className='pw-mask';mask.id='pwMask';
 const sheet=document.createElement('div');sheet.className='pw-sheet';sheet.id='pwSheet';
 sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-label','订阅支付');
 sheet.innerHTML=`
 <div class="pw-grab" id="pwGrab"></div>
 <div id="pwMain">
  <div class="pw-head"><div style="flex:1"><h3>订阅 ATLAS</h3><div class="pw-sub">解锁全球简报全文与 BSC 链上行情</div></div>
  <button class="pw-close" id="pwClose" type="button" aria-label="关闭">✕</button></div>
  <div class="pw-amount"><b>1</b><span>USDT</span><span class="per">一年 · BSC 网络</span></div>
  <div class="pw-rows">
   <div class="pw-row"><span class="k">钱包</span><span class="v" id="pwWalletV">未连接</span><span class="tag" id="pwWalletTag">待连接</span></div>
   <div class="pw-row"><span class="k">网络</span><span class="v" id="pwChainV">BSC（BNB Chain）</span><span class="tag" id="pwChainTag">待检测</span></div>
   <div class="pw-row"><span class="k">收款地址</span><span class="v"><span id="pwAddrV"></span><small>请核对后再在钱包确认 · USDT 合约 0x55d3…7955</small></span><button class="mini" id="pwCopyAddr" type="button">复制</button></div>
   <div class="pw-row"><span class="k">USDT 余额</span><span class="v" id="pwBalV">—</span></div>
  </div>
  <div class="pw-steps" id="pwSteps">
   <div class="st">连接钱包</div><div class="st">BSC 网络</div><div class="st">支付 1 USDT</div><div class="st">链上确认</div>
  </div>
  <div class="pw-status" id="pwStatus" role="status" aria-live="polite"></div>
  <button class="pw-main" id="pwMainBtn" type="button">连接钱包</button>
  <button class="pw-cancel" id="pwCancelBtn" type="button">暂不订阅</button>
  <p class="pw-note">连接时的签名只证明地址归属，不授权转账、不花 Gas；点「支付」后才会在钱包里发起一笔真实的 1 USDT 转账，不可逆。本页不会索取私钥或助记词。订阅为行情信息服务，不构成投资建议。</p>
 </div>
 <div class="pw-success" id="pwSuccess">
  <svg class="pw-check" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="40"/><path d="M27 43.5 38 54 58 31"/></svg>
  <h3>支付成功 · 已开通</h3><p id="pwSuccessInfo">年度订阅已生效</p>
  <div class="btns">
   <button class="b1" id="pwGoBrief" type="button">查看行情简报</button>
   <button class="b2" id="pwGoVip" type="button">查看 VIP Pro 行情简报</button>
  </div>
 </div>`;
 document.body.append(mask,sheet);
 $('#pwClose').onclick=closeSheet;$('#pwCancelBtn').onclick=closeSheet;mask.onclick=closeSheet;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheet.classList.contains('show'))closeSheet()});
 $('#pwMainBtn').onclick=mainAction;
 $('#pwCopyAddr').onclick=async e=>{try{await navigator.clipboard.writeText(PAY_ADDRESS);e.target.textContent='已复制'}catch(err){e.target.textContent='复制失败'}};
 $('#pwGoBrief').onclick=()=>{closeSheet();applyGate();const r=$('#report');if(r)r.scrollIntoView({behavior:'smooth',block:'start'})};
 $('#pwGoVip').onclick=()=>{location.href='bsc/#brief'};
 let y0=null,dy=0;const grab=$('#pwGrab');
 const start=e=>{y0=(e.touches?e.touches[0].clientY:e.clientY);dy=0;sheet.style.transition='none'};
 const move=e=>{if(y0==null)return;dy=Math.max(0,(e.touches?e.touches[0].clientY:e.clientY)-y0);sheet.style.transform='translateY('+dy+'px)'};
 const end=()=>{if(y0==null)return;sheet.style.transition='';sheet.style.transform='';if(dy>90)closeSheet();y0=null};
 grab.addEventListener('touchstart',start,{passive:true});grab.addEventListener('touchmove',move,{passive:true});grab.addEventListener('touchend',end);
 grab.addEventListener('pointerdown',start);addEventListener('pointermove',move);addEventListener('pointerup',end);
}
function stepState(){
 if(flow.phase==='success')return{step:4,btn:'已开通',action:'none'};
 if(flow.phase==='confirming')return{step:3,btn:'链上确认中…',action:'busy'};
 if(flow.phase==='paying')return{step:2,btn:'等待钱包确认…',action:'busy'};
 if(flow.phase==='switching')return{step:1,btn:'切换网络中…',action:'busy'};
 if(flow.phase==='connecting')return{step:0,btn:'连接钱包中…',action:'busy'};
 if(!window.ethereum)return{step:0,btn:'安装 / 打开小狐狸钱包',action:'install'};
 if(!walletAddr)return{step:0,btn:'连接钱包',action:'connect'};
 if(flow.chainId&&flow.chainId!==BSC_CHAIN)return{step:1,btn:'切换到 BSC 网络',action:'switch'};
 if(flow.balance!=null&&flow.balance<1)return{step:2,btn:'USDT 余额不足（需 1 USDT）',action:'insufficient'};
 return{step:2,btn:'支付 1 USDT 开通一年',action:'pay'};
}
function renderSheet(){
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
 $('#pwBalV').textContent=!walletAddr?'连接后显示':(flow.balance==null?'读取中…':flow.balance.toFixed(2)+' USDT'+(flow.balance<1?'（不足 1 USDT）':''));
 document.querySelectorAll('#pwSteps .st').forEach((el,i)=>{
  el.classList.toggle('done',i<st.step||flow.phase==='success');
  el.classList.toggle('now',i===st.step&&flow.phase!=='success');
 });
 const status=$('#pwStatus');
 const msgs={
  connecting:'<span class="pw-spin"></span>请在钱包里确认连接并签名（只签名，不扣款）…',
  switching:'<span class="pw-spin"></span>请在钱包里确认切换到 BSC 网络…',
  paying:'<span class="pw-spin"></span>请在钱包里核对：BSC 网络 · 1 USDT · 收款地址，然后确认。',
  confirming:'<span class="pw-spin"></span>已提交交易，正在等链上确认，不要重复支付…'+(flow.txHash?'<br>交易：'+esc(short(flow.txHash)):''),
 };
 if(flow.error){status.className='pw-status show err';status.textContent=flow.error}
 else if(msgs[flow.phase]){status.className='pw-status show';status.innerHTML=msgs[flow.phase]}
 else if(st.action==='insufficient'){status.className='pw-status show err';status.textContent='当前钱包 BSC 上的 USDT 不足 1，请先充值或换一个钱包，再重试。'}
 else if(st.action==='switch'){status.className='pw-status show';status.textContent='当前不在 BSC 网络。点下方按钮切换，切换本身不花 Gas。'}
 else if(st.action==='install'){status.className='pw-status show';status.textContent='当前浏览器没有小狐狸钱包。安装扩展后刷新，或在手机小狐狸内置浏览器打开本页。'}
 else{status.className='pw-status';status.textContent=''}
 const btn=$('#pwMainBtn');
 btn.innerHTML=(flow.busy?'<span class="pw-spin"></span>':'')+esc(st.btn);
 btn.disabled=flow.busy||st.action==='insufficient'||st.action==='none';
 btn.dataset.action=st.action;
 const success=flow.phase==='success';
 $('#pwMain').style.display=success?'none':'';
 $('#pwSuccess').classList.toggle('show',success);
 if(success){
  const exp=subState()?.expiry;
  $('#pwSuccessInfo').innerHTML=isWhitelisted()?'白名单地址 · 免费访问，无需付费。<br>全球简报全文与 BSC 链上行情已解锁。':'年度订阅已生效'+(exp?('，到期 '+esc(new Date(exp).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}))):'')+'<br>全球简报全文与 BSC 链上行情已解锁。';
 }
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
 buildSheet();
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
 if(/insufficient/i.test(msg))return'余额不足：需要 1 USDT + 少量 BNB 作 Gas。请充值后重试。';
 if(code===4902)return'钱包里还没有 BSC 网络，请在钱包手动添加 BNB Chain 后重试。';
 return fallback+'（'+msg.slice(0,80)+'）';
}
async function mainAction(){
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
   walletAddr=addr;localStorage.setItem('bsc-wallet',addr);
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
   const data='0xa9059cbb'+PAY_ADDRESS.toLowerCase().replace('0x','').padStart(64,'0')+(10n**18n).toString(16).padStart(64,'0');
   flow.phase='paying';renderSheet();
   const hash=await window.ethereum.request({method:'eth_sendTransaction',params:[{from:walletAddr,to:USDT_BSC,data}]});
   flow.txHash=hash;flow.phase='confirming';renderSheet();
   let receipt=null;
   for(let i=0;i<45&&!receipt;i++){
    receipt=await window.ethereum.request({method:'eth_getTransactionReceipt',params:[hash]}).catch(()=>null);
    if(!receipt)await sleep(2000);
   }
   if(verifyReceipt(receipt)){
    const expiry=new Date();expiry.setFullYear(expiry.getFullYear()+1);
    localStorage.setItem(subKey(),JSON.stringify({plan:'annual',priceUsdt:1,txHash:hash,expiry:expiry.toISOString(),verifiedOnChain:true}));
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
  chainCheckFor=null;applyGate();refresh();
 });
 window.ethereum.on('chainChanged',()=>refresh());
}
/* watch brief rendering (initial load, archive switch, embedded open) */
const report=$('#report');
if(report){
 new MutationObserver(()=>applyGate()).observe(report,{childList:true,attributes:true,attributeFilter:['hidden']});
 applyGate();
}
window.ATLAS_PAYWALL={open:openSheet,applyGate,subActive:()=>!!walletAddr&&subActive()};
})();
