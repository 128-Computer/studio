import type {Hit} from '../../lib/contracts'
import * as engine from '../../lib/audio/engine'
import {followBand, type Spectrum} from './spectrum'
import {onFrame} from '../../lib/audio/frame'
import {hitOf, silentHap, COARSE} from '../../lib/stage/feed'

// One bus for all covers and stickers: 'hit', 'beat' (quarter notes) and 'frame'.
// simulate() drives it with a 128 BPM groove when nothing is playing.

type Listener = (kind: string, count: number, detail?: string | boolean, hit?: Hit, spectrum?: Readonly<Spectrum>) => void
const bus = {
  drumAt: {} as Record<string, number>, bins: null, env: {},
  fns: new Set<Listener>(), off: null as (() => void) | null,
  beat: -1, count: {}, last: {},
}
const sim = {on: false, t0: 0, step: -1}

function emit(k, drum = null, heard = false, hit?: Hit, now = performance.now()) {
  const key = drum ?? (hit ? k + ':' + hit.track : k)
  if (drum && !heard) bus.drumAt[COARSE[drum] ?? drum] = now
  if (now - (bus.last[key] ?? -1e9) < 28) return
  bus.last[key] = now
  const n = bus.count[k] = (bus.count[k] ?? 0) + 1
  for (const f of bus.fns) f(k, n, drum, hit)
}

function simHits(step) {
  const s = step % 16, bar = Math.floor(step / 16) % 8, out = []
  const roll = bar === 7 && s >= 12
  if (s % 4 === 0 && !roll) out.push(['kick', 'kick'])
  if (s === 4 || s === 12) out.push(['snare', bar % 2 ? 'clap' : 'snare'])
  if (roll) out.push(['snare', 'snare'])
  if (s % 4 === 2) out.push(['hat', bar % 4 === 3 && s === 14 ? 'open' : 'hat'])
  else if (bar >= 4 && s % 2 === 1) out.push(['hat', 'hat'])
  if ((bar === 2 || bar === 6) && (s === 3 || s === 11)) out.push(['hat', 'perc'])
  if (bar === 3 && s === 7) out.push(['snare', 'rim'])
  if (s % 4 === 2 || (bar % 2 && s % 4 === 3)) out.push(['bass'])
  if ((bar === 1 || bar === 5) && (s === 6 || s === 10)) out.push(['vox'])
  if (bar >= 4 && [0, 3, 6, 10, 13].includes(s)) out.push(['lead'])
  if (bar === 0 && s === 0) out.push(['hat', 'crash'], ['other'])
  return out
}

export function simulate(on) {
  sim.on = !!on
  sim.t0 = performance.now()
  sim.step = -1
}

// Read the final mix once for both inferred drum hits and continuous motion.
// The lower bands usually carry more energy, so give them a higher floor.
const BANDS: [string, number, number, number, keyof Spectrum, number][] = [
  ['kick', 40, 130, 1.5, 'bass', .43],
  ['snare', 1500, 4000, 1.6, 'mid', .2],
  ['hat', 7000, 13000, 1.7, 'treble', .09],
]
const spectrum: Spectrum = {bass: 0, mid: 0, treble: 0}
let lastRead = 0
function clearSpectrum() {
  spectrum.bass = spectrum.mid = spectrum.treble = lastRead = 0
}

function readMix(now: number) {
  const an = engine.masterAnalyser()
  if (!an) return clearSpectrum()
  const dt = lastRead ? Math.min(100, now - lastRead) : 16
  lastRead = now
  const bins = bus.bins?.length === an.frequencyBinCount ? bus.bins : (bus.bins = new Uint8Array(an.frequencyBinCount))
  an.getByteFrequencyData(bins)
  const hz = an.context.sampleRate / an.fftSize
  for (const [kind, lo, hi, jump, band, floor] of BANDS) {
    let e = 0, n = 0
    for (let k = Math.max(1, Math.floor(lo / hz)); k <= Math.min(bins.length - 1, Math.ceil(hi / hz)); k++) { e += bins[k]; n++ }
    e = n ? e / n / 255 : 0
    spectrum[band] = followBand(spectrum[band], e, floor, dt)
    if (now - (bus.drumAt[kind] ?? -1e9) < 1500) continue
    const o = bus.env[kind] ??= {env: 0, at: 0}
    if (e > .12 && e > o.env * jump && now - o.at > 110) { o.at = now; emit(kind, kind, true) }
    o.env = o.env * .92 + e * .08
  }
}

