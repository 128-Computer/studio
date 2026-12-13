// Fold synth: a 2004 freeware synth window. Slate panel, a green LCD that
// draws the folded wave, one big knob with a blue arc.
import {scene} from '../../lib/scene'
import {useEffect, useRef} from 'react'

const printedScope = {x: 150, y: 52, w: 300, h: 120}
const printedArc = {cx: 546, cy: 116, r: 46, from: -135, to: 135}
const printedLegends = [{text: '001 Init Fold', x: 432, y: 19, fontSize: 10.5, fill: '#a6e04a', fontFamily: 'monospace'}]
const W = 640, H = 200
const LCD_ON = '#a6e04a', LCD_DIM = '#3d5420', BLUE = '#45a6ff'
const MONO = '"Lucida Console", "SF Mono", ui-monospace, monospace'
const LX = 150, LY = 52, LW = 300, LH = 120

function FoldFace(kit, {params, frame, meter, art: pics}) {
  const {Knob} = kit
  const wave = useRef(null), ghost = useRef(null), led = useRef(null)
  const p = useRef(params)
  p.current = params

  const scope = useRef(new Float32Array(512))
  useEffect(() => frame(() => {
    const amt = p.current.amount ?? .4
    const drive = 1 + 8 * amt
    const samples = scope.current
    const live = meter.scope(samples)
    // Trigger on the rising zero crossing to keep the fold readable.
    let start=0
    while (start<128 && !(samples[start]<=0 && samples[start+1]>0)) start++
    const gain = Math.min(10,.96/Math.max(.001,meter.peak()))
    let d = '', g = ''
    for (let x = 0; x <= LW - 16; x += 2) {
      const ph = x / (LW - 16) * Math.PI * 4
      const s = Math.sin(ph) * .95
      const model = Math.sin(s * drive) / Math.max(1, Math.sqrt(drive / 4))
      const y = live ? samples[start+Math.floor(380*x/(LW-16))]*gain : model
      const px = LX + 8 + x
      d += (x ? 'L' : 'M') + px.toFixed(1) + ' ' + (LY + LH / 2 - y * (LH / 2 - 14)).toFixed(1)
      g += (x ? 'L' : 'M') + px.toFixed(1) + ' ' + (LY + LH / 2 - (live ? model : s) * (LH / 2 - 14)).toFixed(1)
    }
    wave.current?.setAttribute('d', d)
    ghost.current?.setAttribute('d', g)
    led.current?.setAttribute('fill', meter.audio.attack > .25 ? '#fff085' : meter.level()>.005 ? '#ff4b2b' : '#4a1a12')
  }), [frame, meter])

  const amt = params.amount ?? .4
  const sc = printedScope, a = printedArc
  const pt = d => [a.cx + Math.sin(d * Math.PI / 180) * a.r, a.cy - Math.cos(d * Math.PI / 180) * a.r]
  const end = a.from + amt * (a.to - a.from), [x1, y1] = pt(a.from), [x2, y2] = pt(end)
  return <div style={{position: 'relative', width: W, height: H}}>
    <kit.Img art={pics} name="panel" x={0} y={0} w={W} h={H}/>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      <g transform={`translate(${sc.x} ${sc.y}) scale(${sc.w / LW} ${sc.h / LH}) translate(${-LX} ${-LY})`}>
        <path ref={ghost} fill="none" stroke={LCD_DIM} strokeWidth={1.4}/>
        <path ref={wave} fill="none" stroke={LCD_ON} strokeWidth={2}/>
      </g>
      <text x={sc.x + 8} y={sc.y + 14} fontFamily={MONO} fontSize={9} fill={LCD_ON}>OSC · FOLD x{(1 + 8 * amt).toFixed(1)}</text>
      {amt > .005 && <path d={`M${x1} ${y1}A${a.r} ${a.r} 0 ${end - a.from > 180 ? 1 : 0} 1 ${x2} ${y2}`} stroke={BLUE} strokeWidth={4} fill="none" strokeLinecap="round"/>}
      <text x={a.cx} y={58} textAnchor="middle" fontFamily={MONO} fontSize={11} fill={BLUE}>{Math.round(amt * 100)}%</text>
      {printedLegends.map((l, i) => <text key={i} x={l.x} y={l.y} fontFamily={MONO} fontSize={l.fontSize} fill={l.fill}>{l.text}</text>)}
      <circle ref={led} cx={W - 24} cy={15} r={3.5} fill="#4a1a12"/>
    </svg>
    <Knob name="amount" size={100} label="Fold" style={{position: 'absolute', left: 496, top: 66}}>{({t}) => <kit.KnobArt art={pics} name="amount" t={t} size={100}/>}</Knob>
  </div>
}

export default scene({
  assets: {
    'panel': 'panel.webp',
    'knob-amount-body': 'knob-amount-body.webp',
    'knob-amount-pointer': 'knob-amount-pointer.webp',
  },
  width: W, height: H,
  draw: FoldFace,
})
