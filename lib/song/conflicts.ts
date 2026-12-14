// SPDX-License-Identifier: AGPL-3.0-or-later
// Likely masking and percussion that steps on itself, from the score and from
// measurements of the source recordings. Time is in cycles (one 4/4 bar each).
// Nothing here renders audio or changes the song. Findings say where to listen,
// what may compete, how sure the evidence is and one change worth auditioning.

export type Kind = 'kick' | 'snare' | 'hat' | 'bass' | 'lead' | 'vox' | 'other'
export type Voice = {
  track: string, at: number, end: number, midi: number | null, db: number | null,
  kind: Kind, drum: string | null, sound: string | null, sample: boolean, hpf?: number,
  strokes?: {at: number, drum: string}[],
}
// A transient found inside a sample and mapped to song time. `marked` hits
// were already declared with drumSteps and must not be counted twice.
export type SourceHit = {track: string, sound: string, at: number, kind: 'kick' | 'snare' | 'hat' | 'other', tailMs: number, lowHz: number | null, marked: boolean}
export type Evidence = 'score' | 'source' | 'render'
export type Strength = 'strong' | 'moderate' | 'weak'
export type Place = {bar: number, beat: number}
export type Finding = {
  id: string, kind: string, evidence: Evidence, strength: Strength,
  tracks: string[], notes: string[], count: number, bars: number[], first: Place, examples: (Place & Record<string, number | string>)[],
  timingMs?: number[], levels?: Record<string, number | null>, hz?: number[],
  reason: string, uncertainty: string[], tryThis: string, check: {from: number, to: number, tracks: string[]},
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const noteName = (midi: number) => NAMES[((Math.round(midi) % 12) + 12) % 12] + (Math.floor(Math.round(midi) / 12) - 1)
export const hz = (midi: number) => Math.round(440 * 2 ** ((midi - 69) / 12))
const r1 = (x: number) => Math.round(x * 10) / 10
const db1 = (x: number | null) => x == null ? null : r1(x)
const place = (at: number): Place => ({bar: Math.floor(at + 1e-9) + 1, beat: Math.round((1 + 4 * (at - Math.floor(at + 1e-9))) * 100) / 100})
// Lowest note each interval stays clear at: the usual low-interval limits.
// Index is semitones (1 = minor second … 11 = major seventh).
const LIMIT = [0, 52, 51, 48, 46, 45, 47, 34, 43, 41, 41, 41]
export const lowLimit = (semitones: number) => semitones > 0 && semitones < 12 ? LIMIT[Math.round(semitones)] : null

// How many of the first eight partials of two notes land within 3%.
export function sharedPartials(a: number, b: number) {
  const fa = 2 ** ((a - 69) / 12), fb = 2 ** ((b - 69) / 12)
  let n = 0
  for (let i = 1; i <= 8; i++) for (let j = 1; j <= 8; j++) if (Math.abs(fa * i / (fb * j) - 1) < .03) { n++; break }
  return n
}

type Raw = Omit<Finding, 'id' | 'count' | 'bars' | 'first' | 'examples' | 'check' | 'strength'> & {at: number, key: string, example: Record<string, number | string>, weight: number}

// Group repeats of the same pair and pitch shape. Strength reflects repetition
// and the size of the measured difference, not a score.
function group(raw: Raw[], limit: number, rank: (r: Raw, count: number, rows: Raw[]) => Strength) {
  const groups = new Map<string, Raw[]>()
  for (const r of raw) {
    if (!groups.has(r.key)) groups.set(r.key, [])
    groups.get(r.key)!.push(r)
  }
  const order: Record<Strength, number> = {strong: 0, moderate: 1, weak: 2}
  const out: Finding[] = []
  for (const rows of groups.values()) {
    rows.sort((a, b) => a.at - b.at)
    const head = rows[0]
    const bars = [...new Set(rows.map(r => place(r.at).bar))]
    const strength = rank(head, rows.length, rows)
    const timing = rows.flatMap(r => r.timingMs ?? [])
    const oneSide = head.evidence === 'source' && head.kind.includes('inside sample') && rows.length >= 4 && (timing.every(t => t > 0) || timing.every(t => t < 0))
    out.push({
      id: '', kind: head.kind, evidence: head.evidence, strength, tracks: head.tracks, notes: head.notes,
      count: rows.length, bars: bars.slice(0, 24), first: place(head.at),
      examples: rows.slice(0, 4).map(r => ({...place(r.at), ...r.example})),
      ...(timing.length ? {timingMs: [Math.min(...timing), Math.max(...timing)].map(r1)} : {}),
      ...(head.levels ? {levels: head.levels} : {}), ...(head.hz ? {hz: head.hz} : {}),
      reason: head.reason + (rows.length > 1 && timing.length && Math.max(...timing) - Math.min(...timing) >= 1 ? ` Across ${rows.length} cases: ${r1(Math.min(...timing))} to ${r1(Math.max(...timing))} ms.` : ''),
      uncertainty: oneSide ? [`Every offset falls on the same side, so this reads as a deliberate lay-back or push. Hear it before changing anything.`, ...head.uncertainty] : head.uncertainty, tryThis: head.tryThis,
      check: {from: bars[0], to: Math.min(bars[0] + 1, bars[bars.length - 1]), tracks: head.tracks},
      _weight: rows.reduce((a, r) => a + r.weight, 0),
    } as Finding & {_weight: number})
  }
  out.sort((a, b) => order[a.strength] - order[b.strength] || (b as any)._weight - (a as any)._weight)
  return out.slice(0, limit).map((f, i) => {
    delete (f as any)._weight
    return {...f, id: f.evidence[0] + (i + 1)}
  })
}

function levelGap(a: Voice, b: Voice) {
  return a.db != null && b.db != null ? b.db - a.db : null
}

// Score pass: actual written lengths (clip, legato, dur, scoreSeconds already
// applied to `end`), register, close intervals, shared partials, level.
export function scoreConflicts(voices: Voice[], {barMs, from, to, limit = 8}: {barMs: number, from: number, to: number, limit?: number}) {
  const lo = from - 1, raw: Raw[] = []
  const pitched = voices.filter(v => v.midi != null && v.kind !== 'kick' && v.kind !== 'snare' && v.kind !== 'hat').sort((a, b) => a.at - b.at)
  const ms = (c: number) => c * barMs
  let checks = 0
  const buried = new WeakSet<Voice>()
  for (let i = 0; i < pitched.length; i++) {
    const a = pitched[i]
    for (let j = i + 1; j < pitched.length && pitched[j].at < a.end; j++) {
      if (++checks > 400000) break
      const b = pitched[j]
      const start = Math.max(b.at, lo), stop = Math.min(a.end, b.end, to)
      const shared = ms(stop - start)
      if (shared <= 0 || start >= to) continue
      const [x, y] = [a.midi!, b.midi!], low = Math.min(x, y), d = Math.abs(x - y)
      const sameTrack = a.track === b.track, together = Math.abs(a.at - b.at) * barMs < 15
      // Unisons and octaves struck together are doubling; a chord struck
      // together is a voicing. Leave both alone unless the voicing is deep.
      if (!sameTrack && together && (d < .01 || Math.abs(d - 12) < .01 || Math.abs(d - 24) < .01)) continue
      const tail = sameTrack && !together
      const swap = !sameTrack && a.track > b.track
      const pair = swap ? [b.track, a.track] : [a.track, b.track]
      const label = swap ? [noteName(y), noteName(x)] : [noteName(x), noteName(y)]
      const [first, second] = swap ? [b, a] : [a, b]
      // 1. Low notes accumulating: a held note still sounding under the next
      // low note, or two low parts within a small interval.
      const limit = lowLimit(d)
      // A high-pass above a note's fundamental takes that note out of the low register.
      const cut = (n: Voice) => n.hpf != null && n.hpf > hz(n.midi!) * 1.2
      if (limit != null && low < limit && !cut(a) && !cut(b)) {
        if (shared < 90) continue // a short note that clears in time
        raw.push({
          kind: tail ? 'low notes pile up' : sameTrack ? 'deep chord voicing' : 'low register clash', evidence: 'score', at: start,
          key: (tail ? 'pile ' : 'low ') + pair.join('+') + (tail ? '' : ' ' + d), tracks: [...new Set(pair)], notes: label,
          hz: [hz(x), hz(y)], timingMs: [r1(shared)], example: {heldMs: r1(shared), interval: d},
          levels: first.db != null || second.db != null ? Object.fromEntries([[first.track + ':' + label[0], db1(first.db)], [second.track + ':' + label[1], db1(second.db)]]) : undefined,
          reason: tail
            ? `${a.track} ${label[0]} is still held ${Math.round(shared)} ms into the next low note ${label[1]}, ${d} semitones away, under the ${noteName(limit)} limit for that interval.`
            : sameTrack
              ? `${label.join(' and ')} are voiced ${d} semitones apart with the lower note under ${noteName(limit)} (${hz(limit)} Hz), where that interval tends to blur.`
              : `${first.track} ${label[0]} and ${second.track} ${label[1]} overlap ${Math.round(shared)} ms, ${d} semitones apart with the lower note under ${noteName(limit)} (${hz(limit)} Hz), where that interval tends to blur.`,
          uncertainty: ['Score estimate: envelopes, filters and the instruments\' actual spectra are not included.', ...(sameTrack && together ? ['A deliberate low voicing can be the point.'] : [])],
          tryThis: tail
            ? `B: shorten ${a.track} so each note ends before the next (add .clip(.8), or lower an existing clip or legato). A: as written.`
            : sameTrack
              ? `B: raise the upper note of the ${a.track} voicing an octave in bar ${place(start).bar}. A: as written.`
              : (() => {
                const [lower, upper] = x < y ? [a, b] : [b, a]
                return upper.kind === 'bass' && lower.kind !== 'bass'
                  ? `B: end ${lower.track}'s ${noteName(lower.midi!)} before ${upper.track} enters, or drop it an octave. A: as written.`
                  : `B: play ${upper.track}'s ${noteName(upper.midi!)} an octave up (${noteName(upper.midi! + 12)}) in that passage, or high-pass it at ${Math.round(hz(upper.midi!) * 1.5)} Hz. A: as written.`
              })(),
          weight: shared / 100 + (limit - low) / 3,
        })
        continue
      }
      if (sameTrack) continue
      // 2. Close intervals in the middle register, held long enough to beat.
      if ((Math.abs(d - 1) < .01 || Math.abs(d - 13) < .01 || (Math.abs(d - 11) < .01 && low < 60)) && shared >= 120 && !together) {
        raw.push({
          kind: 'close interval held', evidence: 'score', at: start, key: 'close ' + pair.join('+') + ' ' + (d % 12),
          tracks: pair, notes: label, hz: [hz(x), hz(y)], timingMs: [r1(shared)], example: {heldMs: r1(shared)},
          reason: `${a.track} ${label[0]} and ${b.track} ${label[1]} hold a ${d % 12 === 1 ? 'semitone' : 'major seventh'} for ${Math.round(shared)} ms after the later note starts.`,
          uncertainty: ['Dissonance can be intended; check it against the harmony you want.', 'Score estimate only.'],
          tryThis: `B: end ${a.track}'s ${label[0]} as ${b.track} enters (.clip on that note, or rest). A: as written.`,
          weight: shared / 200,
        })
      }
      // 3. A quieter part in the same register under a louder sustained part.
      const gap = levelGap(a, b)
      const [quiet, loud] = gap != null && gap > 0 ? [a, b] : [b, a]
      if (gap != null && Math.abs(gap) >= 9 && d <= 12 && low >= 40 && shared >= 250 && !buried.has(quiet)) {
        buried.add(quiet)
        const partials = sharedPartials(x, y)
        const sameSource = quiet.sound != null && quiet.sound === loud.sound
        raw.push({
          kind: 'buried part', evidence: 'score', at: start, key: 'buried ' + quiet.track + '<' + loud.track,
          tracks: [quiet.track, loud.track], notes: [noteName(quiet.midi!), noteName(loud.midi!)],
          levels: {[quiet.track]: db1(quiet.db), [loud.track]: db1(loud.db)}, hz: [hz(quiet.midi!), hz(loud.midi!)],
          timingMs: [r1(shared)], example: {gapDb: r1(Math.abs(gap)), sharedPartials: partials, sameSource: sameSource ? 'yes' : 'no'},
          reason: `${quiet.track} sits ${r1(Math.abs(gap))} dB under ${loud.track} within an octave for ${Math.round(shared)} ms; ${partials} of their first eight partials coincide.`,
          uncertainty: ['Levels come from gain, velocity and postgain in the score. Mixer faders, filters, envelopes and the sources\' own loudness are not included.',
            ...(sameSource ? [] : [`${quiet.sound ?? quiet.track} and ${loud.sound ?? loud.track} are different sources, so their natural loudness can differ by more than this gap. A quiet decoration may be the intent.`])],
          tryThis: `B: raise ${quiet.track} 3 dB (multiply its gain by 1.41) in bars where it overlaps ${loud.track}. A: as written. Compare at matched loudness.`,
          weight: Math.abs(gap) / 3 + shared / 500,
        })
      }
    }
  }
  // 4. A note held across another track's chord change that is not in the new chord.
  const chords = new Map<string, Voice[]>()
  for (const v of pitched) {
    const key = v.track + '@' + v.at.toFixed(5)
    if (!chords.has(key)) chords.set(key, [])
    chords.get(key)!.push(v)
  }
  let lastChord = new Map<string, string>()
  for (const notes of [...chords.values()].sort((a, b) => a[0].at - b[0].at)) {
    const pcs = new Set(notes.map(n => Math.round(n.midi!) % 12))
    if (pcs.size < 3) continue
    const {track, at} = notes[0]
    const key = [...pcs].sort().join(',')
    const prev = lastChord.get(track)
    lastChord.set(track, key)
    if (!prev || prev === key || at < lo || at >= to) continue
    for (const held of pitched) {
      if (held.at >= at - 1e-6) break
      if (held.track === track || held.end <= at) continue
      const pc = Math.round(held.midi!) % 12
      if (pcs.has(pc)) continue
      const near = Math.min(...[...pcs].map(p => Math.min((pc - p + 12) % 12, (p - pc + 12) % 12)))
      const after = ms(Math.min(held.end, to) - at)
      if (near > 1 || after < 100) continue
      raw.push({
        kind: 'held across chord change', evidence: 'score', at, key: 'held ' + held.track + '>' + track,
        tracks: [held.track, track], notes: [noteName(held.midi!), notes.map(n => noteName(n.midi!)).join(' ')],
        timingMs: [r1(after)], example: {heldMs: r1(after)},
        reason: `${held.track} ${noteName(held.midi!)} rings ${Math.round(after)} ms into ${track}'s new chord, a semitone from a chord tone.`,
        uncertainty: ['A suspension or pedal can be intended.', 'Score estimate: release tails after the written end are not included.'],
        tryThis: `B: end ${held.track}'s note at the chord change (.clip so it stops by bar ${place(at).bar} beat ${place(at).beat}). A: as written.`,
        weight: after / 150,
      })
    }
  }
  // 5. Programmed drums of the same family on different tracks, a few ms apart.
  drumPairs(voices.filter(v => v.drum), barMs, lo, to, raw)
  return raw
}

function spread(xs: number[]) {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)
}

