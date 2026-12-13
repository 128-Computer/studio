'use client'
// Plugins: trusted code in plugins/<id>/ (plugin.json + index.js) that adds
// instruments, worklets, chain effects and Pattern functions. A song asks
// for them in its header, `// @uses fold-synth`, and they load before the
// song runs. `@uses` also takes a sound pack id. Nothing loads from a URL:
// third-party code waits for the sandboxed player.

import {validatePlugin} from './manifest.ts'
import type {Dependency, PluginOffer, PluginManifest} from '../contracts'
import {chainMethod} from './chain.ts'
import {sourceBuffer, bufferSound, warm, yieldToMain, isSample} from './pluginBuffers.ts'

import {runtime as G} from '../audio/hot.ts'

export function usesOf(code: string): Dependency[] {
  const ids: string[] = []
  for (const line of code.split('\n')) {
    const m = line.match(/^\/\/\s*@uses\s+(.+)$/)
    if (m) ids.push(...m[1].split(/[\s,]+/).filter(Boolean))
    else if (line.trim() && !line.startsWith('//')) break
  }
  return ids.map(spec => {
    const [id, version = ''] = spec.split('@')
    return {id: id.toLowerCase(), version, spec}
  }).filter(u => /^[a-z0-9][a-z0-9-]*$/.test(u.id))
}

// Plugins from outside the bundled set (an agent's folder, a user's drop)
// are offered, not run: they wait as pending until the person allows them.
// Allowing is remembered per id and code hash; new code asks again.
const ALLOWED = '128.plugins.allowed'
const listeners = new Set<() => void>()
const allowed = () => { try { return JSON.parse(localStorage.getItem(ALLOWED)) ?? {} } catch { return {} } }
const changed = () => { for (const fn of listeners) fn() }

export function offerPlugin({manifest, hash, load}: PluginOffer) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(manifest?.id ?? '') || !hash || typeof load !== 'function') throw new Error('offerPlugin needs a manifest, content hash and loader')
  validatePlugin(manifest.id, manifest)
  G.offered ??= Object.create(null)
  G.offered[manifest.id] = {manifest, hash, load}
  changed()
  return pluginState(manifest.id)
}
export function withdrawPlugin(id: string) {
  if (!G.offered[id]) return
  delete G.offered[id]
  changed()
}
export function pluginState(id: string) {
  const o = G.offered?.[id]
  if (!o) return 'unknown'
  const a = allowed()[id]
  return a === o.hash ? 'allowed' : a === false ? 'blocked' : 'pending'
}
export const pendingPlugins = () => Object.values(G.offered ?? {}).filter(o => pluginState(o.manifest.id) === 'pending').map(o => o.manifest)
export function allowPlugin(id: string, expectedHash: string) { const o = G.offered?.[id]; if (!o || expectedHash !== o.hash) return; try { localStorage.setItem(ALLOWED, JSON.stringify({...allowed(), [id]: o.hash})) } catch {} changed() }
export function blockPlugin(id) { try { localStorage.setItem(ALLOWED, JSON.stringify({...allowed(), [id]: false})) } catch {} changed() }
export function forgetPlugin(id) { const {[id]: _, ...rest} = allowed(); try { localStorage.setItem(ALLOWED, JSON.stringify(rest)) } catch {} changed() }
export const rememberedPlugins = () => Object.entries(allowed()).map(([id, v]) => ({id, name: G.offered?.[id]?.manifest?.name ?? id, state: v === false ? 'blocked' : 'allowed'}))
export function onPluginsChange(fn) { listeners.add(fn); return () => { listeners.delete(fn) } }

const importPlugin = id => import(`../../plugins/${id}/index.js`)
const importManifest = id => import(`../../plugins/${id}/plugin.json`).then(m => m.default ?? m)
export const bundledManifest = id => /^[a-z0-9][a-z0-9-]*$/.test(id) ? importManifest(id).catch(() => null) : Promise.resolve(null)

export function resetPlugins(strudel) {
  for (const name of G.pluginMethods ?? []) {
    delete strudel.Pattern.prototype[name]
    if (Reflect.get(window, name)?.__plugin) Reflect.deleteProperty(window, name)
  }
  G.pluginMethods = []
  G.pluginLive = {}
}

