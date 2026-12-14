// SPDX-License-Identifier: AGPL-3.0-or-later
import {renderInFrame} from '../exportSong'
import {getMasterVolume, getState} from './engine'
import {measure, trimForMatch} from './loudness'
import type {Master} from './masterFx'

export async function compareMaster(code: string, draft: Master | false, first: number, to: number, signal: AbortSignal) {
  const from = Math.max(0, first - 2)
  const chunks: Float32Array[] = []
  const {sampleRate, frames, cps} = await renderInFrame(code, x => { chunks.push(x) }, undefined,
    {from, to, tail: 0, signal, compareMaster: draft, mix: getState().mix})
  signal.throwIfAborted()
  const skip = Math.round((first - from) * sampleRate / cps)
  const takes = [0, 2].map(offset => {
    const buffer = new AudioBuffer({length: frames - skip, numberOfChannels: 2, sampleRate})
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
    let i = -skip
    for (const chunk of chunks) {
      for (let p = offset; p < chunk.length; p += 4, i++) {
        if (i < 0) continue
        left[i] = chunk[p]
        right[i] = chunk[p+1]
      }
    }
    const stats = measure([left, right], sampleRate)
    // Soften the loop boundary only after measuring.
    const fade = Math.min(buffer.length >> 1, Math.round(sampleRate * .006))
    for (const data of [left, right]) for (let j = 0; j < fade; j++) {
      data[j] *= j / fade
      data[data.length - j - 1] *= j / fade
    }
    return {buffer, ...stats}
  })
  const trims = trimForMatch(takes[0].lufs, takes[1].lufs)
  return takes.map((take, i) => ({...take, trim: trims[i]}))
}
export type Comparison = Awaited<ReturnType<typeof compareMaster>>

// Both takes run from one clock. Trim only the louder one, never the export.
export function playComparison(takes: Comparison, side: number) {
  const ctx = new AudioContext()
  // The studio fader is a monitor control. Never add gain after the guard.
  const monitor = new GainNode(ctx, {gain: Math.min(1, getMasterVolume())})
  monitor.connect(ctx.destination)
  const start = ctx.currentTime + .04
  const gains = takes.map(({buffer, trim}, i) => {
    const node = new AudioBufferSourceNode(ctx, {buffer, loop: true})
    const gain = new GainNode(ctx, {gain: i === side ? 10 ** (trim / 20) : 0})
    node.connect(gain).connect(monitor)
    node.start(start)
    return gain
  })
  return {
    switchTo(index: number) {
      const time = ctx.currentTime
      gains.forEach(({gain}, i) => gain.setTargetAtTime(i === index ? 10 ** (takes[i].trim / 20) : 0, time, .004))
    },
    stop() { void ctx.close() },
  }
}
