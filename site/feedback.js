'use strict';
/* ATLAS feedback: bottom-right entry, bilingual, FormSubmit to bwdesign@muse.ai (activated), mailto fallback */
(() => {
const EN=(()=>{try{const v=JSON.parse(localStorage.getItem('atlas-language'));if(v==='en')return true;if(v==='zh')return false}catch{}return !/^zh/i.test(navigator.language||'zh')})();
const T=(zh,en)=>EN?en:zh;
const btn=document.createElement('button');btn.id='feedbackBtn';btn.type='button';
btn.setAttribute('aria-label',T('客服反馈','Feedback'));
btn.innerHTML='<span aria-hidden="true">✉</span><span>'+T('反馈','Feedback')+'</span>';
const dlg=document.createElement('dialog');dlg.id='feedbackDialog';
dlg.innerHTML='<form method="dialog" id="feedbackForm">'
+'<h3>'+T('客服反馈','Feedback')+'</h3>'
+'<label>'+T('反馈内容','Your feedback')+'<textarea id="fbText" rows="5" maxlength="2000" required placeholder="'+T('遇到的问题或建议…','Issue or suggestion…')+'"></textarea></label>'
+'<label>'+T('联系方式（选填）','Contact (optional)')+'<input id="fbContact" type="text" maxlength="120" placeholder="'+T('邮箱 / Telegram / X','Email / Telegram / X')+'"></label>'
+'<input id="fbHoney" type="text" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">'
+'<p id="fbMsg" role="status"></p>'
+'<div class="fb-actions"><button type="button" id="fbCancel">'+T('取消','Cancel')+'</button>'
+'<button type="submit" id="fbSubmit">'+T('提交反馈','Send feedback')+'</button></div></form>';
document.body.append(btn,dlg);
btn.onclick=()=>{dlg.showModal();document.getElementById('fbText').focus()};
document.getElementById('fbCancel').onclick=()=>dlg.close();
let lastSent=0;
document.getElementById('feedbackForm').addEventListener('submit',e=>{
 e.preventDefault();
 const text=document.getElementById('fbText').value.trim();
 const contact=document.getElementById('fbContact').value.trim();
 const honey=document.getElementById('fbHoney').value;
 const msg=document.getElementById('fbMsg');
 if(honey)return;
 if(text.length<4){msg.textContent=T('请填写至少 4 个字的反馈内容。','Please write at least 4 characters.');return}
 if(Date.now()-lastSent<10000){msg.textContent=T('提交太频繁，请稍后再试。','Too frequent, please wait.');return}
 const body=text+'\n\n'+T('联系方式','Contact')+': '+(contact||'-')+'\n'+T('页面','Page')+': '+location.href+'\n'+T('语言','Language')+': '+(EN?'en':'zh');
 const subject='ATLAS '+T('客服反馈','Feedback');
 try{window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:'feedback_submit',language:EN?'en':'zh',has_contact:contact?1:0});
 if(typeof window.gtag==='function')window.gtag('event','feedback_submit',{language:EN?'en':'zh',has_contact:contact?1:0});}catch(_){}
 msg.textContent=T('感谢反馈！正在发送…','Thanks! Sending…');
 const submitBtn=document.getElementById('fbSubmit');submitBtn.disabled=true;submitBtn.textContent=T('发送中…','Sending…');
 const toast=document.createElement('div');toast.id='feedbackToast';toast.setAttribute('role','status');document.body.append(toast);
 const done=()=>{submitBtn.disabled=false;submitBtn.textContent=T('提交反馈','Send feedback');lastSent=Date.now();document.getElementById('fbText').value='';document.getElementById('fbContact').value='';msg.textContent='';dlg.close();toast.textContent=T('已收到，谢谢反馈！','Received — thanks for your feedback!');toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),3000)};
 fetch('https://formsubmit.co/ajax/bwdesign@muse.ai',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({name:'ATLAS Feedback',message:body,_subject:subject,_captcha:'false'})})
  .then(r=>r.json()).then(j=>{if(String(j.success)==='true')done();else throw Error('form')})
  .catch(()=>{submitBtn.disabled=false;submitBtn.textContent=T('提交反馈','Send feedback');msg.textContent=T('直达发送失败，正在打开邮件发送…','Direct send failed — opening your mail app…');location.href='mailto:bwdesign@muse.ai?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)});
});
})();
