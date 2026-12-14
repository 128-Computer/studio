// SPDX-License-Identifier: AGPL-3.0-or-later
// Blackthorn. All geometry is drawn in the cover kit's 400 × 500 viewBox.
import {scene} from '../../lib/scene'
const clamp = (n, lo, hi) => Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo
const series = (n, fn) => Array.from({length: n}, (_, i) => fn(i))
const round = x => +x.toFixed(1)
const mirror = draw => [1, -1].map(side => <g key={side} transform={`scale(${side} 1)`}>{draw}</g>)

// Cut capitals on a 40 × 76 grid. The overshoots run into the next letter.
const letters = {
  A: 'M-3 84 12 9 7 -4 30 4 29 15 42 82 25 73 23 57 14 59 13 71ZM15 46 22 44 19 21Z',
  B: 'M-5 -5 29 2 40 11 38 29 30 36 41 42 39 65 28 73 -2 80 3 68 3 39 -3 33 3 32 3 10ZM16 13 16 33 25 26 26 17ZM16 43 16 64 25 59 26 47 22 39Z',
  C: 'M38 -5 39 31 25 17 22 11 15 18 15 57 23 64 26 52 42 41 37 69 19 78 1 65 0 14 15 3 30 3Z',
  D: 'M-6 -4 24 1 41 14 39 59 24 73 -3 80 3 69 3 41 -3 35 3 35 3 9ZM16 12 16 64 25 55 26 21Z',
  E: 'M-5 -4 26 2 42 -4 35 22 28 13 16 11 16 34 35 26 29 46 24 42 16 43 16 64 28 60 41 45 36 73 25 71 -4 81 3 66 3 42 -4 35 3 36 3 9Z',
  F: 'M-5 -5 26 2 42 -5 35 24 28 13 16 11 16 35 36 26 30 49 24 43 16 45 17 66 24 64 0 85 3 66 3 43 -5 36 3 36 3 10Z',
  G: 'M40 -5 36 28 24 11 15 18 15 59 23 65 26 46 20 41 43 30 39 48 39 81 32 71 18 78 1 66 0 15 17 2 31 3Z',
  H: 'M-5 -7 19 5 15 11 15 36 25 29 25 8 21 4 45 -7 39 9 39 62 44 84 25 70 25 41 15 48 16 71 -3 84 1 66 1 47 -4 40 1 39 1 10Z',
  I: 'M-6 -6 11 2 28 -6 18 10 18 34 23 30 18 44 18 66 25 77 11 73 -3 83 4 63 4 10Z',
  J: 'M10 -5 27 2 44 -5 38 13 38 61 17 79 1 66 -3 41 13 52 17 64 24 56 24 12Z',
  K: 'M-4 -7 20 4 15 12 15 31 28 8 23 5 46 -6 37 17 23 36 43 85 24 72 14 44 15 68 21 71 -5 83 1 66 1 10Z',
  L: 'M-6 -6 11 2 26 -4 17 13 16 64 27 58 42 39 36 73 27 71 -3 81 3 65 3 10Z',
  M: 'M-5 -7 16 3 24 35 34 3 54 -7 48 10 48 68 53 82 34 72 35 30 24 64 13 30 14 72 -3 83 1 66 1 9Z',
  N: 'M-6 -7 14 2 28 42 27 8 21 5 45 -6 39 9 39 65 43 83 26 73 12 34 13 68 19 71 -4 83 1 65 1 9Z',
  O: 'M-2 13 20 -2 41 11 40 63 20 78 0 66ZM14 13 14 58 25 66 26 20Z',
  P: 'M-5 -5 29 2 41 13 39 38 16 52 16 67 22 71 -4 82 3 65 3 10ZM16 13 16 39 26 31 26 19Z',
  Q: 'M0 13 19 -2 40 11 39 60 33 64 45 86 23 73 19 78 0 65ZM14 13 14 59 21 64 18 44 26 52 26 19Z',
  R: 'M-6 -5 28 1 40 10 39 31 28 39 43 84 24 70 16 46 16 68 20 72 -3 82 3 67 3 43 -4 38 3 36 3 10ZM16 13 16 36 26 27 26 17Z',
  S: 'M40 -5 37 29 25 16 22 10 14 17 14 25 39 46 38 66 21 77 7 73 -3 82 1 47 16 62 24 66 25 52 0 31 1 13 16 2 31 2Z',
  T: 'M-6 -4 20 2 46 -4 40 24 34 12 27 12 27 67 33 75 20 72 7 84 13 64 13 12 6 14 -2 26Z',
  U: 'M-5 -6 19 5 15 11 15 58 25 66 26 9 22 5 45 -6 39 10 39 64 20 78 1 66 1 9Z',
  V: 'M-6 -7 18 4 14 11 20 54 27 11 22 4 45 -7 39 9 27 71 20 84 12 71 1 11Z',
  W: 'M-6 -7 17 4 13 12 15 48 25 16 35 48 37 12 33 4 56 -7 49 11 43 80 32 73 25 47 18 73 7 80 1 10Z',
  X: 'M-5 -6 15 3 21 25 27 3 45 -6 28 37 44 83 25 71 20 51 14 71 -4 83 13 37Z',
  Y: 'M-5 -6 14 2 21 32 28 2 45 -6 27 46 27 67 33 72 8 82 14 65 14 46Z',
  Z: 'M-3 -6 26 2 43 -4 15 64 27 60 43 44 37 73 23 71 -3 80 24 12 13 14 1 29Z',
}

