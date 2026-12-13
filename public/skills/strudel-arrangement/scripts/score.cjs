// For trusted local 128 scores using the indexed score(write) / part(write) idiom only.
// This runs JS. node:vm is NOT a security boundary. Never use on downloaded code.
const fs=require('node:fs'), vm=require('node:vm')
const [file,...checks]=process.argv.slice(2)
if (!file || file==='--help') {
  console.log("node score.cjs trusted.js kick:bass:25 hats:glass:15  (milliseconds)")
  process.exit(file?0:1)
}
const src=fs.readFileSync(file,'utf8'), meta=k=>Number(src.match(new RegExp('@'+k+' +([0-9.]+)'))?.[1])
const bpm=meta('bpm'), bars=meta('bars'), barMs=240000/bpm
let labels=[...src.matchAll(/^(\w+):\s*(\w+)\(/gm)]
if(!(bars>0&&bpm>0&&labels.length&&labels.every(([,k,f])=>['score','part'].includes(f)))) throw Error('Need @bars, @bpm, and indexed part/score tracks. Use rendered stems for other scores.')
const code=src.replace(/^await pack\(.*\).*$/gm,'').replace(/^(\w+):\s*(score|part)\(/gm,"current='$1'; $2(")
const noop=()=>{}, events=[]
let context={sound:noop,master:noop,setcpm:noop,current:''}
class TimeSpan{
  constructor(begin,end){Object.assign(this,{begin,end})}
  intersection(b){let x=Math.max(this.begin,b.begin),y=Math.min(this.end,b.end);return y>x?new TimeSpan(x,y):null}
}
class Hap{
  constructor(w,p,v){events.push({layer:context.current,start:w.begin,end:w.end,n:v.note,s:v.s})}
}
class Pattern{
  constructor(query){
    query({span:new TimeSpan(0,bars)})
    const chain=new Proxy({},{get:()=>()=>chain})
    return chain
  }
}
Object.assign(context,{TimeSpan,Hap,Pattern})
vm.runInNewContext(code,context,{timeout:4000,filename:file})
events.sort((a,b)=>a.start-b.start)
const layers=Object.fromEntries(labels.map(([,k])=>[k,events.filter(e=>e.layer===k).length]))
if (!events.length) throw Error('Empty score')
const notes=events.filter(e=>Number.isFinite(e.n))
const round=x=>Math.round(x*100)/100, at=t=>({bar:1+Math.floor(t),step:round(16*(t-Math.floor(t)))})
const results={}
function add(type,a,b,ms){
  const key=type+' '+[a.layer,b.layer].sort().join('/')
  const group=results[key]??={count:0,examples:[]}
  group.count++
  group.examples.push({...at(b.start),ms:round(ms),notes:[a.n,b.n]})
}
for(let i=0;i<notes.length;i++){
 const a=notes[i]
 for(let j=i+1;j<notes.length&&notes[j].start<a.end;j++){
   const b=notes[j], d=Math.abs(b.n-a.n), ms=(Math.min(a.end,b.end)-b.start)*barMs
   if(d===1||d===13||(d===11&&Math.min(a.n,b.n)<60))add('rub',a,b,ms)
   if(!d&&a.layer!==b.layer&&ms>50)add('unison',a,b,ms)
 }
}
for(const pair of checks){
 const [x,y,ms]=pair.split(':')
 if(!(x in layers&&y in layers&&Number(ms)>=0))throw Error('Use layer:layer:ms with existing names')
 const second=events.filter(e=>e.layer===y)
 for(const a of events.filter(e=>e.layer===x)){
   for(const b of second) {
     const dt=(b.start-a.start)*barMs
     if(dt>+ms)break
     if(dt>=-ms && a!==b && (x!==y||events.indexOf(b)>events.indexOf(a)))add('onset '+pair,a,b,dt)
   }
 }
}
for (const [key,g] of Object.entries(results)){
 if(!key.startsWith('onset'))g.examples.sort((a,b)=>b.ms-a.ms)
 g.examples=g.examples.slice(0,4)
}
console.log(JSON.stringify({bpm,bars,layers,checks,numericNotes:notes.length,results},null,2))
