// SPDX-License-Identifier: AGPL-3.0-or-later
// Windows showing the same track share one snapshot. FFT data is lazy.
const snapshots = new WeakMap<AnalyserNode, ReturnType<typeof snapshot>>()
function snapshot(a: AnalyserNode) {
  const samples = new Float32Array(a.fftSize), bins = new Uint8Array(a.frequencyBinCount)
  let waveTime = -1, fftTime = -1
  const wave = {samples, rms: 0, peak: 0, attack: 0}
  function read() {
    const now = a.context.currentTime, dt = now - waveTime
    if (dt < .008) return wave
    waveTime = now
    a.getFloatTimeDomainData(samples)
    let sum = 0, peak = 0
    for (let i=0; i<samples.length; i++) {
      const v = samples[i]
      sum += v*v
      peak = Math.max(peak, Math.abs(v))
    }
    const rms = Math.min(1, Math.sqrt(sum/samples.length))
    const rise = rms - (dt > .25 ? 0 : wave.rms)
    wave.attack = Math.min(1, Math.max(wave.attack*Math.exp(-dt*12), rise*13))
    wave.rms = rms
    wave.peak = Math.min(1, peak)
    return wave
  }
  function spectrum() {
    const now = a.context.currentTime
    if (now - fftTime >= .008) {
      a.getByteFrequencyData(bins)
      fftTime = now
    }
    return bins
  }
  function band(low: number, high: number) {
    const data = spectrum(), hz = a.context.sampleRate/a.fftSize
    const start = Math.max(1,Math.floor(low/hz)), end = Math.min(data.length,Math.ceil(high/hz))
    let sum = 0
    for (let i=start; i<end; i++) sum += data[i]
    return sum/Math.max(1,end-start)/255
  }
  return {read, spectrum, band, samples}
}

export function trackSignal(a: AnalyserNode) {
  let s = snapshots.get(a)
  if (!s || s.samples.length !== a.fftSize) {
    s = snapshot(a)
    snapshots.set(a,s)
  }
  return s
}
