// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'
import {useEffect, useId, useRef, useState} from 'react'

const abs = {position:'absolute'}
const print = {font:'900 15px/1 Helvetica Neue, Arial, sans-serif',letterSpacing:1.1,color:'#142e2b'}
const button = {...abs,border:0,padding:0,background:'transparent',cursor:'pointer',...print}
const tuning = [64,59,55,50,45,40]
const wire = [9,52,95,138,182,226,270,315,362,410,457,503]
const cells = wire.slice(0,-1)
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const pitch = n => names[n%12]+(Math.floor(n/12)-1)
const y = i => 49+23.5*i
const clamp = (v,min,max) => Math.max(min,Math.min(max,v))
const plain = 'M0 0H738'
const pages = [
  ['Pick',['pick','mute','strum','feedback']],
  ['Bend',['slide','bend','vibrato','legato']],
  ['Tone',['guitar','position','ring','harmonic']],
]
const hint = 'Sweep across strings to strum. Hold a fret, then drag up or down to bend.'

// Sample the vibration modes between the finger and bridge. The slow
// strobe follows pitch, keeping the fundamental readable at screen rates.
function stringPath(x,dy,phase,attack,overtone,mode) {
  let d = 'M0 0L'+x+' '+dy
  const a = attack*Math.sin(phase), b = overtone*Math.sin(phase*mode+.6)
  const c = .23*attack*Math.sin(phase*3-.8)
  for (let j=1;j<24;j++) {
    const u=j/24, r=u*Math.PI
    const v=dy*(1-u)+a*Math.sin(r)+b*Math.sin(mode*r)+c*Math.sin(3*r)
    d+=' L'+(x+(738-x)*u).toFixed(1)+' '+v.toFixed(2)
  }
  return d+' L738 0'
}

