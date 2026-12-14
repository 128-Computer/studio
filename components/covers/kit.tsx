// SPDX-License-Identifier: AGPL-3.0-or-later
// What a cover style gets in `kit`: the brand's type and colour pairs, a
// seeded random, title fitting, and the credit line. Covers are 400×500 SVG.
import {DISPLAY, MONO, PAIRS, hash} from '../../lib/brand'

export const W = 400, H = 500

export function rng(seed) {
  let s = (hash(String(seed)) || 1) >>> 0
  return () => ((s = Math.imul(s ^ s >>> 15, 2246822507) ^ Math.imul(s ^ s >>> 13, 3266489909), s ^= s >>> 16) >>> 0) / 4294967296
}

// Split a title into at most `lines` lines and size it to fill `width`.
// Widths are estimates for the condensed display face (about .5em a letter).
export function fitTitle(title, {width = 360, maxSize = 96, minSize = 28, lines = 3, em = .5} = {}) {
  const words = String(title).toUpperCase().split(/\s+/).filter(Boolean)
  let best = null
  for (let n = 1; n <= Math.min(lines, words.length || 1); n++) {
    const per = Math.ceil(words.length / n), rows = []
    for (let i = 0; i < words.length; i += per) rows.push(words.slice(i, i + per).join(' '))
    const longest = Math.max(...rows.map(r => r.length), 1)
    const size = Math.max(minSize, Math.min(maxSize, width / (longest * em)))
    if (!best || size > best.size * 1.08) best = {rows, size}
  }
  return best ?? {rows: [''], size: minSize}
}

export function Title({title, x = 20, y = 470, width = 360, anchor = 'start' as 'start' | 'middle' | 'end', fill, maxSize, lines, lineHeight = .9, upward = true}) {
  const {rows, size} = fitTitle(title, {width, maxSize, lines})
  const top = upward ? y - (rows.length - 1) * size * lineHeight : y
  return <text x={x} y={top} textAnchor={anchor} fill={fill} fontFamily={DISPLAY} fontWeight={800} fontSize={size} letterSpacing="-.01em">
    {rows.map((r, i) => <tspan key={i} x={x} dy={i ? size * lineHeight : 0}>{r}</tspan>)}
  </text>
}

export function Mono({x, y, children, size = 11, fill, anchor = 'start' as 'start' | 'middle' | 'end', opacity = 1, weight = 600}) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill} opacity={opacity} fontFamily={MONO} fontSize={size} fontWeight={weight} letterSpacing=".04em">{children}</text>
}

// "MADE WITH CLAUDE OPUS 5.5 · GPT-6.3" when AI is credited, else "BY <name>".
export function creditLine(credits = []) {
  const ai = credits.filter(c => c.ai).map(c => c.name)
  if (ai.length) return 'MADE WITH ' + ai.join(' · ').toUpperCase()
  return credits.length ? 'BY ' + credits.map(c => c.name).join(', ').toUpperCase() : ''
}

export const kit = {W, H, DISPLAY, MONO, PAIRS, hash, rng, fitTitle, Title, Mono, creditLine}
