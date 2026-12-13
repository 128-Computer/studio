'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'
import {useEffect, useRef} from 'react'

const W = 640, H = 248
const paper = '#ffedc6', orange = '#ff7637'
const font = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const mono = '"SF Mono", Menlo, ui-monospace, monospace'
const abs = {position: 'absolute', pointerEvents: 'none'}

// The glow belongs to the track. Keep the printed sun visible between notes.
function Horizon({kit: {Img}, art, meter, frame, off}) {
  const light = useRef(null), lanes = useRef([])
  useEffect(() => {
    let last = 0, travel = 0
    return frame(dt => {
      const level = off ? 0 : Math.min(1, meter.level() * 9)
      last = Math.max(level, last * Math.exp(-dt * 4.6))
      light.current.style.opacity = last.toFixed(3)
      const air = off ? 0 : meter.audio.treble
      travel += dt*(.08+.24*last+.14*air)
      lanes.current.forEach((path,i)=>{
        const u = (travel*(1+i*.14)+.34*i)%1
        path.style.strokeDashoffset = String(1-u)
        path.style.opacity = String(Math.min(1,(last+air)*Math.sin(Math.PI*u)*1.65))
      })
    })
  }, [meter, frame, off])
  return <div style={{...abs, left: 12, top: 12, width: 224, height: 224, overflow: 'hidden',
    borderRadius: 5, boxShadow: '0 1px 0 #728188, 0 -1px 2px #000, 0 0 0 3px #0d1b21',
    background: 'linear-gradient(#cb3010, #ff7b29 46%, #00222f 47%)'}}>
    <Img art={art} name="coast" x={0} y={0} w={224} h={224}/>
    <div ref={light} style={{...abs, inset: 0, opacity: 0, mixBlendMode: 'screen',
      background: 'radial-gradient(circle 76px at 61.5% 42%, #ffd675 0%, #fb813c9c 60%, transparent 100%)'}}/>
    <svg viewBox="0 0 224 224" width="224" height="224" style={{...abs}} aria-hidden="true">
      {/* Follow the three lanes already painted into the sleeve. */}
      <g fill="none" stroke="#fff7b3" strokeLinecap="round" style={{mixBlendMode:'screen'}}>
        {['M70 115 Q-42 121 85 130 C240 141 218 149 0 177',
          'M38 122 C158 139 265 140 144 161 Q50 176 2 218',
          'M70 126 C263 139 249 155 170 172 Q94 190 72 224'].map((d,i)=>
          <path key={i} d={d} ref={el=>{lanes.current[i]=el}} pathLength="1" strokeDasharray=".075 .925"
            strokeWidth={1+i*.8} opacity="0"/>)}
      </g>
      <g transform="translate(14 30) skewX(-13)" fill={paper}>
        <text fontFamily={font} fontSize="25" fontWeight="1000" letterSpacing="-1.2"
          stroke={paper} strokeWidth=".65" textLength="197" lengthAdjust="spacingAndGlyphs">SLIPSTREAM</text>
        {[0, 1, 2, 3, 4].map(i => <rect key={i} x={1 + i * 5} y="6" width="3" height="6"/>)}
        <text x="31" y="12" fontFamily={font} fontWeight="700" fontSize="8.3"
          letterSpacing="1.4" textLength="164" lengthAdjust="spacingAndGlyphs">STEREO SAW SYNTHESIZER</text>
      </g>
    </svg>
    <div style={{...abs, inset: 0, borderRadius: 5, boxShadow: 'inset 0 2px 4px #0d14165e, inset 0 0 0 1px #10181b44'}}/>
  </div>
}

// Each scale spans 270 degrees. Only the index rotates, so every cap
// catches the same light. A programmed parameter has no fixed position.
function Dial({kit: {Knob, Img}, art, spec, x, y}) {
  const {name, label} = spec
  return <Knob name={name} label={label} size={80} style={{left: x-40, top: y-40, opacity: 1}}>
    {({t, value, locked, active}) => <>
      <svg width="80" height="80" viewBox="-40 -40 80 80" aria-hidden="true">
        <circle r="31" fill="#091218" stroke="#829199" strokeWidth=".6"/>
        {Array.from({length: 31}, (_, i) => {
          const mark = i % 5 === 0
          const lit = !locked && i / 30 <= t
          return <path key={i} d={mark ? 'M0 -34 V-40' : 'M0 -34 V-37'} transform={`rotate(${i*9-135})`}
            strokeWidth={mark ? 1.8 : 1.1} stroke={lit ? orange : mark ? paper : '#94a3a0'}/>
        })}
      </svg>
      <Img art={art} name="dial" x={10} y={10} w={60} h={60} style={{filter: 'drop-shadow(1px 3px 3px #040b0fc9)'}}/>
      {!locked && <svg width="80" height="80" viewBox="-40 -40 80 80" aria-hidden="true">
        <g transform={`rotate(${t*270-135})`}>
          <path d="M0 -22 V-10" stroke="#fffbdf" strokeWidth="4.3" strokeLinecap="round"/>
          <path d="M0 -22 V-10" stroke="#101f27" strokeWidth="3.3" strokeLinecap="round"/>
          <path d="M0 -29 V-25" stroke={active ? '#fff' : '#ff9e50'} strokeWidth="2.4"/>
        </g>
      </svg>}
      <span style={{...abs, top: 72, width: 42, left: 19, textAlign: 'center', font: 'bold 10px/13px ' + mono,
        letterSpacing: '.5px', color: locked ? '#ffc575' : active ? '#fff' : '#ff8e50', textShadow: '0 0 6px #ff641649'}}>
        {locked ? 'AUTO' : value.toFixed(2)}
      </span>
      <span style={{...abs, left: -20, width: 120, top: 89, textAlign: 'center', textTransform: 'uppercase',
        color: paper, textShadow: '0 1px 1px #000', font: '700 11px/12px ' + font, letterSpacing: '1.35px'}}>{label}</span>
    </>}
  </Knob>
}

function Slipstream(kit, {art, meter, frame, off, specs}) {
  return <div style={{position: 'relative', width: W, height: H, borderRadius: 9, overflow: 'hidden',
    background: 'repeating-linear-gradient(#f7fcff04 0 1px, #030e1106 1px 2px, transparent 2px 4px), linear-gradient(115deg, #344951, #213a44 46%, #12242e 100%)',
    boxShadow: 'inset 0 1px 0 #ffffff70, inset 0 -3px 2px #061117, inset 0 0 0 1px #0e181e, inset 0 0 22px #0e171d50'}}>
    <Horizon kit={kit} art={art} meter={meter} frame={frame} off={off}/>
    <div style={{...abs, left: 248, top: 4, bottom: 4, width: 1, background: '#071820', boxShadow: '1px 0 #ffffff26'}}/>
    {[11, H-21].map(y => <span key={y} style={{...abs, left: W-22, top: y, width: 10, height: 10, borderRadius: 9,
      background: 'linear-gradient(135deg,#bcbbb1,#45555b 39%,#10181f 40% 54%,#8c9692 56%,#47535a)',
      boxShadow: '0 0 0 1px #0a141c, 0 1px 1px 1px #ffffff34'}}/>)}
    {specs.map((spec, i) => <Dial key={spec.name} spec={spec} art={art} kit={kit}
      x={315 + i%3 * 126} y={54 + Math.floor(i/3) * 117}/>)}
  </div>
}

export default scene({
  assets: {
    'coast': 'coast.webp',
    'dial': 'dial.webp',
  },
  width: W, height: H,
  draw: Slipstream,
})