function Neck({face, base}) {
  const {meter,off,frame,params,track} = face
  const lines = useRef([]), dots = useRef([]), notes = useRef([]), hand = useRef(null)
  const light = useId()
  const trails = useRef([]), poles = useRef([])
  const [selected,select] = useState(55)
  const [error,setError] = useState(false)
  const disabled = off || track.id === '__preview'
  function strike(row,fret,p,duration,delay=0,manual=false) {
    const start = meter.time()+delay
    const note = {start,fret,p,duration,manual,pull:0}
    notes.current[row] = note
    return note
  }
  useEffect(()=>meter.onNote((v,duration)=>{
    if (off || v.s !== 'fretvoice' || !v.fingering) return
    const {string,fret} = v.fingering, p = v.fretvoice
    const delay = .016*Math.abs(p.strum)*(p.strum<0 ? 5-string : string)
    strike(5-string,fret,p,Math.max(.02,duration-delay),delay)
  }),[meter,off])
  useEffect(()=>{
    const media = lines.current[0].ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)')
    return frame(()=>{
      const now = meter.time(), reduce = media.matches
      notes.current.forEach((n,row)=>{
        if (!n) return
        const {p,fret,duration} = n
        const t = now-n.start
        if (t < 0) return
        const path = lines.current[row], marker = dots.current[row]
        const tail = .045+p.ring**2*.86*(1-p.mute)
        if (off || t>duration+tail || (!n.manual && !meter.playing())) {
          path.setAttribute('d',plain)
          trails.current[row].style.opacity = '0'
          for (const pole of poles.current[row].children) pole.style.opacity='0'
          marker.style.opacity = '0'
          notes.current[row] = null
          return
        }
        const energy = Math.exp(-t*(1.55+11*p.mute))*(1-.6*p.legato)
        const sustain = p.feedback*(1-Math.exp(-3*t))*(1-p.mute)
        const fade = Math.exp(-5*Math.max(0,t-duration)/tail)
        const cell = clamp(fret-base,0,10)
        const slide = reduce ? 0 : p.slide*Math.max(0,1-t*7)**2
        const x = clamp((wire[cell]+wire[cell+1])/2+slide*44,14,492)
        const bend = n.pull+p.bend*clamp((t-.05)*4,0,1)+.35*p.vibrato*Math.sin(33*t)
        const dy = reduce ? 0 : clamp(-6*bend,-19,19)*fade
        const phase = t*(32-2.8*row)*2**((fret+bend)/36)
        const attack = (3+4*p.pick)*energy*fade
        const harmonic = (2.2*energy*Math.exp(-6*t)+4.8*sustain)*fade
        const trail = trails.current[row]
        path.setAttribute('d',reduce ? plain : stringPath(x,dy,phase,attack,harmonic,p.harmonic))
        trail.style.opacity = reduce ? '0' : String(.32*fade*(energy+sustain))
        if (!reduce) trail.setAttribute('d',stringPath(x,dy,phase-.93,attack,harmonic,p.harmonic))
        // Pole pieces glow only beneath the sounding string, on the selected pickup.
        for (let i=0;i<2;i++) {
          const pole=poles.current[row].children[i]
          const power=energy*(.7+.3*p.pick)+sustain*(.6+.3*Math.sin(phase))
          pole.style.opacity=reduce || p.pickup===2*i ? '0' : String(Math.min(1,power*fade))
        }
        marker.style.transform = 'translate('+(x-14)+'px,'+(y(row)+dy-14)+'px)'
        marker.style.opacity = String(fade)
        const label = fret<base?'‹'+fret:fret>base+10?fret+'›':pitch(tuning[row]+fret)
        if (marker.textContent !== label) marker.textContent = label
      })
    }, {audition:true})
  },[meter,off,base,frame])
  function play(row,fret) {
    const p = {...params,strum:0}
    const note = strike(row,fret,p,1.55,0,true)
    const voice = {s:'fretvoice',note:tuning[row]+fret,gain:.26,duration:note.duration,fretvoice:p,fingering:{string:5-row,fret}}
    setError(false)
    meter.play(voice,out=>{
      note.bend = out.bend
      if (note.pull) out.bend?.(note.pull)
      note.start = meter.time()
    }).catch(()=>{ if (notes.current[row]===note) note.duration=-2; setError(true) })
    return note
  }
  function down(e,row,col) {
    if (e.button!==0 || !e.isPrimary || disabled) return
    e.stopPropagation()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    select(row*11+col)
    const rect = el.parentElement.getBoundingClientRect()
    hand.current = {row,col,rect,at:e.timeStamp,y:e.clientY,note:play(row,base+col)}
  }
  function move(e) {
    const h = hand.current
    if (!h || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const dy = (h.y-e.clientY)*141/h.rect.height
    if (!h.mode && Math.abs(dy)>5) h.mode = e.timeStamp-h.at>190?'bend':'strum'
    if (h.mode==='bend') {
      h.note.pull = clamp(dy/24,-3,3)
      h.note.bend?.(h.note.pull)
    } else if (h.mode==='strum') {
      const dest = clamp(Math.floor((e.clientY-h.rect.top)*6/h.rect.height),0,5)
      // Even a fast swipe with only two pointer events crosses every string.
      while (h.row!==dest) {
        h.row += Math.sign(dest-h.row)
        play(h.row,base+h.col)
      }
    }
  }
  function release() {
    const h = hand.current
    if (h?.mode==='bend') { h.note.pull=0; h.note.bend?.(0) }
    hand.current = null
  }
  return <>
    <svg width="800" height="203" style={{...abs,inset:0,pointerEvents:'none'}} aria-hidden="true">
      <defs>
        <radialGradient id={light}>
          <stop stopColor="#ffffdd"/><stop offset=".16" stopColor="#fff4ad"/>
          <stop offset=".4" stopColor="#ff6600" stopOpacity=".94"/>
          <stop offset="1" stopColor="#ff3400" stopOpacity="0"/>
        </radialGradient>
      </defs>
      {tuning.map((m,i)=><g key={m} transform={'translate(0 '+y(i)+')'} style={{filter:'drop-shadow(0 3px 1.5px #000d)'}}>
        <g ref={el=>{poles.current[i]=el}} fill={'url(#'+light+')'}>
          <ellipse cx="563" rx="28" ry="15" opacity="0"/>
          <ellipse cx="653" rx="28" ry="15" opacity="0"/>
        </g>
        <path ref={el=>{trails.current[i]=el}} stroke="#fff2bf" strokeWidth={1.7+i*.45} opacity="0" fill="none"/>
        <path ref={el=>{lines.current[i]=el}} d={plain} stroke={i<3?'#ffffeb':'#f5dbad'} strokeWidth={1.2+i*.43}
          strokeLinecap="round" fill="none"/>
      </g>)}
    </svg>
    {cells.map((x,i)=><span key={x} style={{...abs,...print,left:x,top:10,width:wire[i+1]-x,textAlign:'center'}}>{i+base}</span>)}
    <div style={{...abs,left:0,top:37,width:516,height:141}} title={hint} onDoubleClick={e=>e.stopPropagation()}>
      {tuning.map((m,row)=>cells.map((x,col)=>{
        const key = row*11+col, fret=base+col
        return <button type="button" key={key} data-note={(5-row)+'-'+fret} aria-label={pitch(m+fret)+' string '+(row+1)+' fret '+fret}
          disabled={disabled} tabIndex={key===selected?0:-1}
          style={{...button,top:row*23.5,left:x,width:wire[col+1]-x,height:23.5,cursor:'crosshair',touchAction:'none'}}
          onPointerDown={e=>down(e,row,col)} onPointerMove={move} onLostPointerCapture={release}
          onClick={e=>{if (!e.detail) play(row,fret)}}
          onKeyDown={e=>{
            const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-11,ArrowDown:11}[e.key]
            if (!delta) return
            e.preventDefault(); e.stopPropagation()
            const next=clamp(key+delta,0,65)
            select(next); e.currentTarget.parentElement.children[next].focus()
          }}/>
      }))}
    </div>
    {tuning.map((m,i)=><span key={m} ref={el=>{dots.current[i]=el}} aria-hidden="true" data-string={5-i}
      style={{...abs,left:0,top:0,width:28,height:28,borderRadius:20,background:'#ffe1a2',color:'#381502',opacity:0,
        textAlign:'center',boxShadow:'0 0 0 2px #e54719,0 0 13px 5px #ff7c16ab',font:'bold 13px/28px Helvetica, sans-serif',pointerEvents:'none'}}/>)}
    {error && <span role="alert" style={{...abs,left:25,top:83,background:'#321',color:'white',padding:6}}>Run the track to load Fretboard</span>}
  </>
}

