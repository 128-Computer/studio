// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'
import {useEffect, useRef} from 'react'

const abs = {position:'absolute'}
const print = {font:'900 15px/1 Helvetica Neue, Arial, sans-serif', letterSpacing:1.2, color:'#29150b'}
const controls = [['drive',363,67], ['tight',459,49], ['sag',540,49], ['mix',621,49], ['level',717,67]]

function Badge() {
  const mark = 'M0 0H21L25 4V13L21 16L25 19V30L21 34H0ZM8 7V13H16L17 12V8L16 7ZM8 20V27H16L17 26V21L16 20Z '+
    'M27 34L34 0H47L54 34H45L44 27H36L35 34ZM37 20H43L40 5Z '+
    'M61 0H81V8H66L65 9V25L66 26H81V34H61L56 29V5Z '+
    'M85 0H93V13H96L102 0H112L102 16L111 34H101L95 21H93V34H85Z '+
    'M115 0H124V26H138V34H115Z M142 0H151V34H142Z '+
    'M156 0H164L175 19V0H183V34H175L164 15V34H156Z '+
    'M188 0H212V7H197V13H209V20H197V27H212V34H188Z '+
    'M-7 39H117L108 44L213 39L85 51L95 44Z'
  return <svg style={{...abs,left:401,top:165}} width="275" height="31" viewBox="0 0 456 51" aria-hidden="true">
    <path fill="#29150b" d="M0 16H104L100 23H16ZM12 28H97L94 32H27ZM346 16H456L440 23H343ZM341 28H446L429 32H339Z"/>
    <path transform="translate(125 0) skewX(-14)" fillRule="evenodd" fill="#29150b" d={mark}/>
  </svg>
}

function Faceplate({Knob, dial}) {
  return <>
    <Badge/>
    {controls.map(([name,x,size])=><Knob key={name} name={name} size={size} style={{left:x-size/2,top:235-size/2}}>
      {({t})=><>
        <svg width={size} height={size} viewBox="-32 -32 64 64" aria-hidden="true">
          {Array.from({length:21},(_,i)=><path key={i} d={i%2?'M0-37v3':'M0-40v6'} stroke="#321d0c" strokeWidth={i%2?1.3:2}
            transform={'rotate('+(-135+13.5*i)+')'}/>)}
        </svg>
        <img alt="" draggable={false} src={dial} width={size} height={size}
          style={{...abs,inset:0,filter:'drop-shadow(1px 4px 3px #200d00c9)',transform:'rotate('+(-135+270*t)+'deg)'}}/>
        <span style={{...abs,...print,left:'50%',transform:'translateX(-50%)',top:size/2+37}}>{name.toUpperCase()}</span>
      </>}
    </Knob>)}
  </>
}

