// SPDX-License-Identifier: AGPL-3.0-or-later
import {analyser} from '../video/signal.ts'

// Inspect the unprocessed recording only. This never starts a voice or renders
// a pattern. Keep the decoded buffer inside the page.
export function describeRecording(channels: Float32Array[], rate: number) {
  const frames = Math.min(channels[0].length, rate * 12)
  const hop = Math.max(1, Math.round(rate * .005))
  const power = new Float64Array(Math.ceil(frames / hop))
  let peak = 0, loudest = 0
  for (const ch of channels) for (let i = 0; i < frames; i++) {
    peak = Math.max(peak, Math.abs(ch[i]))
    power[Math.floor(i / hop)] += ch[i] ** 2
  }
  for (let i = 1; i < power.length; i++) if (power[i] > power[loudest]) loudest = i
  const ms = (i: number) => Math.round(i * hop * 1000 / rate)
  const attacksMs: number[] = []
  let prior = 0, last = -10
  for (let i = 0; i < power.length; i++) {
    if (power[i] > Math.max(power[loudest] * .005, prior * 4) && i - last >= 8) {
      attacksMs.push(ms(i))
      last = i
    }
    prior = prior * .75 + .25 * power[i]
  }
  const strongestHz = channels.map(ch => {
    const {spec} = analyser(ch, ch, rate)((loudest + .5) * hop / rate)
    const index = spec.indexOf(Math.max(...spec))
    return spec[index] ? Math.round(45 * 320 ** (index / 127)) : null
  })
  return {durationMs: Math.round(channels[0].length * 1000 / rate), scannedMs: Math.round(frames * 1000 / rate),
    peakDbFS: peak ? Math.round(200 * Math.log10(peak)) / 10 : null,
    attacksMs: attacksMs.slice(0, 24), attackCount: attacksMs.length, strongestHz}
}

type Source = {s?: string, bank?: string, n?: number, begin?: number, end?: number, speed?: number}
type Row = {
  sound: string, type: string, registered: boolean, tracks: Set<string>, hits: number,
  firstBar: number, variants: Set<number>, slices: Set<string>
}

export function sampleInventory(wa, limit: number, inspect: boolean) {
  const map = wa.soundMap.get()
  const rows = new Map<string, Row>()
  const files = new Map<string, {sound: string, variant: number, src: Source}>()
  let skipped = false
  return {
    add(track: string, at: number, src: Source) {
      if (typeof src.s !== 'string') return
      const raw = src.bank ? src.bank + '_' + src.s : src.s
      const lower = raw.toLowerCase()
      const entry = Object.hasOwn(map, lower) ? map[lower] : Object.hasOwn(map, raw) ? map[raw] : null
      const key = Object.hasOwn(map, lower) ? lower : Object.hasOwn(map, raw) ? raw : lower
      const data = entry?.data
      let row = rows.get(key)
      if (!row) {
        row = {sound: key, registered: !!entry, type: data?.type ?? (entry ? 'custom' : 'unknown'),
          tracks: new Set(), firstBar: Math.floor(at) + 1, hits: 0, variants: new Set(), slices: new Set()}
        rows.set(key, row)
      }
      row.firstBar = Math.min(row.firstBar, Math.floor(at) + 1)
      row.tracks.add(track)
      row.hits++
      if (!data?.samples) return
      const variant = Number.isFinite(src.n) ? src.n : 0
      row.variants.add(variant)
      row.slices.add([src.begin ?? 0, src.end ?? 1, src.speed ?? 1].join('/'))
      if (!inspect) return
      try {
        const value = {...src, s: key}
        const {url} = wa.getSampleInfo(value, data.samples)
        if (!url) { skipped = true; return }
        if (files.has(url)) return
        if (files.size >= Math.min(8, limit)) { skipped = true; return }
        files.set(url, {sound: key, variant, src: value})
      } catch { skipped = true }
    },
    async finish(check: () => void) {
      const recordings = []
      for (const {sound, variant, src} of files.values()) {
        check()
        try {
          const {buffer} = await wa.getSampleBuffer(src, map[sound].data.samples)
          const channels = Array.from({length: Math.min(buffer.numberOfChannels, 2)}, (_,i) => buffer.getChannelData(i))
          recordings.push({sound, variant, ...describeRecording(channels, buffer.sampleRate)})
        } catch { recordings.push({sound, variant, error: 'Could not decode this source'}) }
      }
      const sounds = [...rows.values()].sort((a,b) => Number(a.registered) - Number(b.registered) || b.hits - a.hits)
      return {soundCount: sounds.length, unresolved: sounds.filter(r => !r.registered).map(r => r.sound),
        sounds: sounds.slice(0, limit).map(r => ({...r, tracks: [...r.tracks], variants: [...r.variants].slice(0,limit), slices: r.slices.size})),
        ...(inspect ? {recordings, skipped, scope: 'Raw source, first 12 seconds, before slicing, pitch changes or FX. Approximate attacks and strongest frequency per channel at the loudest window.'} : {})}
    },
  }
}
