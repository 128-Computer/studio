// SPDX-License-Identifier: GPL-3.0-or-later
// Parallel constant-Q bandpass pairs. A supplies envelopes, B supplies phase.
export default async function setup({worklet, chain, insert, send}) {
  chain('wire', (v, p) => send(v, Math.round(p.bus), p.thru))
  chain('crosswire', (v, p) => insert(v, 'crosswire-128', p, Math.round(p.bus)))
  await worklet('crosswire-128', () => {
    const N = 24
    registerProcessor('crosswire-128', class extends AudioWorkletProcessor {
      constructor({processorOptions: o}) {
        super()
        this.q = []
        this.live = o.live
        this.nextReport = 0
        this.bands = new Float32Array(N * 2)
        this.port.onmessage = ({data}) => {
          if (data.stop) this.dead = true
          else if (data.edit) {
            this.configure(data.edit)
            this.q.length = 0
          } else {
            this.q.push(data)
            if (this.q.length > 1 && data.at < this.q[this.q.length - 2].at) this.q.sort((a, b) => a.at - b.at)
          }
        }
        this.filter = Array.from({length: N}, (_, i) => {
          const w = 2 * Math.PI * Math.min(.43, 82 * 2 ** (i / 3.35) / sampleRate)
          const a = Math.sin(w) / 8
          return {k: a / (1 + a), c: 2 * Math.cos(w) / (1 + a), d: (1 - a) / (1 + a),
            ax: 0, ay: 0, bx: 0, by: 0, env: 0, power: 0, gain: 0}
        })
        this.phase = this.a1 = this.a2 = this.b1 = this.b2 = 0
        this.configure(o.params)
      }
      configure(p) {
        this.p = p
        this.release = 1 / (sampleRate * (.008 + .14 * (1 - p.focus)))
        this.shift = Math.round(p.formant * 3.35 / 12)
        this.step = p.pitch / sampleRate
        for (let i = 0; i < N; i++) this.filter[i].gain = 2 ** ((i / N - .5) * 3 * p.tilt)
      }
      process([A, B], [out]) {
        if (this.dead) return false
        for (let i = 0; i < out[0].length; i++) {
          while (this.q.length && this.q[0].at <= currentFrame + i) this.configure(this.q.shift().params)
          const p = this.p
          this.phase = (this.phase + this.step) % 1
          const a0 = A[0]?.[i], a1 = (A[1] ?? A[0])?.[i]
          const b0 = B?.[0]?.[i], b1 = (B?.[1] ?? B?.[0])?.[i]
          const a = ((Number.isFinite(a0) ? a0 : 0) + (Number.isFinite(a1) ? a1 : 0)) * .5 * p.gainA
          const b = (p.bus < .5 ? (this.phase - .5) * .44 :
            ((Number.isFinite(b0) ? b0 : 0) + (Number.isFinite(b1) ? b1 : 0)) * .5) * p.gainB
          let y = 0, energy = 0
          for (let j = 0; j < N; j++) {
            const f = this.filter[j]
            const x = f.k * (a - this.a2) + f.c * f.ax - f.d * f.ay
            const z = f.k * (b - this.b2) + f.c * f.bx - f.d * f.by
            f.ay = f.ax; f.ax = x; f.by = f.bx; f.bx = z
            f.env += (Math.abs(x) - f.env) * (Math.abs(x) > f.env ? .018 : this.release)
            f.power += (Math.abs(z) - f.power) * .004
            const env = this.filter[j - this.shift]?.env ?? 0
            y += z * Math.min(12, env / (.008 + f.power)) * f.gain
            energy += f.env
          }
          this.a2 = this.a1; this.a1 = a; this.b2 = this.b1; this.b1 = b
          const carrier = p.bus < .5 ? b * Math.min(1, energy * 5) : b
          const wet = 1 - Math.abs(2 * p.morph - 1)
          const sample = (p.morph < .5 ? a : carrier) * (1 - wet) + Math.tanh(1.4 * y) * wet
          out[0][i] = out[1][i] = sample
        }
        if (this.live && currentFrame >= this.nextReport) {
          this.nextReport = currentFrame + sampleRate / 30
          for (let j = 0; j < N; j++) {
            this.bands[j] = this.filter[j].env
            this.bands[N + j] = this.filter[j].power
          }
          this.port.postMessage({bands: this.bands})
        }
        return true
      }
    })
  })
}
