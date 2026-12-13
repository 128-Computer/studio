// Big Room: a reverb tank with a duck in it, and a ball that bounces once per echo.
import {scene} from '../../lib/scene'
import {useEffect, useMemo, useRef} from 'react'

const W = 640, H = 200
const CX = 285, TOP = 26, FLOOR = 178
const TUBE = [424, 466]

const frac = c => {
  const n = Math.round(c * 16)
  const g = (a, b) => b ? g(b, a % b) : a
  const d = g(n, 16)
  return `${n / d}/${16 / d}`
}

function BigRoom(kit, {params, frame, meter}) {
  const {Ink, Pen, Word, Screw, Knob, INK, HAND, MONO, ell, box, jit, halftone} = kit
  const {O, ULTRA, PAPER, ACID} = INK
  const ref = useRef({})
  const reg = k => el => { ref.current[k] = el }
  const p = useRef(params)
  p.current = params
  const half = 60 + params.size * 62

  const art = useMemo(() => <>
    <defs>{halftone('br-dots', PAPER, 4, .9)}</defs>
    <Ink p={box(6, 6, 628, 188, 16, 4, 1.4)} fill={ULTRA} w={4} seed={3}/>
    <g transform="translate(2.4 2.4)" opacity={1}>
      <Word x={82} y={74} s={64} t="BIG" fill={O} rot={-3} seed={2} ls={-1}/>
      <Word x={84} y={122} s={44} t="ROOM" fill={O} rot={-3} seed={5} ls={-1}/>
    </g>
    <Word x={82} y={74} s={64} t="BIG" fill={PAPER} rot={-3} seed={2} ls={-1}/>
    <Word x={84} y={122} s={44} t="ROOM" fill={PAPER} rot={-3} seed={5} ls={-1}/>
    <Word x={84} y={140} s={8.5} t="REVERB TANK + ECHO DROP" font={MONO} weight={700} fill={PAPER} rot={-3} seed={7} wob={2} lift={.3}/>
    <Word x={80} y={170} s={15} t="no lifeguard" font={HAND} weight={400} fill={ACID} rot={-7} seed={4} wob={10}/>
    <Word x={88} y={186} s={15} t="on duty" font={HAND} weight={400} fill={ACID} rot={-7} seed={9} wob={10}/>
    <Pen p={[[TUBE[0], TOP], [TUBE[0] + .6, FLOOR]]} w={2.6} c={PAPER} seed={3}/>
    <Pen p={[[TUBE[1], TOP], [TUBE[1] - .5, FLOOR]]} w={2.6} c={PAPER} seed={4}/>
    <Pen p={[[TUBE[0] - 4, FLOOR + 1], [TUBE[1] + 4, FLOOR]]} w={4} c={PAPER} seed={5}/>
    {[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M${TUBE[0]} ${FLOOR - 22 - i * 24}h6`} stroke={PAPER} strokeWidth={1.4} strokeLinecap="round" opacity={.7}/>)}
    <Word x={445} y={20} s={8} t="ECHO" font={MONO} weight={800} fill={PAPER} seed={2} wob={0} lift={0}/>
    {[['SPACE', 503, 82], ['SIZE', 551, 82], ['ECHO', 599, 82], ['FEEDBK', 575, 160]].map(([t, x, y], i) => <Word key={t} x={x} y={y} s={11} t={t} fill={PAPER} seed={i + 3} ls={.6}/>)}
    <Screw x={20} y={20} seed={2}/>
    <Screw x={620} y={20} seed={6}/>
    <Screw x={620} y={180} seed={9}/>
    <Screw x={20} y={180} seed={4}/>
  </>, []) // eslint-disable-line react-hooks/exhaustive-deps

  const tank = useMemo(() => {
    const l = CX - half, r = CX + half
    return <>
      <Pen p={jit([[l, TOP + 8], [l - 1, (TOP + FLOOR) / 2], [l + 1, FLOOR], [CX, FLOOR + 1.5], [r - 1, FLOOR], [r + 1, (TOP + FLOOR) / 2], [r, TOP + 8]], 7, .8)} w={3.6} c={PAPER} seed={6}/>
      <g transform={`rotate(-4 ${l + 26} ${TOP + 20})`}>
        <rect x={l + 4} y={TOP + 8} width={46} height={24} rx={2} fill={PAPER} stroke={O} strokeWidth={2}/>
        <text x={l + 27} y={TOP + 18} textAnchor="middle" fontFamily={MONO} fontWeight={800} fontSize={7} fill={O}>NO</text>
        <text x={l + 27} y={TOP + 27} textAnchor="middle" fontFamily={MONO} fontWeight={800} fontSize={7} fill={O}>DIVING</text>
      </g>
      <g transform={`rotate(5 ${r - 26} ${TOP + 20})`}>
        <path d={`M${r - 26} ${TOP + 32}V${TOP + 44}`} stroke={PAPER} strokeWidth={2.4}/>
        <rect x={r - 50} y={TOP + 8} width={48} height={24} rx={2} fill={ACID} stroke={O} strokeWidth={2}/>
        <text x={r - 26} y={TOP + 18} textAnchor="middle" fontFamily={MONO} fontWeight={800} fontSize={6.5} fill={O}>DEEP END</text>
        <text x={r - 26} y={TOP + 29} textAnchor="middle" fontFamily={HAND} fontSize={10} fill={O}>{Math.round(2 + p.current.size * 22)}m</text>
      </g>
    </>
  }, [half]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ripples = []
    const trail = []
    let splashAt=-1, power=0, source=0
    const s = {last: 0, t: 0, drop: null, duck: CX + 10, duckV: 0, lvl: FLOOR - 30 - p.current.space * 70}
    let seed = 1
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    return frame((dt, now) => {
      const r = ref.current, {space, size, echo, time, feedback} = p.current
      const half = 60 + size * 62, l = CX - half + 4, rr = CX + half - 4
      const target = FLOOR - 30 - space * 70
      s.lvl += (target - s.lvl) * Math.min(1, dt * 4)
      s.t += dt
      const playing = meter.playing(), lvl = meter.level()
      const hits = meter.hits()
      const attack=meter.audio.attack
      if (attack>.12 && s.t-splashAt>.17) {
        splashAt=s.t; power=attack; source=Math.max(l+22,Math.min(rr-22,s.duck-27))
        ripples.push({x:source,t:0,a:attack*10})
        if (ripples.length>10) ripples.shift()
      }
      if (hits !== s.last) {
        if (playing) {
          ripples.push({x: l + R() * (rr - l), t: 0, a: 3 + lvl * 26 * (.4 + space)})
          if (ripples.length > 10) ripples.shift()
          if (echo > 0 && (!s.drop || s.t - s.drop.at > .06)) s.drop = {at: s.t, h: 26 + echo * 110}
        }
        s.last = hits
      }
      const decay = 1 / (.25 + space * 2.6), speed = 80 + (1 - size) * 120
      for (const w of ripples) w.t += dt
      while (ripples.length && Math.exp(-ripples[0].t * decay) < .02) ripples.shift()
      const surf = x => {
        let y = s.lvl + Math.sin(x * .05 + s.t * 1.3) * .8
        for (const w of ripples) {
          const d = Math.abs(x - w.x), front = w.t * speed
          if (d > front) continue
          y += w.a * Math.exp(-w.t * decay) * Math.cos(d * .11 - w.t * 9) * Math.exp(-d / (90 + size * 120))
        }
        return y
      }
      let line = ''
      for (let x = l; x <= rr; x += 6) line += (x===l?'M':'L')+x+' '+surf(x).toFixed(1)
      line+='L'+rr+' '+surf(rr).toFixed(1)
      r.water?.setAttribute('d',line+'L'+rr+' '+FLOOR+'H'+l+'Z')
      let spray=''
      for (let j=-2;j<=2;j++) {
        const u=(s.t-splashAt)*2.3-Math.abs(j)*.08
        if (u<0 || u>=1) continue
        const x=source+j*u*10
        const y=s.lvl-(12+power*28)*(1-.18*Math.abs(j))*4*u*(1-u)
        spray+='M'+Math.round(x)+' '+Math.round(y)+'l'+(j*.65)+' '+Math.round((2*u-1)*4)
      }
      r.spray?.setAttribute('d',spray)
      r.surface?.setAttribute('d', line)
      s.duckV += ((CX + Math.sin(s.t * .3) * half * .45 - s.duck) * .6 - s.duckV * .8) * dt
      s.duck = Math.max(l + 22, Math.min(rr - 22, s.duck + s.duckV * dt * 10))
      const dy = surf(s.duck), slope = (surf(s.duck + 8) - surf(s.duck - 8)) / 16
      r.duck?.setAttribute('transform', `translate(${s.duck.toFixed(1)} ${dy.toFixed(1)}) rotate(${(Math.atan(slope) * 57).toFixed(1)})`)

      let by = FLOOR - 9, squash = 1
      if (s.drop) {
        const period = Math.max(.08, time / Math.max(.05, meter.cps()))
        const e = s.t - s.drop.at, n = Math.floor(e / period), ph = e / period - n
        const peak = s.drop.h * feedback ** n
        if (peak < 2 || n > 24) s.drop = null
        else { by = FLOOR - 9 - peak * 4 * ph * (1 - ph); squash = ph < .08 || ph > .92 ? .75 : 1 }
      }
      r.ball?.setAttribute('transform', `translate(445 ${by.toFixed(1)}) scale(${(2 - squash).toFixed(2)} ${squash})`)
      trail.unshift(by)
      if (trail.length > 18) trail.pop()
      for (let i = 0; i < 4; i++) r['ghost' + i]?.setAttribute('cy', (trail[(i + 1) * 4] ?? by).toFixed(1))
    })
  }, [frame, meter])

  return <div style={{position: 'relative', width: W, height: H}}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {art}
      <path ref={reg('water')} fill="url(#br-dots)" opacity={.55}/>
      <path ref={reg('spray')} stroke={PAPER} strokeWidth={3} strokeLinecap="round"/>
      <path ref={reg('surface')} fill="none" stroke={PAPER} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"/>
      {tank}
      <g ref={reg('duck')}>
        <g>
          <path d="M-15 -2C-16 -11 -6 -12 2 -8C3 -16 9 -21 15 -17C20 -14 19 -8 16 -6L22 -5L16 -1C12 4 -10 5 -15 -2Z" fill={ACID} stroke={O} strokeWidth={2.2} strokeLinejoin="round"/>
          <circle cx={12} cy={-14} r={1.6} fill={O}/>
          <path d="M-6 -5Q-1 -1 4 -5" fill="none" stroke={O} strokeWidth={1.6} strokeLinecap="round"/>
        </g>
      </g>
      {[0, 1, 2, 3].map(i => <circle key={i} ref={reg('ghost' + i)} cx={445} cy={FLOOR - 9} r={7 - i * 1.3} fill="none" stroke={PAPER} strokeWidth={1.4} opacity={.5 - i * .1}/>)}
      <g ref={reg('ball')}><circle r={8.5} fill={ACID} stroke={O} strokeWidth={2.2}/><path d="M-4 -3.5Q-2 -6 1 -6" stroke={O} strokeWidth={1.4} fill="none" strokeLinecap="round"/></g>
    </svg>
    {[['space', 482, 26], ['size', 530, 26], ['echo', 578, 26], ['time', 506, 104], ['feedback', 554, 104]].map(([n, x, y]) => <Knob key={n} name={n} size={42} style={{left: x, top: y}}>
      {({t}) => <Dial t={t} kit={kit}/>}
    </Knob>)}
    <span style={{position: 'absolute', left: 506, top: 150, width: 42, textAlign: 'center', font: `800 11px ${kit.DISPLAY}`, color: PAPER, letterSpacing: '.04em', pointerEvents: 'none'}}>{frac(params.time)}</span>
  </div>
}

function Dial({t, kit}) {
  const {INK} = kit
  const a = -135 + t * 270
  return <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
    <circle cx={21} cy={21} r={18} fill={INK.PAPER} stroke={INK.O} strokeWidth={2.4}/>
    {[...Array(8)].map((_, i) => { const b = (i / 8) * Math.PI * 2; return <circle key={i} cx={21 + Math.cos(b) * 18} cy={21 + Math.sin(b) * 18} r={2.2} fill={INK.PAPER} stroke={INK.O} strokeWidth={1.6}/> })}
    <g transform={`rotate(${a} 21 21)`}>
      <path d="M21 21L21 7" stroke={INK.ULTRA} strokeWidth={4} strokeLinecap="round"/>
      <circle cx={21} cy={21} r={4} fill={INK.O}/>
    </g>
  </svg>
}

export default scene({
  width: W, height: H,
  draw: BigRoom,
})
