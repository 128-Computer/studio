// Fold synth: a 2004 freeware synth window. Slate panel, a green LCD that
// draws the folded wave, one big knob with a blue arc.
import {useEffect, useRef} from 'react'

const W = 640, H = 200
const SLATE = '#2c333b', SLATE_HI = '#3a434d', EDGE = '#14181c', LCD = '#1b2611', LCD_ON = '#a6e04a', LCD_DIM = '#3d5420', BLUE = '#45a6ff', TXT = '#c9d3dc'
const SANS = 'Tahoma, Verdana, "Segoe UI", sans-serif'
const MONO = '"Lucida Console", "SF Mono", ui-monospace, monospace'
const LX = 150, LY = 52, LW = 300, LH = 120

function BigKnob({t}) {
  const a0 = -135, a = a0 + t * 270, r = 40, c = 50
  const arc = (from, to, rad) => {
    const p = d => [c + Math.sin(d * Math.PI / 180) * rad, c - Math.cos(d * Math.PI / 180) * rad]
    const [x1, y1] = p(from), [x2, y2] = p(to)
    return `M${x1} ${y1}A${rad} ${rad} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`
  }
  return <svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true">
    <path d={arc(-135, 135, 46)} stroke="#11161a" strokeWidth={5} fill="none" strokeLinecap="round"/>
    {t > .005 && <path d={arc(-135, a, 46)} stroke={BLUE} strokeWidth={5} fill="none" strokeLinecap="round"/>}
    <circle cx={c} cy={c} r={r} fill="#0f1215"/>
    <circle cx={c} cy={c} r={r - 3} fill="#4b5560"/>
    <circle cx={c} cy={c} r={r - 9} fill="#3b444e"/>
    <line x1={c} y1={c} x2={c + Math.sin(a * Math.PI / 180) * (r - 6)} y2={c - Math.cos(a * Math.PI / 180) * (r - 6)} stroke="#fff" strokeWidth={4} strokeLinecap="round"/>
  </svg>
}

