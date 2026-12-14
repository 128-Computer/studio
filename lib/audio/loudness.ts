// SPDX-License-Identifier: AGPL-3.0-or-later
// K-weighting filter (BS.1770) coefficients for any sample rate: a high
// shelf, then a high pass. Same as scripts/render.mjs uses on the output.
export function kWeight(fs: number) {
  let K = Math.tan(Math.PI * 1681.974450955533 / fs), Q = .7071752369554196
  const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** .4996667741545416
  let a0 = 1 + K / Q + K * K
  const shelf = {b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]}
  K = Math.tan(Math.PI * 38.13547087602444 / fs); Q = .5003270373238773
  a0 = 1 + K / Q + K * K
  const hp = {b: [1, -2, 1], a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]}
  return [shelf, hp]
}

// 4× interpolation for the comparison meter. Windowed sinc, 24 taps per phase.
const phases = [.25, .5, .75].map(offset => {
  const taps = Float64Array.from({length: 24}, (_, i) => {
    const t = Math.PI * (i - 11 - offset)
    return Math.sin(t) / t * (.5 + .5 * Math.cos(t / 12))
  })
  const sum = taps.reduce((a, b) => a + b)
  return taps.map(x => x / sum)
})
const loud = (x: number) => -.691 + 10 * Math.log10(x)
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length

export function measure(channels: Float32Array[], rate: number) {
  let peak = 0, sum = 0
  const hop = Math.round(rate / 10), n = channels[0].length
  const steps = new Float64Array(Math.ceil(n / hop))
  for (const samples of channels) {
    const y = Float64Array.from(samples)
    for (const {a, b} of kWeight(rate)) {
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0
      for (let i = 0; i < n; i++) {
        const x = y[i]
        const v = b[0] * x + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2
        x2 = x1; x1 = x; y2 = y1; y1 = v; y[i] = v
      }
    }
    for (let i = 0; i < n; i++) {
      steps[Math.floor(i / hop)] += y[i] * y[i]
      peak = Math.max(peak, Math.abs(samples[i]))
      sum += samples[i] ** 2
      if (i < 11 || i + 12 >= n) continue
      for (const phase of phases) {
        let p = 0
        for (let k = 0; k < phase.length; k++) p += phase[k] * samples[i - 11 + k]
        peak = Math.max(peak, Math.abs(p))
      }
    }
  }
  const blocks: number[] = []
  for (let i = 3; i < Math.floor(n / hop); i++) {
    const energy = (steps[i] + steps[i-1] + steps[i-2] + steps[i-3]) / (4 * hop)
    if (loud(energy) > -70) blocks.push(energy)
  }
  const gate = mean(blocks) / 10
  const lufs = blocks.length ? loud(mean(blocks.filter(x => x > gate))) : -Infinity
  const tp = 20 * Math.log10(peak)
  return {lufs, tp, crest: sum > 0 ? tp - 10 * Math.log10(sum / n / channels.length) : 0}
}

export function trimForMatch(a: number, b: number) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('No measurable audio in this range. Try a different bar or check mute and solo.')
  return [Math.min(0, b - a), Math.min(0, a - b)]
}