function Masthead({title, color, black, kit}) {
  const chars = [...title]
  if (chars.length > 16 || chars.some(c => c !== ' ' && !letters[c])) {
    const {rows} = kit.fitTitle(title, {maxSize: 88, lines: 2})
    return rows.map((row, i) => <text key={i} x="200" y={rows.length > 1 ? 63 + i * 45 : 102}
      textLength={Math.min(346, row.length * 49)} lengthAdjust="spacingAndGlyphs" letterSpacing="-.035em"
      fontFamily={kit.DISPLAY} fontSize={Math.min(rows.length > 1 ? 58 : 94, 394/Math.max(1,row.length))} fontWeight="900" fill={color} textAnchor="middle">{row}</text>)
  }
  const widths = chars.map(c => ({' ': 17, I: 29, M: 57, W: 57}[c] || 48))
  const w = widths.reduce((a, b) => a + b, 0)
  const sx = Math.min(1.45, 338 / w)
  let offset = -w / 2
  return <g fill={color} fillRule="evenodd" transform={`translate(200 0) scale(${sx} 1)`}>
    {chars.map((c, i) => {
      const x = offset, u = (x + widths[i] / 2) * 2 / w
      offset += widths[i]
      if (c === ' ') return null
      return <g key={i} transform={`translate(${x + 4} ${30 - 9*u*u}) skewX(${-3*u}) scale(1 ${.95+.42*u*u})`}>
        <path d={letters[c]}/>
        <path fill={black} d="M7 7 8 31 9 14ZM13 72 11 51 11 67Z"/>
      </g>
    })}
  </g>
}

