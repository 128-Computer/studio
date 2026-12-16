'use client'
import {memo, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'
import {callAt, tokenize, nudgeNumber, transposeNote} from '../../lib/song/tokenize'
import {registerEditor, resetEditor} from '../../lib/editor/highlight'
import {lineStarts, lineAt, pointAt, offsetAt, selectionBoxes} from '../../lib/editor/codeGeom'
import {completionsAt, dropSound, loadReference, methodHelp} from '../../lib/editor/codeAssist'
import {isSoundDrag, readSoundDrag} from '../../lib/extensions/sounds'
import {playTrack, playSelection, stopAll, usePlayBlock} from '../../lib/audio/playBlock'
import * as engine from '../../lib/audio/engine'
import {InlineSliders, BlockWidgets, useBlockWidgets} from './CodeWidgets'
import {useShowWidgets} from '../../lib/storage/widgetPref'

// A transparent textarea over a highlighted <pre>. `base` is where this text
// starts in the evaluated song, so live hap locations can be mapped into it.
// `track` and `song` ({sections, bars}) let it play its track or a selection.
export type EditorSlice = {
  base: number
  length: number
  getRoot: () => HTMLElement | null
  getLayer: () => HTMLElement | null
  getArea: () => HTMLTextAreaElement | null
  getEntry: () => any
}

type EditorProps = {
  value: string, onChange(value: string): void, onRun?: () => void, onLive?: () => void
  base?: number, live?: boolean, gutter?: boolean, firstLine?: number, label: string
  onFocus?: React.FocusEventHandler<HTMLTextAreaElement>, className?: string, track?: string
  flash?: {id: number, lines: number[]}, song?: Pick<import('../../lib/contracts').Song, 'bars' | 'sections'>
  globalSel?: {start: number, end: number} | null
  onSelectAllSong?: () => void
  onRegisterSlice?: (slice: EditorSlice | null) => void
}

const Editor = memo(function Editor({value, onChange, onRun, onLive, base = 0, live = false, gutter = true, firstLine = 1, label, onFocus, className = '', flash, track, song, globalSel = null, onSelectAllSong, onRegisterSlice}: EditorProps) {
  const root = useRef(null)
  const pre = useRef(null)
  const area = useRef(null)
  const layer = useRef(null)
  const hl = useRef(null)
  const meas = useRef(null)
  const entry = useRef({el: null, pre: null, base, length: value.length, text: value, lines: null, m: null, index: null, live: (): boolean => false})
  const [geom, setGeom] = useState(0)
  const [sel, setSel] = useState({a: 0, b: 0})
  const [focused, setFocused] = useState(false)
  const [ready, setReady] = useState(false)
  const help = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!focused) return
    loadReference().then(() => {
      setReady(true)
      setComp(current => {
        if (current?.kind !== 'fn' || !area.current) return current
        const next = completionsAt(area.current.value, area.current.selectionStart)
        return next ? {...next, active: 0} : current
      })
    })
  }, [focused])
  const [comp, setComp] = useState(null)
  const [dropAt, setDropAt] = useState(null)
  const playing = usePlayBlock()
  const widgets = useBlockWidgets(base, value.length, live)
  const showWidgets = useShowWidgets()
  const html = useMemo(() => tokenize(value) + '\n', [value])
  const lines = useMemo(() => {
    const n = value.split('\n').length
    let s = ''
    for (let i = 0; i < n; i++) s += (firstLine + i) + '\n'
    return s
  }, [value, firstLine])

  useLayoutEffect(() => {
    Object.assign(entry.current, {pre: pre.current, hl: hl.current, base, length: value.length, text: value, lines: lineStarts(value), index: null})
    resetEditor(entry.current)
  }, [html, base, value])

  // Character width and line height, again when the font loads or changes.
  useLayoutEffect(() => {
    const update = () => {
      const r = meas.current.getBoundingClientRect()
      if (!r.width) return
      const cs = getComputedStyle(pre.current)
      entry.current.m = {ch: r.width / 64, lh: r.height, top: parseFloat(cs.paddingTop), left: parseFloat(cs.paddingLeft)}
      resetEditor(entry.current)
      setGeom(g => g + 1)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(meas.current)
    return () => ro.disconnect()
  }, [])

  const liveRef = useRef(live)
  liveRef.current = live
  useEffect(() => {
    entry.current.live = () => liveRef.current
    entry.current.el = root.current
    return registerEditor(entry.current)
  }, [])

  useEffect(() => {
    if (!onRegisterSlice) return
    const slice: EditorSlice = {
      base,
      length: value.length,
      getRoot: () => root.current,
      getLayer: () => layer.current,
      getArea: () => area.current,
      getEntry: () => entry.current,
    }
    onRegisterSlice(slice)
    return () => onRegisterSlice(null)
  }, [onRegisterSlice, base, value.length])

  // Drag a number sideways or a note up and down to change it in place.
  // A click without movement just places the caret there.
  const valueRef = useRef(value)
  valueRef.current = value
  function pointerDown(e) {
    const tok = e.target.closest?.('.scrub')
    if (!tok || e.button !== 0) return
    e.preventDefault()
    // The highlighted span is replaced on every edit. Keep the pointer
    // on the stable editor even when a touch leaves the original token.
    const el0 = e.currentTarget
    el0.setPointerCapture(e.pointerId)
    const offset = Number(tok.dataset.o)
    const original = tok.textContent
    const isNote = tok.classList.contains('t-note')
    const x0 = e.clientX, y0 = e.clientY
    let text = original, moved = false
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return
      const dx = ev.clientX - x0, dy = ev.clientY - y0
      if (!moved && Math.hypot(dx, dy) < 3) return
      if (!moved) { moved = true; el0.classList.add('dragging') }
      const next = isNote ? transposeNote(original, -Math.round(dy / 9)) : nudgeNumber(original, Math.round((dx - dy) / 4))
      if (next === text) return
      const v = valueRef.current
      const updated = v.slice(0, offset) + next + v.slice(offset + text.length)
      text = next
      onChange(updated)
      onLive?.()
    }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      removeEventListener('pointercancel', up)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      el0.classList.remove('dragging')
      if (!moved && ev.type === 'pointerup') {
        const el = area.current
        el.focus()
        el.selectionStart = el.selectionEnd = offset + Math.round(original.length / 2)
      }
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
  }

  const songOpts = {sections: song?.sections, bars: song?.bars}
  const selected = value.slice(sel.a, sel.b)
  function playSel(a = sel.a, b = sel.b) {
    const code = value.slice(a, b)
    if (code.trim()) playSelection(code, {at: base + a, track, ...songOpts})
  }

  function accept(item) {
    const c = comp
    setComp(null)
    if (!c || !item) return
    const next = value.slice(0, c.from) + item.insert + value.slice(c.to)
    const caret = c.from + (item.caret ?? item.insert.length)
    setSel({a: caret, b: caret})
    onChange(next)
    requestAnimationFrame(() => {
      const el = area.current
      if (!el) return
      el.selectionStart = el.selectionEnd = caret
      // A plugin's defaults can extend beyond the horizontally scrolling editor.
      const body = layer.current.parentElement
      const point = pointAt(entry.current, caret)
      if (point) body.scrollLeft = Math.max(body.scrollLeft, point.x - body.clientWidth + 40)
    })
  }

  function keyDown(e) {
    const mod = e.metaKey || e.ctrlKey
    if (comp) {
      const n = comp.items.length
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setComp({...comp, active: (comp.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n}); return }
      if ((e.key === 'Enter' && !mod && !e.altKey) || e.key === 'Tab') { e.preventDefault(); accept(comp.items[comp.active]); return }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setComp(null); return }
      if (e.key === ' ' && e.altKey) { e.preventDefault(); audition(comp.items[comp.active]); return }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || mod) setComp(null)
    }
    if (e.key === 'F1' && help.current) {
      e.preventDefault()
      help.current.open = !help.current.open
      if (help.current.open) help.current.scrollIntoView({block: 'nearest'})
      return
    }
    // Leave text entry so the next Space controls the transport.
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      e.stopPropagation()
      e.currentTarget.blur()
      return
    }
    if (mod && e.shiftKey && e.key === 'Enter') { e.preventDefault(); if (track) playTrack(track, songOpts); return }
    if (e.altKey && !mod && e.key === 'Enter') {
      e.preventDefault()
      const el = e.currentTarget
      if (el.selectionEnd > el.selectionStart) playSel(el.selectionStart, el.selectionEnd)
      else if (track) playTrack(track, songOpts)
      return
    }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a' && onSelectAllSong) {
      const el = e.currentTarget
      if (el.selectionStart === 0 && el.selectionEnd === value.length) {
        e.preventDefault()
        onSelectAllSong()
        return
      }
    }
    if (mod && e.key === 'Enter') { e.preventDefault(); onRun?.(); return }
    if (e.key === 'Tab' && !e.metaKey) {
      e.preventDefault()
      const el = e.currentTarget, {selectionStart: a, selectionEnd: b} = el
      const next = value.slice(0, a) + '  ' + value.slice(b)
      onChange(next)
      requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a + 2 })
    }
  }

  function changed(e) {
    const next = e.target.value, caret = e.target.selectionStart
    onChange(next)
    const c = e.target.selectionEnd === caret && next.length > value.length ? completionsAt(next, caret) : null
    setComp(c ? {...c, active: 0} : null)
  }

  function trackSel(e) {
    const {selectionStart: a, selectionEnd: b} = e.target
    setSel(s => s.a === a && s.b === b ? s : {a, b})
    if (comp && (b < comp.from || b > comp.to + 1)) setComp(null)
  }

  const blurTimer = useRef(0)
  function focus(e) { clearTimeout(blurTimer.current); setFocused(true); onFocus?.(e) }
  function blur(e) {
    if (e.relatedTarget === area.current || help.current?.contains(e.relatedTarget)) return
    blurTimer.current = window.setTimeout(() => { setFocused(false); setComp(null) }, 200)
  }

  // A sound dragged from the sound browser lands at the drop point.
  function layerPoint(e) {
    const r = layer.current.getBoundingClientRect()
    return offsetAt(entry.current, e.clientX - r.left, e.clientY - r.top)
  }
  function dragOver(e) {
    if (!isSoundDrag(e.dataTransfer)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    const at = layerPoint(e)
    if (at !== dropAt) setDropAt(at)
  }
  function drop(e) {
    if (!isSoundDrag(e.dataTransfer)) return
    e.preventDefault()
    e.stopPropagation()
    setDropAt(null)
    const sound = readSoundDrag(e.dataTransfer)
    if (!sound?.name) return
    const r = dropSound(value, layerPoint(e), sound)
    if (!r) return toast('Drop a sound inside s("…") or on an empty line')
    onChange(r.text)
    onLive?.()
    requestAnimationFrame(() => { const el = area.current; if (el) { el.focus(); el.selectionStart = el.selectionEnd = r.caret } })
  }

  const m = entry.current.m
  const caretLine = entry.current.lines && m ? lineAt(entry.current.lines, Math.min(sel.b, value.length)) : -1
  const call = useMemo(() => focused && sel.a === sel.b && !comp ? callAt(value, sel.b) : '', [focused, sel, comp, value])
  const doc = ready && methodHelp(call)
  const pv = playing.preview
  const previewHere = pv && pv.at >= base && pv.end <= base + value.length
  const selPoint = !globalSel && focused && selected.trim() && !comp ? asidePoint(entry.current, sel.a, sel.b) : null
  const stopPoint = previewHere ? asidePoint(entry.current, pv.at - base, pv.end - base) : null
  const dropPoint = dropAt != null ? pointAt(entry.current, dropAt) : null
  const globalBoxes = useMemo(() => {
    if (!globalSel || globalSel.end <= base || globalSel.start >= base + value.length) return []
    return selectionBoxes(entry.current, Math.max(0, globalSel.start - base), Math.min(value.length, globalSel.end - base))
  }, [globalSel, base, value, geom])

  return <div ref={root} className={'editor ' + (gutter ? '' : 'noGutter ') + className} onPointerDown={pointerDown}
    onDragOverCapture={dragOver} onDragLeave={e => { if (!root.current.contains(e.relatedTarget)) setDropAt(null) }} onDropCapture={drop}>
    {gutter && <div className="gutter" aria-hidden="true">{lines}</div>}
    <div className="body"><div className="layer" ref={layer}>
      <span className="measure" ref={meas} aria-hidden="true">{'0'.repeat(64)}</span>
      {focused && sel.a === sel.b && m && caretLine >= 0 && <div className="curLine" aria-hidden="true" style={{top: m.top + caretLine * m.lh, height: m.lh}}/>}
      <div className="hlLayer" ref={hl} aria-hidden="true"/>
      {globalBoxes.length > 0 && <div className="globalSelLayer" aria-hidden="true">
        {globalBoxes.map((b, i) => <i key={i} className="globalSelBox" style={{left: b.x, top: b.y, width: b.w, height: b.h}}/>)}
      </div>}
      {flash && <div className="editFlash" key={flash.id} aria-hidden="true">
        {flash.lines.map(l => l - firstLine + 1).filter(i => i >= 0 && i < lines.split('\n').length - 1).map(i => <i key={i} style={{top: 10 + i * 20}}/>)}
      </div>}
      <pre ref={pre} aria-hidden="true" dangerouslySetInnerHTML={{__html: html}}/>
      <textarea ref={area} value={value} spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off"
        aria-label={label} aria-autocomplete="list" aria-expanded={!!comp} onFocus={focus} onBlur={blur} onKeyDown={keyDown} onChange={changed} onSelect={trackSel}/>
      {showWidgets && <InlineSliders entry={entry.current} value={value} base={base} onChange={onChange} onLive={onLive}/>}
      {dropPoint && <i className="dropCaret" aria-hidden="true" style={{left: dropPoint.x - 1, top: dropPoint.y, height: m.lh}}/>}
      {stopPoint ? <button type="button" className="selPlay on" style={{left: stopPoint.x, top: stopPoint.y}}
        onPointerDown={e => { e.preventDefault(); e.stopPropagation() }} onClick={() => stopAll()} aria-label="Stop playing the selection">
        <i className="sq" aria-hidden="true"/>Stop<kbd>esc</kbd></button>
        : selPoint && <button type="button" className="selPlay" style={{left: selPoint.x, top: selPoint.y}}
          onPointerDown={e => { e.preventDefault(); e.stopPropagation() }} onClick={() => playSel()} aria-label="Play selection">
          <i className="tri" aria-hidden="true"/><span className="touchOnly">Play</span><kbd>⌥↵</kbd></button>}
    </div></div>
    {doc && <details className="callHelp" aria-label={doc.name + " help"} key={doc.name} ref={help} onBlur={blur}
      onFocus={() => clearTimeout(blurTimer.current)} onKeyDown={e => {
        if (e.key === 'Escape') { e.stopPropagation(); help.current.open = false; area.current.focus() }
      }}>
      <summary title="Show method help (F1)" onPointerDown={e => e.preventDefault()}>
        <code>{doc.name}()</code>
        <span>{doc.description.split(/(?<=\.)\s/)[0]}</span>
        {doc.role && <small>{doc.role}</small>}
        {doc.liveOnly && <small>Live only</small>}
      </summary>
      <div>
        <p>{doc.description}</p>
        {doc.example && <code>{doc.example}</code>}
        {doc.params.length > 0 && <ul>{doc.params.map((param, i) => <li key={i}>{param}</li>)}</ul>}
      </div>
    </details>}
    {showWidgets && <BlockWidgets widgets={widgets} value={value} base={base} track={track} firstLine={firstLine}/>}
    {comp && m && <Completions comp={comp} at={pointAt(entry.current, comp.from)} layer={layer.current} lh={m.lh}
      onPick={accept} onHover={i => setComp(c => c && {...c, active: i})}/>}
  </div>
})

