// Single source for product versioning: ops release + iteration track.
window.ATLAS_VERSION={release:'1.0.0',iteration:'V0.1.2'};
document.addEventListener('DOMContentLoaded',()=>{
  const el=document.getElementById('appVersion');
  if(el)el.textContent=`ATLAS ${window.ATLAS_VERSION.release} · 迭代 ${window.ATLAS_VERSION.iteration}`;
});
// Follow local time even when the dashboard stays open overnight.
(() => {
  let timer;
  function refresh() {
    clearTimeout(timer);
    const now = new Date();
    const hour = now.getHours();
    const day = hour >= 6 && hour < 18;
    const stem = day ? 'bull-day' : 'bull-night';
    const icon = stem + '-180.png';
    document.querySelector('link[rel="apple-touch-icon"]').href = icon;
    document.querySelector('link[rel="manifest"]').href = stem + '.webmanifest';
    const next = new Date(now);
    next.setHours(hour < 6 ? 6 : day ? 18 : 30, 0, 0, 0);
    timer = setTimeout(refresh, next - now);
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
})();
