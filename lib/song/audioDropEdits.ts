// SPDX-License-Identifier: AGPL-3.0-or-later
import {parseMeta, splitTracks, titleCase} from './parse.ts'

export type AudioDropMode = 'oneshot' | 'loop' | 'slice' | 'stem'

export type DroppedAudio = {
  key: string
  name: string
  duration: number
  bank?: string
}

export type AudioClipClassification = {
  mode: AudioDropMode
  bars: number
  slices: number
}

const LOOP_LENGTHS = [1, 2, 4, 8]

export function classifyAudioClip(duration: number, bpm = 120): AudioClipClassification {
  const safeBpm = Number.isFinite(bpm) && bpm >= 40 && bpm <= 240 ? bpm : 120
  const safeDur = Number.isFinite(duration) && duration > 0 ? duration : 0.5
  const barSec = 240 / safeBpm
  const rawBars = safeDur / barSec

  // Short hits (< 1.6s or < 0.72 bars) are one-shots.
  if (safeDur <= 1.6 || rawBars < 0.72) {
    return {mode: 'oneshot', bars: 1, slices: 8}
  }

  // Medium clips up to ~9.5 bars lock cleanly to the nearest musical power-of-2 bar length.
  if (rawBars <= 9.5) {
    let best = LOOP_LENGTHS[0]
    let bestErr = Infinity
    for (const candidate of LOOP_LENGTHS) {
      const err = Math.abs(rawBars - candidate) / candidate
      if (err < bestErr) { best = candidate; bestErr = err }
    }
    return {mode: 'loop', bars: best, slices: best >= 4 ? 16 : 8}
  }

  // Long recordings (> ~9.5 bars) become seekable bar-sliced stems.
  const bars = Math.max(2, Math.min(64, Math.round(rawBars)))
  return {mode: 'stem', bars, slices: 16}
}

function trackLabel(name: string) {
  let id = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'audio'
  if (/^\d/.test(id)) id = 'a_' + id
  return id
}

function barSequence(count: number) {
  return Array.from({length: count}, (_, i) => i).join(' ')
}

export function audioExpression(
  sound: DroppedAudio,
  opts: {bpm?: number, totalBars?: number, bar?: number, mode?: AudioDropMode} = {},
): {expr: string, mode: AudioDropMode, bars: number} {
  const bpm = opts.bpm ?? 120
  const totalBars = Math.max(1, opts.totalBars ?? 16)
  const startBar = Math.max(1, Math.min(totalBars, Math.floor(opts.bar ?? 1)))
  const info = classifyAudioClip(sound.duration, bpm)
  const mode = opts.mode ?? info.mode
  const bank = sound.bank ? `.bank("${sound.bank}")` : ''
  const src = `s("${sound.key}")${bank}`

  let core: string
  let clipBars = info.bars
  if (mode === 'oneshot') {
    core = startBar > 1 ? src : `s("${sound.key} ~ ~ ~")${bank}`
    clipBars = 1
  } else if (mode === 'slice') {
    const n = info.slices
    core = `${src}.splice(${n}, "${barSequence(n)}")`
  } else if (mode === 'stem') {
    const n = Math.max(2, info.bars)
    core = `${src}.splice(${n}, "<${barSequence(n)}>")`
    clipBars = n
  } else {
    // loop
    core = `${src}.loopAt(${info.bars})`
  }

  const expr = startBar > 1
    ? `arrange([${startBar - 1}, silence], [${mode === 'oneshot' ? 1 : Math.max(clipBars, totalBars - (startBar - 1))}, ${core}]).gain(.85)`
    : `${core}.gain(.85)`

  return {expr, mode, bars: clipBars}
}

export function addAudioDropTrack(
  code: string,
  sound: DroppedAudio,
  opts: {bar?: number, mode?: AudioDropMode} = {},
) {
  const meta = parseMeta(code, 'song')
  const ids = new Set(splitTracks(code).map(t => t.id))
  const baseId = trackLabel(sound.name || sound.key)
  let id = baseId
  let n = 2
  while (ids.has(id)) id = `${baseId}${n++}`
  const {expr, mode, bars} = audioExpression(sound, {
    bpm: meta.bpm,
    totalBars: meta.bars,
    bar: opts.bar,
    mode: opts.mode,
  })
  const title = titleCase(id)
  const block = `// ${title}\n${id}: ${expr}`
  const prefix = code.trimEnd()
  return {
    code: (prefix ? prefix + '\n\n' : '') + block + '\n',
    id,
    title,
    mode,
    bars,
  }
}

export function rewriteAudioDropTrack(
  code: string,
  trackId: string,
  sound: DroppedAudio,
  opts: {bar?: number, mode: AudioDropMode},
) {
  const meta = parseMeta(code, 'song')
  const track = splitTracks(code).find(t => t.id === trackId)
  if (!track) return null
  const {expr, mode, bars} = audioExpression(sound, {
    bpm: meta.bpm,
    totalBars: meta.bars,
    bar: opts.bar,
    mode: opts.mode,
  })
  const title = track.name || titleCase(trackId)
  const block = `// ${title}\n${trackId}: ${expr}`
  return {
    code: code.slice(0, track.start) + block + code.slice(track.end),
    mode,
    bars,
  }
}
