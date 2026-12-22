'use strict'
const all=(s,root=document)=>Array.from(root.querySelectorAll(s))
const esc=v=>escapeText(String(v??'')).replaceAll('"','&quot;')
const number=(n,digits=2)=>Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'—'
const day=86400000
const iso=t=>new Date(t).toISOString().slice(0,10)
const beijing=t=>iso(+new Date(t)+8*3600000)
const today=()=>beijing(Date.now())
const shift=(s,n)=>iso(Date.parse(s)+n*day)

const lists={stocks:[...usItems,...asiaItems],crypto:cryptoItems,oil:commodityItems,fx:groups.DEXCHUS,rates:groups.DGS10.slice()}
const assets=Object.fromEntries(Object.values(lists).flat().map(([k,name,unit])=>[k,{name,unit:unit||'%'}]))
const panels={}
const main=$('main')
const defaults=all('main section:not(#daily-brief section)').map(s=>s.id)
let timer
function notify(msg){
  $('#toast').textContent=msg
  $('#toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').hidden=true,3200)
}
function read(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{notify('无法保存到本机')}}
function theme(mode){
  document.documentElement.dataset.mode=mode
  all('[data-mode]',$('#themes')).forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
}
theme(read('atlas-theme','light'))
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-mode]')
  if(b){theme(b.dataset.mode);save('atlas-theme',b.dataset.mode)}
})
const settingsDialog=$('#settingsDialog')
let settingsReturnFocus=null
function setSettingsExpanded(open){all('.settings-open').forEach(b=>b.setAttribute('aria-expanded',open))}
function openSettings(event){
  settingsReturnFocus=event?.currentTarget||document.activeElement
  if(!settingsDialog.open)settingsDialog.showModal()
  setSettingsExpanded(true)
  $('#settingsDone').focus()
}
all('.settings-open').forEach(b=>b.addEventListener('click',openSettings))
$('#settingsDone').onclick=()=>settingsDialog.close()
$('#settingsClose').onclick=()=>settingsDialog.close()
settingsDialog.addEventListener('click',e=>{if(e.target===settingsDialog)settingsDialog.close()})
settingsDialog.addEventListener('close',()=>{
  setSettingsExpanded(false)
  settingsReturnFocus?.focus?.({preventScroll:true})
})
const wide=matchMedia('(min-width:1200px)')
const layoutKey=()=>wide.matches?'atlas-layout-v1-wide':'atlas-layout-v1-small'
const order=()=>all('main section:not(#daily-brief section)').map(s=>s.id)
// Keep saved relative order of other panels when migrating the two insights.
function startingOrder(){
  const saved=read(layoutKey(),defaults)
  if(read(layoutKey()+'-insights',false)&&Array.isArray(saved))return saved
  const ids=(Array.isArray(saved)?saved:defaults).filter(id=>!['briefing','sentiment'].includes(id))
  const anchor=wide.matches?'calendar':'overview'
  ids.splice(Math.max(1,ids.indexOf(anchor)+1),0,'briefing','sentiment')
  return ids
}
function arrange(ids){
  for(const id of new Set([...(Array.isArray(ids)?ids:[]),...defaults]))
    if(defaults.includes(id)) main.append(document.getElementById(id))
  $('.rail')?.remove()
  $('.insights')?.remove()
  const brief=$('#briefing'), sentiment=$('#sentiment')
  if(brief.nextElementSibling===sentiment){
    const group=document.createElement('div')
    group.className='insights'
    brief.before(group)
    group.append(brief,sentiment)
  }
  const idsNow=order(), i=idsNow.indexOf('stocks')
  const pair=idsNow.slice(i+1,i+3)
  main.classList.toggle('paired',wide.matches&&false)
  if(main.classList.contains('paired')){
    const rail=document.createElement('div')
    rail.className='rail'
    $('#stocks').after(rail)
    rail.append(...pair.map(id=>document.getElementById(id)))
  }
}
let before,hiddenBefore
function edit(on){
  if(on){before=order();hiddenBefore=hiddenIds.slice()}
  main.classList.toggle('editing',on)
  $('#editing').hidden=!on
  if(on&&settingsDialog.open)settingsDialog.close()
  $('#edit').textContent=on?'完成布局':'编辑布局'
}
$('#edit').onclick=()=>{
  if($('#editing').hidden) edit(true)
  else {save(layoutKey(),order());save(layoutKey()+'-insights',true);save(hideKey(),hiddenIds);edit(false)}
}
$('#cancel').onclick=()=>{visibility(hiddenBefore);arrange(before);edit(false)}
$('#reset').onclick=()=>{visibility([]);arrange(wide.matches?defaults:['overview','briefing','sentiment',...defaults.filter(k=>!['overview','briefing','sentiment'].includes(k))])}
wide.onchange=()=>{edit(false);arrange(startingOrder())}
function handles(section){
  const box=document.createElement('div')
  box.className='handles'
  box.innerHTML='<button aria-label="拖动模块">⠿</button><button aria-label="上移">↑</button><button aria-label="下移">↓</button>'
  section.prepend(box)
  const [grip,up,down]=box.children
  function move(by){
    const ids=order(),i=ids.indexOf(section.id)
    if(!ids[i+by])return
    ids.splice(i,1);ids.splice(i+by,0,section.id)
    arrange(ids);section.scrollIntoView({block:'nearest'})
  }
  up.onclick=()=>{move(-1);up.focus()}
  down.onclick=()=>{move(1);down.focus()}
  grip.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(e.key==='ArrowUp'?-1:1);grip.focus()}}
  grip.onpointerdown=e=>{
    if(e.button!==0)return
    grip.setPointerCapture(e.pointerId)
    let target,scroll,active=false
    const start=setTimeout(()=>{active=true;section.classList.add('moving')},e.pointerType==='touch'?300:0)
    grip.onpointermove=m=>{
      if(!active)return
      clearInterval(scroll)
      const y=m.clientY
      if(y<110||y>innerHeight-60)scroll=setInterval(()=>window.scrollBy(0,y<110?-15:15),20)
      target?.classList.remove('drop')
      target=document.elementFromPoint(m.clientX,y)?.closest('main section')
      if(target!==section)target?.classList.add('drop')
    }
    grip.onpointerup=grip.onpointercancel=ev=>{
      clearTimeout(start);clearInterval(scroll);grip.onpointermove=null
      section.classList.remove('moving');target?.classList.remove('drop')
      if(ev.type==='pointerup'&&target&&target!==section)move(order().indexOf(target.id)-order().indexOf(section.id))
    }
  }
}
all('main section').forEach(handles)
arrange(startingOrder())

