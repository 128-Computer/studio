// SPDX-License-Identifier: AGPL-3.0-or-later
import {AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, WebMOutputFormat, canEncodeAudio, canEncodeVideo} from 'mediabunny'
import {createFilm, sizes, type Design, type Shape} from './art'
import {motionFor} from '../../components/scenes/covers'
import {clip, RATE, type Range} from './audio'

const fps = 30
export async function formatFor(shape: Shape) {
  const [width, height] = sizes[shape]
  const frame = {width, height, frameRate: fps}
  if (await canEncodeVideo('avc', frame) && await canEncodeAudio('aac', {numberOfChannels: 2, sampleRate: RATE})) return 'mp4'
  if (await canEncodeVideo('vp9', frame) && await canEncodeAudio('opus', {numberOfChannels: 2, sampleRate: 48000})) return 'webm'
  throw new Error('Video encoding is unavailable here. Try a recent version of Chrome on a desktop.')
}

export type Format = Awaited<ReturnType<typeof formatFor>>
export async function encode(code: string, design: Design, range: Range, mix: AudioBuffer | null,
  format: Format, signal: AbortSignal, progress: (status: string, fraction: number) => void) {
  progress('Rendering audio', 0)
  const tracks = design.scene === 'cover' && motionFor(design.song)?.cues
  const cues: number[] = []
  const collect = tracks?.length ? (track: string, bar: number) => {
    if (tracks.includes(track)) cues.push(bar)
  } : undefined
  const targetRate = format === 'webm' ? 48000 : RATE
  const {buffer: original, bpm} = await clip(code, design.song.bpm, mix, range, signal, p => progress('Rendering audio', p * .25), collect, targetRate)
  signal.throwIfAborted()
  let buffer = original
  if (format === 'webm' && original.sampleRate !== 48000) {
    // Opus encoders expect 48 kHz (only needed when an uploaded mix had another rate).
    const context = new OfflineAudioContext(2, Math.ceil(original.duration * 48000), 48000)
    const source = new AudioBufferSourceNode(context, {buffer: original})
    source.connect(context.destination)
    source.start()
    buffer = await context.startRendering()
    signal.throwIfAborted()
  }
  const rate = buffer.sampleRate
  const canvas = document.createElement('canvas')
  const [width, height] = sizes[design.shape]
  canvas.width = width
  canvas.height = height
  const mp4 = format === 'mp4'
  const target = new BufferTarget()
  const output = new Output({format: mp4 ? new Mp4OutputFormat({fastStart: 'in-memory'}) : new WebMOutputFormat(), target})
  const video = new CanvasSource(canvas, {codec: mp4 ? 'avc' : 'vp9', bitrate: width === height ? 5_000_000 : 7_500_000})
  const audio = new AudioBufferSource({codec: mp4 ? 'aac' : 'opus', bitrate: 192000})
  output.addVideoTrack(video, {frameRate: fps})
  output.addAudioTrack(audio)
  const film = createFilm(canvas, {...design, song: {...design.song, bpm}}, buffer, cues)
  try {
    await film.ready
    signal.throwIfAborted()
    await output.start()
    const count = Math.ceil(buffer.duration * fps)
    // Interleave one second of PCM with each second of frames, respecting codec backpressure.
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted()
      if (i % fps === 0) {
        const first = i / fps * rate
        const piece = new AudioBuffer({numberOfChannels: 2, sampleRate: rate, length: Math.min(rate, buffer.length - first)})
        for (let c = 0; c < 2; c++) buffer.copyFromChannel(piece.getChannelData(c), c, first)
        await audio.add(piece)
      }
      const t = i / fps
      film.draw(t)
      await video.add(t, Math.min(1 / fps, buffer.duration - t))
      if (i % 6 === 0) {
        progress('Encoding video', .25 + .74 * i / count)
        await new Promise(resolve => setTimeout(resolve, 0))
      }
    }
    signal.throwIfAborted()
    await output.finalize()
    return new Blob([target.buffer], {type: 'video/' + format})
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  } finally {
    film.close()
  }
}
