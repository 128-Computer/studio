// Glacier: an early-2000s freeware skin. A polar night over an ice shelf,
// an aurora drawn from the live spectrum that hangs in the air and fades
// slowly, faceted crystal knobs, and a status that knows when the stretch is
// still being computed.
import {useEffect, useId, useMemo, useRef} from 'react'

const W = 600, H = 210
const FROST = '#e8f6ff', ICE = '#9fd8f5', DEEP = '#0b1a33'
const THIN = '"Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif'
const MONO = '"SF Mono", ui-monospace, Menlo, monospace'
const SKY = {x: 18, y: 40, w: 370, h: 152}
const BANDS = 48

function Defs({id}) {
  return <defs>
    <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#040b1c"/><stop offset=".6" stopColor="#0d2547"/><stop offset="1" stopColor="#1d4a73"/>
    </linearGradient>
    <linearGradient id={`${id}shell`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#f4fbff"/><stop offset=".45" stopColor="#cfe9f7"/><stop offset="1" stopColor="#a7cde6"/>
    </linearGradient>
    <linearGradient id={`${id}shelf`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#f2fbff"/><stop offset=".35" stopColor="#bfe3f6"/><stop offset="1" stopColor="#5c9cc7"/>
    </linearGradient>
    <linearGradient id={`${id}aur`} x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stopColor="#5dffc8" stopOpacity=".9"/><stop offset=".55" stopColor="#4fd6ff" stopOpacity=".55"/><stop offset="1" stopColor="#b48cff" stopOpacity="0"/>
    </linearGradient>
    <radialGradient id={`${id}gem`} cx=".35" cy=".3" r=".9">
      <stop offset="0" stopColor="#ffffff"/><stop offset=".4" stopColor="#d5f0ff"/><stop offset="1" stopColor="#6fb4dc"/>
    </radialGradient>
    <filter id={`${id}blur`} x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
    <clipPath id={`${id}clip`}><rect x={SKY.x} y={SKY.y} width={SKY.w} height={SKY.h} rx={6}/></clipPath>
  </defs>
}

function Crystal({t, id, size}) {
  const r = size / 2 - 4, c = size / 2, a = -135 + t * 270
  const pts = [...Array(6)].map((_, i) => { const q = (i * 60 - 90) * Math.PI / 180; return `${c + r * Math.cos(q)},${c + r * Math.sin(q)}` }).join(' ')
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
    {[...Array(28)].map((_, i) => {
      const q = (-135 + i * 10) * Math.PI / 180, on = i / 27 <= t
      return <line key={i} x1={c + (r + 1) * Math.cos(q)} y1={c + (r + 1) * Math.sin(q)} x2={c + (r + 4) * Math.cos(q)} y2={c + (r + 4) * Math.sin(q)} stroke={on ? '#2f7fb3' : '#9cc1d8'} strokeWidth={1.4} transform={`rotate(-90 ${c} ${c})`} opacity={on ? 1 : .6}/>
    })}
    <g transform={`rotate(${a} ${c} ${c})`}>
      <polygon points={pts} fill={`url(#${id}gem)`} stroke="#5e9fc7" strokeWidth={1}/>
      {[0, 60, 120].map(d => <line key={d} x1={c} y1={c - r} x2={c} y2={c + r} stroke="#ffffff" strokeOpacity=".55" strokeWidth={.8} transform={`rotate(${d} ${c} ${c})`}/>)}
      <polygon points={pts} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth={.8} transform={`translate(${c} ${c}) scale(.55) translate(${-c} ${-c})`}/>
      <circle cx={c} cy={c - r + 7} r={2.6} fill={DEEP}/>
    </g>
  </svg>
}

export default function GlacierFace({params, frame, meter, kit, track, art: pics}) {
  const {Knob} = kit
  const id = 'gl' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const stretch = params.stretch ?? 8, win = params.window ?? .25
  const floorRef = useRef(30)
  const bars = useRef([]), status = useRef(null), statusDot = useRef(null)

  const stars = useMemo(() => [...Array(46)].map((_, i) => {
    const r = Math.sin(i * 91.7) * 43758.5453, f = r - Math.floor(r), g = Math.sin(i * 12.3) * 9631.1, h = g - Math.floor(g)
    return {x: SKY.x + 6 + f * (SKY.w - 12), y: SKY.y + 4 + h * 70, r: .4 + (i % 5) * .22, o: .35 + (i % 3) * .2}
  }), [])

  const shelf = useMemo(() => {
    const base = SKY.y + SKY.h, top = base - 38
    let d = `M${SKY.x} ${base} L${SKY.x} ${top + 6}`
    for (let i = 0; i <= 18; i++) {
      const x = SKY.x + i * SKY.w / 18
      const y = top + (Math.sin(i * 1.9) * 4 + Math.sin(i * 4.3) * 2.5)
      d += ` L${x.toFixed(1)} ${y.toFixed(1)}`
    }
    return d + ` L${SKY.x + SKY.w} ${base} Z`
  }, [])

  const painted = kit.hasArt(pics, 'panel')
  const floor = painted ? 52 : 30
  floorRef.current = floor
  const drawn = useMemo(() => <>
    <Defs id={id}/>
    <rect width={W} height={H} rx={18} fill={`url(#${id}shell)`}/>
    <rect x={1} y={1} width={W - 2} height={H - 2} rx={17} fill="none" stroke="#fff" strokeOpacity=".9"/>
    <rect x={.5} y={.5} width={W - 1} height={H - 1} rx={17.5} fill="none" stroke="#7fb0cf"/>
    <path d={`M28 4 Q${W / 2} 22 ${W - 28} 4`} fill="#fff" fillOpacity=".55"/>
    <text x={24} y={28} fontFamily={THIN} fontSize={19} fontWeight={300} letterSpacing=".32em" fill="#245a82">GLACIER</text>
    <text x={168} y={28} fontFamily={THIN} fontSize={8.5} fontWeight={600} letterSpacing=".2em" fill="#5f8fb0">EXTREME STRETCH · PHASE SCRAMBLE</text>
    <text x={W - 22} y={28} textAnchor="end" fontFamily={MONO} fontSize={8} fill="#5f8fb0">v1.0 freeware</text>
    <rect x={SKY.x - 3} y={SKY.y - 3} width={SKY.w + 6} height={SKY.h + 6} rx={8} fill="#6d9ec0"/>
    <rect x={SKY.x - 1.5} y={SKY.y - 1.5} width={SKY.w + 3} height={SKY.h + 3} rx={7} fill="#e9f6ff"/>
    <g clipPath={`url(#${id}clip)`}>
      <rect x={SKY.x} y={SKY.y} width={SKY.w} height={SKY.h} fill={`url(#${id}sky)`}/>
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o}/>)}
    </g>
    <rect x={404} y={SKY.y} width={178} height={58} rx={8} fill={DEEP}/>
    <rect x={404} y={SKY.y} width={178} height={58} rx={8} fill="none" stroke="#4f86ad"/>
    <text x={447} y={196} textAnchor="middle" fontFamily={THIN} fontSize={8} fontWeight={700} letterSpacing=".2em" fill="#3f7aa3">STRETCH</text>
    <text x={537} y={196} textAnchor="middle" fontFamily={THIN} fontSize={8} fontWeight={700} letterSpacing=".2em" fill="#3f7aa3">WINDOW</text>
  </>, [id, stars])

  useEffect(() => {
    const spec = new Uint8Array(1024), hang = new Float32Array(BANDS)
    return frame(dt => {
      const have = meter.playing() && meter.spectrum(spec)
      for (let b = 0; b < BANDS; b++) {
        let v = 0
        if (have) { const lo = Math.floor(Math.pow(b / BANDS, 2) * 380) + 1, hi = Math.floor(Math.pow((b + 1) / BANDS, 2) * 380) + 2; for (let k = lo; k < hi; k++) v = Math.max(v, spec[k]) ; v /= 255 }
        hang[b] = v > hang[b] ? hang[b] + (v - hang[b]) * Math.min(1, dt * 3) : hang[b] - dt * .12
        if (hang[b] < 0) hang[b] = 0
        const el = bars.current[b]
        if (el) { const h = 6 + hang[b] * 96; el.setAttribute('height', h.toFixed(1)); el.setAttribute('y', (SKY.y + SKY.h - floorRef.current - h).toFixed(1)) }
      }
      let busy = 0
      for (const [k, job] of window.__128g?.derivedBuffers ?? []) if (k.startsWith('glacier:') && !job.buffer && !job.error) busy++
      const text = busy ? 'FREEZING…' : 'FROZEN'
      if (status.current && status.current.textContent !== text) status.current.textContent = text
      statusDot.current?.setAttribute('fill', busy ? '#ffc94d' : '#5dffc8')
    })
  }, [frame, meter])

  const ratio = stretch >= 10 ? stretch.toFixed(0) : stretch.toFixed(1)
  return <div style={{position: 'relative', width: W, height: H}}>
    {painted && <kit.Img art={pics} name="panel" x={0} y={0} w={W} h={H}/>}
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      {painted ? <Defs id={id}/> : drawn}
      <g clipPath={`url(#${id}clip)`}>
        <g filter={`url(#${id}blur)`} style={painted ? {mixBlendMode: 'screen'} : undefined} opacity={painted ? .8 : 1}>
          {[...Array(BANDS)].map((_, b) => <rect key={b} ref={el => { bars.current[b] = el }} x={SKY.x + b * SKY.w / BANDS - 2} width={SKY.w / BANDS + 4} y={SKY.y + SKY.h - 36} height={6} fill={`url(#${id}aur)`}/>)}
        </g>
        {!painted && <path d={shelf} fill={`url(#${id}shelf)`}/>}
        {!painted && [...Array(Math.min(40, Math.round(stretch * 1.4)))].map((_, i, a) => <line key={i} x1={SKY.x + (i + .5) * SKY.w / a.length} x2={SKY.x + (i + .5) * SKY.w / a.length + 3} y1={SKY.y + SKY.h - 30} y2={SKY.y + SKY.h} stroke="#ffffff" strokeOpacity=".35" strokeWidth={.8}/>)}
      </g>
      <text x={414} y={SKY.y + 24} fontFamily={THIN} fontSize={26} fontWeight={200} fill={FROST}>×{ratio}</text>
      <text x={572} y={SKY.y + 22} textAnchor="end" fontFamily={MONO} fontSize={8.5} fill={ICE}>{Math.round(win * 1000)} ms</text>
      <text x={572} y={SKY.y + 34} textAnchor="end" fontFamily={MONO} fontSize={7} fill="#5f8fb0">WINDOW</text>
      <circle ref={statusDot} cx={418} cy={SKY.y + 44} r={3} fill="#5dffc8"/>
      <text ref={status} x={426} y={SKY.y + 47} fontFamily={MONO} fontSize={8.5} letterSpacing=".12em" fill={FROST}>FROZEN</text>
      <text x={572} y={SKY.y + 47} textAnchor="end" fontFamily={MONO} fontSize={7.5} fill={ICE}>1 s → {ratio} s</text>
    </svg>
    <Knob name="stretch" size={78} label="Stretch" style={{position: 'absolute', left: 408, top: 104}}>{({t}) => kit.hasArt(pics, 'knob-stretch-body') ? <kit.KnobArt art={pics} name="stretch" t={t} size={78}/> : <Crystal t={t} id={id} size={78}/>}</Knob>
    <Knob name="window" size={62} label="Window" style={{position: 'absolute', left: 506, top: 112}}>{({t}) => kit.hasArt(pics, 'knob-window-body') ? <kit.KnobArt art={pics} name="window" t={t} size={62}/> : <Crystal t={t} id={id} size={62}/>}</Knob>
  </div>
}
GlacierFace.size = {width: W, height: H}