// Use a single queue for every mounted scene. The scheduler looks ahead,
// so discard pending notes immediately on pause, seek or a transport switch.
const pending: {at: number, hit: Hit, stroke?: string}[] = []
function enqueue(at: number, hit: Hit, stroke?: string) {
  let i = pending.length
  while (i && pending[i-1].at > at) i--
  pending.splice(i, 0, {at, hit, stroke})
}
function reset() {
  clearSpectrum()
  pending.length = 0
  bus.beat = -1
  bus.env = {}
  bus.drumAt = {}
  bus.last = {}
  bus.count = {}
}

function tick(now: number) {
  const running = engine.getState().playing
  const preview = sim.on && !running
  const pos = preview ? (performance.now() - sim.t0) / 1000 * 128 / 60 / 4 : engine.position()
  if (preview) {
    const st = Math.floor(pos * 16)
    if (st !== sim.step) { sim.step = st; for (const [k, d] of simHits(st)) emit(k, d) }
  } else if (running) {
    while (pending.length && pending[0].at <= now) {
      const {at, hit, stroke} = pending.shift()!
      if (now - at > 180) continue // No burst on returning to a background tab.
      // Deduplicate in audio time. Consecutive strokes can share a display frame.
      if (stroke) emit(COARSE[stroke], stroke, false, undefined, at)
      else {
        const {kind, drum} = hitOf(hit.track, hit.value)
        emit(kind, drum, false, hit, at)
      }
    }
    readMix(now)
  }
  const playing = running || preview
  const b = playing ? Math.floor(pos * 4) : -1
  if (b !== bus.beat) { bus.beat = b; if (b >= 0) for (const f of bus.fns) f('beat', b) }
  for (const f of bus.fns) f('frame', pos, playing, undefined, spectrum)
}

function connect() {
  const offHits = engine.onHap(hit => {
    if (silentHap(hit.value) || hit.value.velocity === 0 || engine.getState().mix[hit.track]?.gain === 0) return
    const ctx = engine.audioContext()
    const at = performance.now() + 1000 * (hit.delay + (ctx?.outputLatency || ctx?.baseLatency || 0))
    enqueue(at, hit)
    // A sampled break can have several strokes. The first is the note itself.
    const steps = 'drumSteps' in hit.value && hit.value.drumSteps
    if (Array.isArray(steps) && steps.length <= 32) {
      for (let i = 1; i < steps.length; i++) {
        const stroke = steps[i]
        if (typeof stroke === 'string' && Object.hasOwn(COARSE, stroke))
          enqueue(at + 1000 * hit.duration * i / steps.length, hit, stroke)
      }
    }
  })
  const offState = engine.subscribe((type, state) => {
    if (!state.playing || type === 'load') reset()
    else if (type === 'mix') {
      const solo = Object.values(state.mix).some(m => m.solo)
      for (let i = pending.length - 1; i >= 0; i--) {
        const m = state.mix[pending[i].hit.track]
        if (m?.mute || m?.gain === 0 || (solo && !m?.solo)) pending.splice(i, 1)
      }
    }
  })
  const offFrame = onFrame(tick)
  return () => { offFrame(); offState(); offHits(); reset() }
}

export function listen(fn: Listener) {
  bus.fns.add(fn)
  bus.off ??= connect()
  return () => {
    bus.fns.delete(fn)
    if (!bus.fns.size) { bus.off?.(); bus.off = null }
  }
}