// Each track owns a cell between two veins. Interpolate along curved ribs,
// from the thorax (u = 0) to a scalloped edge (u = 1).
function wing(lower, tracks, rand) {
  const count = tracks.length
  const cells = tracks.map((track, i) => {
    const next = rand((lower ? 'hind' : 'fore') + track.id + track.kind + track.notes.join('.'))
    const hits = [...track.steps].filter(s => s === '1').length
    const density = hits ? hits / 16 : .35
    return {
      tip: .9 + next() * .05 + density * .04,
      tooth: .04 + .09 * next() + density * .04,
      slash: next() * .14,
      spot: track.steps[(3 * i + (lower ? 4 : 0)) % 16] === '1',
    }
  })
  function point(i, u, f) {
    const v = (i+f) / count, k = 1-v
    const x0 = 16, y0 = lower ? 8 : -9 + v*18
    const x = lower ? 153 - 28*v - 103*v*v : 78 + 128*k - 28*k*k
    const y = lower ? -20 + 312*v - 224*v*v : 12 - 12*k - 108*k*k
    const arch = u*(1-u)
    const bend = lower ? 90*v - 28 : (-72 + v*75)
    return round(x0 + u*(x-x0) + arch*(lower ? -24 : 48*v)) + ',' + round(y0 + u*(y-y0) + arch*bend)
  }
  // A ribbon bounded by two radii across every cell. Group each ink into
  // a single path so a shelf of covers doesn't need thousands of SVG nodes.
  const path = points => 'M' + points.join(' ') + 'Z'
  const strip = (a,b) => {
    const row = fn => cells.flatMap((c,i) => series(5, j=>point(i,fn(c, j/4, i),j/4)))
    const rim = (i,f) => {
      const from = a(cells[i],f,i), to = b(cells[i],f,i)
      return series(8,j=>point(i,from+(to-from)*j/8,f))
    }
    return path([...row(a), ...rim(count-1,1), ...row(b).reverse(), ...rim(0,0).reverse()])
  }
  const edge = (c,f,i) => c.tip + .036*Math.cos(2*Math.PI*f) +
    (lower ? .35*Math.exp(-((i+f-count*.66)**2)/.32) : i===0 ? .99-c.tip : 0)
  const saw = (c,f) => c.tooth * (1-Math.abs(2*f-1))
  const silhouette = strip(()=>0, edge)
  const light = strip(()=>.035,(...v)=>edge(...v)-.024)
  let dark = strip((c,f)=>.34+c.slash-saw(c,f), (c,f)=>.55+c.slash*.55+saw(c,f)*.23)
  dark += strip((c,f)=>.71-saw(c,f)*.42, (c,f,i)=>edge(c,f,i)-.08-saw(c,f)*.2)
  dark += strip(()=>0,(c,f)=>.2+c.slash*.6-saw(c,f))
  let flecks = ''
  const hatch = rand(lower ? 'lower hatching' : 'upper hatching')
  cells.forEach((c,i) => {
    const p = (u,f)=>point(i,u,f)
    const end = f=>edge(c,f,i)
    // The vein branches at its outer tip. Some onsets leave white windows.
    dark += path([p(.1,0),p(.55,.07),p(end(0),.04),p(.8,.13),p(end(.12),.24),p(.6,.12),p(.25,.14)])
    dark += path([p(.08,1),p(.6,.89),p(end(1),.94),p(end(1),1)])
    flecks += path([p(.2,.42),p(.51,.42),p(.56,.77)])
    if(c.spot) flecks += path([p(.74,.46),p(.81,.28),p(end(.53)-.09,.53),p(.81,.77)])
    for (let j=0;j<13;j++) {
      const f=.08+j*.066, h=hatch(), g=hatch()
      dark += path([p(.04+g*.13,f),p(.24+h*.17,f+.08),p(.08,f+.15)])
      dark += path([p(.72,f),p(.66-g*.09,f+.04),p(.74,f+.09)])
      flecks += path([p(.98*end(f),f),p(.81+h*.12,f+.02),p(.93*end(f),f+.1)])
      if (j%2) flecks += path([p(.57,f),p(.41+.12*h,f-.08),p(.64,f+.06)])
    }
  })
  return {silhouette, light, dark, flecks}
}

function Wing({cut, black, bone}) {
  return <>
    <path d={cut.silhouette} fill={black} stroke={black} strokeWidth="7"/>
    <path d={cut.light} fill={bone} stroke={bone} strokeWidth="1"/>
    <path d={cut.dark} fill={black}/>
    <path d={cut.flecks} fill={bone}/>
  </>
}

