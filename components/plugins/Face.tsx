'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Hosts one plugin face: reads its params from the code, writes edits back
// through setCode, runs one animation loop while it's on screen, and gives
// it accessible controls (a real range input or button under every knob).
import React, {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {splitTracks} from '../../lib/song/parse'
import {readParams, writeParam, formatValue, findCalls} from '../../lib/extensions/pluginParams'
import {loadFace, meterFor, onTrackActivity, watchHaps, unwatchHaps, beginEdit, endEdit, undoEdit, redoEdit} from '../../lib/extensions/pluginUi'
import * as hardware from './Hardware'
import * as ink from './ink'
import css from './plugins.module.css'

const Ctx = createContext(null)
import {runtime as G} from '../../lib/audio/hot'
import {adjustInsert, adjustSend} from '../../lib/audio/pluginTracks'
import {onFrame} from '../../lib/audio/frame'
import {subscribe} from '../../lib/audio/engine'
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const t01 = (v, s) => (v - s.min) / ((s.max - s.min) || 1)
const fromT = (t, s) => s.min + clamp(t, 0, 1) * (s.max - s.min)

function useParam(name, max?: number) {
  const c = useContext(Ctx)
  const spec = c.specs.find(s => s.name === name) ?? {name, min: 0, max: 1, step: .01, default: 0}
  const s = {min: 0, max: 1, step: .01, ...spec}
  if (max != null) s.max = Math.min(s.max, max)
  const value = max == null ? c.values[name] ?? s.default : clamp(c.values[name] ?? s.default, s.min, s.max)
  const show = v => (s.format ? s.format.replace('{}', formatValue(v, s, 'label')) : formatValue(v, s, 'label')) + (s.unit ? ' ' + s.unit : '')
  return {c, s, value, t: t01(value, s), locked: name in c.patterned, show}
}

// Keyboard edits on a hidden input are grouped into one undo step.
function useKeyEdit(c) {
  const timer = useRef(0)
  return (name, v) => {
    c.begin()
    c.set(name, v)
    if (c.immediateKeys) return c.end()
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => c.end(), 700)
  }
}

function Control({name, max = undefined, label, kind, className = '', style, children, onPointer, onKeyValue = undefined}) {
  const {c, s, value, t, locked, show} = useParam(name, max)
  const input = useRef(null)
  const [active, setActive] = useState(false)
  const keyEdit = useKeyEdit(c)
  const expr = String(c.patterned[name] ?? '').replace(/\s+/g, ' ')
  const hint = locked ? `Moves with the code: ${expr.length > 40 ? expr.slice(0, 39) + '…' : expr}` : `Double-click to reset to ${show(s.default)}`
  const down = e => {
    if (locked || e.button !== 0) return
    e.preventDefault(); e.stopPropagation()
    input.current?.focus({preventScroll: true})
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    c.begin()
    setActive(true)
    const move = onPointer(e, {s, value, el})
    const mv = ev => { const v = move(ev); if (v != null) c.set(name, clamp(v, s.min, s.max)) }
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); setActive(false); c.end() }
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    mv(e)
  }
  return <div className={`${css.ctl} ${css[kind] ?? ''} ${className}`} style={style} data-active={active || undefined} data-locked={locked || undefined}
    data-tip-value={`${label ?? s.label ?? name} ${show(value)}`} data-tip={s.description} data-tip-hint={hint}
    onPointerDown={down} onClick={e => e.stopPropagation()} onDoubleClick={e => { e.stopPropagation(); if (!locked) { c.begin(); c.set(name, s.default); c.end() } }}>
    {children({t, value, s, locked, active})}
    <input ref={input} type="range" className={css.hidden} min={s.min} max={s.max} step={s.step} value={value} disabled={locked}
      aria-label={label ?? s.label ?? name} aria-valuetext={show(value)} aria-description={s.description}
      onChange={e => keyEdit(name, Number(e.target.value))}
      onKeyDown={e => { if (e.key === 'Home' || e.key === 'End' || e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); keyEdit(name, e.key === 'Home' ? s.min : e.key === 'End' ? s.max : s.default) } onKeyValue?.(e) }}/>
  </div>
}

