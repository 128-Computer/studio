// Groove: a late-90s sampling groovebox. Moulded warm-grey plastic, a
// backlit dot-matrix LCD that draws the sixteen steps with the swing applied,
// a big ribbed data wheel, and rubber pads that light as the track plays.
import {useEffect, useId, useMemo, useRef} from 'react'

const W = 640, H = 200
const INK = '#2b2925', DIM = '#6f6a60', LCD_INK = '#1f2a10', LCD_GHOST = '#97a35c'
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const PIX = '"Silkscreen", "Press Start 2P", "SF Mono", ui-monospace, monospace'
const LX = 30, LY = 52, LW = 262, LH = 104
const GX = LX + 14, GY = LY + 48, GW = LW - 28, GH = 34
const PX = 452, PY = 50, PS = 32, PG = 6, PH = 28

const seeded = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x) }

function Defs({id}) {
  return <defs>
    <linearGradient id={`${id}body`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#d9d4c7"/><stop offset=".08" stopColor="#cdc8ba"/><stop offset=".92" stopColor="#c2bcad"/><stop offset="1" stopColor="#a9a394"/>
    </linearGradient>
    <linearGradient id={`${id}deck`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#3b3a37"/><stop offset="1" stopColor="#2a2927"/>
    </linearGradient>
    <linearGradient id={`${id}lcd`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#c8d47c"/><stop offset="1" stopColor="#adbb5e"/>
    </linearGradient>
    <pattern id={`${id}dots`} width="2.4" height="2.4" patternUnits="userSpaceOnUse">
      <rect width="2.4" height="2.4" fill="#000" fillOpacity=".05"/><rect width="1.8" height="1.8" fill="#fff" fillOpacity=".07"/>
    </pattern>
    <radialGradient id={`${id}pad`} cx=".5" cy=".38" r=".75">
      <stop offset="0" stopColor="#6c6a64"/><stop offset=".7" stopColor="#57554f"/><stop offset="1" stopColor="#45433e"/>
    </radialGradient>
    <radialGradient id={`${id}padlit`} cx=".5" cy=".42" r=".7">
      <stop offset="0" stopColor="#ffd9a8"/><stop offset=".45" stopColor="#ff8a2a"/><stop offset="1" stopColor="#c24a0e"/>
    </radialGradient>
    <radialGradient id={`${id}wheel`} cx=".42" cy=".36" r=".8">
      <stop offset="0" stopColor="#4d4c49"/><stop offset=".6" stopColor="#2b2a28"/><stop offset="1" stopColor="#151514"/>
    </radialGradient>
    <radialGradient id={`${id}dimple`} cx=".6" cy=".65" r=".7">
      <stop offset="0" stopColor="#3c3b38"/><stop offset="1" stopColor="#121211"/>
    </radialGradient>
    <filter id={`${id}grain`} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="2"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .07 0"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
  </defs>
}

function Wheel({t, id}) {
  const a = t * 300
  return <svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">
    <circle cx={56} cy={56} r={54} fill="#8f8a7d"/>
    <circle cx={56} cy={56} r={52} fill="#1a1918"/>
    <g transform={`rotate(${a} 56 56)`}>
      {[...Array(48)].map((_, i) => <rect key={i} x={55} y={5} width={2} height={7} rx={1} fill="#3d3c39" transform={`rotate(${i * 7.5} 56 56)`}/>)}
      <circle cx={56} cy={56} r={42} fill={`url(#${id}wheel)`}/>
      <circle cx={56} cy={56} r={42} fill="none" stroke="#000" strokeOpacity=".5"/>
      <circle cx={56} cy={28} r={8.5} fill={`url(#${id}dimple)`}/>
      <circle cx={56} cy={28} r={8.5} fill="none" stroke="#5c5b57" strokeWidth={.8}/>
    </g>
    <path d="M24 34a38 38 0 0 1 22 -14" stroke="#fff" strokeOpacity=".12" strokeWidth={3} fill="none" strokeLinecap="round"/>
  </svg>
}

export default function GrooveFace({params, frame, meter, kit, fn, art: pics}) {
  const {Knob} = kit
  const id = 'gv' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const swing = fn !== 'humanize'
  const amt = params.amount ?? 0
  const pads = useRef([]), head = useRef(null), ticks = useRef([])
  const p = useRef(params)
  p.current = params
  const readout = swing ? `${(50 + amt * 50 / 3).toFixed(1)}%` : `±${Math.round(amt * 100)}`

  const painted = kit.hasArt(pics, 'panel')
  const grid = <>
    <line x1={GX} x2={GX + GW} y1={GY + GH + 4} y2={GY + GH + 4} stroke={LCD_INK} strokeWidth={1}/>
    {[...Array(17)].map((_, i) => <line key={i} x1={GX + i * GW / 16} x2={GX + i * GW / 16} y1={GY + GH + 2} y2={GY + GH + (i % 4 === 0 ? 8 : 5)} stroke={LCD_INK} strokeWidth={1}/>)}
    {[0, 1, 2, 3].map(b => <text key={b} x={GX + b * GW / 4 + 2} y={LY + LH - 5} fontFamily={PIX} fontSize={7} fill={LCD_INK}>{b + 1}</text>)}
  </>
  const drawn = useMemo(() => <>
    <Defs id={id}/>
    <rect x={0} y={0} width={W} height={H} rx={14} fill="#77725f"/>
    <rect x={2} y={2} width={W - 4} height={H - 4} rx={12} fill={`url(#${id}body)`}/>
    <rect x={2} y={2} width={W - 4} height={H - 4} rx={12} fill="#fff" filter={`url(#${id}grain)`}/>
    <path d={`M14 3.5H${W - 14}`} stroke="#fff" strokeOpacity=".55" strokeWidth={1.2}/>
    <text x={30} y={34} fontFamily={SANS} fontSize={21} fontWeight={900} fontStyle="italic" letterSpacing="-.03em" fill={INK}>GROOVE</text>
    <rect x={128} y={20} width={44} height={17} rx={3} fill={INK}/>
    <text x={150} y={32.5} textAnchor="middle" fontFamily={SANS} fontSize={10} fontWeight={800} letterSpacing=".04em" fill="#d9d4c7">GR-16</text>
    <text x={182} y={32} fontFamily={SANS} fontSize={8.5} fontWeight={700} letterSpacing=".24em" fill={DIM}>RHYTHM TIMING · 16 LEVELS</text>
    <rect x={LX - 7} y={LY - 7} width={LW + 14} height={LH + 14} rx={6} fill="#24231f"/>
    <rect x={LX - 4} y={LY - 4} width={LW + 8} height={LH + 8} rx={4} fill="#11110f"/>
    <rect x={LX} y={LY} width={LW} height={LH} rx={2} fill={`url(#${id}lcd)`}/>
    <rect x={LX} y={LY} width={LW} height={LH} rx={2} fill={`url(#${id}dots)`}/>
    <text x={372} y={172} textAnchor="middle" fontFamily={SANS} fontSize={8.5} fontWeight={800} letterSpacing=".22em" fill={INK}>DATA</text>
    <rect x={PX - 8} y={PY - 8} width={4 * PS + 3 * PG + 16} height={4 * PH + 3 * PG + 16} rx={8} fill={`url(#${id}deck)`}/>
    <text x={30} y={186} fontFamily={SANS} fontSize={8} fontWeight={700} letterSpacing=".22em" fill={DIM}>{swing ? 'SWING · 16TH NOTES' : 'HUMANIZE · SEEDED, SAME EVERY TAKE'}</text>
  </>, [id, swing])

  useEffect(() => {
    let lastHits = -1, flash = new Float32Array(16)
    return frame(dt => {
      const a = p.current.amount ?? 0
      const playing = meter.playing()
      const pos = playing ? meter.position() : 0
      const step = Math.floor(((pos % 1) + 1) % 1 * 16)
      const hits = meter.hits()
      if (playing && hits !== lastHits) { lastHits = hits; flash[step] = 1 }
      for (let i = 0; i < 16; i++) {
        flash[i] = Math.max(0, flash[i] - dt * 3.5)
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
    {painted && <kit.Img art={pics} name="panel" x={0} y={0} w={W} h={H}/>}
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      {painted ? <Defs id={id}/> : drawn}
      {grid}
      {painted && pics.legends?.map((l, i) => <text key={i} x={l.x} y={l.y} fontFamily={SANS} fontSize={l.fontSize} fontWeight={l.fontWeight} letterSpacing={l.letterSpacing} fill={l.fill}>{l.textByFunction?.[fn] ?? l.text}</text>)}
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
        const x = PX + c * (PS + PG), y = PY + (3 - r) * (PH + PG)
        const pl = painted && pics.padLights
        if (pl) return <rect key={i} ref={el => { pads.current[i] = el }} x={pl.x + c * pl.stepX} y={pl.y + (pl.rows - 1 - r) * pl.stepY} width={pl.w} height={pl.h} rx={4} fill={`url(#${id}padlit)`} opacity={0} style={{mixBlendMode: 'screen'}}/>
        return <g key={i}>
          <rect x={x} y={y} width={PS} height={PH} rx={5} fill="#1b1a18"/>
          <rect x={x + 1.5} y={y + 1} width={PS - 3} height={PH - 3} rx={4} fill={`url(#${id}pad)`}/>
          <rect ref={el => { pads.current[i] = el }} x={x + 1.5} y={y + 1} width={PS - 3} height={PH - 3} rx={4} fill={`url(#${id}padlit)`} opacity={0}/>
          <text x={x + 5} y={y + 10} fontFamily={SANS} fontSize={6.5} fontWeight={700} fill="#b9b4a6" opacity={.7}>{String(i + 1).padStart(2, '0')}</text>
        </g>
      })}
    </svg>
    <Knob name="amount" size={112} label={swing ? 'Swing' : 'Humanize'} style={{position: 'absolute', left: 316, top: 44}}>{({t}) => kit.hasArt(pics, 'knob-amount-body') ? <kit.KnobArt art={pics} name="amount" t={t} size={112}/> : <Wheel t={t} id={id}/>}</Knob>
  </div>
}
GrooveFace.size = {width: W, height: H}
