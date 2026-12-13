// Runs in <head> before the first paint (see app/layout.jsx). The page is
// prerendered without knowing this browser's saved choices, so this copies
// them onto <html>, where globals.css ("First paint") uses them until React
// has hydrated. Keep the keys in step with Studio.jsx and VisualView.jsx.
// data-theme is the resolved appearance (Settings: Auto, Light or Dark).
export const PREPAINT = `(function(){try{
var d=document.documentElement,g=function(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
var v=g('128.view');if(v==='terminal')v='code';if(typeof v==='string')d.setAttribute('data-view',v);
var s=g('128.sidebar');d.setAttribute('data-sidebar',matchMedia('(max-width: 760px)').matches||s===false?'0':'1');
var m=matchMedia('(prefers-color-scheme: dark)'),th=function(){var t=(g('128.settings')||{}).theme;d.setAttribute('data-theme',t==='light'||t==='dark'?t:m.matches?'dark':'light')};th();m.addEventListener('change',th);window.__theme128=th;
var a=g('128.visual')||{};if(a.size)d.setAttribute('data-track-size',a.size);if(a.zoom)d.style.setProperty('--arrange-zoom',a.zoom);
}catch(e){}})()`
