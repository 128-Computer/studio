// Score: the song as a sequencer page. One lane per track, sixteen steps.
import {scene} from '../../lib/scene'
const GUESS = {
  kick: r => '1000100010001000'.replace(/0/g, () => r() < .1 ? '1' : '0'),
  snare: r => r() < .5 ? '0000100000001000' : '0000100000001001',
  hat: r => [...'1111111111111111'].map((_, i) => i % 2 === 0 || r() < .45 ? '1' : '0').join(''),
  perc: r => [...Array(16)].map(() => r() < .3 ? '1' : '0').join(''),
  bass: r => [...Array(16)].map((_, i) => i === 0 || r() < .28 ? '1' : '0').join(''),
  pad: r => r() < .5 ? '1000000010000000' : '1000000000000000',
  lead: r => [...Array(16)].map((_, i) => i % 2 === 0 && r() < .6 ? '1' : '0').join(''),
}

function Lane({t, x, y, w, h, ink, rand, i}) {
  const cw = w / 16, hits = t.steps.includes('1') ? t.steps : (GUESS[t.kind] ?? GUESS.perc)(rand(t.id + i))
  const cy = y + h / 2, r = Math.min(h * .36, cw * .38)
  const on = [...hits].map((c, k) => c === '1' ? k : -1).filter(k => k >= 0)
  const until = k => (on.find(n => n > k) ?? 16)
  const op = i % 2 ? .62 : 1
  if (t.kind === 'lead' && t.notes.length > 1) {
    const lo = Math.min(...t.notes), hi = Math.max(...t.notes), span = Math.max(1, hi - lo)
    const pts = t.notes.slice(0, 16).map((n, k, a) => [x + (k + .5) * w / a.length, y + h * .85 - (n - lo) / span * h * .7])
    return <g opacity={op}><polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={ink} strokeWidth={1.6} strokeLinejoin="round"/>
      {pts.map(([px, py], k) => <circle key={k} cx={px} cy={py} r={2.2} fill={ink}/>)}</g>
  }
  return <g opacity={op}>{on.map(k => {
    const cx = x + (k + .5) * cw
    switch (t.kind) {
      case 'kick': return <circle key={k} cx={cx} cy={cy} r={r} fill={ink}/>
      case 'snare': return <rect key={k} x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill={ink}/>
      case 'hat': return <rect key={k} x={cx - .9} y={cy - r} width={1.8} height={r * 2} fill={ink}/>
      case 'bass': return <rect key={k} x={x + k * cw + 1.5} y={cy - r * .55} width={(until(k) - k) * cw - 3} height={r * 1.1} rx={r * .55} fill={ink}/>
      case 'pad': return <rect key={k} x={x + k * cw + 1.5} y={cy - r * .7} width={(until(k) - k) * cw - 3} height={r * 1.4} rx={2} fill="none" stroke={ink} strokeWidth={1.4}/>
      default: return <path key={k} d={`M${cx} ${cy - r * .8}L${cx + r * .8} ${cy}L${cx} ${cy + r * .8}L${cx - r * .8} ${cy}Z`} fill={ink}/>
    }
  })}</g>
}

function Score(kit, {song, facts, credits, params, ink, rand}) {
  const {W, Title, Mono, creditLine} = kit
  const tracks = facts.tracks.filter(t => !t.muted).slice(0, params.lanes)
  const shown = tracks.length ? tracks : ['kick', 'hat', 'snare', 'bass', 'pad', 'lead'].map(kind => ({id: kind, name: kind, kind, steps: '', notes: []}))
  const fit = kit.fitTitle(song.title, {width: 360, maxSize: 86, lines: 3})
  const titleTop = 444 - (fit.rows.length - 1) * fit.size * .9 - fit.size * .78
  const top = 58, bottom = Math.min(318, titleTop - 26), lh = (bottom - top) / shown.length
  const labels = params.labels >= .5 && lh >= 14
  const lx = labels ? 92 : 20
  return <>
    <Mono x={20} y={30} fill={ink}>128.COMPUTER</Mono>
    <Mono x={380} y={30} fill={ink} anchor="end">{song.bpm} BPM</Mono>
    <rect x={20} y={40} width={W - 40} height={1.5} fill={ink}/>
    {[...Array(17)].map((_, k) => <rect key={k} x={lx + k * (380 - lx) / 16 - .5} y={top - 6} width={1} height={k % 4 ? 3 : 6} fill={ink} opacity={.5}/>)}
    {shown.map((t, i) => <g key={t.id + i}>
      {labels && <Mono x={20} y={top + i * lh + lh / 2 + 3.5} size={Math.min(10, lh * .55)} fill={ink} opacity={.75} weight={500}>{t.name.toUpperCase().slice(0, 10)}</Mono>}
      <Lane t={t} x={lx} y={top + i * lh} w={380 - lx} h={lh} ink={ink} rand={rand} i={i}/>
    </g>)}
    <rect x={20} y={bottom + 12} width={W - 40} height={1.5} fill={ink}/>
    <Title title={song.title} y={444} fill={ink} maxSize={86}/>
    <Mono x={20} y={478} fill={ink} size={10}>{[(song.key || '').toUpperCase(), song.bars && `${song.bars} BARS`].filter(Boolean).join(' · ')}</Mono>
    {params.credit >= .5 && <Mono x={380} y={478} fill={ink} size={9} anchor="end" opacity={.85}>{creditLine(credits).slice(0, 34)}</Mono>}
  </>
}

export default scene({draw: Score})