export async function loadPlugins(uses: Dependency[], {strudel, webaudio}) {
  const loaded = []
  for (const u of uses) {
    if (loaded.some(item => item.id === u.id)) continue
    const bundled = await bundledManifest(u.id)
    const offer = G.offered?.[u.id]
    const manifest = bundled ?? offer?.manifest
    if (!bundled && offer) {
      const state = pluginState(u.id)
      if (state !== 'allowed') throw Object.assign(new Error(`@uses ${u.spec}: the plugin "${u.id}" isn't bundled, so it needs your OK before it runs.`), {code: 'plugin-' + state, plugin: G.offered[u.id].manifest})
    }
    if (!manifest) {
      try { await window.pack(u.id); loaded.push({id: u.id, kind: 'pack'}); continue }
      catch { throw new Error(`@uses ${u.spec}: there's no plugin or sound pack called "${u.id}". See /plugins.json and /sounds.json.`) }
    }
    validatePlugin(u.id, manifest, !!bundled)
    if (u.version && manifest?.version && manifest.version.split('.')[0] !== u.version.split('.')[0])
      throw new Error(`[128] @uses ${u.spec}: installed ${u.id} is ${manifest.version}`)
    const mod = bundled ? await importPlugin(u.id) : await offer.load() as {default?: unknown, setup?: unknown}
    const setup = mod.default ?? mod.setup
    if (typeof setup !== 'function') throw new Error(u.id + '/index.js must export a setup function')
    await setup(api(strudel, webaudio, manifest))
    for (const fn of new Set([...(manifest?.provides?.functions ?? []), ...Object.keys(manifest?.params ?? {})])) {
      if (typeof strudel.Pattern.prototype[fn + 'Off'] !== 'function') {
        strudel.Pattern.prototype[fn + 'Off'] = function () { return this }
        G.pluginMethods.push(fn + 'Off')
      }
    }
    loaded.push({id: u.id, kind: 'plugin', version: manifest?.version, manifest, module: mod})
  }
  return loaded
}

export type PluginAPI = ReturnType<typeof api>
function api(strudel, webaudio, manifest: PluginManifest) {
  const track = (name, fn) => {
    fn.__plugin = true
    window[name] = fn
    G.pluginMethods.push(name)
    return fn
  }
  return {
    sound: window.sound,
    worklet: window.worklet,
    pack: window.pack,
    samples: (...a) => webaudio.samples(...a),
    register: (name, fn) => track(name, strudel.register(name, fn)),
    effect: (name, make) => {
      if (typeof strudel.Pattern.prototype[name] !== 'function') track(name, strudel.registerControl(name)[name])
      webaudio.registerChainEffect(name, make)
    },
    // chain(name, build): a Pattern method whose params are manifest.params[name] (lib/extensions/pluginParams.ts).
    chain: (name, build, voiceChord?: (haps: any[]) => any[]) => {
      const m = chainMethod(strudel, manifest?.params?.[name] ?? [], build, p => ((G.pluginLive ??= {})[name] ??= []).push(p))
      const apply = (pattern, ...args) => {
        const slot = G.pluginLive?.[name]?.length ?? 0
        const notes = m(pattern, ...args)
        const voiced = voiceChord ? notes.withHaps(voiceChord) : notes
        // Preserve layer identity without adding controls to the sound value.
        if (!manifest.instruments?.includes(name)) return voiced
        const instrument = name + ':' + slot
        return voiced.withContext(c => ({...c, instrument}))
      }
      strudel.Pattern.prototype[name] = function (...a) { return apply(this, ...a) }
      track(name, (...a) => apply(strudel.reify(a.pop()), ...a))
    },
    // Persistent stereo inserts and numbered sidechains. One graph per track/orbit.
    insert: (v, processor: string, params, receive = 0) => ({
      ...v, trackInserts: [...(v.trackInserts ?? []), {processor, params, receive}],
    }),
    send: (v, bus: number, thru: number) => ({...v, trackSend: {bus, thru}}),
    // Preserve the original sample for preload and asynchronous instrument voices.
    instrument: (v, s: string, params) => ({
      ...v, s, bank: undefined, pluginSource: v.s ? {s: v.s, bank: v.bank, n: v.n, note: v.note} : undefined,
      [s]: params,
    }),
    // buffer(value): the AudioBuffer of the sample a hap would play.
    buffer: v => sourceBuffer(webaudio, v),
    // bufferSound(name, {key, source, make}): a sound that plays make(buffer, source(v)), cached by key(v).
    bufferSound: (name, opts) => bufferSound(webaudio, name, opts),
    // isSample(v): true when v.s (with v.bank) is a loaded sample, so buffer work can skip synths.
    isSample: v => isSample(webaudio, v),
    warm: (key, source, make) => warm(webaudio, key, source, make),
    yieldToMain,
    manifest, strudel, webaudio,
  }
}
