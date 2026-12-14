// SPDX-License-Identifier: AGPL-3.0-or-later
// A two-plate handbill, folded through the middle of the photograph.
import {scene} from '../../lib/scene'
const list = (n, f) => Array.from({length: n}, (_,i) => f(i))
const trace = (n, f) => list(n, f).join('')
const q = n => Math.round(n*10)/10
const clamp = n => Math.min(1, Math.max(0, n || 0))
const box = (x,y,w,h) => `M${q(x)} ${q(y)}h${q(w)}v${q(h)}h${q(-w)}Z`

// Heavy letterpress capitals, 60 × 100. Counters shrink as the ink spreads.
const sort = {
 C:'M59 44H36V24Q36 17 30 17Q24 17 24 24V76Q24 83 30 83Q36 83 36 76V53H59V74C59 92 48 100 30 100C10 100 1 92 1 73V26C1 8 11 0 30 0C49 0 59 9 59 26Z',
 A:'M-1 99L12 1H48L61 99H37L36 83H24L23 99ZM25 66H35L30 21Z',
 R:'M2 99V1H35Q58 1 58 20V34Q58 46 47 49Q58 52 58 64V90L60 99H36L35 91V65Q35 58 29 58H25V99ZM25 18V41H29Q35 41 35 33V24Q35 18 29 18Z',
 B:'M2 99V1H35Q57 1 57 22V32Q57 44 46 48Q59 51 59 66V77Q59 99 36 99ZM25 18V40H29Q35 40 35 34V24Q35 18 29 18ZM25 56V82H29Q36 82 36 75V63Q36 56 29 56Z',
 O:'M1 26C1 7 11 0 30 0C49 0 59 7 59 26V74C59 93 49 100 30 100C11 100 1 93 1 74ZM24 24V76Q24 83 30 83Q36 83 36 76V24Q36 17 30 17Q24 17 24 24Z',
 N:'M2 99V1H26L39 52L37 1H58V99H35L21 47L23 99Z',
 P:'M2 99V1H32Q58 1 58 21V43Q58 64 34 64H25V99ZM25 18V47H29Q35 47 35 40V25Q35 18 29 18Z',
 Y:'M-2 1H22L30 43L38 1H62L42 65V99H18V65Z',
 E:'M3 99V1H57V20H27V39H52V57H27V80H57V99Z',
 M:'M0 99V1H24L30 51L36 1H60V99H43L44 39L36 99H24L16 39L17 99Z',
 I:'M6 99V1H30V99Z'
}
function Type({word, y, w, h, colour, kit, spacing = 3}) {
  const glyphs = [...word]
  if (!glyphs.length || !glyphs.every(c => sort[c] || c === ' ')) {
    const size = Math.min(1.25*h, w/(.66*Math.max(1,glyphs.length)))
    return <text x="200" textAnchor="middle" y={y+.53*h+.35*size} fontFamily={kit.DISPLAY} fontWeight="900"
      fontSize={size} textLength={w} lengthAdjust="spacingAndGlyphs" fill={colour}>{word}</text>
  }
  const widths = glyphs.map(c => (c==='I' ? 36 : c===' ' ? 27 : 60) + spacing)
  const sx = w/(widths.reduce((a,b)=>a+b,0)-spacing)
  let at = 0
  return <g fill={colour} fillRule="evenodd" transform={`translate(${200-w/2} ${y}) scale(${sx} ${h/100})`}>
    {glyphs.map((ch,i) => {
      const x = at
      at += widths[i]
      return ch===' ' ? null : <path key={i} transform={`translate(${x})`} d={sort[ch]}/>
    })}
  </g>
}

// Halftone screen. Keep the flecks in one path per colour.
function screen(shape, phase=0) {
  return trace(49, j => trace(83, i => {
    const x = i*5 - 5 + 2.5*(j%2)
    const y = j*5 + 129 + phase
    const r = q(shape(x,y))
    if (r<.35) return ''
    return `M${x} ${q(y-r)}l${r} ${r} ${-r} ${r} ${-r} ${-r}Z`
  }))
}