function Pickups({face}) {
  const {params,patterned,set} = face
  return ['Bridge','Both','Neck'].map((label,i)=>{
    const active = params.pickup===i
    return <button key={label} type="button" aria-label={label} aria-pressed={active} disabled={'pickup' in patterned}
      title={'Select '+label.toLowerCase()+(i===1?' pickups':' pickup')} onClick={()=>set('pickup',i)}
      onDoubleClick={e=>e.stopPropagation()}
      style={{...button,left:630-i*45,top:18,width:46,height:188}}>
      <i style={{...abs,left:active?15:17,top:i===1?159:7,width:active?16:12,height:active?16:12,borderRadius:'50%',
        background:active?'radial-gradient(circle at 40% 30%,#fffbd2,#ff5712 50%,#9e1504)':'#311508',
        boxShadow:active?'0 0 0 2px #53250b,0 0 15px 5px #ff5712':'0 0 0 2px #d5a760,inset 1px 2px 4px black'}}/>
    </button>
  })
}

function Logo({base,setBase}) {
  return <>
    <svg width="250" height="82" viewBox="0 0 250 82" aria-hidden="true"
      style={{...abs,top:190,left:17,transform:'rotate(-6deg)',filter:'drop-shadow(2px 3px 1px #1b271dae)'}}>
      <g stroke="#102d29" strokeLinejoin="round" paintOrder="stroke">
        <path fill="#e44220" strokeWidth="5" d="M20 63Q109 60 232 56L43 74Z"/>
        <text x="12" y="58" textLength="213" lengthAdjust="spacingAndGlyphs" fill="#fff1cb" strokeWidth="6"
          fontSize="60" fontStyle="italic" fontWeight="bold" fontFamily="Brush Script MT, Georgia, serif">Fretboard</text>
      </g>
    </svg>
    <div role="group" aria-label="Playable frets" style={{...abs,left:39,top:275,display:'flex',borderRadius:5,
      boxShadow:'0 2px 4px #102016b0',border:'2px solid #302318',background:'#291f19'}}>
      {[0,6,12].map(n=><button type="button" key={n} aria-pressed={base===n} onClick={()=>setBase(n)}
        style={{...button,position:'relative',color:base===n?'#291409':'#e5dabc',width:60,height:26,letterSpacing:0,
          background:base===n?'linear-gradient(#ffecc8,#d4ae79)':'linear-gradient(#49382e,#22150d)',borderRadius:3}}>{n}–{n+10}</button>)}
    </div>
  </>
}

