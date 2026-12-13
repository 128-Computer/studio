// Orbit: a round sequencer. Each ring is a track, sixteen steps around.
import {scene} from '../../lib/scene'
const arc = (cx, cy, r, a0, a1) => {
  const p = a => [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  const [x0, y0] = p(a0), [x1, y1] = p(a1)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

function Orbit(kit, {song, facts, credits, params, ink, ground, rand}) {
  const {Title, Mono, creditLine} = kit
  const tracks = facts.tracks.filter(t => !t.muted).slice(0, params.rings)
  const rings = tracks.length ? tracks : [...Array(6)].map((_, i) => ({id: 'r' + i, steps: ''}))
  const cx = 200, cy = 196, outer = 168, inner = 46
  const gap = (outer - inner) / rings.length
  const rot = (params.turn ?? 0) * Math.PI * 2 - Math.PI / 2
  return <>
    {rings.map((t, i) => {
      const r = outer - i * gap - gap / 2, rnd = rand(t.id + i)
      const hits = t.steps?.includes('1') ? t.steps : [...Array(16)].map((_, k) => k % 4 === 0 || rnd() < .3 ? '1' : '0').join('')
      return <g key={t.id + i}>{[...hits].map((c, k) => {
        const a0 = rot + k / 16 * Math.PI * 2 + .035, a1 = rot + (k + 1) / 16 * Math.PI * 2 - .035
        if (c === '1') return <path key={k} d={arc(cx, cy, r, a0, a1)} stroke={ink} strokeWidth={gap * .62} fill="none"/>
        const m = (a0 + a1) / 2
        return <circle key={k} cx={cx + r * Math.cos(m)} cy={cy + r * Math.sin(m)} r={Math.min(2.2, gap * .14)} fill={ink} opacity={.55}/>
      })}</g>
    })}
    <circle cx={cx} cy={cy} r={inner - 8} fill={ink}/>
    <text x={cx} y={cy + 4} textAnchor="middle" fill={ground} fontFamily={kit.MONO} fontWeight={700} fontSize={22}>{song.bpm}</text>
    <text x={cx} y={cy + 18} textAnchor="middle" fill={ground} fontFamily={kit.MONO} fontWeight={600} fontSize={8} letterSpacing=".12em">BPM</text>
    <Title title={song.title} x={200} anchor="middle" y={440} fill={ink} maxSize={64} lines={2}/>
    <Mono x={200} y={474} fill={ink} size={9.5} anchor="middle">{[(song.key || '').toUpperCase(), params.credit >= .5 && creditLine(credits)].filter(Boolean).join('  ·  ').slice(0, 52)}</Mono>
  </>
}

export default scene({draw: Orbit})