export default Editor

// The play-selection chip sits clear of the code: right of the longest line on
// that row, or on touch screens just under the selection where a thumb can reach.
function asidePoint(e, a, b) {
  const end = pointAt(e, b)
  if (!end) return null
  if (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) {
    const start = pointAt(e, a)
    return {x: start.x, y: end.y + e.m.lh + 2}
  }
  let cols = 0
  for (let i = 0; i < e.lines.length; i++) cols = Math.max(cols, (e.lines[i + 1] ?? e.text.length + 1) - 1 - e.lines[i])
  return {x: e.m.left + (cols + 3) * e.m.ch, y: end.y}
}

async function audition(item) {
  const r = item?.row
  if (!r?.key) return
  try {
    if (r.pack && !engine.internals().webaudio?.soundMap.get()[r.key.toLowerCase()]) await window.pack(r.pack)
    await engine.audition(r.pitched ? {s: r.key, note: r.group === 'synth' ? 'c3' : 'c4', duration: .6} : {s: r.key, duration: 1})
  } catch (e) { console.warn('[128] Could not play', r.key, e) }
}

function Completions({comp, at, layer, lh, onPick, onHover}) {
  if (!at || !layer) return null
  const r = layer.getBoundingClientRect()
  const left = Math.min(innerWidth - 268, Math.max(8, r.left + at.x - 8))
  const below = r.top + at.y + lh + 2
  const style = below + 320 > innerHeight && below > innerHeight / 2 ? {left, bottom: innerHeight - (r.top + at.y) + 2} : {left, top: below}
  return <div className="completions" role="listbox" aria-label="Completions" style={style} onPointerDown={e => e.preventDefault()}>
    {comp.items.map((it, i) => <div key={it.label} role="option" aria-selected={i === comp.active} className={i === comp.active ? 'on' : ''}
      onPointerEnter={() => onHover(i)} onClick={() => onPick(it)}>
      <span className="label">{it.label}</span>
      {it.detail && <small>{it.detail}</small>}
      {it.row && <button type="button" className="listen" aria-label={'Listen to ' + it.label} tabIndex={-1}
        onClick={e => { e.stopPropagation(); audition(it) }}><i className="tri" aria-hidden="true"/></button>}
    </div>)}
    {comp.items[comp.active]?.help && <div className="methodHelp">{comp.items[comp.active].help}</div>}
    <footer>{comp.kind === 'fn' ? '⇥ insert' : '⇥ insert · ⌥Space listen'} · esc</footer>
  </div>
}