// The eyespot on the forewing, and the comb on the feeler.
function Eye({bone, black, red}) {
  return <g transform="translate(92 -35) rotate(-27)">
    <path fill={black} d="M-42 2Q-11 -32 37 -11Q21 -2 24 16Q5 26 -42 2Z"/>
    <path fill={bone} d="M-34 4Q-8 -24 31 -10Q24 -8 22 1Q0 18 -34 4Z"/>
    <path fill={black} d="M-25 3Q-4 -18 21 -7Q9 9 -25 3Z"/>
    <circle cx="-1" cy="-4" r="7.5" fill={red}/>
    <path fill={black} d="M-1 -11Q-6 -6 -1 3Q3 -1 -1 -11Z"/>
    <path fill={bone} d="M-17 10Q1 16 20 5L10 14Z"/>
  </g>
}

function Feeler({bone,black}) {
  const stalk = 'M9 -32Q25 -87 81 -102Q97 -106 129 -126Q115 -111 94 -104Q31 -85 9 -32Z'
  return <>
    <path d={stalk} stroke={black} strokeWidth="4"/>
    <path d={stalk} fill={bone}/>
    <path d={series(25,i=>{
      const u=i/25, x=42+78*u, y=-83-36*u+4*Math.sin(Math.PI*u)
      return `M${round(x)} ${round(y)}l${round(2+6*u)} ${round(-14+8*u)} -5 12Z`
    }).join('')} fill={bone}/>
  </>
}

// Half of a death's-head, cut on the centreline. Leave the sockets and
// maxilla in shadow, picking the teeth and cheek ridges back out in bone.
function Head({bone, black, red}) {
  return <>
    <path fill={black} d="M0 73Q-29 63 -28 33L-47 21 -41 -1Q-66 -61 0 -61Q66 -61 41 -1L47 21 28 33Q29 63 0 73Z"/>
    {mirror(<g>
      <path fill={bone} d="M-.3 -52Q26 -54 36 -35L40 -20 35 -4 38 6 41 13 38 19 27 24 23 34 19 25 11 28 6 32 -.3 29Z"/>
      <path fill={black} d="M4 1 9 -9 27 -14 36 -7 33 -3 35 4 30 11 22 11 15 16 9 14Z
        M-.3 18 3 8 6 10 10 23 6 26 3 23 -.3 28Z
        M38 -30 32 -21 20 -17 32 -20 37 -15 32 -22Z
        M40 9 32 15 20 18 17 23 28 20 25 28 34 22Z
        M3 -4 9 -17 26 -23 14 -16 18 -15 7 -8Z
        M30 -42Q46 -29 36 -4L36 -25 28 -34 33 -33Z"/>
      <path fill={bone} d="M8 2 14 -6 26 -10 12 -8Z M32 -3 31 5 25 9 30 4Z
        M31 25 25 36 24 43 19 41 22 50 14 58 11 52 9 59 -.2 62 -.2 68 9 67 21 60 29 48Z"/>
      <path fill={black} d="M1 -52 9 -46 18 -47 14 -45 21 -40 8 -44Z M14 -42 25 -37 21 -36 28 -28 16 -37 21 -37Z
        M40 5 32 12 38 10 30 16 42 14Z M34 -28 25 -25 35 -30Z M8 15 16 23 12 22 15 27Z"/>
      <path fill={black} d={series(6,i=>`M${19+i*2} ${-37+i*2}l-10 -3 8 4Z M${14+i*2} ${25-i*.8}l4 -6 -3 6Z`).join('')}/>
      {series(5,i=><g key={i} transform={`translate(${1+4.2*i} ${32-.1*i*i}) rotate(${-3*i})`}>
        <path fill={bone} d="M0 0 3 -1 3.6 7 .3 8ZM.3 10 3 9 3 15 1 17Z"/>
      </g>)}
    </g>)}
    <path fill={black} d="M-4 -55 2 -41 -2 -36 2 -32 -1 -23 5 -33 0 -36 5 -42Z"/>
    <path fill={red} d="M0 -34 2 -24 7 -22 2 -21 0 -10 -2 -21 -7 -22 -2 -24Z"/>
  </>
}

