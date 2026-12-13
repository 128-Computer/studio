'use client'
import {referenceItems, togglePick, isPicked, subscribePicks, getPicks, clearPicks, copyReference, addPicks, getAnchor} from '../../lib/reference'
import {onFrame} from '../../lib/audio/frame'
import {Fragment, memo, useSyncExternalStore, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {sectionAt} from '../../lib/song/parse'
import {skeletonRegions} from '../../lib/arrangeCache'
import Icon, {trackGlyph} from '../Icon'
import {useNarrow} from '../../lib/useNarrow'
import AgentCursor from './AgentCursor'
import {Button, IconButton, ToggleButton, SegmentedControl, InlineEdit, contextMenu} from '../ui'
import {RackButton} from '../plugins/Rack'
import {trackMenu} from '../studio/trackMenu'

import * as waves from '../../lib/audio/waves'
import {HUE} from '../../lib/colors'
import {notesPath, type analyze} from './analyzeTrack'
import {AutomationIcon, VolumePlot} from './VolumePlot'
import TrackPanel from './TrackPanel'

const HEIGHTS = {S: 34, M: 48, L: 72}
const HEADER_WIDE = 236, HEADER_NARROW = 132

// Horizontal positions are in CSS, as multiples of --bar, which globals.css
// derives from the container's width. The server-rendered page then has the
// final layout before any script measures anything.
const at = n => `calc(var(--bar) * ${n})`
const regionBox = r => {
  const lead = r.from === 0 ? 3 : 1
  return {left: `calc(var(--bar) * ${r.from} + ${lead}px)`, width: `calc(var(--bar) * ${r.to - r.from} - ${lead + 1}px)`}
}
// Ruler labels sit every 4 bars, or every 8 or 16 when bars get narrow. The
// thresholds become container queries so the server render is right too.
function rulerCss(bars, zoom) {
  const rules = (media, header, min) => {
    let css = ''
    for (const [cls, per] of [['r4', 34 / 4], ['r8', 34 / 8]] as const) {
      if (min * zoom >= per) continue
      css += `@container arrange (width < ${(per / zoom * bars + header + 24).toFixed(1)}px){.ruler .${cls}{display:none}}`
    }
    return css && `@media ${media}{${css}}`
  }
  return rules("(min-width: 761px)", HEADER_WIDE, 12) + rules("(max-width: 760px)", HEADER_NARROW, 9)
}
type ClipProps = {
  region: Parameters<typeof notesPath>[0], lo: number, hi: number, width: number, height: number, barW: number
  slug: string, id: string
}

const ClipDrawing = memo(function ClipDrawing({region, lo, hi, width, height, barW, slug, id}: ClipProps) {
  useSyncExternalStore(waves.onWaves, () => waves.revision(waves.envelope(slug, id), region.from, region.to), () => '')
  const env = waves.envelope(slug, id)
  const notes = useMemo(() => notesPath(region, lo, hi, barW, height, false), [region, lo, hi, barW, height])
  const wave = waves.wavePath(env, region.from, region.to, barW, height)
  return <svg viewBox={['0 0', Math.max(1, width - 2), height].join(' ')} preserveAspectRatio="none">
    {wave && <path className="wave" d={wave}/>}
    <path className={'notes' + (wave ? ' faint' : '')} d={notes}/>
  </svg>
})

const pickKey = e => e.metaKey || e.ctrlKey || e.shiftKey

export default function VisualView({tourTrack = null, meta, analysis, automation, setAutomation, tracks, eng, evaluated, selected, onSelect, code, setCode, live, onRun, onLive, slug, edit, cursor, actions}) {
  const picks = useSyncExternalStore(subscribePicks, getPicks, getPicks)
  // Cmd/Ctrl-click toggles one thing; Shift-click adds everything between the
  // last pick and this one (clips across the rows in between, or a run of
  // tracks or sections).
  const pick = (e, ref) => {
    const from: any = getAnchor()
    if (!e.shiftKey || !from || from.kind !== ref.kind || isPicked(ref)) return togglePick(ref)
    if (ref.kind === 'track') {
      const [i, j] = [ids.indexOf(from.track), ids.indexOf(ref.track)].sort((x, y) => x - y)
      return addPicks(ids.slice(i, j + 1).map(id => ({kind: 'track', track: id})), ref)
    }
    if (ref.kind === 'section') {
      const all = meta.sections.map((sec, k) => ({kind: 'section', name: sec.name, from: sec.bar, to: meta.sections[k + 1]?.bar ?? meta.bars}))
      const [i, j] = [all.findIndex(x => x.from === from.from), all.findIndex(x => x.from === ref.from)].sort((x, y) => x - y)
      return addPicks(all.slice(i, j + 1), ref)
    }
    if (ref.kind === 'region') {
      const [i, j] = [ids.indexOf(from.track), ids.indexOf(ref.track)].sort((x, y) => x - y)
      const lo = Math.min(from.from, ref.from), hi = Math.max(from.to, ref.to)
      const run = ids.slice(i, j + 1).flatMap(id => (analysis[id]?.regions ?? []).filter(r => r.to > lo && r.from < hi)
        .map(r => ({kind: 'region', track: id, from: r.from, to: r.to, letter: r.letter})))
      return addPicks(run, ref)
    }
    togglePick(ref)
  }
  useEffect(() => {
    if (!picks.length) return
    const esc = e => { if (e.key === 'Escape' && !e.defaultPrevented) clearPicks() }
    const click = e => { if (e.button === 0 && !pickKey(e) && !(e.target as HTMLElement).closest?.('[role=menu], [role=dialog], [data-keep-picks]')) clearPicks() }
    addEventListener('keydown', esc)
    addEventListener('pointerdown', click, true)
    return () => { removeEventListener('keydown', esc); removeEventListener('pointerdown', click, true) }
  }, [picks.length])
  const [renamingTrack, setRenamingTrack] = useState(null)
  const [renamingSection, setRenamingSection] = useState(null)
  const narrow = useNarrow()
  const rowsEl = useRef(null)
  useEffect(() => {
    const id = edit && (edit.added[0] ?? edit.changed[0])
    if (!id || !scroller.current) return
    scroller.current.querySelector(`[data-track="${CSS.escape(id)}"]`)?.scrollIntoView({block: 'nearest', behavior: 'smooth'})
  }, [edit?.id])
  const HEADER_W = narrow ? HEADER_NARROW : HEADER_WIDE
  const scroller = useRef(null), head = useRef(null), cap = useRef(null)
  const meters = useRef(new Map())
  const [size, setSize] = useState('M')
  const [zoom, setZoom] = useState(1)
  const [width, setWidth] = useState(900)
  const [open, setOpen] = useState([])
  const [lanes, setLanes] = useState<string[]>([])
  useLayoutEffect(() => setLanes([]), [slug])
  // Saved size and zoom are applied; until then globals.css reads them from <html>.
  const [prefsReady, setPrefsReady] = useState(false)
  // Before Strudel has evaluated the song, list tracks straight from the code.
  // Muted (`_name:`) tracks count too: the engine keeps them as rows.
  const ids = useMemo(() => evaluated != null ? engine.trackIds() : [...new Set<string>(tracks.map(t => t.id))], [evaluated, tracks]) // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => Object.fromEntries(tracks.map(t => [t.id, t])), [tracks])
  const rowH = HEIGHTS[size]
  const barW = Math.max(narrow ? 9 : 12, (width - HEADER_W - 24) / meta.bars) * zoom

  useLayoutEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('128.visual')) ?? {}
      if (saved.size) setSize(saved.size)
      if (saved.zoom) setZoom(saved.zoom)
      setOpen(saved.open?.[slug] ?? [])
    } catch {}
    setPrefsReady(true)
  }, [slug])
  useEffect(() => {
    if (!prefsReady) return // don't write the defaults over what's saved
    try {
      const saved = JSON.parse(localStorage.getItem('128.visual')) ?? {}
      localStorage.setItem('128.visual', JSON.stringify({...saved, size, zoom, open: {...saved.open, [slug]: open}}))
    } catch {}
  }, [size, zoom, open, slug, prefsReady])

  useLayoutEffect(() => {
    const el = scroller.current
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Track waveforms: the real output as it plays, and sample hits up front.
  useEffect(() => {
    const texts = Object.fromEntries(tracks.map(t => [t.id, t.start != null ? code.slice(t.start, t.end) : '']))
    return waves.observeSong(slug, meta.bars, texts)
  }, [slug, meta.bars, tracks, code])
  useEffect(() => {
    if (!slug || !evaluated) return
    const controller = new AbortController()
    function* sampleTracks(): Generator<[string, waves.SampleEvent[]]> {
      for (const [id, a] of Object.entries<ReturnType<typeof analyze>>(analysis)) {
        const events = a?.regions?.flatMap(r => r.events ?? []) ?? []
        if (events.some(e => e.v)) yield [id, events]
      }
    }
    engine.internals().sounds?.then(() => waves.guessTracks(slug, sampleTracks(), controller.signal))
    return () => controller.abort()
  }, [analysis, slug, evaluated])

  const drawPlayhead = useRef<(() => void) | null>(null)
  // Playhead, follow-scroll and meters run off the audio clock.
  useEffect(() => {
    let previousX: number | null = null
    const loop = () => {
      const x = (scrubTo.current ?? engine.position()) * barW
      if (head.current) head.current.style.transform = `translateX(${x}px)`
      if (cap.current) cap.current.style.transform = `translateX(${x}px)`
      const el = scroller.current
      if (engine.getState().playing && el) {
        // Compare both positions against the current viewport. Page when playback
        // crosses an edge, but let the user scroll past the playhead in either direction.
        const left = el.scrollLeft, right = left + el.clientWidth - HEADER_W - 40
        const following = previousX === null || (previousX >= left && previousX <= right)
        if (following && (x > right || x < left)) el.scrollLeft = Math.max(0, x - 60)
        previousX = x
      } else previousX = null
      for (const [id, node] of meters.current) if (node) node.style.setProperty('--level', Math.round(Math.sqrt(engine.trackLevel(id)) * 100) + '%')
    }
    drawPlayhead.current = loop
    loop()
    if (eng.playing) return onFrame(loop)
    return engine.subscribe(() => loop())
  }, [barW, HEADER_W, slug, eng.playing])

  const currentSection = sectionAt(meta, engine.position())
  const resetMix = ids.some(id => eng.mix[id]?.solo || eng.mix[id]?.mute)
  const anySolo = ids.some(id => eng.mix[id]?.solo)
  const volumeCount = automation ? ids.filter(id => analysis[id]?.volume).length : 0
  const seekFrom = e => {
    const r = e.currentTarget.getBoundingClientRect()
    engine.seek(Math.max(0, Math.round((e.clientX - r.left) / barW * 4) / 4))
  }
  // The loop band in the ruler: drag its middle to move it, an edge to resize
  // it, or drag across the ruler to draw a new one. Whole bars; the engine
  // only hears the result on release.
  const [loopDrag, setLoopDrag] = useState<number[] | null>(null)
  const dragged = useRef(false)
  const shownLoop = loopDrag ?? eng.loop
  function dragLoop(e, mode: 'move' | 'start' | 'end' | 'draw') {
    if (e.button !== 0 || pickKey(e)) return
    const ruler = (e.currentTarget.closest('.ruler') ?? e.currentTarget) as HTMLElement
    const left = ruler.getBoundingClientRect().left
    const barAt = (x: number) => (x - left) / barW
    const at0 = barAt(e.clientX), x0 = e.clientX
    const [a, b] = eng.loop ?? [Math.floor(at0), Math.floor(at0) + 1]
    let next: number[] | null = null
    if (mode !== 'draw') { e.preventDefault(); e.stopPropagation() }
    dragged.current = false
    const move = ev => {
      if (!dragged.current && Math.abs(ev.clientX - x0) < 4) return
      dragged.current = true
      const d = Math.round(barAt(ev.clientX) - at0), here = barAt(ev.clientX)
      if (mode === 'move') { const len = b - a, from = Math.max(0, Math.min(meta.bars - len, a + d)); next = [from, from + len] }
      else if (mode === 'start') next = [Math.max(0, Math.min(b - 1, a + d)), b]
      else if (mode === 'end') next = [a, Math.min(meta.bars, Math.max(a + 1, b + d))]
      else { const lo = Math.max(0, Math.floor(Math.min(at0, here))), hi = Math.min(meta.bars, Math.ceil(Math.max(at0, here))); next = [lo, Math.max(lo + 1, hi)] }
      setLoopDrag(next)
    }
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up)
      setLoopDrag(null)
      if (dragged.current && next) engine.setLoop(next)
      setTimeout(() => { dragged.current = false }, 0)
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  const loopMenu = () => contextMenu(() => eng.loop ? [
    {label: `Copy reference to bars ${eng.loop[0] + 1}–${eng.loop[1]}`, onAction: () => copyReference([{kind: 'section', name: 'Loop', from: eng.loop[0], to: eng.loop[1]}])},
    '-',
    {label: 'Play from loop start', onAction: () => actions ? actions.playFrom(eng.loop[0]) : engine.seek(eng.loop[0])},
    {label: 'Clear loop', onAction: () => engine.setLoop(null)},
  ] : [], {label: 'Loop'})
  // Drag the red triangle to scrub. While dragging, only the playhead moves;
  // the song seeks once on release so audio doesn't stutter.
  const scrubTo = useRef(null)
  function grabPlayhead(e) {
    e.preventDefault(); e.stopPropagation()
    const el = scroller.current, handle = e.currentTarget
    const origin = el.getBoundingClientRect().left + HEADER_W - el.scrollLeft
    const was = engine.getState().playing
    if (was) engine.pause()
    el.classList.add('scrubbing'); handle.classList.add('grabbing')
    const move = ev => {
      scrubTo.current = Math.max(0, Math.min(meta.bars - .001, (ev.clientX - origin) / barW))
      drawPlayhead.current?.()
    }
    move(e)
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up)
      el.classList.remove('scrubbing'); handle.classList.remove('grabbing')
      const to = scrubTo.current
      scrubTo.current = null
      engine.seek(Math.round(to * 4) / 4)
      if (was) engine.play()
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  const toggleOpen = id => setOpen(o => o.includes(id) ? o.filter(x => x !== id) : [...o, id])
  // Double-clicking a region opens that track's code under it and puts the caret there.
  const focusCode = id => {
    const row = scroller.current?.querySelector(`[data-track="${CSS.escape(id)}"]`)
    const sibling = row?.nextElementSibling
    const area = (sibling?.classList.contains('volumeRow') ? sibling.nextElementSibling : sibling)?.querySelector('textarea')
    if (!area) return
    area.focus({preventScroll: true})
    area.closest('.inlineCode')?.scrollIntoView({block: 'nearest', behavior: 'smooth'})
  }
  const allOpen = ids.length > 0 && ids.every(id => open.includes(id))
  const showCode = id => { if (!open.includes(id)) toggleOpen(id); onSelect(id); setTimeout(() => focusCode(id), 80) }
  const sectionMenu = (s, end) => contextMenu(() => [
    ...referenceItems({kind: 'section', name: s.name, from: s.bar, to: end}),
    '-',
    actions && {label: 'Rename', onAction: () => setRenamingSection(s.bar)},
    {label: 'Play from here', onAction: () => actions ? actions.playFrom(s.bar) : engine.seek(s.bar)},
    {label: 'Loop this section', checked: !!(eng.loop && eng.loop[0] === s.bar && eng.loop[1] === end),
      onAction: () => eng.loop && eng.loop[0] === s.bar && eng.loop[1] === end ? engine.setLoop(null) : actions ? actions.loop(s.bar, end, s.name) : engine.setLoop([s.bar, end])},
  ], {label: s.name})

  return <div className={'arrange' + (prefsReady ? ' ready' : '')} ref={scroller}>
    <style>{rulerCss(meta.bars, zoom)}</style>
    <div className="arrangeCanvas" style={{...(prefsReady && {'--row-h': rowH + 'px', '--zoom': zoom}), '--bars': meta.bars}}>
      <div className="headRow">
        <div className="arrangeTools">
          <ToggleButton label={allOpen ? 'Hide all code' : 'Show code under every track'} isSelected={allOpen} onChange={() => setOpen(allOpen ? [] : ids)}><Icon name="code" size={16}/></ToggleButton>
          {!resetMix && <span className="count">{automation ? (volumeCount ? volumeCount + ' active' : Object.keys(analysis).length ? '0 active' : 'Reading…') : ids.length + ' Tracks'}</span>}
          <span className="grow"/>
          {resetMix ? <Button variant="quiet" small onPress={() => engine.clearSolo()} tooltip="Clear mutes and solos" shortcut="⇧M">Reset</Button> : null}
          <ToggleButton className="iconButton automationButton" label="Volume automation" tooltip={automation ? 'Hide volume automation' : 'Show volume automation'} shortcut="A" isSelected={automation} onChange={setAutomation}><AutomationIcon/></ToggleButton>
          <SegmentedControl className="segmented small" label="Track height" value={size} onChange={setSize}
            items={Object.keys(HEIGHTS).map(k => ({id: k, label: k, tooltip: 'Track height ' + k}))}/>
        </div>
        <div className="timelineHead">
          <div className="sections">
            {meta.sections.map((s, i) => {
              const end = meta.sections[i + 1]?.bar ?? meta.bars
              if (renamingSection === s.bar) return <div key={s.bar} className="sectionChip editing" style={{left: at(s.bar), minWidth: at(end - s.bar)}}>
                <InlineEdit value={s.name} label={'Rename section ' + s.name} maxLength={40}
                  onCommit={v => { setRenamingSection(null); actions?.renameSection(s.bar, v) }} onCancel={() => setRenamingSection(null)}/>
              </div>
              const ref = {kind: 'section', name: s.name, from: s.bar, to: end} as const
              return <button key={s.bar} className={'sectionChip' + (s === currentSection ? ' current' : '') + (picks.length && isPicked(ref) ? ' picked' : '')} style={{left: at(s.bar), width: at(end - s.bar)}}
                onClick={e => { if (pickKey(e)) return pick(e, ref); engine.seek(s.bar) }}
                onDoubleClick={() => actions && setRenamingSection(s.bar)} title={`${s.name} · bar ${s.bar + 1}${actions ? ' · double-click to rename' : ''}`} {...sectionMenu(s, end)}>{s.name}</button>
            })}
          </div>
          <div className="ruler" onClick={e => { if (!dragged.current) seekFrom(e) }} onPointerDown={e => dragLoop(e, 'draw')}>
            {shownLoop && <div className={'loopBand' + (loopDrag ? ' dragging' : '')} style={{left: at(shownLoop[0]), width: at(shownLoop[1] - shownLoop[0])}}
              title={`Loop bars ${shownLoop[0] + 1}–${shownLoop[1]} · drag to move, drag an edge to resize`}
              onPointerDown={e => dragLoop(e, 'move')} onClick={e => e.stopPropagation()} {...loopMenu()}>
              <i className="loopEdge start" onPointerDown={e => dragLoop(e, 'start')}/>
              <i className="loopEdge end" onPointerDown={e => dragLoop(e, 'end')}/>
            </div>}
            {Array.from({length: Math.ceil(meta.bars / 4)}, (_, i) => i * 4).map(b => <span key={b} className={b % 16 ? b % 8 ? 'r4' : 'r8' : undefined} style={{left: at(b)}}>{b + 1}</span>)}
            {Array.from({length: Math.ceil(meta.bars / 4)}, (_, i) => i * 4).map(b => <i key={b} className={b % 8 ? '' : 'major'} style={{left: at(b)}}/>)}
          </div>
          <div className="playheadCap" ref={cap} onPointerDown={grabPlayhead} title="Drag to move through the song"/>
        </div>
      </div>
      <div className="rows" ref={rowsEl}>
        <AgentCursor expandedRows={[...open, ...(automation ? lanes.filter(id => analysis[id]?.volume) : [])].join(',')} target={cursor} rowsRef={rowsEl} scrollerRef={scroller} headerW={HEADER_W} rowH={rowH}/>
        <div className="overlay" style={{left: 'var(--header-w)', width: at(meta.bars)}}>
          {shownLoop && <div className="loopShade" style={{left: at(shownLoop[0]), width: at(shownLoop[1] - shownLoop[0])}}/>}
          <div className="playhead" ref={head}/>
        </div>
        {ids.map(id => {
          const t = byId[id] ?? {name: id, hue: 'blue'}
          const a = analysis[id]
          const volume = automation && a?.volume
          const laneOpen = volume && lanes.includes(id)
          const m = eng.mix[id] ?? {}
          const muted = t.muted || m.mute || (anySolo && !m.solo)
          const gain = m.gain ?? 1
          const expanded = (tourTrack === id || open.includes(id)) && t.start != null
          return <Fragment key={id}>
            <div data-tour-track={tourTrack === id || undefined} data-track={id} data-drop-track={id} className={'trackRow' + (selected === id ? ' selected' : '') + (muted ? ' muted' : '') + (expanded ? ' expanded' : '') + (picks.length && isPicked({kind: 'track', track: id}) ? ' picked' : '')} style={{'--c': HUE[t.hue]}}
              {...contextMenu(() => { onSelect(id); return [...referenceItems({kind: 'track', track: id}), '-', ...trackMenu({t, id, mix: eng.mix[id], actions, onRename: () => setRenamingTrack(id), codeShown: expanded, onShowCode: () => expanded ? toggleOpen(id) : showCode(id)})] }, {label: t.name})}>
              {edit && (edit.changed.includes(id) || edit.added.includes(id)) && <span key={edit.id} className={'editPulse' + (edit.added.includes(id) ? ' added' : '')} aria-hidden="true"/>}
              <div className="trackHead" onClick={e => { if (pickKey(e) && !(e.target as HTMLElement).closest('input, .toggle, .disclosure, .volumeButton, .rackButton, [role=slider]')) pick(e, {kind: 'track', track: id}) }}>

                <IconButton plain className="disclosure" expanded={expanded} onPress={() => toggleOpen(id)} tooltip={expanded ? 'Hide code' : 'Show code'} label={(expanded ? 'Hide ' : 'Show ') + t.name + ' code'} placement="right"><Icon name="right" size={13}/></IconButton>
                {volume ? <ToggleButton className="volumeButton" label={t.name + ' volume lane'} isSelected={!!laneOpen}
                  tooltip={(laneOpen ? 'Collapse ' : 'Expand ') + (volume.kind === 'curve' ? 'volume curve' : 'event gain')} placement="right"
                  onChange={on => setLanes(list => on ? [...list, id] : list.filter(k => k !== id))}><AutomationIcon/></ToggleButton>
                  : <span className="trackSwatch"><Icon name={trackGlyph(t.name)}/></span>}
                <div className="trackLabel">
                  {renamingTrack === id
                    ? <InlineEdit value={t.name} label={'Rename ' + t.name} maxLength={40} onCommit={v => { setRenamingTrack(null); actions?.renameTrack(t, v) }} onCancel={() => setRenamingTrack(null)}/>
                    : <button className="trackName" onClick={e => { if (!pickKey(e)) onSelect(id) }} onDoubleClick={() => t.start != null && actions ? setRenamingTrack(id) : toggleOpen(id)} title={t.start != null && actions ? t.name + ' · double-click to rename' : t.name}>{t.name}</button>}
                  {size === 'L' && <input className="small" type="range" min={0} max={150} value={Math.round(gain * 100)} aria-label={t.name + ' level'}
                    title={'Level ' + Math.round(gain * 100) + '%'} style={{'--fill-to': (gain / 1.5 * 100) + '%', '--tint': 'var(--c)'}}
                    onChange={e => engine.setMix(id, {gain: e.target.valueAsNumber / 100})} onDoubleClick={() => engine.setMix(id, {gain: 1})}/>}
                </div>
                <RackButton t={t} onSelect={onSelect} placement={width - HEADER_W >= 450 ? 'right' : 'bottom start'}/>
                <ToggleButton className="toggle solo" isSelected={!!m.solo} onChange={() => engine.setMix(id, {solo: !m.solo})} label={'Solo ' + t.name} tooltip="Solo" shortcut={selected === id ? 'S' : undefined}>S</ToggleButton>
                <ToggleButton className="toggle mute" isSelected={!!(m.mute || t.muted)} onChange={() => engine.setMix(id, {mute: !m.mute})} label={'Mute ' + t.name} tooltip={t.muted ? 'Muted in code with _' : 'Mute'} shortcut={selected === id && !t.muted ? 'M' : undefined}>M</ToggleButton>
                <span className="meter"><i ref={n => { if (n) meters.current.set(id, n); else meters.current.delete(id) }}/></span>
              </div>
              <div className={'lane' + (volume && !laneOpen ? ' withGain' : '')} style={{width: at(meta.bars)}} onClick={e => { onSelect(id); seekFrom(e) }}
                onDoubleClick={() => { if (!expanded) toggleOpen(id); setTimeout(() => focusCode(id), 80) }}>
                {!a && skeletonRegions(meta.bars, t.start != null ? code.slice(t.start, t.end) : '').map(r =>
                  <div key={'s' + r.from} className="region skeleton" aria-hidden="true" style={regionBox(r)}/>)}
                {a?.regions.map(r => {
                  const w = (r.to - r.from) * barW
                  const label = rowH >= 40 && w > 14
                  const now = selected === id && engine.position() >= r.from && engine.position() < r.to
                  const ref = {kind: 'region', track: id, from: r.from, to: r.to, letter: r.letter} as const
                  return <div key={r.from} className={'region' + (now ? ' current' : '') + (picks.length && isPicked(ref) ? ' picked' : '')} style={regionBox(r)}
                    onClick={e => { if (pickKey(e)) { e.stopPropagation(); pick(e, ref) } }}
                    {...contextMenu(() => { onSelect(id); return [
                      ...referenceItems(ref),
                      '-',
                      t.start != null && {label: 'Show code', onAction: () => showCode(id)},
                      {label: 'Play from here', onAction: () => actions ? actions.playFrom(r.from) : engine.seek(r.from)},
                      {label: `Loop bars ${r.from + 1}–${r.to}`, onAction: () => actions ? actions.loop(r.from, r.to, `bars ${r.from + 1}–${r.to}`) : engine.setLoop([r.from, r.to])},
                    ] }, {label: t.name + ' region'})}>
                    {label && <span className="regionLabel">{r.letter ?? ''}<em>{w > 70 ? (r.letter ? ' · ' : '') + t.name : ''}</em></span>}
                    <ClipDrawing region={r} lo={a.lo} hi={a.hi} width={w} height={rowH - (label ? 22 : 8)}
                      barW={barW} slug={slug} id={id}/>
                  </div>
                })}
                {volume && !laneOpen && <VolumePlot volume={volume} name={t.name} bars={meta.bars} barW={barW} height={rowH}/>}
              </div>
            </div>
            {laneOpen && <VolumePlot volume={volume} name={t.name} bars={meta.bars} barW={barW} height={88} expanded/>}
            {expanded && <TrackPanel actions={actions} song={{sections: meta.sections, bars: meta.bars}} edit={edit} t={t} id={id} gain={gain} code={code} setCode={setCode} live={live} onRun={onRun} onLive={onLive}
              onSelect={onSelect} analysis={a} width={width}/>}
          </Fragment>
        })}
        <div className="laneSpacer"/>
      </div>
    </div>
  </div>
}
