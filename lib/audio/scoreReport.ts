// SPDX-License-Identifier: AGPL-3.0-or-later
import {getTrackPattern, internals, scoreSnapshot} from './engine'
import {drumReport} from '../stage/drumReport'
import {COARSE, hitOf, silentHap} from '../stage/hits'
import {parseMeta} from '../song/parse'
import {analyzeScore, options, scoreNote, type ScoreOptions, type Event} from '../song/scoreAnalysis'
import {sampleInventory} from './scoreSamples'
import {mapSourceTime, rankConflicts, scoreConflicts, sourceConflicts, type Kind, type SourceHit, type Voice} from '../song/conflicts'
import {transientsFor} from './transients'

export type ReportOptions = ScoreOptions & {inspect?: boolean}

export async function scoreReport(code: string, input: ReportOptions, checkDraft: () => void) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Pass analysis options as an object')
  if (input.inspect !== undefined && typeof input.inspect !== 'boolean') throw new Error('inspect must be a boolean')
  const current = await scoreSnapshot(code)
  const check = () => { current.check(); checkDraft() }
  const meta = parseMeta(code)
  const range = options(input, meta.bars, current.ids)
  const {webaudio, sounds} = internals()
  await sounds
  check()
  const samples = sampleInventory(webaudio, range.limit, input.inspect === true)
  const events: Event[] = []
  const voices: Voice[] = []
  const custom = new Set<string>()
  const sliced: {track: string, at: number, end: number, value: any, bank: any, strokes: number[], tagged: boolean, stepCycles: number}[] = []
  const drums = drumReport(range.from - 1)
  const start = Math.max(0, range.from - 1 - range.phraseBars)
  let strokeCount = 0
  let yieldAt = performance.now() + 5
  for (const track of range.tracks) {
    const pattern = getTrackPattern(track)
    for (let a = start; a < range.to; a += 4) {
      if (performance.now() >= yieldAt) {
        await new Promise(resolve => setTimeout(resolve, 0))
        check()
        yieldAt = performance.now() + 5
      }
      const end = Math.min(range.to, a + 4)
      const haps = pattern.queryArc(a, end, {_cps: current.cps}).slice().sort((x, y) => x.whole?.begin - y.whole?.begin)
      for (const h of haps) {
        if (!h.whole || h.value == null) continue
        const at = +h.whole.begin, until = +h.whole.end
        if (!Number.isFinite(at) || !Number.isFinite(until) || at < 0 || at >= end || until <= a) continue
        if (!h.hasOnset() && !(a === start && at < start)) continue
        if (silentHap(h.value) || h.value.velocity === 0) continue
        if (events.length + strokeCount >= 100000) throw new Error('Over 100,000 events. Select fewer bars or tracks.')
        const v = h.value, source = v.pluginSource ?? v
        const midi = scoreNote(v)
        // The whole span is the pattern slot. Strudel applies dur, clip and
        // legato to the scheduled duration, also used by the stage drummer.
        const duration = +h.duration
        const heldUntil = Number.isFinite(v.scoreSeconds) && v.scoreSeconds > 0
          ? at + v.scoreSeconds * current.cps : +h.endClipped
        const event: Event = {track, at, end: heldUntil, midi}
        const steps = v.drumSteps
        if (Array.isArray(steps) && steps.length <= 32 && duration > 0) {
          for (let i = 1; i < steps.length; i++) {
            if (typeof steps[i] !== 'string' || !Object.hasOwn(COARSE, steps[i])) continue
            const stroke = at + duration * i / steps.length
            if (stroke >= range.to) break
            event.strokes ??= []
            event.strokes.push(stroke)
            strokeCount++
          }
        }
        events.push(event)
        const hit = hitOf(track, v)
        const kind = (['kick', 'snare', 'hat', 'vox', 'bass', 'lead'].includes(hit.kind) ? hit.kind : 'other') as Kind
        const level = [v.gain, v.velocity, v.postgain].reduce((a, x) => a * (typeof x === 'number' && x >= 0 ? x : 1), 1)
        const strokes = event.strokes?.map((s, i) => ({at: s, drum: String(steps[i + 1] ?? '')})).filter(s => s.drum)
        voices.push({track, at, end: heldUntil, midi, db: level > 0 ? 20 * Math.log10(level) : null, kind, drum: hit.drum,
          sound: typeof source.s === 'string' ? source.s : null, sample: !!source.s && midi == null, ...(typeof v.hcutoff === 'number' ? {hpf: v.hcutoff} : {}), ...(strokes?.length ? {strokes} : {})})
        const map = webaudio.soundMap.get()
        const rawKey = typeof source.s === 'string' ? (source.bank ? source.bank + '_' + source.s : source.s) : ''
        const lowerKey = rawKey.toLowerCase()
        const resolvedKey = Object.hasOwn(map, lowerKey) ? lowerKey : Object.hasOwn(map, rawKey) ? rawKey : lowerKey
        const entry = rawKey ? map[resolvedKey] : null
        const isSlice = (source.begin != null || source.end != null) && duration < 1
        if (entry && !entry.data?.samples && midi == null && typeof source.s === 'string' && custom.size < 24) custom.add(source.s)
        if (entry?.data?.samples && (hit.drum || event.strokes?.length || isSlice) && at >= range.from - 1 && sliced.length < 20000) {
          sliced.push({track, at, end: heldUntil, value: {...source, s: resolvedKey}, bank: entry.data.samples,
            strokes: event.strokes ?? [], tagged: !!hit.drum, stepCycles: duration / Math.max(1, Array.isArray(steps) ? steps.length : 1)})
        }
        if (at >= range.from - 1) {
          drums.add(track, v, at, at / current.cps)
          samples.add(track, at, source.s != null ? source : {s: midi == null ? null : 'triangle'})
        }
      }
    }
  }
  const report = analyzeScore(events, range, current.cps * 240, meta.sections)
  const inventory = await samples.finish(check)
  check()
  const hits = await sourceHits(webaudio, sliced, current.cps, input.inspect === true, check)
  const where = {barMs: report.barMs, from: range.from, to: range.to}
  const findings = rankConflicts([...scoreConflicts(voices, where), ...sourceConflicts(hits.hits, voices, where)], Math.min(range.limit, 12))
  const pitchless = [...new Set(voices.filter(v => v.midi == null && !v.drum && v.kind !== 'vox').map(v => v.track))]
  const conflicts = {findings, sources: {...hits.summary, ...(custom.size ? {customVoices: [...custom], customNote: 'These sounds are functions that schedule their own audio. Their pitch, level and inner hits are invisible here; checkConflict renders them.'} : {})},
    unknown: pitchless.length ? {tracks: pitchless, note: 'Pitch unknown for these tracks (samples without note, or custom voices without scoreMidi). Low-register and close-interval checks skip them.'} : null,
    scope: 'score: written notes, lengths after clip/legato/dur/scoreSeconds, and gain×velocity×postgain. source: transients measured in the sample files, mapped through begin, end, speed, pitch and reversal. Neither includes mixer faders, effects or envelopes. Confirm a finding with oneTwentyEight.checkConflict(id), then hear it.'}
  return {...report, declaredBpm: meta.bpm, drums: drums.result(), samples: inventory, conflicts, scope: 'Scheduled events in source. Mixer overrides, envelopes, effects and unmarked sample hits are excluded.'}
}