// A knob: drag up or right to turn it, Shift for fine moves.
export function Knob({name, max, size = 48, label, className, style, children}: {name: string, max?: number, size?: number, label?: string, className?: string, style?: React.CSSProperties, children?: React.ReactNode}) {
  const c = useContext(Ctx)
  return <Control name={name} label={label} kind="knob" max={max} className={className} style={{width: size, height: size, ...style}}
    onPointer={(e, {s, value}) => {
      const x0 = e.clientX, y0 = e.clientY, start = t01(value, s)
      return ev => fromT(start + ((ev.clientX - x0) - (ev.clientY - y0)) / (ev.shiftKey ? 900 : 180), s)
    }}>
    {children ?? (({t, locked}) => <DefaultKnob t={t} size={size} theme={c.theme} locked={locked}/>)}
  </Control>
}

// A fader: click or drag along it.
export function Fader({name, length = 120, thickness = 28, vertical = true, label, className, style, children}) {
  const c = useContext(Ctx)
  return <Control name={name} label={label} kind="fader" className={className}
    style={{width: vertical ? thickness : length, height: vertical ? length : thickness, ...style}}
    onPointer={(e, {s, el}) => {
      const r = el.getBoundingClientRect()
      return ev => vertical ? fromT(1 - (ev.clientY - r.top) / r.height, s) : fromT((ev.clientX - r.left) / r.width, s)
    }}>
    {children ?? (({t}) => <DefaultFader t={t} vertical={vertical} length={length} thickness={thickness} theme={c.theme}/>)}
  </Control>
}

// A button that flips a param between its min and max, or steps through `steps`.
export function Switch({name, label, steps, className, style, children}) {
  const {c, s, value, locked, show} = useParam(name)
  const list = steps ?? [s.min, s.max]
  const i = Math.max(0, list.findIndex(v => Math.abs(v - value) < 1e-9))
  const on = value !== s.min
  return <button type="button" className={`${css.ctl} ${css.switch} ${className ?? ''}`} style={style} aria-pressed={list.length === 2 ? on : undefined}
    aria-label={`${label ?? s.label ?? name}: ${show(value)}`} disabled={locked} aria-description={s.description}
    data-tip-value={`${label ?? s.label ?? name} ${show(value)}`} data-tip={s.description}
    onClick={e => { e.stopPropagation(); c.begin(); c.set(name, list[(i + 1) % list.length]); c.end() }}
    onDoubleClick={e => { e.stopPropagation(); c.begin(); c.set(name, s.default); c.end() }}>
    {children ? children({on, value, s}) : <span>{label ?? s.label ?? name}</span>}
  </button>
}

function DefaultKnob({t, size, theme, locked}) {
  const a = (-135 + t * 270) * Math.PI / 180, r = size / 2
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
    <circle cx={r} cy={r} r={r - 3} fill={locked ? ink.INK.PAPER : theme} stroke={ink.INK.O} strokeWidth={2.4}/>
    <line x1={r} y1={r} x2={r + Math.sin(a) * (r - 7)} y2={r - Math.cos(a) * (r - 7)} stroke={ink.INK.O} strokeWidth={3} strokeLinecap="round"/>
  </svg>
}
function DefaultFader({t, vertical, length, thickness, theme}) {
  const p = (vertical ? 1 - t : t) * (length - 14) + 7
  return <svg width={vertical ? thickness : length} height={vertical ? length : thickness} aria-hidden="true">
    {vertical ? <line x1={thickness / 2} y1={6} x2={thickness / 2} y2={length - 6} stroke={ink.INK.O} strokeWidth={3} strokeLinecap="round"/>
      : <line x1={6} y1={thickness / 2} x2={length - 6} y2={thickness / 2} stroke={ink.INK.O} strokeWidth={3} strokeLinecap="round"/>}
    <rect x={vertical ? 3 : p - 6} y={vertical ? p - 6 : 3} width={vertical ? thickness - 6 : 12} height={vertical ? 12 : thickness - 6} rx={3} fill={theme} stroke={ink.INK.O} strokeWidth={2}/>
  </svg>
}

