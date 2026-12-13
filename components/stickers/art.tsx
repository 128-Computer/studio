import {DISPLAY, MONO} from '../../lib/brand'

const O = '#0c0c0d', ACID = '#d8ff1f', ULTRA = '#2323ff', FLARE = '#ff4a1c', PINK = '#ff9fd4', MINT = '#9dffcf', PAPER = '#f4f1e8'
const HAND = '"Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive'
const CUT = '.s128cut *{fill:#fff!important;stroke:#fff!important;stroke-width:13px!important;stroke-linejoin:round!important;stroke-linecap:round!important;opacity:1!important}'
const MIS = 'translate(1.7 1.3)'
const at = (x, y) => ({transformBox: 'view-box' as const, transformOrigin: `${x}px ${y}px`})


function rng(seed) {
  let a = (seed * 2654435761) >>> 0
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
export const r1 = (n: number) => Math.round(n * 10) / 10

// Catmull-Rom through the points; [x, y, 1] marks a corner.
function curve(pts, closed = true) {
  const n = pts.length, P = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2)
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`
  }
  return closed ? d + 'Z' : d
}
const jit = (pts, seed, amt) => { const R = rng(seed); return pts.map(([x, y, c]) => [x + (R() - .5) * 2 * amt, y + (R() - .5) * 2 * amt, c]) }
const mirror = pts => pts.map(([x, y, c]) => [120 - x, y, c])

function ell(cx, cy, rx, ry = rx, seed = 1, wob = .045, n = 8, rot = 0) {
  const R = rng(seed), a0 = R() * 6.283, cr = Math.cos(rot), sr = Math.sin(rot), pts = []
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * 6.283 + (R() - .5) * .22, k = 1 + (R() - .5) * 2 * wob
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k
    pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr])
  }
  return pts
}
function arc(cx, cy, r, a0, a1, n = 5, seed = 1, wob = .03) {
  const R = rng(seed), pts = []
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, k = r * (1 + (R() - .5) * 2 * wob); pts.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]) }
  return pts
}
function earc(cx, cy, rx, ry, a0, a1, rot = 0, n = 6, seed = 1, wob = .02) {
  const R = rng(seed), cr = Math.cos(rot), sr = Math.sin(rot), pts = []
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, k = 1 + (R() - .5) * 2 * wob, x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k; pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]) }
  return pts
}
function box(x, y, w, h, r = 8, seed = 1, bow = 1.1) {
  const R = rng(seed), q = () => (R() - .5) * 2 * bow, m = r * .3
  return [
    [x + r, y + q() * .4], [x + w * .5 + q() * 3, y + q()], [x + w - r, y + q() * .4], [x + w - m, y + m],
    [x + w + q() * .4, y + r], [x + w + q(), y + h * .5 + q() * 3], [x + w + q() * .4, y + h - r], [x + w - m, y + h - m],
    [x + w - r, y + h + q() * .4], [x + w * .5 + q() * 3, y + h + q()], [x + r, y + h + q() * .4], [x + m, y + h - m],
    [x + q() * .4, y + h - r], [x + q(), y + h * .5 + q() * 3], [x + q() * .4, y + r], [x + m, y + m],
  ]
}
function star(cx, cy, r, seed = 1, waist = .3) {
  const w = r * waist
  return jit([[cx, cy - r, 1], [cx + w, cy - w], [cx + r, cy, 1], [cx + w, cy + w], [cx, cy + r, 1], [cx - w, cy + w], [cx - r, cy, 1], [cx - w, cy - w]], seed, r * .08)
}

function Ink({p, fill = undefined, w = 3.6, open = false, seed = 1, j = .75, line = O, mis = true, op = undefined}) {
  const a = curve(p, !open)
  return <>
    {fill && <path d={a} fill={fill} transform={mis ? MIS : undefined} opacity={op}/>}
    {line && <path d={a} fill="none" stroke={line} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"/>}
    {line && <path d={curve(jit(p, seed + 31, j), !open)} fill="none" stroke={line} strokeWidth={w * .62} strokeLinecap="round" strokeLinejoin="round"/>}
  </>
}
function Pen({p, w = 3.6, c = O, seed = 1, j = .6, op = undefined, closed = false}) {
  const a = curve(p, closed), s = {fill: 'none', stroke: c, strokeLinecap: 'round', strokeLinejoin: 'round'} as const
  if (c !== O) return <path d={a} {...s} strokeWidth={w} transform={MIS} opacity={op}/>
  return <><path d={a} {...s} strokeWidth={w}/><path d={curve(jit(p, seed + 17, j), closed)} {...s} strokeWidth={w * .6}/></>
}
const Blot = ({p, fill = O, op = undefined}) => <path d={curve(p)} fill={fill} opacity={op} transform={fill === O ? undefined : MIS}/>
const Dots = ({p, paper = false}) => <path d={curve(p)} fill={paper ? 'url(#s128dotsP)' : 'url(#s128dots)'} opacity=".85"/>

function Word({x, y, s, t, fill = O, rot = 0, font = DISPLAY, weight = 800, ls = 0, seed = 1, wob = 8, lift = 1.4, anchor = 'middle' as 'start' | 'middle' | 'end'}) {
  const R = rng(seed), chars = [...t]
  let prev = 0
  const dy = chars.map(() => { const o = (R() - .5) * lift, d = o - prev; prev = o; return r1(d) }).join(' ')
  const rotate = chars.map(() => r1((R() - .5) * wob)).join(' ')
  return <text x={x} y={y} dy={dy} rotate={rotate} fontFamily={font} fontWeight={weight} fontSize={s} fill={fill} textAnchor={anchor} letterSpacing={ls}
    transform={rot ? `rotate(${rot} ${x} ${y})` : undefined}>{t}</text>
}


function Arm({m = false}) {
  const T = pts => m ? mirror(pts) : pts
  const arm = T([[33, 66], [22, 63], [15.5, 51], [16.5, 38]]), stick = T([[18, 33], [31, 25], [45, 16.5]])
  return <g>
    <Pen p={arm} w={10} seed={m ? 2 : 1}/>
    <Pen p={arm} w={4.4} c={ACID}/>
    <Pen p={stick} w={6.4} seed={m ? 4 : 3}/>
    <Pen p={stick} w={2.4} c={PAPER}/>
    <Ink p={T(ell(45.5, 16, 3.8, 3.6, 9))} fill={PAPER} w={2.4}/>
    <Ink p={T(ell(16.5, 35, 7.2, 6.4, m ? 4 : 3, .07, 7))} fill={PAPER} w={3}/>
  </g>
}

function Reel({x, y, seed}) {
  return <>
    <Ink p={ell(x, y, 7, 7, seed, .04, 7)} fill={PAPER} w={2.4}/>
    {[0, 1.05, 2.1].map(a => <Pen key={a} p={[[x + Math.cos(a) * 4, y + Math.sin(a) * 4], [x - Math.cos(a) * 4, y - Math.sin(a) * 4]]} w={2} seed={seed + a * 3}/>)}
  </>
}

const ART = {
  drummer: {
    cut: [[6, 32], [14, 16], [32, 8], [48, 8], [60, 22], [72, 7], [80, 2], [100, 0], [119, 5], [120, 20], [113, 40], [110, 64], [108, 100], [111, 119], [60, 114], [26, 120], [26, 100], [22, 76], [12, 54]],
    art: ({reg}) => <>
      <Pen p={[[97, 16], [97.6, 60], [97, 107]]} w={3} seed={9}/>
      <Pen p={[[97, 104], [89, 113]]} w={3} seed={10}/>
      <Pen p={[[97, 104], [105, 113]]} w={3} seed={11}/>
      <g ref={reg('cymbal')} style={at(97, 15)}>
        <Ink p={ell(97, 13.5, 17.5, 4.8, 3, .035, 10, -.17)} fill={ACID} w={3.2} seed={4}/>
        <Pen p={earc(97, 13.5, 11, 2.6, 3.4, 4.6, -.17, 3, 2)} w={1.6} c={PAPER} op={.9}/>
        <Ink p={ell(97, 11.2, 4.6, 2.6, 5, .05, 7, -.17)} fill={ACID} w={2.2}/>
      </g>
      <Pen p={[[45, 100], [41, 110]]} w={4.6} seed={2}/>
      <Pen p={[[75, 100], [79, 109]]} w={4.6} seed={5}/>
      <Ink p={ell(37, 112, 7, 4, 3, .08, 7)} fill={FLARE} w={3}/>
      <Ink p={ell(83.5, 111, 7, 4, 8, .08, 7)} fill={FLARE} w={3}/>
      <g ref={reg('armL')} style={at(32, 64)}><Arm/></g>
      <g ref={reg('armR')} style={at(88, 64)}><Arm m/></g>
      <g ref={reg('head')} style={at(60, 74)}>
        <Pen p={[[56, 45], [53, 37], [48, 33]]} w={3.4} seed={3}/>
        <Pen p={[[61, 44], [62, 35], [66, 30]]} w={3.4} seed={4}/>
        <Pen p={[[66, 46], [71, 40], [76, 39]]} w={3.4} seed={6}/>
        <Ink p={ell(60, 74, 31, 30, 11, .035, 9)} fill={ULTRA} w={4.2} seed={2}/>
        <Ink p={ell(60, 76, 22, 21, 5, .05, 8)} fill={PAPER} w={3}/>
        {[.4, 1.45, 2.5, 3.5, 4.55, 5.6].map((a, i) => <Pen key={a} p={[[60 + Math.cos(a) * 25.5, 75 + Math.sin(a) * 25], [60 + Math.cos(a) * 29, 75 + Math.sin(a) * 28.5]]} w={3.2} seed={i}/>)}
        <Blot p={ell(51.5, 71, 2.8, 3.9, 2, .06, 6)}/>
        <Blot p={ell(68.5, 70, 3.1, 4.3, 7, .06, 6)}/>
        <Blot p={ell(52.4, 69.5, .9, .9, 1, 0, 5)} fill={PAPER}/>
        <Blot p={ell(69.5, 68.4, 1, 1, 1, 0, 5)} fill={PAPER}/>
        <Ink p={[[50, 80], [60, 82], [71, 79], [67, 88], [60, 90.5], [54, 88]]} fill={O} w={2.6} mis={false}/>
        <Blot p={ell(61, 87.6, 4.4, 2.2, 3, .05, 6)} fill={PINK}/>
      </g>
    </>,
  },

  cymbal: {
    cut: [[0, 40], [6, 24], [30, 22], [60, 18], [92, 22], [116, 28], [121, 44], [112, 62], [106, 70], [118, 82], [114, 100], [90, 104], [86, 119], [60, 118], [34, 119], [36, 96], [24, 66], [6, 58]],
    art: ({reg}) => <>
      <Pen p={[[60, 50], [60.6, 80], [60, 104]]} w={4} seed={1}/>
      <Pen p={[[60, 99], [45, 113]]} w={3.6} seed={2}/>
      <Pen p={[[60, 99], [75, 113]]} w={3.6} seed={3}/>
      <Pen p={[[60, 100], [60.5, 114]]} w={3.6} seed={4}/>
      <Ink p={box(55, 74, 10, 7, 2, 3, .3)} fill={PAPER} w={2.6}/>
      <g ref={reg('tss')} style={at(90, 86)}>
        <Word x={91} y={90} s={13} t="tssss" font={HAND} weight={400} fill={ULTRA} rot={-12} seed={4} wob={10}/>
      </g>
      <g ref={reg('shimmer')} style={at(60, 40)}>
        <Pen p={[[9, 26], [3, 19]]} w={3} seed={5}/>
        <Pen p={[[17, 21], [14, 12]]} w={3} seed={6}/>
        <Pen p={[[111, 25], [117, 18]]} w={3} seed={7}/>
        <Pen p={[[103, 20], [106, 11]]} w={3} seed={8}/>
      </g>
      <g ref={reg('cymbal')} style={at(60, 44)}>
        <Ink p={ell(60, 44, 50, 13, 6, .025, 12, -.1)} fill={ACID} w={4.2} seed={2}/>
        <Dots p={earc(60, 44, 46, 10.5, .25, 2.9, -.1, 8, 3).concat(earc(60, 46, 34, 5, 2.7, .4, -.1, 6, 4))}/>
        <Pen p={earc(60, 44, 33, 8, 3.3, 5.6, -.1, 6, 5)} w={1.6} c="#7d9400" op={.9}/>
        <Pen p={earc(60, 44, 40, 10, .3, 2.6, -.1, 6, 6)} w={1.6} c="#7d9400" op={.9}/>
        <Pen p={earc(60, 44, 44, 10.6, 3.55, 4.4, -.1, 3, 7)} w={2.6} c={PAPER} op={.9}/>
        <Ink p={ell(60, 39.5, 12, 6, 3, .05, 8, -.1)} fill={ACID} w={3}/>
        <Ink p={ell(60, 35, 3.6, 2.8, 4, .06, 6)} fill={PINK} w={2}/>
        <Pen p={[[60, 31], [60, 35]]} w={2.6} seed={9}/>
      </g>
    </>,
  },

  kick: {
    cut: [[5, 60], [11, 25], [36, 6], [60, 2], [86, 6], [110, 25], [116, 60], [114, 100], [118, 119], [60, 121], [2, 119], [6, 100]],
    art: ({reg}) => <>
      <Pen p={[[22, 90], [10, 112]]} w={4} seed={1}/>
      <Pen p={[[98, 90], [110, 112]]} w={4} seed={2}/>
      <g ref={reg('pedal')} style={at(60, 110)}>
        <Ink p={jit([[47, 116, 1], [73, 116, 1], [69, 106, 1], [51, 106, 1]], 3, .5)} fill={O} w={2.4} mis={false}/>
        <Pen p={[[51, 111], [69, 111]]} w={1.6} c={PAPER} op={.8}/>
      </g>
      <g ref={reg('drum')} style={at(60, 106)}>
        <Ink p={ell(60, 58, 49, 48, 4, .022, 11)} fill={ULTRA} w={4.4} seed={3}/>
        {[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i / 8 * 6.283 + .2; return <Ink key={i} p={ell(60 + Math.cos(a) * 44, 58 + Math.sin(a) * 43, 2.6, 2.4, i + 5, .1, 6)} fill={PAPER} w={1.8}/> })}
        <g ref={reg('head')} style={at(60, 58)}>
          <Ink p={ell(60, 58, 38.5, 37.5, 8, .03, 10)} fill={PAPER} w={3} seed={4}/>
          <Dots p={earc(60, 58, 36, 35, -.9, .9, 0, 6, 3).concat(earc(60, 58, 27, 26, .7, -.7, 0, 4, 4))}/>
          <Ink p={ell(60, 54, 19, 18, 9, .04, 9)} fill={FLARE} w={3}/>
          <Word x={60.5} y={60} s={16} t="128" weight={900} seed={6} wob={6}/>
          {[0, 1, 2, 3].map(i => <Ink key={i} p={jit([[45 + i * 8, 80, 1], [50.5 + i * 8, 80, 1], [50.5 + i * 8, 85.5, 1], [45 + i * 8, 85.5, 1]], i + 2, .4)} fill={i ? undefined : O} w={1.8} mis={false}/>)}
        </g>
      </g>
    </>,
  },

  snare: {
    cut: [[2, 50], [10, 28], [32, 18], [60, 14], [92, 18], [114, 30], [119, 52], [116, 84], [96, 100], [84, 120], [36, 120], [24, 100], [3, 84]],
    art: ({reg}) => <>
      <Pen p={[[60, 92], [60.5, 104]]} w={3.6} seed={1}/>
      <Pen p={[[60, 101], [45, 115]]} w={3.4} seed={2}/>
      <Pen p={[[60, 101], [75, 115]]} w={3.4} seed={3}/>
      <g ref={reg('drum')} style={at(60, 96)}>
        <Ink p={[[14, 52, 1], [14.5, 79], [30, 89.5], [60, 94], [90, 89.5], [105.5, 79], [106, 52, 1], [92, 62], [60, 66], [28, 62]]} fill={FLARE} w={4.2} seed={4}/>
        <Dots p={[[86, 64], [100, 58], [102, 78], [90, 87], [92, 74]]}/>
        <Pen p={[[15, 76], [30, 86], [60, 90.5], [90, 86], [105, 76]]} w={2.6} seed={5}/>
        {[[24, 64, 82], [41, 68, 89], [60, 69, 91], [79, 68, 89], [96, 64, 82]].map(([x, y0, y1], i) => <Pen key={i} p={[[x, y0], [x + .4, y1]]} w={2.2} seed={i + 6}/>)}
        <Ink p={ell(60, 51, 46, 14, 7, .02, 11)} fill={PAPER} w={4.2} seed={3}/>
        <Pen p={earc(60, 51, 38, 10, 3.5, 4.5, 0, 3, 2)} w={2.2} c={MINT} op={.9}/>
      </g>
      <g ref={reg('sticks')} style={at(60, 46)}>
        <Pen p={[[26, 33], [62, 45], [97, 58]]} w={5.6} seed={8}/>
        <Pen p={[[26, 33], [62, 45], [97, 58]]} w={2.2} c={PAPER}/>
        <Pen p={[[22, 56], [58, 45.5], [93, 32]]} w={5.6} seed={9}/>
        <Pen p={[[22, 56], [58, 45.5], [93, 32]]} w={2.2} c={PAPER}/>
        <Ink p={ell(25, 32.5, 3.4, 3, 2)} fill={PAPER} w={2}/>
        <Ink p={ell(93.5, 31.5, 3.4, 3, 3)} fill={PAPER} w={2}/>
      </g>
    </>,
  },

  computer: {
    cut: [[8, 16], [22, 5], [60, 6], [100, 5], [113, 16], [112, 82], [98, 90], [97, 114], [60, 117], [23, 114], [22, 90], [7, 82]],
    art: ({reg}) => <g transform="rotate(-3 60 60)">
      <Ink p={box(28, 94, 64, 14, 5, 4)} fill={FLARE} w={3.8}/>
      {[38, 48, 58, 68, 78].map((x, i) => <Pen key={x} p={[[x, 101 + (i % 2) * .6], [x + 5, 101]]} w={2.4} seed={i}/>)}
      <Ink p={[[49, 79], [71, 79.5], [73, 95, 1], [47, 95, 1]]} fill={PAPER} w={3.4}/>
      <Ink p={box(15, 13, 90, 69, 13, 3)} fill={PAPER} w={4.3} seed={4}/>
      <Dots p={[[95, 22], [101, 27], [101.5, 70], [97, 77], [94.5, 60]]}/>
      <Ink p={box(25, 22, 68, 48, 8, 9, .8)} fill={O} w={3} mis={false}/>
      <Pen p={[[31, 33], [32.5, 28], [38, 26.5]]} w={2.2} c={PAPER} op={.6}/>
      <g ref={reg('eyes')} style={at(60, 42)}>
        <Blot p={jit([[41.5, 36.5, 1], [49.5, 36, 1], [49.5, 47, 1], [42, 47.5, 1]], 3, .5)} fill={ACID}/>
        <Blot p={jit([[70, 36, 1], [78, 36.5, 1], [77.5, 47.5, 1], [70.5, 47, 1]], 5, .5)} fill={ACID}/>
      </g>
      <g ref={reg('mouth')} style={at(60, 55)}>
        <Blot p={[[47, 54], [60, 56.5], [73, 53.5], [69.5, 61.5], [60, 64.5], [51, 61.5]]} fill={ACID}/>
      </g>
      <Pen p={[[33, 76.5], [52, 76]]} w={2.6} seed={8}/>
      <Ink p={ell(94, 76.5, 2.6, 2.4, 5, .05, 6)} fill={FLARE} w={1.8}/>
    </g>,
  },

  vinyl: {
    cut: ell(60, 60, 57, 56, 4, .035, 9),
    art: ({reg}) => <>
      <Ink p={ell(60, 60, 49, 48.5, 2, .022, 10)} fill={O} w={4.2} mis={false}/>
      <g ref={reg('spin')} style={at(60, 60)}>
        <Pen p={arc(60, 60, 41, .2, 2.5, 6, 1)} w={1.6} c="#4a4a52" op={.9}/>
        <Pen p={arc(60, 60, 41, 3.3, 5.2, 5, 2)} w={1.6} c="#4a4a52" op={.9}/>
        <Pen p={arc(60, 60, 34, 2.8, 5.9, 6, 3)} w={1.6} c="#4a4a52" op={.9}/>
        <Pen p={arc(60, 60, 28, .9, 3.9, 6, 4)} w={1.6} c="#4a4a52" op={.9}/>
        <Pen p={arc(60, 60, 43.5, 3.75, 4.55, 3, 5)} w={3.2} c={PAPER} op={.75}/>
        <Pen p={arc(60, 60, 37.5, 3.9, 4.3, 2, 6)} w={2.4} c={PAPER} op={.55}/>
        <g ref={reg('label')} style={at(60, 60)}>
          <Ink p={ell(60, 60, 18.5, 18, 8, .04, 8)} fill={ACID} w={2.6}/>
          <Word x={60.5} y={56} s={11} t="128" weight={900} seed={3}/>
          <Ink p={ell(60, 62, 2.3, 2.2, 2, .05, 6)} fill={PAPER} w={1.5}/>
          <Word x={60} y={72} s={4.6} t="SIDE A" font={MONO} weight={700} seed={5} wob={4} lift={.5}/>
        </g>
      </g>
    </>,
  },

  braces: {
    cut: [[8, 58], [16, 8], [60, 20], [104, 8], [112, 58], [104, 112], [60, 100], [16, 112]],
    art: ({reg}) => {
      const L = [[45, 15], [35, 15.5], [30.5, 22], [31, 38], [28.5, 51], [19, 59.5], [28.5, 67.5], [31, 81], [30.5, 97], [35, 103.5], [45, 104]]
      return <>
        <g ref={reg('braceL')} style={at(30, 60)}><Pen p={L} w={13} seed={1}/><Pen p={L} w={5.6} c={PINK}/></g>
        <g ref={reg('braceR')} style={at(90, 60)}><Pen p={jit(mirror(L), 4, .8)} w={13} seed={6}/><Pen p={jit(mirror(L), 4, .8)} w={5.6} c={PINK}/></g>
        <g ref={reg('note')} style={at(60, 78)}>
          <Pen p={[[67.5, 76], [67, 56], [67.5, 36]]} w={5} seed={2}/>
          <Pen p={[[67.5, 36], [72, 43], [80, 46], [79, 57]]} w={5} seed={3}/>
          <Blot p={ell(59, 77.5, 10.5, 7.6, 5, .05, 8, -.38)}/>
          <Blot p={ell(55.5, 75.5, 2.6, 1.4, 1, 0, 6, -.4)} fill={PAPER}/>
        </g>
      </>
    },
  },

  speaker: {
    cut: [[16, 8], [58, 2], [96, 6], [103, 42], [119, 62], [119, 88], [103, 106], [96, 118], [58, 120], [18, 117], [15, 62]],
    art: ({reg}) => <>
      <g ref={reg('waves')} style={at(96, 74)}>
        <Pen p={[[100, 61], [106, 74], [100.5, 88]]} w={4} seed={1}/>
        <Pen p={[[106.5, 53], [114.5, 74], [107, 96]]} w={4} seed={2}/>
      </g>
      <Ink p={box(23, 9, 68, 102, 9, 4)} fill={FLARE} w={4.3} seed={3}/>
      <Dots p={[[80, 16], [86.5, 17], [87, 104], [81, 104.5], [83, 60]]}/>
      <g ref={reg('tweeter')} style={at(57, 34)}>
        <Ink p={ell(57, 34, 11.5, 11, 3, .05, 8)} fill={O} w={3} mis={false}/>
        <Blot p={ell(57, 34, 4.6, 4.4, 2, .06, 7)} fill={PAPER}/>
      </g>
      <g ref={reg('woofer')} style={at(57, 76)}>
        <Ink p={ell(57, 76, 23.5, 23, 6, .03, 9)} fill={O} w={3.2} mis={false}/>
        <Ink p={ell(57, 76, 14.5, 14, 8, .05, 8)} fill={FLARE} w={2.4}/>
        <Ink p={ell(57, 76, 5.8, 5.6, 2, .05, 7)} fill={O} w={2} mis={false}/>
        <Pen p={arc(57, 76, 19, 3.6, 4.6, 3, 2)} w={2.4} c={PAPER} op={.7}/>
      </g>
      {[[30.5, 16.5], [84, 17], [30, 103.5], [84.5, 103]].map(([x, y], i) => <Blot key={i} p={ell(x, y, 2.1, 2, i, .1, 6)}/>)}
    </>,
  },

  badge: {
    cut: ell(60, 60, 57, 56, 9, .05, 10),
    art: ({reg}) => {
      const R = rng(12), pts = []
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + (R() - .5) * .08, r = (i % 2 ? 41 : 51) + (R() - .5) * 4.5; pts.push([60 + Math.cos(a) * r, 60 + Math.sin(a) * r, i % 2 ? 0 : 1]) }
      return <>
        <g ref={reg('burst')} style={at(60, 60)}>
          <Ink p={pts} fill={ACID} w={4} seed={2} j={.5}/>
          <Pen p={arc(60, 60, 33, -2.6, -.6, 6, 3)} w={2} seed={1}/>
          <Pen p={arc(60, 60, 33, .5, 2.4, 6, 4)} w={2} seed={2}/>
        </g>
        <g transform="rotate(-7 60 62)">
          <Word x={60} y={67} s={34} t="128" weight={900} seed={4} wob={6} lift={2}/>
          <Word x={61} y={81} s={9} t="BPM" font={MONO} weight={800} ls={2} seed={2} wob={5}/>
        </g>
      </>
    },
  },

  headphones: {
    cut: [[3, 70], [9, 40], [30, 15], [60, 9], [90, 15], [111, 40], [117, 70], [114, 110], [90, 115], [78, 110], [60, 88], [42, 110], [30, 115], [6, 110]],
    art: ({reg}) => {
      const band = [[22, 80], [21, 58], [33, 32], [60, 21], [87, 31], [99, 57], [98, 80]]
      return <>
        <g ref={reg('band')} style={at(60, 60)}><Pen p={band} w={12} seed={3}/><Pen p={band} w={4.6} c={MINT}/></g>
        <g ref={reg('cupL')} style={at(25, 84)}>
          <Ink p={box(33, 70, 9, 30, 4, 2)} fill={PINK} w={3}/>
          <Ink p={box(9, 63, 28, 43, 11, 5)} fill={ULTRA} w={4.2}/>
          <Pen p={[[17, 74], [16, 86], [17.5, 95]]} w={3.4} c={MINT}/>
        </g>
        <g ref={reg('cupR')} style={at(95, 84)}>
          <Ink p={box(78, 71, 9, 30, 4, 7)} fill={PINK} w={3}/>
          <Ink p={box(83, 64, 28, 42, 11, 8)} fill={ULTRA} w={4.2}/>
          <Pen p={[[91, 75], [90, 87], [91.5, 95]]} w={3.4} c={MINT}/>
          <Pen p={[[99, 106], [96, 112], [103, 114], [99, 119]]} w={2.8} seed={4}/>
        </g>
      </>
    },
  },

  drop: {
    cut: [[58, -1], [88, 0], [105, 40], [99, 82], [100, 113], [48, 121], [20, 113], [19, 72], [6, 46]],
    art: ({reg}) => <>
      <g ref={reg('zap')} style={at(22, 46)}>
        <Pen p={[[13, 41], [23, 36]]} w={3.2} seed={1}/>
        <Pen p={[[10, 53], [21, 51]]} w={3.2} seed={2}/>
        <Pen p={[[90, 18], [99, 13]]} w={3.2} seed={3}/>
      </g>
      <g ref={reg('bolt')} style={at(60, 60)}>
        <Ink p={jit([[68, 6, 1], [27, 66, 1], [55, 64, 1], [42, 114, 1], [96, 45, 1], [66, 47, 1], [81, 6, 1]], 5, 1)} fill={ACID} w={4.3} seed={2}/>
        <Dots p={[[70, 52], [83, 50], [56, 86], [60, 68]]}/>
      </g>
      <g ref={reg('tag')} style={at(60, 96)}>
        <g transform="rotate(-8 60 96)">
          <Ink p={box(28, 85, 64, 22, 3, 6, .7)} fill={O} w={3} mis={false}/>
          <Word x={60.5} y={101.5} s={16} t="DROP" fill={ACID} weight={900} ls={2.5} seed={6} wob={7}/>
        </g>
      </g>
    </>,
  },

  cassette: {
    cut: [[1, 30], [8, 17], [60, 15], [112, 17], [119, 30], [119, 90], [110, 102], [60, 104], [10, 102], [1, 90]],
    art: ({reg}) => <g transform="rotate(4 60 60)">
      <Ink p={box(7, 23, 106, 72, 8, 3)} fill={FLARE} w={4.3}/>
      <Ink p={jit([[30, 95, 1], [37, 82, 1], [83, 82, 1], [90, 95, 1]], 2, .6)} fill={PINK} w={3.2}/>
      <Blot p={ell(45, 89, 2.6, 2.4, 3)}/><Blot p={ell(75, 89, 2.6, 2.4, 4)}/>
      <Ink p={box(15, 30, 90, 46, 4, 6)} fill={PAPER} w={3}/>
      <Pen p={[[20, 47], [100, 46.5]]} w={1.4} c={ULTRA} op={.5}/>
      <Word x={46} y={44} s={12} t="mix 128" font={HAND} weight={400} fill={ULTRA} seed={2} wob={6}/>
      <Word x={92} y={43.5} s={10} t="♥" fill={FLARE} seed={1} wob={14}/>
      <Ink p={box(31, 51, 58, 19, 8, 8, .6)} fill={O} w={2.6} mis={false}/>
      <Pen p={[[46, 66], [60, 67.5], [74, 66]]} w={2.2} c="#6b4a3a"/>
      <g ref={reg('reelL')} style={at(46, 60.5)}><Reel x={46} y={60.5} seed={3}/></g>
      <g ref={reg('reelR')} style={at(74, 60.5)}><Reel x={74} y={60.5} seed={7}/></g>
      {[[12.5, 28], [107.5, 28.5], [12, 90], [108, 90]].map(([x, y], i) => <Blot key={i} p={ell(x, y, 1.9, 1.8, i)}/>)}
    </g>,
  },

  sun: {
    cut: ell(60, 60, 58, 57, 3, .06, 11),
    art: ({reg}) => {
      const R = rng(4), rays = []
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * 6.283 + (R() - .5) * .12, tip = (i % 2 ? 46 : 54) + (R() - .5) * 4, s = .15
        rays.push([[60 + Math.cos(a - s) * 33, 60 + Math.sin(a - s) * 33], [60 + Math.cos(a) * tip, 60 + Math.sin(a) * tip, 1], [60 + Math.cos(a + s) * 33, 60 + Math.sin(a + s) * 33]])
      }
      return <>
        <g ref={reg('rays')} style={at(60, 60)}>{rays.map((p, i) => <Ink key={i} p={p} fill={FLARE} w={3.2} seed={i}/>)}</g>
        <Ink p={ell(60, 60, 36, 35, 6, .04, 9)} fill={ACID} w={4.3} seed={1}/>
        <Dots p={[[84, 66], [91, 57], [91, 72], [81, 86], [66, 92], [77, 83]]}/>
        <g ref={reg('face')} style={at(60, 66)}>
          <Pen p={[[44, 56], [48.5, 50.5], [53, 56]]} w={3.6} seed={2}/>
          <Pen p={[[67, 55], [71.5, 49.5], [76.5, 55]]} w={3.6} seed={3}/>
          <Blot p={ell(41.5, 65, 5.5, 3.4, 2, .08, 7)} fill={PINK}/>
          <Blot p={ell(79.5, 64, 5.5, 3.4, 5, .08, 7)} fill={PINK}/>
          <Ink p={[[47, 65], [60, 68], [74, 64], [70.5, 75], [60, 80], [51, 76]]} fill={O} w={3} mis={false}/>
          <Blot p={ell(61, 75.2, 5.4, 2.7, 3, .05, 7)} fill={PINK}/>
        </g>
        <g ref={reg('sweat')} style={at(60, 40)}>
          <Ink p={[[87, 30, 1], [91.5, 39], [90.5, 44], [86, 45.5], [82.5, 42.5], [83.5, 38]]} fill={MINT} w={2.6}/>
          <Ink p={[[33, 35, 1], [36, 41], [35, 44.5], [32, 45.5], [29.5, 43], [30.5, 39.5]]} fill={MINT} w={2.4} seed={3}/>
        </g>
      </>
    },
  },

  lighter: {
    cut: [[28, 20], [42, 4], [74, 4], [88, 18], [92, 58], [93, 121], [28, 121], [27, 60]],
    art: ({reg}) => <g ref={reg('hand')} style={at(60, 120)}>
      <g ref={reg('sparks')} style={at(58, 24)}>
        <Pen p={[[38, 15], [43, 19]]} w={3} seed={1}/>
        <Pen p={[[35, 27], [41, 27.5]]} w={3} seed={2}/>
        <Pen p={[[79, 15], [74, 19]]} w={3} seed={3}/>
        <Pen p={[[82, 27], [76, 27.5]]} w={3} seed={4}/>
      </g>
      <g ref={reg('flame')} style={at(58, 39)}>
        <Ink p={[[58, 7, 1], [67, 17.5], [70, 27], [64, 38], [52.5, 38], [46.5, 27], [50.5, 18.5]]} fill={FLARE} w={3.2} seed={2}/>
        <Blot p={[[58.5, 17, 1], [62.5, 24.5], [63, 30.5], [58, 36], [53.5, 31.5], [54.5, 24]]} fill={ACID}/>
      </g>
      <Ink p={box(47, 47, 25, 30, 4, 3, .6)} fill={ULTRA} w={3.6}/>
      <Pen p={[[51.5, 52], [51.5, 60]]} w={2.4} c={MINT}/>
      <Ink p={box(47, 37.5, 25, 10, 2, 5, .5)} fill={PAPER} w={3}/>
      <Ink p={ell(71, 39.5, 4, 4, 2, .05, 6)} fill={O} w={2} mis={false}/>
      <Ink p={[[37, 121, 1], [40, 97], [79, 95.5], [84, 121, 1]]} fill={MINT} w={4}/>
      <Pen p={[[39.5, 104], [80.5, 102.5]]} w={2.6} seed={8}/>
      <Ink p={[[39, 100], [35, 85], [37, 69], [46, 60.5], [74, 59.5], [83, 66], [84.5, 84], [79, 100]]} fill={PAPER} w={4} seed={2}/>
      <Pen p={[[49.5, 62], [49, 80]]} w={2.6} seed={4}/>
      <Pen p={[[61, 61], [61, 80.5]]} w={2.6} seed={5}/>
      <Pen p={[[72.5, 61.5], [73, 80]]} w={2.6} seed={6}/>
      <Pen p={[[38, 80.5], [43.5, 83.5], [49, 80.5], [55, 83.5], [61, 80.5], [67, 83.5], [73, 80.5], [78.5, 83.5], [84, 80.5]]} w={2.6} seed={7}/>
      <Ink p={[[35.5, 79], [36, 65], [44, 56.5], [56, 52], [66, 52.5], [67.5, 58.5], [59, 62], [49, 68.5], [43, 79]]} fill={PAPER} w={3.4} seed={3}/>
      <Pen p={[[60, 54], [61.5, 58.5]]} w={1.8} seed={9}/>
    </g>,
  },

  fader: {
    cut: [[3, 12], [12, 3], [60, 5], [108, 3], [117, 12], [116, 60], [117, 108], [108, 117], [60, 115], [12, 117], [3, 108], [5, 60]],
    art: ({reg}) => <g transform="rotate(-4 60 60)">
      <Ink p={box(11, 11, 98, 98, 12, 5)} fill={ULTRA} w={4.3}/>
      <Dots p={[[14, 96], [40, 104], [80, 105], [104, 98], [104, 104], [80, 107], [20, 106]]} paper/>
      {[18.5, 101.5].map(x => [18.5, 101.5].map(y => <Blot key={x + ' ' + y} p={ell(x, y, 2.2, 2.2, x + y)} fill={PAPER}/>))}
      {[30, 42, 54, 66, 78, 90].map((y, i) => <Pen key={y} p={[[22, y], [26.5, y + (i % 2 ? .4 : -.3)]]} w={1.8} c={PAPER}/>)}
      <Pen p={[[34, 24], [34.5, 60], [34, 96]]} w={5} seed={1}/>
      <Pen p={[[57, 24], [56.5, 60], [57, 96]]} w={5} seed={2}/>
      <g ref={reg('capA')} style={at(34, 68)}>
        <Ink p={box(24, 62, 21, 13, 3, 2, .5)} fill={ACID} w={3}/>
        <Pen p={[[27, 68.5], [42, 68.7]]} w={2} seed={3}/>
      </g>
      <g ref={reg('capB')} style={at(57, 46)}>
        <Ink p={box(46.5, 40, 21, 13, 3, 6, .5)} fill={PINK} w={3}/>
        <Pen p={[[50, 46.5], [64, 46.4]]} w={2} seed={4}/>
      </g>
      {[2.4, 3.3, 4.2, 5.1, 6, 6.9].map((a, i) => <Pen key={a} p={[[86 + Math.cos(a) * 16, 39 + Math.sin(a) * 16], [86 + Math.cos(a) * 19, 39 + Math.sin(a) * 19]]} w={2} c={PAPER}/>)}
      <g ref={reg('knob')} style={at(86, 39)}>
        <Ink p={ell(86, 39, 12.5, 12, 4, .05, 8)} fill={FLARE} w={3.6}/>
        <Pen p={[[86, 39], [86.5, 28.5]]} w={3.6} seed={5}/>
      </g>
      <g ref={reg('led')} style={at(86, 70)}>
        <Ink p={ell(86, 70, 5, 4.8, 3, .05, 7)} fill={ACID} w={2.6}/>
      </g>
      <Word x={86} y={94} s={14} t="128" fill={PAPER} weight={900} seed={8} wob={6}/>
    </g>,
  },

  cat: {
    cut: [[3, 62], [9, 40], [19, 10], [42, 22], [60, 22], [78, 22], [101, 8], [111, 40], [117, 62], [112, 92], [90, 107], [60, 110], [30, 107], [8, 92]],
    art: ({reg}) => <>
      <g ref={reg('earL')} style={at(36, 44)}>
        <Ink p={[[23, 54], [25, 17, 1], [51, 37]]} fill={O} w={4} mis={false}/>
        <Blot p={[[30, 44], [29.5, 27, 1], [43, 38]]} fill={PINK}/>
      </g>
      <g ref={reg('earR')} style={at(84, 42)}>
        <Ink p={[[69, 36], [95, 15, 1], [97, 52]]} fill={O} w={4} mis={false} seed={2}/>
        <Blot p={[[77, 38], [91, 25, 1], [90, 45]]} fill={PINK}/>
      </g>
      <g ref={reg('head')} style={at(60, 70)}>
        <Ink p={ell(60, 67, 38.5, 33, 4, .04, 9)} fill={O} w={4} mis={false}/>
        <Pen p={[[38, 75], [23, 73]]} w={1.6} c={PAPER}/>
        <Pen p={[[38, 79], [24, 82]]} w={1.6} c={PAPER}/>
        <Pen p={[[82, 74], [97, 71.5]]} w={1.6} c={PAPER}/>
        <Pen p={[[82, 78], [96, 80]]} w={1.6} c={PAPER}/>
        <g ref={reg('eyes')} style={at(60, 62)}>
          <Ink p={ell(46, 62, 8.4, 6.6, 3, .05, 8, .15)} fill={ACID} w={2.4}/>
          <Ink p={ell(74.5, 61, 8.4, 6.9, 6, .05, 8, -.15)} fill={ACID} w={2.4}/>
          <Blot p={ell(47.5, 62.5, 1.9, 5.2, 2, .05, 6)}/>
          <Blot p={ell(76, 61.5, 1.9, 5.2, 5, .05, 6)}/>
        </g>
        <Blot p={[[56.5, 72, 1], [64, 71.5, 1], [60.5, 76.5, 1]]} fill={PINK}/>
        <Pen p={[[53.5, 79], [57, 81.5], [60.5, 78.5], [64, 81.5], [67.5, 78.5]]} w={2.2} c={PAPER}/>
        <Pen p={[[21, 66], [26, 44], [60, 32], [94, 44], [99, 66]]} w={10} seed={3}/>
        <Pen p={[[21, 66], [26, 44], [60, 32], [94, 44], [99, 66]]} w={4.2} c={FLARE}/>
        <Ink p={box(9, 55, 18, 31, 8, 4)} fill={FLARE} w={3.6}/>
        <Ink p={box(93, 54, 18, 31, 8, 9)} fill={FLARE} w={3.6}/>
        <Pen p={[[14, 63], [13.5, 75]]} w={2.6} c={PAPER} op={.8}/>
      </g>
    </>,
  },

  heart: {
    cut: [[2, 40], [8, 15], [32, 3], [60, 18], [88, 3], [112, 15], [118, 40], [108, 72], [84, 99], [60, 119], [36, 99], [12, 72]],
    art: ({reg}) => <g ref={reg('heart')} style={at(60, 62)}>
      <Ink p={[[60, 32, 1], [70, 19], [88, 13], [106, 23], [110, 44], [100, 67], [80, 89], [60, 108, 1], [40, 89], [20, 67], [10, 44], [14, 23], [32, 13], [50, 19]]} fill={FLARE} w={4.3} seed={2}/>
      <Dots p={[[92, 22], [103, 29], [105, 44], [97, 60], [99, 40]]}/>
      <Pen p={[[24, 30], [29, 23], [36, 21]]} w={3} c={PAPER} op={.8}/>
      <g ref={reg('cone')} style={at(60, 59)}>
        <Ink p={ell(60, 59, 25, 24, 3, .03, 9)} fill={O} w={3} mis={false}/>
        <Ink p={ell(60, 59, 16, 15.5, 7, .05, 8)} fill={PINK} w={2.4}/>
        <Ink p={ell(60, 59, 6.4, 6.2, 2, .05, 7)} fill={O} w={2} mis={false}/>
        <Pen p={arc(60, 59, 20.5, 3.7, 4.6, 3, 3)} w={2.4} c={PAPER} op={.7}/>
      </g>
      {[[25, 46], [95, 46], [60, 95]].map(([x, y], i) => <Blot key={i} p={ell(x, y, 2, 1.9, i + 3)}/>)}
    </g>,
  },

  shades: {
    cut: [[-1, 46], [10, 24], [32, 16], [60, 26], [90, 16], [115, 20], [121, 44], [110, 76], [84, 80], [82, 102], [60, 104], [40, 100], [36, 80], [8, 76]],
    art: ({reg}) => <>
      <g ref={reg('brows')} style={at(60, 30)}>
        <Pen p={[[22, 35], [33, 27], [48, 29.5]]} w={5.4} seed={1}/>
        <Pen p={[[72, 30], [86, 26], [98, 32.5]]} w={5.4} seed={2}/>
      </g>
      <g ref={reg('mouth')} style={at(60, 92)}>
        <Pen p={[[47, 90], [60, 94.5], [74, 88]]} w={4.2} seed={3}/>
        <Pen p={[[73, 85.5], [76, 90]]} w={3} seed={4}/>
      </g>
      <g ref={reg('shades')} style={at(60, 58)}>
        <Pen p={[[9, 45], [4, 50]]} w={5} seed={6}/>
        <Pen p={[[111, 45], [116, 50]]} w={5} seed={7}/>
        <Ink p={[[11, 45], [53, 43], [54.5, 56], [47, 72], [28, 74.5], [16, 66]]} fill={ULTRA} w={5} seed={1}/>
        <Ink p={[[67, 43], [109, 45], [104, 66], [92, 74.5], [73.5, 72], [65.5, 56]]} fill={ULTRA} w={5} seed={2}/>
        <Pen p={[[10, 44.5], [60, 42], [110, 44.5]]} w={6.4} seed={5}/>
        <Pen p={[[52, 49], [60, 46.5], [68, 49]]} w={5} seed={8}/>
        <Pen p={[[21, 54], [27, 49]]} w={3.6} c={MINT}/>
        <Pen p={[[20, 63], [34, 51]]} w={3.6} c={MINT}/>
        <Pen p={[[77, 54], [83, 49]]} w={3.6} c={MINT}/>
        <Pen p={[[76, 63], [90, 51]]} w={3.6} c={MINT}/>
      </g>
      <g ref={reg('glint')} style={at(101, 38)}>
        <Ink p={star(101, 38, 11.5, 3)} fill={ACID} w={2.6}/>
      </g>
    </>,
  },

  play: {
    cut: [[3, 20], [9, 6], [60, 4], [110, 6], [117, 20], [117, 106], [109, 118], [60, 120], [11, 118], [3, 106]],
    art: ({reg}) => <>
      <Ink p={box(12, 26, 96, 86, 18, 2)} fill={O} w={4} mis={false}/>
      <g ref={reg('cap')} style={at(60, 60)}>
        <Ink p={box(11, 12, 96, 84, 18, 8)} fill={ACID} w={4.3}/>
        <Pen p={[[21, 36], [21.5, 27], [29, 21.5]]} w={3.2} c={PAPER} op={.9}/>
        <Ink p={jit([[46, 27, 1], [81, 48, 1], [46, 69, 1]], 3, 1)} fill={O} w={3.4} mis={false}/>
        <Word x={60} y={88} s={12} t="PLAY" weight={900} ls={3} seed={4}/>
      </g>
    </>,
  },

  moon: {
    cut: [[6, 42], [16, 13], [50, 2], [80, 4], [104, 12], [117, 30], [114, 70], [119, 92], [118, 121], [60, 122], [3, 121], [2, 96], [8, 72]],
    art: ({reg}) => <>
      <g ref={reg('star0')} style={at(92, 28)}><Ink p={star(92, 28, 9, 1)} fill={ACID} w={2.4}/></g>
      <g ref={reg('star1')} style={at(104, 58)}><Ink p={star(104, 58, 6.5, 2)} fill={ACID} w={2.2}/></g>
      <g ref={reg('star2')} style={at(86, 76)}><Ink p={star(86, 76, 5, 3)} fill={ACID} w={2}/></g>
      <g ref={reg('moon')} style={at(50, 54)}>
        <Ink p={[[74, 14, 1], [50, 9], [26, 21], [13, 46], [17, 72], [35, 90], [62, 96], [83, 88, 1], [66, 84], [48, 74], [40, 56], [44, 36], [58, 22]]} fill={PAPER} w={4.3} seed={1}/>
        <Dots p={[[40, 74], [52, 84], [66, 88], [52, 90], [36, 84]]}/>
        <Dots p={[[44, 18], [56, 16], [48, 26]]}/>
        <Ink p={ell(46, 82, 3.4, 2.8, 2, .1, 6)} w={2}/>
        <Ink p={ell(37, 16.5, 2.6, 2.3, 4, .1, 6)} w={1.8}/>
        <Pen p={[[22, 45], [27, 49.5], [33, 46]]} w={3} seed={2}/>
        <Pen p={[[23.5, 47], [20.5, 46]]} w={1.8} seed={3}/>
        <Pen p={[[26, 49], [25, 52]]} w={1.8} seed={5}/>
        <Blot p={ell(22, 56, 4, 2.5, 3, .08, 6)} fill={PINK}/>
        <Ink p={ell(31, 61.5, 2.8, 2.4, 6, .1, 6)} fill={O} w={1.6} mis={false}/>
      </g>
      <g ref={reg('zz')} style={at(68, 40)}>
        <Word x={63} y={46} s={14} t="z" fill={ULTRA} weight={900} seed={2}/>
        <Word x={72} y={35} s={10} t="z" fill={ULTRA} weight={900} seed={3}/>
      </g>
      <g transform="rotate(-5 60 104)">
        <Ink p={jit([[9, 95, 1], [111, 93, 1], [112, 114, 1], [10, 117, 1]], 2, 1)} fill={FLARE} w={3.8}/>
        <Word x={60.5} y={110} s={14} t="AFTER HOURS" weight={900} ls={1} seed={5} wob={6}/>
      </g>
    </>,
  },

  glowstick: {
    cut: ell(61, 61, 39, 58, 5, .05, 10, .38),
    art: ({reg}) => <g transform="rotate(22 60 60)"><g ref={reg('stick')} style={at(60, 8)}>
      <g ref={reg('glow')} style={at(60, 62)}>
        <Blot p={ell(60, 62, 30, 52, 3, .06, 10)} fill={MINT}/>
        <Dots p={ell(60, 62, 30, 52, 3, .06, 10)} paper/>
      </g>
      <Ink p={ell(60, 9, 6, 5.5, 2, .08, 7)} w={2.6}/>
      <Pen p={[[60, 14], [61, 19]]} w={2.6} seed={1}/>
      <Ink p={box(52, 23, 16, 76, 8, 4, .6)} fill={ACID} w={4.2}/>
      <Ink p={box(53, 18, 14, 8, 2, 2, .4)} fill={O} w={3} mis={false}/>
      <Ink p={box(53, 96, 14, 8, 2, 6, .4)} fill={O} w={3} mis={false}/>
      <Pen p={[[56.5, 32], [56, 46], [56.5, 60]]} w={3} c={PAPER} op={.9}/>
      <Blot p={ell(63, 74, 1.8, 1.8, 1)} fill={PAPER}/><Blot p={ell(62, 82, 1.2, 1.2, 2)} fill={PAPER}/>
      <g ref={reg('sparkle')} style={at(60, 62)}>
        <Ink p={star(35, 36, 6, 4)} fill={ACID} w={2}/>
        <Ink p={star(86, 80, 5, 5)} fill={ACID} w={2}/>
        <Ink p={star(84, 30, 4, 6)} fill={PAPER} w={1.8}/>
      </g>
      <Pen p={[[52.5, 66], [57, 68.5], [61, 65.5], [67.5, 68]]} w={1.8} seed={7}/>
    </g></g>,
  },

  worm: {
    cut: [[1, 62], [8, 50], [24, 56], [42, 62], [58, 52], [72, 42], [84, 36], [90, 28], [106, 26], [121, 40], [119, 62], [102, 72], [84, 76], [66, 88], [46, 99], [24, 93], [6, 79]],
    art: ({reg}) => {
      const segs = [[14, 64, 7], [24, 74, 8.5], [36, 82, 9.5], [50, 80, 10.5], [62.5, 70, 11], [74.5, 60.5, 11], [86, 57, 11.5]]
      return <>
        {segs.map(([x, y, r], i) => <g key={i} ref={reg('seg')} style={at(x, y)}>
          <Ink p={ell(x, y, r, r * .96, i + 2, .05, 8)} fill={i % 2 ? PINK : MINT} w={3.6} seed={i}/>
          <Pen p={arc(x, y, r * .62, 3.5, 4.4, 2, i)} w={2} c={PAPER} op={.85}/>
        </g>)}
        <g ref={reg('head')} style={at(99, 52)}>
          <Ink p={ell(100, 48, 16, 15, 7, .05, 9)} fill={PINK} w={4} seed={3}/>
          <Blot p={ell(95, 44, 2.6, 3.6, 2, .06, 6)}/>
          <Blot p={ell(105.5, 43.5, 2.8, 3.8, 3, .06, 6)}/>
          <Blot p={ell(95.8, 42.8, .9, .9, 1)} fill={PAPER}/>
          <Blot p={ell(106.4, 42.2, .9, .9, 1)} fill={PAPER}/>
          <Ink p={[[93, 51.5], [101, 53.5], [109, 50.5], [106, 57], [99.5, 59]]} fill={O} w={2.4} mis={false}/>
          <Blot p={ell(90, 51, 3.4, 2.1, 4)} fill={FLARE}/>
          <Pen p={[[96, 34], [93, 26]]} w={2.6} seed={4}/>
          <Pen p={[[104, 34], [108, 26.5]]} w={2.6} seed={5}/>
          <Ink p={ell(92.5, 25, 3.2, 3, 3)} fill={ACID} w={2.2}/>
          <Ink p={ell(109, 25.5, 3.2, 3, 4)} fill={ACID} w={2.2}/>
        </g>
      </>
    },
  },

  floppy: {
    cut: [[3, 10], [12, 3], [96, 3], [118, 22], [118, 110], [110, 118], [12, 118], [3, 110]],
    art: ({reg}) => <g transform="rotate(5 60 60)">
      <Ink p={[[18, 11], [60, 10.5], [94, 11, 1], [108, 25, 1], [108.5, 60], [107, 102], [102, 108], [60, 109], [18, 108], [12, 102], [11.5, 60], [12.5, 17]]} fill={ULTRA} w={4.3} seed={2}/>
      <Ink p={box(30, 11, 54, 33, 2, 3, .4)} fill="#14149a" w={2.6}/>
      <g ref={reg('shutter')} style={at(56, 26)}>
        <Ink p={box(33, 9, 44, 33, 3, 5, .5)} fill={PAPER} w={3}/>
        <Ink p={box(59, 15, 10, 21, 2, 7, .3)} fill={O} w={2} mis={false}/>
      </g>
      <Ink p={box(21, 55, 78, 49, 4, 8)} fill={PAPER} w={3}/>
      <Pen p={[[26, 77], [94, 76.5]]} w={1.2} c={ULTRA} op={.5}/>
      <Pen p={[[26, 91], [94, 90.5]]} w={1.2} c={ULTRA} op={.5}/>
      <Word x={56} y={73} s={16} t="BANGERS" font={HAND} weight={400} fill={FLARE} seed={3} wob={7}/>
      <Word x={56} y={88} s={9} t="final_v3(2)" font={MONO} weight={700} seed={6} wob={5} lift={1}/>
      <Blot p={jit([[14, 95, 1], [19.5, 95, 1], [19.5, 101, 1], [14, 101, 1]], 2, .4)}/>
    </g>,
  },

  duck: {
    cut: [[2, 90], [9, 74], [24, 62], [30, 26], [48, 12], [70, 12], [84, 26], [101, 37], [101, 57], [95, 70], [116, 84], [119, 112], [110, 120], [10, 120], [1, 112]],
    art: ({reg}) => <>
      <Ink p={ell(64, 76, 34, 21, 3, .04, 9)} fill={ACID} w={4} seed={1}/>
      <g ref={reg('head')} style={at(60, 60)}>
        <Pen p={[[55, 20], [52, 12]]} w={3} seed={2}/>
        <Pen p={[[60, 19], [63, 11]]} w={3} seed={3}/>
        <Ink p={ell(58, 40, 22, 21, 5, .04, 9)} fill={ACID} w={4.2}/>
        <Ink p={[[74, 39], [92, 41], [95, 47], [79, 52], [72, 48]]} fill={FLARE} w={3.4} seed={2}/>
        <Pen p={[[78, 46.5], [91, 46]]} w={2} seed={4}/>
        <Blot p={ell(66, 34, 3, 4, 2, .06, 6)}/>
        <Blot p={ell(67, 32.5, 1, 1, 1)} fill={PAPER}/>
        <Blot p={ell(64, 44, 4, 2.4, 3)} fill={PINK}/>
        <Pen p={[[37, 40], [44, 22], [60, 17.5], [72, 22]]} w={7.4} seed={5}/>
        <Pen p={[[37, 40], [44, 22], [60, 17.5], [72, 22]]} w={3} c={ULTRA}/>
        <Ink p={box(30, 32, 13, 19, 5, 4, .5)} fill={ULTRA} w={3.2}/>
      </g>
      <Ink p={box(8, 86, 104, 26, 5, 6)} fill={FLARE} w={4.2}/>
      <Ink p={ell(44, 87, 28, 8.5, 4, .03, 9)} fill={O} w={3} mis={false}/>
      <Pen p={arc(44, 87, 19, 3.5, 4.4, 3, 2)} w={1.6} c="#4a4a52"/>
      <Blot p={ell(44, 87, 7, 2.6, 2, .04, 7)} fill={ACID}/>
      <Pen p={[[16, 101], [30, 101.5]]} w={3} seed={6}/>
      <Ink p={ell(84, 100, 3.6, 3.5, 5)} fill={PAPER} w={2.2}/>
      <Ink p={ell(98, 100, 3.6, 3.5, 6)} fill={PAPER} w={2.2}/>
      <g ref={reg('wing')} style={at(52, 68)}>
        <Ink p={[[57, 63], [46, 67], [37, 77], [32, 86.5], [37.5, 88.5], [41, 85, 1], [45, 88], [49, 83, 1], [53, 83], [59, 73]]} fill={ACID} w={3.2} seed={3}/>
        <Pen p={[[44, 75], [50, 70]]} w={2} seed={7}/>
      </g>
    </>,
  },
}

export const STICKERS = [
  ['drummer', 'Drummer'], ['cymbal', 'Crash'], ['kick', 'Kick drum'], ['snare', 'Snare'], ['computer', 'Computer'], ['vinyl', 'Side A'], ['braces', 'Code music'],
  ['speaker', 'Stack'], ['badge', '128 BPM'], ['headphones', 'Cans'], ['drop', 'Drop'],
  ['cassette', 'Mixtape'], ['sun', 'Sunrise set'], ['lighter', 'Lighters up'], ['fader', 'Faders'],
  ['cat', 'Club cat'], ['heart', 'Heart stack'], ['shades', 'Shades on'], ['play', 'Play'],
  ['moon', 'After hours'], ['glowstick', 'Glowstick'], ['worm', 'Wave worm'], ['floppy', 'Bangers.flp'],
  ['duck', 'Duck DJ'],
]

export {ART, CUT, O, PAPER, at, curve}
