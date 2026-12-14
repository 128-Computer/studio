// SPDX-License-Identifier: AGPL-3.0-or-later
// Screen-print drawing for plugin faces, in the sticker pack's hand: keylines
// inked twice, colour plates a hair off register, seeded wobble so a face
// looks hand-made but draws the same every time.
import {DISPLAY, MONO} from '../../lib/brand'

export const INK = {O: '#0c0c0d', ACID: '#d8ff1f', ULTRA: '#2323ff', FLARE: '#ff4a1c', PINK: '#ff9fd4', MINT: '#9dffcf', PAPER: '#f4f1e8', SUN: '#ffd21f'}
export const HAND = '"Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive'
export {DISPLAY, MONO}
const MIS = 'translate(1.6 1.2)'
const r1 = n => Math.round(n * 10) / 10

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}

export function curve(pts, closed = true) {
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
export const jit = (pts, seed, amt) => { const R = rng(seed); return pts.map(([x, y, c]) => [x + (R() - .5) * 2 * amt, y + (R() - .5) * 2 * amt, c]) }

export function ell(cx, cy, rx, ry = rx, seed = 1, wob = .04, n = 9, rot = 0) {
  const R = rng(seed), a0 = R() * 6.283, cr = Math.cos(rot), sr = Math.sin(rot), pts = []
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * 6.283 + (R() - .5) * .2, k = 1 + (R() - .5) * 2 * wob
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k
    pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr])
  }
  return pts
}
export function arc(cx, cy, r, a0, a1, n = 6, seed = 1, wob = .02) {
  const R = rng(seed), pts = []
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, k = r * (1 + (R() - .5) * 2 * wob); pts.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]) }
  return pts
}
export function box(x, y, w, h, r = 8, seed = 1, bow = 1.2) {
  const R = rng(seed), q = () => (R() - .5) * 2 * bow, m = r * .3
  return [
    [x + r, y + q() * .4], [x + w * .5 + q() * 3, y + q()], [x + w - r, y + q() * .4], [x + w - m, y + m],
    [x + w + q() * .4, y + r], [x + w + q(), y + h * .5 + q() * 3], [x + w + q() * .4, y + h - r], [x + w - m, y + h - m],
    [x + w - r, y + h + q() * .4], [x + w * .5 + q() * 3, y + h + q()], [x + r, y + h + q() * .4], [x + m, y + h - m],
    [x + q() * .4, y + h - r], [x + q(), y + h * .5 + q() * 3], [x + q() * .4, y + r], [x + m, y + m],
  ]
}

export function Ink({p, fill, w = 3, open = false, seed = 1, j = .7, line = INK.O, mis = true, op = undefined, ...rest}) {
  const a = curve(p, !open)
  return <g {...rest}>
    {fill && <path d={a} fill={fill} transform={mis ? MIS : undefined} opacity={op}/>}
    {line && <path d={a} fill="none" stroke={line} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"/>}
    {line && <path d={curve(jit(p, seed + 31, j), !open)} fill="none" stroke={line} strokeWidth={w * .6} strokeLinecap="round" strokeLinejoin="round"/>}
  </g>
}
export function Pen({p, w = 3, c = INK.O, seed = 1, j = .5, op, closed = false}) {
  const a = curve(p, closed), s = {fill: 'none', stroke: c, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: op} as const
  return <><path d={a} {...s} strokeWidth={w}/><path d={curve(jit(p, seed + 17, j), closed)} {...s} strokeWidth={w * .6}/></>
}
export const Blot = ({p, fill = INK.O, op, mis = false}) => <path d={curve(p)} fill={fill} opacity={op} transform={mis ? MIS : undefined}/>

// Hand-set type: each letter nudged and tilted a little.
export function Word({x, y, s, t, fill = INK.O, rot = 0, font = DISPLAY, weight = 800, ls = 0, seed = 1, wob = 6, lift = 1.2, anchor = 'middle' as 'start' | 'middle' | 'end', ...rest}) {
  const R = rng(seed), chars = [...t]
  let prev = 0
  const dy = chars.map(() => { const o = (R() - .5) * lift, d = o - prev; prev = o; return r1(d) }).join(' ')
  const rotate = chars.map(() => r1((R() - .5) * wob)).join(' ')
  return <text x={x} y={y} dy={dy} rotate={rotate} fontFamily={font} fontWeight={weight} fontSize={s} fill={fill} textAnchor={anchor} letterSpacing={ls}
    transform={rot ? `rotate(${rot} ${x} ${y})` : undefined} {...rest}>{t}</text>
}

// A slot-head screw, each turned its own way.
export function Screw({x, y, r = 5, seed = 1, fill = INK.PAPER}) {
  const a = rng(seed)() * Math.PI
  return <g>
    <Ink p={ell(x, y, r, r, seed, .06, 7)} fill={fill} w={1.8} j={.3}/>
    <path d={`M${r1(x - Math.cos(a) * r * .65)} ${r1(y - Math.sin(a) * r * .65)}L${r1(x + Math.cos(a) * r * .65)} ${r1(y + Math.sin(a) * r * .65)}`} stroke={INK.O} strokeWidth={1.6} strokeLinecap="round"/>
  </g>
}

// A die-cut sticker: white keyline around whatever is inside.
export function DieCut({p, fill, w = 2.4, children, seed = 1, rot = 0, at = [0, 0]}) {
  const d = curve(p)
  return <g transform={rot ? `rotate(${rot} ${at[0]} ${at[1]})` : undefined}>
    <path d={d} fill="#fff" stroke="#fff" strokeWidth={9} strokeLinejoin="round"/>
    <Ink p={p} fill={fill} w={w} seed={seed}/>
    {children}
  </g>
}

export const halftone = (id, color = INK.O, size = 3.4, r = .75) => <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><circle cx={size / 2} cy={size / 2} r={r} fill={color}/></pattern>
