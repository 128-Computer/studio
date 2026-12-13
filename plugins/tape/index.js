// Tape: shape for saturation, a low-pass that closes as the tape ages, and
// wow and flutter as a modulated delay line, so the pitch bends on anything
// that passes through: samples, synths and a song's own Web Audio sounds.
// The wobble runs on the context clock, so every voice drifts together like
// one reel.
export default async function setup({chain, worklet, effect}) {
  await worklet('tape-wow-128', () => {
    registerProcessor('tape-wow-128', class extends AudioWorkletProcessor {
      constructor({processorOptions: o}) {
        super()
        this.depth = o.depth; this.rate = o.rate; this.flutter = o.flutter
        this.size = Math.ceil(sampleRate * .03)
        this.buf = [new Float32Array(this.size), new Float32Array(this.size)]
        this.w = 0; this.idle = 0; this.started = false
        this.waitLimit = Math.ceil(sampleRate * 6 / 128)
        this.tailLimit = Math.ceil(sampleRate * .6 / 128)
      }
      process([input], [output]) {
        const n = output[0].length, chans = output.length, size = this.size
        const base = .008 * sampleRate, wowAmp = this.depth * sampleRate, flAmp = this.flutter * sampleRate
        let loud = 0
        for (let k = 0; k < n; k++) {
          const time = (currentFrame + k) / sampleRate
          const lfo = Math.sin(2 * Math.PI * this.rate * time) + .35 * Math.sin(2 * Math.PI * this.rate * 2.13 * time + 1.3)
          const fl = Math.sin(2 * Math.PI * 7.3 * time) * .6 + Math.sin(2 * Math.PI * 11.9 * time) * .4
          const d = base + wowAmp * (1 + lfo / 1.35) + flAmp * (1 + fl)
          let rp = this.w - d
          while (rp < 0) rp += size
          const i0 = Math.floor(rp), f = rp - i0, i1 = (i0 + 1) % size
          for (let c = 0; c < chans; c++) {
            const raw = (input[c] ?? input[0])?.[k] ?? 0
            const x = Number.isFinite(raw) ? raw : 0
            const b = this.buf[c] ?? this.buf[0]
            b[this.w] = x
            output[c][k] = b[i0] + (b[i1] - b[i0]) * f
            loud = Math.max(loud, Math.abs(x))
          }
          this.w = (this.w + 1) % size
        }
        if (input.length && loud > 1e-6) { this.started = true; this.idle = 0 }
        else this.idle++
        return this.idle < (this.started ? this.tailLimit : this.waitLimit)
      }
    })
  })

  effect('tapewow', ({audioContext, fx}) => new AudioWorkletNode(audioContext, 'tape-wow-128', {
    numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
    processorOptions: {depth: Number(fx.tapewow) || 0, rate: fx.taperate ?? 1, flutter: fx.tapeflutter ?? 0},
  }))

  chain('tape', (v, {drive, wow, age}, t) => {
    const out = {...v}
    if (drive > 0) {
      out.shape = Math.min(.92, (v.shape ?? 0) + drive * .78)
      out.gain = (v.gain ?? 1) * (1 - drive * .38)
    }
    if (wow > 0) {
      const drift = .65 + .35 * Math.sin(t * Math.PI / 2)
      out.tapewow = (wow * .0032 + age * .0006) * drift
      out.taperate = .55 + wow * .9 + age * .6
      out.tapeflutter = wow * .00012 + age * .00008
    }
    if (age > .02) {
      out.cutoff ??= Math.round(18000 * (1 - age) ** 2.2 + 1400)
      out.hcutoff ??= Math.round(25 + age * 140)
    }
    return out
  })
}
