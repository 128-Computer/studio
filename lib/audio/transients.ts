// SPDX-License-Identifier: AGPL-3.0-or-later
// Transients inside a recording and short-passage stem comparisons. Pure
// functions over Float32Arrays, so tests can feed controlled signals.

export type Transient = {ms: number, kind: 'kick' | 'snare' | 'hat' | 'other', tailMs: number, lowHz: number | null, db: number}

function biquad(x: Float32Array, rate: number, type: 'lowpass' | 'highpass', f: number, q = Math.SQRT1_2) {
  const w = 2 * Math.PI * f / rate, cos = Math.cos(w), alpha = Math.sin(w) / (2 * q)
  const b0 = type === 'lowpass' ? (1 - cos) / 2 : (1 + cos) / 2, b1 = type === 'lowpass' ? 1 - cos : -(1 + cos)
  const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha
  const y = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v
  }
  return y
}

const frames = (x: Float32Array, hop: number) => {
  const out = new Float64Array(Math.ceil(x.length / hop))
  for (let i = 0; i < x.length; i++) out[(i / hop) | 0] += x[i] * x[i]
  return out
}
const dB = (p: number) => 10 * Math.log10(p + 1e-12)

export function mono(channels: Float32Array[], limitFrames = Infinity) {
  const n = Math.min(channels[0].length, limitFrames)
  if (channels.length === 1) return channels[0].subarray(0, n)
  const out = new Float32Array(n)
  for (const ch of channels) for (let i = 0; i < n; i++) out[i] += ch[i] / channels.length
  return out
}

// Onsets where the full band or the upper band jumps at least 9 dB over the
// recent average and sits within 40 dB of the loudest moment. Each onset is
// typed by where its first 30 ms of energy sits: under 150 Hz, over 5 kHz or between.
export function findTransients(x: Float32Array, rate: number): Transient[] {
  const hop = Math.max(1, Math.round(rate * .004)), msPer = hop * 1000 / rate
  const low = biquad(biquad(x, rate, 'lowpass', 150), rate, 'lowpass', 150)
  const high = biquad(biquad(x, rate, 'highpass', 5000), rate, 'highpass', 5000)
  const upper = biquad(x, rate, 'highpass', 1000)
  const all = frames(x, hop), lo = frames(low, hop), hi = frames(high, hop), up = frames(upper, hop)
  let loudest = 0
  for (let i = 0; i < all.length; i++) if (all[i] > loudest) loudest = all[i]
  const floor = loudest * 1e-4
  const onsets: number[] = []
  let avgAll = 0, avgUp = 0, last = -1e9
  for (let i = 0; i < all.length; i++) {
    const jump = Math.max(dB(all[i]) - dB(avgAll), dB(up[i]) - dB(avgUp))
    if (all[i] > floor && jump >= 9 && (i - last) * msPer >= 30) { onsets.push(i); last = i }
    avgAll = avgAll * .7 + all[i] * .3
    avgUp = avgUp * .7 + up[i] * .3
  }
  return onsets.map((i, k) => {
    const n = Math.max(1, Math.round(30 / msPer))
    let a = 0, l = 0, h = 0, peak = 0
    for (let j = i; j < Math.min(all.length, i + n); j++) { a += all[j]; l += lo[j]; h += hi[j]; peak = Math.max(peak, all[j]) }
    const lowShare = l / (a || 1), highShare = h / (a || 1)
    const kind = lowShare > .5 ? 'kick' : highShare > .45 && lowShare < .1 ? 'hat' : lowShare < .4 ? 'snare' : 'other'
    const next = onsets[k + 1] ?? all.length
    const env = kind === 'kick' ? lo : all
    let top = 0, end = i
    for (let j = i; j < Math.min(next, i + n); j++) if (env[j] > top) { top = env[j]; end = j }
    while (end < next && env[end] > top * .01) end++
    let lowHz: number | null = null
    if (kind === 'kick') {
      const s = (i + Math.round(15 / msPer)) * hop, e = Math.min(low.length, s + Math.round(rate * .06))
      let crossings = 0
      for (let j = s + 1; j < e; j++) if ((low[j - 1] < 0) !== (low[j] < 0)) crossings++
      lowHz = e > s ? Math.round(crossings / 2 / ((e - s) / rate)) || null : null
    }
    return {ms: Math.round(i * msPer), kind, tailMs: Math.round((end - i) * msPer), lowHz, db: Math.round(dB(peak / hop) * 10) / 10}
  })
}