function family(d: string | null) {
  if (!d) return null
  if (/kick/.test(d)) return 'kick'
  if (/snare|clap|rim/.test(d)) return 'snare'
  return null
}

// Doubled drums (under 5 ms) and consistent flams are treated as intended.
// Inconsistent offsets of 5 to 40 ms smear the hit.
function drumPairs(drums: Voice[], barMs: number, lo: number, to: number, raw: Raw[]) {
  type Hit = {track: string, at: number, fam: string, db: number | null}
  const hits: Hit[] = []
  for (const v of drums) {
    const fam = family(v.drum)
    if (fam && v.at >= lo && v.at < to) hits.push({track: v.track, at: v.at, fam, db: v.db})
    for (const s of v.strokes ?? []) {
      const f = family(s.drum)
      if (f && s.at >= lo && s.at < to) hits.push({track: v.track, at: s.at, fam: f, db: v.db})
    }
  }
  hits.sort((a, b) => a.at - b.at)
  const pairs = new Map<string, {a: Hit, b: Hit, dt: number}[]>()
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
    const a = hits[i], b = hits[j], dt = (b.at - a.at) * barMs
    if (dt > 40) break
    if (a.track === b.track || a.fam !== b.fam || dt < 5) continue
    const key = a.fam + ' ' + [a.track, b.track].sort().join('+')
    if (!pairs.has(key)) pairs.set(key, [])
    pairs.get(key)!.push({a, b, dt})
  }
  for (const [key, rows] of pairs) {
    const offs = rows.map(r => r.dt)
    if (rows.length >= 3 && spread(offs) < 3) continue // a consistent flam
    for (const {a, b, dt} of rows) raw.push({
      kind: a.fam + ' smear', evidence: 'score', at: a.at, key, tracks: [a.track, b.track], notes: [a.fam, a.fam],
      timingMs: [r1(dt)], example: {offsetMs: r1(dt)},
      reason: `${a.track} and ${b.track} both hit a ${a.fam} ${Math.round(dt)} ms apart${rows.length > 1 ? ', with offsets that vary from hit to hit' : ''}. That reads as one blurred hit rather than a flam.`,
      uncertainty: ['A loose double can be the feel you want.', 'Score estimate: sample start silence is not included.'],
      tryThis: `B: move ${b.track} ${Math.round(dt)} ms earlier on those hits (.early(${r1(dt / barMs * 1000) / 1000})) or drop it there. A: as written.`,
      weight: rows.length,
    })
  }
}

