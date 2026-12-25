/* ATLAS analytics: GTM dataLayer events. No PII, no wallet addresses, no tx hashes. */
(function(){
'use strict';
window.dataLayer=window.dataLayer||[];
var page=location.pathname.indexOf('/bsc')>-1?'bsc':(location.pathname.indexOf('daily-brief')>-1?'brief':'home');
function clean(v){if(typeof v!=='string')return v;return /0x[0-9a-fA-F]{8,}/.test(v)?'[redacted]':v.slice(0,80)}
function track(event,params){
  var p={event:event,atlas_page:page};
  if(params)for(var k in params)p[k]=clean(params[k]);
  window.dataLayer.push(p);
  if(typeof window.gtag==='function'){var g={};for(var j in p)if(j!=='event')g[j]=p[j];window.gtag('event',event,g)}
}
window.atlasTrack=track;
/* section / tab page views (hash routing on home, view switches on BSC) */
function sectionView(){
  var s=(location.hash||'').replace('#','')||(page==='bsc'?'bsc-list':page);
  track('section_view',{section:s});
}
window.addEventListener('hashchange',sectionView);
function editionName(){
  var t=document.body?document.body.innerText||'':'';
  return /夜报/.test(t)?'night':/早报/.test(t)?'morning':/午报/.test(t)?'noon':/晚报/.test(t)?'evening':null;
}
document.addEventListener('DOMContentLoaded',function(){
  sectionView();
  /* brief edition view (content loads async: wait for the edition label) */
  if(page==='brief'){
    var sent=false;
    var check=function(){
      if(sent)return true;
      var ed=editionName();
      if(ed){sent=true;track('brief_edition_view',{edition:ed});return true}
      return false;
    };
    if(!check()){
      var mo=new MutationObserver(function(){if(check())mo.disconnect()});
      mo.observe(document.body,{subtree:true,childList:true,characterData:true});
      setTimeout(function(){mo.disconnect();if(!sent){sent=true;track('brief_edition_view',{edition:'unknown'})}},20000);
    }
    /* brief read depth: 25/50/75/100% milestones, once each per page view.
       Basis: whole document height (brief body has no single stable container).
       rAF-throttled scroll listener, passive. */
    var milestones=[25,50,75,100],fired={},ticking=false;
    var depthCheck=function(){
      ticking=false;
      var doc=document.documentElement;
      var total=Math.max(doc.scrollHeight,document.body?document.body.scrollHeight:0);
      if(!total)return;
      var pct=(window.scrollY+window.innerHeight)/total*100;
      for(var i=0;i<milestones.length;i++){
        var m=milestones[i];
        if(!fired[m]&&pct>=(m===100?99.5:m)){
          fired[m]=1;
          track('brief_scroll_depth',{depth_percent:m,edition:editionName()||'unknown'});
        }
      }
    };
    var onScroll=function(){if(!ticking){ticking=true;requestAnimationFrame(depthCheck)}};
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',onScroll);
    depthCheck();
  }
});
/* click delegation: BSC tabs, token rows, stars, wallet, subscription, share */
document.addEventListener('click',function(e){
  var tab=e.target.closest('[data-tab]');
  if(tab){track('bsc_tab_switch',{tab:tab.getAttribute('data-tab')});return}
  var view=e.target.closest('[data-view]');
  if(view){track('section_view',{section:view.getAttribute('data-view')});return}
  var star=e.target.closest('[data-star],#dStar');
  if(star){track('favorite_toggle',{state:star.classList.contains('on')?'remove':'add'});return}
  var row=e.target.closest('.row,[data-token],tr[data-i],tr[data-key],button.asset[data-id]');
  if(row){var sym=row.querySelector('.sym,.symbol,[data-symbol]');
    var name=sym?sym.textContent:(row.getAttribute('data-id')||(row.querySelector('td')||{}).textContent||'unknown');
    track('token_click',{symbol:String(name).trim().slice(0,20)||'unknown'});return}
  var btn=e.target.closest('button,a');
  if(!btn)return;
  var txt=(btn.textContent||'').trim();
  if(btn.id==='couponApply'||btn.id==='pwCouponApply')track('coupon_apply_click',{});
  else if(/连接钱包/.test(txt))track('wallet_connect_click',{});
  else if(/订阅|解锁/.test(txt)&&txt.length<30&&!/暂不/.test(txt))track('subscription_open',{label:txt.slice(0,20)});
  else if(/分享|复制简报|复制链接/.test(txt))track('share_click',{label:txt.slice(0,20)});
},true);
/* search: length + type only, never the raw query (may be a contract address) */
var searchTimer=null;
document.addEventListener('input',function(e){
  if(!e.target.matches('#q,#wq,#query,#inline-query,input[type="search"]'))return;
  clearTimeout(searchTimer);
  searchTimer=setTimeout(function(){
    var v=(e.target.value||'').trim();if(!v)return;
    track('search',{query_length:v.length,query_type:/^0x[0-9a-fA-F]{40}$/.test(v)?'contract':'keyword'});
  },800);
},true);
/* success states via DOM observation (coupon ok / pay success / wallet connected) */
var seen={};
function once(key,event,params){if(seen[key])return;seen[key]=1;track(event,params||{})}
/* paid amount: read the paywall amount element (reflects coupon state at pay time);
   fall back to deriving from coupon state. No wallet address, no tx hash. */
function payParams(){
  var ok=document.querySelector('.coupon-msg.ok,.pw-coupon-msg.ok');
  var coupon=!!(ok&&/优惠码已应用/.test(ok.textContent));
  var el=document.querySelector('#pwAmtV,#payAmtV');
  var value=el?parseFloat(el.textContent):NaN;
  if(!(value>0&&value<1000))value=coupon?1.99:4.99;
  if(value<4.99)coupon=true;
  /* GA4 currency expects an ISO code and USDT is not one: send currency:'USD'
     (USDT is USD-pegged, enables GA value/revenue reports at ~1:1) plus the
     truthful custom param currency_code:'USDT'. */
  return{value:value,currency:'USD',currency_code:'USDT',coupon_used:coupon};
}
new MutationObserver(function(){
  var ok=document.querySelector('.coupon-msg.ok,.pw-coupon-msg.ok');
  if(ok&&/优惠码已应用/.test(ok.textContent))once('coupon','coupon_applied');
  var succ=document.querySelector('#paySuccessTitle,.pw-success h3');
  if(succ&&/支付成功/.test(succ.textContent)&&succ.offsetParent!==null)once('pay','pay_success',payParams());
  if(/已连接|签名登录成功/.test(document.body.innerText||'')&&page==='bsc')once('wallet','wallet_connected');
}).observe(document.documentElement,{subtree:true,childList:true,characterData:true});
})();
