// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'
function Organism(kit, face) {
  const {Panel, Dial, Rail, Detail, Screen, Surface} = kit
  const p = face.params
  const names = ['e0','e1','e2','e3','e4']
  const signal = new Float32Array(512)
  function draw({ctx:g,width:w,height:h}, {meter:m, time:now, audio}) {
    const phase = m.scope(signal) ? now*(.1+4*p.evolve) : 0
    const body = Math.min(1,m.level()*8), split = audio.attack
    const amp = 8+12*p.grain+14*body
    g.fillStyle = '#00100cf7'; g.fillRect(0,0,w,h)
    // Two intertwined strands peel apart on attacks. Each rib samples the
    // waveform once and joins the two skins at the same coordinate.
    for (let k=-4;k<=4;k++) {
      g.strokeStyle = 'hsla('+(133+k*12)+',100%,58%,.69)'
      g.beginPath()
      for (let i=0;i<=w;i+=4) {
        const u=i/w, a=u*Math.PI
        const stem=Math.sin(a*(4+6*p.x)+phase)*amp
        const twist=Math.cos(a*(6+p.y*6)-phase*.6+k*.12)
        const rib=twist*k*(2+2*p.wave+3*split)+12*Math.tanh(signal[i+k*9+36]*6)
        const y=h/2+(stem+rib)*Math.sin(a)
        g.lineTo(i,y)
        if (k===4 && i%12===0 && body>.04) {
          g.fillStyle='#d5ff94'; g.fillRect(i-1,y-1,2,2)
        }
      }
      g.stroke()
    }
    g.strokeStyle='#e1ff79'; g.fillStyle='#daff75'; g.lineWidth=1.3
    g.beginPath()
    names.forEach((name,i) => {
      const x=50+i*60,y=111-77*p[name]
      g.lineTo(x,y); g.fillRect(x-2.5,y-2.5,5,5)
    })
    g.stroke()
  }
  function pad({ctx:g,width:w,height:h}, {meter:m}) {
    g.fillStyle='#021a04'; g.fillRect(0,0,w,h)
    for (let i=3;i<w;i+=9) for(let j=3;j<h;j+=9) {
      g.fillStyle='#528828'; g.fillRect(i,j,1.5,1.5)
    }
    const a=m.playing() ? m.time()*(.015+p.evolve**2*1.8) : 0
    g.strokeStyle='#55ff85'; g.shadowColor='#7cff31'; g.shadowBlur=7
    g.beginPath()
    for(let i=0;i<=100;i++) {
      const u=a-i/100, lfo=Math.sin(2*Math.PI*u)
      g.lineTo(w*(.68*p.x+.16*(1+lfo)),h*(1-.68*p.y-.16*(1+Math.sin(u*3.87+lfo*1.6))))
    }
    g.stroke()
    g.fillStyle='#feff62';g.beginPath();g.arc(w*p.x,h*(1-p.y),4+4*m.audio.attack,0,Math.PI*2);g.fill()
  }
  return <Panel face={face}>
    <Dial face={face} name="grain" size={51} x={42} y={74} angle={47} color="#efffac" radius={.41} len={.14}/>
    <Dial face={face} name="wave" size={51} x={42} y={141} angle={47} color="#efffac" radius={.41} len={.14}/>
    <Screen face={face} rect={[136,15,340,143]} paint={draw} style={{borderRadius:'50%'}}/>
    <Surface face={face} rect={[186,49,240,77]} label="Draw the amplitude envelope" names={names}
      change={(x,y) => ({[names[Math.round(x*4)]]:y})}/>
    <Screen face={face} rect={[507,48,112,93]} paint={pad} style={{borderRadius:16}}/>
    <Surface face={face} rect={[507,48,112,93]} label="Morph" names={['x','y']} change={(x,y) => ({x,y})}/>
    <Detail face={face} source={[392,162,65,31]} dest={[332,162]} style={{maskImage:'linear-gradient(90deg,transparent,black 10%,black 90%,transparent)'}}/>
    <Rail face={face} name="evolve" x={262} y={177} length={178} cap={[338,166,50,22]} round="50%"/>
  </Panel>
}

export default scene({
  assets: {panel: 'skin.webp'},
  width: 640, height: 200,
  draw: Organism,
})
