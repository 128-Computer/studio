// Glacier: an early-2000s freeware skin. A polar night over an ice shelf,
// an aurora drawn from the live spectrum that hangs in the air and fades
// slowly, faceted crystal knobs, and a status that knows when the stretch is
// still being computed.
import {scene} from '../../lib/scene'
import {useEffect, useId, useRef} from 'react'

const W = 600, H = 210
const FROST = '#e8f6ff', ICE = '#9fd8f5'
const THIN = '"Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif'
const MONO = '"SF Mono", ui-monospace, Menlo, monospace'
const SKY = {x: 18, y: 40, w: 370, h: 152}
const BANDS = 48

function Defs({id}) {
  return <defs>
    <linearGradient id={`${id}aur`} x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stopColor="#5dffc8" stopOpacity=".9"/><stop offset=".55" stopColor="#4fd6ff" stopOpacity=".55"/><stop offset="1" stopColor="#b48cff" stopOpacity="0"/>
    </linearGradient>
    <filter id={`${id}blur`} x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
    <clipPath id={`${id}clip`}><rect x={SKY.x} y={SKY.y} width={SKY.w} height={SKY.h} rx={6}/></clipPath>
  </defs>
}

function GlacierFace(kit, {params, frame, meter, track, art: pics}) {
  const {Knob} = kit
  const id = 'gl' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const stretch = params.stretch ?? 8, win = params.window ?? .25
  const rim = useRef(null), scale = useRef(stretch)
  scale.current = stretch
  const bars = useRef([]), status = useRef(null), statusDot = useRef(null)

  useEffect(() => {
    const spec = new Uint8Array(1024), hang = new Float32Array(BANDS)
    return frame(dt => {
      const have = meter.playing() && meter.spectrum(spec)
      let crest='', snow=''
      const base=SKY.y+SKY.h-52
      for (let b = 0; b < BANDS; b++) {
        let v = 0
        if (have) { const lo = Math.floor(Math.pow(b / BANDS, 2) * 380) + 1, hi = Math.floor(Math.pow((b + 1) / BANDS, 2) * 380) + 2; for (let k = lo; k < hi; k++) v = Math.max(v, spec[k]) ; v /= 255 }
        // The spectral curtain settles more slowly at high stretch factors.
        const rate=!have ? 12 : v>hang[b] ? 6 : 3/Math.sqrt(scale.current)
        hang[b]+=(v-hang[b])*(1-Math.exp(-dt*rate))
        const x=Math.round(SKY.x+(b+.5)*SKY.w/BANDS)
        const y=Math.round(base-6-hang[b]*86)
        crest+=(b?'L':'M')+x+' '+y
        if (v>hang[b]+.06) snow+='M'+x+' '+Math.round(y-(v-hang[b])*24)+'v2'
        const el = bars.current[b]
        if (el) { const h = 6 + hang[b] * 96; el.setAttribute('height', h.toFixed(1)); el.setAttribute('y', (SKY.y + SKY.h - 52 - h).toFixed(1)) }
      }
      rim.current?.setAttribute('d',have?crest+snow:'')
      let busy = 0
      for (const [k, job] of window.__128g?.derivedBuffers ?? []) if (k.startsWith('glacier:') && !job.buffer && !job.error) busy++
      const text = busy ? 'FREEZING…' : 'FROZEN'
      if (status.current && status.current.textContent !== text) status.current.textContent = text
      statusDot.current?.setAttribute('fill', busy ? '#ffc94d' : '#5dffc8')
      return busy > 0
    })
  }, [frame, meter])

  const ratio = stretch >= 10 ? stretch.toFixed(0) : stretch.toFixed(1)
  return <div style={{position: 'relative', width: W, height: H}}>
    <kit.Img art={pics} name="panel" x={0} y={0} w={W} h={H}/>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      <Defs id={id}/>
      <g clipPath={`url(#${id}clip)`}>
        <g filter={`url(#${id}blur)`} style={{mixBlendMode: 'screen'}} opacity={.8}>
          {[...Array(BANDS)].map((_, b) => <rect key={b} ref={el => { bars.current[b] = el }} x={SKY.x + b * SKY.w / BANDS - 2} width={SKY.w / BANDS + 4} y={SKY.y + SKY.h - 36} height={6} fill={`url(#${id}aur)`}/>)}
        </g>
        <path ref={rim} stroke="#afffee" opacity=".75" strokeWidth="1.3" fill="none"/>
      </g>
      <text x={414} y={SKY.y + 24} fontFamily={THIN} fontSize={26} fontWeight={200} fill={FROST}>×{ratio}</text>
      <text x={572} y={SKY.y + 22} textAnchor="end" fontFamily={MONO} fontSize={8.5} fill={ICE}>{Math.round(win * 1000)} ms</text>
      <text x={572} y={SKY.y + 34} textAnchor="end" fontFamily={MONO} fontSize={7} fill="#5f8fb0">WINDOW</text>
      <circle ref={statusDot} cx={418} cy={SKY.y + 44} r={3} fill="#5dffc8"/>
      <text ref={status} x={426} y={SKY.y + 47} fontFamily={MONO} fontSize={8.5} letterSpacing=".12em" fill={FROST}>FROZEN</text>
      <text x={572} y={SKY.y + 47} textAnchor="end" fontFamily={MONO} fontSize={7.5} fill={ICE}>1 s → {ratio} s</text>
    </svg>
    <Knob name="stretch" size={78} label="Stretch" style={{position: 'absolute', left: 408, top: 104}}>{({t}) => <kit.KnobArt art={pics} name="stretch" t={t} size={78}/>}</Knob>
    <Knob name="window" size={62} label="Window" style={{position: 'absolute', left: 506, top: 112}}>{({t}) => <kit.KnobArt art={pics} name="window" t={t} size={62}/>}</Knob>
  </div>
}

export default scene({
  assets: {
    'panel': 'panel.webp',
    'knob-stretch-body': 'knob-stretch-body.webp',
    'knob-stretch-pointer': 'knob-stretch-pointer.webp',
    'knob-window-body': 'knob-window-body.webp',
    'knob-window-pointer': 'knob-window-pointer.webp',
  },
  width: W, height: H,
  draw: GlacierFace,
})