// Artwork helpers. Images come from scene assets; positions are 1x face pixels.
const imgStyle: React.CSSProperties = {position: 'absolute', pointerEvents: 'none', userSelect: 'none', display: 'block'}
function Img({art, name, x, y, w, h, style}) {
  const l = art?.layers?.[name]
  if (!l) return null
  return <img src={l.url} alt="" draggable={false} style={{...imgStyle, left: x ?? 0, top: y ?? 0, width: w, height: h, ...style}}/>
}
// Inside a <Knob>: the lit body stays still and only the pointer turns, so the light doesn't move.
function KnobArt({art, name, t, size, from = -135, to = 135}) {
  const body = art?.layers?.[`knob-${name}-body`], ptr = art?.layers?.[`knob-${name}-pointer`]
  const s = {...imgStyle, left: 0, top: 0, width: size, height: size}
  return <span style={{position: 'relative', display: 'block', width: s.width, height: s.height}}>
    {body && <img src={body.url} alt="" draggable={false} style={s}/>}
    {ptr && <img src={ptr.url} alt="" draggable={false} style={{...s, transform: `rotate(${from + t * (to - from)}deg)`}}/>}
  </span>
}
function SwitchArt({art, name, on, style}) {
  const l = art?.layers?.[`switch-${name}-${on ? 'on' : 'off'}`] ?? art?.layers?.[`switch-${name}-off`]
  return l ? <img src={l.url} alt="" draggable={false} style={{...imgStyle, position: 'relative', ...style}}/> : null
}
function CapArt({art, name, style}) {
  const l = art?.layers?.[`fader-${name}-cap`]
  return l ? <img src={l.url} alt="" draggable={false} style={{...imgStyle, ...style}}/> : null
}

export const kit = {Knob, Fader, Switch, Img, KnobArt, SwitchArt, CapArt, ...hardware, ...ink}

// Faces that don't bring their own: one knob per param.
function Plain({specs, track, plugin}) {
  return <div className={css.plain}>
    <b>{plugin.name ?? plugin.id}</b>
    {specs.map(s => <label key={s.name}><Knob name={s.name} size={40}/><span>{s.label ?? s.name}</span></label>)}
  </div>
}
Plain.size = {width: 520, height: 120}

