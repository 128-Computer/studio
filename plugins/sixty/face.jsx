// Sixty: a slab of early-80s polysynth panel. Walnut cheeks, brushed black
// panel, moulded cream push buttons with lens LEDs, slider caps over printed
// scales, and two LED ladders showing the left and right delay taps sweeping
// against each other.
import {scene} from '../../lib/scene'
import {useEffect, useId, useRef} from 'react'

const W = 640, H = 200
const SILK = '#efede6', DIM = '#8e8c86', RED = '#ff3a26', AMBER = '#f7b21d', GREEN = '#47d16c'
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const MONO = '"SF Mono", ui-monospace, Menlo, monospace'
const MODES = [null, {rate: .513, lo: 1.66, hi: 5.35}, {rate: .863, lo: 1.66, hi: 5.35}, {rate: 9.75, lo: 3.28, hi: 3.98}]
const SEGS = 14

function Defs({id}) {
  return <defs>
    <radialGradient id={`${id}ledon`} cx=".4" cy=".35" r=".7">
      <stop offset="0" stopColor="#ffd2c4"/><stop offset=".35" stopColor="#ff4a2e"/><stop offset="1" stopColor="#a8160a"/>
    </radialGradient>
    <radialGradient id={`${id}ledoff`} cx=".4" cy=".35" r=".7">
      <stop offset="0" stopColor="#6a2a22"/><stop offset="1" stopColor="#2a0805"/>
    </radialGradient>
    <radialGradient id={`${id}halo`}>
      <stop offset="0" stopColor={RED} stopOpacity=".55"/><stop offset="1" stopColor={RED} stopOpacity="0"/>
    </radialGradient>
  </defs>
}

function Sixty(kit, {params, frame, meter, art: pics}) {
  const {Switch, Fader} = kit
  const id = 'sx' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const ladders = useRef({L: [], R: []}), ms = useRef({L: null, R: null}), lamp = useRef(null), halo = useRef(null)
  const p = useRef(params)
  p.current = params
  const mode = (params.i >= .5 ? 1 : 0) + (params.ii >= .5 ? 2 : 0)

  const seg = (side, i) => {
    const x = 276 + i * 10.2
    const c = i < 8 ? GREEN : i < 12 ? AMBER : RED
    return <rect key={side + i} ref={el => { ladders.current[side][i] = el }} x={x} y={side === 'L' ? 92 : 122} width={7.6} height={12} rx={1} fill={c} fillOpacity={.12}/>
  }

  useEffect(() => frame(() => {
    const m = MODES[(p.current.i >= .5 ? 1 : 0) + (p.current.ii >= .5 ? 2 : 0)]
    const t = meter.playing() ? meter.time() : 0
    const stereo = meter.stereo()
    const tri = m ? 1 - 4 * Math.abs(((t * m.rate) % 1) - .5) : 0
    for (const [side, v] of [['L', .5 + .5 * tri], ['R', .5 - .5 * tri]]) {
      const delay = m ? m.lo + (m.hi - m.lo) * v : 0
      const lit = m ? Math.round(((delay - 1.66) / (5.35 - 1.66)) * (SEGS - 1)) : -1
      const level = Math.min(1,stereo[side==='L'?0:1]*5)
      ladders.current[side].forEach((el, i) => {
        const tail = Math.max(0,1-Math.abs(lit-i)/4)
        const glow = i===lit ? .62+.38*level : (i<lit?.25:.09)+level*tail*.78
        el?.setAttribute('fill-opacity', glow.toFixed(2))
      })
      const label = m ? delay.toFixed(2) : '—'
      if (ms.current[side] && ms.current[side].textContent!==label) ms.current[side].textContent=label
    }
    const b = m ? .5 + .5 * tri : 0
    lamp.current?.setAttribute('fill-opacity', String(m ? .35 + .65 * b : 0))
    halo.current?.setAttribute('opacity', String(m ? .12 + .28 * b + .6 * meter.audio.attack : 0))
  }), [frame,meter])

  return <div style={{position: 'relative', width: W, height: H}}>
    <kit.Img art={pics} name="panel" x={0} y={0} w={W} h={H}/>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      <Defs id={id}/>
      {[...Array(SEGS)].map((_, i) => seg('L', i))}
      {[...Array(SEGS)].map((_, i) => seg('R', i))}
      <text ref={el => { ms.current.L = el }} x={428} y={102} textAnchor="end" fontFamily={MONO} fontSize={8} fill={mode ? SILK : DIM}>—</text>
      <text ref={el => { ms.current.R = el }} x={428} y={132} textAnchor="end" fontFamily={MONO} fontSize={8} fill={mode ? SILK : DIM}>—</text>
      <circle ref={halo} cx={280} cy={168} r={12} fill={`url(#${id}halo)`} opacity={0}/>
      <circle cx={280} cy={168} r={4.6} fill="#050505"/>
      <circle cx={280} cy={168} r={3.6} fill={`url(#${id}ledoff)`}/>
      <circle ref={lamp} cx={280} cy={168} r={3.6} fill={`url(#${id}ledon)`} fillOpacity={0}/>
      <text x={291} y={171} fontFamily={SANS} fontSize={8} fontWeight={800} letterSpacing=".14em" fill={SILK}>LFO</text>
      <text x={428} y={171} textAnchor="end" fontFamily={MONO} fontSize={10} fontWeight={700} fill={mode ? RED : DIM}>{mode ? `${['', 'I', 'II', 'I+II'][mode]} · ${MODES[mode].rate} Hz` : 'BYPASS'}</text>
    </svg>
    <Switch name="i" label="Chorus I" style={{position: 'absolute', left: 67, top: 92, width: 72, height: 70, padding: 0, border: 0, background: 'none', display: 'block'}}>{({on}) => <kit.SwitchArt art={pics} name="i" on={on} style={{width: 72, height: 70}}/>}</Switch>
    <Switch name="ii" label="Chorus II" style={{position: 'absolute', left: 139, top: 92, width: 72, height: 70, padding: 0, border: 0, background: 'none', display: 'block'}}>{({on}) => <kit.SwitchArt art={pics} name="ii" on={on} style={{width: 72, height: 70}}/>}</Switch>
    <Fader name="mix" label="Mix" length={92} thickness={44} style={{position: 'absolute', left: 469, top: 78}}>{({t}) => <Cap pics={pics} kit={kit} name="mix" t={t}/>}</Fader>
    <Fader name="hiss" label="Hiss" length={92} thickness={44} style={{position: 'absolute', left: 535, top: 78}}>{({t}) => <Cap pics={pics} kit={kit} name="hiss" t={t}/>}</Fader>
  </div>
}

function Cap({pics, kit, name, t}) {
  return <span style={{position: 'relative', display: 'block', width: 44, height: 92}}>
    <kit.CapArt art={pics} name={name} style={{left:11, top:62*(1-t), width:22, height:30}}/>
  </span>
}

export default scene({
  assets: {
    'panel': 'panel.webp',
    'switch-i-off': 'switch-i-off.webp',
    'switch-i-on': 'switch-i-on.webp',
    'switch-ii-off': 'switch-ii-off.webp',
    'switch-ii-on': 'switch-ii-on.webp',
    'fader-mix-cap': 'fader-mix-cap.webp',
    'fader-hiss-cap': 'fader-hiss-cap.webp',
  },
  width: W, height: H,
  draw: Sixty,
})