// One measurement per decoded file, reused across analyses.
const cache = new Map<string, {durationMs: number, hits: Transient[]}>()
export function transientsFor(key: string, channels: Float32Array[], rate: number) {
  let found = cache.get(key)
  if (!found) {
    const x = mono(channels, rate * 30)
    found = {durationMs: channels[0].length * 1000 / rate, hits: findTransients(x, rate)}
    cache.set(key, found)
    if (cache.size > 256) cache.delete(cache.keys().next().value!)
  }
  return found
}

// Third-octave bands from 31.5 Hz to 16 kHz, mean energy in dB over a passage.
export const BANDS = Array.from({length: 28}, (_, i) => Math.round(31.5 * 2 ** (i / 3)))
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr
      }
    }
  }
}
export function bandEnergy(x: Float32Array, rate: number) {
  const size = 8192, hop = 4096
  const out = new Float64Array(BANDS.length)
  const win = Float64Array.from({length: size}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / size))
  const band = Int16Array.from({length: size / 2}, (_, k) => {
    const f = k * rate / size
    return f < BANDS[0] * 2 ** (-1 / 6) ? -1 : Math.min(BANDS.length - 1, Math.round(3 * Math.log2(f / 31.5)))
  })
  let n = 0
  for (let s = 0; s + size <= Math.max(x.length, size); s += hop, n++) {
    const re = new Float64Array(size), im = new Float64Array(size)
    for (let i = 0; i < size; i++) re[i] = (x[s + i] ?? 0) * win[i]
    fft(re, im)
    for (let k = 1; k < size / 2; k++) if (band[k] >= 0) out[band[k]] += re[k] * re[k] + im[k] * im[k]
  }
  return Array.from(out, p => Math.round(dB(p / Math.max(1, n) / (size * size) * 4) * 10) / 10)
}

const energy = (x: Float32Array) => { let s = 0; for (const v of x) s += v * v; return s }

// Compare two stems rendered from the same performance at unchanged gain.
export function compareStems(a: Float32Array, b: Float32Array, rate: number, names: [string, string]) {
  const n = Math.min(a.length, b.length)
  a = a.subarray(0, n); b = b.subarray(0, n)
  const ea = bandEnergy(a, rate), eb = bandEnergy(b, rate)
  const topA = Math.max(...ea), topB = Math.max(...eb)
  const shared = [], masked = []
  for (let i = 0; i < BANDS.length; i++) {
    const aOn = ea[i] > topA - 20, bOn = eb[i] > topB - 20
    if (aOn && bOn && Math.abs(ea[i] - eb[i]) <= 6) shared.push({hz: BANDS[i], [names[0]]: ea[i], [names[1]]: eb[i]})
    if (aOn && eb[i] - ea[i] >= 10) masked.push({hz: BANDS[i], under: names[0], byDb: Math.round((eb[i] - ea[i]) * 10) / 10})
    if (bOn && ea[i] - eb[i] >= 10) masked.push({hz: BANDS[i], under: names[1], byDb: Math.round((ea[i] - eb[i]) * 10) / 10})
  }
  const ta = findTransients(a, rate), tb = findTransients(b, rate)
  const overlaps = []
  for (const x of ta) for (const y of tb) if (Math.abs(x.ms - y.ms) <= 25) overlaps.push({ms: x.ms, offsetMs: y.ms - x.ms, kinds: [x.kind, y.kind]})
  const sum = new Float32Array(n)
  for (let i = 0; i < n; i++) sum[i] = a[i] + b[i]
  const ratio = (s: Float32Array, p: Float32Array, q: Float32Array) => Math.round(10 * Math.log10((energy(s) + 1e-12) / (energy(p) + energy(q) + 1e-12)) * 10) / 10
  const lp = (x: Float32Array) => biquad(x, rate, 'lowpass', 250)
  return {
    levelsDb: {[names[0]]: Math.round(dB(energy(a) / n) * 10) / 10, [names[1]]: Math.round(dB(energy(b) / n) * 10) / 10},
    sharedBands: shared.slice(0, 8), maskedBands: masked.slice(0, 8),
    transientOverlaps: overlaps.slice(0, 12), transientCounts: {[names[0]]: ta.length, [names[1]]: tb.length},
    // Positive: the parts build up when summed. Negative: they cancel.
    sumVsSeparateDb: {full: ratio(sum, a, b), under250Hz: ratio(lp(sum), lp(a), lp(b))},
  }
}
