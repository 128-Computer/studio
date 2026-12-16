'use client'
import {referenceItems} from '../../lib/reference'
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {SongVisuals} from './CodeWidgets'
import Editor, {type EditorSlice} from './Editor'
import {offsetAt} from '../../lib/editor/codeGeom'
import Icon, {trackGlyph} from '../Icon'
import {HUE} from '../../lib/colors'
import {InlineEdit, contextMenu} from '../ui'
import {trackMenu} from '../studio/trackMenu'
import {PluginChips} from '../plugins/Rack'
import TerminalPanel from './TerminalPanel'
import SongProgress from './SongProgress'
import {Button} from '../ui'
import {playTrack, usePlayBlock} from '../../lib/audio/playBlock'
import {isSoundDrag} from '../../lib/extensions/sounds'
import {ToggleButton} from '../ui'
import {useShowWidgets, setShowWidgets, hasWidgets} from '../../lib/storage/widgetPref'

import {lineOf} from '../../lib/song/parse'

// One card per track. Each card edits its own slice of the song source, so the
// file stays the single source of truth.
// The terminal is a panel at the bottom (⌘4); Studio keeps whether it's open.
export default function CodeView({code, setCode, tracks, live, eng, selected, onSelect, onRun, onLive, flash, terminal, onTerminal, terminalFocus, api, actions}) {
  const [renaming, setRenaming] = useState(null)
  const [globalSel, setGlobalSel] = useState<{start: number, end: number} | null>(null)
  const cards = useRef(new Map())
  const viewRef = useRef<HTMLDivElement>(null)
  const proxyRef = useRef<HTMLTextAreaElement>(null)
  const slicesRef = useRef<Map<string, EditorSlice>>(new Map())
  const registrarsRef = useRef<Map<string, (slice: EditorSlice | null) => void>>(new Map())
  const codeRef = useRef(code)
  codeRef.current = code
  const globalSelRef = useRef(globalSel)
  globalSelRef.current = globalSel

  const preambleEnd = tracks[0]?.start ?? code.length
  const preamble = code.slice(0, preambleEnd).replace(/\s+$/, '')

  useEffect(() => {
    if (selected) cards.current.get(selected)?.scrollIntoView({block: 'nearest', behavior: 'smooth'})
  }, [selected])

  const registerSlice = useCallback((key: string) => {
    let fn = registrarsRef.current.get(key)
    if (!fn) {
      fn = (slice: EditorSlice | null) => {
        if (slice) slicesRef.current.set(key, slice)
        else slicesRef.current.delete(key)
      }
      registrarsRef.current.set(key, fn)
    }
    return fn
  }, [])

  const focusProxyRange = useCallback((start: number, end: number) => {
    const proxy = proxyRef.current
    if (!proxy) return
    if (proxy.value !== codeRef.current) proxy.value = codeRef.current
    proxy.focus({preventScroll: true})
    proxy.selectionStart = start
    proxy.selectionEnd = end
  }, [])

  const selectRange = useCallback((start: number, end: number, focusProxy = true) => {
    const len = codeRef.current.length
    const a = Math.max(0, Math.min(len, Math.min(start, end)))
    const b = Math.max(0, Math.min(len, Math.max(start, end)))
    if (b <= a) {
      setGlobalSel(null)
      return
    }
    if (document.activeElement instanceof HTMLTextAreaElement && document.activeElement !== proxyRef.current) {
      document.activeElement.blur()
    }
    setGlobalSel({start: a, end: b})
    if (focusProxy) requestAnimationFrame(() => focusProxyRange(a, b))
  }, [focusProxyRange])

  const selectAllSong = useCallback(() => {
    selectRange(0, codeRef.current.length, true)
  }, [selectRange])

  useLayoutEffect(() => {
    const proxy = proxyRef.current
    if (!globalSel || !proxy || document.activeElement !== proxy) return
    const len = code.length
    const a = Math.min(globalSel.start, len)
    const b = Math.min(globalSel.end, len)
    proxy.selectionStart = a
    proxy.selectionEnd = b
  }, [globalSel, code])

  // Cmd+A / Ctrl+A outside an individual card textarea selects the entire song.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() !== 'a') return
      const target = e.target instanceof HTMLElement ? e.target : null
      if (target?.closest('[role="dialog"], [role="menu"], .console, .sidebar, .inlineEdit, input, select')) return
      if (target?.closest('.editor textarea')) return
      e.preventDefault()
      selectAllSong()
    }
    addEventListener('keydown', onKeyDown)
    return () => removeEventListener('keydown', onKeyDown)
  }, [selectAllSong])

  const pointToOffset = useCallback((clientX: number, clientY: number, preferred?: EditorSlice | null) => {
    if (preferred) {
      const layer = preferred.getLayer()
      if (layer) {
        const r = layer.getBoundingClientRect()
        return preferred.base + offsetAt(preferred.getEntry(), clientX - r.left, clientY - r.top)
      }
    }
    const sorted = [...slicesRef.current.values()]
      .map(s => ({s, r: s.getRoot()?.getBoundingClientRect()}))
      .filter((x): x is {s: EditorSlice, r: DOMRect} => !!x.r)
      .sort((a, b) => a.s.base - b.s.base)
    if (!sorted.length) return 0
    let prev: {s: EditorSlice, r: DOMRect} | null = null
    for (const item of sorted) {
      if (clientY < item.r.top) {
        if (!prev) return 0
        const mid = (prev.r.bottom + item.r.top) / 2
        return clientY < mid ? prev.s.base + prev.s.length : item.s.base
      }
      if (clientY <= item.r.bottom) {
        const layer = item.s.getLayer()
        if (!layer) return item.s.base
        const lr = layer.getBoundingClientRect()
        return item.s.base + offsetAt(item.s.getEntry(), clientX - lr.left, clientY - lr.top)
      }
      prev = item
    }
    return codeRef.current.length
  }, [])

  function onViewPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    const target = e.target instanceof HTMLElement ? e.target : null
    if (!target) return
    if (target.closest('button, a, input, select, summary, .scrub, .inlineSlider, .completions, .callHelp, .console, .terminalBar, .codeSelPill, [data-rack-trigger], [role="slider"]')) return

    let startSlice: EditorSlice | null = null
    for (const s of slicesRef.current.values()) {
      if (s.getRoot()?.contains(target)) { startSlice = s; break }
    }
    const anchor = pointToOffset(e.clientX, e.clientY, startSlice)
    const x0 = e.clientX, y0 = e.clientY
    let crossDragging = false
    let lastRange: {start: number, end: number} | null = null
    let lastClientX = x0, lastClientY = y0
    let scrollRaf = 0

    const updateDrag = (cx: number, cy: number) => {
      const focus = pointToOffset(cx, cy)
      const a = Math.min(anchor, focus)
      const b = Math.max(anchor, focus)
      lastRange = b > a ? {start: a, end: b} : null
      setGlobalSel(lastRange)
    }

    const tickScroll = () => {
      const view = viewRef.current
      if (!crossDragging || !view) { scrollRaf = 0; return }
      const vr = view.getBoundingClientRect()
      let dy = 0
      if (lastClientY < vr.top + 36) dy = -Math.max(4, Math.round((vr.top + 36 - lastClientY) / 3))
      else if (lastClientY > vr.bottom - 36) dy = Math.max(4, Math.round((lastClientY - (vr.bottom - 36)) / 3))
      if (dy !== 0) {
        view.scrollTop += dy
        updateDrag(lastClientX, lastClientY)
        scrollRaf = requestAnimationFrame(tickScroll)
      } else {
        scrollRaf = 0
      }
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      lastClientX = ev.clientX
      lastClientY = ev.clientY
      if (!crossDragging) {
        if (startSlice) {
          const r = startSlice.getRoot()?.getBoundingClientRect()
          if (!r || (ev.clientY >= r.top - 4 && ev.clientY <= r.bottom + 4)) return
        } else if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) {
          return
        }
        crossDragging = true
        viewRef.current?.classList.add('crossSelecting')
        startSlice?.getArea()?.blur()
        window.getSelection()?.removeAllRanges()
      }
      ev.preventDefault()
      updateDrag(ev.clientX, ev.clientY)
      if (!scrollRaf) scrollRaf = requestAnimationFrame(tickScroll)
    }

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onUp)
      if (scrollRaf) cancelAnimationFrame(scrollRaf)
      viewRef.current?.classList.remove('crossSelecting')
      if (crossDragging) {
        if (lastRange) focusProxyRange(lastRange.start, lastRange.end)
      } else if (!startSlice && globalSelRef.current) {
        setGlobalSel(null)
      }
    }

    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
    addEventListener('pointercancel', onUp)
  }

  const replace = (start, end, text) => {
    setGlobalSel(null)
    setCode(code.slice(0, start) + text + code.slice(end))
  }
  const anySolo = tracks.some(t => eng.mix[t.id]?.solo)
  const song = {sections: api?.meta.sections, bars: api?.meta.bars}
  const {block} = usePlayBlock()
  const showWidgets = useShowWidgets()
  const allSongSelected = !!globalSel && globalSel.start === 0 && globalSel.end >= code.length
  const selectedLines = globalSel ? code.slice(globalSel.start, globalSel.end).split('\n').length : 0
  const spans = (start: number, end: number) => !!globalSel && globalSel.end > start && globalSel.start < end

  function gapCard(from: number, to: number, key: string) {
    const raw = code.slice(from, to)
    if (!raw.trim()) return null
    const lead = raw.match(/^\n+/)?.[0].length ?? 0
    const trail = raw.match(/\s+$/)?.[0].length ?? 0
    const start = from + lead, end = to - trail
    if (end <= start) return null
    const text = code.slice(start, end)
    return <section key={key} className={'codeCard preamble' + (spans(start, end) ? ' allSelected' : '')}>
      <div className="codeCardHead"><Icon name="code" size={15}/><span className="trackName">Shared code</span><span className="lineInfo">line {lineOf(code, start)}</span></div>
      <Editor value={text} flash={flash} base={start} live={live} onRun={onRun} onLive={onLive} firstLine={lineOf(code, start)} label="Shared code" song={song}
        globalSel={globalSel} onSelectAllSong={selectAllSong} onRegisterSlice={registerSlice(key)}
        onFocus={() => setGlobalSel(null)} onChange={next => replace(start, end, next)}/>
    </section>
  }

  return <div className="codeWrap">
  {globalSel && <div className="codeSelPill" role="status" aria-live="polite">
    <span>{allSongSelected ? `All ${selectedLines} lines selected` : `${selectedLines} ${selectedLines === 1 ? 'line' : 'lines'} selected`}</span>
    <kbd>⌘C</kbd>
    <kbd>⌘V</kbd>
    {!allSongSelected && <button type="button" onClick={selectAllSong}>Select all</button>}
    <button type="button" onClick={() => setGlobalSel(null)} aria-label="Clear selection">Esc</button>
  </div>}
  <textarea
    ref={proxyRef}
    className="songSelectProxy"
    tabIndex={-1}
    aria-label="Full song code selection"
    value={code}
    spellCheck={false}
    onChange={e => {
      setGlobalSel(null)
      setCode(e.target.value)
      onLive?.()
    }}
    onKeyDown={e => {
      const mod = e.metaKey || e.ctrlKey
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setGlobalSel(null); e.currentTarget.blur(); return }
      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAllSong(); return }
      if (mod && e.key === 'Enter') { e.preventDefault(); onRun?.(); return }
      if (!mod && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        setGlobalSel(null)
      }
    }}
  />
  <div ref={viewRef} className="codeView" onPointerDown={onViewPointerDown}>
    <div className="codeColumn">
      <div className="codeTools">
        {hasWidgets(code) && <ToggleButton className="widgetToggle" isSelected={showWidgets} onChange={setShowWidgets} label="Show sliders and scopes in the code"
          tooltip="Draw slider() calls as faders and scopes and piano rolls as live pictures, right in the code" shortcut="W"><Icon name="knobs" size={12}/>{showWidgets ? 'Hide' : 'Show'} sliders and scopes</ToggleButton>}
      </div>
      <SongVisuals/>
      {(preamble || tracks.length === 0) && <section className={'codeCard preamble' + (spans(0, preamble.length) ? ' allSelected' : '')}>
        <div className="codeCardHead"><Icon name="info" size={15}/><span className="trackName">Song</span><span className="lineInfo">Metadata and tempo</span></div>
        <Editor value={preamble} flash={flash} base={0} live={live} onRun={onRun} onLive={onLive} label="Song header" song={song}
          globalSel={globalSel} onSelectAllSong={selectAllSong} onRegisterSlice={registerSlice('preamble')}
          onFocus={() => setGlobalSel(null)} onChange={text => replace(0, preamble.length, text)}/>
      </section>}
      {tracks.map((t, idx) => {
        const m = eng.mix[t.id] ?? {}
        const muted = t.muted || m.mute || (anySolo && !m.solo)
        const text = code.slice(t.start, t.end)
        const between = idx > 0 ? gapCard(tracks[idx - 1].end, t.start, 'gap:' + idx) : null
        return <div key={t.id} style={{display: 'contents'}}>
          {between}
          <section data-drop-track={t.id} ref={n => { cards.current.set(t.id, n) }}
            className={'codeCard' + (selected === t.id ? ' selected' : '') + (muted ? ' muted' : '') + (spans(t.start, t.end) ? ' allSelected' : '')} style={{'--c': HUE[t.hue]}}>
            <div className="codeCardHead" {...contextMenu(() => { onSelect(t.id); return [...referenceItems({kind: 'track', track: t.id}), '-', ...trackMenu({t, id: t.id, mix: m, actions, onRename: actions && (() => setRenaming(t.id))})] }, {label: t.name})}>
              <span className="trackSwatch"><Icon name={trackGlyph(t.name)}/></span>
              {renaming === t.id
                ? <InlineEdit value={t.name} label={'Rename ' + t.name} maxLength={80} onCommit={v => { setRenaming(null); actions?.renameTrack(t, v) }} onCancel={() => setRenaming(null)}/>
                : <button className="trackName" onClick={() => onSelect(t.id)} onDoubleClick={() => actions && setRenaming(t.id)} title={actions ? t.name + ' · double-click to rename' : t.name}>{t.name}</button>}
              <span className="lineInfo">line {lineOf(code, t.start)}</span>
              <PluginChips t={t} theme={HUE[t.hue]}/>
              <span className="grow"/>
              <button className={'playBlock' + (block === t.id ? ' on' : '')} aria-pressed={block === t.id} onClick={() => playTrack(t.id, song)}
                aria-label={(block === t.id ? 'Stop playing ' : 'Play just ') + t.name} title={block === t.id ? 'Back to the full mix (Esc)' : 'Play just this track, looping (⌘⇧↵)'}>
                <Icon name={block === t.id ? 'stop' : 'play'} size={13}/></button>
              <button className="toggle solo" aria-pressed={!!m.solo} onClick={() => engine.setMix(t.id, {solo: !m.solo})} aria-label={'Solo ' + t.name}>S</button>
              <button className="toggle mute" aria-pressed={!!(m.mute || t.muted)} onClick={() => engine.setMix(t.id, {mute: !m.mute})} aria-label={'Mute ' + t.name}>M</button>
            </div>
            <Editor value={text} flash={flash} base={t.start} live={live} onRun={onRun} onLive={onLive} firstLine={lineOf(code, t.start)} track={t.id} song={song}
              label={t.name + ' code'} globalSel={globalSel} onSelectAllSong={selectAllSong} onRegisterSlice={registerSlice('track:' + t.id)}
              onFocus={() => { setGlobalSel(null); onSelect(t.id) }} onChange={next => replace(t.start, t.end, next)}/>
          </section>
        </div>
      })}
      {tracks.length > 0 && gapCard(tracks[tracks.length - 1].end, code.length, 'gap:tail')}
      <NewTrackDrop/>
    </div>
  </div>
  <SongProgress/>
  {terminal
    ? <TerminalPanel code={code} api={api} focusKey={terminalFocus} onClose={() => onTerminal(false)}/>
    : <Button variant="plain" className="terminalBar" onPress={() => onTerminal(true)} tooltip="Show the terminal" shortcut="⌘ 4" placement="top end">
      <Icon name="terminal" size={14}/>Terminal<span className="grow"/><kbd>⌘4</kbd>
    </Button>}
  </div>
}

// A target below the last track while a sound is dragged. The drop itself is
// handled by the sounds panel (installSoundDrop), which adds the new track.
function NewTrackDrop() {
  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState(false)
  useEffect(() => {
    const on = e => { if (isSoundDrag(e.dataTransfer)) setDragging(true) }
    const off = () => { setDragging(false); setOver(false) }
    addEventListener('dragenter', on)
    addEventListener('dragend', off)
    addEventListener('drop', off)
    return () => { removeEventListener('dragenter', on); removeEventListener('dragend', off); removeEventListener('drop', off) }
  }, [])
  if (!dragging) return null
  return <div className={'newTrackDrop' + (over ? ' over' : '')} onDragOver={() => setOver(true)} onDragLeave={() => setOver(false)}>
    <Icon name="plus" size={14}/>Drop here for a new track
  </div>
}
