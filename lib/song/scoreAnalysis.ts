// SPDX-License-Identifier: AGPL-3.0-or-later
// Score time is zero-based cycles. Reports use one-based 4/4 bars and beats.
export type ScoreOptions = {
  from?: number, to?: number, tracks?: string[], withinMs?: number,
  phraseBars?: number, grid?: number, limit?: number
}
export type Event = {track: string, at: number, end: number, midi: number | null, strokes?: number[]}
type Attack = Pick<Event, 'track' | 'at'>
type Section = {bar: number, name: string}
const round = (n: number) => Math.round(n * 100) / 100
function positive(x: number) {
  if (!Number.isFinite(x) || x <= 0) throw new Error('Expected a positive number')
  return x
}
const steps = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11}
export function midiOf(note: unknown): number | null {
  if (typeof note === 'number' && Number.isFinite(note)) return note
  if (typeof note !== 'string') return null
  const match = note.toLowerCase().match(/^([a-g])([#bs]?)(-?\d+)?$/)
  if (!match) return null
  const pitch = steps[match[1] as keyof typeof steps] + (match[2] === 'b' ? -1 : match[2] ? 1 : 0) + 12 * (Number(match[3] ?? 3) + 1)
  return Number.isFinite(pitch) ? pitch : null
}

// Custom Web Audio voices can keep their playback controls private and
// expose just the pitch and written length for the score.
export function scoreNote(v: {scoreMidi?: number, note?: unknown, n?: number, freq?: number, s?: string}) {
  if (typeof v.scoreMidi === 'number' && Number.isFinite(v.scoreMidi)) return v.scoreMidi
  if (typeof v.freq === 'number' && Number.isFinite(v.freq) && v.freq > 0) return musicMath.fromHz(v.freq)
  const knownSynth = /^(sine|triangle|square|sawtooth|supersaw|piano)$/.test(v.s ?? '')
  return midiOf(v.note ?? (knownSynth ? v.n : null))
}

export const musicMath = {
  midi: midiOf,
  hz: (midi: number) => 440 * 2 ** ((midi - 69) / 12),
  fromHz: (hz: number) => 69 + 12 * Math.log2(positive(hz) / 440),
  stepMs: (bpm: number, divisions = 16) => 240000 / positive(bpm) / positive(divisions),
  cycles: (ms: number, bpm: number) => ms * positive(bpm) / 240000,
  gain: (db: number) => 10 ** (db / 20),
  loop(seconds: number, bars: number, targetBpm: number) {
    const sourceBpm = 240 * positive(bars) / positive(seconds)
    const speed = positive(targetBpm) / sourceBpm
    return {sourceBpm, speed, semitones: 12 * Math.log2(speed)}
  },
}

export function options(input: ScoreOptions, bars: number, ids: string[]) {
  const {from = 1, to = bars, tracks = ids, withinMs = 25, phraseBars = 8, grid = 16, limit = 12} = input
  if (![from, to].every(Number.isInteger) || from < 1 || from > to || to > bars) throw new Error('Use inclusive bars from 1 to ' + bars)
  if (!Number.isFinite(withinMs) || withinMs < 0 || withinMs > 500) throw new Error('Use withinMs from 0 to 500')
  for (const [name, n, max] of [['phraseBars', phraseBars, 64], ['grid', grid, 128], ['limit', limit, 100]] as const) {
    if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(name + ' must be an integer from 1 to ' + max)
  }
  if (!Array.isArray(tracks) || !tracks.length || !tracks.every(t => ids.includes(t))) {
    throw new Error('Choose audible track IDs from ' + (ids.join(', ') || '(none)'))
  }
  return {from, to, withinMs, grid, phraseBars, limit, tracks: [...new Set(tracks)]}
}

type Range = ReturnType<typeof options>
const location = (at: number) => ({bar: Math.floor(at) + 1, beat: Math.round((1 + 4 * (at % 1)) * 1000) / 1000})
function median(a: number[]) {
  a.sort((x,y) => x-y)
  const i = Math.floor(a.length / 2)
  return a.length % 2 ? a[i] : (a[i-1] + a[i]) / 2
}

// One chord is one attack on its track, even if it has six pitches.
function attacksOf(events: Event[]) {
  const attacks: Attack[] = [...events]
  for (const {track, strokes} of events) {
    if (strokes) for (const at of strokes) attacks.push({track, at})
  }
  if (attacks.length !== events.length) attacks.sort((a,b) => a.at - b.at)
  const last = new Map<string, number>()
  return attacks.filter(e => {
    if (last.get(e.track) === e.at) return false
    last.set(e.track, e.at)
    return true
  })
}

function rhythm(attacks: Attack[], range: Range, barMs: number) {
  const stepMs = barMs / range.grid
  const offsets = new Map(range.tracks.map(t => [t, [] as number[]]))
  for (const e of attacks) {
    const step = e.at * range.grid
    offsets.get(e.track)!.push((step - Math.round(step)) * stepMs)
  }
  const tracks = Array.from(offsets, ([track, values]) => {
    const mid = values.length ? median(values) : 0
    return {track, attacks: values.length, medianMs: values.length ? round(mid) : null,
      madMs: values.length ? round(median(values.map(x => Math.abs(x - mid)))) : null}
  })
  return {grid: range.grid, stepMs: round(stepMs), tracks}
}

function collisions(attacks: Attack[], range: Range, barMs: number) {
  type Pair = {tracks: string[], count: number, examples: {bar: number, beat: number, offsetMs: number}[]}
  const pairs = new Map<string, Pair>()
  let count = 0, checks = 0
  for (let i = 0; i < attacks.length; i++) {
    const a = attacks[i]
    for (let j = i + 1; j < attacks.length; j++) {
      const b = attacks[j], dt = (b.at - a.at) * barMs
      if (dt > range.withinMs + 1e-7) break
      if (++checks > 1000000) throw new Error('Too many nearby attacks. Select fewer bars or tracks.')
      if (a.track === b.track) continue
      const [left, right] = [a.track, b.track].sort()
      const key = JSON.stringify([left, right])
      let pair = pairs.get(key)
      if (!pair) {
        pair = {tracks: [left, right], count: 0, examples: []}
        pairs.set(key, pair)
      }
      count++
      pair.count++
      if (pair.examples.length < range.limit) pair.examples.push({...location(a.at), offsetMs: round(a.track === left ? dt : -dt)})
    }
  }
  return {withinMs: range.withinMs, count, pairCount: pairs.size,
    pairs: [...pairs.values()].sort((a,b) => b.count - a.count).slice(0, range.limit)}
}

function harmony(events: Event[], range: Range, barMs: number) {
  type Pitched = Event & {midi: number}
  const pitched = events.filter((e): e is Pitched => e.midi != null)
  const coverage = new Map(range.tracks.map(track => [track, {track, events: 0, pitched: 0}]))
  let pitchedNotes = 0
  for (const event of events) {
    if (event.at < range.from - 1) continue
    const row = coverage.get(event.track)!
    row.events++
    if (event.midi != null) { row.pitched++; pitchedNotes++ }
  }
  const notes = pitched.filter(e => e.end > range.from - 1)
  const overlaps: {kind: string, bar: number, beat: number, tracks: string[], notes: number[], ms: number}[] = []
  let checks = 0, unisons = 0, closeIntervals = 0
  for (let i = 0; i < notes.length; i++) {
    const a = notes[i]
    for (let j = i + 1; j < notes.length && notes[j].at < a.end; j++) {
      if (++checks > 1000000) throw new Error('Too many held notes. Select fewer bars or tracks.')
      const b = notes[j], at = Math.max(range.from - 1, b.at)
      const duration = (Math.min(a.end, b.end, range.to) - at) * barMs
      if (duration <= 0) continue
      const delta = Math.abs(a.midi - b.midi)
      const same = delta < .01 && a.track !== b.track && duration >= 50
      if (!same && !(Math.abs(delta - 1) < .01 || Math.abs(delta - 13) < .01 ||
          (Math.abs(delta - 11) < .01 && Math.min(a.midi,b.midi) < 60))) continue
      if (same) unisons++
      else closeIntervals++
      if (overlaps.length < range.limit) overlaps.push({kind: same ? 'unison' : 'close', ...location(at),
        tracks: [a.track,b.track], notes: [a.midi,b.midi], ms: round(duration)})
    }
  }
  // A chord change here means a track rearticulated a different set of
  // at least three pitch classes. Do not infer chords from sample indices.
  const active = new Set<Pitched>(), previous = new Map<string, string>()
  let heldAcrossChanges = 0
  const changes: {bar: number, beat: number, track: string, held: {track: string, midi: number}[]}[] = []
  for (let i = 0; i < pitched.length;) {
    const at = pitched[i].at, group = new Map<string, Set<number>>()
    for (const n of active) {
      if (++checks > 2000000) throw new Error('Too many overlapping notes. Select fewer bars or tracks.')
      if (n.end <= at) active.delete(n)
    }
    while (i < pitched.length && pitched[i].at === at) {
      const n = pitched[i++]
      if (!group.has(n.track)) group.set(n.track, new Set())
      group.get(n.track)!.add(Math.round(n.midi) % 12)
      active.add(n)
    }
    for (const [track, pitches] of group) {
      if (pitches.size < 3) continue
      const key = [...pitches].sort().join(',')
      const last = previous.get(track)
      previous.set(track, key)
      if (!last || last === key || at < range.from - 1) continue
      const held = [...active].filter(n => n.at < at)
      heldAcrossChanges += held.length
      if (held.length && changes.length < range.limit) changes.push({...location(at), track,
        held: held.slice(0, range.limit).map(n => ({track: n.track, midi: n.midi}))})
    }
  }
  const carriedNotes = notes.filter(e => e.at < range.from - 1).length
  return {pitchedNotes, carriedNotes, coverage: [...coverage.values()], available: pitchedNotes + carriedNotes > 0, closeIntervals, unisons, overlaps, heldAcrossChanges, changes}
}

function momentum(attacks: Attack[], range: Range, sections: Section[]) {
  const {from, to, grid, phraseBars, limit} = range
  const byBar = new Map<number, Attack[]>()
  for (const hit of attacks) {
    const bar = Math.floor(hit.at) + 1
    if (!byBar.has(bar)) byBar.set(bar, [])
    byBar.get(bar)!.push(hit)
  }
  const hits = (bar: number) => byBar.get(bar) ?? []
  const layers = (bar: number) => new Set(hits(bar).map(e => e.track))
  const slots = (start: number, length: number) => {
    const set = new Set<string>()
    for (let i = 0; i < length; i++) for (const e of hits(start + i)) {
      set.add(e.track + ':' + Math.round((e.at - start + 1) * grid))
    }
    return set
  }
  const phrases = []
  for (let bar = from; bar <= to; bar += phraseBars) {
    const size = Math.min(phraseBars, to - bar + 1)
    const now = slots(bar, size), prev = slots(bar - phraseBars, size)
    const shared = [...now].filter(key => prev.has(key)).length
    const union = now.size + prev.size - shared
    const tracks = new Set<string>()
    let count = 0
    for (let i = 0; i < size; i++) for (const hit of hits(bar + i)) { tracks.add(hit.track); count++ }
    phrases.push({from: bar, to: bar + size - 1, attacks: count, attacksPerBar: round(count / size),
      layers: tracks.size, similarityPct: bar > phraseBars && union ? round(shared * 100 / union) : null})
  }
  const boundaries = new Map(sections.map(s => [s.bar + 1, s.name]))
  const transitions = []
  let peakBar = from, emptyBars = 0
  for (let bar = from; bar <= to; bar++) {
    if (hits(bar).length > hits(peakBar).length) peakBar = bar
    if (!hits(bar).length) emptyBars++
    const before = layers(bar - 1), after = layers(bar)
    const entering = [...after].filter(t => !before.has(t)), leaving = [...before].filter(t => !after.has(t))
    if (boundaries.has(bar) || entering.length >= 3 || leaving.length >= 3) {
      transitions.push({bar, section: boundaries.get(bar), entering, leaving,
        previousAttacks: bar === 1 ? null : hits(bar - 1).length, attacks: hits(bar).length})
    }
  }
  return {peakBar: hits(peakBar).length ? peakBar : null, peakAttacks: hits(peakBar).length, barsWithoutAttacks: emptyBars,
    phraseCount: phrases.length, phrases: phrases.slice(0, limit), transitionCount: transitions.length, transitions: transitions.slice(0, limit)}
}

export function analyzeScore(events: Event[], range: Range, bpm: number, sections: Section[]) {
  const ids = new Set(range.tracks)
  const sorted = events.filter(e => e.at < range.to && ids.has(e.track)).sort((a,b) => a.at-b.at)
  const inRange = sorted.filter(e => e.at >= range.from - 1)
  const all = attacksOf(sorted).filter(e => e.at < range.to)
  const attacks = all.filter(e => e.at >= range.from - 1)
  const barMs = musicMath.stepMs(bpm, 1)
  return {
    from: range.from, to: range.to, bpm: round(bpm), barMs: round(barMs), events: inRange.length, attacks: attacks.length,
    collisions: collisions(attacks, range, barMs),
    harmony: harmony(sorted, range, barMs),
    groove: rhythm(attacks, range, barMs),
    momentum: momentum(all, range, sections),
  }
}

