// SPDX-License-Identifier: GPL-3.0-or-later
// A plucked string. One travelling wave recirculates with fractional delay.
// The distance from the bridge to each pickup determines its comb response.
const tuning = [40, 45, 50, 55, 59, 64]
export function fingering(midi, position = 0) {
  const at = Math.round(midi)
  let string = 0, best = Infinity
  tuning.forEach((open, i) => {
    const fret = at - open
    const cost = Math.abs(fret - position) + 100 * Math.max(0, -fret, fret - 22)
    if (cost < best) { best = cost; string = i }
  })
  return {string, fret: at - tuning[string]}
}

// Search the 63 nonempty string subsets. Preserve the pitch and order of
// each note, prefer the chosen hand position and avoid wide stretches.
export function voicing(notes, position = 0) {
  const sorted = notes.map((n, i) => ({note: Math.round(n), i})).sort((a,b) => a.note - b.note)
  let best = Infinity, result
  function visit(start, chord, cost, low, high) {
    if (cost >= best) return
    const i = chord.length
    if (i === sorted.length) {
      best = cost
      result = []
      chord.forEach((f, k) => { result[sorted[k].i] = f })
      return
    }
    for (let string = start; string <= 6 - sorted.length + i; string++) {
      const fret = sorted[i].note - tuning[string]
      if (fret < 0 || fret > 22) continue
      const min = fret ? Math.min(fret, low) : low
      const max = Math.max(fret, high)
      const penalty = Math.abs(fret - position) + 8 * Math.max(0, max - min - 4)
      visit(string + 1, [...chord, {string, fret}], cost + penalty, min, max)
    }
  }
  visit(0, [], 0, 22, 0)
  return result
}

// Only group simultaneous haps from this particular call. A keyboard
// chord outside the guitar's physical range still plays all written notes.
function voiceChords(haps) {
  if (haps.length < 2) return haps
  const groups = new Map()
  haps.forEach((h, i) => {
    if (h.value?.s !== 'fretvoice') return
    const key = h.value.pickTime
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(i)
  })
  const out = haps.slice()
  for (const ids of groups.values()) {
    if (ids.length < 2 || ids.length > 6) continue
    const chord = voicing(ids.map(i => haps[i].value.fretPitch), haps[ids[0]].value.fretvoice.position)
    if (!chord) continue
    ids.forEach((i, j) => {
      out[i] = haps[i].withValue(v => ({...v, fingering: chord[j]}))
    })
  }
  return out
}

