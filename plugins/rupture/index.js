// SPDX-License-Identifier: GPL-3.0-or-later
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
export const sliceCount = (count = 8) => clamp(Math.round(count), 2, 32)

// Scan once per decoded buffer. Changing the count reuses the ranked attacks,
// waveform and reversed audio. Eight slices retain the original spacing rule.
const previews = new WeakMap()
export const preview = (wave, count, grid) => previews.get(wave)?.(count, grid)

export function analyse(data, rate) {
  const hop = Math.max(1, Math.round(rate * .005)), n = data.length
  const candidates = []
  let avg = 0
  for (let i = 0; i < n; i += hop) {
    let e = 0
    for (let j = i; j < Math.min(n, i + hop); j++) e += data[j] ** 2
    e = Math.sqrt(e / hop)
    if (e > avg * 1.5 + .002) candidates.push([i, e - avg])
    avg += (e - avg) * .23
  }
  candidates.sort((a, b) => b[1] - a[1])
  const wave = new Float32Array(440)
  for (let i = 0; i < n; i++) {
    const x = Math.floor(i * wave.length / n)
    wave[x] = Math.max(wave[x], Math.abs(data[i]))
  }
  const maps = new Map()
  function regions(count = 8, grid = 0) {
    const size = Math.min(n, sliceCount(count))
    const key = grid >= .5 ? -size : size
    if (!maps.has(key)) maps.set(key, grid >= .5
      ? Array.from({length: size+1}, (_, i) => Math.round(i * n / size))
      : attacks(candidates, n, rate, size))
    return maps.get(key)
  }
  previews.set(wave, regions)
  return {bounds: regions(), regions, wave, n}
}

function attacks(candidates, n, rate, size) {
  const bounds = [0, n]
  const gap = Math.min(n / (1.5 * size), Math.max(rate * .042, n / (5 * size)))
  for (const [at] of candidates) {
    if (bounds.length >= size + 1) break
    if (bounds.every(b => Math.abs(at - b) >= gap)) bounds.push(at)
  }
  while (bounds.length < size + 1) {
    bounds.sort((a, b) => a - b)
    let k = 1
    for (let i = 2; i < bounds.length; i++) if (bounds[i] - bounds[i-1] > bounds[k] - bounds[k-1]) k = i
    bounds.push(Math.floor((bounds[k] + bounds[k-1]) / 2))
  }
  return bounds.sort((a, b) => a - b)
}

// Store interior cuts as fractions so a score survives a change of sample rate.
// Fall back to the whole automatic map if a hand edit would cross a neighbour.
export function boundaries(base, marks) {
  if (!Array.isArray(marks) || marks.length !== base.length - 2) return base
  const n = base.at(-1)
  const cuts = [0, ...marks.map(x => Math.round(x * n)), n]
  return cuts.every((x,i) => !i || x > cuts[i-1]) ? cuts : base
}

export function groove(source, bounds) {
  const name = source.bank ? source.bank + '_' + source.s : source.s
  if (!name || !/^[\w-]+$/.test(name)) return null
  const sound = name + (Number.isInteger(source.n) ? ':' + source.n : '')
  const weights = bounds.slice(1).map((end,i) => end - bounds[i])
  const rhythm = fn => weights.map((w,i) => fn(i) + '@' + w).join(' ')
  const marks = bounds.slice(1,-1).map(x => Number((x / bounds.at(-1)).toFixed(8)))
  return 's("' + rhythm(() => sound) + '").rupture({count: ' + weights.length +
    ',\n  slice: "' + rhythm(i => i+1) + '",\n  marks: [' + marks.join(', ') + ']})'
}

const cache = new WeakMap()
export default function setup({chain, instrument, sound, isSample, buffer, manifest}) {
  const defaults = Object.fromEntries((manifest?.params?.rupture ?? []).map(x => [x.name, x.default]))
  chain('rupture', (v, p) => v.s && isSample(v) ? {...instrument(v, 'rupturevoice', p), sliceDisplay: {}} : v)
  sound('rupturevoice', async (ctx, t, v) => {
    if (!v.pluginSource || !isSample(v.pluginSource)) return {node: new GainNode(ctx, {gain: 0}), end: t + .01}
    const src = await buffer(v.pluginSource), p = {...defaults, ...v.rupturevoice}
    const sr = src.sampleRate
    if (!cache.has(src)) cache.set(src, analyse(src.getChannelData(0), sr))
    const analysis = cache.get(src)
    const {wave, n, regions} = analysis
    const bounds = boundaries(regions(p.count, p.grid), p.marks)
    const k = clamp(Math.round(p.slice) - 1, 0, bounds.length - 2)
    const start = bounds[k], stop = bounds[k+1]
    const speed = 2 ** (p.pitch / 12) * Math.max(.01, Math.abs(v.speed ?? 1))
    let data = src, offset = start
    const last = p.play >= .5 ? src.length : stop
    if (v.sliceDisplay) Object.assign(v.sliceDisplay, {bounds, wave, n, k, t, rate: sr, speed, last, reverse: p.reverse >= .5})
    if (p.reverse >= .5) {
      if (!analysis.reverse) {
        const rev = ctx.createBuffer(src.numberOfChannels, src.length, sr)
        for (let c = 0; c < src.numberOfChannels; c++) rev.getChannelData(c).set(src.getChannelData(c).slice().reverse())
        analysis.reverse = rev
      }
      data = analysis.reverse
      offset = src.length - last
    }
    const duration = Math.max(1 / sr, Math.min((last - start) / sr / speed, p.cut >= .5 ? v.duration : Infinity))
    const end = t + duration
    const voice = new AudioBufferSourceNode(ctx, {buffer: data, playbackRate: speed})
    const amp = new GainNode(ctx, {gain: 0})
    const filter = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: clamp(p.tone ?? 20000, 20, sr * .46)})
    voice.connect(filter).connect(amp)
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(1, t + Math.min(.002, duration / 4))
    amp.gain.setValueAtTime(1, end - Math.min(duration * .7, .004 + p.fade * duration))
    amp.gain.linearRampToValueAtTime(0, end)
    voice.start(t, offset / sr); voice.stop(end)
    return {node: amp, end, stop: at => { try { voice.stop(Math.min(end, at)) } catch {} }}
  })
}
