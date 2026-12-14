'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// The plugin UI side: which plugin calls sit on a track, their manifests and
// faces, live meters for a track, undo for edits made on a face, and the set
// of open plugin windows. The contract is in lib/agent-guide.md.
import {useEffect, useMemo, useState, useSyncExternalStore} from 'react'
import {sceneView} from '../../components/scenes/view'
import {pluginPopup} from './pluginPopup'
import {trackSignal} from './trackSignal'
import {insertMeter} from '../audio/pluginTracks'
import * as engine from '../audio/engine'
import {bundledManifest} from './plugins'
import type {PluginManifest, Parameter} from '../contracts'
import {findCalls} from './pluginParams'
import {allUses} from './pluginCatalog'
import {silentHap} from '../stage/feed'

import {onFrame} from '../audio/frame'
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

// Each bundled face has a single scene export. Parameter-only plugins
// use the host's automatic controls without loading a visual module.
const faces = new Map<string,Promise<Awaited<ReturnType<typeof readFace>>>>()
async function readFace({id,ui}: PluginManifest) {
  const module = ui === 'face.js' ? await import(`../../plugins/${id}/face.js`)
    : ui === 'face.jsx' ? await import(`../../plugins/${id}/face.jsx`) : null
  const view = sceneView(module?.default)
  const layers = Object.fromEntries(await Promise.all(
    Object.entries<string>(view.assets ?? {}).map(async ([key,src]) => {
      const url = '/plugins/'+id+'/art/'+src
      const image = new Image()
      image.src = url
      await image.decode().catch(()=>{ throw Error('Missing image '+src) })
      return [key,{url}]
    })
  ))
  return {view,art:{layers}}
}

export function loadFace(m: PluginManifest) {
  if (!m.ui) return Promise.resolve(null)
  if (!faces.has(m.id)) faces.set(m.id, readFace(m).catch(error=>{
    faces.delete(m.id)
    console.warn('[128] '+m.id+' face: '+error.message)
    return null
  }))
  return faces.get(m.id)
}

// ─── Meters ────────────────────────────────────────────────

const counts = new Map()
const latest = new Map()
const listeners = new Map<string, Set<(event: any, duration: number, instrument?: string) => void>>()
const activityListeners = new Map<string, Set<() => void>>()
const notifyActivity = (trackId: string) => { activityListeners.get(trackId)?.forEach(fn => fn()) }
export function onTrackActivity(trackId: string, fn: () => void) {
  let set = activityListeners.get(trackId)
  if (!set) activityListeners.set(trackId, set = new Set())
  set.add(fn)
  return () => { set!.delete(fn); if (!set!.size) activityListeners.delete(trackId) }
}

type QueuedHap = {at: number, track: string, value: any, duration: number, instrument?: string}
const pendingHaps: QueuedHap[] = []
let offHaps: (() => void) | null = null
let offTransport: (() => void) | null = null
let offDrain: (() => void) | null = null
let users = 0

function drainHaps(now: number) {
  while (pendingHaps.length && pendingHaps[0].at <= now) {
    const h = pendingHaps.shift()!
    if (!users) continue
    latest.set(h.track, h.value)
    listeners.get(h.track)?.forEach(fn => fn(h.value, h.duration, h.instrument))
    counts.set(h.track, (counts.get(h.track) ?? 0) + 1)
    notifyActivity(h.track)
  }
  if (!pendingHaps.length && offDrain) { offDrain(); offDrain = null }
}

function watchHaps() {
  users++
  if (offHaps) return
  offTransport = engine.subscribe((type, s) => {
    if ((type === 'transport' && !s.playing) || type === 'load') {
      pendingHaps.length = 0
      if (offDrain) { offDrain(); offDrain = null }
    }
  })
  offHaps = engine.onHap(h => {
    if (silentHap(h.value)) return
    const ctx = G.webaudio?.getAudioContext?.()
    const late = (ctx?.outputLatency || ctx?.baseLatency || 0) * 1000
    const at = performance.now() + Math.max(0, h.delay * 1000 + late)
    const item: QueuedHap = {at, track: h.track, value: h.value, duration: h.duration, instrument: h.instrument}
    pendingHaps.push(item)
    if (pendingHaps.length > 1 && at < pendingHaps[pendingHaps.length - 2].at) pendingHaps.sort((a, b) => a.at - b.at)
    if (!offDrain) offDrain = onFrame(drainHaps)
  })
}
function unwatchHaps() {
  if (--users <= 0 && offHaps) {
    pendingHaps.length = 0
    latest.clear()
    offDrain?.(); offDrain = null
    offTransport?.(); offTransport = null
    offHaps(); offHaps = null
    users = 0
  }
}

export function meterFor(trackId, instrument?: string, which = 0) {
  const analyser = () => engine.getState().playing ? engine.trackAnalyser(trackId) : null
  const signal = () => {
    const a = analyser()
    return a ? trackSignal(a) : undefined
  }
  function copy(target, data) {
    if (!data) { target.fill(0); return false }
    if (target.length >= data.length) target.set(data)
    else for (let i=0; i<target.length; i++) target[i] = data[i]
    return true
  }
  return {
    analyser,
    audio: {
      get bass() { return signal()?.band(40,130) ?? 0 },
      get mid() { return signal()?.band(1500,4000) ?? 0 },
      get treble() { return signal()?.band(7000,13000) ?? 0 },
      get peak() { return signal()?.read().peak ?? 0 },
      get attack() { return signal()?.read().attack ?? 0 },
    },
    stereo: () => engine.trackPeaks(trackId),
    level: () => signal()?.read().rms ?? 0,
    peak: () => signal()?.read().peak ?? 0,
    scope: target => copy(target, signal()?.read().samples),
    spectrum: target => copy(target, signal()?.spectrum()),
    insert: (name: string) => insertMeter(G.webaudio, trackId, name, which),
    derivedBusy: (prefix: string) => {
      let n = 0
      for (const [k, job] of G.derivedBuffers ?? []) if (String(k).startsWith(prefix) && !job.buffer && !job.error) n++
      return n
    },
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
    audition: (...a: Parameters<typeof engine.audition>) => { notifyActivity(trackId); return engine.audition(...a) },
    play: (value, onVoice?) => { notifyActivity(trackId); return engine.audition(value, undefined, {track: trackId, instrument, onVoice}) },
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
export function resetFaceHistory() {
  undo.length = 0
  redo.length = 0
  gesture = null
}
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
