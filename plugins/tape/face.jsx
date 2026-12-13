// Meltdown: a reel-to-reel that's been left in the sun.
import {scene} from '../../lib/scene'
import {useEffect, useMemo, useRef} from 'react'

const W = 640, H = 200
const RL = [222, 90], RR = [358, 90]

function Meltdown(kit, {params, frame, meter}) {
  const {Ink, Pen, Blot, Word, Screw, DieCut, Knob, INK, HAND, MONO, ell, box, arc, jit} = kit
  const {O, FLARE, PAPER, ACID} = INK
  const ref = useRef({})
  const reg = k => el => { ref.current[k] = el }
  const p = useRef(params)
  p.current = params

  const art = useMemo(() => <>
    <Ink p={box(6, 6, 628, 188, 16, 3, 1.4)} fill={FLARE} w={4} seed={2}/>
    <Pen p={[[150, 186], [432, 187]]} w={1.4} c={O} op={.35}/>
    <Word x={80} y={64} s={50} t="MELT" rot={-4} seed={4} ls={-1}/>
    <Word x={82} y={108} s={50} t="DOWN" rot={-4} seed={9} ls={-1}/>
    <Word x={80} y={126} s={9} t="TAPE SAT · MODEL 128-T" font={MONO} weight={700} rot={-4} seed={3} wob={2} lift={.4}/>
    <Ink p={box(150, 18, 282, 166, 12, 7, .9)} fill={PAPER} w={3.4} seed={5}/>
    <Pen p={[[160, 30], [166, 24], [180, 23]]} w={2} op={.5} seed={2}/>
    {[RL, RR].map(([x, y], i) => <Pen key={i} p={arc(x, y, 56, 0, 6.283, 10, i + 3, .015)} w={1.3} op={.3} closed/>)}
    <Ink p={box(444, 16, 182, 92, 8, 11, .7)} fill={PAPER} w={3.2} seed={6}/>
    <Ink p={arc(534, 112, 74, -Math.PI * .5 - .9, -Math.PI * .5 + .45, 7, 3, .006)} w={2} open seed={4}/>
    <Ink p={arc(534, 112, 74, -Math.PI * .5 + .45, -Math.PI * .5 + .9, 3, 5, .006)} w={6} line={FLARE} open mis={false}/>
    {[-.9, -.6, -.32, -.1, .12, .3, .45, .62, .9].map((a, i) => {
      const c = Math.cos(a - Math.PI / 2), s = Math.sin(a - Math.PI / 2)
      return <path key={i} d={`M${534 + c * 74} ${112 + s * 74}L${534 + c * (i % 2 ? 66 : 62)} ${112 + s * (i % 2 ? 66 : 62)}`} stroke={O} strokeWidth={i % 2 ? 1.4 : 2.2} strokeLinecap="round"/>
    })}
    {[['-20', -.82], ['-10', -.46], ['-5', -.1], ['0', .3], ['+3', .78]].map(([t, a]) => <text key={t} x={534 + Math.cos(a - Math.PI / 2) * 54} y={116 + Math.sin(a - Math.PI / 2) * 54}
      fontFamily={MONO} fontWeight={700} fontSize={8.5} textAnchor="middle" fill={a > .4 ? FLARE : O}>{t}</text>)}
    <Word x={463} y={98} s={13} t="VU" seed={2} anchor="start"/>
    <Word x={596} y={47} s={7.5} t="SAT" font={MONO} weight={700} seed={1} wob={0} lift={0}/>
    <Screw x={20} y={20} seed={3} r={5}/>
    <Screw x={620} y={20} seed={8} r={5}/>
    <Screw x={620} y={180} seed={5} r={5}/>
    <Blot p={ell(20, 180, 3.6, 3.4, 6)} op={.85}/>
    <Pen p={[[13, 186], [10, 192]]} w={1.2} op={.5}/>
    {[['DRIVE', 476], ['WOW', 536], ['AGE', 596]].map(([t, x], i) => <Word key={t} x={x} y={190} s={12} t={t} seed={i + 2} ls={.6}/>)}
    <DieCut p={jit(box(18, 138, 118, 46, 6, 9, 1.6), 3, 1)} fill={ACID} seed={4} rot={-6} at={[77, 161]}>
      <Word x={77} y={157} s={13} t="do not leave" font={HAND} weight={400} rot={-6} seed={5} wob={9}/>
      <Word x={79} y={175} s={14} t="in a hot car!!" font={HAND} weight={400} rot={-6} seed={7} wob={11}/>
    </DieCut>
  </>, []) // eslint-disable-line react-hooks/exhaustive-deps

  const reel = (x, y, seed) => <>
    <Ink p={ell(x, y, 50, 50, seed, .012, 12)} w={2.6} seed={seed}/>
    {[0, 2.094, 4.189].map((a, i) => <Pen key={i} p={[[x + Math.cos(a) * 13, y + Math.sin(a) * 13], [x + Math.cos(a + .03) * 31, y + Math.sin(a + .03) * 31], [x + Math.cos(a) * 49, y + Math.sin(a) * 49]]} w={6} seed={seed + i}/>)}
    {[0, 2.094, 4.189].map((a, i) => <path key={'l' + i} d={`M${x + Math.cos(a) * 16} ${y + Math.sin(a) * 16}L${x + Math.cos(a) * 46} ${y + Math.sin(a) * 46}`} stroke={PAPER} strokeWidth={1.6} strokeLinecap="round" opacity={.8}/>)}
    <Ink p={ell(x, y, 13, 13, seed + 2, .05, 7)} fill={PAPER} w={2.4}/>
    <Blot p={ell(x, y, 4, 4, seed + 4)}/>
    <Blot p={ell(x + 36, y - 6, 3.6, 3.6, seed + 6)} fill={FLARE}/>
  </>
  const reels = useMemo(() => [reel(...RL, 11), reel(...RR, 17)], []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = {left: 0, right: 0, speed: 0, vu: 0, last: 0, peek: 0, peekV: 0, sag: 0, t: 0}
    const flux = new Float32Array(21)
    const drips = [0, 1, 2, 3, 4].map(i => ({x: 172 + i * 58 + (i % 2) * 9, len: 0}))
    return frame((dt, now) => {
      const r = ref.current, {drive, wow, age} = p.current
      const playing = meter.playing(), lvl = meter.level(), peak = meter.peak()
      s.t += dt
      s.speed += ((playing ? 1 : 0) - s.speed) * Math.min(1, dt * (playing ? 3 : 1.4))
      const flutter = 1 + wow * .22 * Math.sin(s.t * (2 + age * 5)) + wow * .06 * Math.sin(s.t * 23)
      const pos = meter.position(), side = Math.abs(((pos / 32) % 2) - 1)
      // Conserve the area of the two tape packs and their linear tape speed.
      const packL = Math.sqrt(400+1716*side), packR = Math.sqrt(400+1716*(1-side))
      const advance = dt*4800*s.speed*flutter
      s.left += advance/packL
      s.right += advance/packR
      r.packL?.setAttribute('r', packL.toFixed(1))
      r.packR?.setAttribute('r', packR.toFixed(1))
      r.reelL?.setAttribute('transform', `rotate(${(s.left % 360).toFixed(1)} ${RL[0]} ${RL[1]})`)
      r.reelR?.setAttribute('transform', `rotate(${(s.right % 360).toFixed(1)} ${RR[0]} ${RR[1]})`)
      const hits = meter.hits()
      if (hits !== s.last) { if (playing) { s.peekV -= 90 + lvl * 160; s.sag += 3 + wow * 6 } s.last = hits }
      s.peekV += (-s.peek * 180 - s.peekV * 9) * dt
      s.peek += s.peekV * dt
      s.sag *= Math.exp(-dt * 6)
      const sag = Math.min(9,s.sag) + wow * 4 * s.speed * (1 + Math.sin(s.t * (1.4 + wow * 3)))
      r.tape?.setAttribute('d', `M${RL[0] - packL * .72} ${RL[1] + packL * .7}L178 160Q290 ${(161 + sag * 2).toFixed(1)} 402 160L${RR[0] + packR * .72} ${RR[1] + packR * .7}`)
      // A short record of the signal leaving the head on the take-up side.
      flux.copyWithin(1,0,20)
      flux[0]=Math.min(1,peak*4)
      let marks=''
      for(let i=0;i<flux.length;i++) {
        const x=313+4*i, u=(x-178)/224
        const y=160+2*u*(1-u)*(1+2*sag), h=Math.round(flux[i]*6)
        if (h) marks+='M'+x+' '+Math.round(y-h)+'v'+2*h
      }
      r.flux?.setAttribute('d',marks)
      r.worm?.setAttribute('transform', `translate(0 ${(Math.max(-18, s.peek) + (playing ? 0 : 10)).toFixed(1)})`)
      const db = lvl > 0 ? 20 * Math.log10(lvl) + 6 : -60
      const target = Math.max(-.9, Math.min(.9, ((db + 22) / 25) * 1.8 - .9 + drive * .15 * Math.min(1, lvl * 4)))
      s.vu += (target - s.vu) * Math.min(1, dt * (target > s.vu ? 14 : 5))
      r.needle?.setAttribute('transform', `rotate(${(s.vu * 57.3).toFixed(2)} 534 112)`)
      r.sat?.setAttribute('fill', peak * (.4 + drive) > .62 ? FLARE : PAPER)
      for (const [i, d] of drips.entries()) {
        const want = drive * (10 + (i * 7) % 13) + lvl * drive * 26 + Math.sin(s.t * 1.3 + i * 2) * drive * 2.5
        d.len += (want - d.len) * Math.min(1, dt * 2)
        const x = d.x, L = Math.max(0, d.len), w = 4 + (i % 3)
        r['drip' + i]?.setAttribute('d', `M${x - w - 3} 18C${x - w} 22 ${x - w * .7} ${18 + L * .6} ${x - w * .5} ${18 + L}C${x - w * .4} ${24 + L + w} ${x + w * .4} ${24 + L + w} ${x + w * .5} ${18 + L}C${x + w * .7} ${18 + L * .6} ${x + w} 22 ${x + w + 3} 18Z`)
      }
    })
  }, [frame, meter, FLARE, PAPER])

  return <div style={{position: 'relative', width: W, height: H}}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {art}
      <circle ref={reg('packL')} cx={RL[0]} cy={RL[1]} r={30} fill={O}/>
      <circle ref={reg('packR')} cx={RR[0]} cy={RR[1]} r={30} fill={O}/>
      <g ref={reg('reelL')}>{reels[0]}</g>
      <g ref={reg('reelR')}>{reels[1]}</g>
      <g ref={reg('worm')}>
        <path d="M282 168C281 152 285 140 291 138C298 137 300 150 299 168Z" fill={INK.PINK} stroke={O} strokeWidth={2.4} strokeLinejoin="round"/>
        <circle cx={288} cy={146} r={1.6} fill={O}/><circle cx={295} cy={146} r={1.6} fill={O}/>
        <path d="M288 152Q291.5 155 295 152" fill="none" stroke={O} strokeWidth={1.4} strokeLinecap="round"/>
      </g>
      <path ref={reg('tape')} fill="none" stroke={O} strokeWidth={3.2} strokeLinejoin="round"/>
      <path ref={reg('flux')} stroke={FLARE} strokeWidth={2}/>
      <rect x={270} y={158} width={40} height={18} rx={3} fill={O}/>
      <text x={290} y={171} fontFamily={MONO} fontWeight={800} fontSize={8} fill={FLARE} textAnchor="middle">HEAD</text>
      <Ink p={ell(178, 160, 6, 6, 3)} fill={PAPER} w={2}/>
      <Ink p={ell(402, 160, 6, 6, 4)} fill={PAPER} w={2}/>
      {[0, 1, 2, 3, 4].map(i => <path key={i} ref={reg('drip' + i)} fill={FLARE} stroke={O} strokeWidth={2} strokeLinejoin="round"/>)}
      <path ref={reg('needle')} d="M534 112L534 44" stroke={O} strokeWidth={2.2} strokeLinecap="round"/>
      <path d="M512 108A22 22 0 0 1 556 108Z" fill={O}/>
      <circle ref={reg('sat')} cx={606} cy={32} r={6} fill={PAPER} stroke={O} strokeWidth={2}/>
    </svg>
    {[['drive', 451], ['wow', 511], ['age', 571]].map(([n, x]) => <Knob key={n} name={n} size={50} style={{left: x, top: 118}}>
      {({t}) => <ChickenHead t={t} kit={kit}/>}
    </Knob>)}
  </div>
}