// Source pass: hits found inside breaks and one-shots, mapped to song time,
// against programmed drums and bass on other tracks.
export function sourceConflicts(hits: SourceHit[], voices: Voice[], {barMs, from, to}: {barMs: number, from: number, to: number}) {
  const lo = from - 1, raw: Raw[] = []
  // Where a programmed drum's own sample was measured, use its audible onset,
  // not the scheduled time: many one-shots start with a few ms of silence.
  const onsets = new Map<string, number[]>()
  for (const h of hits) if (h.marked) {
    if (!onsets.has(h.track)) onsets.set(h.track, [])
    onsets.get(h.track)!.push(h.at)
  }
  const heard = (track: string, at: number) => onsets.get(track)?.find(t => t >= at - 1e-6 && (t - at) * barMs <= 40) ?? at
  const drums = voices.flatMap(v => {
    const out: {track: string, at: number, fam: string}[] = []
    const f = family(v.drum)
    if (f) out.push({track: v.track, at: heard(v.track, v.at), fam: f})
    for (const s of v.strokes ?? []) { const g = family(s.drum); if (g) out.push({track: v.track, at: heard(v.track, s.at), fam: g}) }
    return out
  }).sort((a, b) => a.at - b.at)
  const bass = voices.filter(v => v.kind === 'bass' && v.midi != null && v.midi < 52).sort((a, b) => a.at - b.at)
  const windowBars = 40 / barMs
  let drumLo = 0, bassLo = 0
  for (const h of [...hits].sort((a, b) => a.at - b.at)) {
    if (h.marked || h.at < lo || h.at >= to || (h.kind !== 'snare' && h.kind !== 'kick')) continue
    while (drumLo < drums.length && drums[drumLo].at < h.at - windowBars) drumLo++
    for (let k = drumLo; k < drums.length && drums[k].at <= h.at + windowBars; k++) {
      const d = drums[k]
      if (d.track === h.track || d.fam !== h.kind) continue
      const dt = (d.at - h.at) * barMs
      if (Math.abs(dt) < 5) continue // doubled on purpose, or close enough to fuse
      raw.push({
        kind: h.kind + ' inside sample vs programmed', evidence: 'source', at: h.at,
        key: 'src ' + h.kind + ' ' + h.track + '+' + d.track, tracks: [h.track, d.track], notes: [h.sound, h.kind],
        timingMs: [r1(dt)], example: {offsetMs: r1(dt)},
        reason: `A ${h.kind} inside ${h.sound} (${h.track}) lands ${Math.abs(Math.round(dt))} ms ${dt > 0 ? 'before' : 'after'} the programmed ${h.kind} on ${d.track}.`,
        uncertainty: ['Measured from the source file and mapped through begin, end, speed, pitch and reversal; effects and envelopes are not included.', 'Transient type is a band-energy guess.'],
        tryThis: `B: drop the programmed ${d.track} ${h.kind} on those beats, or shift it ${Math.round(-dt)} ms to sit on the break's hit. A: as written.`,
        weight: 1,
      })
    }
    if (h.kind === 'kick' && h.tailMs >= 150 && h.lowHz) {
      while (bassLo < bass.length && bass[bassLo].end <= h.at) bassLo++
      for (let k = bassLo; k < bass.length && bass[k].at <= h.at + .002; k++) {
        const b = bass[k]
        if (b.end <= h.at + 30 / barMs || b.track === h.track) continue
        const f = hz(b.midi!)
        if (Math.abs(Math.log2(f / h.lowHz)) > 1) continue
        raw.push({
          kind: 'kick tail over bass', evidence: 'source', at: h.at, key: 'tail ' + h.track + '+' + b.track,
          tracks: [h.track, b.track], notes: [h.sound, noteName(b.midi!)], hz: [h.lowHz, f], timingMs: [r1(h.tailMs)],
          example: {tailMs: r1(h.tailMs), kickHz: h.lowHz, bassHz: f},
          reason: `The kick in ${h.sound} rings ${Math.round(h.tailMs)} ms at about ${h.lowHz} Hz while ${b.track} holds ${noteName(b.midi!)} (${f} Hz).`,
          uncertainty: ['A shared downbeat is normal; this is only worth hearing because the tail and the bass share a register.'],
          tryThis: `B: shorten the kick (.end or .release on ${h.track}) so it decays within 120 ms. A: as written.`,
          weight: h.tailMs / 200,
        })
        break
      }
    }
  }
  return raw
}

