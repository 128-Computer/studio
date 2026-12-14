// SPDX-License-Identifier: AGPL-3.0-or-later
import {renderWindow, type Range} from './range'
import {getState} from '../audio/engine'
import {renderInFrame} from '../exportSong'

export const RATE = 44100
export type {Range}

// A bounce may include vocals or mastering that only exist on this device.
export async function decodeMix(file: File) {
  return new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer())
}

export async function clip(code: string, bpm: number, mix: AudioBuffer | null, range: Range, signal: AbortSignal, progress: (p: number) => void, onNote?: (track: string, bar: number) => void, targetRate = RATE) {
  const {from, to} = range
  const rate = mix ? mix.sampleRate : targetRate
  // Warm the release tails before entering a loop. The engine can set its own tempo.
  const window = renderWindow(range)
  const chunks: Float32Array[] = []
  if (!mix) {
    const info = await renderInFrame(code, samples => { chunks.push(samples) }, progress, {...window, onNote, tail: 0, sampleRate: rate, mix: getState().mix, signal})
    bpm = info.cps * 240
  }
  signal.throwIfAborted()
  const per = rate * 240 / bpm
  const offset = Math.round((mix ? from : from - window.from) * per)
  const available = mix?.length ?? chunks.reduce((n, chunk) => n + chunk.length / 2, 0)
  const length = Math.min(available - offset, Math.round((to - from) * per))
  if (length < 1) throw new Error('The audio ends before this clip starts.')
  const buffer = new AudioBuffer({numberOfChannels: 2, length, sampleRate: rate})
  const l = buffer.getChannelData(0), r = buffer.getChannelData(1)
  if (mix) {
    mix.copyFromChannel(l, 0, offset)
    mix.copyFromChannel(r, mix.numberOfChannels > 1 ? 1 : 0, offset)
  } else {
    let cursor = -offset
    while (chunks.length) {
      const chunk = chunks.shift()!
      const last = Math.min(length - cursor, chunk.length / 2)
      for (let j = Math.max(0, -cursor); j < last; j++) {
        l[cursor + j] = chunk[j * 2]
        r[cursor + j] = chunk[j * 2 + 1]
      }
      cursor += chunk.length / 2
    }
  }
  // Remove clicks at the edit points without dulling the first attack.
  const fade = Math.min(length >> 1, Math.round(.085 * rate))
  for (let i = 0; i < fade; i++) {
    const a = Math.min(1, i / 64), z = i / fade
    l[i] *= a
    r[i] *= a
    l[length - 1 - i] *= z
    r[length - 1 - i] *= z
  }
  return {buffer, bpm}
}