function ChickenHead({t, kit}) {
  const {INK} = kit
  const a = -135 + t * 270
  return <svg width="50" height="50" viewBox="0 0 50 50" aria-hidden="true">
    {[...Array(11)].map((_, i) => { const b = (-135 + i * 27) * Math.PI / 180; return <path key={i} d={`M${25 + Math.sin(b) * 22} ${25 - Math.cos(b) * 22}L${25 + Math.sin(b) * 24.5} ${25 - Math.cos(b) * 24.5}`} stroke={INK.O} strokeWidth={i % 5 ? 1.3 : 2.4} strokeLinecap="round"/> })}
    <g transform={`rotate(${a} 25 25)`}>
      <circle cx={25} cy={25} r={13} fill={INK.O}/>
      <path d="M21 26L23 5Q25 2 27 5L29 26Z" fill={INK.PAPER} stroke={INK.O} strokeWidth={2.2} strokeLinejoin="round"/>
      <circle cx={25} cy={25} r={9} fill={INK.PAPER} stroke={INK.O} strokeWidth={2.2}/>
      <path d="M25 18L25 9" stroke={INK.FLARE} strokeWidth={2.4} strokeLinecap="round"/>
    </g>
  </svg>
}

export default scene({
  width: W, height: H,
  draw: Meltdown,
})
