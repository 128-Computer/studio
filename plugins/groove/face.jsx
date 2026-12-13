// Groove: a late-90s sampling groovebox. Moulded warm-grey plastic, a
// backlit dot-matrix LCD that draws the sixteen steps with the swing applied,
// a big ribbed data wheel, and rubber pads that light as the track plays.
import {scene} from '../../lib/scene'
import {useEffect, useId, useRef} from 'react'

const printedLegends = [{x: 30, y: 186, fontSize: 8, letterSpacing: '0.22em', fontWeight: 700, fill: '#49453e', textByFunction: {shuffle: 'SWING · 16TH NOTES', humanize: 'HUMANIZE · SEEDED, SAME EVERY TAKE'}}]
const printedPads = {x: 453.5, y: 51, w: 29, h: 25, columns: 4, rows: 4, stepX: 38, stepY: 34, firstPad: 'bottom-left'}
const W = 640, H = 200
const LCD_INK = '#1f2a10', LCD_GHOST = '#97a35c'
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const PIX = '"Silkscreen", "Press Start 2P", "SF Mono", ui-monospace, monospace'
const LX = 30, LY = 52, LW = 262, LH = 104
const GX = LX + 14, GY = LY + 48, GW = LW - 28, GH = 34

const seeded = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x) }

function Defs({id}) {
  return <defs>
    <radialGradient id={`${id}padlit`} cx=".5" cy=".42" r=".7">
      <stop offset="0" stopColor="#ffd9a8"/><stop offset=".45" stopColor="#ff8a2a"/><stop offset="1" stopColor="#c24a0e"/>
    </radialGradient>
  </defs>
}

function GrooveFace(kit, {params, frame, meter, fn, art: pics}) {
  const {Knob} = kit
  const id = 'gv' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const swing = fn !== 'humanize'
  const amt = params.amount ?? 0
  const pads = useRef([]), head = useRef(null), ticks = useRef([])
  const p = useRef(params)
  p.current = params
  const readout = swing ? `${(50 + amt * 50 / 3).toFixed(1)}%` : `±${Math.round(amt * 100)}`

  const grid = <>
    <line x1={GX} x2={GX + GW} y1={GY + GH + 4} y2={GY + GH + 4} stroke={LCD_INK} strokeWidth={1}/>
    {[...Array(17)].map((_, i) => <line key={i} x1={GX + i * GW / 16} x2={GX + i * GW / 16} y1={GY + GH + 2} y2={GY + GH + (i % 4 === 0 ? 8 : 5)} stroke={LCD_INK} strokeWidth={1}/>)}
    {[0, 1, 2, 3].map(b => <text key={b} x={GX + b * GW / 4 + 2} y={LY + LH - 5} fontFamily={PIX} fontSize={7} fill={LCD_INK}>{b + 1}</text>)}
  </>
  useEffect(() => {
    const flash = new Float32Array(16), levels = new Float32Array(16)
    let previous = -1
    return frame(dt => {
      const a = p.current.amount ?? 0
      const playing = meter.playing()
      const pos = playing ? meter.position() : 0
      const step = Math.floor(((pos % 1) + 1) % 1 * 16)
      if (!playing) levels.fill(0)
      if (step!==previous) levels[step]=0
      previous=step
      const hit=Math.min(1,meter.peak()*5)
      levels[step]=Math.max(levels[step],hit)
      flash[step]=Math.max(flash[step],hit)
      for (let i = 0; i < 16; i++) {
        flash[i] *= Math.exp(-dt*7)
        const bar=ticks.current[i]?.firstElementChild
        if (bar) {
          const h=playing ? 3+(GH-3)*levels[i] : GH-(i%4===0 ? 0 : i%2 ? 14 : 8)
          bar.setAttribute('y',String(GY+GH-h))
          bar.setAttribute('height',String(h))
        }
        const pad = pads.current[i]
        if (pad) pad.setAttribute('opacity', String(flash[i]))
        const off = swing ? (i % 2 ? a / 3 : 0) : (seeded(i) - .2) * a / 2
        ticks.current[i]?.setAttribute('transform', `translate(${(off * GW / 16).toFixed(2)} 0)`)
      }
      head.current?.setAttribute('transform', `translate(${(((pos % 1) + 1) % 1 * GW).toFixed(1)} 0)`)
      head.current?.setAttribute('opacity', playing ? '1' : '0')
    })
  }, [frame, meter, swing])

  return <div style={{position: 'relative', width: W, height: H}}>
    <kit.Img art={pics} name="panel" x={0} y={0} w={W} h={H}/>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      <Defs id={id}/>
      {grid}
      {printedLegends.map((l, i) => <text key={i} x={l.x} y={l.y} fontFamily={SANS} fontSize={l.fontSize} fontWeight={l.fontWeight} letterSpacing={l.letterSpacing} fill={l.fill}>{l.textByFunction?.[fn] ?? l.text}</text>)}
      <text x={LX + 10} y={LY + 18} fontFamily={PIX} fontSize={11} fill={LCD_INK}>{swing ? 'SWING' : 'HUMANIZE'}</text>
      <text x={LX + LW - 10} y={LY + 34} textAnchor="end" fontFamily={PIX} fontSize={24} fill={LCD_GHOST}>{swing ? '88.8%' : '±888'}</text>
      <text x={LX + LW - 10} y={LY + 34} textAnchor="end" fontFamily={PIX} fontSize={24} fill={LCD_INK}>{readout}</text>
      <text x={LX + 10} y={LY + 32} fontFamily={PIX} fontSize={7.5} fill={LCD_INK}>{swing ? 'OFFBEATS LATE' : 'DRIFT'}</text>
      {[...Array(16)].map((_, i) => <g key={i} ref={el => { ticks.current[i] = el }}>
        <rect x={GX + i * GW / 16 + 2} y={GY + (i % 4 === 0 ? 0 : i % 2 ? 14 : 8)} width={GW / 16 - 4} height={i % 4 === 0 ? GH : i % 2 ? GH - 14 : GH - 8} fill={LCD_INK} opacity={i % 2 && swing ? .75 : 1}/>
      </g>)}
      <g ref={head} opacity={0}><path d={`M${GX - 4} ${GY - 6}h8l-4 6z`} fill={LCD_INK}/><line x1={GX} x2={GX} y1={GY} y2={GY + GH + 4} stroke={LCD_INK} strokeWidth={1} strokeDasharray="1.5 1.5"/></g>
      {[...Array(16)].map((_, i) => {
        const r = Math.floor(i / 4), c = i % 4
        const pl = printedPads
        return <rect key={i} ref={el => { pads.current[i] = el }} x={pl.x + c * pl.stepX} y={pl.y + (pl.rows - 1 - r) * pl.stepY} width={pl.w} height={pl.h} rx={4} fill={`url(#${id}padlit)`} opacity={0} style={{mixBlendMode: 'screen'}}/>
      })}
    </svg>
    <Knob name="amount" size={112} label={swing ? 'Swing' : 'Humanize'} style={{position: 'absolute', left: 316, top: 44}}>{({t}) => <kit.KnobArt art={pics} name="amount" t={t} size={112}/>}</Knob>
  </div>
}

export default scene({
  assets: {
    'panel': 'panel.webp',
    'knob-amount-body': 'knob-amount-body.webp',
    'knob-amount-pointer': 'knob-amount-pointer.webp',
  },
  width: W, height: H,
  draw: GrooveFace,
})
