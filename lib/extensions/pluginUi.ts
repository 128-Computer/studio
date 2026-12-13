'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// The plugin UI side: which plugin calls sit on a track, their manifests and
// faces, live meters for a track, undo for edits made on a face, and the set
// of open plugin windows. The contract is in lib/agent-guide.md.
import {useEffect, useMemo, useState, useSyncExternalStore} from 'react'
import {pluginPopup} from './pluginPopup'
import {insertMeter} from '../audio/pluginTracks'
import * as engine from '../audio/engine'
import {bundledManifest} from './plugins'
import type {PluginManifest, Parameter} from '../contracts'
import {findCalls} from './pluginParams'
import {allUses} from './pluginCatalog'
import {silentHap} from '../stage/feed'

import {runtime as G} from '../audio/hot'

// ─── Manifests and faces ───────────────────────────────────

const manifests = new Map()
function manifestOf(id) {
  const loaded = engine.loadedPlugins().find(p => p.id === id && p.manifest)
  if (loaded) return Promise.resolve(loaded.manifest)
  if (G.offered?.[id]) return Promise.resolve(null)
  if (!manifests.has(id)) manifests.set(id, bundledManifest(id))
  return manifests.get(id)
}

export function useManifests(code: string, evaluated: boolean) {
  const ids = useMemo(() => [...new Set(allUses(code ?? '').map(u => u.id))].join(' '), [code])
  // Folder plugins become available only once the approved song runs.
  const folderReady = evaluated && ids.split(' ').some(id => G.offered?.[id])
  const [list, setList] = useState<PluginManifest[]>([])
  useEffect(() => {
    let live = true
    Promise.all(ids.split(' ').filter(Boolean).map(id => manifestOf(id).then(m => m && {...m, id}).catch(() => null)))
      .then(ms => { if (live) setList(ms.filter(m => m?.params)) })
    return () => { live = false }
  }, [ids, folderReady])
  return list
}

// Each call of a plugin function on a track, in order: [{plugin, fn, which, specs}].
export function unitsIn(text: string, manifests: PluginManifest[]) {
  const out: {
    key: string, plugin: PluginManifest, fn: string, base: string, off: boolean,
    which: number, specs: Parameter[], call: ReturnType<typeof findCalls>[number]
  }[] = []
  for (const m of manifests) for (const [fn, specs] of Object.entries(m.params ?? {})) {
    if (!text.includes(fn)) continue
    // Keep the switch focused across bypass changes. Parameter writes still
    // need the occurrence within the exact method (e.g. tape vs tapeOff).
    const calls = [fn, fn + 'Off'].flatMap(method =>
      findCalls(text, method).map((call, which) => ({call, which, method})))
    calls.sort((a, b) => a.call.at - b.call.at).forEach(({call, which, method}, index) => {
      out.push({key: m.id + ':' + fn + ':' + index, plugin: m, fn: method, base: fn, off: method !== fn, which, specs, call})
    })
  }
  return out.sort((a, b) => a.call.at - b.call.at)
}

