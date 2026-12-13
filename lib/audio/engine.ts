'use client'
// Playback engine. Strudel's scheduler and superdough do the audio; this file
// owns everything 128.computer adds on top: per-track capture of labelled
// patterns, a non-destructive mixer, seek and loop, analysers for meters, and
// a hap feed with source locations for live highlighting.
import type {EngineState, Hit, Mix} from '../contracts'
import {guestUrlFor} from '../guest'
import {editorSource, parseSongPath} from '../songLinks'
import {routePluginHap, clearPluginTracks} from './pluginTracks'
import {beginVisuals, installDraw} from './draw'
import {installRouting, panic, resetMappings} from './routing'
import {registerGM} from './fonts'
import {PACKS, bankKeys, loadReplBanks, loadVCSL} from '../extensions/packs'
import {loadPlugins, resetPlugins} from '../extensions/plugins'
import {allUses} from '../extensions/pluginCatalog'
import {configureLiveRooms, liveSend} from './liveRooms'
import {installMaster, normalizeMaster, setSongMaster} from './master'
import {audioContext as gestureContext, installUnlock} from './unlock'

// Audio objects live on globalThis so a hot reload in development reuses them
// instead of orphaning a scheduler that keeps playing with no way to stop it.
import {runtime as G} from './hot'
import {evaluateWithSource} from './sourceMap'
let {strudel, webaudio, transpilerMod, repl, ready, master, masterData} = G
if (repl?.scheduler.started) {
  repl.scheduler.stop()
  clearPluginTracks(webaudio)
}
type Listener = (type: string, state: EngineState) => void
const listeners = new Set<Listener>()
const tracks = new Map() // id -> {pattern, muted}
let order: string[] = []
let transforms: Function[] = []
const transform = pattern => transforms.reduce((p, fn) => fn(p), pattern)
let base = null // stacked pattern before seek/loop
let state: EngineState = {
  playing: false, offset: 0, loop: null, bars: 64, cps: 0.5,
  mix: {}, // id -> {gain, mute, solo}
  preview: null, // {at, end, track} while a selection plays instead of the song
  error: null, loading: true, starting: false, version: 0,
}

export function subscribe(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn) } }
const emit = (type: string) => {
  state = {...state, version: state.version + 1}
  if (state.playing && !G.tick) G.tick = setInterval(() => {
    const at = position()
    if (!state.loop && at >= state.bars) stop()
    else if (at >= warmStart + 4 || at < warmStart) warmWindow(at)
  }, 120)
  if (!state.playing && G.tick) { clearInterval(G.tick); G.tick = undefined }
  for (const fn of listeners) fn(type, state)
}
export const getState = () => state

const warnings = new Set<string>()
export function warnSound(e) {
  const message = String(e?.message ?? e)
  if (warnings.has(message) || warnings.size >= 6) return
  warnings.add(message)
  console.warn('[128]', message)
  window.dispatchEvent(new CustomEvent('128-sound-warning', {detail: message}))
}

const hapListeners = G.hapListeners ??= new Set()
export function onHap(fn: (hit: Hit) => void) { hapListeners.add(fn); return () => { hapListeners.delete(fn) } }

