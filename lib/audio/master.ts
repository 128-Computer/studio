import {BUS_PROCESSOR, normalizeFX, rack, type Master} from './masterFx.ts'

// The master stage every song plays through, live and when rendering:
//
//   superdough output -> pre -> [song master] -> limiter -> guard -> speakers
//
// A song may do anything with Web Audio, so this is the line it can't cross.
// The limiter keeps peaks under -1 dBFS. The guard runs on the audio thread:
// it zeroes NaN and Infinity (one bad sample can otherwise silence a context
// for good), hard-clips at full scale, and if a song pins the output near full
// scale for over a second (feedback, a runaway oscillator) it fades to silence
// and reports it, so nobody's ears or speakers take the hit.
//
// [song master] only exists while the song calls master({...}):
//
//   fx -> gain -> soft clipper (WaveShaper, 4x oversampled) -> true-peak ceiling
//
// It sits after `pre`, so the guard's runaway check and the render meters
// still see the raw mix, and before the safety limiter, which stays as is.

const GUARD = BUS_PROCESSOR + `
class Guard128 extends AudioWorkletProcessor {
  constructor() {
    super()
    this.hot = 0; this.muted = false; this.fade = 1; this.bad = 0; this.dead = false
    this.port.onmessage = e => {
      if (e.data === 'stop') this.dead = true
      else if (e.data === 'reset') { this.muted = false; this.hot = 0; this.fade = 1 }
    }
  }
  process(inputs, outputs) {
    if (this.dead) return false
    const input = inputs[0], output = outputs[0], raw = inputs[1]
    let peak = 0, bad = 0
    // Input 1 is the signal before the limiter: that's where a runaway shows.
    if (raw) for (const ch of raw) for (let i = 0; i < ch.length; i++) { const a = ch[i] < 0 ? -ch[i] : ch[i]; if (a > peak) peak = a }
    for (let c = 0; c < output.length; c++) {
      const src = input[c] ?? input[0], dst = output[c]
      if (!src) { dst.fill(0); continue }
      for (let i = 0; i < dst.length; i++) {
        let x = src[i]
        if (!(x === x) || x === Infinity || x === -Infinity) { x = 0; bad++ }
        if (x > 1) x = 1; else if (x < -1) x = -1
        dst[i] = x * this.fade
      }
    }
    if (bad && !this.bad) this.port.postMessage({type: 'nan', count: bad})
    this.bad = bad
    // ~1 s with the raw mix 12 dB or more over full scale: treat as runaway.
    this.hot = peak >= 4 ? this.hot + output[0].length : Math.max(0, this.hot - output[0].length * 4)
    if (!this.muted && this.hot > sampleRate) { this.muted = true; this.port.postMessage({type: 'runaway'}) }
    if (this.muted && this.fade > 0) this.fade = Math.max(0, this.fade - output[0].length / (sampleRate * .05))
    return true
  }
}
registerProcessor('guard-128', Guard128)

// Look-ahead true-peak limiter for the song master. Peaks are estimated at 4x
// (windowed-sinc interpolation between samples, stereo-linked); the gain
// needed to keep them under the ceiling is held for the look-ahead window and
// smoothed with a moving average of the same length, so it is fully down
// before the peak arrives, then released exponentially. The audio is delayed
// by the look-ahead (2 ms plus 8 samples).
class Ceiling128 extends AudioWorkletProcessor {
  constructor(o) {
    super()
    const p = o.processorOptions ?? {}
    this.set(p)
    const K = this.K = 8, W = this.W = Math.max(8, Math.round(sampleRate * .002))
    this.D = K + W - 1
    // 16-tap Kaiser-windowed sinc per phase (beta 5): within 0.1 dB on
    // program material, about 0.3 dB low on hard-clipped full-band audio.
    const i0 = x => { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= (x / 2 / k) ** 2; s += t } return s }
    this.ph = [1, 2, 3].map(q => {
      const f = q / 4, h = new Float64Array(2 * K)
      let sum = 0
      for (let j = 0; j < 2 * K; j++) {
        const t = j - K + 1 - f, x = Math.PI * t, u = t / K
        h[j] = (t === 0 ? 1 : Math.sin(x) / x) * (Math.abs(u) < 1 ? i0(5 * Math.sqrt(1 - u * u)) / i0(5) : 0)
        sum += h[j]
      }
      for (let j = 0; j < 2 * K; j++) h[j] /= sum
      return h
    })
    this.hist = [new Float64Array(32), new Float64Array(32)]
    let size = 16; while (size < this.D + 2) size *= 2
    this.dmask = size - 1
    this.delay = [new Float32Array(size), new Float32Array(size)]
    let qs = 16; while (qs < W + 2) qs *= 2
    this.qmask = qs - 1; this.qv = new Float64Array(qs); this.qi = new Float64Array(qs); this.qh = 0; this.qt = 0
    this.box = new Float64Array(W).fill(1); this.bp = 0; this.sum = W
    this.n = 0; this.prev = 0; this.rel = 1; this.minG = 1; this.since = 0; this.dead = false
    this.port.onmessage = e => {
      if (e.data === 'stop') this.dead = true
      else this.set(e.data)
    }
  }
  set({ceiling, release}) {
    if (ceiling > 0) this.c = ceiling
    if (release > 0) this.rc = 1 - Math.exp(-1 / (release * sampleRate))
  }
  process(inputs, outputs) {
    if (this.dead) return false
    const input = inputs[0], out = outputs[0], K = this.K, W = this.W, D = this.D, c = this.c, rc = this.rc
    const L = input[0], R = input[1] ?? input[0], oL = out[0], oR = out[1] ?? out[0]
    const [hL, hR] = this.hist, [dL, dR] = this.delay, ph = this.ph, dmask = this.dmask, qmask = this.qmask
    for (let i = 0; i < oL.length; i++) {
      const n = this.n
      let l = L ? L[i] : 0, r = R ? R[i] : 0
      if (!(l === l) || l === Infinity || l === -Infinity) l = 0
      if (!(r === r) || r === Infinity || r === -Infinity) r = 0
      hL[n & 31] = l; hR[n & 31] = r
      dL[n & dmask] = l; dR[n & dmask] = r
      // Peak of the interval from sample n-K to the next, 4x oversampled.
      const m = n - K
      let tp = Math.max(Math.abs(hL[m & 31]), Math.abs(hR[m & 31]))
      for (let q = 0; q < 3; q++) {
        const h = ph[q]
        let yl = 0, yr = 0
        for (let j = 0, k = n - 2 * K + 1; j < 2 * K; j++, k++) { yl += h[j] * hL[k & 31]; yr += h[j] * hR[k & 31] }
        if (yl < 0) yl = -yl; if (yr < 0) yr = -yr
        if (yl > tp) tp = yl; if (yr > tp) tp = yr
      }
      const both = tp > this.prev ? tp : this.prev // a sample borders two intervals
      this.prev = tp
      const need = both > c ? c / both : 1
      // Lowest needed gain over the last W samples (monotonic queue).
      while (this.qt > this.qh && this.qv[(this.qt - 1) & qmask] >= need) this.qt--
      this.qv[this.qt & qmask] = need; this.qi[this.qt & qmask] = n; this.qt++
      while (this.qi[this.qh & qmask] <= n - W) this.qh++
      const hold = this.qv[this.qh & qmask]
      this.rel = hold < this.rel ? hold : this.rel + (hold - this.rel) * rc
      this.sum += this.rel - this.box[this.bp]; this.box[this.bp] = this.rel
      if (++this.bp === W) { this.bp = 0; let s = 0; for (let j = 0; j < W; j++) s += this.box[j]; this.sum = s }
      const g = Math.min(1, this.sum / W)
      if (g < this.minG) this.minG = g
      oL[i] = dL[(n - D) & dmask] * g
      if (oR !== oL) oR[i] = dR[(n - D) & dmask] * g
      this.n = n + 1
    }
    // Gain reduction report, four times a second.
    if ((this.since += oL.length) >= sampleRate / 4) { this.port.postMessage(this.minG); this.minG = 1; this.since = 0 }
    return true
  }
}
registerProcessor('ceiling-128', Ceiling128)
`