export default function PluginFace({unit, track, theme = '#0a84ff', code, setCode, onLive = undefined, onToggle = undefined, immediateKeys = false, mode = 'rack', maxScale = 1, className = ''}) {
  const [Face, setFace] = useState(undefined)
  const [art, setArt] = useState(null)
  useEffect(() => {
    let live = true
    // Some browsers defer localhost requests from a blank popup. Resolve
    // the studio's cached images here and free the URLs when the face leaves.
    const assets: string[] = []
    loadFace(unit.plugin).then(async loaded => {
      let a = loaded?.art
      if (!live) return
      if (mode === 'popup' && a?.layers) {
        const layers = {...a.layers}
        await Promise.all(Object.keys(layers).map(async key => {
          const layer = layers[key]
          try {
            const response = await fetch(layer.url, {cache: 'force-cache'})
            if (!response.ok) return
            const image = await response.blob()
            if (!live) return
            const url = URL.createObjectURL(image)
            assets.push(url)
            layers[key] = {...layer, url}
          } catch { /* Fall back to the original URL. */ }
        }))
        a = {...a, layers}
      }
      if (live) { setArt(a); setFace(() => loaded?.view ?? null) }
    })
    return () => {
      live = false
      assets.forEach(url => URL.revokeObjectURL(url))
    }
  }, [unit.plugin, mode])
  const face = Face === undefined ? null : Face ?? Plain
  const design = face?.size ?? {width: 640, height: 200}

  const codeRef = useRef(code)
  codeRef.current = code
  const parsed = useMemo(() => readParams(unit.call, unit.specs), [unit.call, unit.specs])
  const patterned = parsed.patterned
  const [override, setOverride] = useState(null)
  const values = useMemo(() => override ? {...parsed.values, ...override} : parsed.values, [parsed, override])
  const write = useCallback((pairs: Record<string, number | number[]>) => {
    const cur = codeRef.current
    const t = splitTracks(cur).find(x => x.id === track.id)
    if (!t) return false
    const text = cur.slice(t.start, t.end)
    let next = text
    for (const [name, v] of Object.entries(pairs)) next = writeParam(next, name, unit.specs, unit.fn, v, unit.which)
    if (next === text) return false
    const all = cur.slice(0, t.start) + next + cur.slice(t.end)
    // Preserve recorded audio across a parameter-only re-evaluation. Changing
    // a sidechain bus needs a new graph, as does any edit outside the face.
    if (!('bus' in pairs) && (cur === G.songCode || cur === G.faceRevision)) G.faceRevision = all
    else G.faceRevision = null
    codeRef.current = all
    setCode(all)
    onLive?.()
    return true
  }, [track.id, unit.specs, unit.fn, unit.which, setCode, onLive])
  // While a control moves, the running pattern's params change in place (no
  // re-run, so the code never goes stale); the code is written when it stops.
  const pending = useRef(null)
  const liveParams = () => {
    const cur = codeRef.current
    const t = splitTracks(cur).find(x => x.id === track.id)
    const list = G.pluginLive?.[unit.fn]
    if (!t || !list || !unit.call) return null
    const calls = findCalls(cur, unit.fn)
    if (calls.length !== list.length) return null
    const i = calls.findIndex(c => c.at === t.start + unit.call.at)
    return i < 0 ? null : list[i]
  }
  const set = useCallback((name, v) => {
    if (pending.current) {
      const lp = liveParams()
      if (lp) {
        const spec = unit.specs.find(x => x.name === name)
        lp[name] = Number(formatValue(v, spec))
        const processors = unit.plugin.provides?.worklets
        if (unit.fn === 'wire' && name === 'thru') adjustSend(G.webaudio, track.id, lp[name])
        else if (name !== 'bus' && processors?.length === 1) {
          adjustInsert(G.webaudio, track.id, processors[0], unit.which, lp)
        }
        pending.current[name] = v
        setOverride(o => ({...o, [name]: lp[name]}))
        return
      }
    }
    write({[name]: v})
  }, [write, unit]) // eslint-disable-line react-hooks/exhaustive-deps
  const begin = useCallback(() => { beginEdit(codeRef.current); pending.current ??= {} }, [])
  const end = useCallback(() => {
    const p = pending.current
    pending.current = null
    if (p && Object.keys(p).length) write(p)
    setOverride(null)
    endEdit(codeRef.current)
  }, [write])
  const reset = useCallback(name => { const s = unit.specs.find(x => x.name === name); if (s) { begin(); set(name, s.default); end() } }, [unit.specs, set, begin, end])

  const instrument = useMemo(() => {
    if (!unit.call || !unit.plugin.instruments?.includes(unit.fn)) return
    const index = findCalls(code, unit.fn).findIndex(c => c.at === track.start + unit.call.at)
    if (index >= 0) return unit.fn + ':' + index
  }, [code, unit, track.start])
  const meter = useMemo(() => meterFor(track.id, instrument, unit.which), [track.id, instrument, unit.which])
  useEffect(() => { watchHaps(); return unwatchHaps }, [])

  // Only subscribe while this face is on screen.
  const subs = useRef(new Set<(dt: number, seconds: number) => boolean | void>())
  const root = useRef(null)
  const wake = useRef<() => void>(null)
  useLayoutEffect(() => { wake.current?.() }, [code, override, unit.off])
  const interactive = useRef(new Set())
  const frame = useCallback((fn, {audition = false} = {}) => {
    subs.current.add(fn)
    if (audition) interactive.current.add(fn)
    wake.current?.()
    return () => { subs.current.delete(fn); interactive.current.delete(fn) }
  }, [])
  useEffect(() => {
    const doc: Document = root.current.ownerDocument
    const host = doc.defaultView
    // The opener may be minimized while a detached meter is visible.
    const animate = (draw: (now: number) => void) => {
      if (doc === document) return onFrame(draw)
      let id = 0
      const next = (now: number) => { id = host.requestAnimationFrame(next); draw(now) }
      id = host.requestAnimationFrame(next)
      return () => host.cancelAnimationFrame(id)
    }
    const reduced = host.matchMedia('(prefers-reduced-motion: reduce)')
    let unsubscribe: (() => void) | undefined, last = 0, seen = true, settle = 0
    const stop = () => { unsubscribe?.(); unsubscribe = undefined; last = 0 }
    const tick = now => {
      const manual = interactive.current.size > 0
      if (!manual && last && now-last < (reduced.matches ? 150 : 32)) return
      if (meter.playing()) settle = now + 1600
      const dt = Math.min(.1, last ? (now - last) / 1000 : 1 / 60)
      last = now
      let pending = false
      for (const fn of subs.current) {
        try { if (fn(dt, now / 1000) === true) pending = true } catch (e) { console.warn('[128] face frame', e) }
      }
      if (!pending && now >= settle) stop()
    }
    const run = (holdMs = 0) => {
      if (holdMs > 0) settle = Math.max(settle, performance.now() + holdMs)
      if (!seen || doc.hidden) stop()
      else if (!unsubscribe && subs.current.size) unsubscribe = animate(tick)
    }
    wake.current = () => run(interactive.current.size ? 1200 : 0)
    const unlisten = subscribe(() => { if (meter.playing()) run(1600) })
    const unactivity = onTrackActivity(track.id, () => run(2400))
    const io = new host.IntersectionObserver(([e]) => { seen = e.isIntersecting; run() })
    const el = root.current
    const onPointer = () => { if (interactive.current.size) run(2400) }
    if (el) {
      io.observe(el)
      el.addEventListener('pointerdown', onPointer, {passive: true})
    }
    doc.addEventListener('visibilitychange', () => run())
    run(interactive.current.size ? 600 : 0)
    return () => {
      wake.current = null
      stop()
      unlisten()
      unactivity()
      io.disconnect()
      el?.removeEventListener('pointerdown', onPointer)
      doc.removeEventListener('visibilitychange', run as any)
    }
  }, [meter, track.id])

  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const ro = new el.ownerDocument.defaultView.ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const scale = width ? Math.min(maxScale, width / design.width) : 0
  const size = {mode, width: design.width, height: design.height, scale}

  const ctx = useMemo(() => ({specs: unit.specs, values, patterned, set, begin, end, theme, immediateKeys}), [unit.specs, values, patterned, set, begin, end, theme, immediateKeys])
  // Commit a completed gesture (including lists or related controls) as
  // one source edit. Continuous scalar controls use the live path above.
  const commit = (pairs: Record<string, number | number[]>) => {
    beginEdit(codeRef.current)
    write(pairs)
    endEdit(codeRef.current)
  }
  const props = {edit: {begin, set, end, commit}, params: values, patterned, specs: unit.specs, set: (n, v) => { begin(); set(n, v); end() }, reset, meter,
    frame, toggleBypass: onToggle, theme, size, track: {id: track.id, name: track.name}, plugin: unit.plugin, fn: unit.base ?? unit.fn, off: !!unit.off, art, kit}

  const keys = e => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
    e.preventDefault(); e.stopPropagation()
    const next = e.shiftKey ? redoEdit() : undoEdit()
    if (next != null) { codeRef.current = next; setCode(next); onLive?.() }
  }

  return <div ref={root} className={`${css.face} ${className}`} data-mode={mode} data-skeleton={face && scale > 0 ? undefined : ''} onKeyDown={keys}
    style={{width: mode === 'popup' ? 'min(100%, calc((100dvh - 56px) * ' + (design.width / design.height) + '))' : undefined, height: scale ? design.height * scale : undefined, aspectRatio: scale ? undefined : `${design.width} / ${design.height}`, '--theme': theme}}>
    {face && scale > 0 && <Ctx.Provider value={ctx}>
      <div className={css.stage} style={{width: design.width, height: design.height, transform: `scale(${scale})`}}>
        {React.createElement(face, props)}
      </div>
    </Ctx.Provider>}
  </div>
}