matchMedia('(max-width:767px)').onchange=()=>{if(snapshot)renderMap()}
// (id, name, latDeg, lonDeg, timezone, sessions[[startMin, endMin]], labelPos)
// Anchor the status lights at trading centres. Same-city indices share a light.
const venues=[
  [31.23,121.47,'Asia/Shanghai',[[570,690],[780,900]],['SHANGHAI','STAR50','CSI300','CN_SEMI']],
  [22.54,114.06,'Asia/Shanghai',[[570,690],[780,900]],['SHENZHEN','CHINEXT']],
  [22.28,114.16,'Asia/Hong_Kong',[[570,720],[780,960]],['HSI']],
  [37.56,126.98,'Asia/Seoul',[[540,930]],['KOSPI','KOSDAQ','KR_SEMI']],
  [35.68,139.69,'Asia/Tokyo',[[540,690],[750,930]],['NIKKEI','TOPIX']],
  [41.88,-87.63,'America/Chicago',[[510,900]],['VIX']],
  [40.71,-74.01,'America/New_York',[[570,960]],['SP500','NASDAQ','DOW','NASDAQ100','RUSSELL','SPY','QQQ','SMH']],
  [39.95,-75.16,'America/New_York',[[570,960]],['SOX']]
]
const pins=venues.flatMap(([lat,lon,tz,hours,keys])=>keys.map(id=>{
  const name=assets[id].name
  const short=({NASDAQ:'纳指综合',NASDAQ100:'纳指100',SOX:'费城半导体',VIX:'VIX',TOPIX:'TOPIX ETF',KR_SEMI:'韩国半导体',CN_SEMI:'中证半导体'})[id]||name
  const left=lon>0?lon<125:['VIX','SP500','DOW','RUSSELL','SOX'].includes(id)
  return [id,short,lat,lon,tz,hours,left]
}))
const DEG=Math.PI/180
const INITIAL_LON=112*DEG
const INITIAL_TILT=16*DEG
function isMarketOpen(pin,quote){
  if(quote?.marketStatus==='open')return true
  if(quote?.marketStatus==='closed')return false
  try{
    const parts=new Intl.DateTimeFormat('en-US',{
      timeZone:pin[4],weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false
    }).formatToParts(new Date())
    const wd=parts.find(p=>p.type==='weekday')?.value
    if(wd==='Sat'||wd==='Sun')return false
    const hh=Number(parts.find(p=>p.type==='hour')?.value||0)%24
    const mm=Number(parts.find(p=>p.type==='minute')?.value||0)
    const mins=hh*60+mm
    return pin[5].some(([a,b])=>mins>=a&&mins<=b)
  }catch{
    return false
  }
}
const globeState={
  phase:0,lon:INITIAL_LON,tilt:INITIAL_TILT,velLon:0,
  paused:false,dragging:false,justDragged:false,activeId:null,
  raf:0,last:0,items:[],landDots:[],landReady:false
}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
function globeRadius(w,h){
  return Math.max(60,Math.min(w*0.46,h*0.71))
}
function globeCenter(w,h,R){
  return [w*0.5,h*0.05+R]
}
function loadWorldDots(){
  if(globeState.landReady)return
  globeState.landReady=true
  const img=new Image()
  img.onload=()=>{
    // Natural Earth 1:50m land mask, equirectangular, 10 pixels per degree.
    const W=img.naturalWidth,H=img.naturalHeight
    const off=document.createElement('canvas')
    off.width=W;off.height=H
    const octx=off.getContext('2d',{willReadFrequently:true})
    octx.drawImage(img,0,0,W,H)
    const pixels=octx.getImageData(0,0,W,H).data
    const dots=[]
    // Cobe-inspired Fibonacci golden-spiral spherical distribution for ultra-uniform 3D dots
    const SAMPLES=8400
    const golden=Math.PI*(3-Math.sqrt(5))
    for(let i=0;i<SAMPLES;i++){
      const sinLat=1-2*(i+0.5)/SAMPLES
      const lat=Math.asin(sinLat)/DEG
      if(lat<-58||lat>78)continue
      const py=Math.round((90-lat)*H/180)
      if(py<0||py>=H)continue
      const lonRad=(((i*golden+Math.PI)%(Math.PI*2))+Math.PI*2)%(Math.PI*2)-Math.PI
      const px=Math.round((lonRad/DEG+180)*W/360)%W
      if(pixels[(py*W+px)*4]>127){
        dots.push([Math.sqrt(Math.max(0,1-sinLat*sinLat)),sinLat,lonRad])
      }
    }
    globeState.landDots=dots
    drawGlobe()
  }
  img.src='globe-land.png'
}
function project3D(cosLat,sinLat,lonRad,rotLon,cosT,sinT,cx,cy,R){
  const dLon=lonRad-rotLon
  const x0=cosLat*Math.sin(dLon)
  const z0=cosLat*Math.cos(dLon)
  const y=sinLat*cosT-z0*sinT
  const z=sinLat*sinT+z0*cosT
  return [cx+R*x0,cy-R*y,z]
}
function hideMapTip(){
  globeState.activeId=null
  const tip=$('#mapTip')
  if(tip)tip.hidden=true
}
function showMapTip(item){
  const tip=$('#mapTip'),mapEl=$('#map')
  if(!tip||!mapEl||!snapshot?.quotes?.[item.id])return
  const q=snapshot.quotes[item.id]
  const v=q.returns?.['1D']
  const open=item.open
  const stamp=(snapshot.us?.[item.id]||snapshot.asia?.[item.id])?.quoteTime||q.asOf||''
  const stale=q.dataStatus==='stale'?' · 上期':''
  tip.innerHTML=`<div class="tip-head"><strong>${esc(item.name)}</strong><span class="tip-state ${open?'open':'closed'}">${open?'开市中':'已闭市'}</span></div>
    <div class="tip-price"><span>${number(q.price)}</span>${change(v,item.id)}</div>
    <div class="tip-meta">${esc(stamp)}${stale} · 点击查看走势</div>`
  const rect=mapEl.getBoundingClientRect()
  const clampedX=Math.max(92,Math.min(Math.max(92,rect.width-92),item.sx))
  tip.style.left=clampedX.toFixed(1)+'px'
  tip.style.top=item.sy.toFixed(1)+'px'
  tip.classList.toggle('below',item.sy<86)
  tip.style.setProperty('--arrow',`calc(50% + ${(item.sx-clampedX).toFixed(1)}px)`)
  tip.hidden=false
  globeState.activeId=item.id
}
function drawGlobe(){
  const mapEl=$('#map'),canvas=$('#globe')
  if(!mapEl||!canvas)return
  const rect=canvas.getBoundingClientRect()
  const w=rect.width,h=rect.height
  if(!w||!h)return
  const dpr=Math.min(2,window.devicePixelRatio||1)
  const bw=Math.max(1,Math.round(w*dpr)),bh=Math.max(1,Math.round(h*dpr))
  if(canvas.width!==bw||canvas.height!==bh){
    canvas.width=bw
    canvas.height=bh
  }
  const ctx=canvas.getContext('2d')
  ctx.setTransform(bw/w,0,0,bh/h,0,0)
  ctx.clearRect(0,0,w,h)

  const R=globeRadius(w,h)
  const [cx,cy]=globeCenter(w,h,R)
  const root=document.documentElement
  const dark=root.dataset.mode==='dark'||(root.dataset.mode!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)
  const style=getComputedStyle(root)
  const landColor=style.getPropertyValue('--land').trim()||(dark?'#f5f5f7':'#1d1d1f')
  const rotLon=globeState.lon
  const cosT=Math.cos(globeState.tilt),sinT=Math.sin(globeState.tilt)

  // Light vector (upper-left-front) for true 3D Lambertian spherical shading (Cobe-style)
  const lx=-0.42,ly=0.52,lz=0.74

  // 1. Atmospheric outer Fresnel glow (Cobe halo, bottom naturally cropped ~1/3 by #map)
  ctx.save()
  const halo=ctx.createRadialGradient(cx,cy,R*0.86,cx,cy,R*1.12)
  halo.addColorStop(0,dark?'rgba(255,255,255,0.14)':'rgba(0,0,0,0.10)')
  halo.addColorStop(0.55,dark?'rgba(255,255,255,0.05)':'rgba(0,0,0,0.04)')
  halo.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle=halo
  ctx.beginPath()
  ctx.arc(cx,cy,R*1.12,0,Math.PI*2)
  ctx.fill()
  ctx.restore()

  // 2. 3D lit solid sphere base (bright lit upper-left -> deep shaded lower-right limb)
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx,cy,R,0,Math.PI*2)
  ctx.clip()
  const baseGrad=ctx.createRadialGradient(cx-R*0.36,cy-R*0.38,R*0.04,cx+R*0.1,cy+R*0.12,R*1.18)
  if(dark){
    baseGrad.addColorStop(0,'#3a3a3c')
    baseGrad.addColorStop(0.42,'#1c1c1e')
    baseGrad.addColorStop(0.78,'#0a0a0c')
    baseGrad.addColorStop(1,'#000000')
  }else{
    baseGrad.addColorStop(0,'#ffffff')
    baseGrad.addColorStop(0.42,'#f5f5f7')
    baseGrad.addColorStop(0.78,'#e8e8ed')
    baseGrad.addColorStop(1,'#d2d2d7')
  }
  ctx.fillStyle=baseGrad
  ctx.fillRect(cx-R,cy-R,R*2,R*2)

  // 3. Cobe-style 3D tangent-foreshortened Fibonacci land dot matrix
  ctx.fillStyle=landColor
  const baseDot=Math.max(1.3,R/95)
  for(const [cosLat,sinLat,lonRad] of globeState.landDots){
    const [sx,sy,z]=project3D(cosLat,sinLat,lonRad,rotLon,cosT,sinT,cx,cy,R)
    if(z>0.02){
      const nx=(sx-cx)/R,ny=(cy-sy)/R
      const ndotl=Math.max(0,nx*lx+ny*ly+z*lz)
      // Foreshorten each dot into a tangent ellipse matching the sphere curvature
      const rx=baseDot*(0.75+0.35*z)
      const ry=rx*Math.max(0.24,z)
      const angle=Math.atan2(sy-cy,sx-cx)+Math.PI/2
      ctx.globalAlpha=Math.min(0.95,(dark?0.24:0.2)+(dark?0.74:0.62)*Math.pow(z,0.55)*(0.45+0.65*ndotl))
      ctx.beginPath()
      ctx.ellipse(sx,sy,rx,ry,angle,0,Math.PI*2)
      ctx.fill()
    }else if(z>-0.35){
      ctx.globalAlpha=dark?0.05:0.04
      ctx.beginPath()
      ctx.arc(sx,sy,baseDot*0.45,0,Math.PI*2)
      ctx.fill()
    }
  }

  // 4. Inner Fresnel rim light & specular highlight for strong 3D glass/matte depth
  ctx.globalAlpha=1
  const rim=ctx.createRadialGradient(cx,cy,R*0.66,cx,cy,R)
  rim.addColorStop(0,'rgba(0,0,0,0)')
  rim.addColorStop(0.8,dark?'rgba(122,119,255,0.06)':'rgba(92,76,172,0.05)')
  rim.addColorStop(0.95,dark?'rgba(103,168,255,0.28)':'rgba(255,255,255,0.65)')
  rim.addColorStop(1,dark?'rgba(105,207,255,0.42)':'rgba(102,87,181,0.34)')
  ctx.fillStyle=rim
  ctx.fillRect(cx-R,cy-R,R*2,R*2)

  // Subtle top-left specular crescent
  const spec=ctx.createRadialGradient(cx-R*0.42,cy-R*0.44,R*0.02,cx-R*0.36,cy-R*0.38,R*0.58)
  spec.addColorStop(0,dark?'rgba(202,189,255,0.16)':'rgba(255,255,255,0.58)')
  spec.addColorStop(1,'rgba(255,255,255,0)')
  ctx.fillStyle=spec
  ctx.fillRect(cx-R,cy-R,R*2,R*2)
  ctx.restore()

  // Crisp subtle sphere edge ring
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx,cy,R,0,Math.PI*2)
  ctx.strokeStyle=dark?'rgba(181,164,255,0.28)':'rgba(92,76,172,0.22)'
  ctx.lineWidth=1
  ctx.stroke()
  ctx.restore()

  // 5. Project live market pins onto exact 3D spherical surface coordinates
  const lights=new Map()
  for(const item of globeState.items){
    const [ax,ay,z]=project3D(item.cosLat,item.sinLat,item.lonRad,rotLon,cosT,sinT,cx,cy,R)
    const asia=item.lonRad>0
    const [mx,my,depth]=project3D(.866,.5,(asia?120:-80)*DEG,rotLon,cosT,sinT,cx,cy,R)
    const side=item.left?-1:1
    const dx=Math.min(88,R*.46)
    const dy=Math.min(32,Math.max(25,R*.16))
    const sx=mx+side*dx
    const sy=Math.max(16+3*dy,Math.min(h-16-3*dy,my))+(item.slot-(item.count-1)/2)*dy
    const edge=Math.min(sx-28,w-sx-28,sy-11,h-sy-11)
    const vis=Math.max(0,Math.min(1,(z-.12)*5,(depth-.28)*4,edge/14))
    if(vis>0){
      ctx.save()
      ctx.globalAlpha=vis*.38
      ctx.strokeStyle=style.getPropertyValue('--muted')
      ctx.lineWidth=.8
      ctx.beginPath()
      ctx.moveTo(ax,ay)
      ctx.lineTo(sx-side*24,sy)
      ctx.stroke()
      ctx.restore()
      lights.set(item.lonRad,{ax,ay,vis,open:item.open})
    }
    item.dot.inert=vis<=.2
    item.sx=sx;item.sy=sy;item.z=z;item.vis=vis
    const scale=(0.68+0.32*vis).toFixed(3)
    item.dot.style.left=sx.toFixed(2)+'px'
    item.dot.style.top=sy.toFixed(2)+'px'
    item.dot.style.opacity=vis.toFixed(3)
    item.dot.style.transform=`translate(-50%,-50%) scale(${scale})`
    item.dot.style.pointerEvents=vis>0.2?'auto':'none'
    if(globeState.activeId===item.id){
      if(vis<=0.2)hideMapTip()
      else showMapTip(item)
    }
  }
  ctx.save()
  const pulse=(performance.now()%1600)/1600
  for(const {ax,ay,vis,open} of lights.values()){
    if(open&&!reduceMotion.matches){
      ctx.strokeStyle=style.getPropertyValue('--up')
      ctx.globalAlpha=vis*.8*(1-pulse)
      ctx.lineWidth=1.6
      ctx.beginPath()
      ctx.arc(ax,ay,4+11*pulse,0,2*Math.PI)
      ctx.stroke()
    }
    ctx.globalAlpha=vis
    ctx.fillStyle=style.getPropertyValue(open?'--up':'--down')
    ctx.strokeStyle=style.getPropertyValue('--paper')
    ctx.lineWidth=1.3
    ctx.beginPath()
    ctx.arc(ax,ay,3.6,0,2*Math.PI)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}
