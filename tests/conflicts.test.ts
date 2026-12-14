// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {mapSourceTime, rankConflicts, scoreConflicts, sourceConflicts, type SourceHit, type Voice} from '../lib/song/conflicts.ts'
import {compareStems, findTransients} from '../lib/audio/transients.ts'

const barMs = 2000 // 120 BPM
const where = {barMs, from: 1, to: 8}
const v = (track: string, at: number, end: number, midi: number | null, extra: Partial<Voice> = {}): Voice =>
  ({track, at, end, midi, db: 0, kind: midi != null && midi < 48 ? 'bass' : 'lead', drum: null, sound: null, sample: false, ...extra})
const drum = (track: string, at: number, d: string, extra: Partial<Voice> = {}): Voice =>
  ({track, at, end: at + .05, midi: null, db: 0, kind: d === 'kick' ? 'kick' : 'snare', drum: d, sound: d, sample: true, ...extra})
const find = (voices: Voice[], hits: SourceHit[] = []) =>
  rankConflicts([...scoreConflicts(voices, where), ...sourceConflicts(hits, voices, where)])

test('a buried piano under a louder pad in the same register is flagged, with levels', () => {
  const voices: Voice[] = []
  for (let bar = 0; bar < 3; bar++) {
    for (const m of [60, 64, 67]) voices.push(v('pad', bar, bar + 1, m, {db: 0, sound: 'keys'}))
    voices.push(v('piano', bar + .25, bar + .75, 65, {db: -16, sound: 'keys'}))
  }
  const [f] = find(voices)
  assert.equal(f.kind, 'buried part')
  assert.deepEqual(f.tracks, ['piano', 'pad'])
  assert.equal(f.strength, 'strong')
  assert.equal(f.count, 3)
  assert.match(f.tryThis, /raise piano 3 dB/)
  assert.equal(f.evidence, 'score')
  // A different source at the same score gap is only a weak lead: its own loudness is unknown.
  const other = find(voices.map(x => x.track === 'piano' ? {...x, sound: 'harp'} : x)).find(x => x.kind === 'buried part')!
  assert.equal(other.strength, 'weak')
  assert.match(other.uncertainty.join(' '), /different sources/)
  // Same levels: nothing buried.
  assert.equal(find(voices.map(x => ({...x, db: 0}))).filter(x => x.kind === 'buried part').length, 0)
})

test('a low note that clears in time is left alone; one that keeps ringing is flagged', () => {
  const clears = [v('bass', 0, .27, 36), v('bass', .25, .5, 38)] // 40 ms overlap
  assert.equal(find(clears).length, 0)
  const rings = [v('bass', 0, .45, 36), v('bass', .25, .5, 38), v('bass', 1, 1.45, 36), v('bass', 1.25, 1.5, 38)]
  const [f] = find(rings)
  assert.equal(f.kind, 'low notes pile up')
  assert.deepEqual(f.notes, ['C2', 'D2'])
  assert.equal(f.count, 2)
  assert.equal(f.timingMs![0], 400)
  assert.match(f.tryThis, /clip/)
})

test('intentional layering: doubled unisons, octaves, chords and a steady flam get room', () => {
  const layered = [
    v('strings', 0, 1, 48), v('pad', 0, 1, 60), v('pad', 0, 1, 64), v('pad', 0, 1, 67), v('choir', 0, 1, 60),
    drum('kit', 0, 'snare'), drum('clap', 0 + 2 / barMs, 'clap'),
    ...[1, 2, 3].flatMap(b => [drum('kit', b + .25, 'snare'), drum('flam', b + .25 + 15 / barMs, 'snare')]),
  ]
  assert.deepEqual(find(layered), [])
  // The same pair with drifting offsets reads as a smear.
  const loose = [1, 2, 3].flatMap((b, i) => [drum('kit', b + .25, 'snare'), drum('flam', b + .25 + [8, 22, 31][i] / barMs, 'snare')])
  const [f] = find(loose)
  assert.equal(f.kind, 'snare smear')
  assert.deepEqual(f.timingMs, [8, 31])
})

