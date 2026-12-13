// A model of the early-80s polysynth chorus, written from the hardware's
// published behaviour: mono in, one bucket-brigade line read by two taps, a
// triangle LFO sweeping the left tap and its inverse the right.
// I: 0.513 Hz, 1.66–5.35 ms. II: 0.863 Hz, same depth. I+II: 9.75 Hz, shallow.
export default async function setup({worklet, effect, chain}) {
  await worklet('sixty-128', () => {
    const MODES = [null, [.513, 1.66, 5.35], [.863, 1.66, 5.35], [9.75, 3.28, 3.98]]
    registerProcessor('sixty-128', class extends AudioWorkletProcessor {
      constructor({processorOptions: o = {}}) {
        super()
        this.mode = MODES[o.mode] ?? MODES[1]
        this.mix = o.mix ?? .5
        this.hiss = o.hiss ?? 0
        this.size = Math.ceil(sampleRate * .008) + 2
        this.buf = new Float32Array(this.size)
        this.w = 0
        this.lp = [0, 0]
        this.env = 0
        this.idle = 0
        this.started = false
        this.waitLimit = Math.ceil(sampleRate * 6 / 128)
        this.tailLimit = Math.ceil(sampleRate * .6 / 128)
        this.k = Math.exp(-2 * Math.PI * 9000 / sampleRate)
      }
      tap(ms) {
        const d = ms * .001 * sampleRate
        let r = this.w - d
        while (r < 0) r += this.size
        const a = Math.floor(r), f = r - a
        return this.buf[a] * (1 - f) + this.buf[(a + 1) % this.size] * f
      }
      process([input], [out]) {
        const L = input?.[0], R = input?.[1] ?? L
        const [rate, lo, hi] = this.mode, span = hi - lo
        const n = out[0].length, oL = out[0], oR = out[1] ?? out[0]
        let loud = 0
        for (let s = 0; s < n; s++) {
          const rl = L ? L[s] : 0, rr = R ? R[s] : 0
          const xl = Number.isFinite(rl) ? rl : 0, xr = Number.isFinite(rr) ? rr : 0, mono = .5 * (xl + xr)
          loud = Math.max(loud, Math.abs(xl), Math.abs(xr))
          this.env = Math.max(Math.abs(mono), this.env * .9995)
          this.buf[this.w] = mono + (this.hiss ? (Math.random() * 2 - 1) * this.hiss * .012 * Math.min(1, this.env * 6) : 0)
          const ph = ((currentFrame + s) / sampleRate * rate) % 1
          const tri = 1 - 4 * Math.abs(ph - .5)
          let wl = this.tap(lo + span * (.5 + .5 * tri)), wr = this.tap(lo + span * (.5 - .5 * tri))
          this.lp[0] = wl = wl + (this.lp[0] - wl) * this.k
          this.lp[1] = wr = wr + (this.lp[1] - wr) * this.k
          const dry = 1 - this.mix * .35
          oL[s] = xl * dry + wl * this.mix
          oR[s] = xr * dry + wr * this.mix
          if (++this.w >= this.size) this.w = 0
        }
        if (L && loud > 1e-6) { this.started = true; this.idle = 0 }
        else this.idle++
        return this.idle < (this.started ? this.tailLimit : this.waitLimit)
      }
    })
  })

  effect('sixtychorus', ({audioContext, fx}) => new AudioWorkletNode(audioContext, 'sixty-128', {
    numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
    processorOptions: {mode: fx.sixtychorus, mix: fx.sixtymix ?? .5, hiss: fx.sixtyhiss ?? 0},
  }))

  chain('sixty', (v, {i, ii, mix, hiss}) => {
    const mode = (i >= .5 ? 1 : 0) + (ii >= .5 ? 2 : 0)
    return mode ? {...v, sixtychorus: mode, sixtymix: mix, sixtyhiss: hiss} : v
  })
}
