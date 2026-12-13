// SPDX-License-Identifier: GPL-3.0-or-later
import {scene} from '../../lib/scene'
import {useRef} from 'react'

function Crosswire(kit, face) {
  const {Panel, Dial, Rail, Screen, Detail, Readout, rect: box} = kit
  const send = face.fn==='wire'
  const history = useRef([])
  const bins = new Uint8Array(256)
  const scope = index => ({ctx:g,width:w,height:h}, {meter:m, audio}) => {
    if (send && index === 1) {
      g.fillStyle='#130c05'; g.fillRect(0,0,w,h)
      g.fillStyle=g.shadowColor='#ffba51'; g.shadowBlur=9; g.textAlign='center'
      g.font='bold 12px monospace'; g.fillText('CARRIER SEND',w/2,21)
      g.fillRect(18,72,Math.min(1,m.level()*9)*(w-36),3)
      g.font='bold 32px monospace'; g.fillText('0'+Math.round(face.params.bus),w/2,56)
      return
    }
    // Scroll a tiny phosphor buffer and write only the incoming column.
    if (!m.playing()) { history.current[index]=null; return }
    let strip = history.current[index]
    if (!strip) {
      const canvas = g.canvas.ownerDocument.createElement('canvas')
      canvas.width=88; canvas.height=24
      strip = history.current[index] = canvas.getContext('2d')
    }
    const bands = !send && m.insert('crosswire-128')?.bands
    if (!bands) m.spectrum(bins)
    strip.drawImage(strip.canvas,-1,0)
    let strongest=0, row=0
    for (let j=0;j<24;j++) {
      const v=bands ? Math.min(1,Math.sqrt(bands[index*24+j]*12)) : bins[Math.floor(1.25**j)]/255
      if (v>strongest) { strongest=v; row=j }
      strip.fillStyle='rgb('+Math.floor(36+219*v)+' '+Math.floor(13+174*v*v)+' '+Math.floor(4+48*v)+')'
      strip.fillRect(87,23-j,1,1)
    }
    g.fillStyle='#140c05';g.fillRect(0,0,w,h)
    g.imageSmoothingEnabled=false
    if (!index) { g.translate(w,0); g.scale(-1,1) }
    g.drawImage(strip.canvas,0,0,w,h)
    g.fillStyle='#ffe6a4'
    g.globalAlpha=strongest
    g.fillRect(w-8-audio.attack*15,(23-row)*h/24,8+audio.attack*15,3)
    g.globalAlpha=1
    if (!index) { g.translate(w,0); g.scale(-1,1) }
    g.fillStyle='#ffdf94';g.font='bold 13px monospace';g.fillText(index?'B':'A',8,15)
  }
  return <Panel face={face}>
    <Screen face={face} rect={[113,40,175,94]} style={{borderRadius:17}} paint={scope(0)}/>
    <Screen face={face} rect={[352,40,175,94]} style={{borderRadius:17}} paint={scope(1)}/>
    <Detail face={face} source={[249,153,55,38]} dest={[349,153]} style={{maskImage:'linear-gradient(90deg,transparent,black 10%,black 85%,transparent)'}}/>
    <Rail face={face} name={send?'thru':'morph'} x={159} y={172} length={321} cap={[355,155,38,34]}/>
    {send ? <>
      {[18,553].map((left,i) => <div key={left} style={{...box(left,21,70,159), borderRadius:7,
        background:'linear-gradient(90deg,#292718,#413924 50%,#262318)', boxShadow:'inset 1px 1px 2px #938358,1px 2px 4px #000',
        color:'#ffdea4',font:'bold 12px monospace',textAlign:'center',paddingTop:9}}>
        {i?'THRU':'BUS'}
        <span style={{...box(10,42,49,49),pointerEvents:'none',borderRadius:'50%',zIndex:0,
          boxShadow:'0 1px 5px #000', background:'radial-gradient(circle at 34% 24%,#ac9674,#4b4134 43%,#141210 74%)'}}/>
        <Dial face={face} name={i?'thru':'bus'} x={35} y={67} size={49} color="#ffd48c" cover={false}/>
        <span style={{...box(0,112,70,22),font:'bold 16px monospace'}}>{i?Math.round(face.params.thru*100)+'%':face.params.bus}</span>
      </div>)}
      <span style={{...box(104,153,49,37), background:'#2c271b', color:'#ffd48c', font:'bold 13px/37px monospace', textAlign:'center'}}>THRU</span>
      <Readout face={face} name="bus" x={358} y={106} width={160} text={v=>'SEND TO BUS '+v}/>
      <span style={{...box(491,153,43,37), background:'#2c271b', color:'#ffd48c', font:'bold 12px/37px monospace', textAlign:'center'}}>{Math.round(face.params.thru*100)}%</span>
    </> : <>
      {['gainA','tilt','gainB','focus'].map((name,i) => <Dial key={name} face={face} name={name}
        size={47} x={i<2 ? 53 : 588} y={i%2 ? 145 : 66} len={.24} color="#fff0c1"/>)}
      <Readout face={face} name="formant" x={132} y={107} width={130} text={v=>'FORMANT '+v+' ST'}/>
      <Readout face={face} name="bus" x={356} y={107} width={73} text={v=>v?'BUS '+v:'INT'}/>
      <Readout face={face} name="pitch" x={436} y={107} width={78} text={v=>v+' HZ'}/>
    </>}
  </Panel>
}

export default scene({
  assets: {panel: 'skin.webp'},
  width: 640, height: 200,
  draw: Crosswire,
})
