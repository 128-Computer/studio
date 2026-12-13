'use client'
// Waveforms for the timeline. Each track keeps an envelope of RES slots per
// bar (peak, 0..1; -1 where unknown). Sample hits are drawn from the sample's
// audio as soon as it has loaded; anything else (custom sounds, synths) fills
// in from the track's real output while the song plays, and is remembered.
import * as engine from './engine'
import {onFrame} from './frame'
import type {Voice} from '../contracts'

export const RES = 32
const KEY = '128.waves.'
export type SampleEvent = {at: number, len: number, v?: Voice}
type Envelope = {stamp: number, heard: Float32Array, guess: Float32Array, revisions: Uint32Array, res: number}
type SongWaves = {bars: number, res: number, tracks: Map<string, Envelope & {hash: string}>}
const songs = new Map<string, SongWaves>()
const listeners = new Set<(version: number) => void>()
let version = 0, stamp = 0

const hashOf = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }
const blank = (n: number) => new Float32Array(n).fill(-1)
let scheduled = false
function changed() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    version++
    for (const f of listeners) f(version)
  })
}

// Two Float32 buffers per track. Reduce visual resolution on huge scores
// before the active song would use more than 16 MiB of envelope data.
function load(slug: string, bars: number, texts: Record<string, string>) {
  const res = Math.max(1, Math.min(RES, Math.floor(2 ** 21 / bars / Math.max(1, Object.keys(texts).length))))
  let song = songs.get(slug)
  if (song && song.bars === bars && song.res === res) return song
  song = {bars, res, tracks: new Map()}
  try {
    const saved = JSON.parse(localStorage.getItem(KEY + slug) ?? 'null')
    if (saved?.bars === bars && (saved.res ?? RES) === res) for (const [id, {hash, data}] of Object.entries<{hash: string, data: string}>(saved.tracks ?? {})) {
      if (!Object.hasOwn(texts, id) || data.length > Math.ceil(bars * res / 3) * 4) continue
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0)), heard = blank(bars * res)
      bytes.forEach((b, i) => { if (b) heard[i] = (b - 1) / 254 })
      song.tracks.set(id, {hash, stamp: ++stamp, heard, res, revisions: new Uint32Array(bars), guess: blank(bars * res)})
    }
  } catch {}
  songs.clear()
  songs.set(slug, song)
  return song
}

function save(slug: string, song: SongWaves) {
  if (song.bars * song.res * song.tracks.size > 750_000) return
  const tracks = {}
  for (const [id, t] of song.tracks) {
    if (!t.heard.some(v => v >= 0)) continue
    const bytes = new Uint8Array(t.heard.length)
    t.heard.forEach((v, i) => { bytes[i] = v < 0 ? 0 : 1 + Math.round(Math.min(1, v) * 254) })
    let s = ''
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
    tracks[id] = {hash: t.hash, data: btoa(s)}
  }
  try { localStorage.setItem(KEY + slug, JSON.stringify({bars: song.bars, res: song.res, tracks})) } catch {}
}

function track(song: SongWaves, id: string, text: string) {
  const hash = hashOf(text ?? '')
  let t = song.tracks.get(id)
  if (!t || t.hash !== hash || t.heard.length !== song.bars * song.res) {
    t = {hash, stamp: ++stamp, res: song.res, revisions: new Uint32Array(song.bars), heard: blank(song.bars * song.res), guess: blank(song.bars * song.res)}
    song.tracks.set(id, t)
  }
  return t
}

// Only the active view samples the meters. Persist once after playback stops.
export function observeSong(slug: string, bars: number, texts: Record<string, string>) {
  if (!slug || !bars) return
  const song = load(slug, bars, texts)
  for (const id of song.tracks.keys()) if (!Object.hasOwn(texts, id)) song.tracks.delete(id)
  for (const [id, text] of Object.entries(texts)) track(song, id, text)
  changed()
  let last = 0, dirty = false, pending = false
  const flush = () => {
    if (dirty) save(slug, song)
    dirty = false
  }
  const stop = onFrame(now => {
    if (!engine.getState().playing) {
      flush()
      if (pending) { pending = false; changed() }
      return
    }
    const pos = engine.position(), i = Math.floor(pos * song.res)
    if (i >= 0 && i < song.bars * song.res) for (const id of engine.trackIds()) {
      const t = song.tracks.get(id)
      if (!t) continue
      const [l, r] = engine.trackPeaks(id), p = Math.min(1, Math.max(l, r))
      // The analyser looks back ~45ms, so credit the slot just played too.
      for (const k of [i, i - 1]) if (k >= 0 && p > t.heard[k]) { t.heard[k] = p; t.revisions[Math.floor(k / song.res)]++; dirty = pending = true }
    }
    if (pending && now - last > 400) { last = now; pending = false; changed() }
  })
  window.addEventListener('pagehide', flush)
  return () => { stop(); window.removeEventListener('pagehide', flush); flush() }
}