// The enamel is cut from paper. The little ink traps along the gum
// follow the curvature of the mouth rather than a row of repeated teeth.
function Scream({black, red, paper, slip}) {
  const lip='M45 212C64 191 89 184 110 164S143 138 174 146C201 158 207 140 240 146S307 186 332 194Q352 196 368 207C340 218 334 265 318 294Q299 332 272 350C237 372 181 374 149 359C105 341 95 304 84 272Q69 230 45 212Z'
  const shade = trace(22,j => trace(63,i=>{
    const x=79+i*4+j%2*2, y=186+j*3.2
    if (y<178 + Math.abs(x-200)*.195) return ''
    const h = y-202+Math.abs(x-200)*.12
    const r = q(Math.max(0,Math.min(2.9,-h*.28, 2.5)))
    return r>.35 ? box(x,y,r,r) : ''
  }))
  return <g transform="translate(-3 -19) rotate(-8 200 250) scale(.991 1.08)">
    <path fill={black} d={lip}/>
    <path transform={`translate(${slip*15-1} ${slip*8})`} fill={paper} d={lip}/>
    <path fill={black} d={lip}/>
    <path fill={red} d="M49 210L110 169Q137 140 165 150L191 157L166 155L171 158L156 157L168 160L146 160L150 162L135 166L141 166L115 181L146 171L127 184Q105 195 74 204L86 197ZM192 157Q220 141 249 155L234 152L244 159L227 155L243 166L223 159L227 164Q207 158 192 157ZM248 156Q275 163 309 186L275 172L284 182L265 173L263 170Z"/>
    <path fill={red} d="M116 207Q138 175 176 177Q210 184 242 178Q271 179 289 214L261 205Q236 222 194 207Q145 221 116 207Z"/>
    <path fill={paper} d="M81 211L93 204L98 216L96 229Q88 226 81 211ZM94 201Q102 196 109 196L114 211Q109 227 103 226L98 221ZM111 194Q120 189 127 189L134 213Q133 221 125 224Q117 221 116 212ZM128 187Q141 182 151 184L160 190L163 213Q154 219 141 218Q136 214 135 210ZM162 188L171 183L192 183Q201 187 202 193L201 218Q199 222 185 220L167 217L165 215ZM206 189Q216 180 238 183L246 187L244 212Q243 219 240 220L212 221Q205 221 204 218ZM248 186Q259 178 273 184L272 202L267 215L246 216ZM276 187L290 190L298 197L288 220L281 223Q274 216 273 210ZM300 195L312 201Q306 222 300 223L294 219L294 213ZM315 203L325 207L320 220L312 224L310 214Z"/>
    <path fill={black} d={shade}/>
    <path fill={black} d="M76 212Q92 184 128 185Q154 173 194 182Q264 165 317 197L332 210L306 202L315 202Q282 189 252 190L266 188L244 189Q232 186 216 190L221 188L199 191L193 190L198 194L189 191L170 189L158 195L158 191L152 192L155 196L142 191L144 196Q127 190 118 199L122 196L113 197L117 202L98 203Z"/>
    <path fill={black} d="M158 187L162 202L164 210L165 202L166 184ZM199 183L202 215L207 182ZM243 185L245 211L251 183ZM271 183L272 214L278 183ZM128 183L132 203L126 189L124 180Z"/>
    <path fill={red} d="M184 222L204 222L222 223L209 224L211 232L207 238L203 235L202 229L202 235L199 228ZM134 235L121 235L113 247L118 264L126 269L122 257L131 238ZM290 234L278 240Q285 249 282 260L291 253L294 242Z"/>
    <path fill={red} d="M113 289Q137 243 198 282Q239 247 285 281Q278 315 240 323L163 322L134 313Z"/>
    <path fill={black} d={trace(11,j=>trace(56,i=>{
      const x=124+i*3+j%2*1.5, y=275+j*3
      const h=y-285+Math.abs(x-198)*.095
      if(h<3) return ''
      return box(x,y,h*.081,h*.077)
    }))}/>
    <path fill={black} d="M116 284Q135 265 162 270L183 278L156 274L169 277L147 277ZM196 281L208 277Q231 260 271 275L238 271L244 273L225 275L231 276L199 284L190 293ZM112 295Q157 315 199 306L243 302L258 297L291 284L273 317L217 343L141 321Z"/>
    <path fill={paper} d="M110 271L124 287L120 297Q114 294 110 271ZM122 291L139 295L143 311Q132 311 122 291ZM142 297L159 303L162 321L149 315ZM161 305L182 309L184 326L167 324ZM185 310L202 311L205 327L187 326ZM205 310L224 308L225 324L210 327ZM226 306L246 302L242 318L228 322ZM250 299L268 293L261 310L247 316ZM272 289L286 282L278 299L267 306ZM290 276L298 261L296 281L287 290Z"/>
    <path fill={black} d="M103 289Q127 314 159 315L170 321L170 319L186 323L183 320Q214 322 231 318L223 321Q260 311 287 289L283 310L244 344L184 345L137 325Z"/>
    <path fill={red} d="M85 256L104 298Q122 324 168 332L156 332L190 339L176 338Q207 350 239 334L232 339L274 319L270 324L301 296L311 286Q302 315 275 338L284 332Q246 365 189 360L153 352L164 354Q109 336 85 256Z"/>
    <path fill={black} d="M117 322L151 343L140 331L159 344L147 329L174 347L168 334L181 347L178 335L188 346L189 338L196 345L200 341L224 342L214 346L234 342L227 348L252 339L243 345L272 330L260 342L289 324L269 346L212 361L176 358Z"/>
    <path fill={paper} d="M133 325L149 332L146 332L161 338L153 338ZM170 339L180 343L183 348ZM193 345L202 347L197 348ZM225 345L246 339L238 344ZM76 205L121 183L114 189ZM150 155L147 158L170 157ZM213 154L227 152L235 156Z"/>
  </g>
}

