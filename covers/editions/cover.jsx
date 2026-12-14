// SPDX-License-Identifier: AGPL-3.0-or-later
// Editions • original screen prints on the studio's 400 × 500 jacket.
// Draw lettering as outlines so posters and small SVGs need no font files.
import {scene} from '../../lib/scene'
const paper = '#fff3d5', black = '#11121a'
const repeat = (n, f) => Array.from({length:n}, (_, i) => f(i))
const lines = (n, f) => repeat(n, f).join('')
const q = n => Math.round(10*n)/10
const field = fill => <rect width="400" height="500" fill={fill}/>
const letters = {
  A:'M0 20L5 0H11L16 20H11L10 16H6L5 20ZM6.6 12H9.4L8 5Z',
  B:'M1 0H9C16 0 16 8 12 9.5C17 11 16 20 9 20H1ZM6 4V8H8Q11 8 10 5Q10 4 8 4ZM6 12V16H8Q11 16 10 13Q10 12 8 12Z',
  C:'M15 8H10V6Q10 4 8 4T6 6V14Q6 16 8 16T10 14V12H15V14Q15 20 8 20T1 14V6Q1 0 8 0T15 6Z',
  D:'M1 0H8Q15 0 15 7V13Q15 20 8 20H1ZM6 4V16H7Q10 16 10 13V7Q10 4 7 4Z',
  E:'M1 0H14V4H6V8H13V12H6V16H14V20H1Z',
  F:'M1 0H14V4H6V8H13V12H6V20H1Z',
  G:'M15 7H10Q10 4 8 4T6 6V14Q6 16 8 16T10 13H8V9H15V20H12L11.5 18Q10 20 7 20Q1 20 1 14V6Q1 0 8 0T15 7Z',
  H:'M1 0H6V8H10V0H15V20H10V12H6V20H1Z',
  I:'M1 0H6V20H1Z', J:'M10 0H15V14Q15 20 8 20T1 14V11H6V14Q6 16 8 16T10 14Z',
  K:'M1 0H6V8L10 0H16L10 9L16 20H10L7 13L6 15V20H1Z',
  L:'M1 0H6V16H14V20H1Z',
  M:'M1 0H8L10 10L12 0H19V20H14V8L12 20H8L6 8V20H1Z',
  N:'M1 0H6L10.5 10V0H15V20H10L5.5 10V20H1Z',
  O:'M1 7Q1 0 8 0T15 7V13Q15 20 8 20T1 13ZM6 6V14Q6 16 8 16T10 14V6Q10 4 8 4T6 6Z',
  P:'M1 0H9Q15 0 15 7T9 14H6V20H1ZM6 4V10H8Q10 10 10 7T8 4Z',
  R:'M1 0H9Q15 0 15 6Q15 10 12 12L16 20H10L7 13H6V20H1ZM6 4V9H8Q10 9 10 6.5T8 4Z',
  S:'M15 6H10Q10 3.7 8 3.7C5 3.7 5 6 8 7L11 8C18 10 17 20 8 20Q1 20 1 13H6Q6 16 8 16C11 16 11 13 8 12L5 11C-2 9 0 0 8 0Q15 0 15 6Z',
  T:'M0 0H16V4H10.5V20H5.5V4H0Z', U:'M1 0H6V14Q6 16 8 16T10 14V0H15V14Q15 20 8 20T1 14Z',
  V:'M0 0H5.5L8 14L10.5 0H16L11 20H5Z',
  W:'M0 0H5L6.5 12L8.5 0H13.5L15.5 12L17 0H22L18 20H13L11 9L9 20H4Z',
  Y:'M0 0H5.5L8 8L10.5 0H16L10.5 13V20H5.5V13Z',
}
letters['Ë'] = letters.E+'M2 -5H6V-1H2ZM9 -5H13V-1H9Z'

