// Runs in <head> before the first paint (see app/layout.jsx). The page is
// prerendered without knowing this browser's saved choices, so this copies
// them onto <html>, where globals.css ("First paint") uses them until React
// has hydrated. Keep the keys in step with Studio.jsx and VisualView.jsx.
// data-theme is the resolved appearance (Settings: Auto, Light or Dark).
// If the edge throttles an initial script, React itself may never mount.
// Offer a manual reload once. Never refresh a session or retry in a loop.
// Song links: the page covers itself until the song or its sandbox is on screen.
export const OPENING = '^\\/(r|s|gh|gist|github\\.com|gist\\.github\\.com|raw\\.githubusercontent\\.com|gist\\.githubusercontent\\.com|strudel\\.cc)(\\/|$)'
export const isOpening = () => new RegExp(OPENING).test(location.pathname) || /[#&](s|r)=/.test(location.hash)

export const PREPAINT = `(function(){try{
var d=document.documentElement,g=function(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
var v=g('128.view');if(v==='terminal')v='code';if(typeof v==='string')d.setAttribute('data-view',v);
var s=g('128.sidebar');d.setAttribute('data-sidebar',matchMedia('(max-width: 760px)').matches||s===false?'0':'1');
var m=matchMedia('(prefers-color-scheme: dark)'),th=function(){var t=(g('128.settings')||{}).theme;d.setAttribute('data-theme',t==='light'||t==='dark'?t:m.matches?'dark':'light')};th();m.addEventListener('change',th);window.__theme128=th;
window.__ios128=function(){var v=document.querySelector('meta[name=viewport]');if(v&&/iPhone|iPad|iPod/.test(navigator.userAgent)||v&&navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent)){if(!/maximum-scale/.test(v.content))v.content+=',maximum-scale=1'}};window.__ios128();
var P=location.pathname,H=location.hash;if(new RegExp(${JSON.stringify(OPENING)}).test(P)||/[#&](s|r)=/.test(H)){d.setAttribute('data-opening','');setTimeout(function(){d.removeAttribute('data-opening')},20000);
var pc=function(u){var l=document.createElement('link');l.rel='preconnect';l.href=u;l.crossOrigin='';document.head.appendChild(l)};if(/^(www\.)?128\.computer$/.test(location.hostname))pc('https://play.128.computer');pc('https://api.github.com');pc('https://raw.githubusercontent.com')}
var a=g('128.visual')||{};if(a.size)d.setAttribute('data-track-size',a.size);if(a.zoom)d.style.setProperty('--arrange-zoom',a.zoom);
addEventListener('load',function(){
  // Safari has no responseStatus, so a stalled start shows up only as React never arriving. Reload once.
  setTimeout(function(){
    if(window.__128up||document.querySelector('[data-reload-static]'))return;
    var k='128.stalled:'+location.pathname;
    try{if(!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');return location.reload()}}catch(e){}
    offerReload("128 Computer didn't finish loading. Tap to reload.");
  },8000);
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
  function offerReload(text){
    if(document.querySelector('[data-reload-static]'))return;
    var retry=document.createElement('button');
    retry.setAttribute('data-reload-static','');
    retry.textContent=typeof text==='string'?text:'128 Computer files were rate limited. Wait a moment, then reload.';
    retry.style.cssText='position:fixed;z-index:2147483647;top:12px;left:50%;transform:translateX(-50%);width:max-content;max-width:94vw;background:#26262a;color:white;border:1px solid #888;border-radius:10px;padding:12px;cursor:pointer';
    // React can hold clicks for hydration that will never finish.
    addEventListener('click',function(e){if(e.target===retry)location.reload()},true);
    document.body.appendChild(retry);
  }
},{once:true});
}catch(e){}})()`