function syncGlobe(phase){
  const norm=((phase%1)+1)%1
  globeState.phase=norm
  // Negative delta rotates surface west-to-east (continents flow left -> right)
  globeState.lon=INITIAL_LON-norm*Math.PI*2
  drawGlobe()
}
function tickGlobe(ts){
  globeState.raf=requestAnimationFrame(tickGlobe)
  if(document.hidden||reduceMotion.matches){globeState.last=ts;return}
  if(!globeState.last){globeState.last=ts;return}
  const dt=Math.min(100,ts-globeState.last)
  globeState.last=ts
  if(globeState.dragging)return
  if(Math.abs(globeState.velLon)>0.00004){
    globeState.lon+=globeState.velLon*dt
    globeState.velLon*=Math.pow(0.92,dt/16)
    globeState.phase=(((INITIAL_LON-globeState.lon)/(Math.PI*2))%1+1)%1
    drawGlobe()
    return
  }
  globeState.velLon=0
  if(globeState.paused)return drawGlobe()
  syncGlobe(globeState.phase+dt/48000)
}
{
  const mapEl=$('#map')
  if(mapEl){
    let down=false,lastX=0,lastY=0,startX=0,startY=0,lastTs=0,pointerId=null
    mapEl.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.target.closest('details'))return
      down=true;globeState.dragging=false;globeState.justDragged=false
      globeState.velLon=0
      startX=lastX=e.clientX;startY=lastY=e.clientY;lastTs=performance.now()
      pointerId=e.pointerId
    })
    mapEl.addEventListener('pointermove',e=>{
      if(!down)return
      const dxTotal=e.clientX-startX,dyTotal=e.clientY-startY
      if(!globeState.dragging&&Math.hypot(dxTotal,dyTotal)>4){
        globeState.dragging=true
        mapEl.classList.add('dragging')
        hideMapTip()
        try{mapEl.setPointerCapture(pointerId)}catch{}
      }
      if(!globeState.dragging)return
      const nowTs=performance.now()
      const dx=e.clientX-lastX,dy=e.clientY-lastY
      const dt=Math.max(8,nowTs-lastTs)
      lastX=e.clientX;lastY=e.clientY;lastTs=nowTs
      const R=globeRadius(mapEl.clientWidth,mapEl.clientHeight)
      const dLon=-dx/R
      globeState.lon+=dLon
      globeState.velLon=Math.max(-0.004,Math.min(0.004,dLon/dt))
      globeState.tilt=Math.max(-25*DEG,Math.min(45*DEG,globeState.tilt+dy/(R*1.4)))
      globeState.phase=(((INITIAL_LON-globeState.lon)/(Math.PI*2))%1+1)%1
      drawGlobe()
    })
    const finishDrag=()=>{
      if(!down)return
      down=false
      if(globeState.dragging){
        globeState.dragging=false
        globeState.justDragged=true
        mapEl.classList.remove('dragging')
        setTimeout(()=>{globeState.justDragged=false},60)
      }
      if(pointerId!==null){try{mapEl.releasePointerCapture(pointerId)}catch{};pointerId=null}
    }
    mapEl.addEventListener('pointerup',finishDrag)
    mapEl.addEventListener('pointercancel',finishDrag)
    mapEl.addEventListener('click',e=>{
      if(globeState.justDragged){e.preventDefault();e.stopPropagation();globeState.justDragged=false}
    },true)
    mapEl.addEventListener('mouseleave',()=>{globeState.paused=false;hideMapTip()})
    const ro=new ResizeObserver(()=>drawGlobe())
    ro.observe(mapEl)
    const globeEl=$('#globe')
    if(globeEl)ro.observe(globeEl)
    window.addEventListener('resize',drawGlobe)
  }
}
function renderMap(){
  loadWorldDots()
  const quotes=snapshot.quotes
  const live=pins.filter(([id])=>Number.isFinite(quotes[id]?.price))
  $('#pins').innerHTML=live.map(pin=>{
    const [id,name]=pin
    const q=quotes[id]
    const open=isMarketOpen(pin,q)
    const v=q.returns?.['1D']
    const pct=Number.isFinite(v)?`<b class="${v>0?'up':v<0?'down':''}">${v>0?'+':''}${v.toFixed(2)}%</b>`:'<b>—</b>'
    return `<button class="dot ${open?'open':'closed'}" data-go="${id}" aria-label="${esc(name)}（${open?'开市中':'已闭市'}） ${number(q.price)}"><span class="dot-tag"><em>${esc(name)}</em>${pct}</span></button>`
  }).join('')
  globeState.items=live.map(pin=>{
    const [id,name,lat,lon]=pin
    const dot=$(`#pins .dot[data-go="${id}"]`)
    if(!dot)return null
    const open=isMarketOpen(pin,quotes[id])
    const latRad=lat*DEG
    const column=live.filter(p=>(p[3]>0)===(lon>0)&&p[6]===pin[6])
    const item={id,name:assets[id].name,left:pin[6],slot:column.indexOf(pin),count:column.length,cosLat:Math.cos(latRad),sinLat:Math.sin(latRad),lonRad:lon*DEG,open,sx:0,sy:0,z:0,vis:0,dot}
    dot.addEventListener('mouseenter',()=>{globeState.paused=true;showMapTip(item)})
    dot.addEventListener('mouseleave',()=>{globeState.paused=false;if(globeState.activeId===id)hideMapTip()})
    dot.addEventListener('focus',()=>{globeState.paused=true;showMapTip(item)})
    dot.addEventListener('blur',()=>{globeState.paused=false;if(globeState.activeId===id)hideMapTip()})
    return item
  }).filter(Boolean)
  drawGlobe()
  if(!globeState.raf&&!reduceMotion.matches)globeState.raf=requestAnimationFrame(tickGlobe)
  $('#cards').innerHTML=['BTC','XAUUSD','DEXCHUS'].map(k=>`<button class="quote" data-go="${k}"></button>`).join('')
  masthead()
}
const historyCache=new Map()
async function seriesFor(k){
  if(!historyCache.has(k)){
    const promise=fetch('api/v1/assets/'+k+'/history/index.json',{signal:AbortSignal.timeout(15000),cache:'no-cache'})
      .then(r=>{if(!r.ok)throw Error();return r.json()})
      .then(a=>a.filter(([d,v])=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(v)))
      .catch(()=>{historyCache.delete(k);return null})
    historyCache.set(k,promise)
  }
  return historyCache.get(k)
}
function plot(host,lines,unit,mode='line'){
  lines=lines.filter(l=>l.points.length)
  if(!lines.length){host.textContent='所选区间暂无有效观测';return}
  const dates=[...new Set(lines.flatMap(l=>l.points.map(p=>p[0])))].sort()
  const values=lines.flatMap(l=>l.points.map(p=>p[1]))
  if(mode==='bar'||mode==='spread')values.push(0)
  const low=Math.min(...values),high=Math.max(...values)
  const pad=(high-low)*.1||.01
  host.innerHTML=`<div class="legend"><b>${esc(unit)}</b>${lines.map((l,i)=>`<span style="--c:var(--c${i})"><svg width="21" height="8"><path d="M0 4H21" stroke="currentColor" stroke-width="1"/></svg>${esc(l.name)} ${l.key?change(l.delta,l.key):''}${l.key&&lines.length>1?`<button data-remove="${l.key}" aria-label="移除${l.name}"></button>`:''}</span>`).join('')}</div><canvas role="img" aria-label="${esc(lines.map(l=>l.name).join('、')+' '+dates[0]+' 至 '+dates.at(-1))}"></canvas><div class="end-layer"></div><output hidden></output>`
  const c=host.querySelector('canvas'),tip=host.querySelector('output')
  const xIndex=new Map(dates.map((d,i)=>[d,i]))
  const ctx=c.getContext('2d')
  let hovered=null
  const suffix=unit.includes('%')?'%':unit.replace(/^价格走势（(.+)）$/,'$1')
  const showTip=d=>{
    const cells=lines.map((line,i)=>{
      const v=line.points.find(point=>point[0]===d)?.[1]
      const digits=line.key && !unit.startsWith('区间') && Number.isFinite(v)
        ? formatPrice(v,line.key).split('.')[1]?.length??2 : 2
      const value=Number.isFinite(v)?number(v,digits)+(suffix==='%'?'':' ')+suffix:'—'
      const name=lines.length>1?`<span style="--swatch:var(--c${i})">${esc(line.name)}</span>`:''
      const raw=line.prices?.find(point=>point[0]===d)?.[1]
      const rawText=Number.isFinite(raw)?`<small>${esc(price(line.key,raw)+' '+(assets[line.key]?.unit||''))}</small>`:''
      return `<div>${name}<strong>${esc(value)}</strong>${rawText}</div>`
    })
    tip.innerHTML=`<time>${esc(d)}</time>${cells.join('')}`
    tip.hidden=false
  }
  function draw(hover=-1){
    const w=c.clientWidth,h=c.clientHeight,dpr=devicePixelRatio
    if(!w)return
    c.width=w*dpr;c.height=h*dpr;ctx.scale(dpr,dpr)
    const left=12,right=w-84
    const colors=palette()
    const bar=mode==='bar'
    const step=(right-left)/Math.max(1,dates.length-(bar?0:1))
    const x=i=>left+step*(bar?i+.5:dates.length===1?.5:i)
    const y=v=>12+(h-42)*(high+pad-v)/(high-low+2*pad)
    const style=getComputedStyle(host)
    const ends=lines.flatMap(({name,key,points},i)=>{
      if(name==='20% 阈值')return []
      const [d,v]=points.at(-1)
      const value=unit.startsWith('价格')?price(key,v):
        (unit.startsWith('区间')&&v>0?'+':'')+number(v,2)+(suffix==='%'?'%':suffix==='BP'?' BP':'')
      const fresh=panels[host.closest('section')?.id]?.range.value!=='custom' &&
        !name.includes('含上期数据') && snapshot.quotes[key]?.dataStatus!=='stale' && Date.parse(d)>=Date.now()-4*day
      return [{name,d,value,fresh,i,px:x(xIndex.get(d)),py:y(v)}]
    }).sort((a,b)=>a.py-b.py)
    let prev=-12
    for(const [i,e] of ends.entries()){
      e.top=Math.max(prev+23,Math.min(e.py,h-32-23*(ends.length-i-1)))
      prev=e.top
      ctx.setLineDash([2,4]);ctx.strokeStyle=colors[e.i];ctx.globalAlpha=.55
      ctx.beginPath();ctx.moveTo(left,e.py);ctx.lineTo(right,e.py);ctx.stroke()
    }
    ctx.globalAlpha=1;ctx.setLineDash([])
    if(hover<0){
      const layer=host.querySelector('.end-layer')
      layer.style.top=c.offsetTop+'px'
      layer.innerHTML=ends.map(e=>`<span style="--series:var(--c${e.i})">
        <i class="end-dot${e.fresh?' live':''}" style="left:${e.px}px;top:${e.py}px"></i>
        <b class="end-label" aria-label="${esc(e.name+' '+e.d+' '+e.value)}" style="top:${e.top}px">${esc(e.value)}</b></span>`).join('')
    }
    ctx.font='11px system-ui';ctx.fillStyle=style.getPropertyValue('--muted')
    for(let i=0;i<=4;i++){
      const v=low+(high-low)*i/4
      if(i&&low===high)break
      ctx.strokeStyle=style.getPropertyValue('--line')
      ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke()
      if(!ends.some(e=>Math.abs(e.top-y(v))<18))ctx.fillText(number(v,unit.includes('元')&&high-low<.1?4:Math.abs(v)>100?0:2),right+10,y(v)+4)
    }
    if(low<=0&&high>=0){ctx.fillRect(left,y(0),right-left,.7)}
    ctx.textAlign='center'
    const ticks=Math.min(w<480?4:7,dates.length)
    for(let i=0;i<ticks;i++){
      const j=Math.round(i*(dates.length-1)/Math.max(1,ticks-1))
      ctx.fillText(dates[j].slice(-5),Math.max(20,x(j)),h-5)
    }
    if(hover>=0){
      ctx.fillStyle=style.getPropertyValue('--accent')
      ctx.globalAlpha=.11
      const band=Math.min(70,Math.max(12,step))
      ctx.fillRect(x(hover)-band/2,0,band,h-25)
      ctx.globalAlpha=.65
      ctx.fillRect(x(hover),0,1,h-25)
      ctx.globalAlpha=1
    }
    lines.forEach(({points},i)=>{
      ctx.setLineDash([]);ctx.strokeStyle=ctx.fillStyle=colors[i];ctx.lineWidth=1;ctx.lineJoin='round'
      ctx.beginPath()
      let prev=-2
      points.forEach(([d,v],j)=>{
        const idx=xIndex.get(d),a=x(idx),b=y(v)
        if(bar){
          const width=Math.min(42,step*.55)
          ctx.fillStyle=idx===hover?style.getPropertyValue('--accent'):colors[i]
          ctx.fillRect(a-width/2,y(0),width,b-y(0))
          return
        }
        const gap=idx!==prev+1||Date.parse(d)-Date.parse(points[j-1]?.[0])>5*day
        if(gap)ctx.moveTo(a,b)
        else ctx.lineTo(a,b)
        if(gap||j===points.length-1)ctx.fillRect(a-2,b-2,4,4)
        prev=idx
      })
      ctx.stroke()
      if(mode==='area'&&points.length===dates.length&&points.length>1&&points.every(([d],i)=>!i||Date.parse(d)-Date.parse(points[i-1][0])<=day)){
        ctx.lineTo(x(dates.length-1),h-30);ctx.lineTo(left,h-30);ctx.globalAlpha=.1;ctx.fill();ctx.globalAlpha=1
      }
    })
    if(!bar && hover>=0)lines.forEach(({points},i)=>{
      const point=points.find(([d])=>d===dates[hover])
      if(!point)return
      ctx.setLineDash([]);ctx.beginPath()
      ctx.arc(x(hover),y(point[1]),5,0,Math.PI*2)
      ctx.fillStyle=colors[i];ctx.fill()
      ctx.strokeStyle=style.getPropertyValue('--paper');ctx.stroke()
    })
    c.onpointerdown=c.onpointermove=e=>{
      const d=dates[Math.max(0,Math.min(dates.length-1,Math.round((e.offsetX-left)/step-(bar ? .5 : 0))))]
      if(hovered!==d){
        hovered=d
        draw(xIndex.get(d))
        showTip(d)
        chartTick()
      }
      const px=x(xIndex.get(d))
      const offset=px+tip.offsetWidth+14>w?px-tip.offsetWidth-14:px+14
      tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,offset))+'px'
      tip.style.top=c.offsetTop+Math.max(0,e.offsetY<h/2?h-tip.offsetHeight-10:10)+'px'
    }
    c.onpointerleave=c.onpointercancel=()=>{hovered=null;tip.hidden=true;draw()}
  }
  host.redraw=draw;draw()
}
const observer=new ResizeObserver(items=>items.forEach(({target})=>target.redraw?.()))
const ranges={
  stocks:[['近1月',30],['1日',1],['近7日',7],['5日',5],['3月',90],['1年',365]],
  crypto:[['近7日',7],['30日',30],['90日',90]],
  cnrates:[['近1年',365],['3年',1095]],rates:[['近3月',90],['1月',30],['1年',365]],
  macro:[['近3年',1095],['1年',365],['5年',1825],['10年',3650]],
  news:[['今日',0],['1小时','hour'],['24小时','24h'],['7日',6]],
  calendar:[['今日',0],['明日','tomorrow'],['本周','week'],['下周','next']],
  alerts:[['近30日',30],['7日',7],['90日',90],['1年',365]],
  predictions:[['最新快照',0]],chart:[['最新',0]]
}
const initial={stocks:['SP500','NASDAQ','DOW'],crypto:['BTC'],oil:['XAUUSD'],fx:['DEXCHUS'],rates:['DGS10'],chart:['SHANGHAI','SP500','BTC']}
function applyRange(p){
  const v=p.range.value
  let end=today(),start=end
  if(v==='custom')return
  if(v==='tomorrow')start=end=shift(end,1)
  else if(v==='next'||v==='week'){
    start=shift(end,(v==='next'?7:0)-(new Date(end).getUTCDay()+6)%7);end=shift(start,6)
  }else if(v==='hour'||v==='24h')start=shift(end,-1)
  else start=shift(end,-Number(v))
  p.start.value=start;p.end.value=end
}
function initPanel(el){
  const id=el.id
  const p=panels[id]={el,id,keys:[...(initial[id]||[])],revision:0}
  const options=ranges[id]||[['近1月',30],['1日',1],['7日',7],['3月',90],['1年',365]]
  const filters={cnrates:['10年国债','M1同比','M2同比'],stocks:['全部','美洲','亚太'],macro:['中国','美国'],news:['全部','高影响','突发']}
  const head=document.createElement('div')
  head.className='head'
  head.append(el.querySelector('h2'))
  el.querySelector('.handles').after(head)
  head.insertAdjacentHTML('beforeend',`<div class="tools">
  ${filters[id]?`<select class="category" aria-label="分类">${filters[id].map(t=>'<option>'+t+'</option>').join('')}</select>`:''}
  <select class="range" aria-label="选择日期">${options.map(([n,v])=>`<option value="${v}">${n}</option>`).join('')}<option value="custom">自定义</option></select>
  <button class="ai" aria-expanded="false">✦ AI 总结</button></div>`)
  head.insertAdjacentHTML('afterend',`<div class="dates" hidden><input type="date" aria-label="起日"> 至 <input type="date" aria-label="止日"></div>`)
  el.insertAdjacentHTML('beforeend','<div class="coverage"></div><div class="plot"></div><div class="body"></div><aside hidden></aside>')
  for(const k of ['range','category','dates','ai','plot','body','coverage'])p[k]=el.querySelector('.'+k)
  p.aside=el.querySelector('aside')
  ;[p.start,p.end]=all('input',p.dates)
  if(id!=='calendar')p.start.max=p.end.max=today()
  if(id==='rates')head.querySelector('.tools').insertAdjacentHTML('afterbegin','<span>走势区间</span>')
  if(id==='chart'||id==='predictions'){p.dates.childNodes[1].textContent='截至 ';p.start.hidden=true}
  if(id==='alerts')head.querySelector('.tools').hidden=true
  if(id==='chart')initComparison(p)
  applyRange(p)
  p.range.onchange=()=>{p.dates.hidden=p.range.value!=='custom';applyRange(p);update(p)}
  p.dates.onchange=()=>update(p)
  if(p.category)p.category.onchange=()=>{p.sortBy=null;if(id==='stocks')p.keys=stockList(p).slice(0,3).map(a=>a[0]);update(p)}
  if(lists[id]){
    el.classList.add('market-panel')
    head.insertAdjacentHTML('afterend','<div class="focus" hidden></div>')
    p.ai.insertAdjacentHTML('beforebegin','<button data-compare>＋ 添加对比</button>')
  }
  if(id==='rates'){
    const tabs=document.createElement('div')
    tabs.className='segments rate-tabs'
    tabs.setAttribute('role','group')
    tabs.setAttribute('aria-label','美债期限与政策利率')
    for(const [key,name] of lists.rates){
      const b=document.createElement('button')
      b.value=key
      b.textContent=name
      b.onclick=()=>{
        const period=p.range.value==='custom'?'start='+p.start.value+'&end='+p.end.value:'range='+p.range.value
        history.replaceState(null,'','#rates/'+key+'?'+period)
        changeKeys(p,[key])
      }
      tabs.append(b)
    }
    el.querySelector('.focus').before(tabs)
    p.rateTabs=tabs
  }
  p.ai.onclick=()=>summary(p)
  observer.observe(p.plot)
}
function stockList(p){
  const region=p.category.value==='亚太'?asiaItems:p.category.value==='美洲'?usItems:lists.stocks
  return lists.stocks.filter(item=>region.includes(item)&&snapshot?.quotes[item[0]])
}
function table(p,labels,entries){
  const box=document.createElement('div')
  box.className='scroll'
  if(!entries.length){p.body.insertAdjacentHTML('beforeend','<p>该区间暂无数据</p>');return}
  box.innerHTML=`<table><thead><tr>${labels.map(t=>`<th><button>${t}</button></th>`).join('')}</tr></thead><tbody>${entries.map(([key,...cells])=>`<tr data-key="${esc(key)}">${cells.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  p.body.append(box)
  all('thead button',box).forEach((b,i)=>b.onclick=()=>{
    const dir=b.dataset.dir==='1'?-1:1
    b.dataset.dir=dir
    const rows=all('tbody tr',box)
    const get=r=>r.cells[i].querySelector('[data-value]')?.dataset.value || r.cells[i].querySelector('time')?.dateTime || r.cells[i].textContent.replaceAll(',','')
    rows.sort((a,b)=>dir*(i&&!a.cells[i].querySelector('time')&&Number.isFinite(parseFloat(get(a)))&&Number.isFinite(parseFloat(get(b)))?parseFloat(get(a))-parseFloat(get(b)):get(a).localeCompare(get(b),'zh')))
    if(lists[p.id])p.sortBy={i,dir,order:rows.map(r=>r.dataset.key)}
    box.querySelector('tbody').append(...rows)
  })
  if(p.sortBy){
    const b=all('thead button',box)[p.sortBy.i]
    if(b){
      b.dataset.dir=p.sortBy.dir
      const order=new Map(p.sortBy.order.map((k,i)=>[k,i]))
      const rows=all('tbody tr',box)
      rows.sort((a,b)=>(order.get(a.dataset.key)??Infinity)-(order.get(b.dataset.key)??Infinity))
      box.querySelector('tbody').append(...rows)
    }
  }
}
function periodChanges(k,q,r,h){
    const d=new Date(r.date)
    const month=n=>{
      const t=new Date(d);t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()-n)
      t.setUTCDate(Math.min(d.getUTCDate(),new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate()))
      return iso(t)
    }
    const targets=[shift(r.date,-1),shift(r.date,-(d.getUTCDay()||7)),shift(r.date,-7),shift(r.date,-14),...[1,3,6,12].map(month),(d.getUTCFullYear()-1)+'-12-31']
    return r.date===q.asOf?['1D','WTD','7D','14D','1M','3M','6M','1Y','YTD'].map(t=>q.returns[t]):targets.map(t=>{
      const v=h.filter(([dt])=>dt<=t).at(-1)?.[1]
      return v?100*(isRate(k)?r.value-v:r.value/v-1):null
    })
}

