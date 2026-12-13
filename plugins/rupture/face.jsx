// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'
import {useEffect, useRef, useState} from 'react'
import {boundaries, groove, preview, sliceCount} from './index.js'

const pad = i => String(i).padStart(2,'0')
const panel = {background:'#02104c', color:'#acf7ff', font:'bold 11px monospace'}

// A literal list belongs to the marker editor. Leave expressions in the code.
function literal(raw) {
  if (raw == null) return []
  try {
    const xs = JSON.parse(raw.replace(/(^|[\s,\[])\./g,'$10.').replace(/,\s*\]$/,']'))
    if (Array.isArray(xs) && xs.every(Number.isFinite)) return xs
  } catch {}
  return null
}

function Rupture(kit, face) {
  const {Panel, Screen, Dial, Readout, Switch, Detail, rect: box} = kit
  const {meter, frame, params:p, patterned, edit} = face
  const [hit, show] = useState(null)
  const [drag, move] = useState(null)
  const [status, message] = useState('')
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    show(null)
    let last
    return frame(() => {
      const event = meter.event()
      if (event?.sliceDisplay?.wave && event !== last) show(last = event)
    })
  }, [frame,meter])
  const current = hit?.rupturevoice
  const data = hit?.sliceDisplay
  const display = (key,v) => key in patterned ? current?.[key] ?? v : v
  const count = sliceCount(display('count',p.count))
  const grid = display('grid',p.grid) >= .5
  const marks = literal(patterned.marks)
  const locked = marks === null || 'count' in patterned || 'grid' in patterned
  const base = preview(data?.wave,count,grid)
  const cuts = base && boundaries(base,marks ?? current?.marks)
  const b = drag ?? (cuts ? cuts.map(x=>x/data.n) : Array.from({length:count+1},(_,i)=>i/count))
  const size = b.length-1
  const k = Math.max(0, Math.min(size-1, Math.round(display('slice',p.slice))-1))
  const bank = Math.floor(k/8)*8
  const choose = i => face.set('slice',i+1)
  const manual = !!marks?.length
  const change = pairs => edit.commit(manual ? {...pairs, marks:0} : pairs)
  const copy = async () => {
    try {
      const code = groove(hit.pluginSource,cuts)
      if (!code) throw new Error()
      await navigator.clipboard.writeText(code)
      message('COPIED')
    } catch { message('COPY FAILED') }
    clearTimeout(timer.current)
    timer.current = setTimeout(()=>message(''),1800)
  }
  function draw({ctx:g,width:w,height:h}, {meter:m}) {
    const mid = h/2
    g.fillStyle='#0018ae';g.fillRect(0,0,w,h)
    g.fillStyle='#03a9ee';g.fillRect(b[k]*w,0,(b[k+1]-b[k])*w,h)
    g.fillStyle='#a1edff'
    if (data) {
      data.wave.forEach((a,i) => g.fillRect(i*w/data.wave.length,mid-a*mid,1,1+a*h))
      if (m.playing()) {
        const position = (m.time()-data.t)*data.rate*data.speed
        if (position>=0 && position<data.last-data.bounds[data.k]) {
          const head=(data.reverse ? data.last-position : data.bounds[data.k]+position)*w/data.n
          const step=data.reverse ? 1 : -1
          const impact=m.audio.attack, level=Math.min(1,m.peak()*5)
          g.fillStyle='#fff87c'
          for(let i=1;i<=8;i++) {
            const x=head+step*i*3
            const sample=data.wave[Math.floor(x/w*data.wave.length)] ?? 0
            const rise=(.3+sample)*level*(1-i/9)
            const y=mid*(1-rise)
            g.globalAlpha=rise
            g.fillRect(x,y,2,h-2*y+1)
            if (impact>.1) g.fillRect(x,mid+(i%2?1:-1)*(mid-y+impact*6),2,2)
          }
          g.globalAlpha=1
          g.fillStyle='white';g.fillRect(head,0,2,h)
        }
      }
    } else {
      g.font='bold 11px monospace';g.textAlign='center'
      g.fillText('PLAY TRACK TO LOAD WAVEFORM',w/2,mid+4)
      return
    }
    g.fillStyle=drag||cuts!==base?'#ffdb79':'#c7f7ff'
    for (const x of b) {g.fillRect(x*w,0,1,h);g.fillRect(x*w,0,5,4)}
  }
  function marker(i,x) {
    const next = b.slice()
    const gap = Math.max(1/data.n, 1e-8)
    next[i] = Math.max(b[i-1]+gap,Math.min(b[i+1]-gap,x))
    return next
  }
  const save = next => edit.commit({marks:next.slice(1,-1)})
  const tool = (x,w,disabled=false) => ({...box(x,51,w,18),...panel,border:0,padding:0,
    borderRadius:3, opacity:disabled ? .65 : 1, cursor:disabled?'default':'pointer'})
  return <Panel face={face}>
    <div aria-hidden style={{...box(32,49,453,76),background:'#0018ae',borderRadius:4}}/>
    <button type="button" style={tool(35,83,locked)} disabled={locked} aria-label="Equal grid" aria-pressed={grid}
      title="Switch between attacks and equal divisions. Clears manual cuts."
      onClick={()=>change({grid:grid?0:1})}>{grid?'GRID':'ATTACKS'}</button>
    <select aria-label="Slice count" disabled={locked} style={tool(121,88,locked)} value={count}
      title="Change the number of slices. Clears manual cuts."
      onChange={e=>{
        const count = Number(e.target.value)
        change('slice' in patterned || p.slice<=count ? {count} : {count,slice:count})
      }}>
      {Array.from({length:31},(_,i)=><option key={i} value={i+2}>{pad(i+2)} SLICES</option>)}
    </select>
    <button type="button" disabled={locked||!manual} style={tool(212,60,locked||!manual)}
      title="Restore automatic markers" onClick={()=>edit.commit({marks:0})}>RESET</button>
    <button type="button" aria-label="Next slice bank" disabled={'slice' in patterned || size<=8} style={tool(275,88,'slice' in patterned || size<=8)}
      title="Select the next bank of eight pads" onClick={()=>choose(bank+8>=size ? 0 : bank+8)}>
      {pad(bank+1)}–{pad(Math.min(size,bank+8))}{size>8?' ▸':''}</button>
    <button type="button" disabled={!cuts} style={tool(366,115,!cuts)} aria-live="polite"
      title="Copy these slices as a one-cycle Strudel pattern" onClick={copy}>{status||'COPY GROOVE'}</button>
    <Screen face={face} rect={[32,70,453,31]} paint={draw}/>
    {cuts && <div style={{...box(32,70,453,31), touchAction:'none'}}>
      {b.slice(1,-1).map((x,j) => {
        const i = j+1
        return <button type="button" key={i} role="slider" aria-label={'Start of slice '+(i+1)}
          aria-valuemin={b[i-1]} aria-valuemax={b[i+1]} aria-valuenow={x}
          aria-valuetext={Math.round(x*data.n/data.rate*1000)+' ms'} disabled={locked}
          title={locked?'Markers follow code':'Drag to move cut · '+Math.round(x*data.n/data.rate*1000)+' ms'}
          style={{...box(x*453-5,0,10,31), touchAction:'none', border:0, background:'transparent',
            padding:0, cursor:locked?'default':'ew-resize'}}
          onPointerDown={e=>{
            if (e.button!==0) return
            e.stopPropagation()
            e.currentTarget.setPointerCapture(e.pointerId)
            move(b)
          }}
          onPointerMove={e=>{
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            const r = e.currentTarget.parentElement.getBoundingClientRect()
            move(marker(i,(e.clientX-r.left)/r.width))
          }}
          onPointerCancel={()=>move(null)}
          onPointerUp={()=>{
            if (drag && drag[i]!==cuts[i]/data.n) save(drag)
            move(null)
          }}
          onKeyDown={e=>{
            if (e.key!=='ArrowLeft' && e.key!=='ArrowRight') return
            e.preventDefault();e.stopPropagation()
            save(marker(i,x+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey ? .01 : .001)*data.rate/data.n))
          }}/>
      })}
    </div>}
    <Dial face={face} name="slice" max={size} value={k/Math.max(1,size-1)} size={81} x={567} y={91} color="#fff" len={.12}/>
    <Readout face={face} name="pitch" x={38} y={101} width={100} text={v=>'PITCH '+display('pitch',v)+' ST'} color="#acf7ff"/>
    <Readout face={face} name="tone" x={143} y={101} width={112} text={v=>'TONE '+display('tone',v)+' HZ'} color="#acf7ff"/>
    <Readout face={face} name="fade" x={260} y={101} width={104} text={v=>'FADE '+Math.round(display('fade',v)*100)+'%'} color="#acf7ff"/>
    <Switch name="reverse" style={{...box(369,101,110,20), ...panel}}>
      {({value})=>display('reverse',value)>=.5?'◀ REVERSE':'▶ FORWARD'}</Switch>
    {Array.from({length:8},(_,slot) => {
      const i = slot+bank, disabled = i>=size || 'slice' in patterned
      return <button key={slot} type="button" aria-label={'Slice '+(i+1)} aria-pressed={k===i}
        disabled={disabled} title={disabled ? 'Slice unavailable or patterned' : 'Select slice '+(i+1)}
        onClick={()=>choose(i)} style={{...box(33+58*slot,145,49,40), borderRadius:5, border:0, padding:0,
          background:'transparent', cursor:disabled?'default':'pointer', color:'#110c10', font:'bold 19px Arial'}}>
        <Detail face={face} source={[k===i?206:33,145,49,40]} dest={[0,0]} style={{borderRadius:5}}/>
        <span style={{...box(12,7,25,25), lineHeight:'25px', background:k===i?'#06dfff':'#a99385',
          boxShadow:'0 0 7px '+(k===i?'#09ffff':'#aa9585'),borderRadius:5}}>{i<size?i+1:'–'}</span>
      </button>
    })}
    {['cut','play'].map((name,i)=><Switch key={name} name={name} style={{...box(514+55*i,147,44,29)}}>
      {({on})=><span style={{...box(0,0,44,29),borderRadius:4, boxShadow:on?'inset 0 0 10px cyan,0 0 6px #29ebff':'none'}}/>}
    </Switch>)}
  </Panel>
}

export default scene({
  assets: {panel: 'skin.webp'},
  width: 640, height: 200,
  draw: Rupture,
})
