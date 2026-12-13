// Sixty: a slab of early-80s polysynth panel. Walnut cheeks, brushed black
// panel, moulded cream push buttons with lens LEDs, slider caps over printed
// scales, and two LED ladders showing the left and right delay taps sweeping
// against each other.
import {useEffect, useId, useMemo, useRef} from 'react'

const W = 640, H = 200
const SILK = '#efede6', DIM = '#8e8c86', RED = '#ff3a26', ORANGE = '#f2661b', AMBER = '#f7b21d', GREEN = '#47d16c'
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const MONO = '"SF Mono", ui-monospace, Menlo, monospace'
const MODES = [null, {rate: .513, lo: 1.66, hi: 5.35}, {rate: .863, lo: 1.66, hi: 5.35}, {rate: 9.75, lo: 3.28, hi: 3.98}]
const SEGS = 14

function Defs({id}) {
  return <defs>
    <filter id={`${id}grain`} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.018 0.42" numOctaves="3" seed="7"/>
      <feColorMatrix values="0 0 0 0 .32  0 0 0 0 .17  0 0 0 0 .07  0 0 0 1.6 -.35"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id={`${id}brush`} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9 0.012" numOctaves="2" seed="3"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .05 0"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <linearGradient id={`${id}wood`} x1="0" x2="1">
      <stop offset="0" stopColor="#5a2f14"/><stop offset=".35" stopColor="#9a5a2c"/><stop offset=".7" stopColor="#7a4321"/><stop offset="1" stopColor="#3b1d0b"/>
    </linearGradient>
    <linearGradient id={`${id}panel`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#222224"/><stop offset="1" stopColor="#141415"/>
    </linearGradient>
    <linearGradient id={`${id}cap`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#f6f0df"/><stop offset=".55" stopColor="#e6ddc6"/><stop offset="1" stopColor="#c9bea4"/>
    </linearGradient>
    <linearGradient id={`${id}capdown`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#c8bea6"/><stop offset="1" stopColor="#ddd3bb"/>
    </linearGradient>
    <linearGradient id={`${id}slider`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#4a4a4d"/><stop offset=".5" stopColor="#2a2a2c"/><stop offset="1" stopColor="#121213"/>
    </linearGradient>
    <radialGradient id={`${id}ledon`} cx=".4" cy=".35" r=".7">
      <stop offset="0" stopColor="#ffd2c4"/><stop offset=".35" stopColor="#ff4a2e"/><stop offset="1" stopColor="#a8160a"/>
    </radialGradient>
    <radialGradient id={`${id}ledoff`} cx=".4" cy=".35" r=".7">
      <stop offset="0" stopColor="#6a2a22"/><stop offset="1" stopColor="#2a0805"/>
    </radialGradient>
    <radialGradient id={`${id}halo`}>
      <stop offset="0" stopColor={RED} stopOpacity=".55"/><stop offset="1" stopColor={RED} stopOpacity="0"/>
    </radialGradient>
    <linearGradient id={`${id}plate`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#d9d9d6"/><stop offset=".5" stopColor="#a9a9a5"/><stop offset="1" stopColor="#cfcfcb"/>
    </linearGradient>
  </defs>
}

function Cheek({x, id, flip}) {
  return <g>
    <rect x={x} y={0} width={26} height={H} fill={`url(#${id}wood)`} transform={flip ? `translate(${2 * x + 26} 0) scale(-1 1)` : undefined}/>
    <rect x={x} y={0} width={26} height={H} fill="#fff" filter={`url(#${id}grain)`}/>
    <rect x={x + (flip ? 0 : 24)} y={0} width={2} height={H} fill="#000" opacity={.6}/>
  </g>
}

function Section({x, y, w, h, label}) {
  const tw = label.length * 8.6 + 8
  return <g>
    <path d={`M${x + 10 + tw} ${y}H${x + w - 3}Q${x + w} ${y} ${x + w} ${y + 3}V${y + h - 3}Q${x + w} ${y + h} ${x + w - 3} ${y + h}H${x + 3}Q${x} ${y + h} ${x} ${y + h - 3}V${y + 3}Q${x} ${y} ${x + 3} ${y}H${x + 8}`}
      fill="none" stroke={SILK} strokeWidth={1.1} opacity={.85}/>
    <text x={x + 13} y={y + 3.6} fontFamily={SANS} fontSize={10} fontWeight={800} letterSpacing=".14em" fill={SILK}>{label}</text>
  </g>
}

function Screw({x, y, a = 20}) {
  return <g transform={`translate(${x} ${y}) rotate(${a})`}>
    <circle r={4.2} fill="#0a0a0a"/>
    <circle r={3.4} fill="#3c3c3e"/>
    <path d="M-2.6 0H2.6" stroke="#0a0a0a" strokeWidth={1.3}/>
  </g>
}

function PushButton({on, legend, id}) {
  const dy = on ? 2 : 0
  return <svg width="72" height="70" viewBox="0 0 72 70" aria-hidden="true">
    {on && <circle cx={36} cy={9} r={15} fill={`url(#${id}halo)`}/>}
    <circle cx={36} cy={9} r={5.6} fill="#050505"/>
    <circle cx={36} cy={9} r={4.4} fill={`url(#${id}${on ? 'ledon' : 'ledoff'})`}/>
    <circle cx={34.6} cy={7.6} r={1.2} fill="#fff" opacity={on ? .85 : .25}/>
    <rect x={3} y={22} width={66} height={46} rx={3.5} fill="#050505"/>
    <rect x={5} y={24} width={62} height={42} rx={2.5} fill="#1b1b1b"/>
    {!on && <rect x={7} y={60} width={58} height={5} rx={1.5} fill="#8c836d"/>}
    <rect x={7} y={25 + dy} width={58} height={on ? 39 : 36} rx={2} fill={`url(#${id}${on ? 'capdown' : 'cap'})`}/>
    <rect x={8} y={26 + dy} width={56} height={1.4} rx={.7} fill="#fff" opacity={on ? .25 : .7}/>
    {on && <rect x={7} y={25 + dy} width={58} height={3} fill="#000" opacity={.18}/>}
    <text x={36} y={50 + dy} textAnchor="middle" fontFamily={SANS} fontSize={18} fontWeight={800} fill="#1b1a17">{legend}</text>
  </svg>
}

function Slider({t, id, length}) {
  const travel = length - 30, y = 6 + (1 - t) * travel
  return <svg width="44" height={length} viewBox={`0 0 44 ${length}`} aria-hidden="true">
    {[...Array(11)].map((_, i) => {
      const ty = 6 + 12 + (i / 10) * travel
      return <g key={i}>
        <line x1={i % 5 === 0 ? 2 : 5} x2={10} y1={ty} y2={ty} stroke={SILK} strokeWidth={i % 5 === 0 ? 1.2 : .8} opacity={i % 5 === 0 ? .9 : .5}/>
        <line x1={34} x2={i % 5 === 0 ? 42 : 39} y1={ty} y2={ty} stroke={SILK} strokeWidth={i % 5 === 0 ? 1.2 : .8} opacity={i % 5 === 0 ? .9 : .5}/>
      </g>
    })}
    <rect x={19} y={10} width={6} height={length - 20} rx={3} fill="#020202"/>
    <rect x={20.5} y={11} width={3} height={length - 22} rx={1.5} fill="#0e0e0e"/>
    <rect x={11} y={y} width={22} height={24} rx={2.5} fill="#050505"/>
    <rect x={12} y={y + 1} width={20} height={22} rx={2} fill={`url(#${id}slider)`}/>
    <rect x={12} y={y + 10.5} width={20} height={3} fill={SILK}/>
    <rect x={13} y={y + 1.5} width={18} height={1} fill="#fff" opacity={.25}/>
  </svg>
}

export default function Sixty({params, frame, meter, kit, art: pics}) {
  const {Switch, Fader} = kit
  const id = 'sx' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const ladders = useRef({L: [], R: []}), ms = useRef({L: null, R: null}), lamp = useRef(null), halo = useRef(null)
  const p = useRef(params)
  p.current = params
  const mode = (params.i >= .5 ? 1 : 0) + (params.ii >= .5 ? 2 : 0)

  const painted = kit.hasArt(pics, 'panel')
  const drawn = useMemo(() => <>
    <Defs id={id}/>
    <rect x={0} y={0} width={W} height={H} fill={`url(#${id}panel)`}/>
    <rect x={0} y={0} width={W} height={H} fill="#fff" filter={`url(#${id}brush)`}/>
    <Cheek x={0} id={id}/><Cheek x={W - 26} id={id} flip/>
    <rect x={26} y={0} width={W - 52} height={3} fill={ORANGE}/>
    <rect x={26} y={5} width={W - 52} height={1} fill={AMBER} opacity={.8}/>
    <rect x={44} y={16} width={118} height={30} rx={3} fill={`url(#${id}plate)`}/>
    <rect x={44.5} y={16.5} width={117} height={29} rx={2.5} fill="none" stroke="#000" strokeOpacity={.5}/>
    <text x={103} y={39.5} textAnchor="middle" fontFamily={SANS} fontSize={23} fontWeight={900} fontStyle="italic" letterSpacing="-.02em" fill="#151515">SIXTY</text>
    <text x={176} y={29} fontFamily={SANS} fontSize={9.5} fontWeight={700} letterSpacing=".22em" fill={SILK}>POLYPHONIC STEREO CHORUS</text>
    <text x={176} y={42} fontFamily={SANS} fontSize={8} fontWeight={600} letterSpacing=".22em" fill={DIM}>TWO BUCKET-BRIGADE LINES · TRIANGLE LFO</text>
    <text x={W - 44} y={29} textAnchor="end" fontFamily={SANS} fontSize={9.5} fontWeight={800} letterSpacing=".22em" fill={SILK}>128</text>
    <text x={W - 44} y={42} textAnchor="end" fontFamily={SANS} fontSize={8} fontWeight={600} letterSpacing=".22em" fill={DIM}>MODEL 128-60</text>
    <line x1={44} x2={W - 44} y1={54} y2={54} stroke={SILK} strokeWidth={.7} opacity={.35}/>
    <Section x={44} y={66} w={190} h={120} label="CHORUS"/>
    <Section x={248} y={66} w={190} h={120} label="BBD DELAY"/>
    <Section x={452} y={66} w={144} h={120} label="LEVEL"/>
    <text x={103} y={177} textAnchor="middle" fontFamily={SANS} fontSize={10} fontWeight={800} fill={SILK}>I</text>
    <text x={175} y={177} textAnchor="middle" fontFamily={SANS} fontSize={10} fontWeight={800} fill={SILK}>II</text>
    <text x={262} y={101} fontFamily={SANS} fontSize={9} fontWeight={800} fill={SILK}>L</text>
    <text x={262} y={131} fontFamily={SANS} fontSize={9} fontWeight={800} fill={SILK}>R</text>
    <text x={276} y={150} fontFamily={MONO} fontSize={7.5} fill={DIM}>1.7</text>
    <text x={418} y={150} textAnchor="end" fontFamily={MONO} fontSize={7.5} fill={DIM}>5.4 ms</text>
    <text x={491} y={180} textAnchor="middle" fontFamily={SANS} fontSize={9} fontWeight={800} letterSpacing=".14em" fill={SILK}>MIX</text>
    <text x={557} y={180} textAnchor="middle" fontFamily={SANS} fontSize={9} fontWeight={800} letterSpacing=".14em" fill={SILK}>HISS</text>
    <Screw x={36} y={12} a={30}/><Screw x={W - 36} y={12} a={-15}/><Screw x={36} y={H - 9} a={70}/><Screw x={W - 36} y={H - 9} a={5}/>
  </>, [id])

  const seg = (side, i) => {
    const x = 276 + i * 10.2
    const c = i < 8 ? GREEN : i < 12 ? AMBER : RED
    return <rect key={side + i} ref={el => { ladders.current[side][i] = el }} x={x} y={side === 'L' ? 92 : 122} width={7.6} height={12} rx={1} fill={c} fillOpacity={.12}/>
  }

  useEffect(() => frame(() => {
    const m = MODES[(p.current.i >= .5 ? 1 : 0) + (p.current.ii >= .5 ? 2 : 0)]
    const t = performance.now() / 1000
    const tri = m ? 1 - 4 * Math.abs(((t * m.rate) % 1) - .5) : 0
    for (const [side, v] of [['L', .5 + .5 * tri], ['R', .5 - .5 * tri]]) {
      const delay = m ? m.lo + (m.hi - m.lo) * v : 0
      const lit = m ? Math.round(((delay - 1.66) / (5.35 - 1.66)) * (SEGS - 1)) : -1
      ladders.current[side].forEach((el, i) => el?.setAttribute('fill-opacity', i === lit ? '1' : i < lit ? '.45' : '.12'))
      ms.current[side]?.replaceChildren(document.createTextNode(m ? delay.toFixed(2) : '—'))
    }
    const b = m ? .5 + .5 * tri : 0
    lamp.current?.setAttribute('fill-opacity', String(m ? .35 + .65 * b : 0))
    halo.current?.setAttribute('opacity', String(m ? .25 + .6 * b : 0))
  }), [frame])

  return <div style={{position: 'relative', width: W, height: H}}>
    {painted && <kit.Img art={pics} name="panel" x={0} y={0} w={W} h={H}/>}
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{position: 'absolute', inset: 0}}>
      {painted ? <Defs id={id}/> : drawn}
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
    <Switch name="i" label="Chorus I" style={{position: 'absolute', left: 67, top: 92, width: 72, height: 70, padding: 0, border: 0, background: 'none', display: 'block'}}>{({on}) => kit.hasArt(pics, 'switch-i-off') ? <kit.SwitchArt art={pics} name="i" on={on} style={{width: 72, height: 70}}/> : <PushButton on={on} legend="I" id={id}/>}</Switch>
    <Switch name="ii" label="Chorus II" style={{position: 'absolute', left: 139, top: 92, width: 72, height: 70, padding: 0, border: 0, background: 'none', display: 'block'}}>{({on}) => kit.hasArt(pics, 'switch-ii-off') ? <kit.SwitchArt art={pics} name="ii" on={on} style={{width: 72, height: 70}}/> : <PushButton on={on} legend="II" id={id}/>}</Switch>
    <Fader name="mix" label="Mix" length={92} thickness={44} style={{position: 'absolute', left: 469, top: 78}}>{({t}) => kit.hasArt(pics, 'fader-mix-cap') ? <Cap pics={pics} kit={kit} name="mix" t={t}/> : <Slider t={t} id={id} length={92}/>}</Fader>
    <Fader name="hiss" label="Hiss" length={92} thickness={44} style={{position: 'absolute', left: 535, top: 78}}>{({t}) => kit.hasArt(pics, 'fader-hiss-cap') ? <Cap pics={pics} kit={kit} name="hiss" t={t}/> : <Slider t={t} id={id} length={92}/>}</Fader>
  </div>
}
const travel = (f, l, t) => f ? f.capYAtMin - f.y + t * (f.capYAtMax - f.capYAtMin) : (1 - t) * (92 - l.h)
function Cap({pics, kit, name, t}) {
  const l = pics.layers[`fader-${name}-cap`]
  return <span style={{position: 'relative', display: 'block', width: 44, height: 92}}>
    <kit.CapArt art={pics} name={name} style={{left: (44 - l.w) / 2, top: travel(pics.faders?.[name], l, t)}}/>
  </span>
}
Sixty.size = {width: W, height: H}
