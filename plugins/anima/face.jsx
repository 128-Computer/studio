// SPDX-License-Identifier: GPL-3.0-or-later
export default function Anima(face) {
  const {Panel, Screen, Rail, Detail, Dial, rect: box} = face.kit
  const samples = new Float32Array(512)
  function draw(g,w,h,m,now) {
    const p = m.playing() && m.event()?.animavoice || face.params
    const active = m.scope(samples)
    g.fillStyle = '#021919'
    g.fillRect(0,0,w,h)
    g.fillStyle = '#114039'
    for (let i=0;i<w;i+=18) g.fillRect(i,0,.65,h)
    for (let i=9;i<h;i+=18) g.fillRect(0,i,w,.65)
    g.shadowColor='#65ffd0'; g.shadowBlur=8
    const energy = Math.min(1,m.level()*9)
    for (let k=0;k<6;k++) {
      g.strokeStyle = k ? '#76ffca68' : '#caffbc'
      g.lineWidth = k ? 1 : 1.6
      g.beginPath()
      for (let i=0;i<=w;i++) {
        const u=i/w
        const phase = active ? now*8 : 0
        const shape = Math.sin((1+p.body)*u*Math.PI+phase+k) * (14+p.material*10)
        const v = active ? samples[i+k*30]*70 + shape*energy : shape
        g.lineTo(i, h/2+Math.sin(u*Math.PI)*v)
      }
      g.stroke()
    }
    g.fillStyle='#93e5cb'; g.font='bold 10px monospace'
    g.fillText(['STRIKE','PLUCK','BOW','BREATH'][Math.round(p.excite)],8,14)
    g.textAlign='right'; g.fillText(['STRING','MEMBRANE','BEAM','HOLLOW'][Math.round(p.body)],w-8,14)
  }
  return <Panel face={face}>
    <Screen face={face} rect={[173,30,267,115]} draw={draw} style={{borderRadius:10}}/>
    <Dial face={face} name="excite" x={74} y={124} size={64} angle={-35} color="#271805" len={.32}/>
    <Dial face={face} name="decay" x={517} y={97} size={61} angle={32} color="#ffebb7"/>
    <Dial face={face} name="body" x={596} y={97} size={61} angle={32} color="#ffebb7"/>
    <Detail face={face} source={[258,156,66,39]} dest={[317,156]} style={{maskImage:'linear-gradient(90deg,transparent,black 16%,black 83%,transparent)'}}/>
    <Rail face={face} name="material" x={222} y={170} length={169} cap={[330,160,37,19]}/>
    <span style={{...box(412,160,63,20), font:'bold 12px/20px Georgia', textAlign:'center', color:'#271805',
      background:'#e8d6b9', boxShadow:'0 0 6px #e8d6b9'}}>RUBBER</span>
  </Panel>
}
