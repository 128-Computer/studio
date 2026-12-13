// Glacier: Paul Nasca's extreme-stretch idea, written from its published
// description. Overlapping windows walk through the source far slower than
// they are laid down; each keeps its spectrum's magnitudes and gets random
// phases, so transients melt and everything sustains.

function fft(re, im, inverse) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (inverse ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a)
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2
        const tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr
        re[q] = re[p] - tr; im[q] = im[p] - ti
        re[p] += tr; im[p] += ti
        const nr = cr * wr - ci * wi
        ci = cr * wi + ci * wr; cr = nr
      }
    }
  }
}

function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = Math.imul(s ^ s >>> 15, 2246822507) ^ Math.imul(s ^ s >>> 13, 3266489909), s ^= s >>> 16) >>> 0) / 4294967296
}

export async function paulstretch(input, stretch, windowSec, ctx, pause) {
  const sr = input.sampleRate
  const n = 2 ** Math.max(8, Math.min(16, Math.round(Math.log2(windowSec * sr))))
  const half = n / 2
  const win = new Float32Array(n)
  for (let i = 0; i < n; i++) win[i] = Math.pow(1 - Math.pow(2 * i / n - 1, 2), 1.25)
  const inLen = input.length
  const outLen = Math.min(Math.ceil(inLen * stretch) + n, sr * 120)
  const out = ctx.createBuffer(input.numberOfChannels, outLen, sr)
  const hopIn = half / stretch
  const frames = Math.ceil((outLen - n) / half) + 1
  const re = new Float64Array(n), im = new Float64Array(n)
  let srcPeak = 0, outPeak = 0
  for (let c = 0; c < input.numberOfChannels; c++) {
    const x = input.getChannelData(c), y = out.getChannelData(c)
    for (let i = 0; i < inLen; i++) srcPeak = Math.max(srcPeak, Math.abs(x[i]))
    const rand = rng(1234 + c * 977)
    for (let f = 0; f < frames; f++) {
      const pos = Math.floor(f * hopIn)
      for (let i = 0; i < n; i++) { re[i] = (x[pos + i] ?? 0) * win[i]; im[i] = 0 }
      fft(re, im, false)
      for (let k = 1; k < half; k++) {
        const mag = Math.hypot(re[k], im[k]), ph = rand() * 2 * Math.PI
        re[k] = mag * Math.cos(ph); im[k] = mag * Math.sin(ph)
        re[n - k] = re[k]; im[n - k] = -im[k]
      }
      re[0] = Math.abs(re[0]); im[0] = 0; im[half] = 0
      fft(re, im, true)
      const at = f * half
      for (let i = 0; i < n && at + i < outLen; i++) y[at + i] += re[i] / n * win[i]
      if (f % 6 === 5) await pause()
    }
    for (let i = 0; i < outLen; i++) outPeak = Math.max(outPeak, Math.abs(y[i]))
  }
  if (outPeak > 0) for (let c = 0; c < out.numberOfChannels; c++) {
    const y = out.getChannelData(c), g = srcPeak / outPeak
    for (let i = 0; i < outLen; i++) y[i] *= g
  }
  return out
}

export default function setup({bufferSound, chain, webaudio, yieldToMain, isSample}) {
  const rate = () => webaudio.getAudioContext?.()?.sampleRate ?? 44100
  const key = v => `glacier:${rate()}:${v.glacierbank ?? v.bank ?? ''}:${v.glaciersrc}:${v.n ?? 0}:${v.glacierstretch}:${v.glacierwindow}`
  const source = v => ({s: v.glaciersrc, bank: (v.glacierbank ?? v.bank) || undefined, n: v.n, stretch: v.glacierstretch, window: v.glacierwindow})
  const make = (buffer, src, ctx) => paulstretch(buffer, src.stretch, src.window, ctx ?? webaudio.getAudioContext(), yieldToMain)
  bufferSound('glacier', {key, source, make})

  chain('glacier', (v, {stretch, window}) => {
    if (!v.s || v.s === 'glacier' || !isSample(v)) return v
    return {
      ...v, s: 'glacier', bank: undefined,
      pluginSource: {s: v.s, bank: v.bank, n: v.n, note: v.note},
      glaciersrc: v.s, glacierbank: v.bank ?? '', glacierstretch: stretch, glacierwindow: window,
    }
  })
}
