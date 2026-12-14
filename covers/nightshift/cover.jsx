// SPDX-License-Identifier: AGPL-3.0-or-later
// Nightshift. Two inks, printed in layers from the skyline to the wet road.
import {scene} from '../../lib/scene'
const series = (n, f) => Array.from({length:n}, (_,i)=>f(i))
const path = (n, f) => series(n, f).join('')
const q = x => +x.toFixed(1)
const unit = n => Math.min(1, Math.max(0, Number(n) || 0))
const rect = (x,y,w,h) => `M${q(x)} ${q(y)}h${q(w)}v${q(h)}h-${q(w)}Z`

// Condensed wood type cut for this print, on a 40 × 80 block.
const blocks = {
  L:'M0 0H17V65H36V80H0Z',
  A:'M0 80 9 0H35L44 80H26L25 65H18L17 80ZM19 50H25L22 13Z',
  S:'M40 28H24V17Q24 11 20 11Q16 11 16 17Q16 24 23 29C39 41 41 45 41 60Q41 81 20 81Q0 81 0 63V51H17V64Q17 69 21 69Q25 69 25 63C25 54 24 54 12 44Q0 35 0 20Q0 -1 20 -1Q40 -1 40 17Z',
  T:'M0 0H40V15H29V80H11V15H0Z',
  F:'M0 0H36V15H17V32H33V46H17V80H0Z',
  R:'M0 0H23Q41 0 41 17V25Q41 38 31 40Q41 42 41 52V70L42 80H25L24 71V54Q24 47 17 47V80H0ZM17 34Q24 34 24 28V19Q24 13 17 13Z',
  E:'M0 0H36V15H17V31H34V45H17V65H36V80H0Z',
}

function Headline({title, ink, kit}) {
  const chars = [...title]
  if (!chars.length || chars.some(c => c !== ' ' && !blocks[c])) {
    const {rows} = kit.fitTitle(title,{maxSize:100,lines:2})
    return rows.map((line,i)=><text key={i} x="200" y={rows.length===2 ? 81+i*46 : 124} textAnchor="middle"
      fontFamily={kit.DISPLAY} fontWeight="900" fontSize={Math.min(rows.length===2 ? 57 : 100,422/Math.max(1,line.length))}
      letterSpacing="-.035em" textLength={Math.min(358,line.length*52)} lengthAdjust="spacingAndGlyphs" fill={ink}>{line}</text>)
  }
  const advance = chars.map(c=>({' ':12,L:39,F:39,A:46,E:38,R:45,S:44,T:43}[c]))
  const width = advance.reduce((s,n)=>s+n,0)
  const sx = Math.min(1.35,352/width)
  let x = -width/2
  return <g transform={`translate(205 45) skewX(-6) scale(${sx} 1)`} fill={ink} fillRule="evenodd">
    {chars.map((c,i)=>{
      const at = x
      x += advance[i]
      return c===' ' ? null : <path key={i} d={blocks[c]} transform={`translate(${at} 0)`}/>
    })}
  </g>
}

function Billing({song, credits, ink, ground, kit}) {
  const [title,...names] = (String(song.title || '').trim() || 'Untitled').toUpperCase().split(/\s+×\s+/)
  const name = names.join(' × ') || song.genre || '128.COMPUTER'
  const label = String(song.subtitle || song.key || '128.COMPUTER').toUpperCase()
  const by = kit.creditLine(credits)
  const foot = ['128.COMPUTER', song.bpm && song.bpm + ' BPM', by].filter(Boolean).join('    /    ')
  const width = Math.min(246, name.length*20)
  return <>
    <text x="201" y="33" fontFamily={kit.DISPLAY} fontWeight="800" fontSize={Math.min(23,282/name.length)}
      textLength={width} lengthAdjust="spacingAndGlyphs" textAnchor="middle" fill={ink} letterSpacing=".29em">{name.toUpperCase()}</text>
    <path fill={ink} d={`M21 22H${184-width/2}l-3 6H21ZM379 28H${216+width/2}l3 -6H379Z`}/>
    <Headline title={title} ink={ink} kit={kit}/>
    <text x="203" y="454" fontFamily="Georgia, Times, serif" fontSize={Math.min(42,336/label.length)} fontWeight="bold" letterSpacing=".17em"
      textAnchor="middle" fill={ground} textLength={Math.min(327,label.length*39)} lengthAdjust="spacingAndGlyphs">{label}</text>
    <text x="200" y="478" fontFamily={kit.MONO} fontSize={Math.min(10,448/foot.length)} letterSpacing=".09em" fontWeight="600"
      textAnchor="middle" fill={ground} textLength={Math.min(342,foot.length*7.1)} lengthAdjust="spacingAndGlyphs">{foot}</text>
  </>
}

