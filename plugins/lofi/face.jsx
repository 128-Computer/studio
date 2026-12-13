// Byte Me: a lo-fi box with a tiny CRT that shows the track, crushed, as it plays.
import {scene} from '../../lib/scene'
import {useEffect, useMemo, useRef} from 'react'

const W = 640, H = 200
const SX = 34, SY = 26, SW = 200, SH = 120

function ByteMe(kit, {params, frame, meter}) {
  const {Ink, Pen, Blot, Word, Screw, DieCut, Knob, Fader, INK, HAND, MONO, ell, box, jit} = kit
  const {O, ULTRA, PAPER, ACID} = INK
  const ref = useRef({leds: []})
  const reg = k => el => { ref.current[k] = el }
  const p = useRef(params)
  p.current = params

  const art = useMemo(() => <>
    <defs>
      <pattern id="bm-scan" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1.2" fill={O}/></pattern>
      <clipPath id="bm-screen"><rect x={SX} y={SY} width={SW} height={SH} rx={14}/></clipPath>
    </defs>
    <Ink p={box(6, 6, 628, 188, 16, 5, 1.4)} fill={ACID} w={4} seed={5}/>
    <Ink p={box(18, 12, 232, 176, 18, 6, 1)} fill={PAPER} w={3.4} seed={2}/>
    <Pen p={[[26, 30], [24, 60]]} w={1.6} op={.35} seed={3}/>
    <rect x={SX} y={SY} width={SW} height={SH} rx={14} fill={O}/>
    <Word x={44} y={168} s={9} t="BYTE-O-VISION" font={MONO} weight={800} seed={1} wob={1} lift={.2} anchor="start"/>
    {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M${170 + i * 9} 160v14`} stroke={O} strokeWidth={2.4} strokeLinecap="round"/>)}
    <Word x={268} y={64} s={62} t="BYTE ME" fill={ULTRA} seed={3} anchor="start" ls={-1}/>
    <Word x={270} y={84} s={9} t="LO-FI BOX · 8 BITS AND PROUD" font={MONO} weight={700} fill={O} seed={2} wob={1} lift={.2} anchor="start"/>
    <Word x={270} y={96} s={8} t="BITS" font={MONO} weight={800} seed={4} wob={0} lift={0} anchor="start"/>
    <Word x={340} y={142} s={13} t="RATE" seed={5} anchor="start"/>
    <Word x={462} y={142} s={13} t="SQUASH" seed={6} anchor="start"/>
    <Ink p={ell(556, 150, 34, 33, 7, .03, 10)} fill={PAPER} w={3} seed={3}/>
    <Screw x={20} y={194 - 14} seed={7} r={4.5}/>
    <Screw x={620} y={20} seed={1}/>
    <Screw x={620} y={180} seed={3}/>
    <DieCut p={ell(552, 54, 44, 42, 9, .05, 12)} fill={PAPER} seed={8} rot={12} at={[552, 54]}>
      <g transform="rotate(12 552 54)">
        <Word x={552} y={44} s={14} t="VOID" fill={ULTRA} seed={2}/>
        <Word x={552} y={58} s={10} t="IF" font={HAND} weight={400} fill={O} seed={4}/>
        <Word x={552} y={73} s={14} t="CRUSHED" fill={ULTRA} seed={6}/>
        <path d="M584 78L596 70L592 88Z" fill={ACID} stroke={O} strokeWidth={2} strokeLinejoin="round"/>
      </g>
    </DieCut>
  </>, []) // eslint-disable-line react-hooks/exhaustive-deps

  const grille = useMemo(() => {
    const dots = []
    for (let y = -26; y <= 26; y += 7) for (let x = -26; x <= 26; x += 7) if (x * x + y * y < 27 * 27) dots.push(<circle key={x + ':' + y} cx={x} cy={y} r={2.2} fill={O}/>)
    return dots
  }, [O])

  useEffect(() => {
    const data = new Float32Array(1024)
    const s = {last: 0, flash: 0, blink: 0, t: 0, prev: ''}
    return frame((dt) => {
      const r = ref.current, {bits, rate, squash} = p.current
      s.t += dt
      const playing = meter.playing(), lvl = meter.level()
      const hits = meter.hits()
      s.flash = Math.max(s.flash,meter.audio.attack)
      s.flash = Math.max(0, s.flash - dt * 6)
      const live = playing && meter.scope(data)
      const awake = live && lvl > .004
      r.faceIdle?.setAttribute('opacity', awake ? 0 : 1)
      if (!awake) {
        s.blink = playing && (s.t % 3.4) < .12 ? .1 : 1
        r.eyes?.setAttribute('transform', `translate(0 ${SY + SH / 2}) scale(1 ${s.blink}) translate(0 ${-(SY + SH / 2)})`)
        r.wave?.setAttribute('d', '')
        r.ghost?.setAttribute('d', s.prev = '')
      } else {
        let start = 0
        for (let k = 1; k < data.length / 2; k++) if (data[k - 1] < 0 && data[k] >= 0) { start = k; break }
        const levels = Math.min(64, 2 ** bits), hold = Math.max(2, rate * 1.6)
        const gain = 1 / Math.max(.08, Math.min(1, lvl * 3.5))
        let d = ''
        let prevY = null
        for (let x = 0; x < SW; x += hold) {
          const i = start + Math.floor(x / SW * (data.length / 2))
          const v = Math.max(-1, Math.min(1, data[i] * gain))
          const q = Math.round((v + 1) / 2 * (levels - 1)) / (levels - 1) * 2 - 1
          const y = SY + SH / 2 - q * (SH / 2 - 10)
          const px = SX + x
          d += prevY == null ? `M${px.toFixed(1)} ${y.toFixed(1)}` : `V${y.toFixed(1)}`
          d += `H${Math.min(SX + SW, px + hold).toFixed(1)}`
          prevY = y
        }
        r.ghost?.setAttribute('d', s.prev)
        r.wave?.setAttribute('d', d)
        s.prev = d
      }
      // Block dropout follows the crushed signal. The held pixels shed
      // short horizontal streaks as the bit depth drops.
      let dropout=''
      if (awake) {
        const size=Math.round(2+rate*.45)
        for (let i=0;i<16;i++) {
          const value=data[i*31]
          if (Math.abs(value)*(5+squash*8)+s.flash<.68) continue
          const x=SX+Math.floor(i*SW/16), y=SY+Math.floor(SH/2+Math.tanh(value*7)*(SH/2-5))
          dropout+='M'+x+' '+y+'h'+(size+Math.round((16-bits)*s.flash))
        }
      }
      r.dropout?.setAttribute('d',dropout)
      r.ghost?.setAttribute('transform','translate('+Math.round(s.flash*rate)+' 3)')
      r.wave?.setAttribute('stroke-width', (2.2 + s.flash * 1.4).toFixed(2))
      r.led?.setAttribute('fill', s.flash > .3 ? ULTRA : PAPER)
      r.cone?.setAttribute('transform', `translate(556 150) scale(${(1 + Math.min(.16, lvl * (.4 + squash) * .9)).toFixed(3)})`)
      const lit = Math.round(bits)
      r.leds.forEach((el, i) => el?.setAttribute('fill', i < lit ? (s.flash > .5 && i === (hits % lit) ? O : ULTRA) : 'none'))
    })
  }, [frame, meter, O, ULTRA, PAPER])

  return <div style={{position: 'relative', width: W, height: H}}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {art}
      <g clipPath="url(#bm-screen)">
        <path ref={reg('ghost')} fill="none" stroke={ACID} strokeWidth={2} opacity={.28} strokeLinejoin="miter"/>
        <path ref={reg('wave')} fill="none" stroke={ACID} strokeWidth={2.4} strokeLinejoin="miter"/>
        <path ref={reg('dropout')} stroke={PAPER} strokeWidth={3}/>
        <g ref={reg('faceIdle')}>
          <g ref={reg('eyes')}>
            <rect x={SX + 58} y={SY + 38} width={18} height={26} fill={ACID}/>
            <rect x={SX + 124} y={SY + 38} width={18} height={26} fill={ACID}/>
          </g>
          <path d={`M${SX + 70} ${SY + 82}h60v8h-8v8h-44v-8h-8z`} fill={ACID}/>
          <text x={SX + SW / 2} y={SY + SH - 10} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={8} fill={ACID} opacity={.7}>PRESS PLAY, COWARD</text>
        </g>
        <rect x={SX} y={SY} width={SW} height={SH} fill="url(#bm-scan)" opacity={.35}/>
        <path d={`M${SX + 14} ${SY + 22}Q${SX + 18} ${SY + 8} ${SX + 40} ${SY + 8}`} stroke={PAPER} strokeWidth={3} fill="none" strokeLinecap="round" opacity={.25}/>
      </g>
      <circle ref={reg('led')} cx={232} cy={167} r={5} fill={PAPER} stroke={O} strokeWidth={2}/>
      <g ref={reg('cone')} transform="translate(556 150)">{grille}</g>
    </svg>
    <Fader name="bits" vertical={false} length={208} thickness={18} style={{left: 270, top: 100}}>
      {() => <svg width="208" height="18" viewBox="0 0 208 18" aria-hidden="true">
        {[...Array(16)].map((_, i) => <rect key={i} ref={el => { ref.current.leds[i] = el }} x={i * 13 + 1.5} y={2} width={10} height={14} rx={1.5}
          fill={i < params.bits ? ULTRA : 'none'} stroke={O} strokeWidth={2}/>)}
      </svg>}
    </Fader>
    <Knob name="rate" size={56} style={{left: 278, top: 124}}>{({t}) => <Chunky t={t} kit={kit} steps={8}/>}</Knob>
    <Knob name="squash" size={56} style={{left: 400, top: 124}}>{({t}) => <Chunky t={t} kit={kit}/>}</Knob>
    <span style={{position: 'absolute', left: 340, top: 148, font: `700 11px ${MONO}`, color: O, pointerEvents: 'none'}}>÷{params.rate}</span>
    <span style={{position: 'absolute', left: 462, top: 148, font: `700 11px ${MONO}`, color: O, pointerEvents: 'none'}}>{Math.round(params.squash * 100)}%</span>
  </div>
}

function Chunky({t, kit, steps = 11}) {
  const {INK} = kit
  const a = -135 + t * 270
  return <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
    {[...Array(steps)].map((_, i) => { const b = (-135 + i * 270 / (steps - 1)) * Math.PI / 180; return <rect key={i} x={27} y={1} width={2.6} height={6} fill={INK.O} transform={`rotate(${b * 57.3} 28 28)`}/> })}
    <g transform={`rotate(${a} 28 28)`}>
      <rect x={10} y={10} width={36} height={36} rx={9} fill={INK.O}/>
      <rect x={24.5} y={11} width={7} height={18} rx={2} fill={INK.ULTRA} stroke={INK.PAPER} strokeWidth={1.6}/>
    </g>
  </svg>
}

export default scene({
  width: W, height: H,
  draw: ByteMe,
})