// A face is a React component, or {render(el, props) → {update, destroy}}.
// It comes from the plugin module's `ui` export, or the manifest's `ui` file.
const faces = new Map()
export function loadFace(m) {
  const mod = engine.loadedPlugins().find(p => p.id === m.id)?.module
  if (mod?.ui) return Promise.resolve(mod.ui)
  if (!m.ui) return Promise.resolve(null)
  if (!faces.has(m.id)) {
    const file = String(m.ui).replace(/^\.\//, '')
    const p = /\.jsx$/.test(file) ? import(`../../plugins/${m.id}/${file.slice(0, -4)}.jsx`)
      : /\.js$/.test(file) ? import(`../../plugins/${m.id}/${file.slice(0, -3)}.js`) : Promise.reject(new Error('ui must be a .js or .jsx file'))
    faces.set(m.id, p.then(x => x.default ?? x.ui ?? (x.render ? x : null)).catch(e => { console.warn(`[128] ${m.id} face: ${e.message}`); return null }))
  }
  return faces.get(m.id)
}

// ─── Artwork ───────────────────────────────────────────────
// A face may ship images in plugins/<id>/art/ with an art.json listing each
// layer's place at 1x. Loaded once, images decoded before the face shows.
const arts = new Map()
const ART = (() => { try { return import.meta.webpackContext('../../plugins', {recursive: true, regExp: /^\.\/[^/]+\/art\/art\.json$/}) } catch { return null } })()
export const assetUrl = (m, file) => `/plugins/${m.id}/${String(file).replace(/^\.?\//, '')}`
export function loadArt(m) {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (!arts.has(m.id)) {
    const key = `./${m.id}/art/art.json`, dir = assetUrl(m, 'art/')
    arts.set(m.id, Promise.resolve(ART?.keys().includes(key) ? ART(key) : null).then(async a => {
      if (!a?.layers) return null
      const layers: Record<string, {src: string, url: string}> = {}
      for (const [k, l] of Object.entries<{src: string}>(a.layers)) layers[k] = {...l, url: dir + l.src}
      await Promise.all(Object.values(layers).map(l => { const img = new Image(); img.src = l.url; return img.decode().catch(() => console.warn(`[128] ${m.id} art: ${l.src} didn't load`)) }))
      return {...a, layers}
    }).catch(() => null))
  }
  return arts.get(m.id)
}

// ─── Meters ────────────────────────────────────────────────

const counts = new Map()
const latest = new Map()
const listeners = new Map<string, Set<(event: any, duration: number, instrument?: string) => void>>()
let offHaps = null, users = 0
function watchHaps() {
  users++
  if (offHaps) return
  offHaps = engine.onHap(h => {
    if (silentHap(h.value)) return
    const ctx = G.webaudio?.getAudioContext?.()
    const late = (ctx?.outputLatency || ctx?.baseLatency || 0) * 1000
    setTimeout(() => {
      if (!users) return
      latest.set(h.track, h.value)
      listeners.get(h.track)?.forEach(fn => fn(h.value, h.duration, h.instrument))
      counts.set(h.track, (counts.get(h.track) ?? 0) + 1)
    }, Math.max(0, h.delay * 1000 + late))
  })
}
function unwatchHaps() { if (--users <= 0 && offHaps) { latest.clear(); offHaps(); offHaps = null; users = 0 } }

const frameCache = new Map()
export function meterFor(trackId, instrument?: string) {
  const analyser = () => {
    if (!engine.getState().playing) return null
    const i = engine.trackIds().indexOf(trackId)
    return i < 0 ? null : G.webaudio?.analysers?.[i + 1] ?? null
  }
  let buf = null
  const read = () => {
    const now = performance.now()
    const c = frameCache.get(trackId)
    if (c && now - c.at < 8) return c
    const a = analyser()
    let rms = 0, peak = 0
    if (a) {
      if (!buf || buf.length !== a.fftSize) buf = new Float32Array(a.fftSize)
      a.getFloatTimeDomainData(buf)
      let s = 0
      for (let k = 0; k < buf.length; k += 2) { const v = buf[k]; s += v * v; const m = v < 0 ? -v : v; if (m > peak) peak = m }
      rms = Math.sqrt(s / (buf.length / 2))
    }
    const out = {at: now, rms: Math.min(1, rms), peak: Math.min(1, peak)}
    frameCache.set(trackId, out)
    return out
  }
  return {
    analyser,
    level: () => read().rms,
    peak: () => read().peak,
    scope(target) { const a = analyser(); if (!a) return target.fill(0), false; if (target.length >= a.fftSize) a.getFloatTimeDomainData(target); else { const t = new Float32Array(a.fftSize); a.getFloatTimeDomainData(t); target.set(t.subarray(0, target.length)) } return true },
    spectrum(target) { const a = analyser(); if (!a) return target.fill(0), false; a.getByteFrequencyData(target); return true },
    insert: (name: string) => insertMeter(G.webaudio, trackId, name),
    event: () => latest.get(trackId),
    onNote(fn: (event: any, duration: number) => void) {
      if (!listeners.has(trackId)) listeners.set(trackId, new Set())
      const set = listeners.get(trackId)!
      const listen = (value, duration, source) => {
        if (!instrument || !source || instrument === source) fn(value, duration)
      }
      set.add(listen)
      return () => { set.delete(listen); if (!set.size) listeners.delete(trackId) }
    },
    audition: engine.audition,
    play: (value, onVoice?) => engine.audition(value, undefined, {track: trackId, instrument, onVoice}),
    time: () => G.webaudio?.getAudioContext?.()?.currentTime ?? 0,
    hits: () => counts.get(trackId) ?? 0,
    playing: () => engine.getState().playing,
    position: () => engine.position(),
    cps: () => engine.getState().cps,
  }
}
export {watchHaps, unwatchHaps}

// ─── Undo for face edits ───────────────────────────────────

const undo = [], redo = []
let gesture = null
export function beginEdit(code) { if (!gesture) gesture = {before: code, at: performance.now()} }
export function endEdit(code) {
  if (!gesture) return
  if (gesture.before !== code) { undo.push({before: gesture.before, after: code}); if (undo.length > 100) undo.shift(); redo.length = 0 }
  gesture = null
}
export function undoEdit() {
  const e = undo.pop()
  if (!e) return null
  redo.push(e)
  return e.before
}
export function redoEdit() {
  const e = redo.pop()
  if (!e) return null
  undo.push(e)
  return e.after
}
export const canUndo = () => undo.length > 0

// ─── Open windows ──────────────────────────────────────────

type Spec = {track: string, unit: string, theme: string}
type Popup = ReturnType<typeof pluginPopup>
type Panel = Spec & {key: string, x: number, y: number, z: number, popup?: Popup}
let wins: Panel[] = []
const winListeners = new Set<() => void>()
const emitWins = () => { for (const fn of winListeners) fn() }
let z = 10

function showWindow(spec: Spec, key: string, popup: Popup = null) {
  const n = wins.length
  const item = {track: spec.track, unit: spec.unit, theme: spec.theme, key, x: 120 + n * 28, y: 90 + n * 28, z: ++z, popup}
  wins = [...wins.filter(w => w.key !== key), item]
  emitWins()
}

export function openWindow(spec: Spec) {
  const key = spec.track + ':' + spec.unit
  const have = wins.find(w => w.key === key)
  if (have && !have.popup?.child.closed) { focusWindow(key); return }
  showWindow(spec, key)
}

export function detachWindow(spec: Spec, title: string, aspect: number) {
  const key = spec.track + ':' + spec.unit
  const have = wins.find(w => w.key === key)?.popup
  if (have && !have.child.closed) { have.child.focus(); return true }
  const popup = pluginPopup(title, aspect, () => {
    if (wins.find(w => w.key === key)?.popup === popup) closeWindow(key)
  })
  if (!popup) { openWindow(spec); return false }
  showWindow(spec, key, popup)
  return true
}

export function dockWindow(key: string) {
  const panel = wins.find(w => w.key === key)
  if (!panel?.popup) return
  panel.popup.dispose()
  showWindow(panel, key)
  window.focus()
}

export function closeWindow(key: string) {
  const panel = wins.find(w => w.key === key)
  wins = wins.filter(w => w.key !== key)
  panel?.popup?.dispose()
  emitWins()
}

export function closePluginWindows() {
  const panels = wins
  wins = []
  for (const panel of panels) panel.popup?.dispose()
  emitWins()
}

export function focusWindow(key: string) {
  const popup = wins.find(w => w.key === key)?.popup
  if (popup) { popup.child.focus(); return }
  wins = wins.map(w => w.key === key ? {...w, z: ++z} : w)
  emitWins()
}
export function moveWindow(key, x, y) { wins = wins.map(w => w.key === key ? {...w, x, y} : w); emitWins() }
export const useWindows = () => useSyncExternalStore(fn => { winListeners.add(fn); return () => { winListeners.delete(fn) } }, () => wins, () => wins)
