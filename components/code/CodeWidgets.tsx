'use client'
// Strudel's inline widgets: slider() becomes a fader at the end of its line;
// ._pianoroll(), ._punchcard(), ._scope() and ._spectrum() draw under the code.
import {useEffect, useMemo, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {onFrame} from '../../lib/audio/frame'
import {paintView} from '../../lib/audio/draw'
import {lineAt} from '../../lib/editor/codeGeom'

import {runtime as G} from '../../lib/audio/hot'
const SLIDER = /\bslider\(\s*(-?\d*\.?\d+)\s*(?:,\s*(-?\d*\.?\d+)\s*)?(?:,\s*(-?\d*\.?\d+)\s*)?(?:,\s*(-?\d*\.?\d+)\s*)?\)/g

// Dragging writes the number back into the code. The sound follows at once
// through the slider's ref (engine sliderWithID); the code re-runs on release.
export function InlineSliders({entry, value, base, onChange, onLive}) {
  const valueRef = useRef(value)
  valueRef.current = value
  const frozen = useRef(null)
  const m = entry.m, lines = entry.lines
  const found = useMemo(() => [...value.matchAll(SLIDER)].map(x => {
    const at = x.index + x[0].indexOf(x[1])
    const min = Number(x[2] ?? 0), max = Number(x[3] ?? 1)
    return {at, value: Number(x[1]), min, max, step: x[4] != null ? Number(x[4]) : (max - min) / 100}
  }), [value])
  if (!found.length || !m?.ch || !lines) return null
  const perLine = new Map()
  const placed = found.map((s, i) => {
    const line = lineAt(lines, s.at)
    const n = perLine.get(line) ?? 0
    perLine.set(line, n + 1)
    const end = (lines[line + 1] ?? value.length + 1) - 1
    const col = Math.ceil((end - lines[line] + 2) / 4) * 4
    const pos = frozen.current?.[i] ?? {top: m.top + line * m.lh, left: m.left + col * m.ch + n * 112}
    return {...s, i, pos}
  })
  const set = (s, v) => {
    ;(G.sliders ??= {})['slider_' + (base + s.at)] = v
    const text = String(Math.round(v * 1000) / 1000)
    const cur = valueRef.current
    const num = cur.slice(s.at).match(/^-?\d*\.?\d+/)
    if (num) onChange(cur.slice(0, s.at) + text + cur.slice(s.at + num[0].length))
  }
  const release = () => { frozen.current = null; onLive?.() }
  return placed.map(s => <input key={s.i} type="range" className="inlineSlider" style={{top: s.pos.top, left: s.pos.left, height: m.lh}}
    min={s.min} max={s.max} step={s.step || 'any'} value={s.value} aria-label={`Slider ${s.i + 1}, ${s.value}`}
    onPointerDown={e => { e.stopPropagation(); frozen.current = placed.map(p => p.pos) }}
    onChange={e => set(s, Number(e.target.value))} onPointerUp={release} onPointerCancel={release} onKeyUp={() => onLive?.()}/>)
}

// Widgets the last evaluation found inside this editor's slice of the song.
export function useBlockWidgets(base, length, live) {
  const [list, setList] = useState([])
  useEffect(() => {
    const read = () => {
      if (!live) return
      const all = G.widgets?.list ?? []
      const mine = all.filter(w => w.to > base && w.to <= base + length)
      setList(prev => prev.length === mine.length && prev.every((w, i) => w.id === mine[i].id && w.to === mine[i].to) ? prev : mine)
    }
    read()
    return engine.subscribe(type => { if (type === 'load') read() })
  }, [base, length, live])
  return list
}

export function BlockWidgets({widgets, value, base, track, firstLine = 1}) {
  if (!widgets.length) return null
  return <div className="codeWidgets">
    {widgets.map(w => <CodeWidget key={w.id} w={w} line={firstLine - 1 + value.slice(0, w.to - base).split('\n').length} track={track}/>)}
  </div>
}

function CodeWidget({w, line, track}) {
  const canvas = useRef(null)
  const type = w.type.replace(/^_/, '')
  const opts = G.widgets?.patterns.get(w.id)?.opts ?? {}
  const height = Math.max(30, Math.min(240, Number(opts.height) || (type === 'scope' || type === 'spectrum' ? 64 : 88)))
  useEffect(() => {
    const el = canvas.current
    let visible = true, last = -1, previous
    const io = new IntersectionObserver(([x]) => { visible = x.isIntersecting })
    io.observe(el)
    const off = onFrame(() => {
      const view = G.widgets?.patterns.get(w.id)
      if (!visible || !view || !el.clientWidth) return
      const pos = engine.position(), playing = engine.getState().playing
      const width = Math.round(el.clientWidth * devicePixelRatio), height = Math.round(el.clientHeight * devicePixelRatio)
      if (el.width !== width || el.height !== height) { el.width = width; el.height = height }
      else if (!playing && pos === last && view === previous) return
      last = pos
      previous = view
      const index = track ? engine.trackIds().indexOf(track) : -1
      paintView(view, el, pos, playing ? (index >= 0 ? engine.trackAnalyser(index) : engine.masterAnalyser()) : null)
    })
    return () => { off(); io.disconnect() }
  }, [w.id, type, track])
  return <figure className="codeWidget">
    <figcaption>line {line} · {type}</figcaption>
    <canvas ref={canvas} style={{height}} aria-label={`${type} of the pattern on line ${line}`}/>
  </figure>
}

export function SongVisuals() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const visuals = G.visuals
  useEffect(() => {
    if (visuals) return onFrame(() => {
      if (canvas.current?.clientWidth) visuals.paint(canvas.current)
    })
  }, [visuals])
  return visuals ? <canvas aria-label="Strudel visuals" ref={canvas} width={960} height={visuals.compact ? 240 : 540}
    style={{display: 'block', width: '100%', background: '#13151b', borderRadius: 8}}/> : null
}
