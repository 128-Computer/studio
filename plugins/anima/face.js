// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'

function Anima(g, {params}) {
  const samples = new Float32Array(512)
  function draw({ctx:g,width:w,height:h}, {meter:m, time:now}) {
    const p = m.playing() && m.event()?.animavoice || params
    const active = m.scope(samples)
    g.fillStyle = '#021919'
    g.fillRect(0,0,w,h)
    g.fillStyle = '#114039'
    for (let i=0;i<w;i+=18) g.fillRect(i,0,.65,h)
    for (let i=9;i<h;i+=18) g.fillRect(0,i,w,.65)
    // Excite a family of standing modes with the track's own displacement.
    const body = Math.round(p.body), level = Math.min(1,m.level()*8)
    const strike = m.audio.attack, phase = active ? now*7 : 0
    const span = active ? 5+24*level+8*strike : 19
    g.shadowColor='#65ffd0'
    for (let k=6;k>=0;k--) {
      g.strokeStyle = k ? '#76ffca80' : '#caffbc'
      g.lineWidth = k ? 1 : 1.6
      g.shadowBlur = k ? 0 : 6
      g.beginPath()
      for (let i=0;i<=128;i++) {
        const u=i/128, a=u*Math.PI, edge=Math.sin(a)
        const mode=Math.sin(a*(2+Math.round(p.material*5)))*Math.cos(phase-k*.32)
        const bend=span*mode+Math.tanh(samples[i*3+k*7]*5)*13
        if (body===1 || body===3) {
          // A struck skin radiates outwards. Hollow bodies breathe in lobes.
          const r=1-k*.12+(.16*mode+(body===3?.2*Math.cos(6*a+phase):0))*level
          g.lineTo(w/2+86*r*Math.cos(a*2),h*.55+37*r*Math.sin(a*2)+bend*.14)
        } else {
          const y=body===2 ? bend*.67+(k-3)*4 : edge*(bend+(k-3)*3)
          g.lineTo(9+u*(w-18),h*.55+y)
        }
      }
      g.stroke()
    }
    g.shadowBlur=0
    g.fillStyle='#93e5cb'; g.font='bold 10px monospace'
    g.fillText(['STRIKE','PLUCK','BOW','BREATH'][Math.round(p.excite)],8,14)
    g.textAlign='right'; g.fillText(['STRING','MEMBRANE','BEAM','HOLLOW'][Math.round(p.body)],w-8,14)
  }
  g.screen([173,30,267,115], draw, {borderRadius:10})
  g.dial('excite', 74,124,64, {angle:-35,color:'#271805',len:.32})
  g.dial('decay', 517,97,61, {angle:32,color:'#ffebb7'})
  g.dial('body', 596,97,61, {angle:32,color:'#ffebb7'})
  g.detail([258,156,66,39], [317,156], {maskImage:'linear-gradient(90deg,transparent,black 16%,black 83%,transparent)'})
  g.rail('material', 222,170,169, [330,160,37,19])
  g.label('RUBBER', [412,160,63,20], {font:'bold 12px/20px Georgia',textAlign:'center',color:'#271805',
    background:'#e8d6b9',boxShadow:'0 0 6px #e8d6b9'})
}

export default scene({
  panel: true,
  assets: {panel: 'skin.webp'},
  draw: Anima,
})
