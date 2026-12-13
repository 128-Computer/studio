// SPDX-License-Identifier: GPL-3.0-or-later
// One tape per track. Write continuously, read fractional positions in the past.
export default async function setup({worklet, chain, insert}) {
  await worklet('overtime-128', () => {
    registerProcessor('overtime-128', class extends AudioWorkletProcessor {
      constructor({processorOptions: o}) {
        super()
        this.queue = []
        this.nextReport = 0
        this.live = o.live
        this.start = o.at
        this.p = o.params
        this.bar = Math.round(sampleRate / o.cps)
        // Reverse and custom playback may still need the oldest frame of
        // the previous window while writing the last frame of the next.
        this.maxWindow = Math.min(8 * this.bar, sampleRate * 64)
        this.size = 2 * this.maxWindow + 4
        this.tape = [new Float32Array(this.size), new Float32Array(this.size)]
        this.prev = [0, 0]
        this.offset = [0, 0]
        this.port.onmessage = ({data}) => {
          if (data.stop) this.dead = true
          else if (data.edit) {
            this.p = data.edit
            this.queue.length = 0
          } else {
            this.queue.push(data)
            if (this.queue.length > 1 && data.at < this.queue[this.queue.length - 2].at) this.queue.sort((a, b) => a.at - b.at)
          }
        }
      }
      process([input], [out]) {
        if (this.dead) return false
        for (let i = 0; i < out[0].length; i++) {
          const frame = currentFrame + i, n = frame - this.start
          if (n < 0) continue
          while (this.queue.length && this.queue[0].at <= frame) {
            const msg = this.queue.shift()
            this.p = msg.params
            this.bar = Math.round(sampleRate / msg.cps)
          }
          const p = this.p
          const len = Math.max(1, Math.min(this.maxWindow, Math.round(this.bar * 2 ** (Math.round(p.length) - 5))))
          const phase = n % len / len
          if (this.live && frame >= this.nextReport) {
            this.nextReport = frame + sampleRate / 30
            this.port.postMessage({phase, mode: Math.round(p.mode), length: Math.round(p.length)})
          }
          const block = n - n % len
          const j = Math.min(3, Math.floor(phase * 4)), u = phase * 4 - j
          let pos = n
          if (p.mode < .5) pos = block - len + phase * len
          else if (p.mode < 1.5) pos = block + phase * len * .5
          else if (p.mode < 2.5) pos = block - 1 - phase * len
          else if (p.mode < 3.5) {
            if (this.freeze == null || this.frozenLength !== len) {
              this.freeze = Math.max(0, block - len)
              this.frozenLength = len
            }
            pos = this.freeze + phase * len
          } else {
            const a = p['t' + j], b = p['t' + (j + 1)]
            pos = block - len + (a + (b - a) * u) * (len - 1)
          }
          if (p.mode < 2.5 || p.mode >= 3.5) this.freeze = null
          // Pass the first window until enough tape has been captured.
          if (pos < 0 || (block === 0 && p.mode >= 3.5)) pos = n
          const amp = p['v' + j] * (1 - u) + p['v' + (j + 1)] * u
          const jump = Math.abs(pos - this.last) > 8
          this.last = pos
          const a = Math.floor(pos), frac = pos - a
          for (let c = 0; c < 2; c++) {
            const raw = (input[c] ?? input[0])?.[i] ?? 0, x = Number.isFinite(raw) ? raw : 0, tape = this.tape[c]
            if (this.freeze == null || n < len) tape[n % this.size] = x
            let y = tape[a % this.size] * (1 - frac) + tape[(a + 1) % this.size] * frac
            if (jump) this.offset[c] = this.prev[c] - y
            y += this.offset[c]
            this.offset[c] *= .96
            this.prev[c] = y
            out[c][i] = x * (1 - p.mix) + y * p.mix * amp
          }
        }
        return true
      }
    })
  })
  chain('overtime', (v, p) => insert(v, 'overtime-128', p))
}