function Cabinet({face, layers}) {
  const {kit:{Surface}, meter, frame, params, off, toggleBypass} = face
  const needle = useRef(null), cone = useRef(null), heat = useRef(null)
  useEffect(()=>{
    const media = cone.current.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)')
    let vu=0, speed=0, punch=0, warm=0, idle=false
    return frame(dt=>{
      const live = !off && meter.insert('backline-128')
      const peak = live ? Math.max(live.left,live.right) : 0
      if (idle && peak < .0001) return
      // The movement has a spring return and a damped stop at each end.
      const db = 20*Math.log10(peak+.00001)+12
      const target = Math.min(1,Math.max(0,db < -10 ? .21+(db+10)*.017 : db < -5
        ? .37+(db+5)*.032 : .73+db*.072))
      for (let left=dt;left>0;left-=1/120) {
        const h=Math.min(left,1/120), k=target>vu ? 28 : 15
        speed+=h*(k*k*(target-vu)-1.42*k*speed)
        vu+=h*speed
        if (vu<0 || vu>1) { vu=Math.max(0,Math.min(1,vu)); speed=0 }
      }
      const load=Math.min(1,(live?.bass || 0)*6)
      punch+=(load-punch)*(1-Math.exp(-dt*(load>punch?65:21)))
      const drive=Math.min(1,peak*4)
      warm+=(drive-warm)*(1-Math.exp(-dt*(drive>warm?5:1.9)))
      idle=vu<.001 && Math.abs(speed)<.01 && punch<.001 && warm<.001
      needle.current.style.transform='rotate('+(-36+71*(idle?0:vu))+'deg)'
      const quiet=media.matches || idle
      cone.current.style.transform='scale('+(quiet?1:1+.038*punch)+')'
      cone.current.style.filter=quiet?'':'brightness('+(1+.48*punch)+')'
      // The centre filament holds heat. The outer pair follow the stereo attack.
      const tubes=heat.current.children
      for (let i=0;i<3;i++) {
        const transient=i===1 ? warm : Math.min(1,4*((i===0?live?.left:live?.right) ?? 0))
        tubes[i].style.opacity=String(.1+(quiet?0:.53*warm+.37*transient))
      }
    }, {audition:true})
  },[frame,meter,off])
  // Move from the surround to the dust cap. Raise the mic to blend in the room.
  const x = 55+params.mic*102, y = 186-params.room*84
  const angle = 52+12*params.mic
  const length = 146-params.room*28
  const endX = x+Math.cos(angle*Math.PI/180)*length, endY = y+Math.sin(angle*Math.PI/180)*length
  const hint = 'Drag the microphone right for a brighter tone, up for more room'
  return <>
    <div ref={cone} aria-hidden="true" style={{...abs,left:49,top:49,width:220,height:220,borderRadius:'50%',
      backgroundImage:'url('+layers.body.url+')',backgroundPosition:'-49px -49px',backgroundSize:'800px 320px'}}/>
    <svg width={800} height={320} aria-hidden="true" style={{...abs,inset:0}}>
      <path d={'M'+endX+' '+endY+' q32 65 -10 150'} stroke="#0f0e0d" strokeWidth="11" fill="none"/>
      <path d={'M'+(endX-2)+' '+endY+' q32 65 -10 150'} stroke="#504d49" strokeWidth="2" fill="none"/>
    </svg>
    <img src={layers.mic.url} alt="" draggable={false} style={{...abs,left:x,top:y-length*.153,width:length,transformOrigin:'0 50%',
      transform:'rotate('+angle+'deg)',filter:'drop-shadow(7px 5px 5px #000d)',pointerEvents:'none'}}/>
    <div data-tip-value={'Mic '+Math.round(params.mic*100)+'%   ·   Room '+Math.round(params.room*100)+'%'} data-tip={hint}
      onDoubleClick={e=>e.stopPropagation()}>
      <Surface face={face} relative rect={[26,28,266,269]} names={['mic','room']} label={hint} change={(mic,room)=>({mic,room})}/>
    </div>
    <div style={{...abs,left:327,top:36,width:188,height:98,overflow:'hidden',borderRadius:12,pointerEvents:'none'}}>
      <div ref={needle} style={{...abs,left:93,top:32,width:2,height:138,background:'#25130c',boxShadow:'2px 2px 2px #5b27007a',
        transformOrigin:'bottom',transform:'rotate(-36deg)'}}/>
    </div>
    <div ref={heat} aria-hidden="true" style={{...abs,left:549,top:33,width:204,height:104,mixBlendMode:'screen',pointerEvents:'none'}}>
      {[0,1,2].map(i=><i key={i} style={{...abs,left:i*68,width:68,height:104,opacity:.1,
        background:'radial-gradient(ellipse,#ffffcb 1%,#ffb628 14%,#ff4c00aa 37%,transparent 71%)',
        maskImage:'repeating-linear-gradient(black 0 16px,#0002 17px 21px,black 22px)'}}/>)}
    </div>
    <button type="button" aria-label="Amp power" aria-pressed={!off} title={off?'Turn amp on':'Bypass amp'} disabled={!toggleBypass}
      onClick={toggleBypass} onDoubleClick={e=>e.stopPropagation()} style={{...abs,left:537,top:25,width:230,height:120,
        border:0,borderRadius:15,cursor:toggleBypass?'pointer':'default',background:off?'#090500dc':'transparent'}}/>
  </>
}

function Backline(kit, face) {
  const layers = face.art?.layers
  if (!layers) return null
  return <div data-backline="" style={{position:'relative',width:800,height:320,overflow:'hidden',background:'#3a1c0d'}}>
    <img src={layers.body.url} alt="" width={800} height={320} draggable={false} style={{...abs,inset:0}}/>
    <Cabinet face={face} layers={layers}/>
    <Faceplate Knob={kit.Knob} dial={layers.dial.url}/>
  </div>
}

export default scene({
  width: 800, height: 320,
  assets: {body: 'cabinet.webp', dial: 'bakelite.webp', mic: 'mic.webp'},
  draw: Backline,
})