const domestic=new Set(['SHANGHAI','SHENZHEN','CHINEXT','CSI300','STAR50','HSI','CN_SEMI'])
function initComparison(p){
  p.groups=[
    ['国内',asiaItems.filter(([k])=>domestic.has(k))],
    ['海外',[...usItems,...asiaItems.filter(([k])=>!domestic.has(k)),...lists.rates,...lists.fx,...lists.oil]],
    ['加密',cryptoItems]
  ].map(([name,items],i)=>({name,items,key:p.keys[i],enabled:true}))
  const controls=document.createElement('div')
  controls.className='segments groups'
  controls.setAttribute('role','group')
  controls.setAttribute('aria-label','对比市场')
  p.el.querySelector('.tools').prepend(controls)
  for(const group of p.groups){
    const b=document.createElement('button')
    b.textContent=group.name
    b.setAttribute('aria-pressed',true)
    b.onclick=()=>{
      if(group.enabled&&p.keys.length===1)return notify('至少保留一组')
      group.enabled=!group.enabled
      b.setAttribute('aria-pressed',group.enabled)
      p.keys=p.groups.filter(g=>g.enabled).map(g=>g.key)
      update(p)
    }
    controls.append(b)
  }
}
function renderComparison(p,rows,changes){
  // Only compare lengths on the same scale for like units.
  for(const group of p.groups.filter(g=>g.enabled)){
    const k=group.key, r=rows[k], values=changes.get(k)
    const column=document.createElement('div')
    column.className='comparison'
    const tabs=document.createElement('div')
    tabs.className='segments instruments'
    tabs.setAttribute('role','group')
    tabs.setAttribute('aria-label',group.name+'资产')
    for(const [key,name] of group.items){
      const b=document.createElement('button')
      b.value=key
      b.textContent=name.replace(' / USDT','')
      b.disabled=!snapshot.quotes[key]
      b.setAttribute('aria-pressed',key===k)
      b.onclick=()=>{
        if(key===k)return
        group.key=key
        p.keys=p.groups.filter(g=>g.enabled).map(g=>g.key)
        const scrollTop=window.scrollY
        const scrollLeft=tabs.scrollLeft
        update(p).then(()=>{
          const replacement=Array.from(p.body.querySelectorAll('.comparison button')).find(button=>button.value===key)
          if(!replacement)return
          replacement.parentElement.scrollLeft=scrollLeft
          replacement.focus({preventScroll:true})
          window.scrollTo({top:scrollTop,behavior:'instant'})
        })
      }
      tabs.append(b)
    }
    column.append(tabs)
    column.insertAdjacentHTML('beforeend',`<h3>${group.name} · ${esc(assets[k].name)}</h3>`)
    if(!values)column.insertAdjacentHTML('beforeend','<p>暂无该日及之前的快照</p>')
    else{
      const max=Math.max(...Array.from(changes).filter(([key])=>isRate(key)===isRate(k)).flatMap(([,v])=>v.filter(Number.isFinite).map(Math.abs)))||1
      column.insertAdjacentHTML('beforeend',`<div class="period-price">${price(k,r.value)} ${esc(assets[k].unit)} <small>${esc(r.date)}${r.status==='fallback'?' · 上期':''}</small></div>`+
        values.map((v,i)=>`<div class="bar"><span>${periods[i]}</span><div><i style="left:${50+Math.min(v||0,0)*50/max}%;width:${50*Math.abs(v||0)/max}%" class="${v<0?'down':'up'}"></i></div><span>${change(v,k)}</span></div>`).join(''))
    }
    p.body.append(column)
    const selected=tabs.querySelector('[aria-pressed=true]')
    tabs.scrollLeft=selected.offsetLeft-(tabs.clientWidth-selected.offsetWidth)/2

  }

}
async function market(p,rev){
  const {id,keys}=p
  const items=id==='stocks'?stockList(p):id==='chart'?keys.map(k=>[k,assets[k].name]):lists[id]
  const quotes=snapshot.quotes
  const list=items.filter(([k])=>Number.isFinite(quotes[k]?.price))
  const results=await Promise.all(list.map(([k])=>seriesFor(k)))
  if(p.revision!==rev)return
  p.plot.replaceChildren();p.plot.redraw=null;p.body.replaceChildren()
  const rows={},lines=[]
  let start=p.start.value,end=p.end.value
  if(p.range.value!=='custom'&&id!=='chart'){
    const dates=list.filter(([k])=>keys.includes(k)).map(([k])=>quotes[k].asOf).sort()
    end=dates.at(-1)||end
    start=shift(end,-Number(p.range.value))
  }
  for(const [i,[k]] of list.entries()){
    const q=quotes[k]
    const hist=(results[i]||[]).filter(([d])=>(p.range.value!=='custom'||d<=end)&&d<q.asOf)
    if(q.asOf<=end||p.range.value!=='custom')hist.push([q.asOf,q.price])
    const pts=hist.filter(([d])=>d>=start)
    if(p.range.value==='1')pts.splice(0,pts.length,...hist.slice(-2))
    const [date,value]=(id==='chart'?hist:pts).at(-1)||[]
    const delta=pts.length>1&&pts[0][1]?(isRate(k)?100*(value-pts[0][1]):100*(value/pts[0][1]-1)):null
    rows[k]={date,value,status:q.dataStatus==='stale'?'fallback':'ok',pts,delta}
  }
  const observed=keys.flatMap(k=>rows[k]?.pts.map(a=>a[0])||[]).sort()
  p.coverage.textContent=observed.length?'实际覆盖 '+observed[0]+' 至 '+observed.at(-1)+' · 日度观测':'所选 '+start+' 至 '+end

  if(id==='chart'){
    p.coverage.textContent=''
    const changesByKey=new Map()
    for(const [i,[k]] of list.entries()){
      const r=rows[k]
      if(r?.date)changesByKey.set(k,periodChanges(k,quotes[k],r,results[i]||[]))
    }
    renderComparison(p,rows,changesByKey)
    return
  }
  if(id==='rates')renderMarkets(Object.fromEntries(Object.entries(rows).filter(([,r])=>r.date)))
  const common=marketPlot(p,rows,lines)
  if(results.includes(null))p.coverage.insertAdjacentHTML('beforeend',' 历史加载失败 <button class="retry">重试</button>')
  if(activePanel===p&&keys.length&&p.range.value!=='custom')related(p,start,end)
  if(id==='rates'){
    if(lines.length)plot(p.plot,lines,'收益率 / 利率 %')
    const two=new Map(rows.DGS2?.pts||[])
    const points=(rows.DGS10?.pts||[]).filter(([d])=>two.has(d)).map(([d,v])=>[d,100*(v-two.get(d))])
    const extra=document.createElement('div')
    extra.className='plot secondary'
    p.body.prepend(extra)
    const label='10 年 − 2 年利差'
    if(points.length>=2){
      const stale=[rows.DGS2,rows.DGS10].some(r=>r.status==='fallback')
      plot(extra,[{name:label+(stale?'（含上期数据）':''),points}],'BP','spread')
      observer.observe(extra)
    }else{
      const last=points.length?points[0][0]+' · '+number(points[0][1])+' BP · ':''
      extra.textContent=label+' · '+last+'同日观测不足两期，暂无趋势线。'
    }
  }
  if(id==='crypto'){
    const g=snapshot.crypto?.global
    if(g&&p.range.value!=='custom')p.body.innerHTML=`<p>总市值 ${formatUsdCompact(g.marketCapUsd)} ${change(g.marketCapChange24h,'BTC')} · 24h 成交额 ${formatUsdCompact(g.volume24hUsd)} · BTC / ETH 市占率 ${number(g.btcDominance)}% / ${number(g.ethDominance)}%</p>`
  }
  if(id==='crypto'||id==='oil'){
    const note=document.createElement('small')
    note.textContent=rateNote()
    p.body.append(note)
  }
  if(id==='crypto'&&snapshot.capsAsOf){
    const note=document.createElement('p')
    note.className='meta'
    note.textContent='市值来源 CoinGecko · 抓取于 '+time(snapshot.capsAsOf)+'（北京）'
    p.body.append(note)
  }
  if(id==='fx'){
    const ranking=snapshot.moneyRanking
    const note=document.createElement('p')
    note.className='meta'
    note.textContent=ranking
      ? ranking.year+' 年广义货币规模（美元） · '+ranking.count+' 个有数据的货币区中前十 · 1 单位外币兑人民币'
      : '广义货币排名暂缺 · 1 单位外币兑人民币'
    p.body.append(note)
  }
  quoteTable(p,items,rows,common)
}
function topicName(category){
  return String(category||'快讯').split(/[·・]/).at(-1).trim().replace('政策','地缘')
}
function other(p){
  const {id,body,start,end}=p
  const inRange=d=>d>=start.value&&d<=end.value
  const periodDate=d=>d.replace(/^(\d{4})(?:[- ]?Q|年第(?:1-)?)([1-4])(?:季度)?$/,(_,y,q)=>y+'-'+String(q*3).padStart(2,'0')).slice(0,7)+'-01'
  p.coverage.textContent=start.value+' 至 '+end.value
  if(id==='cnrates'){
    const label=p.category.value
    const bond=label==='10年国债'
    const series=bond?snapshot.cnTreasury:(snapshot.macro?.[label==='M1同比'?'CN_M1':'CN_M2']?.history)
    const points=(series||[]).filter(([date,value])=>inRange(date.length===7?date+'-01':date)&&Number.isFinite(value))
    p.coverage.textContent=bond?'10 年期中国国债收益率 · 东方财富':'货币供应量同比 · 月度'
    if(points.length){
      plot(p.plot,[{name:label,points}],'%')
    }else body.textContent='所选区间暂无已核实数据'
  }
  if(id==='news'){
    const source=p.linked?matchingNews(newsData,p.linked.keys):newsData
    const news=source.filter(n=>n.url?.startsWith('https://')&&(p.linked?beijing(n.published)>=p.linked.start&&beijing(n.published)<=p.linked.end:inRange(beijing(n.published))))
    p.el.querySelector('.periods').hidden=!!p.linked
    p.el.querySelector('h2').textContent=p.linked?'相关快讯':'市场快讯'
    if(p.linked)p.coverage.innerHTML=esc(p.linked.keys.map(k=>assets[k].name).join('、')+' · '+p.linked.start+' — '+p.linked.end)+' <button data-unlink>查看全部</button>'
    const min=p.linked?-Infinity:Date.now()-({'hour':3600000,'24h':day}[p.range.value]||Infinity)
    const items=news.filter(n=>Date.parse(n.published)>=min&&(!p.high.checked||n.importance==='high')&&(p.category.value==='全部'||/突发|快讯/.test(n.title+n.category))&&(!p.topic.value||p.topic.value===n.category))
    body.innerHTML=items.length?'<div class="feed">'+items.map(n=>`<article><time>${time(n.published).slice(-8,-3)}</time><div><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(english?n.title:n.titleZh||n.title)} ↗</a>${n.summary?'<p>'+esc(n.summary)+'</p>':''}<small>${n.importance==='high'?'<b class="news-tag important">重磅</b>':''}<span class="news-tag">${esc(topicName(n.category))}</span> ${beijing(n.published)}${n.status==='fallback'?' · 上期':''}</small></div></article>`).join('')+'</div>':p.linked?'暂无相关快讯':'该区间暂无符合条件的快讯'
  }
  if(id==='calendar'){
    body.innerHTML=(snapshot.calendar||[]).filter(e=>inRange(beijing(e.start))).map(e=>`<details><summary>${time(e.start)} · ${esc(e.title)}</summary>来源未提供历史、实际与预期对比</details>`).join('')||'所选日期暂无已核实日程　<button data-week>本周 →</button>'
  }
  if(id==='predictions'){
    const items=(snapshot.predictions||[]).filter(e=>Date.parse(e.end)>Date.now()&&Date.now()-Date.parse(e.fetched)<21600000&&Number.isFinite(e.probability)&&/^[\w-]+$/.test(e.slug)&&beijing(e.fetched)===end.value)
    items.sort((a,b)=>Date.parse(a.end)-Date.parse(b.end))
    p.coverage.textContent='按合约截止时间从近到远排列 · 北京时间 · 最近 6 小时内的快照'
    table(p,['合约事件','发生概率','截止时间','24 小时变化'],items.map(e=>{
      const close=new Date(Date.parse(e.end)+8*3600000).toISOString().slice(0,16).replace('T',' ')
      const pct=number(e.probability*100,1)+'%'
      return [e.slug,`<a title="${esc(e.question)}" href="https://polymarket.com/event/${e.slug}">${esc(english?e.question:e.titleZh||contractTitle(e.question))}</a>`,
        `<span class="chance"><span class="prob-track" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,e.probability*100))}%"></i></span>${pct}</span>`,
        `<time datetime="${new Date(e.end).toISOString()}">${close}</time>`,
        change(Number.isFinite(e.change)?e.change*100:null,'probability')]
    }))
  }
  if(id==='macro'){
    const rows=(p.category.value==='中国'?macroCnOrder:macroUsOrder).map(k=>snapshot.macro?.[k]).filter(Boolean)
    const data=rows.map(m=>[m,(m.history||[]).filter(([d])=>inRange(periodDate(d)))]).filter(([,h])=>h.length)
    const pair=data.find(([m])=>m.id===p.macro)||data[0]
    if(pair)p.coverage.textContent='实际覆盖 '+pair[1][0][0]+' 至 '+pair[1].at(-1)[0]+' · 按统计期'
    if(pair)plot(p.plot,[{name:pair[0].name,points:pair[1]}],pair[0].unit,'bar')
    table(p,['指标 / 统计期','实际','前值','较上期','预期','公布日','走势'],data.map(([m,h])=>[m.id,`<button class="asset macro-asset" data-macro-id="${m.id}">${esc(m.name)}</button><small>${esc(h.at(-1)[0])}</small>`,formatMacroValue({...m,value:h.at(-1)[1]}),formatMacroValue({...m,value:h.at(-2)?.[1]??(h.at(-1)[0]===m.period?m.previous:null)}),h.at(-1)[0]===m.period?formatMacroChange(m):'—','—','—',`<button data-series="${m.id}">查看走势</button>`]))
    all('[data-series]',body).forEach(b=>b.onclick=()=>{p.macro=b.dataset.series;update(p)})
  }
  if(id==='alerts'){
    const a=snapshot.alerts||{}
    const evidence=(a.evidence||[]).filter(e=>inRange(e.date))
    const status=end.value===today()&&Date.now()-Date.parse(snapshot.updated)<day&&({monitoring:'监测中',triggered:'已触发',reversed:'已逆转'})[a.oil]||'待核实'
    if(evidence.length)plot(p.plot,[...['DCOILWTICO','DCOILBRENTEU'].map(k=>({name:assets[k].name,points:evidence.map(e=>[e.date,e.values[k].drawdown])})),{name:'20% 阈值',points:evidence.map(e=>[e.date,20])}],'回撤 %')
    body.innerHTML=`<div class="signals">
      <article><h3>原油持续回撤 <span data-state="${status}">${status}</span></h3>
        <p>WTI 与布伦特连续 5 个有效交易日均较各自 90 日高位回撤至少 20%。</p>
        <div class="oil-events"></div></article>
      <article><h3>美联储快速降息 <span>待核实</span></h3>
        <p>单次降息至少 50 BP，或连续会议累计降息至少 75 BP。</p>
        <small>缺少逐次<a href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm">会议决议</a>。</small></article>
      <article><h3>主要央行同步宽松 <span>待核实</span></h3>
        <p>60 天内至少三家主要央行实施实质性宽松。</p>
        <small>美、欧、英、日、中政策记录尚不完整。</small></article>
    </div><small>信号不代表市场必然见底。</small>`
    if(evidence.length)table(p,['观测日','WTI 回撤','布伦特回撤'],evidence.map(e=>[e.date,esc(e.date),number(e.values.DCOILWTICO.drawdown)+'%',number(e.values.DCOILBRENTEU.drawdown)+'%']))
    for(const h of snapshot.alertHistory||[])if(inRange(h.date))body.querySelector('.oil-events').insertAdjacentHTML('beforeend',`<p>${esc(h.date)} 原油 · ${{triggered:'触发',monitoring:'监测中',reversed:'逆转'}[h.status]||'待核实'}</p>`)
  }
}
// Reuse the existing selection and change handlers for navigation and filters.
function segment(select){
  const group=document.createElement('div')
  group.className='segments '+(select.classList.contains('range')?'periods':'regions')
  group.setAttribute('role','group')
  group.setAttribute('aria-label',select.getAttribute('aria-label'))
  const options=Array.from(select.options)
  if(options.every(o=>Number.isFinite(+o.value)||o.value==='custom')){
    options.sort((a,b)=>(+a.value||Infinity)-(+b.value||Infinity))
  }
  for(const option of options){
    const button=document.createElement('button')
    button.textContent=option.textContent.replace(/^近/,'')
    button.value=option.value
    button.onclick=()=>{
      if(select.value===button.value)return
      select.value=button.value
      select.dispatchEvent(new Event('change',{bubbles:true}))
    }
    group.append(button)
  }
  select.hidden=true
  select.after(group)
  return ()=>{
    for(const b of group.children)b.setAttribute('aria-pressed',b.value===select.value)
  }
}
async function update(p){
  p.syncSegments?.forEach(sync=>sync())
  p.syncTopic?.()
  const rev=++p.revision
  if(p.rateTabs)for(const b of p.rateTabs.children){
    b.disabled=!Number.isFinite(snapshot.quotes[b.value]?.price)
    b.setAttribute('aria-pressed',p.keys.includes(b.value))
  }
  describe(p)
  if(lists[p.id]&&(!p.keys.length||p.range.value==='custom'))related(p)
  p.controller?.abort()
  p.result=null
  if(!p.aside.hidden){
    if(summaryEndpoint)p.aside.innerHTML='数据已变化，重新总结 <button class="again">重新总结</button>'
    else renderModuleSummary(p)
  }
  const extra=p.body.querySelector('.secondary')
  if(extra)observer.unobserve(extra)
  if(!lists[p.id] && p.id!=='chart'){p.plot.replaceChildren();p.plot.redraw=null;p.body.replaceChildren()}
  p.coverage.textContent='正在载入…'

  if(p.start.hidden)p.start.value=p.end.value
  if(!p.start.value||!p.end.value||p.start.value>p.end.value||(p.id!=='calendar'&&p.end.value>today())){
    p.coverage.textContent='请选择有效日期，起日不得晚于止日，历史不可选未来';return
  }
  try{
    if(lists[p.id]||p.id==='chart')await market(p,rev)
    else other(p)
  }catch(err){
    console.error(err)
    if(rev===p.revision)p.coverage.innerHTML='加载失败 <button class="retry">重试</button>'
  }
}
// Only use a configured same-origin server. Never put credentials in the client.
let summaryEndpoint=''
function renderModuleSummary(p){
  const b=snapshot?.briefing
  const bValid=b&&Number.isFinite(Date.parse(b.generatedAt))&&Date.now()-Date.parse(b.generatedAt)<25*3600000
  const text=bValid&&typeof b.modules?.[p.id]==='string'?b.modules[p.id].trim():''
  if(text){
    const who=(b.providerName||b.provider||'AI')+(b.model?' ('+b.model+')':'')
    const statusLabel=b.status==='fallback'?' · 沿用上期':b.status==='cached'?' · 3小时内缓存':''
    const customNote=p.range&&p.range.selectedIndex!==0
      ?'<div class="ai-note">注：展示基于最新快照的每 3 小时定期 AI 总结，非当前自定义历史区间实时重算。</div>'
      :''
    p.aside.innerHTML=`<div class="ai-meta">✦ ${esc(who)} · 更新于 ${esc(time(b.generatedAt).slice(0,-3))}（北京）${statusLabel}</div>${customNote}<p class="ai-text">${esc(text)}</p><div class="ai-foot"><small>${esc(b.disclaimer||'仅供参考，不构成投资建议。')}</small></div>`
    if(!$('#briefing').hidden){
      const link=document.createElement('a')
      link.href='#briefing'
      link.textContent='查看全市场 AI 研判 ↗'
      link.onclick=e=>{e.preventDefault();navigate(link.hash,true)}
      p.aside.querySelector('.ai-foot').append(link)
    }
    return true
  }
  p.aside.textContent='模块 AI 总结未启用（请在后台配置 AI_API_KEY / DEEPSEEK_API_KEY）。'
  if(!$('#briefing').hidden){
    const link=document.createElement('a')
    link.href='#briefing'
    link.textContent=' 查看全市场 AI 研判 ↗'
    link.onclick=e=>{e.preventDefault();navigate(link.hash,true)}
    p.aside.append(link)
  }
  return false
}
async function summary(p,retry=false){
  if(!retry&&!p.aside.hidden){
    p.ai.focus()
    p.controller?.abort()
    p.aside.hidden=true;p.ai.setAttribute('aria-expanded',false);return
  }
  p.aside.hidden=false;if(p.id!=='news')p.ai.textContent='收起分析';p.ai.setAttribute('aria-expanded',true)
  requestAnimationFrame(()=>{if(p.aside.getBoundingClientRect().bottom>innerHeight)p.aside.scrollIntoView({block:'center'})})
  if(!summaryEndpoint){
    renderModuleSummary(p)
    return
  }
  if(p.result&&!retry){p.aside.textContent=p.result;p.aside.insertAdjacentHTML('beforeend',' <button class="again">重新生成</button>');return}
  const rev=p.revision
  const title=p.el.querySelector('h2').textContent
  const facts=p.body.querySelector('table')?all('tbody tr',p.body).filter(r=>!lists[p.id]||p.keys.includes(r.dataset.key)).map(r=>all('td',r).map(c=>c.innerText)):p.body.innerText.slice(0,6000)
  if(!facts.length||facts.includes('暂无')||p.coverage.textContent.includes('失败')){p.aside.textContent='可用数据不足';return}
  p.aside.textContent='正在分析所选区间…'
  const controller=p.controller=new AbortController()
  const keys=p.keys.map(k=>({id:k,source:snapshot.quotes[k]?.sourceUrl}))
  try{
    const res=await fetch(summaryEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),
      body:JSON.stringify({module:p.id,keys,category:p.category?.value,period:p.coverage.textContent,updated:snapshot.updated,facts})})
    const result=await res.json()
    if(!res.ok||typeof result.summary!=='string'||!result.summary.trim())throw Error()
    if(p.revision===rev&&!controller.signal.aborted){
      p.result=title+' · '+p.keys.map(k=>assets[k].name).join('、')+' · '+p.coverage.textContent+' · 截至 '+time(snapshot.updated)+'\n'+result.summary
      p.aside.textContent=p.result
      p.aside.insertAdjacentHTML('beforeend',' <button class="again">重新生成</button>')
    }
  }catch{
    if(!controller.signal.aborted&&p.revision===rev)p.aside.innerHTML='分析失败 <button class="again">重试</button>'
  }
}
all('main section:not(#overview):not(#briefing):not(#sentiment)').forEach(initPanel)
const news=panels.news
news.topic=document.createElement('select')
news.topic.setAttribute('aria-label','快讯主题')
news.category.after(news.topic)
news.topic.onchange=()=>update(news)
news.category.innerHTML='<option>全部</option><option>突发</option>'
news.topic.insertAdjacentHTML('afterend','<label><input type="checkbox">高影响</label>')
news.high=news.el.querySelector('label input')
for(const p of Object.values(panels)){
  p.syncSegments=[p.category,p.range].filter(Boolean).map(segment)
  p.syncSegments.forEach(sync=>sync())
}
for(const p of Object.values(panels)){
  p.el.querySelector('.head h2')?.after(p.ai)
  p.ai.setAttribute('aria-label','AI 总结')
  p.ai.title='AI 总结'
  p.ai.innerHTML='<span class="ui-icon" style="--icon:url(ai-icon.svg)" aria-hidden="true"></span><span class="ai-label">AI 总结</span>'
}
news.high.onchange=()=>update(news)
initReader()
initPreferences()
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-go],.v5-nav a,.again,.retry')
  if(!b||b.hasAttribute('data-external'))return
  if(!snapshot){if(b.hash==='#daily-brief'){e.preventDefault();main.hidden=false;navigate(b.hash,true)}return}
  e.preventDefault()
  const p=panels[b.closest('section')?.id]
  if(b.matches('.again'))return summary(p,true)
  if(b.matches('.retry'))return update(p)
  all('#map details').forEach(d=>d.open=false)
  const k=b.dataset.go
  const id=Object.keys(lists).find(i=>lists[i].some(([key])=>k===key))
  navigate(k?'#'+id+'/'+k:b.hash,true)
})
window.onpopstate=e=>navigate(location.hash||'#home',false,e.state)
function render(data){
  const initialLoad=!snapshot
  if(snapshot?.updated===data.updated)return
  if(data.fxOrder?.length){
    for(const [k] of lists.fx)if(k!=='DEXCHUS')delete assets[k]
    lists.fx.splice(0,lists.fx.length,...data.fxOrder.map(k=>[k,data.quotes[k].symbol,'元']))
    for(const [k,name] of lists.fx)assets[k]={name,unit:'元'}
    const overseas=panels.chart.groups[1]
    if(!assets[overseas.key]){
      overseas.key='SP500'
      panels.chart.keys=panels.chart.groups.filter(g=>g.enabled).map(g=>g.key)
    }
    overseas.items=[...overseas.items.filter(([k])=>assets[k]&&assets[k].unit!=='元'),...lists.fx]
  }
  const freshQuotes=Object.entries(data.quotes).filter(([k,q])=>assets[k]&&q&&Number.isFinite(q.price)&&q.returns&&Date.parse(q.asOf)<=Date.now()&&Date.now()-Date.parse(q.asOf)<(q.assetType==='crypto'?10:22)*day)
  data={...data,quotes:Object.fromEntries(freshQuotes)}
  const priority='SP500 NASDAQ DOW NASDAQ100 NIKKEI CSI300 SHANGHAI HSI VIX KOSPI RUSSELL SOX SHENZHEN CHINEXT STAR50 SPY QQQ SMH TOPIX KOSDAQ CN_SEMI KR_SEMI DGS10 DGS2 DGS30 DFF DFEDTARU DFEDTARL DGS3MO DGS5 DGS1 DGS6MO DGS1MO XAUUSD DCOILWTICO DCOILBRENTEU XAGUSD GOLD_FUT BTC ETH BNB XRP SOL DOGE'.split(' ')
  const rank=k=>priority.includes(k)?priority.indexOf(k):999
  for(const [id,list] of Object.entries(lists)){
    if(id!=='fx')list.sort(([a],[b])=>(data.caps?.[b]||0)-(data.caps?.[a]||0)||rank(a)-rank(b))
    initial[id]=list.filter(([k])=>data.quotes[k]).slice(0,3).map(([k])=>k)
    if(initialLoad)panels[id].keys=initial[id].slice()
    else if(id==='fx')panels.fx.keys=panels.fx.keys.filter(k=>assets[k])
  }
  readNews(data)
  snapshot=data
  historyCache.clear()
  main.hidden=false;$('#loading').hidden=true
  const now=Date.now()
  const b = data?.briefing
  const bValid = b && b.headline && b.summary && Array.isArray(b.highlights) && b.highlights.length
    && Number.isFinite(Date.parse(b.generatedAt)) && now - Date.parse(b.generatedAt) < 25 * 3600 * 1000
  $('#briefing').hidden = !bValid
  all('nav a[href="#briefing"]').forEach(a=>a.hidden=!bValid)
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
    $('#briefing-meta').textContent = `更新于 ${time(b.generatedAt)}（北京）${statusLabel} · ${b.disclaimer || '仅供参考，不构成投资建议。'}`
  }
  if($('#crypto-history'))observer.unobserve($('#crypto-history'))
  const sentHost = $('#SENTIMENT')
  const sentCards = [['us', data?.sentiment?.us], ['cn', data?.sentiment?.cn], ['crypto', data?.sentiment?.crypto]]
    .filter(([, item]) => item && Number.isFinite(item.score) && item.ratingLabel)
  if (!sentCards.length) {
    sentHost.innerHTML = '<p class="sentiment-empty">暂无可核实恐贪数据</p>'
  } else {
    sentHost.innerHTML = sentCards.map(([key, item]) => {
      const comps = [
        [key==='crypto'?'前一天':'前收盘', item.previousClose],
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
      const factors=(item.components||[]).map(c=>`
        <article class="comp-row">
          <div class="comp-head"><span>${esc(c.name)}</span><b>${c.score.toFixed(1)} · ${esc(c.ratingLabel)}</b></div>
          <div class="comp-bar"><i style="width:${c.score}%;background:${sentimentColor(c.score)}"></i></div>
        </article>`).join('')
      const source=item.sourceUrl?.startsWith('https://')?`<a href="${esc(item.sourceUrl)}">${esc(item.source)} ↗</a>`:esc(item.source)
      return `<div class="sentiment-card">
        <div class="sentiment-head">
          <h3>${esc(item.name)}</h3>
          <small>满分 100</small>
        </div>
        ${sentimentGauge(item.score, item.ratingLabel)}
        <div class="sentiment-hist">${comps}</div>
        <div class="sentiment-foot">
          <small>${source} · ${esc(stamp)}${stale}</small>
        </div>${key==='crypto'?'<div class="plot" id="crypto-history"></div>':`<div class="components" id="components-${key}">${factors}</div>`}
      </div>`
    }).join('')
  }
  renderMap()
  const history=$('#crypto-history')
  if(history){
    plot(history,[{name:'近 30 日',points:data.sentiment.crypto.history}],'分')
    observer.observe(history)
  }
  const prior=news.topic.value
  news.topic.replaceChildren(new Option('全部',''),...[...new Set([...newsData,...(snapshot.news||[])].map(n=>n.category).filter(Boolean))].map(s=>new Option(topicName(s),s)))
  news.topic.value=prior
  if(news.topic.selectedIndex<0)news.topic.selectedIndex=0
  news.el.querySelector('.topics')?.remove()
  news.syncTopic=segment(news.topic)
  news.topic.nextElementSibling.className='segments topics'
  news.syncTopic()
  const loads=[]
  for(const p of Object.values(panels)){
    applyRange(p)
    if(p.id!=='calendar')p.start.max=p.end.max=today()
    if(p!==news||!pendingNews)loads.push(update(p))
  }
  if(initialLoad&&location.hash){
    const hash=location.hash
    if(hash.startsWith('#stocks/')||pageGroups[hash.slice(1)])navigate(hash)
    else Promise.allSettled(loads).then(()=>{if(location.hash===hash)navigate(hash)})
  }
  else if(initialLoad)pageView('home',pageGroups.home)
}
async function refresh(){
  try{
    const response=await fetch('snapshot.json',{cache:'no-store',signal:AbortSignal.timeout(20000)})
    const data=await response.json()
    if(!response.ok||!data.quotes||!Number.isFinite(Date.parse(data.updated))||Date.parse(data.updated)<Date.parse(snapshot?.updated))throw Error()
    render(data)
    save('atlas-data',data)
    $('#status').textContent=(Date.now()-Date.parse(data.updated)>day?'快照陈旧 · ':'数据截至 ')+time(data.updated).slice(-8,-3)+' 北京时间'
  }catch{
    if(snapshot)$('#status').textContent='刷新失败 · 沿用 '+time(snapshot.updated)
    else{$('#loading').innerHTML='行情加载失败 <button>重试</button>';$('#loading button').onclick=refresh}
  }
}
const cache=read('atlas-data',null)
if(location.hash==='#daily-brief'){main.hidden=false;pageView('daily-brief',[])}
if(cache?.quotes){render(cache);$('#status').textContent='缓存 · '+time(cache.updated)}
refresh()
setInterval(refresh,60000)
window.addEventListener('online',refresh)
window.addEventListener('offline',()=>$('#status').textContent='离线 · 已缓存')
new MutationObserver(()=>{all('.plot').forEach(el=>el.redraw?.());drawGlobe()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-mode']})
matchMedia('(prefers-color-scheme: dark)').onchange=()=>{all('.plot').forEach(el=>el.redraw?.());drawGlobe()}

// User preferences remain local. Audio starts only on an explicit interaction.
const toneSwitch=$('#clickTone'), snapSwitch=$('#snapPages')
toneSwitch.checked=read('atlas-tone',true)
snapSwitch.checked=read('atlas-snap',true)
function syncSnap(){
  document.documentElement.classList.toggle('snap-pages',snapSwitch.checked)
}
syncSnap()
snapSwitch.onchange=()=>{syncSnap();save('atlas-snap',snapSwitch.checked)}
toneSwitch.onchange=()=>save('atlas-tone',toneSwitch.checked)
let clickAudio
const haptic=$('#haptic')
haptic.checked=read('atlas-haptic',true)
haptic.onchange=()=>save('atlas-haptic',haptic.checked)
function playTone(soft=false){
  if(!toneSwitch.checked||!window.AudioContext)return
  try{
    clickAudio??=new AudioContext()
    const audio=clickAudio, t=audio.currentTime
    if(audio.state==='suspended')audio.resume().catch(()=>{})
    const osc=audio.createOscillator(), gain=audio.createGain()
    osc.frequency.setValueAtTime(760,t)
    osc.frequency.exponentialRampToValueAtTime(420,t+.04)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(soft ? .012 : .038,t+.004)
    gain.gain.exponentialRampToValueAtTime(.0001,t+.055)
    osc.connect(gain).connect(audio.destination)
    osc.start(t);osc.stop(t+.06)
  }catch{/* Sound is optional. */}
}
document.addEventListener('click',e=>{
  if(e.isTrusted && e.target.closest('button:not(:disabled),nav a,summary,#clickTone'))playTone()
},true)
let lastTick=-Infinity
function chartTick(){
  const now=performance.now()
  if(now-lastTick<90||!navigator.userActivation?.hasBeenActive)return
  lastTick=now
  playTone(true)
  if(haptic.checked && navigator.vibrate){
    try{navigator.vibrate(7)}catch{/* Unsupported on some devices. */}
  }
}
document.addEventListener('pointerover',e=>{
  const mark=e.target.closest('#curve g,.bar,.hist i,.gauge,.spark,.comp-row')
  if(mark&&!mark.contains(e.relatedTarget))chartTick()
})
let curveWidth=0
new ResizeObserver(([entry])=>{
  const width=entry.target.clientWidth
  if(width && width!==curveWidth && curveRows){
    curveWidth=width
    renderMarkets(curveRows)
  }
}).observe($('#curve'))