export function rankConflicts(raw: Raw[], limit = 8) {
  return group(raw, limit, (r, count, rows) => {
    if (r.kind === 'buried part') return r.example.sameSource !== 'yes' ? 'weak' : (r.example.gapDb as number) >= 12 && count >= 2 ? 'strong' : 'moderate'
    if (r.kind === 'low notes pile up' || r.kind === 'low register clash') return count >= 3 ? 'strong' : count >= 2 ? 'moderate' : 'weak'
    if (r.kind.includes('inside sample')) {
      const t = rows.flatMap(x => x.timingMs ?? [])
      if (count >= 4 && (t.every(x => x > 0) || t.every(x => x < 0))) return 'weak'
      return count >= 3 ? 'strong' : 'moderate'
    }
    if (r.kind === 'deep chord voicing' || r.kind === 'kick tail over bass') return count >= 4 ? 'moderate' : 'weak'
    return count >= 3 ? 'moderate' : 'weak'
  })
}

// Map a transient at `sourceMs` in the original file into song time.
// rate is the playback rate superdough uses (speed, transpose, unit "c").
export function mapSourceTime(sourceMs: number, {at, cps, begin = 0, end = 1, rate, reverse = false, durationMs, stopAt}: {
  at: number, cps: number, begin?: number, end?: number, rate: number, reverse?: boolean, durationMs: number, stopAt?: number,
}) {
  if (!(rate > 0)) return null
  const pos = reverse ? durationMs - sourceMs : sourceMs
  const start = begin * durationMs, stop = end * durationMs
  if (pos < start - 1e-6 || pos >= stop) return null
  const songAt = at + (pos - start) / rate / 1000 * cps
  if (stopAt != null && songAt >= stopAt) return null
  return songAt
}
