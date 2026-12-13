import {runtime as G} from '../audio/hot.ts'
// SPDX-License-Identifier: GPL-3.0-or-later
// Sounds made by processing a sample's buffer (a stretch, a reverse, a
// granular cloud). The plugin gives an async make(buffer, value) that returns
// a new AudioBuffer; results are cached by key, work starts the first time a
// pattern asks for one, and a voice whose buffer is still cooking starts late
// at the right offset rather than being dropped.
const store = () => typeof window === 'undefined' ? new Map() : (G.derivedBuffers ??= new Map())

export function isSample(webaudio, v) {
  const key = (v?.bank ? `${v.bank}_${v.s}` : v?.s)?.toLowerCase()
  return !!(key && webaudio.soundMap.get()[key]?.data?.samples)
}

export async function sourceBuffer(webaudio, v) {
  const key = (v.bank ? `${v.bank}_${v.s}` : v.s)?.toLowerCase()
  const entry = webaudio.soundMap.get()[key]
  if (!entry?.data?.samples) throw new Error(`"${v.s}" isn't a sample, so it has no buffer to process`)
  return (await webaudio.getSampleBuffer({...v, s: key}, entry.data.samples)).buffer
}

// The map owns only reusable results. Scheduled voices and pending jobs
// keep their own references and finish normally even after eviction.
export function trimBuffers(cache: Map<string, {buffer: AudioBuffer | null}>, budget = 64 * 1024 * 1024) {
  let bytes = 0
  for (const [key, job] of [...cache].reverse()) {
    if (!job.buffer) continue
    const size = job.buffer.length * job.buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT
    if (bytes + size > budget) cache.delete(key)
    else bytes += size
  }
}

export function derived(webaudio, key, source, make) {
  const cache = store()
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const job = {buffer: null, done: null}
  job.done = sourceBuffer(webaudio, source).then(b => make(b, source)).then(buffer => {
    job.buffer = buffer
    trimBuffers(cache)
    return buffer
  }, e => {
    cache.delete(key)
    console.warn('[128]', e.message)
  })
  cache.set(key, job)
  return job
}

export const yieldToMain = () => new Promise(r => setTimeout(r, 0))

export function bufferSound(webaudio, name, {key, source, make}) {
  window.sound(name, async (ctx, t, v) => {
    const job = derived(webaudio, key(v), source(v), make)
    const out = new GainNode(ctx, {gain: 0})
    const end = t + (v.duration ?? .5) + (v.release ?? .1)
    const attack = v.attack ?? .02
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(1, t + attack)
    out.gain.setValueAtTime(1, end - (v.release ?? .1))
    out.gain.linearRampToValueAtTime(0, end)
    let src
    const start = buffer => {
      if (!buffer || ctx.state === 'closed') return
      const now = ctx.currentTime, at = Math.max(t, now)
      if (at >= end) return
      src = new AudioBufferSourceNode(ctx, {buffer, playbackRate: v.speed ?? 1, loop: !!v.loop})
      src.connect(out)
      src.start(at, ((v.begin ?? 0) * buffer.duration + (at - t) * (v.speed ?? 1)) % buffer.duration)
      src.stop(end)
    }
    // The offline clock can finish before a stretched sample is ready.
    if (job.buffer) start(job.buffer)
    else if (ctx instanceof OfflineAudioContext) {
      const buffer = await job.done
      if (!buffer) throw Error('Could not prepare ' + name)
      start(buffer)
    } else job.done.then(start)
    return {node: out, end, stop: at => { try { src?.stop(at) } catch {} }}
  })
}

export function warm(webaudio, key, source, make) {
  try { derived(webaudio, key, source, make) } catch {}
}