// One block per track. The first four rows of windows read its onsets.
// Lower floors echo the same pattern, shifted by one step on each repeat.
function Skyline({ink, ground, rand, tracks}) {
  const r = rand('horizon')
  const sky = path(62, i=>rect(i*6.6,194+r()*59,5+8*r(),96))
  const count = Math.max(tracks.length,13), w = 403/count
  const city = series(count,i=>{
    const t = tracks[i%tracks.length]
    const x = i*w
    const random = rand('flats'+t.id+i)
    const steps = t.steps?.includes('1') ? t.steps : path(16,()=>random()>.58?'1':'0')
    const y = q(207 + random()*38 - Math.max(0,x-239)*.33 - Math.min(t.notes?.length || 0,10))
    const side = w*.7, rows = Math.floor((272-y)/4)
    const windows = path(rows*4,k=>{
      const j = Math.floor(k/4), col=k%4
      return steps[(k+Math.floor(k/16))%16]==='1' && (k<16||random()>.35) ?
        rect(x+2+col*side/4,y+3+j*4,side*.12,1.85) : ''
    })
    return <g key={i}>
      <path fill={ink} d={`M${q(x)} 285V${y}h${q(side)}l${q(w-side+2)} 4V285Z`+rect(x+3,y-4,side*.48,6)+rect(x+6,y-11,1,9)}/>
      <path d={windows} fill={ground}/>
      <path d={rect(x+side,y+2,1,58)} fill={ground} opacity=".7"/>
    </g>
  })
  return <>
    <path fill={ink} opacity=".64" d={path(60,i=>{
      const x = r()*320, y=138+r()*71
      return `M${q(x)} ${q(y)}l${q(3+64*r())} ${q(-2*r())} -9 1Z`
    })}/>
    <path d={sky} fill={ink} opacity=".24"/>
    <path fill={ink} d="M246 276V206H249V199H252V184H256V170H259V165H262L263 137L264 165H267V170H270V184H274V199H277V206H281V276Z"/>
    <path fill={ground} d="M255 192H271V194H255ZM258 174H268V176H258ZM260 169H266V171H260ZM258 180H268V181H258Z"/>
    <path fill={ground} d={path(6,i=>rect(252+i*3.7,198,1.25,44))}/>
    {city}
    <path fill={ink} d="M0 268H400V306H0ZM352 191V151L344 148L366 137L388 148L380 151V191Z"/>
    <path fill={ground} d="M352 150H380V151H352ZM355 154V181L358 172V154M361 153V175H362V153ZM352 171H380V173H352ZM355 174L365 184L377 174Z"/>
  </>
}

function Bridge({ink, ground}) {
  // Cantilever bridge, seen from the approach road.
  return <g fill={ink}>
    <path d="M0 145L91 197L182 243L208 255L208 262L133 236L70 225L0 204Z"/>
    <path fill={ground} d="M0 151L85 197L64 216L0 198ZM95 204L183 247L126 229L89 220Z"/>
    <path d="M0 167L28 202L64 182L78 180L95 222L134 218L159 239L142 237L132 222L92 227L72 190L26 210L0 184Z"/>
    <path stroke={ink} strokeWidth="3" fill="none" d="M0 185L22 160L45 208L64 181M91 207L114 225L116 213L129 228L140 224"/>
    <path d="M0 127L62 185L80 136L88 136L88 180L105 197L156 232L198 251L158 237L100 201L85 191L74 194L61 191L0 135Z"/>
    <path d="M0 268V222L65 177L71 171V223L111 281H94L79 254L47 274H30L75 246L62 229L22 255L16 277H0ZM81 134H86L88 142H91L99 285H82L84 195L79 154ZM38 148H46L47 159H50L54 267H38L42 185L37 176Z"/>
    <path fill="none" stroke={ink} strokeWidth="3" d="M0 166L42 154L83 142L141 216L183 243M47 186L83 145L45 156L87 182ZM88 150L99 166L107 202L118 189L129 217L139 215L153 232"/>
    <path d="M34 154H51V160H34ZM76 138H91V145H76ZM34 167H52V174H34ZM78 150H92V155H78ZM138 206H143V274H137ZM136 211H145V216H136Z"/>
    <path d="M0 207L36 220L126 241L208 264L208 266L0 215ZM0 238L184 272H170L0 247Z"/>
    <path fill={ground} d="M84 155L89 161L86 167ZM86 169L89 175L86 181ZM87 189L89 191L92 221L90 219ZM88 227L94 251L90 245ZM42 176V220L45 188ZM44 224L50 230L43 232ZM42 236L47 245L43 250Z"/>
    <path d={path(22,i=>`M${i*8} ${q(209+2.08*i)}v${q(27-i*1.12)}h${q(2.5-i*.08)}Z`)}/>
  </g>
}