export default function FoldFace({params, frame, meter, kit, art: pics}) {
  const {Knob} = kit
  const wave = useRef(null), ghost = useRef(null), led = useRef(null)
  const p = useRef(params)
  p.current = params

  useEffect(() => frame(() => {
    const amt = p.current.amount ?? .4
    const drive = 1 + 8 * amt
    const t = performance.now() / 1000
    let d = '', g = ''
    for (let x = 0; x <= LW - 16; x += 2) {
      const ph = x / (LW - 16) * Math.PI * 4 + t * 1.6
      const s = Math.sin(ph) * .95
      const y = Math.sin(s * drive) / Math.max(1, Math.sqrt(drive / 4))
      const px = LX + 8 + x
      d += (x ? 'L' : 'M') + px.toFixed(1) + ' ' + (LY + LH / 2 - y * (LH / 2 - 14)).toFixed(1)
      g += (x ? 'L' : 'M') + px.toFixed(1) + ' ' + (LY + LH / 2 - s * (LH / 2 - 14)).toFixed(1)
    }
    wave.current?.setAttribute('d', d)
    ghost.current?.setAttribute('d', g)
    led.current?.setAttribute('fill', meter.playing() && meter.level() > .01 ? '#ff4b2b' : '#4a1a12')
  }), [frame, meter])

  const amt = params.amount ?? .4
  if (kit.hasArt(pics, 'panel')) {
    const sc = pics.scope ?? {x: LX, y: LY, w: LW, h: LH}, a = pics.arc ?? {cx: 546, cy: 116, r: 46, from: -135, to: 135}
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
        {pics.legends?.map((l, i) => <text key={i} x={l.x} y={l.y} fontFamily={MONO} fontSize={l.fontSize} fill={l.fill}>{l.text}</text>)}
        <circle ref={led} cx={W - 24} cy={15} r={3.5} fill="#4a1a12"/>
      </svg>
      <Knob name="amount" size={100} label="Fold" style={{position: 'absolute', left: 496, top: 66}}>{({t}) => kit.hasArt(pics, 'knob-amount-body') ? <kit.KnobArt art={pics} name="amount" t={t} size={100}/> : <BigKnob t={t}/>}</Knob>
    </div>
  }
  return <div style={{position: 'relative', width: W, height: H}}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      <rect x={0} y={0} width={W} height={H} fill={EDGE}/>
      <rect x={2} y={2} width={W - 4} height={H - 4} fill={SLATE}/>
      <rect x={2} y={2} width={W - 4} height={26} fill={SLATE_HI}/>
      <line x1={2} x2={W - 2} y1={28} y2={28} stroke={EDGE} strokeWidth={2}/>
      <text x={14} y={20} fontFamily={SANS} fontSize={13} fontWeight={700} fill={TXT}>FoldSynth</text>
      <text x={92} y={20} fontFamily={SANS} fontSize={10} fill="#8995a1">v1.0 · wavefolder</text>
      <rect x={W - 214} y={7} width={170} height={16} fill={LCD} stroke={EDGE}/>
      <text x={W - 208} y={19} fontFamily={MONO} fontSize={10.5} fill={LCD_ON}>001 Init Fold</text>
      <text x={W - 36} y={20} fontFamily={SANS} fontSize={12} fontWeight={700} fill="#8995a1">≡</text>
      <circle ref={led} cx={W - 24} cy={15} r={4} fill="#4a1a12" stroke={EDGE}/>
      <rect x={LX - 3} y={LY - 3} width={LW + 6} height={LH + 6} fill={EDGE}/>
      <rect x={LX} y={LY} width={LW} height={LH} fill={LCD}/>
      {[1, 2, 3].map(i => <line key={i} x1={LX + i * LW / 4} x2={LX + i * LW / 4} y1={LY} y2={LY + LH} stroke={LCD_DIM} strokeWidth={.6} strokeDasharray="2 3"/>)}
      <line x1={LX} x2={LX + LW} y1={LY + LH / 2} y2={LY + LH / 2} stroke={LCD_DIM} strokeWidth={.8}/>
      <path ref={ghost} fill="none" stroke={LCD_DIM} strokeWidth={1.4}/>
      <path ref={wave} fill="none" stroke={LCD_ON} strokeWidth={2}/>
      <text x={LX + 8} y={LY + 14} fontFamily={MONO} fontSize={9} fill={LCD_ON}>OSC · FOLD x{(1 + 8 * (params.amount ?? .4)).toFixed(1)}</text>
      <text x={20} y={64} fontFamily={SANS} fontSize={10} fontWeight={700} fill="#8995a1">SOUND</text>
      <rect x={20} y={72} width={108} height={20} fill="#20262c" stroke={EDGE}/>
      <text x={28} y={86} fontFamily={MONO} fontSize={10.5} fill={TXT}>foldsaw</text>
      <text x={20} y={114} fontFamily={SANS} fontSize={10} fontWeight={700} fill="#8995a1">USE</text>
      <text x={20} y={130} fontFamily={MONO} fontSize={10} fill={TXT}>.s("foldsaw")</text>
      <text x={20} y={146} fontFamily={MONO} fontSize={10} fill={TXT}>.fold(amount)</text>
      <text x={546} y={182} textAnchor="middle" fontFamily={SANS} fontSize={11} fontWeight={700} fill={TXT}>FOLD</text>
      <text x={546} y={58} textAnchor="middle" fontFamily={MONO} fontSize={11} fill={BLUE}>{Math.round((params.amount ?? .4) * 100)}%</text>
      {[[8, 36], [W - 8, 36], [8, H - 8], [W - 8, H - 8]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.5} fill="#596470" stroke={EDGE}/>)}
    </svg>
    <Knob name="amount" size={100} label="Fold" style={{position: 'absolute', left: 496, top: 66}}>{({t}) => <BigKnob t={t}/>}</Knob>
  </div>
}
FoldFace.size = {width: W, height: H}
