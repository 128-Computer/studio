// Runs in <head> before the first paint (see app/layout.jsx). The page is
// prerendered without knowing this browser's saved choices, so this copies
// them onto <html>, where globals.css ("First paint") uses them until React
// has hydrated. Keep the keys in step with Studio.jsx and VisualView.jsx.
// data-theme is the resolved appearance (Settings: Auto, Light or Dark).
// If the edge throttles an initial script, React itself may never mount.
// Offer a manual reload once. Never refresh a session or retry in a loop.
export const PREPAINT = `(function(){try{
var d=document.documentElement,g=function(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
var v=g('128.view');if(v==='terminal')v='code';if(typeof v==='string')d.setAttribute('data-view',v);
var s=g('128.sidebar');d.setAttribute('data-sidebar',matchMedia('(max-width: 760px)').matches||s===false?'0':'1');
var m=matchMedia('(prefers-color-scheme: dark)'),th=function(){var t=(g('128.settings')||{}).theme;d.setAttribute('data-theme',t==='light'||t==='dark'?t:m.matches?'dark':'light')};th();m.addEventListener('change',th);window.__theme128=th;
var a=g('128.visual')||{};if(a.size)d.setAttribute('data-track-size',a.size);if(a.zoom)d.style.setProperty('--arrange-zoom',a.zoom);
addEventListener('load',function(){
  if(window.oneTwentyEight)return;
  var limited=performance.getEntriesByType('resource').filter(function(r){
    return r.responseStatus===429 && r.name.startsWith(location.origin+'/_next/static/')
  });
  if(!limited.length)return;
  // A shared page can stall before React starts. Retry only failed initial
  // script tags, once, after the burst passes. Never reload a playing song.
  var scripts=Array.from(document.scripts).filter(function(tag){
    return tag.src && limited.some(function(r){return r.name===tag.src})
  });
  if(['/p/','/r/','/poster/','/embed/','/gist/','/gh/'].some(function(path){return location.pathname.startsWith(path)}) && scripts.length){
    setTimeout(function(){
      scripts.forEach(function(tag){
        var script=document.createElement('script');
        script.onerror=offerReload;
        script.src=tag.src;
        document.head.appendChild(script);
      });
    },2500);
    return;
  }
  offerReload();
  function offerReload(){
    if(document.querySelector('[data-reload-static]'))return;
    var retry=document.createElement('button');
    retry.setAttribute('data-reload-static','');
    retry.textContent='128 Computer files were rate limited. Wait a moment, then reload.';
    retry.style.cssText='position:fixed;z-index:2147483647;top:12px;left:50%;transform:translateX(-50%);width:max-content;max-width:94vw;background:#26262a;color:white;border:1px solid #888;border-radius:10px;padding:12px;cursor:pointer';
    // React can hold clicks for hydration that will never finish.
    addEventListener('click',function(e){if(e.target===retry)location.reload()},true);
    document.body.appendChild(retry);
  }
},{once:true});
}catch(e){}})()`
