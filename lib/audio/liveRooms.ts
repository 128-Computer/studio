// SPDX-License-Identifier: AGPL-3.0-or-later
// Superdough generates stereo noise out to 1.5 times the requested RT60.
// With many active orbits these long convolutions can starve the audio thread.
// Preserve the original early reflections, decay rate and stereo field.
const MAX_FRAMES = 120_000

export function liveFrames(rate: number) {
  return Math.min(MAX_FRAMES, Math.round(2.5 * rate))
}

export function fadeEnd(samples: Float32Array, rate: number) {
  const n = Math.min(samples.length, Math.round(rate * .08))
  for (let i = 0; i < n; i++) samples[samples.length - 1 - i] *= i / n
}

type Room = ConvolverNode & {ir?: AudioBuffer}
type StudioContext = AudioContext & {createReverb?: (...args: unknown[]) => Room}

// Only wrap the studio's own live context. No global prototype changes.
// Superdough 1.4 assigns the generated buffer asynchronously after filtering.
// An explicitly supplied impulse response must always pass through unchanged.
export function configureLiveRooms(ctx: StudioContext) {
  const make = ctx.createReverb
  const native = Object.getOwnPropertyDescriptor(ConvolverNode.prototype, 'buffer')
  if (!make || !native?.set) return false
  const limit = liveFrames(ctx.sampleRate)
  ctx.createReverb = (...args) => {
    const room = make.apply(ctx, args)
    const assign = native.set!.bind(room)
    Object.defineProperty(room, 'buffer', {
      configurable: true,
      get: native.get,
      set(input: AudioBuffer | null) {
        if (!input || room.ir || input.length <= limit) return assign(input)
        const short = ctx.createBuffer(input.numberOfChannels, limit, ctx.sampleRate)
        for (let c = 0; c < input.numberOfChannels; c++) {
          const samples = short.getChannelData(c)
          samples.set(input.getChannelData(c).subarray(0, limit))
          fadeEnd(samples, ctx.sampleRate)
        }
        assign(short)
      },
    })
    return room
  }
  return true
}

// ConvolverNode normalizes by RMS. Compensate for dropping the quiet tail,
// which increases the RMS of the impulse and would make the return quieter.
export function liveSend(value: {room?: number, roomsize?: number, ir?: unknown}, rate: number) {
  if (!(value?.room && value.room > 0) || value.ir != null) return value
  const frames = Math.round((value.roomsize ?? 2) * rate * 1.5)
  const limit = liveFrames(rate)
  if (!Number.isFinite(frames) || frames <= limit) return value
  return {...value, room: value.room * Math.sqrt(Math.min(6, frames / limit))}
}