const loaded = new WeakMap()
function loadGuard(ctx) {
  if (!loaded.has(ctx)) {
    const url = URL.createObjectURL(new Blob([GUARD], {type: 'application/javascript'}))
    loaded.set(ctx, ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)))
  }
  return loaded.get(ctx)
}

// The song's master settings: null (no master, the path is exactly the safety
// stage) or the values master() resolved. The engine sets them each time a
// song evaluates; every install, live or offline, uses the current ones.
const M = globalThis.__128master ??= {config: null}
export const MASTER_DEFAULTS = Object.freeze({gain: 1, drive: 0, ceiling: -1, release: .1})
const BOUNDS = {gain: [0, 8], drive: [0, 1], ceiling: [-24, 0], release: [.01, 1]}

// master() / master({gain, drive, ceiling, release}) -> settings; master(false)
// or master(null) -> no master. Out-of-range values are clamped with a warning;
// unknown options throw, so a typo can't silently do nothing.
export function normalizeMaster(opts = {}) {
  if (opts === false || opts === null) return null
  if (typeof opts !== 'object' || Array.isArray(opts)) throw new Error('master() takes an object, e.g. master({gain: 1.4, drive: .3, ceiling: -1})')
  const out: Master = {...MASTER_DEFAULTS}
  for (const [k, v] of Object.entries(opts)) {
    if (k === 'fx') { out.fx = normalizeFX(v); continue }
    if (k === 'limiter') {
      if (typeof v !== 'boolean') throw new Error('master.limiter must be true or false')
      out.limiter = v
      continue
    }
    if (!Object.hasOwn(BOUNDS, k)) throw new Error(`master(): unknown option "${k}". Use ${[...Object.keys(BOUNDS), 'fx', 'limiter'].join(', ')}.`)
    const x = Number(v)
    if (!Number.isFinite(x)) throw new Error(`master(): ${k} must be a number, got ${JSON.stringify(v)}`)
    const [lo, hi] = BOUNDS[k]
    if (x < lo || x > hi) console.warn(`[128] master(): ${k} ${x} is outside ${lo}…${hi}; using ${Math.min(hi, Math.max(lo, x))}`)
    out[k] = Math.min(hi, Math.max(lo, x))
  }
  return Object.freeze(out)
}

