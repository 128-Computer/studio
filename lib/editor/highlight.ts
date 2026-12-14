'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Boxes each sounding token in every visible editor, in the track's colour,
// at the moment it's heard. Boxes are pooled elements moved with style
// writes on one shared animation frame. Hover uses a CSS Custom Highlight.
import {onHap, internals, subscribe} from '../audio/engine'
import {boxesFor} from './codeGeom'

type Editor = {
  text: string, visible: boolean, hl: HTMLElement, live: () => boolean, base: number, length: number
  pool: HTMLElement[], boxes: Map<string, HTMLElement[]>, m: {lh: number}
}
const editors = new Set<Editor>()
const observed = new WeakMap<Element, Editor>()
let started = false, raf = 0, io = null
let pending = [] // {e, s, t, on, off}

export function registerEditor(entry) {
  editors.add(entry)
  entry.boxes = new Map()
  entry.pool = []
  entry.visible = true
  start()
  if (entry.el && typeof IntersectionObserver !== 'undefined') {
    io ??= new IntersectionObserver(list => { for (const x of list) { const editor = observed.get(x.target); if (editor) editor.visible = x.isIntersecting } })
    observed.set(entry.el, entry)
    io.observe(entry.el)
  }
  return () => {
    editors.delete(entry)
    pending = pending.filter(p => p.e !== entry)
    clearBoxes(entry)
    if (entry.el) { io?.unobserve(entry.el); observed.delete(entry.el) }
  }
}

// Text or layout changed: positions are stale.
export function resetEditor(entry) { clearBoxes(entry) }

function latency() {
  const ctx = internals().webaudio?.getAudioContext?.()
  return ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0
}

function start() {
  if (started || typeof window === 'undefined') return
  started = true
  subscribe((type, state) => {
    if (type === 'load' || type === 'transport' && !state.playing) {
      pending = []
      for (const e of editors) clearBoxes(e)
    }
  })
  onHap(info => { try { light(info) } catch (err) { console.warn('[128] highlight', err) } })
}

function light(info) {
  {
    if (!editors.size || info.value?.gain === 0 || info.value?.velocity === 0) return
    const on = performance.now() + (info.delay + latency()) * 1000
    const off = on + Math.max(125, info.duration * 1000 * .88)
    let placed = false
    for (const e of editors) {
      if (!e.visible || !e.hl || !e.live()) continue
      for (const loc of info.locations) {
        if (loc.start < e.base || loc.end > e.base + e.length || !loc.origin && !inString(e.text, loc.start - e.base)) continue
        pending.push({e, s: loc.start - e.base, t: loc.end - e.base, on, off})
        placed = true
      }
    }
    // Patterns built in code (no mini-notation in this track's text) carry
    // no visible source, so the track's label lights instead.
    if ((!placed || info.locations.some(l => l.origin === 'call')) && info.track) for (const e of editors) {
      if (!e.visible || !e.hl || !e.live()) continue
      const at = labelAt(e, info.track)
      if (at) pending.push({e, s: at[0], t: at[1], on, off: Math.max(off, on + 110)})
    }
    if (pending.length > 1024) pending.splice(0, pending.length - 1024)
    if (!raf) raf = requestAnimationFrame(frame)
  }
}

// Strings parsed at run time report offsets inside themselves, not the song;
// a real location sits inside a quoted string on its line.
function inString(text = '', at) {
  let q = null
  for (let i = text.lastIndexOf('\n', at - 1) + 1; i < at; i++) {
    const c = text[i]
    if (q) { if (c === '\\') i++; else if (c === q) q = null }
    else if (c === '"' || c === "'" || c === '`') q = c
    else if (c === '/' && text[i + 1] === '/') return false
  }
  return !!q || (text.slice(0, at).match(/`/g)?.length ?? 0) % 2 === 1
}

function labelAt(e, track) {
  if (!e.text) return null
  if (!e.labels || e.labelText !== e.text) { e.labelText = e.text; e.labels = new Map() }
  if (!e.labels.has(track)) {
    const m = new RegExp(`(^|\\n)[ \\t]*_?(${track.replace(/[$]/g, '\\$')})\\s*:`).exec(e.text ?? '')
    e.labels.set(track, m ? [m.index + m[0].indexOf(m[2]), m.index + m[0].indexOf(m[2]) + m[2].length] : null)
  }
  return e.labels.get(track)
}

function frame() {
  const now = performance.now()
  const want = new Map()
  pending = pending.filter(p => {
    if (p.off <= now) return false
    if (p.on <= now && p.e.live()) {
      let keys = want.get(p.e)
      if (!keys) want.set(p.e, keys = new Map())
      keys.set(p.s + ':' + p.t, p)
    }
    return true
  })
  for (const e of editors) {
    const keys = want.get(e)
    for (const [k, els] of e.boxes) if (!keys?.has(k)) { for (const el of els) { el.hidden = true; e.pool.push(el) } e.boxes.delete(k) }
    if (!keys) continue
    for (const [k, p] of keys) {
      if (e.boxes.has(k)) continue
      const els = boxesFor(e, p.s, p.t).map(b => {
        const el = e.pool.pop() ?? e.hl.appendChild(document.createElement('i'))
        el.className = 'hlBox'
        el.style.cssText = `left:${b.x - 2}px;top:${b.y + 1}px;width:${b.w + 4}px;height:${e.m.lh - 2}px`
        el.hidden = false
        return el
      })
      e.boxes.set(k, els)
    }
  }
  raf = pending.length || [...editors].some(e => e.boxes.size) ? requestAnimationFrame(frame) : 0
}

function clearBoxes(e) {
  for (const els of e.boxes?.values() ?? []) for (const el of els) { el.hidden = true; e.pool.push(el) }
  e.boxes?.clear()
}

function rangeFor(e, start, end) {
  if (!e.index) {
    const nodes = [], walker = document.createTreeWalker(e.pre, NodeFilter.SHOW_TEXT)
    let at = 0, n
    while ((n = walker.nextNode())) { nodes.push([at, n]); at += n.data.length }
    e.index = nodes
  }
  const a = locate(e.index, start), b = locate(e.index, end)
  if (!a || !b) return null
  return new StaticRange({startContainer: a[0], startOffset: a[1], endContainer: b[0], endOffset: b[1]})
}

function locate(index, offset) {
  let lo = 0, hi = index.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (index[mid][0] <= offset) lo = mid; else hi = mid - 1
  }
  const [at, node] = index[lo] ?? []
  if (!node) return null
  return [node, Math.min(node.data.length, offset - at)]
}

let hovered
export function showSource(locations) {
  if (typeof CSS === 'undefined' || !CSS.highlights) return
  if (!hovered) { hovered = new Highlight(); CSS.highlights.set('hovered', hovered) }
  hovered.clear()
  for (const loc of locations ?? []) for (const e of editors) {
    if (!e.live() || loc.start < e.base || loc.end > e.base + e.length) continue
    const r = rangeFor(e, loc.start - e.base, loc.end - e.base)
    if (r) hovered.add(r)
  }
}
