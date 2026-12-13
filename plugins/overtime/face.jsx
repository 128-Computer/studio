// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'
import {useState, useRef} from 'react'

const lengths = ['1/32','1/16','1/8','1/4','1/2','1','2','4','8']
const modes = ['Loop','Half','Reverse','Hold']
function Overtime(kit, face) {
  const {Panel, Dial, Rail, Screen, Surface, Detail, rect: box} = kit
  const [volume, select] = useState(false)
  const p = face.params, prefix = volume ? 'v' : 't'
  const names = [0,1,2,3,4].map(i => prefix+i)
  const bounds = [41,55,345,70]
  const color = volume ? '#4cfff9' : '#ff41f6'
  const history = useRef(new Float32Array(88))
  function draw({ctx:g,width:w,height:h}, {meter:m}) {
    const info = m.insert('overtime-128')
    const mode = 'mode' in face.patterned ? info?.mode ?? p.mode : p.mode
    const length = 'length' in face.patterned ? info?.length ?? p.length : p.length
    g.fillStyle = '#0b0413'; g.fillRect(0,0,w,h)
    const tape = history.current
    const running = m.playing()
    if (running) {
      tape.copyWithin(0,1)
      tape[87] = Math.min(1,m.level()*8)
    } else tape.fill(0)
    for (let i=0;i<88;i++) {
      const x=10+3*i, amp=tape[i]*29
      g.fillStyle=i%11 ? '#462252' : '#663271'
      g.fillRect(x,34,2,2)
      if (i%11===0) g.fillRect(x,5,1,60)
      g.fillStyle=volume ? '#138398ad' : '#ac26e099'
      g.fillRect(x,35-amp,2,2*amp)
    }
    g.strokeStyle = g.shadowColor = color; g.shadowBlur = 7; g.lineWidth = 1.7
    g.beginPath()
    for (let i=0;i<5;i++) {
      const y = volume || mode===4 ? p[names[i]] : mode===2 ? 1-i/4 : mode===1 ? i/8 : i/4
      const x = 10+i*66, top = 62-y*54
      g.lineTo(x,top); g.stroke()
      g.beginPath(); g.arc(x,top,3.2,0,Math.PI*2); g.fillStyle='#200d26'; g.fill(); g.stroke()
      g.beginPath(); g.moveTo(x,top)
    }
    if (m.playing() && info) {
      const phase=info.phase, j=Math.min(3,Math.floor(phase*4))
      const x=10+264*phase
      const u=mode===2 ? 1-phase : mode===1 ? phase*.5 : mode===4
        ? p['t'+j]+(p['t'+(j+1)]-p['t'+j])*(phase*4-j) : phase
      const read=10+264*u
      g.shadowBlur=0
      g.fillStyle=color; g.globalAlpha=.16+.25*m.audio.attack
      g.fillRect(x,4,read-x,h-8)
      g.globalAlpha=1
      g.fillStyle='white'; g.fillRect(x,0,1.4,h)
      g.fillStyle='#7afcff'; g.fillRect(read-2,3,4,6)
      g.fillRect(read-1,9,2,h-12)
    }
    g.fillStyle='#fdbaff'; g.font='bold 17px monospace'; g.textAlign='center'
    g.fillText(lengths[Math.round(length)],311,23)
  }
  return <Panel face={face}>
    <Screen face={face} rect={bounds} style={{borderRadius:6}} paint={draw}/>
    <Surface face={face} rect={[51,63,264,54]} names={names} label={volume ? 'Draw gain' : 'Draw playback position'}
      change={(x,y) => ({[names[Math.round(x*4)]]:y, ...(!volume && {mode:4})})}/>
    {['TIME','VOL'].map((label,i) => <button key={label} type="button" aria-pressed={volume===!!i}
      onClick={() => select(!!i)} style={{...box(345,83+i*20,48,18), border:0, padding:0, font:'bold 12px monospace',
        color:volume===!!i ? color : '#a481a6', background:'transparent', cursor:'pointer'}}>{label}</button>)}
    <Detail face={face} source={[413,71,27,23]} dest={[413,91]}/>
    <Rail face={face} name="mix" x={426} y={72} vertical length={87} cap={[415,95,23,15]} round={2}/>
    <Dial face={face} name="length" x={537} y={97} size={158} radius={.46} len={.09} color="#f7dbff"/>
    {modes.map((s,i) => {
      const selected = i===Math.round(p.mode), x=39+i*91
      return <button key={s} type="button" aria-pressed={selected} disabled={'mode' in face.patterned}
        onClick={() => face.set('mode',i)} style={{...box(x,145,79,36), padding:0, border:0, borderRadius:4,
          cursor:'pointer', background:'transparent', color:'white', font:'italic 900 16px Arial'}}>
        <Detail face={face} source={[selected ? 132 : 40,145,77,36]} dest={[0,0]} style={{borderRadius:4}}/>
        <span style={{...box(3,6,72,22), background:selected ? '#ec1362' : '#30252f', lineHeight:'22px',
          boxShadow:selected ? '0 0 10px #ff1769' : '0 0 4px #271c25'}}>{s.toUpperCase()}</span>
      </button>
    })}
  </Panel>
}

export default scene({
  assets: {panel: 'skin.webp'},
  width: 640, height: 200,
  draw: Overtime,
})
