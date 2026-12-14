'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Play one track (solo, looping its section) or a selection (engine.preview),
// then put the mixer and transport back as they were: press again or Escape.
import {useSyncExternalStore} from 'react'
import {toast} from 'sonner'
import * as engine from './engine'

import {runtime as G} from './hot'
let block = null // {id, saved, applied}
let snap = {block: null, preview: null}
const subs = new Set<() => void>()
function notify() {
  const preview = engine.getState().preview
  if (snap.block !== (block?.id ?? null) || snap.preview !== preview) snap = {block: block?.id ?? null, preview}
  for (const fn of subs) fn()
}
function subscribe(fn) {
  subs.add(fn)
  const off = engine.subscribe((type, s) => {
    if (type === 'mix' && block && s.mix !== block.applied) block = null
    notify()
  })
  return () => { subs.delete(fn); off() }
}
export const usePlayBlock = () => useSyncExternalStore(subscribe, () => snap, () => snap)

// The section around the playhead if the pattern sounds there, else the next
// section where it does.
export function rangeFor(pattern, sections, bars = 64) {
  const pos = engine.position()
  const spans = (sections?.length ? sections : [{bar: 0}]).map((s, i, a) => [s.bar, a[i + 1]?.bar ?? bars]).filter(([a, b]) => b > a)
  if (!spans.length) return [Math.floor(pos), Math.floor(pos) + 1]
  const k = Math.max(0, spans.findIndex(([a, b]) => pos >= a && pos < b))
  for (let n = 0; n < spans.length; n++) {
    const [a, b] = spans[(k + n) % spans.length]
    try { if (pattern.queryArc(a, b).some(h => h.hasOnset())) return [a, b] } catch {}
  }
  return spans[k]
}

export async function playTrack(id: string, song: Partial<import('../contracts').Song> = {}) {
  if (block?.id === id) return restore()
  const pattern = engine.getTrackPattern(id)
  if (!pattern) return toast.error('Run the song first', {description: 'That track has no pattern yet. Press ⌘↵.'})
  if (engine.getState().preview) engine.endPreview({resume: false})
  const s = engine.getState()
  const saved = block?.saved ?? {mix: s.mix, loop: s.loop, offset: engine.position(), playing: s.playing}
  const mix = {}
  for (const [k, m] of Object.entries(s.mix)) mix[k] = {...m, solo: false}
  mix[id] = {...mix[id], solo: true, mute: false}
  block = {id, saved, applied: mix}
  engine.replaceMix(mix)
  const was = s.playing
  engine.setLoop(rangeFor(pattern, song.sections, song.bars))
  if (!was) await engine.play()
  notify()
}

export function restore() {
  if (!block) return
  const {saved} = block
  block = null
  engine.replaceMix(saved.mix)
  if (saved.playing) engine.setLoop(saved.loop)
  else { engine.pause(); engine.setLoop(saved.loop); engine.seek(saved.offset) }
  notify()
}

export async function playSelection(code: string, {at, track, sections, bars}: {at?: number, track?: string, sections?: import('../contracts').Section[], bars?: number} = {}) {
  if (!code.trim()) return
  if (block) { const {saved} = block; block = null; engine.replaceMix(saved.mix) }
  try {
    await engine.preview(code, {at, track, range: p => rangeFor(p, sections, bars)})
  } catch (e) {
    const msg = String(e?.message ?? e)
    toast.error("Can't play that selection", {description: e instanceof SyntaxError || /Unexpected|Invalid|expected/i.test(msg)
      ? 'Select a whole expression, like "bd sd" or s("bd*4").gain(.8).' : msg})
  }
  notify()
}

export function stopAll() {
  if (engine.getState().preview) engine.endPreview()
  restore()
  notify()
}

if (typeof window !== 'undefined') {
  removeEventListener('keydown', G.playBlockKeys, true)
  G.playBlockKeys = e => {
    if (e.key !== 'Escape' || (!block && !engine.getState().preview)) return
    if (document.querySelector('[role="dialog"], [role="menu"], .completions')) return
    e.preventDefault()
    e.stopPropagation()
    stopAll()
  }
  addEventListener('keydown', G.playBlockKeys, true)
}
