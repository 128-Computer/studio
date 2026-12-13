import {collectGain} from './volume.ts'
import type {Hit, Voice} from '../../lib/contracts'

type Pattern = {queryArc(from: number, to: number): Iterable<{
  hasOnset(): boolean, value: Voice, whole: {begin: number, end: number}, context?: Pick<Hit, 'locations'>
}>}
type Note = {v?: Voice, at: number, len: number, p: number, loc: Hit['locations']}
type Region = {from: number, to: number, letter: string | null, events?: Note[]}

const NOTE = /^([a-g])(#|b|s)?(-?\d)?$/i
const STEPS: Record<string, number> = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11}

function pitchOf(v: Voice, names: Map<string, number>) {
  if (Number.isFinite(v.pitch)) return v.pitch!
  if (v.freq && Number.isFinite(v.freq) && v.freq > 0 && v.note == null) return 69 + 12 * Math.log2(v.freq / 440)
  const n = v.note ?? v.n
  if (typeof n === 'number') return n
  if (typeof n === 'string') {
    const m = n.match(NOTE)
    if (m) return STEPS[m[1].toLowerCase()] + (m[2] === '#' || m[2] === 's' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3] ?? 3) + 1)
  }
  const s = String(v.s ?? '')
  if (!names.has(s)) names.set(s, names.size)
  return names.get(s) ?? 0
}

// Query a track's pattern over the whole song and group its notes into
// regions: phrases of bars with sound, split at section boundaries.
export function analyze(pattern: Pattern, meta: {bars: number}, text = '') {
  const steps = analyzeSteps(pattern, meta, text, 16)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

export function* analyzeSteps(pattern: Pattern, meta: {bars: number}, text = '', block = 4, limit = 40000) {
  if (!pattern) return {regions: []}
  const names = new Map<string, number>()
  const levels = collectGain(meta.bars)
  const events: Note[] = []
  for (let a = 0; a < meta.bars && events.length < limit; a += block) {
    for (const h of pattern.queryArc(a, Math.min(meta.bars, a + block))) {
      if (events.length >= limit) break
      if (!h.hasOnset() || h.value == null || typeof h.value !== 'object') continue
      const src = (h.value as any).pluginSource ?? h.value
      const {s, bank, n} = src
      const {gain, speed, clip, legato} = h.value
      levels.add(+h.whole.begin, gain)
      events.push({v: s ? {s, bank, n, gain, speed, clip, legato} : undefined, at: +h.whole.begin, len: +h.whole.end - +h.whole.begin, p: pitchOf(h.value, names), loc: h.context?.locations ?? []})
    }
    if (a + block < meta.bars) yield
  }
  // Blocks of up to 8 bars, like a clip launcher. Letters come from the
  // track's arrange([bars, name_.A], ...) when it has one.
  const active = new Uint8Array(meta.bars)
  for (const e of events) {
    const last = Math.min(meta.bars - 1, Math.ceil(e.at + Math.min(e.len, 8)) - 1)
    for (let b = Math.floor(e.at); b <= last; b++) active[b] = 1
  }
  const letters = new Array(meta.bars).fill(null)
  const arr = text.match(/arrange\(([\s\S]*?)\n\)/)
  if (arr) {
    let at = 0
    for (const m of arr[1].matchAll(/\[\s*(\d+)\s*,\s*(?:\w+_\.(\w+)|(silence))\s*\]/g)) {
      const n = Number(m[1])
      if (m[2]) letters.fill(m[2], at, Math.min(meta.bars, at + n))
      at += n
    }
  }
  const regions: Region[] = []
  const byBar: Region[] = []
  for (let b = 0; b < meta.bars;) {
    let end = Math.min(meta.bars, b + 8)
    // A block never spans two different letters.
    for (let k = b + 1; k < end; k++) if (letters[k] !== letters[b]) { end = k; break }
    let on = false
    for (let k = b; k < end; k++) if (active[k]) { on = true; break }
    if (on) {
      const region: Region = {from: b, to: end, letter: letters[b], events: []}
      regions.push(region)
      for (let i = b; i < end; i++) byBar[i] = region
    }
    b = end
  }
  let lo = events[0]?.p ?? 0, hi = events[0]?.p ?? 1
  // One pass over the hits, including when a pattern returns them out of order.
  for (const e of events) {
    lo = Math.min(lo, e.p)
    hi = Math.max(hi, e.p)
    byBar[Math.floor(e.at)]?.events?.push(e)
  }
  return {regions, lo, hi, volume: levels.finish(text)}
}

export function notesPath(r: Region, lo: number, hi: number, barW: number, height: number, label: boolean) {
  const span = Math.max(1, hi - lo)
  const top = label ? 15 : 4, usable = Math.max(4, height - top - 4)
  const bar = Math.max(1.5, Math.min(4, usable / (span + 1)))
  let d = ''
  for (const e of r.events ?? []) {
    const x = (e.at - r.from) * barW
    const w = Math.max(1.2, Math.min(e.len * barW - .6, (r.to - e.at) * barW))
    if (hi === lo) {
      const tall = Math.min(usable * .6, 18), w1 = Math.max(1.2, Math.min(w, 2.4))
      d += `M${x.toFixed(1)} ${(top + (usable - tall) / 2).toFixed(1)}h${w1.toFixed(1)}v${tall.toFixed(1)}h-${w1.toFixed(1)}z`
      continue
    }
    const y = top + (hi - e.p) / span * (usable - bar)
    d += `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${bar.toFixed(1)}h-${w.toFixed(1)}z`
  }
  return d
}