function Fretboard(kit, face) {
  const [page,change] = useState(0)
  const [base,setBase] = useState(0)
  const {art} = face, {Knob} = kit
  const layers = art?.layers
  if (!layers) return null
  return <div data-fretboard="" style={{position:'relative',width:800,height:320,overflow:'hidden',background:'#447665'}}>
    <img src={layers.body.url} alt="" width={800} height={320} draggable={false} style={{...abs,inset:0}}/>
    <Neck face={face} base={base}/>
    <Pickups face={face}/>
    <Logo base={base} setBase={setBase}/>
    <button type="button" aria-label={'Controls: '+pages[page][0]+'. Switch to '+pages[(page+1)%3][0]}
      title="Click the pick to switch between Pick, Bend and Tone" onClick={()=>change((page+1)%3)}
      onDoubleClick={e=>e.stopPropagation()} style={{...button,top:209,left:253,width:88,height:97,transform:'rotate(9deg)'}}>
      <img src={layers.pick.url} alt="" draggable={false} width="88" style={{...abs,inset:0,filter:'drop-shadow(1px 3px 2px #29150bbe)'}}/>
      <span style={{...abs,top:29,left:0,right:0,color:'#fff0cf',textShadow:'0 1px 2px #5d1d13',fontSize:16}}>{pages[page][0].toUpperCase()}</span>
      {[0,1,2].map(i=><i key={i} style={{...abs,left:30+i*11,top:52,width:6,height:6,borderRadius:'50%',background:i===page?'#fff0cf':'#471407aa'}}/>)}
    </button>
    {pages[page][1].map((name,i)=><Knob key={name} name={name} size={68} style={{left:372+103*i,top:216,boxShadow:'1px 5px 5px #291604ad'}}>
      {({t,value,active})=><>
        <div style={{...abs,left:28,top:-9,borderTop:'8px solid #17231f',borderLeft:'6px solid transparent',borderRight:'6px solid transparent'}}/>
        <img alt="" draggable={false} src={layers.dial.url} width="68" height="68"
          style={{...abs,inset:0,transform:'rotate('+(-20-320*t)+'deg)'}}/>
        <span style={{...abs,...print,top:74,width:106,left:-19,textAlign:'center'}}>
          {name==='guitar'?['SINGLE','DOUBLE','HOLLOW'][value]:active?value:name.toUpperCase()}
        </span>
      </>}
    </Knob>)}
  </div>
}

export default scene({
  width: 800, height: 320,
  assets: {body: 'surf.webp', dial: 'ivory.webp', pick: 'pick.webp'},
  draw: Fretboard,
})
