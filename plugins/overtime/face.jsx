// SPDX-License-Identifier: GPL-3.0-or-later
import {useState} from 'react'

const lengths = ['1/32','1/16','1/8','1/4','1/2','1','2','4','8']
const modes = ['Loop','Half','Reverse','Hold']
export default function Overtime(face) {
  const {Panel, Dial, Rail, Screen, Surface, Detail, rect: box} = face.kit
  const [volume, select] = useState(false)
  const p = face.params, prefix = volume ? 'v' : 't'
  const names = [0,1,2,3,4].map(i => prefix+i)
  const bounds = [41,55,345,70]
  const color = volume ? '#4cfff9' : '#ff41f6'
  const bins = new Uint8Array(112)
  function draw(g,w,h,m) {
    const info = m.insert('overtime-128')
    const mode = 'mode' in face.patterned ? info?.mode ?? p.mode : p.mode
    const length = 'length' in face.patterned ? info?.length ?? p.length : p.length
    g.fillStyle = '#0b0413'; g.fillRect(0,0,w,h)
    g.fillStyle = '#462252'
    for (let x=0;x<w;x+=4) for (let y=0;y<h;y+=4) g.fillRect(x,y,1,1)
    m.spectrum(bins)
    g.fillStyle = '#9721ca99'
    bins.forEach((v,i) => g.fillRect(i*3, h/2-v/10,2,v/5))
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
      g.fillStyle = 'white'; g.fillRect(10+264*info.phase,0,1.4,h)
    }
    g.fillStyle='#fdbaff'; g.font='bold 17px monospace'; g.textAlign='center'
    g.fillText(lengths[Math.round(length)],311,23)
  }
  return <Panel face={face}>
    <Screen face={face} rect={bounds} style={{borderRadius:6}} draw={draw}/>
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