// Draw sample hits from their audio: events [{at, len, v}] from the analysis.
// Limit concurrent waveform decodes. They share sample buffers with the
// scheduler, which takes priority over previews of later sections.
export async function guessTracks(slug: string, entries: Iterable<[string, SampleEvent[]]>, signal: AbortSignal) {
  const queue = entries[Symbol.iterator]()
  async function worker() {
    while (!signal.aborted) {
      const item = queue.next()
      if (item.done) return
      const [id, events] = item.value
      await guessFromSamples(slug, id, events, signal)
    }
  }
  await Promise.all([worker(), worker()])
}

const peaksOf = new WeakMap<object, Map<string, Promise<Float32Array>>>()
async function guessFromSamples(slug: string, id: string, events: SampleEvent[], signal?: AbortSignal) {
  const song = songs.get(slug)
  const t = song?.tracks.get(id)
  const wa = engine.internals().webaudio
  if (!t || !wa?.soundMap) return
  const map = wa.soundMap.get()
  let any = false
  let yieldAt = performance.now() + 4
  for (const e of events) {
    if (signal?.aborted || songs.get(slug)?.tracks.get(id) !== t) return
    if (performance.now() >= yieldAt) {
      await new Promise(resolve => setTimeout(resolve, 0))
      yieldAt = performance.now() + 4
    }
    const v = e.v
    if (!v?.s) continue
    const key = (v.bank ? `${v.bank}_${v.s}` : v.s).toLowerCase(), entry = map[key]
    if (!entry?.data?.samples) continue
    const samples = entry.data.samples
    if (typeof samples !== 'object') continue
    let cache = peaksOf.get(samples)
    if (!cache) { cache = new Map(); peaksOf.set(samples, cache) }
    let index: string
    try { index = wa.getSampleInfo({...v, s: key}, samples).url } catch { continue }
    if (!cache.has(index)) {
      const read = async () => {
        const buf: AudioBuffer = (await wa.getSampleBuffer({...v, s: key}, samples)).buffer
        const ch = buf.getChannelData(0), per = Math.max(1, Math.round(buf.sampleRate * .01))
        const peaks = new Float32Array(Math.ceil(ch.length / per))
        for (let i = 0; i < ch.length; i++) {
          if (i && !(i % 1048576)) await new Promise(resolve => setTimeout(resolve, 0))
          const a = Math.abs(ch[i]), k = (i / per) | 0
          if (a > peaks[k]) peaks[k] = a
        }
        return peaks
      }
      cache.set(index, read())
    }
    let peaks: Float32Array
    try { peaks = await cache.get(index) } catch { continue }
    if (signal?.aborted || songs.get(slug)?.tracks.get(id) !== t) return
    const barSec = 1 / (engine.getState().cps || .5), gain = typeof v.gain === 'number' ? v.gain : 1, speed = Math.abs(v.speed ?? 1) || 1
    const cut = v.clip ?? v.legato
    const durBars = Math.min(cut ? e.len * cut : Infinity, peaks.length * .01 / speed / barSec)
    const a = Math.floor(e.at * t.res), b = Math.min(t.guess.length, Math.ceil((e.at + durBars) * t.res))
    for (let k = a; k < b; k++) {
      const sec = (k / t.res - e.at) * barSec * speed, p = peaks[Math.floor(sec / .01)] ?? 0
      if (p * gain > t.guess[k]) { t.guess[k] = Math.min(1, p * gain); t.revisions[Math.floor(k / t.res)]++; any = true }
    }
  }
  if (any) changed()
}

export function envelope(slug: string, id: string) {
  const t = songs.get(slug)?.tracks.get(id)
  return t ?? null
}

// Only recompute geometry for clips with new samples.
export function revision(env: Envelope | null, from: number, to: number) {
  let value = 0
  if (env) for (let i = from; i < to; i++) value += env.revisions[i] ?? 0
  return env ? env.stamp + ':' + value : ''
}

export function onWaves(fn: (version: number) => void) { listeners.add(fn); return () => { listeners.delete(fn) } }

// A filled, mirrored path for bars [from, to) at barW px per bar, or ''.
export function wavePath(env: Envelope | null, from: number, to: number, barW: number, height: number) {
  if (!env) return ''
  const a = from * env.res, b = to * env.res, mid = height / 2, step = barW / env.res
  let first = a
  while (first < b && !(env.heard[first] >= 0 ? env.heard[first] > 0 : env.guess[first] > 0)) first++
  if (first === b) return ''
  let top = '', bot = '', have = false
  for (let k = a; k < b; k++) {
    const h = env.heard[k] >= 0 ? env.heard[k] : env.guess[k]
    const v = h > 0 ? Math.max(.04, Math.sqrt(h)) * mid * .95 : 0
    if (h > 0) have = true
    const x = ((k - a) * step).toFixed(1)
    top += `${k === a ? 'M' : 'L'}${x} ${(mid - v).toFixed(1)}`
    bot = `L${x} ${(mid + v).toFixed(1)}` + bot
  }
  return have ? top + bot + 'Z' : ''
}
