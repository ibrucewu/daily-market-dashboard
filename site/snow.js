'use strict';
/* Christmas layer (BW, 2026-12-24): sparse big snowflakes + waving
   Santa popping up from the bottom edge + reindeer sleigh crossing
   right-to-left, modeled on the reference site's timing/scale with
   self-drawn SVG (no borrowed assets). Shown only Dec 24-26
   Asia/Shanghai and only in dark mode (holiday default is dark;
   switching to light removes every effect layer, switching back
   restores it). pointer-events none, disabled under
   prefers-reduced-motion. */
(() => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric'
  }).formatToParts(new Date());
  const month = +parts.find(p => p.type === 'month').value;
  const day = +parts.find(p => p.type === 'day').value;
  if (month !== 12 || day < 24 || day > 26) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const dark = () => {
    const mode = document.documentElement.dataset.mode;
    return mode === 'dark' || (mode !== 'light' && scheme.matches);
  };
  const mobile = () => innerWidth <= 767;

  /* ---------- self-drawn flat SVG: Santa (upper body, waving) ---------- */
  const santaSVG = `
  <svg viewBox="0 0 160 150" width="100%" height="100%" aria-hidden="true">
    <g class="xmas-arm">
      <path d="M118 96 Q140 78 142 52" stroke="#c62828" stroke-width="17" fill="none" stroke-linecap="round"/>
      <circle cx="143" cy="46" r="11" fill="#f6c9a0"/>
      <path d="M136 40 q-4-9 2-12 M144 38 q0-10 6-12 M151 42 q5-8 10-7" stroke="#f6c9a0" stroke-width="5" fill="none" stroke-linecap="round"/>
    </g>
    <path d="M28 150 L38 104 Q80 88 122 104 L132 150 Z" fill="#c62828"/>
    <rect x="74" y="102" width="12" height="48" fill="#fff"/>
    <circle cx="80" cy="66" r="34" fill="#f6c9a0"/>
    <path d="M46 62 Q44 108 80 122 Q116 108 114 62 Q100 84 80 84 Q60 84 46 62Z" fill="#fff"/>
    <ellipse cx="80" cy="80" rx="17" ry="8" fill="#fff"/>
    <circle cx="80" cy="72" r="6" fill="#e89b7a"/>
    <circle cx="67" cy="60" r="3.4" fill="#263238"/>
    <circle cx="93" cy="60" r="3.4" fill="#263238"/>
    <path d="M58 52 q8-5 16-1 M86 51 q8-4 16 1" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="56" cy="70" r="6" fill="#f2a18e" opacity=".65"/>
    <circle cx="104" cy="70" r="6" fill="#f2a18e" opacity=".65"/>
    <path d="M44 44 Q50 8 92 6 Q122 8 128 34 Q138 30 140 42 Q141 54 128 54 L48 54 Q40 52 44 44Z" fill="#c62828"/>
    <rect x="42" y="42" width="92" height="15" rx="7.5" fill="#fff"/>
    <circle cx="138" cy="46" r="11" fill="#fff"/>
  </svg>`;

  /* ---------- self-drawn flat SVG: reindeer + sleigh + star trail ----------
     Moving right-to-left: reindeer front-left, sleigh behind, gold
     star trail at the far right. */
  const sleighSVG = `
  <svg viewBox="0 0 210 62" width="100%" height="100%" aria-hidden="true">
    <g fill="#f6c453">
      <path d="M196 14 l2.4 5 5.4.7-4 3.7 1 5.3-4.8-2.7-4.8 2.7 1-5.3-4-3.7 5.4-.7Z"/>
      <path d="M182 30 l1.8 3.8 4.1.5-3 2.8.8 4-3.7-2-3.7 2 .8-4-3-2.8 4.1-.5Z" opacity=".85"/>
      <path d="M200 38 l1.5 3.1 3.4.4-2.5 2.3.7 3.4-3.1-1.7-3.1 1.7.7-3.4-2.5-2.3 3.4-.4Z" opacity=".7"/>
      <circle cx="188" cy="12" r="2"/><circle cx="206" cy="28" r="1.8" opacity=".8"/>
      <circle cx="176" cy="44" r="1.8" opacity=".75"/><circle cx="194" cy="50" r="1.5" opacity=".6"/>
    </g>
    <path d="M118 44 Q140 52 168 46" stroke="#8d5a2b" stroke-width="2.4" fill="none"/>
    <g>
      <rect x="126" y="26" width="20" height="18" rx="3" fill="#2e7d32"/>
      <rect x="134" y="26" width="4" height="18" fill="#f6c453"/>
      <rect x="144" y="18" width="17" height="15" rx="3" fill="#1565c0"/>
      <rect x="150.5" y="18" width="4" height="15" fill="#ef5350"/>
      <path d="M158 34 q10-16 18-6 q6 8-2 16 l-14 2Z" fill="#8d5a2b"/>
      <path d="M118 40 L176 40 L168 54 L128 54Z" fill="#c62828"/>
      <path d="M118 40 q-8-2-8-10 q8 0 10 6Z" fill="#c62828"/>
      <path d="M116 58 Q148 62 180 56" stroke="#f6c453" stroke-width="3.4" fill="none" stroke-linecap="round"/>
      <path d="M132 54 l-2 5 M164 54 l2 4" stroke="#f6c453" stroke-width="3" stroke-linecap="round"/>
    </g>
    <g>
      <path d="M58 34 L44 48 M70 36 L62 52 M92 36 L104 48 M100 34 L114 44" stroke="#a9743f" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="80" cy="30" rx="27" ry="13" fill="#b9834e"/>
      <path d="M72 20 Q84 8 96 16 Q88 26 76 27Z" fill="#fff" opacity=".9"/>
      <rect x="66" y="19" width="26" height="15" rx="4" fill="#c62828"/>
      <rect x="66" y="30" width="26" height="4" fill="#f6c453"/>
      <path d="M56 26 Q40 22 34 10 L48 8 Q58 14 60 24Z" fill="#b9834e"/>
      <ellipse cx="36" cy="14" rx="11" ry="8.5" fill="#c08d55" transform="rotate(-18 36 14)"/>
      <circle cx="26" cy="17" r="4.6" fill="#e53935"/>
      <circle cx="38" cy="11" r="2.4" fill="#263238"/>
      <path d="M44 6 Q40-4 32-6 M44 6 Q48-4 56-6 M38-2 l-6-2 M52-2 l6-3" stroke="#8d5a2b" stroke-width="3" fill="none" stroke-linecap="round" transform="translate(0 6)"/>
      <path d="M40 2 Q46-8 58-6 L54 4Z" fill="#c62828"/>
      <rect x="38" y="0" width="20" height="6" rx="3" fill="#fff" transform="rotate(-8 48 3)"/>
      <circle cx="59" cy="-5" r="4.4" fill="#fff"/>
    </g>
  </svg>`;

  let canvas = null, ctx = null, raf = 0, w = 0, h = 0, flakes = [], dots = [];
  let santaEl = null, sleighEl = null;
  let timers = [], anims = [];

  const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };

  /* ---------- snow: sparse, big six-arm flakes + few small dots ---------- */
  const resize = () => {
    if (!canvas) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const big = mobile() ? 10 : 15;
    flakes = Array.from({ length: big }, (_, i) => ({
      x: Math.random() * w, y: Math.random() * h,
      r: (i % 5 === 4 ? 18 + Math.random() * 6 : 12 + Math.random() * 4) / 2,
      speed: 0.22 + Math.random() * 0.4,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.003 + Math.random() * 0.006,
      rot: Math.random() * Math.PI, rotSpeed: (Math.random() - 0.5) * 0.004,
      alpha: 0.35 + Math.random() * 0.4
    }));
    dots = Array.from({ length: mobile() ? 14 : 22 }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: 1 + Math.random() * 1,
      speed: 0.3 + Math.random() * 0.6,
      sway: Math.random() * Math.PI * 2,
      alpha: 0.3 + Math.random() * 0.45
    }));
  };

  const drawFlake = f => {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot);
    ctx.globalAlpha = f.alpha;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -f.r);
      ctx.moveTo(0, -f.r * 0.55); ctx.lineTo(-f.r * 0.34, -f.r * 0.82);
      ctx.moveTo(0, -f.r * 0.55); ctx.lineTo(f.r * 0.34, -f.r * 0.82);
      ctx.stroke();
    }
    ctx.restore();
  };

  const tick = () => {
    if (!canvas) return;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.speed; f.sway += f.swaySpeed; f.rot += f.rotSpeed;
      f.x += Math.sin(f.sway) * 0.3;
      if (f.y > h + 16) { f.y = -16; f.x = Math.random() * w; }
      if (f.x > w + 16) f.x = -16; else if (f.x < -16) f.x = w + 16;
      drawFlake(f);
    }
    ctx.fillStyle = '#fff';
    for (const d of dots) {
      d.y += d.speed; d.sway += 0.005;
      d.x += Math.sin(d.sway) * 0.25;
      if (d.y > h + 4) { d.y = -4; d.x = Math.random() * w; }
      ctx.globalAlpha = d.alpha;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- Santa: pops up from bottom edge, waves, sinks ---------- */
  const showSanta = () => {
    if (!canvas || santaEl) return;
    const scale = mobile() ? 0.68 : 1;
    santaEl = document.createElement('div');
    santaEl.setAttribute('aria-hidden', 'true');
    santaEl.dataset.xmasSanta = '';
    santaEl.innerHTML = santaSVG;
    const left = 8 + Math.random() * 34; /* bottom-left to center-left */
    /* V0.5.5 H5: peek above bottom Tabs at right (USD/CNY chart blank area), not behind nav */
    const pos = mobile()
      ? 'right:2px;bottom:calc(86px + env(safe-area-inset-bottom,0px));'
      : `left:${left}%;bottom:0;`;
    santaEl.style.cssText =
      `position:fixed;${pos}width:${160 * scale}px;height:${150 * scale}px;` +
      'pointer-events:none;z-index:46;transform:translateY(105%)';
    document.body.appendChild(santaEl);
    const arm = santaEl.querySelector('.xmas-arm');
    if (arm) {
      arm.style.transformOrigin = '118px 96px';
      anims.push(arm.animate(
        [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-16deg)' },
         { transform: 'rotate(10deg)' }, { transform: 'rotate(0deg)' }],
        { duration: 900, iterations: Infinity, easing: 'ease-in-out' }));
    }
    const visible = 3200 + Math.random() * 1500; /* 3-5s visible */
    anims.push(santaEl.animate([
      { transform: 'translateY(105%)' },
      { transform: 'translateY(12%)', offset: 0.18 },
      { transform: 'translateY(12%)', offset: 0.82 },
      { transform: 'translateY(105%)' }
    ], { duration: visible + 1400, easing: 'ease-in-out' }));
    later(() => { santaEl?.remove(); santaEl = null; }, visible + 1450);
  };

  /* ---------- Sleigh: crosses right-to-left with gold star trail ---------- */
  const showSleigh = () => {
    if (!canvas || sleighEl) return;
    const scale = mobile() ? 0.66 : 1;
    const width = 210 * scale;
    sleighEl = document.createElement('div');
    sleighEl.setAttribute('aria-hidden', 'true');
    sleighEl.dataset.xmasSleigh = '';
    sleighEl.innerHTML = sleighSVG;
    const top = 33 + Math.random() * 17; /* 1/3 to 1/2 of screen height */
    sleighEl.style.cssText =
      `position:fixed;left:0;top:${top}%;width:${width}px;height:${62 * scale}px;` +
      'pointer-events:none;z-index:46;transform:translateX(100vw)';
    document.body.appendChild(sleighEl);
    const distance = innerWidth + width + 40;
    const duration = distance / (innerWidth * 0.08) * 1000; /* ~8% width/s */
    anims.push(sleighEl.animate([
      { transform: `translate(${innerWidth + 20}px,0)` },
      { transform: `translate(${-width - 20}px,0)` }
    ], { duration, easing: 'linear' }));
    const svg = sleighEl.firstElementChild;
    if (svg) anims.push(svg.animate([
      { transform: 'translateY(-8px)' }, { transform: 'translateY(8px)' },
      { transform: 'translateY(-8px)' }
    ], { duration: 1600, iterations: Infinity, easing: 'ease-in-out' }));
    later(() => { sleighEl?.remove(); sleighEl = null; }, duration + 60);
  };

  const schedule = () => {
    later(showSanta, 5000);
    later(function santaLoop() { showSanta(); later(santaLoop, 35000); }, 40000);
    later(showSleigh, 14000);
    later(function sleighLoop() { showSleigh(); later(sleighLoop, 60000); }, 74000);
  };

  const start = () => {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.snow = '';
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:45';
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    resize();
    tick();
    schedule();
  };

  const stop = () => {
    if (!canvas) return;
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout); timers = [];
    anims.forEach(a => a.cancel()); anims = [];
    canvas.remove(); canvas = null; ctx = null; flakes = []; dots = [];
    santaEl?.remove(); santaEl = null;
    sleighEl?.remove(); sleighEl = null;
  };

  const sync = () => { if (dark()) start(); else stop(); };
  sync();
  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-mode']
  });
  scheme.addEventListener?.('change', sync);
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (!canvas) return;
    if (document.hidden) cancelAnimationFrame(raf);
    else tick();
  });

  /* manual trigger for screenshots/QA */
  window.__atlasXmas = { santa: showSanta, sleigh: showSleigh };
})();