// Map transients inside each played slice to song time. By default only
// buffers already decoded for playback are measured; inspect decodes the rest.
async function sourceHits(wa, sliced, cps: number, inspect: boolean, check: () => void) {
  const hits: SourceHit[] = [], measured = new Set<string>(), skipped = new Set<string>()
  let decoded = 0
  for (const e of sliced) {
    let info
    try { info = wa.getSampleInfo(e.value, e.bank) } catch { continue }
    if (!info?.url) continue
    let buffer = wa.getCachedBuffer?.(info.url.replace('#', '%23'))
    if (!buffer && inspect && decoded < 24) {
      check()
      try { buffer = (await wa.getSampleBuffer(e.value, e.bank)).buffer; decoded++ } catch {}
    }
    if (!buffer) { skipped.add(e.value.s); continue }
    measured.add(e.value.s)
    const channels = Array.from({length: Math.min(2, buffer.numberOfChannels)}, (_, i) => buffer.getChannelData(i))
    const {durationMs, hits: found} = transientsFor(info.url, channels, buffer.sampleRate)
    const rate = info.playbackRate * (e.value.unit === 'c' ? buffer.duration : 1)
    const natural = e.value.clip == null && e.value.loop == null && e.value.release == null
    const near = (at: number, t: number) => Math.abs(at - t) <= Math.max(e.stepCycles * .4, 35 / 1000 * cps)
    for (const t of found) {
      const at = mapSourceTime(t.ms, {at: e.at, cps, begin: e.value.begin, end: e.value.end, rate, reverse: e.value.speed < 0, durationMs, stopAt: natural ? undefined : e.end})
      if (at == null) continue
      const marked = (e.tagged && near(at, e.at)) || e.strokes.some((s: number) => near(at, s))
      hits.push({track: e.track, sound: e.value.s, at, kind: t.kind, tailMs: t.tailMs / rate, lowHz: t.lowHz && Math.round(t.lowHz * rate), marked})
      if (hits.length > 50000) break
    }
  }
  return {hits, summary: {measured: [...measured].slice(0, 24), notMeasured: [...skipped].slice(0, 24),
    ...(skipped.size && !inspect ? {hint: 'Some sounds were not decoded yet. Play the passage once or pass inspect:true to measure them.'} : {}),
    unmarkedHits: hits.filter(h => !h.marked).length, markedHits: hits.filter(h => h.marked).length}}
}