function Rail({tracks, ink, right}) {
  const bits = tracks.map(t => (t.muted ? '0' : '1') + (t.muted ? '0'.repeat(16) : t.steps || '')).join('') || '1000100010001000'
  return <path fill={ink} d={trace(40, i => {
    const x = right ? 267+i*3.1 : 9+i*3.1
    const j = Math.floor((i+40*Number(right))*bits.length/80)
    return box(x,9,bits[j]==='1'?2.47:1.02,i%8?18:22)
  })}/>
}

function Carbon(kit, {song, facts, credits, params, ink, ground, rand}) {
  const [name,...names] = (String(song.title || '').trim() || 'Untitled').toUpperCase().split(/\s+×\s+/)
  const words=(name || 'UNTITLED').split(/\s+/)
  const artist=names.join(' × ') || song.genre?.toUpperCase() || '128.COMPUTER'
  const at = Math.ceil(words.length/2)
  const top=words.slice(0,at).join(' '), bottom=words.slice(at).join(' ') || artist
  const by=kit.creditLine(credits)
  const tape=(song.subtitle || song.key || '').toUpperCase()
  const black=ink, paper=ground, red=ground==='#ff4a1c' ? '#171417' : '#ee301c'
  const slip=clamp(params.slip), wear=clamp(params.wear)
  const grit=rand('toner'), edge=rand('fold'+facts.tracks.map(t => t.muted ? '-' : t.id).join('/'))
  const tear=(y,dy)=>'M-8 '+y+trace(105,i=>'L'+(i*4-8)+' '+q(y+dy*i/100+2*Math.sin(i*.4)+5*(edge()-.5)))
  const strip=tear(132,-11)+'L408 351'+trace(105,i=>'L'+(408-i*4)+' '+q(355+7*i/100+2*Math.cos(i*.51)+6*(edge()-.5)))+'Z'
  const powder=n=>trace(Math.round(n*wear),()=>{
    const big=grit()**5
    const w=.45+.46*grit()+2*big
    return box(Math.floor(grit()*401),Math.floor(grit()*500),w,.26+.5*big)
  })
  const screenDots=screen((x,y)=>Math.min(3.6, Math.max(0,(Math.hypot(x-202,(y-242)*1.41)-154)*.06)+.44*grit(), (y-130+x*.03)*.16, (362-x*.024-y)*.16))
  return <>
    <Rail tracks={facts.tracks} ink={black} right={false}/>
    <Rail tracks={facts.tracks} ink={black} right={true}/>
    <Type y={6} w={122} h={26} word={artist} colour={red} kit={kit}/>
    <Type y={37} w={386} h={96} word={top} colour={black} kit={kit}/>
    <Type y={362} w={384} h={104} word={bottom} colour={black} kit={kit}/>
    <path transform="translate(0 -4)" d={strip} fill={paper}/>
    <path transform="translate(0 5)" d={strip} fill={paper}/>
    <path d={strip} fill={red}/>
    <path d={screenDots} fill={black}/>
    <Scream black={black} paper={paper} red={red} slip={slip}/>
    <path fill={paper} d={trace(39,i=>box(-5+grit()*408,132+grit()*220,5+grit()**2*69,.15+grit()*.55))}/>
    <path fill={black} d={trace(27,i=>box(-15+grit()*408,123+grit()*220,5+grit()**3*94,.26+grit()*.72))}/>
    <path fill={paper} opacity=".38" d={(song.sections || []).slice(0,36).map(s=>box(401*s.bar/(song.bars || 1),60+grit()*210,.4+grit()*.44,30+grit()*170)).join('')}/>
    {tape && <g transform="translate(285 341) rotate(-8)">
      <path fill={black} d="M-103 -17L95 -16L100 -12L95 -7L99 -3L95 0L99 4L95 8L98 14L-104 17L-101 11L-105 7L-102 5L-104 -3L-101 -11Z"/>
      <text x="-3" y="7" fill={paper} textAnchor="middle" fontFamily={kit.MONO} fontWeight="900"
       fontSize={Math.min(21,257/tape.length)} textLength={Math.min(179,tape.length*16)} lengthAdjust="spacingAndGlyphs" letterSpacing=".045em">{tape}</text>
    </g>}
    <path fill={black} d="M9 470H391V473H9Z"/>
    <g fontFamily={kit.MONO} fontSize={10.7} fontWeight="700" fill={black}>
      <text x="9" y="489">128.COMPUTER</text>
      <text x="191" y="489" textAnchor="middle" fontSize={Math.min(10.7,224/Math.max(1,by.length))}>{by}</text>
      <text x="391" y="489" textAnchor="end">{song.bpm} BPM / {song.bars} BARS</text>
    </g>
    <path fill={paper} opacity={wear} d={trace(88,()=>box(grit()*413-18,grit()*480+7,1+grit()**3*44,.26+grit()*.41))}/>
    <path fill={black} d={powder(1130)}/>
    <path fill={paper} d={powder(1880)}/>
  </>
}

export default scene({draw: Carbon})