export function setSongMaster(config) { M.config = config ?? null }
export const songMaster = () => M.config

// The soft clipper's transfer curve. Input spans ±RANGE (the node in front
// scales by 1/RANGE): linear up to the knee at (1 - drive) x ceiling, then a
// tanh shoulder that approaches the ceiling with no corner in it.
const RANGE = 8
function clipCurve(drive, ceiling) {
  const n = 8193, curve = new Float32Array(n), k = 1 - drive
  for (let i = 0; i < n; i++) {
    const x = RANGE * (2 * i / (n - 1) - 1), u = Math.abs(x) / ceiling
    const y = u <= k ? u : k + (1 - k) * Math.tanh((u - k) / (1 - k))
    curve[i] = Math.sign(x) * y * ceiling
  }
  return curve
}

// Build the song master's nodes (once per stage, on first use).
function buildMaster(ctx, c, release) {
  const input = new GainNode(ctx, {gain: 1})
  const scale = new GainNode(ctx, {gain: 1})
  const clip = new WaveShaperNode(ctx, {oversample: 'none'})
  const ceiling = new AudioWorkletNode(ctx, 'ceiling-128', {
    numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
    channelCount: 2, channelCountMode: 'explicit', processorOptions: {ceiling: c, release},
  })
  const output = new GainNode(ctx, {gain: 1}) // tap for the mastered signal
  const trim = new GainNode(ctx)
  const fx = rack(ctx, input, trim)
  trim.connect(scale).connect(clip).connect(ceiling).connect(output)
  const meter = {reductionDb: 0, maxReductionDb: 0}
  ceiling.port.onmessage = e => {
    meter.reductionDb = e.data < 1 ? -20 * Math.log10(e.data) : 0
    if (meter.reductionDb > meter.maxReductionDb) meter.maxReductionDb = meter.reductionDb
  }
  return {input, trim, fx, scale, clip, ceiling, output, meter, key: ''}
}

