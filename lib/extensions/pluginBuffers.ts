import {runtime as G} from '../audio/hot.ts'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Sounds made by processing a sample's buffer (a stretch, a reverse, a
// granular cloud). The plugin gives an async make(buffer, value) that returns
// a new AudioBuffer; results are cached by key, work starts the first time a
// pattern asks for one, and a voice whose buffer is still cooking starts late
// at the right offset rather than being dropped.
const store = () => typeof window === 'undefined' ? new Map() : (G.derivedBuffers ??= new Map())

const lookupEntry = (webaudio, v) => {
  const raw = v?.bank ? `${v.bank}_${v.s}` : v?.s
  if (typeof raw !== 'string' || !raw) return {key: '', entry: null}
  const map = webaudio.soundMap.get()
  const lower = raw.toLowerCase()
  if (map[lower]) return {key: lower, entry: map[lower]}
  if (map[raw]) return {key: raw, entry: map[raw]}
  return {key: lower, entry: null}
}

export function isSample(webaudio, v) {
  return !!lookupEntry(webaudio, v).entry?.data?.samples
}

export async function sourceBuffer(webaudio, v) {
  const {key, entry} = lookupEntry(webaudio, v)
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

const MAX_CONCURRENT = 2
const MAX_PENDING = 16
let activeJobs = 0
const pendingJobs: (() => void)[] = []

function runBounded<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeJobs++
      task().then(resolve, reject).finally(() => {
        activeJobs = Math.max(0, activeJobs - 1)
        pendingJobs.shift()?.()
      })
    }
    if (activeJobs < MAX_CONCURRENT) start()
    else {
      if (pendingJobs.length >= MAX_PENDING) {
        reject(new Error('Too many derived buffers queued at once'))
        return
      }
      pendingJobs.push(start)
    }
  })
}

export function derived(webaudio, key, source, make, ctx?) {
  const cache = store()
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const job = {buffer: null, error: false, done: null}
  job.done = runBounded(() => sourceBuffer(webaudio, source).then(b => make(b, source, ctx))).then(buffer => {
    job.buffer = buffer
    trimBuffers(cache)
    return buffer
  }, e => {
    job.error = true
    cache.delete(key)
    console.warn('[128]', e?.message ?? e)
  })
  cache.set(key, job)
  return job
}

export const yieldToMain = () => new Promise(r => setTimeout(r, 0))

export function bufferSound(webaudio, name, {key, source, make}) {
  const prepare = (v, ctx) => derived(webaudio, key(v), source(v), make, ctx).done
  window.sound(name, async (ctx, t, v) => {
    if (!source(v)?.s) return {node: new GainNode(ctx, {gain: 0}), end: t + .01}
    const job = derived(webaudio, key(v), source(v), make, ctx)
    const out = new GainNode(ctx, {gain: 0})
    const end = t + (v.duration ?? .5) + (v.release ?? .1)
    const attack = v.attack ?? .02
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(1, t + attack)
    out.gain.setValueAtTime(1, Math.max(t + attack, end - (v.release ?? .1)))
    out.gain.linearRampToValueAtTime(0, end)
    const pitchRatio = v.note != null && Number.isFinite(v.freq) && v.freq > 0 ? v.freq / 261.6255653 : 1
    const rate = Math.max(.01, (v.speed ?? 1) * pitchRatio)
    let src
    const start = buffer => {
      if (!buffer || !buffer.duration || ctx.state === 'closed') return
      const now = ctx.currentTime, at = Math.max(t, now)
      if (at >= end) return
      src = new AudioBufferSourceNode(ctx, {buffer, playbackRate: rate, loop: !!v.loop})
      src.connect(out)
      src.start(at, ((v.begin ?? 0) * buffer.duration + (at - t) * rate) % buffer.duration)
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
  }, {prepare})
}

export function warm(webaudio, key, source, make) {
  try { derived(webaudio, key, source, make) } catch {}
}