function Body({bone, black}) {
  return <>
    <path fill={black} d="M-22 18Q-33 83 0 135Q33 83 22 18Z" stroke={black} strokeWidth="6"/>
    {mirror(<>
      {series(7,i=><path key={i} transform={`translate(0 ${54+i*10}) scale(${1-i*.115} 1)`} fill={bone}
        d="M1 19 15 11 24 -3 19 12 12 14 11 17 4 18 1 23ZM8 12 17 4 11 11Z"/>)}
      <path d="M2 -45 6 -79 11 -61 24 -76 20 -60 41 -69 30 -53 47 -57 40 -42 52 -48 43 -29 57 -33 43 10 0 -31Z" fill={black}/>
      <path d="M4 -55 7 -69 9 -59 19 -68 12 -56ZM19 -55 33 -63 25 -52ZM27 -50 42 -54 37 -48 42 -50 34 -43ZM36 -41 48 -54 42 -40 46 -42 41 -32Z" fill={bone}/>
    </>)}
  </>
}

// For a hand-played pattern, rail accepts one bar of sixteen onsets.
// Train windows read from the left. The same bar cuts the sun clockwise.
function Elevated({rail, black, bone, red}) {
  return <g transform="translate(0 -90)" fill={black}>
    <path d="M-67 3H64V5H-67ZM-54 10H53V12H-54ZM-48 0V-4L-45 -7H-3L-1 -5V1H1V-5L3 -7H43L48 -3V2H-48Z
      M-42 -8H-30V-6H-42ZM-14 -8H-6V-6H-14ZM6 -8H19V-6H6ZM29 -8H39V-6H29Z"/>
    {series(16,i=><rect key={i} x={-44+5.5*i+(i>=8 ? 2 : 0)} y="-5" width="3.4" height="3.6" fill={rail[i]==='1'?bone:red} opacity={rail[i]==='1'?1:.32}/>)}
    <path d={series(14,i=>`M${-56+8*i} 4l4 6 4 -6M${-56+8*i} 1v3`).join('')} stroke={black} fill="none" strokeWidth="1.5"/>
    {mirror(<path d="M26 11H36L29 17V28H26ZM16 11H28V22Z"/>)}
  </g>
}

function Sun({radius, song, tracks, rand, rail, red, black, bone}) {
  if (radius < 1) return null
  const pulse = rail ? [...rail].map(Number) : series(16,i=>tracks.filter(t=>t.steps[i]==='1').length / tracks.length)
  const r = rand('sun')
  return <g fill={red}>
    <circle r={radius}/>
    {rail && <g transform={`scale(${radius/113})`}><Elevated {...{rail,black,bone,red}}/></g>}
    <g stroke={red} fill="none"><circle r={radius+4} strokeWidth="1.2"/><circle r={radius+9} strokeWidth=".55"/></g>
    {series(16,i=><g key={i} transform={`rotate(${22.5*i})`}>
      <path d={series(7,j=>{
        const a=(j-3)*.044, x=round((radius+1)*a)
        const length = round(5+r()*7+pulse[i]*(j===3?10:5))
        return `M${x} ${1-radius}l${round(-a*length)} -${length} ${round(1.3+a*length)} ${length}Z`
      }).join('')}/>
      <path fill={black} d={`M-1 ${-radius}l1 ${round(5+18*pulse[i])} 1 -${round(5+18*pulse[i])}Z`}/>
    </g>)}
    {song.sections?.slice(0,64).map(({bar},i)=><path key={i} transform={`rotate(${round(bar*360/Math.max(1,song.bars || 1))}) translate(0 -${radius+9})`} d="M0 -7 3 0 0 6 -3 0Z"/>)}
  </g>
}

