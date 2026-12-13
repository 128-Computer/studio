// SPDX-License-Identifier: GPL-3.0-or-later
// Damped normal modes. Each excitation injects energy at a point on the body.
export default async function setup({chain, instrument, sound, worklet, isSample, buffer, manifest}) {
  const defaults = Object.fromEntries((manifest?.params?.anima ?? []).map(x => [x.name, x.default]))
  await worklet('anima-128', () => {
    const shapes = [
      [1,2,3,4,5,6,7,8,9,10,11,12],
      [1,1.594,2.136,2.296,2.654,2.917,3.156,3.501,3.6,3.9,4.06,4.3],
      [1,2.756,5.404,8.933,13.34,18.64,24.8,31.9,39.85,48.68,58.4,69],
      [1,1.32,1.87,2.41,2.89,3.54,4.6,5.32,6.23,7.75,8.44,9.9],
    ]
    registerProcessor('anima-128', class extends AudioWorkletProcessor {
      constructor({processorOptions: o}) {
        super()
        this.o = o
        this.seed = 1979
        this.lp = this.last = 0
        this.dead = false
        this.port.onmessage = e => { if (e.data === 'stop') this.dead = true }
        const {p, hz} = o
        const m = p.material
        const hardness = Math.min(1, m * 1.8) * Math.min(1, (1 - m) * 5)
        const ratios = shapes[Math.round(p.body)]
        this.modes = []
        for (let i = 0; i <= ratios.length; i++) {
          const r = ratios[i]
          const f = r ? hz * r * Math.sqrt(1 + m * .00036 * (r * r - 1)) : o.sympathy
          if (!f || f > sampleRate * .45) continue
          const tau = p.decay * (.24 + hardness * .76) / (1 + i * (.3 - .26 * hardness))
          const w = 2 * Math.PI * f / sampleRate, d = Math.exp(-5 / (sampleRate * tau))
          const gain = r ? Math.sin((i + 1) * Math.PI * (.16 + p.excite * .06)) / r ** (1.22 - .64 * hardness) : .17
          this.modes.push({a: 2 * d * Math.cos(w), b: d * d, g: gain * Math.sin(w), x: 0, y: 0})
        }
      }
      process([src], [out]) {
        if (this.dead) return false
        const {start, end, duration, p, hz, sampled} = this.o
        for (let i = 0; i < out[0].length; i++) {
          const n = currentFrame + i - start
          if (n < 0) continue
          if (n >= end) return false
          this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0
          const noise = this.seed / 2147483648, t = n / sampleRate
          this.lp += .24 * (noise - this.lp)
          let x
          if (sampled) x = (src[0]?.[i] ?? 0) * .045
          else if (p.excite < .5) x = n === 0 ? 1 : noise * .12 * Math.exp(-t * 1200)
          else if (p.excite < 1.5) x = this.lp * .28 * Math.exp(-t * 390)
          else if (n < duration) {
            const bow = .045 * Math.sin(t * hz * 6.283185) - this.last * .08
            x = p.excite < 2.5 ? Math.tanh(20 * bow) * .006 + noise * .002 : this.lp * .037
          } else x = 0
          let sum = 0
          for (const m of this.modes) {
            const z = m.a * m.x - m.b * m.y + x * m.g
            m.y = m.x; m.x = z; sum += z
          }
          this.last = sum
          out[0][i] = .62 * Math.tanh(sum * 1.4) * Math.min(1, (end - n) / 512)
        }
        return true
      }
    })
  })
  const history = new WeakMap()
  chain('anima', (v, p) => instrument(v, 'animavoice', p))
  sound('animavoice', async (ctx, t, v) => {
    const p = {...defaults, ...v.animavoice}
    const hz = Math.min(12000, Math.max(24, Number.isFinite(v.freq) && v.freq > 0 ? v.freq : 220))
    const previous = history.get(ctx)
    const sympathy = previous && previous.end > t && previous.t <= t ? previous.hz : 0
    const duration = Math.max(.025, v.duration ?? .25)
    const sampled = v.pluginSource && isSample(v.pluginSource)
    const sustain = sampled || p.excite >= 1.5 ? duration : 0
    const end = t + sustain + p.decay
    history.set(ctx, {hz, t, end})
    const rate = ctx.sampleRate
    const data = sampled && await buffer(v.pluginSource)
    const node = new AudioWorkletNode(ctx, 'anima-128', {outputChannelCount: [1],
      processorOptions: {p, hz, sympathy, sampled: !!data, start: Math.round(t * rate),
        duration: Math.round(duration * rate), end: Math.round((end - t) * rate)}})
    let strike
    if (data) {
      strike = new AudioBufferSourceNode(ctx, {buffer: data})
      strike.connect(node)
      strike.start(t, 0, duration)
    }
    const stop = () => { try { strike?.stop() } catch {} node.port.postMessage('stop'); node.disconnect() }
    return {node, end, cleanup: stop, stop}
  })
}