// The plate reads the tempo and length of the cut.
function Cab({song, ink, ground, kit}) {
  const checkers = path(31,i=>rect(119+i*5.17,291.3+(i%2)*4.1,5.18,4.2))
  return <g transform="rotate(-3 200 306)">
    <path fill={ink} d="M94 327L101 295L113 289L126 279L147 248Q151 243 166 243H245Q251 243 254 249L273 282L291 291L296 317L291 345L278 347L275 362Q272 365 256 363L253 348L140 351L136 366H110L108 346L100 340Z" stroke={ink} strokeWidth="4"/>
    <path fill={ground} d="M104 297L119 290L143 256Q148 248 156 247L237 246Q248 246 251 250L270 282L284 290L290 310L288 329L281 339L233 346L129 345L103 337Z"/>
    <path fill={ink} d="M130 281L149 254Q152 250 159 250L236 249Q244 249 246 254L261 280Z"/>
    <path fill={ground} d="M143 272L152 257Q155 253 160 253L195 252L158 256ZM250 269L242 253L210 252L237 269Z"/>
    <path fill={ground} d="M142 269L124 287L115 281L115 274Q109 269 96 274L95 280L111 281L117 289L127 287ZM266 276L274 283L281 274L294 274L297 280L282 281L277 289L267 283Z"/>
    <path fill={ink} d="M99 275H112V278H98ZM282 275H294V279H281Z"/>
    <path fill={ink} d="M162 246L164 234L170 230H221L229 234L232 246Z" stroke={ink} strokeWidth="3"/>
    <path fill={ground} d="M165 244L168 233H225L228 244Z"/>
    <text fill={ink} x="197" y="242" fontSize="10" fontFamily={kit.DISPLAY} fontWeight="900" textAnchor="middle" letterSpacing=".12em">TAXI</text>
    <path fill={ink} d="M117 290L138 284L200 282L264 284L288 289L270 289L264 287H147L134 289ZM112 301H287L282 324L271 327L135 328L111 323ZM104 326L143 332L247 331L286 326L279 337L258 341L126 340L106 335Z"/>
    <path d={checkers} fill={ink}/>
    <path fill={ground} d="M123 305H157L159 317L123 316ZM238 305H274L271 317L237 318ZM166 307H230V310H166ZM177 312H218V331H177Z"/>
    <path fill={ink} d="M180 315H215V328H180ZM139 303H141V319H139ZM256 303H258V319H256ZM122 310H158V311H122ZM237 310H275V311H237ZM116 305H120V319H116Z"/>
    <text x="198" y="324" fontSize="8.4" textLength="30" lengthAdjust="spacingAndGlyphs" letterSpacing="0" fontFamily={kit.MONO} fontWeight="800" textAnchor="middle" fill={ground}>{String(song.bpm || 0).slice(0,3)}-{String(song.bars || 0).slice(0,3)}</text>
    <path fill={ground} d="M105 329L144 334H246L276 331L250 336L157 337ZM115 348L130 349L115 353ZM269 347L264 357L271 352Z"/>
    <path stroke={ink} strokeWidth="1.5" d="M253 284L270 218"/>
    <path fill={ground} d="M150 278L159 258L213 253L234 257L245 272L211 276Z" opacity=".48"/>
    <path fill={ink} d="M140 280L147 274L161 271Q164 268 162 266Q157 257 167 256Q176 256 175 264L176 267L174 268L173 271L187 276L230 278L226 271L224 263Q230 259 236 262L239 273L249 276L250 281Z
      M192 257L196 250H199L196 257L203 257V260H187V257Z"/>
    <path stroke={ground} strokeWidth=".55" d="M155 269L243 267M155 273L237 272M155 277L237 276" opacity=".45"/>
    <path fill={ground} d="M112 350L118 359L116 352L122 354L119 348L114 345ZM280 312L285 307V300L280 305ZM104 314V305L109 308ZM137 310L138 295L141 310L175 311L141 313L139 328L137 312L101 311ZM259 309L260 292L262 309L300 311L262 312L261 323L258 312L219 311Z"/>
    <path fill={ground} d={path(8,i=>rect(107+i*2.2,344+i*.2,.65,12-i*.6))+path(8,i=>rect(263+i*1.9,341-i*.3,.6,13-i*.7))} opacity=".42"/>
  </g>
}