test('low-interval limits: a third at F#3 is a chord, a third at C2 is mud, a fifth over F1 blurs', () => {
  assert.deepEqual(find([v('glass', 0, 1, 57), v('pad', 0, 1, 54)]), [])
  assert.equal(find([v('a', 0, 1, 39), v('b', 0, 1, 36)])[0].kind, 'low register clash')
  assert.equal(find([v('a', 0, 1, 36), v('b', 0, 1, 29)])[0].notes.join(' '), 'C2 F1')
  assert.deepEqual(find([v('a', 0, 1, 43), v('b', 0, 1, 36)]), [])
  // The same fifth over F1 with the upper part high-passed above its fundamental.
  assert.deepEqual(find([v('a', 0, 1, 36, {hpf: 91}), v('b', 0, 1, 29)]), [])
  assert.match(find([v('piano', 0, 1, 36, {kind: 'lead'}), v('bass', 0, 1, 29, {kind: 'bass'})])[0].tryThis, /piano's C2 an octave up/)
})

test('a clean groove has nothing to flag', () => {
  const groove: Voice[] = []
  for (let b = 0; b < 4; b++) {
    groove.push(drum('kick', b, 'kick'), drum('kick', b + .5, 'kick'), drum('snare', b + .25, 'snare'), drum('snare', b + .75, 'snare'))
    groove.push(v('bass', b, b + .2, 36), v('bass', b + .5, b + .7, 43), v('keys', b, b + 1, 60), v('keys', b, b + 1, 64), v('keys', b, b + 1, 67))
  }
  assert.deepEqual(find(groove), [])
})

test('a snare inside a chopped break against a programmed snare; marked strokes and tight doubles are not counted', () => {
  const programmed = [1, 2, 3].map(b => drum('snare', b + .25, 'snare'))
  const hit = (at: number, marked = false): SourceHit => ({track: 'break', sound: 'amen', at, kind: 'snare', tailMs: 120, lowHz: null, marked})
  const off = [1, 2, 3].map((b, i) => hit(b + .25 + [-18, 14, -9][i] / barMs))
  const [f] = find(programmed, off)
  assert.equal(f.evidence, 'source')
  assert.equal(f.kind, 'snare inside sample vs programmed')
  assert.equal(f.count, 3)
  assert.equal(f.strength, 'strong')
  assert.deepEqual(f.timingMs, [-14, 18])
  // Always on the same side, many times: a lay-back. Still listed, ranked weak.
  const late = [1, 2, 3, 4, 5].map(b => drum('snare', b + .25, 'snare'))
  const lay = find(late, [1, 2, 3, 4, 5].map((b, i) => hit(b + .25 - (6 + 2 * i) / barMs)))[0]
  assert.equal(lay.strength, 'weak')
  assert.match(lay.uncertainty[0], /lay-back/)
  assert.deepEqual(find(programmed, off.map(h => ({...h, marked: true}))), [])
  assert.deepEqual(find(programmed, [1, 2, 3].map(b => hit(b + .25 - 2 / barMs))), [])
})

test('a shared downbeat alone is weak; a long kick tail on the bass register is worth a listen', () => {
  const bass = [v('bass', 0, 1, 33), v('bass', 1, 2, 33)]
  const short: SourceHit[] = [0, 1].map(at => ({track: 'break', sound: 'amen', at, kind: 'kick', tailMs: 80, lowHz: 55, marked: false}))
  assert.deepEqual(find(bass, short), [])
  const [f] = find(bass, short.map(h => ({...h, tailMs: 260})))
  assert.equal(f.kind, 'kick tail over bass')
  assert.equal(f.strength, 'weak')
})

test('source positions map back through begin, speed, pitch and reversal', () => {
  const base = {at: 4, cps: .5, durationMs: 2000}
  assert.equal(mapSourceTime(500, {...base, rate: 1}), 4.25)
  assert.equal(mapSourceTime(500, {...base, rate: 2}), 4.125)
  assert.equal(mapSourceTime(500, {...base, rate: 1, begin: .5}), null)
  assert.equal(mapSourceTime(1500, {...base, rate: 1, begin: .5}), 4.25)
  assert.equal(mapSourceTime(1500, {...base, rate: 1, reverse: true}), 4.25)
  assert.equal(mapSourceTime(1500, {...base, rate: 1, stopAt: 4.5}), null)
})

function synth(rate: number, seconds: number, hits: [number, 'kick' | 'snare' | 'hat'][]) {
  const x = new Float32Array(rate * seconds)
  let seed = 1
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (const [t, kind] of hits) {
    const s = Math.round(t * rate)
    for (let i = 0; s + i < x.length; i++) {
      const e = Math.exp(-i / rate * (kind === 'kick' ? 12 : kind === 'snare' ? 25 : 90))
      x[s + i] += kind === 'kick' ? .9 * e * Math.sin(2 * Math.PI * 55 * i / rate) : kind === 'snare'
        ? .5 * e * (noise() * .8 + .3 * Math.sin(2 * Math.PI * 200 * i / rate)) : .4 * e * (noise() - (x[s + i - 1] ?? 0) * .9)
    }
  }
  return x
}

test('transients inside a break are found, typed and timed', () => {
  const rate = 22050
  const found = findTransients(synth(rate, 2, [[0, 'kick'], [.5, 'snare'], [.75, 'hat'], [1, 'kick'], [1.5, 'snare']]), rate)
  assert.deepEqual(found.map(t => t.kind), ['kick', 'snare', 'hat', 'kick', 'snare'])
  for (const [i, ms] of [0, 500, 750, 1000, 1500].entries()) assert.ok(Math.abs(found[i].ms - ms) <= 8, `hit ${i} at ${found[i].ms}`)
  assert.ok(found[0].lowHz! > 40 && found[0].lowHz! < 75)
  assert.ok(found[0].tailMs > found[2].tailMs)
})

test('stem comparison reports shared bands, transient overlap and cancellation', () => {
  const rate = 22050, n = rate
  const a = Float32Array.from({length: n}, (_, i) => Math.sin(2 * Math.PI * 100 * i / rate) * .5)
  const same = compareStems(a, a.slice(), rate, ['bass', 'synth'])
  assert.ok(same.sharedBands.some(b => b.hz >= 80 && b.hz <= 125))
  assert.ok(Math.abs(same.sumVsSeparateDb.full - 3) < .2)
  const flipped = compareStems(a, a.map(x => -x), rate, ['bass', 'synth'])
  assert.ok(flipped.sumVsSeparateDb.under250Hz < -40)
  const quiet = compareStems(a.map(x => x * .01), Float32Array.from({length: n}, (_, i) => Math.sin(2 * Math.PI * 110 * i / rate) * .5), rate, ['piano', 'pad'])
  assert.ok(quiet.maskedBands.some(b => b.under === 'piano'))
  const k = synth(rate, 1, [[.1, 'kick'], [.6, 'kick']]), s = synth(rate, 1, [[.11, 'snare'], [.9, 'snare']])
  assert.equal(compareStems(k, s, rate, ['kick', 'snare']).transientOverlaps.length, 1)
})

test('a programmed snare with silence at its start is compared at its audible onset', () => {
  const programmed = [1, 2, 3].map(b => drum('snare', b + .25, 'snare'))
  const own: SourceHit[] = [1, 2, 3].map(b => ({track: 'snare', sound: 'sd', at: b + .25 + 11 / barMs, kind: 'snare', tailMs: 90, lowHz: null, marked: true}))
  const breakHits: SourceHit[] = [1, 2, 3].map(b => ({track: 'break', sound: 'amen', at: b + .25 + 9 / barMs, kind: 'snare', tailMs: 120, lowHz: null, marked: false}))
  assert.equal(find(programmed, breakHits).length, 1)
  assert.deepEqual(find(programmed, [...own, ...breakHits]), [])
})
