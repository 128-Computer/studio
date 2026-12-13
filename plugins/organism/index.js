// SPDX-License-Identifier: GPL-3.0-or-later
// Four wavetable corners, two coupled LFOs and overlapping Hann grains.
export default async function setup({chain, instrument, sound, worklet, buffer, isSample, manifest}) {
  const defaults = Object.fromEntries((manifest?.params?.organism ?? []).map(x => [x.name, x.default]))
  const slices = new WeakMap()
  await worklet('organism-128', () => {
    const tau = 2 * Math.PI
    const MAX_GRAINS = 24
    const tables = Array.from({length: 4}, (_, k) => Float32Array.from({length: 2048}, (_, i) => {
      const a = tau * i / 2048
      return [Math.sin(a), Math.sin(a + 2 * Math.sin(a * 3)),
        Math.tanh(3 * Math.sin(a)), Math.sin(a) * Math.cos(5 * a + Math.sin(2 * a))][k]
    }))
    registerProcessor('organism-128', class extends AudioWorkletProcessor {
      constructor({processorOptions: o}) {
        super()
        this.o = o
        this.dead = false
        this.port.onmessage = e => { if (e.data === 'stop') this.dead = true }
        this.grains = Array.from({length: MAX_GRAINS}, () => ({active: false, bank: tables[0], step: 0, pos: 0, age: 0, size: 1, pan: .5}))
        this.slot = this.phase = this.next = this.count = 0
      }
      process(_, [out]) {
        if (this.dead) return false
        const {p, hz, start, end, gate, data, rate} = this.o
        for (let i = 0; i < out[0].length; i++) {
          const n = currentFrame + i - start
          if (n < 0) continue
          if (n >= end) return false
          const clock = (currentFrame + i) / sampleRate * (.015 + p.evolve ** 2 * 1.8)
          const a = Math.sin(clock * tau), b = Math.sin(clock * 3.87 + a * 1.6)
          const x = p.x * .68 + .16 * (a + 1), y = p.y * .68 + .16 * (b + 1)
          const phase = (this.phase += hz / sampleRate * (1 + .003 * b)) % 1
          const idx = Math.floor(2048 * phase)
          const wave = (1 - y) * ((1 - x) * tables[0][idx] + x * tables[1][idx]) +
            y * ((1 - x) * tables[2][idx] + x * tables[3][idx])
          if (n >= this.next) {
            const size = Math.round(sampleRate * (.034 + .14 * (1 - x)))
            const step = (data ? rate / 261.626 : 2048) * hz / sampleRate * (1 + .021 * Math.sin(++this.count * 53))
            const bank = data ?? tables[this.count % 4]
            const g = this.grains[this.slot]
            this.slot = (this.slot + 1) % MAX_GRAINS
            g.active = true; g.bank = bank; g.step = step; g.pos = bank.length * (.08 + .84 * y)
            g.age = 0; g.size = size; g.pan = .5 + .42 * Math.sin(this.count * 2.4)
            this.next = n + Math.round(size / 3)
          }
          let l = 0, r = 0
          for (let k = 0; k < MAX_GRAINS; k++) {
            const g = this.grains[k]
            if (!g.active) continue
            const z = g.bank[Math.floor(g.pos) % g.bank.length] * (.5 - .5 * Math.cos(tau * g.age / g.size))
            l += z * (1 - g.pan); r += z * g.pan
            g.pos += g.step
            if (++g.age >= g.size) g.active = false
          }
          const u = Math.min(3.99999, 4 * n / gate), j = Math.floor(u)
          const shape = p['e' + j] * (1 - u + j) + p['e' + (j + 1)] * (u - j)
          const env = .35 * shape * Math.min(1, n / Math.min(.22 * sampleRate, .35 * gate), (end - n) / (end - gate))
          out[0][i] = env * (wave * p.wave + l * p.grain)
          out[1][i] = env * (wave * p.wave + r * p.grain)
        }
        return true
      }
    })
  })
  chain('organism', (v, p) => instrument(v, 'organismvoice', p))
  sound('organismvoice', async (ctx, t, v) => {
    const p = {...defaults, ...v.organismvoice}
    const src = v.pluginSource && isSample(v.pluginSource) && await buffer(v.pluginSource)
    let data = null
    if (src) {
      data = slices.get(src)
      if (!data) {
        data = src.getChannelData(0).slice(0, 4 * src.sampleRate)
        slices.set(src, data)
      }
    }
    const gate = Math.max(.04, v.duration ?? .5)
    const end = t + gate + .36, sr = ctx.sampleRate
    const hz = Math.max(16, Math.min(Number.isFinite(v.freq) && v.freq > 0 ? v.freq : 220, 6000))
    const node = new AudioWorkletNode(ctx, 'organism-128', {numberOfInputs: 0, outputChannelCount: [2],
      processorOptions: {p, hz, rate: src?.sampleRate, data,
        start: Math.round(t * sr), gate: Math.round(gate * sr), end: Math.round((end - t) * sr)}})
    const stop = () => { node.port.postMessage('stop'); node.disconnect() }
    return {node, end, cleanup: stop, stop}
  })
}