// Pits and scratches are paths, not noise filters. This keeps the grain
// identical across renderers and behind the library's hover controls.
function wearPath(r, amount, size) {
  return series(amount, i=>{
    const x=round(r()*400), y=round(r()*500), w=round((.26+1.7*r()**4)*size)
    const h=round(w*(.6+r()*(i%18===0 ? 12 : 1.4)))
    return `M${x} ${y}l${w} -${h} 0 ${h}Z`
  }).join('')
}

function Caption({name, song, kit, credits, params, bone, red}) {
  const text = (name || song.genre || song.key || '').toUpperCase()
  const credit = params.credit >= .5 ? kit.creditLine(credits) : ''
  const footer = ['128.COMPUTER', song.bpm && song.bpm+' BPM', credit].filter(Boolean).join('  /  ')
  return <>
    {text && <text x="200" y="446" fontSize={Math.min(31,315/Math.max(1,text.length))} fontWeight="bold" fontFamily="Georgia, Times, serif" letterSpacing=".19em" fill={bone}
      textAnchor="middle" textLength={Math.min(305,text.length*28)} lengthAdjust="spacingAndGlyphs">{text}</text>}
    <text x="200" y="476" textAnchor="middle" fontFamily={kit.MONO} letterSpacing=".11em" fill={red} fontWeight="600" fontSize={Math.min(10,450/footer.length)}
      textLength={Math.min(344,footer.length*7)} lengthAdjust="spacingAndGlyphs">{footer}</text>
  </>
}

function Blackthorn(kit, {song, facts, credits, params, ground, ink, rand}) {
  const paper = kit.PAIRS.find(p=>p.id==='paper')
  const black = paper.ink, bone = paper.ground
  // Print the selected accent against the paper pair. Use the brighter
  // colour for the dark swatches and a monochrome print for paper.
  const red = ground === black || ground === kit.PAIRS.find(p=>p.id==='forest')?.ground ? ink : ground
  const pens = {black, bone, red}
  const [title,...other] = String(song.title || 'Untitled').trim().toUpperCase().split(/\s+×\s+/)
  const active = facts.tracks.filter(t=>!t.muted)
  const rail = typeof params.rail === 'string' && /^[01]{16}$/.test(params.rail) ? params.rail : null
  const tracks = series(clamp(active.length,6,16), i => {
    const t = active[i % Math.max(1,active.length)] ?? {id:String(i),steps:'',kind:'',notes:[]}
    return rail && t.kind === 'kick' ? {...t, steps: rail} : t
  })
  const lower = wing(true, tracks, rand), upper = wing(false, tracks, rand)
  const wear = clamp(+params.wear, 0, 1)
  return <>
    <rect width={kit.W} height={kit.H} fill={black}/>
    <g transform="translate(200 257)">
      <Sun radius={clamp(+params.sun,0,140)} song={song} rail={rail} tracks={tracks} rand={rand} {...pens}/>
      {mirror(<g transform={`scale(${clamp(+params.spread,.72,1.04)} 1)`}>
        <Wing cut={lower} {...pens}/>
        <Wing cut={upper} {...pens}/>
        <Eye {...pens}/>
        <Feeler {...pens}/>
      </g>)}
      <Body {...pens}/>
      <Head {...pens}/>
      {other.length > 0 && <path fill={red} d="M-10 137 0 143 10 137 3 146 10 155 0 149 -10 155 -3 146Z"/>}
    </g>
    <Masthead title={title} color={bone} black={black} kit={kit}/>
    <Caption name={other.join(' × ')} {...{song, kit, credits, params, bone, red}}/>
    <path fill={black} d={wearPath(rand('chips'),Math.round(2300*wear),1.15)}/>
    <path fill={bone} opacity=".68" d={wearPath(rand('lint'),Math.round(980*wear),.83)}/>
  </>
}

export default scene({draw: Blackthorn})