function Street({ink, ground, rand, song}) {
  const r = rand('wet asphalt')
  const flakes = path(390,i=>{
    const y = 339+70*r()
    const x = (i%2 ? 141 : 254)+(i%2 ? -.12:.05)*(y-284)+(r()+r()-1)*(y-250)*.33
    return rect(x,y,2+9*r(),.3+r()*1.55)
  })
  const ripples = path(480,()=>rect(400*r(),280+130*r(),1+r()**4*27,.3+r()*.89))
  const texture = path(340,()=>rect(400*r(),276+140*r(),1+r()**2*36,.3+r()*2.4))
  return <>
    <path fill={ink} d="M-20 272H420V520H-20Z"/>
    <g fill={ground}>
      <path d="M0 313L140 287L0 303ZM0 335L76 309L0 345ZM0 367L151 285L0 388ZM400 327L271 287L400 338ZM400 311L293 288L400 308Z"/>
      <path d="M30 405L94 343L101 342L50 399ZM400 378L324 333L338 336L400 365ZM119 399L143 331L150 343L126 403ZM247 338L261 395L252 396L238 337Z"/>
      <path d={ripples} opacity=".46"/>
      <path d={flakes}/>
      <path d="M0 280L192 269L188 285L0 293ZM400 276L240 273L215 289L400 286Z"/>
    </g>
    <path d={texture} fill={ink}/>
    <path d="M52 357L158 341L310 343L367 352L257 358L202 352L162 361Z" fill={ink}/>
    <path fill={ground} d={path(46,i=>{
      const t = r()
      return rect(146+t*105,350+8*r()-t*7,3+19*r(),.42+r()*1.22)
    })} opacity=".37"/>
    <path fill={ground} d={path(Math.min(24,song.sections?.length || 0), i=>{
      const p = unit(song.sections[i].bar/Math.max(1,song.bars || 1))
      return rect(20+p*348,393+12*r(),3+7*r(),1)
    })}/>
  </>
}

function Floodlights({ground, ink}) {
  return <>
    {[[26,213,1],[50,236,.66],[73,252,.49],[345,185,1.44],[331,231,.81],[316,252,.65]].map(([x,y,k],i)=>
      <g key={i} transform={`translate(${x} ${y}) scale(${i<3?1:-1} ${k})`}>
        <path fill={ink} d="M-3 88L-1 9Q1 -4 32 -3L40 1Q4 -2 3 12V88Z"/>
        <ellipse cx="30" cy="2" rx="9" ry="3" fill={ground}/>
        <path fill={ground} d="M29 -12L32 2L59 3L32 4L29 26L28 4L-4 3L28 1Z"/>
      </g>)}
    <path fill={ground} d="M32 267L34 249L36 267L61 268L36 270L33 285L31 270L7 268ZM347 282L350 258L352 282L386 285L352 287L350 310L349 286L319 285Z"/>
  </>
}

function Weather({rand, params, ink, ground}) {
  const r = rand('rain'), dust = rand('dust')
  const wear = unit(params.wear), rain = unit(params.rain)
  const streaks = path(Math.round(340*rain),()=>{
    const n = 3 + 29*r()**2
    return `M${q(400*r())} ${q(122+r()*232)}l${q(-n*.4)} ${q(n)}h-1Z`
  })
  function grain(n) {
    return path(Math.round(n*wear), i=>{
      const flake = i%56===0 ? 'l1 -6v6Z' : dust()<.2 ? 'l1 -2 1 1Z' : 'l1 -1v1Z'
      return `M${Math.floor(dust()*400)} ${Math.floor(dust()*500)}${flake}`
    })
  }
  return <>
    <path fill={ink} d={streaks} opacity=".44"/>
    <path fill={ground} d={streaks} opacity=".43"/>
    <path fill={ink} d={grain(1620)} opacity=".78"/>
    <path fill={ground} d={grain(2160)} opacity=".74"/>
  </>
}

function Nightshift(kit, {song, credits, facts, params, ink, ground, rand}) {
  const active = facts.tracks.filter(t=>!t.muted).slice(0,19)
  const tracks = active.length ? active : [{id:'rain'}]
  const pens = {ink,ground}
  return <>
    <g transform="rotate(-2 200 290)">
      <Skyline tracks={tracks} rand={rand} {...pens}/>
      <Bridge {...pens}/>
      <Street song={song} rand={rand} {...pens}/>
      <Floodlights {...pens}/>
      <Cab song={song} kit={kit} {...pens}/>
    </g>
    <Billing {...{song,credits,kit,ink,ground}}/>
    <Weather {...{rand,params,ink,ground}}/>
    <rect x="4" y="4" width="392" height="492" stroke={ground} strokeWidth="10" fill="none"/>
    <rect x="8" y="8" width="384" height="484" stroke={ink} strokeWidth="2" fill="none"/>
  </>
}

export default scene({draw: Nightshift})
