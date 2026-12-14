// SPDX-License-Identifier: AGPL-3.0-or-later
// Compute the stage feed directly from the mastered audio. No second playback clock.
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const size = 2048
const windowWeights = Float32Array.from({length: size}, (_, i) => .5 - .5 * Math.cos(i * 2 * Math.PI / size))

export function analyser(left: Float32Array, right: Float32Array, rate: number) {
  const spec = new Uint8Array(128), wave = new Uint8Array(512)
  const coefficients = Float64Array.from(spec, (_, k) => 2 * Math.cos(2 * Math.PI * 45 * 320 ** (k / 127) / rate))
  const samples = new Float32Array(size)
  return (time: number) => {
    const start = Math.round(time * rate) - size / 2
    let sum = 0
    for (let i = 0; i < size; i++) {
      const l = left[start + i] || 0, r = right[start + i] || 0
      sum += (l * l + r * r) / 2
      samples[i] = (l + r) * .5 * windowWeights[i]
      if (i % 4 === 0) wave[i / 4] = clamp(.5 + (l + r) * .35) * 255
    }
    // Goertzel filters on a log scale. Fast attack with a short visual decay.
    for (let k = 0; k < spec.length; k++) {
      const c = coefficients[k]
      let a = 0, b = 0
      for (let i = 0; i < size; i++) {
        const v = samples[i] + c * a - b
        b = a
        a = v
      }
      const mag = Math.sqrt(Math.max(0, a * a + b * b - c * a * b)) * 4 / size
      spec[k] = Math.max(spec[k] * .84, clamp(1 + Math.log10(mag + 1e-6) / 3.15) * 255)
    }
    const band = (lo: number, hi: number) => Math.max(...spec.subarray(lo, hi)) / 255
    return {spec, wave, low: band(0, 29) ** 3, mid: band(29, 83) ** 3, high: band(83, 128) ** 2, energy: Math.sqrt(sum / size)}
  }
}
