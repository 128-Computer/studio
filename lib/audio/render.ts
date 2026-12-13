'use client'
// Offline render through the same engine, effects and master stage as live
// playback. Runs in a browser page (see app/render and scripts/render.mjs).
//
// Strudel's own renderPatternAudio drops effects routed through orbits, so
// this schedules haps into an OfflineAudioContext in two-bar chunks,
// suspending between chunks so samples can load before their time comes.
import {drumReport} from '../stage/drumReport'
import {kWeight} from './loudness'
import {routePluginHap} from './pluginTracks'
import {offerPlugin} from '../extensions/plugins'
import * as engine from './engine'
import {installMaster, normalizeMaster} from './master'
import {silentHap} from '../stage/hits'
import {parseMeta} from '../song/parse'

export async function renderSong(code: string, {folder, mix, compareMaster, from = 0, to, tracks, capture = 'post', sampleRate = 44100, tail = 4, measure = false, checkDrums = measure, onNote, onChunk, onProgress}: import('../contracts').RenderOptions = {}) {
  const meta = parseMeta(code)
  await engine.init()
  const {webaudio, sounds} = engine.internals()
  if (folder) {
    for (const {manifest, hash, url} of folder.plugins) {
      offerPlugin({manifest, hash, load: () => import(/* webpackIgnore: true */ url)})
    }
    if (Object.keys(folder.samples).length) {
      await sounds
      await webaudio.samples(folder.samples, '', {tag: 'user'})
    }
  }
  await engine.load(code, {bars: meta.bars, warmSamples: false})
  await sounds
  const cps = engine.getState().cps
  to = Math.min(to ?? meta.bars, meta.bars)
  const pattern = engine.songPattern(tracks, mix)
  const seconds = (to - from) / cps + tail
  const ctx = new OfflineAudioContext({numberOfChannels: compareMaster === undefined ? 2 : 4, length: Math.ceil(seconds * sampleRate), sampleRate})
  webaudio.setAudioContext(ctx)
  // Worklet table storage belongs to one context. Send frames again on a fresh render.
  webaudio.resetSeenKeys()
  webaudio.setSuperdoughAudioController(null)
  await webaudio.initAudio({maxPolyphony: 1024})
  await engine.loadWorklets(ctx) // the song's own DSP, if any
  const stage = await installMaster(ctx, webaudio.getSuperdoughAudioController().output, {
    onGuard: m => console.warn('[render] guard: ' + m.type),
  })
  if (capture === 'pre' && compareMaster === undefined) {
    stage.post.disconnect(ctx.destination)
    stage.pre.connect(ctx.destination)
  }

  // Compare the saved and candidate chains from one performance. Both paths
  // include the final guard. Only this offline context ever has four outputs.
  if (compareMaster !== undefined) {
    const feed = new GainNode(ctx, {channelCount: 2, channelCountMode: 'explicit'})
    stage.pre.connect(feed)
    const draft = await installMaster(ctx, {destinationGain: feed}, {config: normalizeMaster(compareMaster)})
    const merger = new ChannelMergerNode(ctx, {numberOfInputs: 4})
    for (const [i, path] of [stage, draft].entries()) {
      path.post.disconnect(ctx.destination)
      const split = new ChannelSplitterNode(ctx, {numberOfOutputs: 2})
      path.post.connect(split)
      split.connect(merger, 0, i * 2)
      split.connect(merger, 1, i * 2 + 1)
    }
    merger.connect(ctx.destination)
  }

  // Measure what the song asked for (before the limiter): per bar, peak, RMS
  // and samples over full scale; per 100 ms step, the K-weighted mean square
  // (BS.1770) of both channels summed, so loudness can be measured before the
  // limiter touches it.
  const meterUrl = URL.createObjectURL(new Blob([`
    class Meter128 extends AudioWorkletProcessor {
      constructor(o) {
        super()
        const {per, hop, k} = o.processorOptions
        this.per = per; this.n = 0; this.peak = 0; this.sum = 0; this.over = 0
        this.hop = hop; this.h = 0; this.ksum = 0; this.k = k
        this.z = [new Float64Array(4), new Float64Array(4), new Float64Array(4), new Float64Array(4)] // [ch*2+stage]: x1 x2 y1 y2
      }
      kw(x, s) {
        const {b, a} = this.k[s & 1], z = this.z[s]
        const y = b[0] * x + b[1] * z[0] + b[2] * z[1] - a[0] * z[2] - a[1] * z[3]
        z[1] = z[0]; z[0] = x; z[3] = z[2]; z[2] = y
        return y
      }
      process([input]) {
        const l = input[0], r = input[1] ?? l
        if (l) for (let i = 0; i < l.length; i++) {
          const a = Math.max(Math.abs(l[i]), Math.abs(r[i]))
          if (a > this.peak) this.peak = a
          if (a > 1) this.over++
          this.sum += (l[i] * l[i] + r[i] * r[i]) / 2
          const kl = this.kw(this.kw(l[i], 0), 1), kr = this.kw(this.kw(r[i], 2), 3)
          this.ksum += kl * kl + kr * kr
          if (++this.n >= this.per) { this.port.postMessage([this.peak, Math.sqrt(this.sum / this.n), this.over]); this.n = 0; this.peak = 0; this.sum = 0; this.over = 0 }
          if (++this.h >= this.hop) { this.port.postMessage(this.ksum / this.h); this.h = 0; this.ksum = 0 }
        }
        return true
      }
    }
    registerProcessor('meter-128', Meter128)`], {type: 'application/javascript'}))
  try { await ctx.audioWorklet.addModule(meterUrl) } finally { URL.revokeObjectURL(meterUrl) }
  const perBar = Math.round(sampleRate / cps)
  const meter = new AudioWorkletNode(ctx, 'meter-128', {processorOptions: {per: perBar, hop: Math.round(sampleRate / 10), k: kWeight(sampleRate)}, numberOfOutputs: 1, outputChannelCount: [1]})
  const pre = [], preSteps = []
  meter.port.onmessage = e => (typeof e.data === 'number' ? preSteps : pre).push(e.data)
  const drums = checkDrums ? drumReport(from) : null
  const onsets = new Array(to - from).fill(0) // note onsets per bar
  stage.pre.connect(meter)
  // A worklet only runs while connected to the destination; keep it silent.
  meter.connect(new GainNode(ctx, {gain: 0})).connect(ctx.destination)

  const at = bar => (bar - from) / cps
  const STEP = 2
  let rendering = null
  let count = 0
  for (let a = from; a < to; a += STEP) {
    const b = Math.min(a + STEP, to)
    const haps = pattern.queryArc(a, b, {_cps: cps}).filter(h => h.hasOnset()).sort((x, y) => x.whole.begin - y.whole.begin)
    for (const h of haps) {
      if (h.context.dominantSchedule) continue
      try {
        const start = at(+h.whole.begin)
        await webaudio.webaudioOutput(routePluginHap(webaudio, h, start, cps), start, cps)
        count++
        onsets[Math.floor(+h.whole.begin) - from]++
        if (onNote && !silentHap(h.value) && h.value.velocity !== 0 && mix?.[h.context.track]?.gain !== 0)
          onNote(h.context.track, +h.whole.begin)
        drums?.add(h.context.track, h.value, +h.whole.begin, start)
      } catch (e) {
        const data = engine.resolveSound(webaudio.soundMap.get(), h.value).entry?.data
        if (/sound .*not found|Csound:|Cannot load gm_/i.test(e.message) || data?.type === 'wavetable' || ['csound','uzu','vcsl','mridangam'].includes(data?.tag)) throw Error(`Bar ${Math.floor(+h.whole.begin) + 1}, ${h.context.track}: ${e.message}`)
        console.warn('[render] ' + (e?.message ?? e))
      }
    }
    // Flush queued AudioWorkletNode port messages before advancing the offline clock.
    await new Promise(r => setTimeout(r, 0))
    const pause = b < to ? ctx.suspend(Math.max(0, at(b) - .1)) : null
    if (!rendering) rendering = ctx.startRendering()
    else await ctx.resume()
    if (pause) await pause
    onProgress?.(b - from, to - from)
  }
  const buffer = await rendering
  // Let the meter's last messages arrive.
  await new Promise(r => setTimeout(r, 50))

  const l = buffer.getChannelData(0), r = buffer.getChannelData(1)
  // Agent listening needs post-master levels only. Avoid encoding and decoding a WAV.
  const levels: {peak: number, rms: number}[] = []
  if (measure) for (let bar = 0; bar < to - from; bar++) {
    const start = Math.round(bar * sampleRate / cps)
    const end = Math.min(l.length, Math.round((bar + 1) * sampleRate / cps))
    let peak = 0, sum = 0
    for (let i = start; i < end; i++) {
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
      sum += l[i] ** 2 + r[i] ** 2
    }
    levels.push({peak, rms: Math.sqrt(sum / Math.max(1, 2 * (end - start)))})
  }
  const channels = Array.from({length: buffer.numberOfChannels}, (_, i) => buffer.getChannelData(i))
  const CHUNK = 1 << 17
  if (onChunk) for (let i = 0; i < l.length; i += CHUNK) {
    const n = Math.min(CHUNK, l.length - i)
    const inter = new Float32Array(n * channels.length)
    for (let ch = 0; ch < channels.length; ch++) {
      const samples = channels[ch]
      for (let k = 0; k < n; k++) inter[channels.length * k + ch] = samples[i + k]
    }
    await onChunk(inter)
  }
  return {
    title: meta.title, slug: meta.slug, bpm: Math.round(cps * 240 * 10) / 10, cps, from, to,
    sections: meta.sections, tracks: tracks?.length ? tracks : engine.trackIds().filter(id => !id.startsWith('_')),
    levels, sampleRate, frames: l.length, haps: count, drums: drums?.result(),
    // One entry per bar from the start of the render (1-based bar numbers);
    // entries past `to` cover the tail.
    pre: pre.map(([peak, rms, over], i) => ({bar: from + i + 1, peak, rms, over, onsets: onsets[i] ?? 0})),
    // K-weighted mean square per 100 ms from the start of the render, before
    // the limiter (feed to BS.1770 gating for pre-limiter LUFS).
    preSteps,
  }
}