// Route superdough's output gain through the master stage. Safe to call again:
// it only rewires when superdough has rebuilt its output. Either way it brings
// the song master in line with the current song.
export async function installMaster(ctx: BaseAudioContext, output, {onGuard, config = M.config}: {config?: Master | null, onGuard?: (message: {type: string}) => void} = {}) {
  const from = output.destinationGain
  if (!from) return null
  if (from.__master) { from.__master.setMaster(config); return from.__master }
  await loadGuard(ctx)

  const limiter = new DynamicsCompressorNode(ctx, {threshold: -6, knee: 2, ratio: 20, attack: .001, release: .15})
  // Chrome's compressor looks ahead ~6 ms but still lets the first edge of a
  // transient through, so it works below full scale and the guard catches the rest.
  const makeup = new GainNode(ctx, {gain: 1})
  const guard = new AudioWorkletNode(ctx, 'guard-128', {numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2]})
  guard.port.onmessage = e => onGuard?.(e.data)
  const pre = new GainNode(ctx) // tap for measuring what the song asked for
  const post = new GainNode(ctx) // tap for what reaches the speakers

  from.disconnect()
  from.connect(pre)
  pre.connect(limiter).connect(makeup).connect(guard).connect(post)
  pre.connect(guard, 0, 1)
  post.connect(ctx.destination)
  const stage = {
    pre, post, limiter, guard, reset: () => guard.port.postMessage('reset'),
    dispose: () => {
      guard.port.onmessage = null
      guard.port.postMessage('stop')
      guard.disconnect()
      stage._m?.ceiling?.port.postMessage('stop')
      stage._m?.fx?.dispose?.()
    },
    master: null as any, // the song master's nodes while one is active: {input, output, meter, config}
    _m: null as any,
    setMaster: config => setMaster(ctx, stage, config),
  }
  from.__master = stage
  stage.setMaster(config)
  return stage
}

// Put the song master between pre and the limiter, update it, or take it out.
function setMaster(ctx, stage, config) {
  const {pre, limiter} = stage
  const m = stage._m
  if (!config) {
    if (stage.master) {
      m.output.disconnect(limiter)
      pre.disconnect(m.input)
      pre.connect(limiter)
      stage.master = null
    }
    return
  }
  const c = 10 ** (config.ceiling / 20)
  const nodes = stage._m ??= buildMaster(ctx, c, config.release)
  const t = ctx.currentTime, live = !!stage.master
  nodes.fx.set(config.fx)
  if (live) nodes.trim.gain.setTargetAtTime(config.gain, t, .02)
  else { nodes.trim.gain.cancelScheduledValues(0); nodes.trim.gain.value = config.gain }
  if ((nodes.config?.limiter !== false) !== (config.limiter !== false)) {
    nodes.clip.disconnect()
    nodes.ceiling.disconnect()
    if (config.limiter === false) nodes.clip.connect(nodes.output)
    else nodes.clip.connect(nodes.ceiling).connect(nodes.output)
  }
  const key = config.limiter + '/' + config.drive + '/' + config.ceiling
  if (key !== nodes.key) {
    nodes.key = key
    if (config.limiter !== false && config.drive > 0) {
      nodes.scale.gain.value = 1 / RANGE
      nodes.clip.curve = clipCurve(config.drive, c)
      nodes.clip.oversample = '4x'
    } else {
      nodes.scale.gain.value = 1
      nodes.clip.curve = null
      nodes.clip.oversample = 'none'
    }
  }
  nodes.ceiling.port.postMessage({ceiling: c, release: config.release})
  nodes.config = config
  if (!live) {
    nodes.meter.reductionDb = nodes.meter.maxReductionDb = 0
    pre.disconnect(limiter)
    pre.connect(nodes.input)
    nodes.output.connect(limiter)
    stage.master = nodes
  }
}
