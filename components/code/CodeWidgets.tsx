'use client'
// Strudel's inline widgets: slider() becomes a fader at the end of its line;
// ._pianoroll(), ._punchcard(), ._scope() and ._spectrum() draw under the code.
import {useEffect, useMemo, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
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
    let raf = 0, visible = true, last = -1, rows = null
    const io = new IntersectionObserver(([x]) => { visible = x.isIntersecting })
    io.observe(el)
    let data = new Float32Array(2048), bytes = new Uint8Array(1024)
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const s = engine.getState()
      const pos = engine.position()
      if (!visible || (!s.playing && pos === last && type !== 'scope')) return
      last = pos
      const cw = el.clientWidth, ch = el.clientHeight, d = devicePixelRatio
      if (!cw) return
      if (el.width !== Math.round(cw * d)) { el.width = Math.round(cw * d); el.height = Math.round(ch * d) }
      const g = el.getContext('2d')
      g.setTransform(d, 0, 0, d, 0, 0)
      g.clearRect(0, 0, cw, ch)
      const color = getComputedStyle(el).getPropertyValue('--c').trim() || getComputedStyle(el).getPropertyValue('--accent').trim() || '#0a84ff'
      g.fillStyle = g.strokeStyle = color
      if (type === 'scope' || type === 'spectrum') {
        const i = track ? engine.trackIds().indexOf(track) : -1
        const a = s.playing ? (i >= 0 ? engine.trackAnalyser(i) : engine.masterAnalyser()) : null
        if (type === 'scope') {
          if (a && data.length !== a.fftSize) data = new Float32Array(a.fftSize)
          if (a) a.getFloatTimeDomainData(data); else data.fill(0)
          const n = data.length
          g.lineWidth = 1.25; g.beginPath()
          for (let x = 0; x <= cw; x++) g.lineTo(x, ch / 2 - Math.tanh(data[Math.floor(x / cw * (n - 1))] * 2.5) * ch * .44)
          g.stroke()
        } else if (a) {
          const n = a.frequencyBinCount
          if (bytes.length !== n) bytes = new Uint8Array(n)
          a.getByteFrequencyData(bytes)
          const bars = Math.floor(cw / 4)
          for (let b = 0; b < bars; b++) {
            const k = Math.min(n - 1, Math.floor(Math.pow(n, b / bars)))
            const v = bytes[k] / 255
            g.globalAlpha = .35 + v * .65
            g.fillRect(b * 4, ch - v * ch, 3, v * ch)
          }
          g.globalAlpha = 1
        }
        return
      }
      const pattern = G.widgets?.patterns.get(w.id)?.pattern
      if (!pattern) return
      const cycles = Number(opts.cycles) || 4, ph = opts.playhead ?? .5
      const from = pos - cycles * ph, to = from + cycles
      let haps = []
      try { haps = pattern.queryArc(from, to).filter(h => h.whole && h.hasOnset()) } catch {}
      const fold = type === 'punchcard' || opts.fold
      rows ??= new Map()
      for (const h of haps) { h.p = pitch(h.value); if (!rows.has(h.p)) rows.set(h.p, 0) }
      const keys = [...rows.keys()].sort((a, b) => (typeof a === 'number' && typeof b === 'number') ? a - b : String(a).localeCompare(String(b)))
      const nums = keys.filter(k => typeof k === 'number')
      const lo = Math.min(...nums), hi = Math.max(...nums)
      const span = fold || !nums.length ? keys.length : hi - lo + 1
      const rowOf = p => fold || typeof p !== 'number' ? keys.indexOf(p) : p - lo
      const rh = Math.max(2, Math.min(10, (ch - 4) / Math.max(1, span)))
      g.globalAlpha = .12
      for (let c = Math.ceil(from); c <= to; c++) g.fillRect(Math.round((c - from) / cycles * cw), 0, 1, ch)
      for (const h of haps) {
        const x = (h.whole.begin - from) / cycles * cw, ww = Math.max(2, (h.whole.end - h.whole.begin) / cycles * cw - 1)
        const y = ch - 2 - (rowOf(h.p) + 1) * ((ch - 4) / Math.max(1, span))
        const on = pos >= h.whole.begin && pos < h.whole.end
        g.globalAlpha = on ? 1 : .4
        g.fillRect(x, y, ww, rh - 1)
        if (type === 'punchcard' && !on) { g.globalAlpha = .9; g.strokeRect(x + .5, y + .5, ww - 1, rh - 2) }
      }
      g.globalAlpha = 1
      g.fillRect(Math.round(ph * cw), 0, 1, ch)
    }
    draw()
    return () => { cancelAnimationFrame(raf); io.disconnect() }
  }, [w.id, type, track]) // eslint-disable-line react-hooks/exhaustive-deps
  return <figure className="codeWidget">
    <figcaption>line {line} · {type}</figcaption>
    <canvas ref={canvas} style={{height}} aria-label={`${type} of the pattern on line ${line}`}/>
  </figure>
}

function pitch(v) {
  if (v == null || typeof v !== 'object') return typeof v === 'number' ? v : String(v)
  const n = v.note ?? v.n
  if (typeof n === 'number') return n
  if (typeof n === 'string') {
    try { return G.strudel?.noteToMidi?.(n) ?? n } catch { return n }
  }
  if (v.freq) return Math.round(69 + 12 * Math.log2(v.freq / 440))
  return String(v.s ?? '?')
}