// Strudel's modules start downloading as soon as this file runs in the
// browser, before React hydrates, so init() after mount finds them ready.
function loadModules() {
  return G.modules ??= Promise.all([
    import(/* webpackChunkName: "strudel-runtime" */ '@strudel/core'),
    import(/* webpackChunkName: "strudel-runtime" */ '@strudel/mini'),
    import(/* webpackChunkName: "strudel-runtime" */ '@strudel/tonal'),
    import(/* webpackChunkName: "strudel-runtime" */ '@strudel/webaudio'),
    import(/* webpackChunkName: "strudel-runtime" */ '@strudel/transpiler'),
  ])
}
if (typeof window !== 'undefined') {
  installUnlock()
  // Only the frame plays a remote song. Keep the outer page ready to start
  // its own engine on demand if the listener later opens a local song.
  const link = parseSongPath(location.pathname, location.hash)
  const remote = link ? link.source.kind !== 'library' : editorSource(location.pathname) || /[#&](s|r)=/.test(location.hash)
  if (!remote || !guestUrlFor('/')) loadModules().catch(() => { G.modules = null })
}

export function resolveSound(map: Record<string, any>, v: any) {
  const src = v?.pluginSource ?? v
  const s = typeof src?.s === 'string' ? src.s : src?.note != null || src?.freq != null ? 'triangle' : null
  if (!s) return {src, s: null, key: '', entry: null}
  const raw = src.bank ? `${src.bank}_${s}` : s
  const lower = raw.toLowerCase()
  const entry = (Object.hasOwn(map, lower) ? map[lower] : null) ?? (Object.hasOwn(map, raw) ? map[raw] : null)
  return {src, s, key: Object.hasOwn(map, lower) ? lower : Object.hasOwn(map, raw) ? raw : lower, entry}
}

export function init() {
  if (ready) {
    // Reused after a hot reload: the old module's state said "loading".
    ready.then(() => { if (state.loading) { state = {...state, loading: false}; emit('ready') } }, () => {})
    return ready
  }
  ready = (async () => {
    // Load Strudel's modules in parallel rather than one after another.
    let mini, tonal
    ;[strudel, mini, tonal, webaudio, transpilerMod] = await loadModules()
    mini.miniAllStrings()
    // evalScope copies every Strudel export onto window, which replaces a few
    // browser built-ins (window.open among them). Put the natives back.
    const natives = {}
    for (const k of Object.getOwnPropertyNames(window)) {
      try { const v = window[k]; if (typeof v === 'function' && /\[native code\]/.test(Function.prototype.toString.call(v)) && /^[a-z]/.test(k)) natives[k] = v } catch {}
    }
    const modules = await strudel.evalScope(strudel, mini, tonal, webaudio, import('@strudel/edo'))
    for (const k in natives) if (window[k] !== natives[k] && k !== 'fetch') window[k] = natives[k]
    const rawSamples = window.samples ?? webaudio.samples
    const rewriteGitHubBase = (base: unknown) => {
      if (typeof base !== 'string' || typeof location === 'undefined') return base
      const src = parseSongPath(location.pathname, location.hash)?.source ?? editorSource(location.pathname)
      if (!src || src.kind !== 'repo') return base
      const dir = src.path.split('/').slice(0, -1).map(encodeURIComponent).join('/')
      const suffix = '/' + (dir ? dir + '/' : '') + 'samples/'
      if (!/^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/.+/.test(base) || !base.endsWith(suffix)) return base
      const [, owner, repo] = base.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\//) ?? []
      const sameRepo = owner?.toLowerCase() === src.owner.toLowerCase() && repo?.toLowerCase() === src.repo.toLowerCase()
      const communityFork = owner === '128-Computer' && repo === 'community' && src.repo.toLowerCase() === 'community'
      if (!sameRepo && !communityFork) return base
      return `https://raw.githubusercontent.com/${encodeURIComponent(src.owner)}/${encodeURIComponent(src.repo)}/${src.ref.split('/').map(encodeURIComponent).join('/')}${suffix}`
    }
    window.samples = (source, base, ...rest) => rawSamples(source, rewriteGitHubBase(base), ...rest)
    // pack('id', {prefix}) loads a sound pack from packs/<id>/ for this song.
    // Every sound is also registered as <bank>_<name>: s("floor").bank("afterhours").
    window.packBase = id => (process.env.NEXT_PUBLIC_PACK_CDN || '/packs/') + id + '/'
    window.pack = async (id, {prefix = '', local = ''} = {}) => {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error('Invalid pack id: ' + id)
      // The static studio always plays the published pack. A development
      // session can opt into a local recording set without exporting it.
      const alternate = process.env.NODE_ENV === 'development' && /^[a-z0-9][a-z0-9-]*$/.test(local)
        ? await fetch(`/packs/${local}/strudel.json`).catch(() => null) : null
      const selected = alternate?.ok ? local : id
      const map = alternate?.ok ? await alternate.json() : await fetch(`/packs/${id}/strudel.json`).then(r => {
        if (!r.ok) throw new Error(`No sound pack called "${id}" (looked in packs/${id}/)`)
        return r.json()
      })
      const named = prefix ? Object.fromEntries(Object.entries(map).map(([k, v]) => [k === '_base' ? k : prefix + k, v])) : map
      await webaudio.samples({...named, ...bankKeys(selected, map)}, map._base || `/packs/${selected}/`)
      return Object.keys(named).filter(k => k !== '_base')
    }
    installRouting(strudel, webaudio, warnSound)
    for (const name of ['csound','csoundm']) {
      window[name] = strudel.register(name, (instrument, pat) => pat.withValue(value => ({
        ...(typeof value === 'object' ? value : {note: value}), bank: undefined, s: 'csound',
        csInstrument: instrument, csMidi: name === 'csoundm',
      })))
    }
    if (!strudel.Pattern.prototype.piano) window['piano'] = strudel.register('piano', pat =>
      pat.withValue(v => ({...v, clip: v.clip ?? 1})).s('piano').release(.1).withValue(v => ({
        ...v, pan: (v.pan ?? 1) * (.25 + .5 * Math.min(1, Math.round(strudel.valueToMidi(v)) / 108)),
      })))
    // Older REPL examples pass a single scale like 'C4 bebop major'.
    // Mini reads spaces as steps, so normalize only literal root + scale names.
    const scale = strudel.Pattern.prototype.scale
    strudel.Pattern.prototype.scale = function (name, ...rest) {
      if (typeof name === 'string' && /^[a-g][#b]?\d*(?: +[a-z]{2,})+$/i.test(name)) name = name.replace(/ +/g, ':')
      return scale.call(this, name, ...rest)
    }
    window.sliderWithID = (id, value) => {
      G.sliders ??= {}
      G.sliders[id] = value
      return strudel.ref(() => G.sliders[id])
    }
    await installDraw(strudel, transpilerMod)
    // sound('name', (ctx, t, value) => ({node, end})) defines an instrument
    // in raw Web Audio. Strudel runs its output through the track's usual
    // chain (filters, envelopes, effects, orbit). `end` is when it's silent.
    window.sound = (name, make, meta = {}) => {
      if (typeof make !== 'function') return strudel.sound(name)
      const run = async (t, value, onended) => {
        const ctx = webaudio.getAudioContext()
        // Hand instruments a ready pitch: note may be a number or a name like "a2".
        const rawFreq = Number(value.freq)
        const hasFreq = Number.isFinite(rawFreq) && rawFreq > 0
        const rawMidi = hasFreq ? 69 + 12 * Math.log2(rawFreq / 440) : strudel.valueToMidi({...value, note: value.note ?? value.n}, 48)
        const midi = Number.isFinite(rawMidi) ? rawMidi : 48
        const freq = hasFreq ? rawFreq : 440 * 2 ** ((midi - 69) / 12)
        const {onAuditionVoice, ...controls} = value
        const out = await make(ctx, t, {...controls, midi, freq})
        if (typeof onAuditionVoice === 'function') onAuditionVoice(out)
        const end = out.end ?? t + (value.duration ?? .5) + (value.release ?? .05)
        const timer = new ConstantSourceNode(ctx, {offset: 0})
        timer.connect(ctx.destination)
        timer.onended = () => { timer.disconnect(); out.cleanup?.(); onended() }
        timer.start(t); timer.stop(end)
        return {node: out.node, stop: at => { try { timer.stop(at) } catch {} out.stop?.(at) }}
      }
      const info = {type: 'synth', ...meta}
      const lower = typeof name === 'string' ? name.toLowerCase() : ''
      if (lower && lower !== name) webaudio.registerSound(lower, run, info)
      return webaudio.registerSound(name, run, info)
    }
    // worklet('name', () => { registerProcessor('name', class extends
    // AudioWorkletProcessor { process(inputs, outputs, params) {...} }) })
    // loads custom DSP into every audio context the song plays in, live or
    // rendering. Pass a function (Strudel reads "..." and `...` strings as
    // patterns) or a single-quoted string. Then: new AudioWorkletNode(ctx, 'name').
    G.worklets ??= new Map()
    window.worklet = async (name, source) => {
      if (typeof source === 'function') source = `(${source})()`
      if (!G.worklets.has(name)) G.worklets.set(name, URL.createObjectURL(new Blob([source], {type: 'application/javascript'})))
      await loadWorklets(webaudio.getAudioContext())
    }
    webaudio.initAudioOnFirstClick()
    // webaudioRepl() passes getAudioContext() to setAudioContext(), which
    // closes the "previous" context: the same one. Give it the context the
    // first tap already unlocked.
    const audioContext = gestureContext()
    const liveRooms = configureLiveRooms(audioContext)
    repl = webaudio.webaudioRepl({
      audioContext,
      transpiler: transpilerMod.transpiler,
      onSchedule: (hap, t, cps) => {
        const value = liveRooms ? liveSend(hap.value, audioContext.sampleRate) : hap.value
        const event = value === hap.value ? hap : hap.withValue(() => value)
        webaudio.webaudioOutput(routePluginHap(webaudio, event, t, cps), t, cps).catch(warnSound)
        if (hapListeners.size) {
          const ctx = webaudio.getAudioContext()
          const delay = Math.max(0, t - ctx.currentTime)
          const duration = hap.duration / cps
          const locations = state.preview ? hap.context.locations ?? [] : G.sourceLocations?.(hap.value, hap.context.locations) ?? []
          const info = {track: hap.context.track, instrument: hap.context.instrument, locations, delay, duration, value: hap.value}
          for (const fn of hapListeners) try { fn(info) } catch (e) { console.warn('[128] hap listener', e) }
        }
      },
    })
    // The guest review screen can request a meter while init awaits imports.
    // Its controller belongs to the old context. Build the live graph lazily
    // against the gesture context just installed by webaudioRepl.
    webaudio.setSuperdoughAudioController(null)
    strudel.setTime(() => repl.scheduler.now())
    // Inject setcpm, hush and friends into the eval scope once.
    await repl.evaluate('silence', false)
    // Sample indexes come from the network; the timeline doesn't need them,
    // so they load in the background and only play() waits for them.
    G.nativeNames = new Set(Object.getOwnPropertyNames(strudel.Pattern.prototype))
    G.nativeGlobals = new Set(modules.flatMap(m => Object.keys(m).filter(k => window[k] === m[k])))
    registerGM(strudel, webaudio)
    G.sounds = Promise.allSettled([webaudio.registerSynthSounds(), webaudio.registerZZFXSounds(), ...PACKS.filter(p => p.default).map(p => p.load(webaudio))])
      .then(async results => {
        for (const result of results) if (result.status === 'rejected') console.warn(result.reason)
        await Promise.all([loadReplBanks(webaudio), loadVCSL(webaudio)])
      }).catch(e => console.warn('VCSL failed to load', e))
      // Your own samples (lib/storage/userSamples.ts), after the built-ins so their names are known.
      .then(() => import('../storage/userSamples').then(m => m.registerUserSounds(webaudio))).catch(e => console.warn('Your sounds failed to load', e))
      .then(() => { G.baseSounds = {...webaudio.soundMap.get()} })
    trackSoundKeys()
    Object.assign(G, {strudel, webaudio, transpilerMod, repl})
    state = {...state, loading: false}
    performance.mark('128:engine-ready')
    G.sounds.then(() => performance.mark('128:sounds-ready'))
    emit('ready')
    return true
  })().catch(e => { ready = G.ready = null; state = {...state, loading: false, error: e}; emit('error'); throw e })
  G.ready = ready
  return ready
}

// Evaluate song source. Labelled patterns are captured per track instead of
// going through the repl's own registry, so each hap knows its track.
// Strudel captures labels through a shared prototype. Only one evaluation
// can own it while awaiting samples. Skip superseded requests in the queue.
let loadSeq = 0
let evaluating = Promise.resolve()
export function load(code: string, {bars, warmSamples = true}: {bars?: number, warmSamples?: boolean} = {}) {
  const seq = ++loadSeq
  warmRevision++
  warmStart = -1
  const result = evaluating.then(async () => {
    await init()
    if (seq !== loadSeq) return {tracks: order, stale: true}
    return evaluateSong(code, bars, seq, warmSamples)
  })
  // A syntax error must not prevent the next edit from running.
  evaluating = result.then(() => {}, () => {})
  return result
}

async function evaluateSong(code: string, bars: number | undefined, seq: number, warmSamples: boolean) {
  if (bars) state = {...state, bars}
  const captured = new Map<string, {pattern: unknown, muted: boolean}>()
  let anonymous = 0
  strudel.Pattern.prototype.p = function (id) {
    if (typeof id !== 'string') id = String(id)
    if (id.includes('$')) id = id + anonymous++
    const muted = id.startsWith('_') || id.endsWith('_')
    const key = id.replace(/^_|_$/g, '')
    // A label defined twice keeps one row; the last definition wins, as in Strudel.
    captured.set(key, {pattern: this, muted})
    return this
  }
  // master({gain, drive, ceiling, release}) gives the song a mastering bus
  // ahead of the safety limiter (see lib/audio/master.ts). Each evaluation starts
  // with none, so it goes away when a song doesn't call it.
  let songMaster = null
  window.master = (opts = {}) => { songMaster = normalizeMaster(opts) }
  const touched = G.touching = new Set()
  const widgetPatterns = G.widgetPatterns = new Map()
  try {
    resetMappings()
    if (/\b(?:tune|xen|withBase|edo|ftrans(?:pose)?|tuning)\s*\(/i.test(code) && !G.xen) {
      await strudel.evalScope(await import('@strudel/xen'))
      G.xen = true
    }
    if (/\b(?:mondo|mondi|mondolang)\b/.test(code) && !G.mondo) {
      // Mondo expects the REPL's CSS annotation hook. Preserve its metadata
      // on the event context alongside the studio's source locations.
      strudel.Pattern.prototype.markcss ??= function (css) {
        return this.withContext(context => ({...context, css}))
      }
      await strudel.evalScope(await import('@strudel/mondo'))
      G.mondo = true
    }
    if (/\b(?:loadcsound|loadorc|csoundm?)\b/i.test(code))
      await (await import('./csound')).beginOrchestra(strudel, webaudio)
    resetPlugins(strudel)
    G.plugins = await loadPlugins(allUses(code), {strudel, webaudio})
    const visuals = beginVisuals(position, masterAnalyser, warnSound)
    let result, initialPattern
    const all = window['all'], each = window['each']
    const next: Function[] = [], perTrack: Function[] = []
    window['all'] = fn => { next.push(fn); return strudel.silence }
    window['each'] = fn => { perTrack.push(fn); return strudel.silence }
    let commit = false
    try {
      result = await evaluateWithSource(code, strudel, transpilerMod)
      if (!captured.size && strudel.isPattern(result.pattern)) captured.set('main', {pattern: result.pattern, muted: false})
      for (const track of captured.values()) for (const fn of perTrack) track.pattern = fn(track.pattern)
      // Run each full-song transform once, before committing the revision.
      if (next.length && captured.size) {
        const labels = [...captured.keys()]
        const ids = audible(state.mix, labels, captured)
        const full = strudel.stack(...ids.map(id => trackPattern(id, labels.indexOf(id), state.mix, captured)))
        initialPattern = next.reduce((p, fn) => fn(p), full)
      }
      commit = seq === loadSeq
    } finally {
      window['all'] = all
      window['each'] = each
      visuals.finish(commit)
    }
    const {meta, locations} = result
    if (seq !== loadSeq) return {tracks: order, stale: true}
    transforms = next
    warnings.clear()
    G.songCode = code
    G.sourceLocations = locations
    G.widgets = {patterns: widgetPatterns, list: (meta?.widgets ?? []).filter(w => w.type !== 'slider').map(w => ({...w, id: transpilerMod.getWidgetID(w)}))}
    releaseSongSounds(touched)
    setSongMaster(songMaster)
    G.masterFor?.setMaster?.(songMaster)
    if (state.playing && code !== G.faceRevision) clearPluginTracks(webaudio)
    G.faceRevision = null
    tracks.clear()
    for (const [k, v] of captured) tracks.set(k, v)
    order = [...tracks.keys()]
    installTaps()
    state = {...state, cps: repl.scheduler.cps, error: null}
    rebuild(initialPattern)
    warmStart = -1
    if (warmSamples) warmWindow(state.loop ? state.loop[0] : state.offset)
    if (!performance.getEntriesByName('128:first-eval').length) performance.mark('128:first-eval')
    emit('load')
    return {tracks: trackIds()}
  } catch (e) {
    if (seq !== loadSeq) return {tracks: order, stale: true}
    state = {...state, error: e}
    emit('error')
    throw e
  }
}

// Sounds a song registers (packs, samples, sound()) last only while it's the
// song being played: keys the new evaluation didn't register go back to the
// built-in sound, or away.
function trackSoundKeys() {
  const map = webaudio.soundMap
  if (map.__tracked) return
  const setKey = map.setKey.bind(map), set = map.set.bind(map)
  map.setKey = (k, v) => { if (v?.data?.tag !== 'user') G.touching?.add(k); return setKey(k, v) }
  map.set = obj => { for (const k in obj) if (obj[k] !== map.get()[k] && obj[k]?.data?.tag !== 'user') G.touching?.add(k); return set(obj) }
  map.__tracked = true
}

function releaseSongSounds(touched) {
  if (G.touching === touched) G.touching = null
  const base = G.baseSounds
  if (!base) return
  const current = {...webaudio.soundMap.get()}
  let changed = false
  for (const k of G.songSounds ?? []) {
    if (touched.has(k) || current[k]?.data?.tag === 'user') continue
    if (base[k]) current[k] = base[k]
    else delete current[k]
    changed = true
  }
  G.songSounds = [...touched]
  if (changed) webaudio.soundMap.set(current)
}

// Sample URLs a stretch of the song triggers, so they can load before play.
// Scan only the next eight bars. Renew halfway through the window so
// samples arrive ahead of playback without decoding the entire library.
let warmStart = -1
let warmRevision = 0
function warmWindow(at: number) {
  const start = Math.max(0, Math.floor(at))
  if (warmStart === start) return
  warmStart = start
  G.preload = preload(start, ++warmRevision)
}

async function preload(from: number, revision: number) {
  await G.sounds
  if (revision !== warmRevision) return
  const ctx = webaudio.getAudioContext()
  const jobs = new Map<string, () => Promise<unknown>>(), map = webaudio.soundMap.get()
  const to = Math.min(from + 8, state.bars)
  let yieldAt = performance.now() + 4
  const ids = audible()
  for (const id of ids) {
    if (performance.now() >= yieldAt) {
      await new Promise(resolve => setTimeout(resolve, 0))
      yieldAt = performance.now() + 4
    }
    if (revision !== warmRevision) return
    const t = tracks.get(id)
    if (!t || t.muted) continue
    let haps = []
    try { haps = (transforms.length ? base : t.pattern).queryArc(from, to, {_cps: state.cps}) } catch {}
    for (const h of haps) {
      const v = h.value
      if (!v || typeof v !== 'object' || !h.hasOnset() || h.context.dominantSchedule) continue
      if (v.s && map[String(v.s).toLowerCase()]?.data?.prepare) {
        const ps = map[String(v.s).toLowerCase()]
        jobs.set('prep:' + JSON.stringify([v.s, v.bank, v.n, v.glaciersrc, v.glacierbank, v.glacierstretch, v.glacierwindow]), () => ps.data.prepare(v, ctx))
      }
      const {src, key, entry: sound} = resolveSound(map, v)
      if (!src?.s) continue
      if (sound?.data?.prepare) {
        const source = sound.data.tag === 'csound' ? {...src, duration: +h.duration / state.cps} : src
        jobs.set(JSON.stringify([src.s, src.n, src.note, src.freq, src.csInstrument, source.duration]), () => sound.data.prepare(source, ctx))
      } else if (sound?.data?.type === 'sample') {
        try {
          const {url} = webaudio.getSampleInfo({...src, s: key}, sound.data.samples)
          jobs.set(url, () => webaudio.loadBuffer(url, ctx))
        } catch {}
      }
    }
    if (transforms.length) break // The full stack includes all audible tracks.
  }
  const queue = jobs.values()
  async function worker() {
    for (const job of queue) {
      if (revision !== warmRevision) return
      try { await job() } catch (e) { if (revision === warmRevision) warnSound(e) }
    }
  }
  await Promise.all(Array.from({length: Math.min(4, jobs.size)}, worker))
}
export const loadedPlugins = () => G.plugins ?? []

function trackPattern(id, i, mix = state.mix, source = tracks) {
  const t = source.get(id)
  const m = mix[id] ?? {}
  let p = t.pattern
  if (m.gain != null && m.gain !== 1) p = p.postgain(m.gain)
  // Mixer overrides sit after the track's own chain, so they win.
  if (m.pan != null) p = p.pan(m.pan)
  if (m.room != null) p = p.room(m.room)
  if (m.delay != null) p = p.delay(m.delay)
  return (i < 0 ? p : p.analyze(i + 1)).withContext(c => ({...c, track: id}))
}

function audible(mix = state.mix, labels = order, source = tracks) {
  const solo = labels.some(id => mix[id]?.solo)
  return labels.filter(id => {
    const t = source.get(id), m = mix[id] ?? {}
    if (t.muted || m.mute) return false
    return solo ? m.solo : true
  })
}

function rebuild(initialPattern = null) {
  const {stack, silence} = strudel
  const ids = audible()
  if (state.playing) clearPluginTracks(webaudio, new Set(ids))
  base = ids.length ? initialPattern ?? transform(stack(...ids.map(id => trackPattern(id, order.indexOf(id))))) : silence
  if (state.playing) schedulePattern()
}

function schedulePattern() {
  const {loop, offset} = state
  const src = previewPattern ?? base
  const p = loop ? src.ribbon(loop[0], loop[1] - loop[0]) : src.early(offset)
  repl.scheduler.setPattern(p, false)
}

export function position() {
  if (!repl || !state.playing) return state.offset
  const now = repl.scheduler.now()
  if (state.loop) {
    const [a, b] = state.loop
    return a + (now % (b - a))
  }
  return state.offset + now
}

let audioInit
function gate(open) {
  if (!open) { panic(); clearPluginTracks(webaudio) }
  const post = webaudio?.getSuperdoughAudioController?.()?.output?.destinationGain?.__master?.post
  if (!post) return
  const t = post.context.currentTime
  post.gain.cancelScheduledValues(t)
  post.gain.setValueAtTime(post.gain.value, t)
  post.gain.linearRampToValueAtTime(open ? 1 : 0, t + (open ? .005 : .03))
}

let transportRevision = 0
export async function play() {
  cancelResume()
  const revision = ++transportRevision
  state = {...state, starting: true}
  emit('starting')
  try {
    await startPlayback(revision)
  } finally {
    if (revision === transportRevision && state.starting) {
      state = {...state, starting: false}
      emit('starting')
    }
  }
}

async function startPlayback(revision: number) {
  await init()
  if (revision !== transportRevision) return
  const ctx = webaudio.getAudioContext()
  await ctx.resume()
  // The timeline can be interactive before the song finishes evaluating.
  // Unlock audio first, then wait for the actual pattern before warming it.
  await Promise.all([audioInit ??= webaudio.initAudio(), G.sounds, evaluating])
  if (revision !== transportRevision || (!base && !previewPattern)) return
  warmWindow(state.loop ? state.loop[0] : state.offset >= state.bars ? 0 : state.offset)
  await Promise.race([G.preload, new Promise(r => setTimeout(r, 3000))])
  if (revision !== transportRevision) return
  flushCut()
  const stage = await installMaster(ctx, webaudio.getSuperdoughAudioController().output, {onGuard})
  if (revision !== transportRevision) return
  stage?.reset()
  if (state.error?.guard) state = {...state, error: null}
  attachMaster(ctx, stage)
  gate(true)
  if (state.offset >= state.bars) state = {...state, offset: 0}
  state = {...state, playing: true, starting: false, offset: state.loop ? state.loop[0] : state.offset}
  schedulePattern()
  await repl.scheduler.start()
  emit('transport')
}

let previewCleanup = 0
// Play one sound now, through the same master stage as the song.
export async function audition(value, current = () => true, preview?: {
  track: string, instrument?: string, onVoice?: (voice: any) => void
}) {
  await init()
  const ctx = webaudio.getAudioContext()
  await ctx.resume()
  await Promise.all([audioInit ??= webaudio.initAudio(), G.sounds])
  const stage = await installMaster(ctx, webaudio.getSuperdoughAudioController().output, {onGuard})
  attachMaster(ctx, stage)
  gate(true)
  const dur = value.duration ?? 1
  const {entry: sound} = resolveSound(webaudio.soundMap.get(), value)
  if (sound?.data?.prepare) await sound.data.prepare(value, ctx)
  else if (!preview || sound?.data?.type !== 'synth') await webaudio.superdough({...value, gain: 0}, ctx.currentTime, .01, state.cps)
  if (!current()) return
  let voice = {gain: .8, ...value}
  if (preview) {
    // Reuse the evaluated layer's insert chain. Avoid firing a sidechain send
    // or reprogramming scheduled automation while playing over the song.
    const pattern = tracks.get(preview.track)?.pattern
    const bar = Math.floor(position())
    const source = pattern?.queryArc(bar, bar + 1, {_cps: state.cps})
      .find(h => h.context.instrument === preview.instrument && h.value?.s === value.s)
    if (source?.value.trackInserts?.length) {
      const hap = source.withContext(c => ({...c, track: preview.track})).withValue(v => ({...voice, trackInserts: v.trackInserts, orbit: v.orbit}))
      voice = routePluginHap(webaudio, hap, ctx.currentTime + .05, state.cps, state.playing).value
      clearTimeout(previewCleanup)
      previewCleanup = window.setTimeout(() => {
        if (!state.playing && !state.starting) clearPluginTracks(webaudio)
      }, (dur + 2) * 1000)
    }
    voice.onAuditionVoice = preview.onVoice
  }
  await webaudio.superdough(voice, ctx.currentTime + .05, dur, state.cps)
}

// Every sound the song triggers, and whether it resolves.
export async function usedSounds(signal: AbortSignal) {
  if (!strudel || !order.length) return []
  await G.sounds
  const map = webaudio.soundMap.get(), found = new Map()
  const revision = loadSeq
  let yieldAt = performance.now() + 4
  for (const id of order) {
    for (let bar = 0; bar < state.bars; bar += 4) {
      if (performance.now() >= yieldAt) {
        await new Promise(resolve => setTimeout(resolve, 0))
        yieldAt = performance.now() + 4
      }
      if (signal.aborted || revision !== loadSeq) return []
      let haps = []
      try { haps = tracks.get(id).pattern.queryArc(bar, Math.min(bar + 4, state.bars), {_cps: state.cps}) } catch {}
      for (const h of haps) {
        const v = h.value
        if (!v || typeof v !== 'object' || !h.hasOnset() || h.context.dominantSchedule) continue
        const {src, s, key, entry} = resolveSound(map, v)
        if (!s) continue
        const norm = key.toLowerCase()
        const e = found.get(norm) ?? {key: norm, call: src.bank ? `s("${s}").bank("${src.bank}")` : `s("${s}")`, tracks: new Set(), ok: !!entry, type: entry?.data?.type}
        e.tracks.add(id)
        found.set(norm, e)
      }
    }
  }
  return [...found.values()].map(e => ({...e, tracks: [...e.tracks]})).sort((a, b) => a.ok - b.ok || a.key.localeCompare(b.key))
}

export function pause() {
  transportRevision++
  if (state.starting) {
    state = {...state, starting: false}
    emit('starting')
  }
  if (previewPattern) return endPreview({resume: false})
  if (resumeAt) { cancelResume(); return emit('transport') }
  if (!state.playing) return
  const at = position()
  repl.scheduler.stop()
  gate(false)
  cutVoices()
  state = {...state, playing: false, offset: at}
  emit('transport')
}

export function toggle() { return state.playing || state.starting || resumeAt ? pause() : play() }

export function stop() {
  transportRevision++
  cancelResume()
  if (previewPattern) endPreview({resume: false})
  if (state.playing) repl.scheduler.stop()
  gate(false)
  cutVoices()
  state = {...state, playing: false, starting: false, offset: state.loop ? state.loop[0] : 0}
  emit('transport')
}

// Closing the gate only fades the output: voices already scheduled keep running
// underneath and would come back when it reopens. After the fade, rebuild the
// output so whatever the stopped song left sounding is cut off for good.
let cutTimer = 0
function cutVoices() {
  if (!webaudio?.resetGlobalEffects) return
  clearTimeout(cutTimer)
  cutTimer = window.setTimeout(flushCut, 40)
}
function flushCut() {
  if (!cutTimer) return
  clearTimeout(cutTimer)
  cutTimer = 0
  const old = webaudio.getSuperdoughAudioController?.()?.output?.destinationGain?.__master
  clearPluginTracks(webaudio)
  webaudio.resetGlobalEffects()
  old?.dispose?.()
  old?.post.disconnect()
}

// Seeking while playing silences the old position at once and starts again
// from the new one once the seeks stop coming, so a fast scrub is one restart.
let resumeAt = 0
export function seek(bar: number) {
  if (!Number.isFinite(bar)) return
  const target = Math.max(0, Math.min(state.bars - 0.001, bar))
  const was = state.playing || !!resumeAt
  if (state.playing) { repl.scheduler.stop(); gate(false); cutVoices() }
  state = {...state, playing: false, offset: target}
  if (state.loop && (target < state.loop[0] || target >= state.loop[1])) state = {...state, loop: null}
  emit('transport')
  if (!was) return
  clearTimeout(resumeAt)
  resumeAt = window.setTimeout(() => { resumeAt = 0; play() }, 90)
}
const cancelResume = () => { clearTimeout(resumeAt); resumeAt = 0 }

export function setLoop(range: number[] | null) {
  const at = position()
  const was = state.playing
  if (was) { repl.scheduler.stop(); gate(false) }
  state = {...state, playing: false, loop: range, offset: range ? range[0] : at}
  emit('transport')
  if (was) play()
}

export function setMix(id: string, patch: Mix[string]) {
  state = {...state, mix: {...state.mix, [id]: {...state.mix[id], ...patch}}}
  rebuild()
  emit('mix')
}

export function replaceMix(mix: Mix) {
  state = {...state, mix: mix ?? {}}
  if (base) rebuild()
  emit('mix')
}

export function clearSolo() {
  const mix = {}
  for (const [id, m] of Object.entries(state.mix)) mix[id] = {...m, solo: false, mute: false}
  replaceMix(mix)
}

// Inspect the published pattern objects without replaying the song setup.
// Like a source export, this excludes disabled labels and ignores mixer overrides.
export async function scoreSnapshot(code: string) {
  await evaluating
  const revision = loadSeq, cps = state.cps
  function check() {
    if (G.songCode !== code || revision !== loadSeq || state.cps !== cps) {
      throw new Error('Song changed or has pending edits. Run the current code and retry analysis.')
    }
  }
  check()
  return {ids: audible({}), cps, check}
}
export function getTrackPattern(id, withSource = false) {
  const pattern = tracks.get(id)?.pattern, locate = withSource && G.sourceLocations
  return locate && pattern ? pattern.withHap(h => h.withContext(c => ({...c, locations: locate(h.value, c.locations)}))) : pattern
}

// Preview: evaluate a piece of code (a selection) and loop it instead of the
// song, solo, until endPreview(). The song and its tracks stay as they are.
// It runs after the song's own code, so the song's consts are in scope. `at`
// is where the piece starts in the song, so its notes light up in place.
// `range` is [from, to] in bars, or a function of the pattern that returns it.
let previewPattern = null, previewSaved = null
const NOTEISH = /^[a-g](#|b|s)?-?\d*$/i
export async function preview(code: string, {at = 0, track, range}: {at?: number, track?: string, range?: number[] | ((pattern: unknown) => number[])} = {}) {
  await init()
  const song = G.songCode ?? ''
  const tryEval = async (prefix) => {
    const proto = strudel.Pattern.prototype, keepP = proto.p, keepMaster = window.master
    proto.p = function () { return this }
    window.master = () => {}
    try { return {...await transpilerMod.evaluate(prefix + code), from: prefix.length} }
    finally { proto.p = keepP; window.master = keepMaster }
  }
  let result
  try { result = song ? await tryEval(song + '\n;\n') : await tryEval('') }
  catch { result = await tryEval('') }
  let {pattern} = result
  const {from} = result
  if (typeof pattern === 'string' || typeof pattern === 'number') pattern = strudel.reify(pattern)
  if (!strudel.isPattern(pattern)) throw new Error("That selection isn't a pattern.")
  const pos = position()
  const span = typeof range === 'function' ? range(pattern) : range ?? [Math.floor(pos), Math.floor(pos) + 1]
  const haps = pattern.queryArc(span[0], span[1]).filter(h => h.hasOnset())
  if (!haps.length) throw new Error('It makes no sound here.')
  const v = haps[0].value
  if (v == null || typeof v !== 'object') pattern = typeof v === 'number' || NOTEISH.test(String(v)) ? strudel.note(pattern) : strudel.s(pattern)
  const shift = l => l.start >= from ? {...l, start: l.start - from + at, end: l.end - from + at} : l
  const i = order.indexOf(track)
  let p = pattern.withContext(c => ({...c, track: track ?? 'preview', locations: (c.locations ?? []).map(shift)}))
  if (i >= 0) p = p.analyze(i + 1)
  previewSaved ??= {loop: state.loop, offset: position(), playing: state.playing}
  if (state.playing) { repl.scheduler.stop(); gate(false) }
  previewPattern = p
  state = {...state, playing: false, loop: span, offset: span[0], preview: {at, end: at + code.length, track}}
  emit('preview')
  await play()
}

export function endPreview({resume = true} = {}) {
  if (!previewPattern) return
  const saved = previewSaved
  previewPattern = previewSaved = null
  if (state.playing) { repl.scheduler.stop(); gate(false) }
  state = {...state, playing: false, preview: null, loop: saved.loop, offset: saved.offset}
  emit('transport')
  if (resume && saved.playing) play()
}
export function trackIds() { return [...order] }
export function isAudible(id) { return audible().includes(id) }

// Analysers: superdough feeds per-track analysers through `.analyze(n)`; the
// master analyser taps the output bus directly.
function onGuard(msg) {
  if (msg.type === 'runaway') {
    pause()
    const err = new Error('Output muted: the song held the master at full scale for over a second (feedback or a runaway sound). Press play to try again.')
    Object.assign(err, {guard: true})
    state = {...state, error: err}
    emit('error')
  } else if (msg.type === 'nan') console.warn('[128] The song produced invalid samples (NaN); they were silenced.')
}

function attachMaster(ctx, stage) {
  installTaps()
  if (master && G.masterFor === stage) return
  const out = stage?.post ?? webaudio.getSuperdoughAudioController?.()?.output?.destinationGain
  if (!out) return
  try { master?.disconnect() } catch {}
  G.masterTap?.post?.dispose?.()
  G.masterTap?.pre?.dispose?.()
  G.masterFor = stage
  master = ctx.createAnalyser()
  master.fftSize = 2048
  master.smoothingTimeConstant = .6
  out.connect(master)
  masterData = new Float32Array(master.fftSize)
  G.masterTap = {post: stereoPair(ctx, out), pre: stage?.pre ? stereoPair(ctx, stage.pre) : null}
  Object.assign(G, {master, masterData})
}

// Metering. Each track gets a stereo tap in place of superdough's mono
// analyser (it still answers the analyser calls ._scope() makes), so meters
// read the true sample peak of each channel rather than a mono average.
const METER_FFT = 2048
const meterBuf = new Float32Array(METER_FFT)
function stereoPair(ctx, from) {
  const split = new ChannelSplitterNode(ctx, {numberOfOutputs: 2})
  const l = new AnalyserNode(ctx, {fftSize: METER_FFT}), r = new AnalyserNode(ctx, {fftSize: METER_FFT})
  const up = new GainNode(ctx, {channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers'})
  from.connect(up).connect(split)
  split.connect(l, 0)
  split.connect(r, 1)
  return {l, r, dispose: () => { try { from.disconnect(up) } catch {} up.disconnect(); split.disconnect(); l.disconnect(); r.disconnect() }}
}
function stereoTap(ctx, n) {
  const have = webaudio.analysers[n]
  if (have?.__tap && have.context === ctx) return have
  const node = new GainNode(ctx, {channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers'})
  const mono = new AnalyserNode(ctx, {fftSize: have?.fftSize ?? 1024, smoothingTimeConstant: .5})
  node.connect(mono)
  Object.assign(node, {__tap: stereoPair(ctx, node)})
  for (const k of ['fftSize', 'frequencyBinCount', 'smoothingTimeConstant', 'minDecibels', 'maxDecibels'])
    Object.defineProperty(node, k, {get: () => mono[k], set: v => { if (k !== 'frequencyBinCount') mono[k] = v }})
  for (const k of ['getFloatTimeDomainData', 'getFloatFrequencyData', 'getByteTimeDomainData', 'getByteFrequencyData']) node[k] = a => mono[k](a)
  webaudio.analysers[n] = node
  return node
}
function installTaps() {
  if (!webaudio?.analysers) return
  const ctx = webaudio.getAudioContext()
  for (let i = 0; i < order.length; i++) stereoTap(ctx, i + 1)
}
function pairPeak(pair) {
  if (!pair) return [0, 0]
  // The mixer, timeline and agent may read the same tap in one frame.
  const now = pair.l.context.currentTime
  if (pair.at === now) return pair.peaks
  pair.at = now
  const out = pair.peaks ??= [0, 0]
  for (let c = 0; c < 2; c++) {
    const a = c ? pair.r : pair.l
    a.getFloatTimeDomainData(meterBuf)
    let p = 0
    for (let k = 0; k < meterBuf.length; k++) { const v = meterBuf[k] < 0 ? -meterBuf[k] : meterBuf[k]; if (v > p) p = v }
    out[c] = p
  }
  return out
}
// Linear sample peaks, [left, right], over the last ~43 ms.
export function trackPeaks(id) {
  if (!webaudio || !state.playing) return [0, 0]
  return pairPeak(webaudio.analysers?.[order.indexOf(id) + 1]?.__tap)
}
// The master after the limiter (what reaches the speakers) and before it.
export function masterPeaks() {
  if (!state.playing || !G.masterTap) return {post: [0, 0], pre: [0, 0]}
  return {post: pairPeak(G.masterTap.post), pre: pairPeak(G.masterTap.pre)}
}

// Temporary audition while the rack is open. The next source evaluation
// replaces this, including when an external edit changes the song.
export function auditionMaster(options, code: string) {
  if (code === G.songCode) G.masterFor?.setMaster(normalizeMaster(options))
}
export function masterReduction() {
  const m = G.masterFor?.master
  return {glue: m?.fx?.reduction() ?? 0, limit: !m || m.config.limiter === false ? 0 : m.meter.reductionDb}
}
export function masterAnalyser() { return master }

let masterVolume = 1
export function setMasterVolume(v) {
  masterVolume = v
  const out = webaudio?.getSuperdoughAudioController?.()?.output?.destinationGain
  if (out) out.gain.value = v
  emit('mix')
}
export const getMasterVolume = () => masterVolume

export function trackLevel(id) {
  const [l, r] = trackPeaks(id)
  return Math.min(1, Math.max(l, r))
}

export function masterLevels() {
  if (!master) return {rms: 0, low: 0, mid: 0, high: 0}
  master.getFloatTimeDomainData(masterData)
  let s = 0
  for (let k = 0; k < masterData.length; k += 2) s += masterData[k] ** 2
  return {rms: Math.sqrt(s / (masterData.length / 2))}
}

clearInterval(G.tick)
G.tick = undefined

export function cpsToBpm(cps) { return Math.round(cps * 60 * 4 * 10) / 10 }
export function currentBpm() { return repl ? cpsToBpm(repl.scheduler.cps) : 0 }
export function setBpm(bpm) {
  if (!repl) return
  repl.scheduler.setCps(bpm / 60 / 4)
  state = {...state, cps: bpm / 240}
  emit('tempo')
}

// Handy from the devtools console, and a seed for a future agent API.
export const audioContext = (): AudioContext | undefined => webaudio?.getAudioContext?.()
export function trackAnalyser(track: number | string): AnalyserNode | undefined {
  const index = typeof track === 'number' ? track : order.indexOf(track)
  return index < 0 ? undefined : webaudio?.analysers?.[index + 1]
}
export const inputAnalyser = () => G.masterTap?.pre?.l

// For offline rendering: the raw song (code only, no browser mixer moves),
// optionally limited to some tracks.
export function songPattern(only, mix: Mix = {}) {
  const ids = audible(mix).filter(id => !only?.length || only.includes(id))
  return ids.length ? transform(strudel.stack(...ids.map(id => trackPattern(id, -1, mix)))) : strudel.silence
}
const workletsIn = new WeakMap()
export async function loadWorklets(ctx) {
  const done = workletsIn.get(ctx) ?? new Set()
  workletsIn.set(ctx, done)
  for (const [name, url] of G.worklets ?? []) if (!done.has(name)) { await ctx.audioWorklet.addModule(url); done.add(name) }
}
export const internals = () => ({webaudio, strudel, sounds: G.sounds})