function Title({song, y, w=354, h=56, x=200, fill=paper, gap=0, skew=0}) {
  const [title, sub] = String(song.title || 'Untitled').toUpperCase().split(/ (?=\(|— )/)
  const chars = [...title]
  const advance = c => ({' ':7,I:7,M:20,W:22,L:15,F:15,E:15}[c] || 16) + gap
  const width = chars.reduce((a,c) => a+advance(c), -gap)
  let left = 0
  return <g fill={fill} transform={`translate(${x} ${y})`}>
    {chars.every(c => c===' ' || letters[c]) ?
      <g transform={`skewX(${skew}) scale(${w/width} ${h/20}) translate(${-width/2} 0)`} fillRule="evenodd">
        {chars.map((c,i) => {
          const at = left
          left += advance(c)
          return c===' ' ? null : <path key={i} d={letters[c]} transform={`translate(${at} 0)`}/>
        })}
      </g> :
      <text y={h*.9} textAnchor="middle" fontFamily="sans-serif" fontSize={Math.min(h, w/title.length*1.25)} fontWeight="900">{title}</text>}
    {sub && <text y={h+20} textAnchor="middle" fontFamily="monospace" fontWeight="bold" fontSize="11" letterSpacing="3">{sub.replace(/^— /,'')}</text>}
  </g>
}

function Bird({song, r}) {
  return <>
    {field('#ff3b14')}
    <circle cx="201" cy="253" r="150" fill="#ffda40"/>
    <path stroke={paper} strokeWidth="1.5" d={lines(52,()=>`M${q(r()*360-100)} ${q(r()*340+95)}l${q(35+r()*94)} -25`)}/>
    <g fill={black} transform="translate(6 -7) rotate(-13 190 240)">
      <path d="M193 272Q85 248 4 105L62 146L30 108L100 148L55 105L130 150L89 110L173 158L142 122Q242 170 255 244L226 279Z"/>
      <path d="M174 274Q141 328 40 381L94 369L54 395L127 376L98 399Q228 376 252 276Z"/>
      <path d="M-62 246L94 250Q189 220 246 241Q281 240 309 223Q346 217 354 243L318 264Q279 312 110 277L-46 307L25 271Z"/>
      <path fill={paper} d="M351 237L401 247L348 252ZM100 260L258 250L182 262L228 264L117 269ZM127 167L197 210L170 172L225 233Z"/>
      <circle cx="332" cy="236" r="7" fill="#ffaf00"/><circle cx="334" cy="236" r="3.5"/>
      <path d="M-30 218H194V224H-30ZM-10 233H166V238H-10ZM-10 322H140V325H-10Z"/>
    </g>
    <Title song={song} y={21} x={206} h={72} skew={-10} fill={black}/>
    <path fill={black} d={lines(45,i=>`M${20+i*8} 456h${q(r()*7)}v22h-2Z`)}/>
  </>
}

function Western({song, r}) {
  return <>
    {field('#df5427')}
    <circle fill="#ffdf97" cx="200" cy="269" r="167"/>
    <path fill="#c03921" d="M0 150L40 158L56 217L63 213L70 180L87 180L98 248L116 253L122 276L176 298L244 287L281 266L286 237L297 234L304 181L319 179L324 151L356 151L366 211L410 189V500H0Z"/>
    <path fill="#82221d" d="M0 212L58 268L97 278L112 299L198 324L244 307L344 280L367 228L400 212V500H0Z"/>
    <path fill="#fa9446" d="M0 365Q127 307 235 328T400 352V500H0Z"/>
    <g fill="#271621">
      <path d="M0 390Q165 302 275 331L400 363V500H0Z"/>
      <path d="M142 294Q160 262 182 273L210 272L226 245L244 239L246 233L249 241L262 257L258 263L242 258L231 290L226 300L232 329H225L217 302L214 328H208L208 301L182 297L168 313L171 331H164L159 311L166 288L160 286L141 315L131 316Z"/>
      <path d="M177 270L189 248L193 221L202 213L205 201H220L214 217L209 221L210 241L228 248L225 252L205 248L209 269L192 293Z"/>
      <path d="M187 207L202 201L204 190L219 190L221 201L231 202Q222 210 187 207Z"/>
      <path fill="none" stroke="#271621" strokeWidth="1.6" d="M202 245Q248 273 253 255M195 229L157 176"/>
      <path fill="#ce552b" d={lines(110,()=>`M${q(r()*400)} ${q(369+r()*131)}h${q(1+r()*34)}l-11 1Z`)}/>
    </g>
    <Title song={song} y={25} h={62} gap={.5}/>
    <path fill={paper} d="M24 94H376V97H24ZM24 18H376V20H24Z"/>
  </>
}

function Paradise({song}) {
  const dark='#08323d'
  return <>
    {field('#fc88ab')}
    <circle fill="#ffc55d" cx="266" cy="204" r="84"/>
    <path fill="#fbede2" d="M128 291V188A84 84 0 0 1 296 188V291Z"/>
    <path fill={dark} d="M148 291V189A67 67 0 0 1 282 189V291Z"/>
    <path fill="#008489" d="M165 282V190A60 60 0 0 1 249 128A67 67 0 0 1 282 189V290Z"/>
    <circle fill="#ff6643" cx="222" cy="215" r="42"/>
    <path fill="#ffced3" d="M165 227L282 218V292H165Z"/>
    <path fill="#06baba" d="M0 282H400V500H0Z"/>
    <path stroke={dark} strokeWidth="1.6" d={lines(17,i=>`M${125+i*10} 282L${-790+i*124} 510`)+lines(10,i=>`M0 ${q(282+i*i*2.65)}h400`)}/>
    <path fill={dark} d="M166 282H281L359 500H42Z"/>
    <path fill="#fdeac9" d={lines(11,i=>`M${166-i*i*1.14} ${282+i*i*2}h${115+i*i*1.85}v${2+i*2}h-${115+i*i*1.85}Z`)}/>
    <path fill={dark} d="M0 391Q98 195 75 165Q85 263 0 485Z"/>
    <g transform="translate(74 169)" fill={dark}>
      {[-165,-126,-79,-34,4,37,73,120,163].map(a=><path key={a} transform={`rotate(${a})`} d="M-4 0Q35 -42 104 14L70 1L76 11L53 -2L61 8L39 -3L46 5L22 -2Z"/>)}
    </g>
    <Title song={song} y={22} h={46} fill={dark}/>
  </>
}

function Always({song}) {
  // One continuous thread comes loose at the lower edge.
  const thread = 'M-20 162C95 -80 379 38 308 198C250 326 24 222 78 107C129 0 303 151 262 232C209 338 21 362 49 197C73 61 425 109 351 295C324 362 226 372 171 319Q75 227 188 165C280 117 315 268 206 339Q111 402 6 337'
  return <>
    {field('#ffc6d4')}
    <g transform="translate(0 8)" fill="none">
      <path d={thread} stroke="#550c49" strokeWidth="36"/>
      <path d={thread} stroke="#ee1746" strokeWidth="31"/>
      {repeat(12,i=><path key={i} transform={`translate(${q(i*1.6-9)} ${q(i-5)})`} d={thread} stroke={i%3?'#ff8173':'#a30948'} strokeWidth=".9"/>)}
      <path stroke="#550c49" strokeWidth="36" strokeLinecap="round" d="M191 164C280 117 315 268 206 339"/>
      <path stroke="#ff4e58" strokeWidth="31" strokeLinecap="round" d="M191 164C280 117 315 268 206 339"/>
      <path stroke="#fff1d0" strokeWidth="3" d="M191 155C292 104 330 271 211 348"/>
    </g>
    <Title song={song} y={396} h={59} fill="#550c49" gap={1}/>
  </>
}

function Grace({song}) {
  const lead='#211528'
  const glass=['#ff6e2e','#94194d','#fdbe28','#c63a28','#fa8973','#692568']
  return <>
    {field(lead)}
    <g transform="translate(200 224)" stroke={lead} strokeWidth="4">
      {repeat(32,i=><g key={i} transform={`rotate(${i*11.25})`}>
        <path d="M0 0L-28 -280H28Z" fill={glass[i%6]}/>
        <path d="M-18 -180L0 -137L18 -180L0 -227Z" fill={glass[(i+3)%6]}/>
        <path d="M0 -180L11 -120L0 -73L-11 -120Z" fill={i%2?'#ffe099':'#f4541d'}/>
      </g>)}
      <circle r="130" fill="none" strokeWidth="7"/>
      <circle r="111" fill="#ed4320" strokeWidth="5"/>
      <circle r="93" fill="#ffbe21"/>
      <path fill={paper} d="M-33 28Q-117 8 -126 -69L-72 -28Q-105 -73 -86 -123L-18 -44Q-28 -111 13 -147Q11 -86 50 -32Q65 -57 87 -43L118 -24L86 -22C63 31 11 54 -29 55L-61 113L-76 85L-118 77Z"/>
      <path fill="none" d="M-33 28L-72 -28L-9 9L-18 -44L24 -7L13 -65M-61 73L-9 29Q21 36 50 -32"/>
      <circle cx="73" cy="-32" r="3"/>
    </g>
    <path fill={lead} fillRule="evenodd" d="M0 0H400V500H0ZM18 394V195A182 182 0 0 1 382 195V394Z"/>
    <Title song={song} y={418} h={57} fill="#ffcc5a" gap={1}/>
  </>
}

function Hours({song,r}) {
  return <>
    {field('#191336')}
    <path d={lines(160,()=>`M${q(r()*400)} ${q(r()*275)}h1.4`)} stroke="#cfe0ff"/>
    <circle cx="139" cy="206" r="100" fill="#ff644a"/>
    <circle cx="261" cy="206" r="100" fill="#8273fe"/>
    <path d="M200 126.76A100 100 0 0 1 200 285.24A100 100 0 0 1 200 126.76Z" fill="#ffdab2"/>
    <path d="M0 269H400V500H0Z" fill="#1a1552"/>
    {['#ff6645','#998fff','#ffdbbc'].map((c,j)=>
      <path key={c} fill={c} d={lines(160,()=>{
        const t = r(), x = [138,262,199][j]+(r()-.5)*([140,140,40][j]+t*60)
        return `M${q(x)} ${q(269+t*230)}h${q(r()*34+1)}l-18 ${q(1+3*r())}Z`
      })}/>)}
    <path d="M0 317L130 321L161 329L0 353ZM400 338L263 351L232 364L400 380Z" fill="#0c0b21"/>
    {[130,272].map((x,i)=><g key={x} transform={`translate(${x} ${i?352:323}) scale(${i?-1:1} 1)`} fill="#0c0b21">
      <circle cy="-39" r="4.7"/>
      <path d="M-5 1L-4 -16Q-12 -34 0 -36Q7 -36 7 -17L4 -16L6 1H2L0 -14L-2 1Z"/>
    </g>)}
    <Title song={song} y={34} h={37} gap={4}/>
  </>
}

function Real({song,r}) {
  const green='#bef63f'
  return <>
    {field('#101412')}
    <g transform="translate(200 206) rotate(17)">
      <circle r="157" fill="#354227"/>
      <path stroke={green} d={lines(100,i=>{
        const y=i*3.12-155, x=q(Math.sqrt(157**2-y*y))
        return `M${-x} ${q(y)}H${x}`
      })}/>
      <path fill="#0e1513" stroke={green} strokeWidth="2" d="M-174 0Q0 -204 174 0Q0 204 -174 0Z"/>
      <circle r="95" fill={green}/>
      <path stroke="#141f10" strokeWidth="1.7" d={lines(210,i=>{
        const a=i*.03, d=45+40*r()
        return `M${q(95*Math.cos(a))} ${q(95*Math.sin(a))}L${q(d*Math.cos(a))} ${q(d*Math.sin(a))}`
      })}/>
      <circle r="51" fill={black}/>
      <circle cx="-22" cy="-29" r="13" fill={paper}/>
      <path fill={paper} d="M72 0L82 -14L86 -76L92 -14L155 -7L92 -2L88 41L81 -1L48 -6Z"/>
    </g>
    <path fill="#101412" d="M0 161H243V169H0ZM120 246H400V250H120ZM0 268H208V282H0Z"/>
    <path stroke={green} strokeWidth="3" d="M0 161H138M261 246H350M58 279H174"/>
    <Title song={song} y={405} h={47} fill={green}/>
  </>
}

function Iron({song,r}) {
  const steel='#1f2327', gold='#ffac2a'
  return <>
    {field('#ff7923')}
    <circle cx="319" cy="330" r="116" fill="#ffcd53"/>
    <path fill="#9f391c" d={lines(35,i=>`M${12*i} 500v-${q(75+r()*85)}h16V500Z`)}/>
    <path fill={steel} d={lines(25,i=>`M${17*i} 500v-${q(30+r()*95)}h18V500Z`)}/>
    <path fill={steel} d="M-20 106Q380 69 450 304L440 371Q276 138 -20 389Z"/>
    <path fill="#813a21" d="M0 244Q275 117 403 278L404 305Q266 154 0 347Z"/>
    <path stroke={steel} strokeWidth="9" fill="none" d="M-10 254L38 313L71 219L119 270L134 201L177 248L199 192L231 239L254 201L280 245L306 222L318 258L347 235L356 270L374 255L395 299"/>
    <path fill={steel} d="M35 500V335L0 403V367L49 300L170 246L85 342L76 500Z M221 500L215 279L162 244L178 232L228 257L269 228L284 235L238 282L246 500ZM342 500L335 288L311 253L360 267L355 500Z"/>
    <path fill={gold} d="M41 500L46 337H51L47 500ZM224 500L221 291H223L228 500Z"/>
    <path fill="#f6d499" d="M0 94Q297 96 386 235L385 245Q234 104 0 213Z"/>
    <path fill={steel} d={lines(24,i=>{
      const t=i/25, x=400*t, y=106+128*t*t, h=66*(1-t)**2+5
      return `M${x} ${q(y)}l13 ${q(8*t)}v${q(h)}l-13 ${q(5-12*t)}Z`
    })}/>
    <path stroke={steel} strokeWidth="5" d="M67 93V193M153 112V173M237 140V183M301 169V195"/>
    <path fill="none" stroke={paper} strokeWidth="2" d="M0 226Q250 128 391 263"/>
    <Title song={song} y={18} h={62} fill={black}/>
  </>
}

function Marina({song, r}) {
  const blue='#072f9e'
  return <>
    {field('#61d9e9')}
    <circle cx="274" cy="167" r="91" fill="#ffdf42"/>
    <path fill={blue} d="M0 314L44 297L63 297L89 277L151 306L285 322L400 286V500H0Z"/>
    <path fill="#0374da" d="M0 339Q97 370 211 313L400 336V500H0Z"/>
    <path fill="#f33e28" d="M56 326L281 295L251 330L84 349Z"/>
    <path fill={paper} d="M167 101L149 304L51 315Q132 233 167 101ZM172 102Q258 192 262 290L158 304Z"/>
    <path stroke={blue} strokeWidth="3" d="M170 101L153 321"/>
    <path fill={blue} d={lines(50,()=>`M${q(r()*440-90)} ${q(361+r()*140)}l${q(15+r()*120)} -17l-29 13Z`)}/>
    <path fill={paper} d={lines(32,()=>`M${q(r()*270+20)} ${q(333+r()*167)}l${q(r()*46)} -10l-6 6Z`)}/>
    {[[300,158,1],[327,204,.58],[84,218,.5],[74,139,.34],[309,241,.36]].map(([x,y,s])=>
      <path key={x} fill={blue} transform={`translate(${x} ${y}) rotate(-12) scale(${s})`} d="M-61 -17Q-18 -22 0 -4Q19 -23 55 -13Q19 -13 0 12Q-19 -9 -61 -17Z"/>)}
    <Title song={song} fill={blue} y={15} h={51} w={326} skew={-11} x={207} gap={2}/>
  </>
}

function Silver({song,r}) {
  const ice='#cef4f7'
  return <>
    {field('#0c1822')}
    <path fill="#345567" d="M0 200L141 250H258L400 134V322H0Z"/>
    <path fill="#09141e" d="M0 248L186 263L400 241V500H0Z"/>
    <path stroke="#a7dedc" opacity=".5" d={lines(145,()=>{
      const a = r()*Math.PI*2, d = r()*208+24
      return `M200 241L${q(200+Math.cos(a)*d)} ${q(241+Math.sin(a)*d*.74)}`
    })}/>
    <g fill={ice}>
      <path d="M187 262L0 450V500L190 262ZM210 262L394 500H400V453Z"/>
      <path opacity=".62" d={lines(27,i=>`M${188-i*i*.51} ${q(265+i*i*.38)}h${q(24+i*i)}l-6 ${q(1+i*i*.012)}Z`)}/>
      <path fill="#101721" d="M147 261L154 183L165 170H235L246 183L253 261Z"/>
      <path stroke={ice} strokeWidth="3" fill="none" d="M163 225V194H236V225ZM200 194V223"/>
      {[[200,188,9],[164,240,15],[236,240,15]].map(([x,y,s])=>
        <g key={x} transform={`translate(${x} ${y})`}>
          {repeat(9,i=><circle key={i} r={i*5+s} opacity={i?.08:1}/>)}
          <path d="M-167 0L-9 -4L0 -53L6 -5L152 0L6 4L0 50L-6 4Z"/>
        </g>)}
      <path d={lines(22,i=>`M7 ${i*23+3}h10v13H7ZM383 ${i*23+3}h10v13H383Z`)}/>
    </g>
    <Title song={song} y={31} w={322} h={61} fill={ice}/>
  </>
}

function Sirocco({song}) {
  return <>
    {field('#73102b')}
    <circle cx="262" cy="194" r="99" fill="#ffcc5b"/>
    <path fill="#ee3421" d="M0 96Q54 249 212 209T400 137V500H0Z"/>
    <path fill="#ff742c" d="M0 277C135 86 179 350 400 181V500H0Z"/>
    <path fill="#ffbd5e" d="M0 232C142 132 145 452 400 243V500H0Z"/>
    <path fill="#c42725" d="M0 231C142 131 130 542 400 268V500H0Z"/>
    <path fill="none" stroke="#611126" strokeWidth="1.5" d={lines(40,i=>`M-5 ${235+i*7}C142 ${131+i*9} 130 ${542-i*3} 405 ${268+i*4}`)}/>
    <path fill="#480f23" d="M0 300Q81 424 204 351T400 344V500H0Z"/>
    <path fill="none" stroke="#ffad4b" d={lines(20,i=>`M0 ${300+i*6}Q81 ${424-i*2} 204 ${351+i*2}T400 ${344+i*3}`)}/>
    <Title song={song} y={421} x={209} h={54} w={334} gap={3} skew={-18} fill="#ffbd5e"/>
  </>
}

function Rain({song,r}) {
  const night='#05194a'
  return <>
    {field('#3356ca')}
    <path fill="#122f8a" d="M0 306Q117 271 247 293T400 275V500H0Z"/>
    <path fill="#ffed9a" d="M306 195L-10 259V86L306 183Z"/>
    <path fill={paper} d="M286 209H313L328 342H275Z"/>
    <path fill={night} d="M262 343L278 287H319L323 314L386 318L412 304V500H0V396L94 378L155 384L202 360Z M283 258L285 234H316L319 258ZM302 213L313 213L323 318L306 316Z M273 201H326V207L314 218H284L273 207Z M282 181L298 166V152H301V166L319 181V204H282Z"/>
    <path fill="#ffdc41" d="M286 182H311V199H286ZM290 266H295V276H290Z"/>
    <path fill={night} d="M293 181H295V201H293ZM304 181H306V201H304Z"/>
    <path fill="#87cfff" d={lines(90,()=>`M${q(r()*300-80)} ${q(309+r()*81)}l${q(r()*90)} -5l-21 4Z`)}/>
    <path stroke={paper} strokeWidth=".85" opacity=".5" d={lines(480,()=>`M${q(r()*420)} ${q(r()*420-50)}l-7 ${q(12+r()*25)}`)}/>
    <Title song={song} y={421} h={53} fill="#ffe282"/>
  </>
}

function Wire({song}) {
  const [first, ...rest] = (song.title || 'Untitled').split(' ')
  return <>
    {field('#131118')}
    <g fill="none" strokeWidth="1.6" transform="rotate(-20 200 250)">
      {['#f63428','#ff9480','#d3ff39'].map((c,j)=>
        <path key={c} stroke={c} d={lines(29,i=>{
          const t = i/29, a = t*3.1+j*2.1
          return `M-120 ${q(161+90*Math.sin(a))}C141 ${q(-46+490*t)} 81 ${q(582-390*t)} 200 251S271 ${q(455-380*t)} 520 ${q(300+188*Math.cos(a))}`
        })}/>)}
    </g>
    <circle cx="200" cy="251" r="11" fill={black} stroke={paper} strokeWidth="4"/>
    <Title song={{title:first}} y={27} w={271} x={154} h={58} fill="#d3ff39"/>
    {rest.length>0 && <Title song={{title:rest.join(' ')}} y={413} w={176} x={290} h={58} fill="#d3ff39"/>}
  </>
}

function Vesper({song,r}) {
  const plum='#251436', lilac='#c4acfa', rose='#ee6994'
  return <>
    {field(plum)}
    <path stroke={lilac} strokeWidth="1.7" d={lines(160,()=>`M${q(r()*400)} ${q(r()*500)}h1.5`)}/>
    <path fill="#ffdaa2" d="M152 42A50 50 0 1 0 248 42A51 51 0 0 1 152 42Z"/>
    {[1,-1].map(s=><g key={s} transform={`translate(200 223) scale(${s} 1)`}>
      <path fill={rose} d="M3 8Q157 -33 124 72Q119 98 103 96Q70 99 101 164Q51 147 54 104Q15 100 3 8Z"/>
      <path fill={lilac} d="M2 0C35 -45 97 -63 179 -120Q186 -28 149 0L157 10L124 28L126 35L61 40L11 29Z"/>
      <path fill={plum} d="M10 5L157 -92Q151 -44 118 -19Q81 8 10 5ZM12 18L122 6L91 28ZM16 43Q119 13 111 72Q60 122 16 43Z"/>
      <path fill={rose} d="M28 -2Q104 -53 141 -62Q100 -4 28 -2Z"/>
      <circle cx="97" cy="-34" r="27" fill={plum}/>
      <circle cx="97" cy="-34" r="20" fill="#ffd594"/>
      <circle cx="101" cy="-38" r="14" fill={plum}/>
      <circle cx="108" cy="-41" r="4" fill={paper}/>
      <path fill={lilac} d="M32 47Q87 26 96 66Q85 91 32 47Z"/>
      <path fill="none" stroke={lilac} strokeWidth="3" d="M6 0Q5 -48 44 -86M81 -13L14 4L75 -36"/>
      <path stroke={paper} strokeWidth="4" strokeDasharray="2 7" fill="none" d="M170 -96Q170 4 72 23M39 80Q71 108 94 145"/>
    </g>)}
    <ellipse cx="200" cy="243" rx="12" ry="55" fill="#ffd594"/>
    <path stroke={plum} strokeWidth="3" d={lines(7,i=>`M187 ${228+i*9}h26`)}/>
    <Title song={song} y={411} h={59} w={318} gap={4} fill={lilac}/>
  </>
}

function TestCard({song}) {
  const bars=[paper,'#ffda41','#29ced8','#39ba64','#e35abb','#f53322','#353fef']
  return <>
    {field(black)}
    {bars.map((c,i)=><rect key={c} x={i*58} width="58" y="35" height="368" fill={c}/>)}
    <circle cx="200" cy="224" r="159" fill={paper}/>
    <path fill={black} d={lines(70,i=>`M${74+i*3.6} 285h${q(.5+i*.036)}v29h-1Z`)}/>
    <Title song={song} y={160} w={275} h={105} fill={black}/>
    <path stroke={paper} d="M0 426H400M0 442H400M0 458H400"/>
  </>
}

// Plate numbers stay stable when the song is renamed or forked.
const plates = [
  TestCard, Bird, Western, Paradise, Always, Grace, Hours, Real,
  Iron, Marina, Silver, Sirocco, Rain, Wire, Vesper,
]

function Editions(_kit, {song, params, rand}) {
  const Plate = Number.isInteger(params.plate) && plates[params.plate] || TestCard
  const r = rand('paper')
  return <g data-plate={params.plate}>
    <Plate song={song} r={rand('print')}/>
    {params.wear > 0 && <g opacity={Math.min(1,params.wear)}>
      {[paper, black].map(c=><path key={c} fill="none" stroke={c} strokeWidth=".85"
        d={lines(550,()=>`M${q(r()*400)} ${q(r()*500)}h${q(.3+r()**4*3)}`)}/>)}
    </g>}
  </g>
}

export default scene({draw: Editions})