export default async function setup({manifest, chain, sound, worklet, strudel}) {
  const defaults = Object.fromEntries(manifest.params.fretboard.map(x => [x.name, x.default]))
  chain('fretboard', (v, p, time) => {
    const note = v.freq ? 69 + 12 * Math.log2(v.freq / 440) : strudel.valueToMidi({...v, note: v.note ?? v.n}, 48)
    return {...v, bank: undefined, s: 'fretvoice', fretvoice: p, fretPitch: note, fingering: fingering(note, p.position), pickTime: time}
  }, voiceChords)
  await worklet('fretboard-128', () => {
    const rate = sampleRate
    const pi = Math.PI
    registerProcessor('fretboard-128', class extends AudioWorkletProcessor {
      constructor({processorOptions: o}) {
        super()
        const {hz, p, seed, string, fret} = o
        this.o = o
        this.period = rate / hz
        this.loop = new Float32Array(Math.ceil(this.period * 2.6) + 8)
        this.cursor = this.last = this.dc = this.smoothed = 0
        // Noise at release, followed by the inverted reflection from the pick.
        let state = seed | 1
        const noise = () => {
          state ^= state << 13; state ^= state >>> 17; state ^= state << 5
          return state / 2147483648
        }
        this.touch = noise()
        const pick = Math.max(1, Math.round(this.period * (.095 + .04 * this.touch + .08 * (1 - p.pick))))
        this.attack = new Float32Array(Math.ceil(this.period) + pick)
        let smooth = 0
        for (let k = 0; k < this.period; k++) {
          smooth += (.12 + .56 * p.pick) * (noise() - smooth)
          const x = .47 * smooth + .44 * Math.sin(pi * k / this.period)
          this.attack[k] += x
          this.attack[k + pick] -= x
        }
        const scale = Math.min(2.35, 2 ** (fret / 12))
        this.bridge = this.period * .091 * scale
        this.neck = this.period * .416 * scale
        this.heat = (1 - p.legato * .72) * (.69 + .4 * p.pick) * (1 + .065 * this.touch)
        this.damp = Math.exp(-(.82 + 29 * p.mute ** 2 + .09 * string) / hz)
        this.loss = .13 + .23 * p.mute + .08 * (1 - p.pick)
        this.coil = 1 - Math.exp(-2 * pi * [6400, 3550, 2720][Math.round(p.guitar)] / rate)
        this.phase = this.sin = this.cos = 0
        this.mode = Math.round(p.harmonic)
        this.coupling = p.feedback * (1 - p.mute) ** 2 * (p.guitar === 2 ? 1.18 : 1)
        this.pull = this.target = 0
        this.port.onmessage = ({data}) => {
          if (data === 'stop') this.done = true
          else if (Number.isFinite(data?.bend)) this.target = Math.min(3, Math.max(-3, data.bend))
        }
      }
      read(delay) {
        const r = this.loop
        const pos = this.cursor - delay
        const x = pos < 0 ? pos + r.length : pos
        const i = Math.floor(x)
        return r[i] + (x - i) * (r[i + 1 === r.length ? 0 : i + 1] - r[i])
      }
      process(_, [out]) {
        const {p, at, gate, end} = this.o
        if (this.done || currentFrame >= end) return false
        const a = out[0]
        for (let i = 0; i < a.length; i++) {
          const k = currentFrame + i - at
          if (k < 0) continue
          if (currentFrame + i >= end) return false
          const t = k / rate
          const vib = .31 * p.vibrato * Math.min(1, Math.max(0, (t - .11) * 5)) * Math.sin((33 + this.touch) * t)
          this.pull += (this.target - this.pull) * (180 / rate)
          const pitch = this.pull + vib + .16 * p.pick * Math.exp(-32 * t) + p.slide * Math.max(0, 1 - t * 7) ** 2 +
            p.bend * Math.min(1, Math.max(0, (t - .05) * 4))
          const period = this.period * 2 ** (-pitch / 12)
          const x = this.read(Math.min(this.loop.length - 2, period - this.loss))
          const returning = x + (this.last - x) * this.loss
          this.last = x
          // Track the phase of a real partial of the string. Return only
          // that partial to the loop, with a soft ceiling and delayed onset.
          let feedback = 0
          if (this.coupling && period > 2.2 * this.mode) {
            this.phase = (this.phase + 2 * pi * this.mode / period) % (2 * pi)
            const s = Math.sin(this.phase), c = Math.cos(this.phase)
            this.sin += (s * x - this.sin) * (65 / rate)
            this.cos += (c * x - this.cos) * (65 / rate)
            const onset = Math.min(1, Math.max(0, (t - .09) * 2.6))
            const partial = 2 * (s * this.sin + c * this.cos)
            feedback = this.coupling * onset * Math.tanh(9 * partial) * 1.95 * period / rate
          }
          this.loop[this.cursor] = returning * this.damp + (this.attack[k] ?? 0) + feedback
          const bridge = this.read(this.bridge), neck = this.read(this.neck)
          const pickup = p.pickup < .5 ? bridge : p.pickup > 1.5 ? neck : (neck + bridge) * .5
          const y = this.loop[this.cursor] - pickup
          this.cursor = (this.cursor + 1) % this.loop.length
          this.smoothed += this.coil * (y - this.smoothed)
          this.dc += (this.smoothed - this.dc) * (230 / rate)
          const env = Math.min(1, k / (.001 * rate)) * Math.exp(-6 * Math.max(0, k - gate) / (end - at - gate))
          a[i] = env * .65 * Math.tanh((this.smoothed - this.dc) * this.heat * 1.65)
        }
        return true
      }
    })
  })
  sound('fretvoice', (ctx, t, v) => {
    const p = {...defaults, ...v.fretvoice}
    const {string, fret} = v.fingering ?? fingering(v.midi, p.position)
    const sr = ctx.sampleRate
    const offset = .016 * Math.abs(p.strum) * (p.strum < 0 ? 5 - string : string)
    const at = Math.round((t + offset) * sr)
    const gate = Math.round(Math.max(.02, (v.duration ?? .5) - offset) * sr)
    const end = at + gate + Math.round((.045 + p.ring ** 2 * .86 * (1 - p.mute)) * sr)
    const seed = Math.round(971 * v.midi + 700001 * (v.pickTime ?? 0)) ^ 0x983752
    const node = new AudioWorkletNode(ctx, 'fretboard-128', {numberOfInputs: 0, outputChannelCount: [1],
      processorOptions: {at, gate, end, p, seed, string, fret, hz: Math.min(2400, Math.max(36, v.freq))}})
    return {node, end: end / sr, bend: bend => node.port.postMessage({bend}), stop: () => node.port.postMessage('stop')}
  })
}
