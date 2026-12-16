'use client'
import {onFrame} from '../../lib/audio/frame'
import {useEffect, useRef, useState} from 'react'
import Icon from '../Icon'
import * as engine from '../../lib/audio/engine'
import {formatBar, formatTime, sectionAt} from '../../lib/song/parse'
import {openStage} from '../../lib/stage/feed'
import {Drummer} from '../stickers/Stickers'
import {Button, IconButton, ToggleButton, SegmentedControl, MenuButton} from '../ui'
import ConnectAgent from './ConnectAgent'
import TitleBlock from './TitleBlock'
import {DOWNLOAD_SHORTCUT} from './shortcutList'
import {useNarrow} from '../../lib/useNarrow'

const EXPORTS = [{id: 'link', label: 'Copy listening link'}, {id: 'remix-link', label: 'Copy remix link'},
  {id: 'embed', label: 'Copy embed code'}, {id: 'poster-link', label: 'Copy poster link'},
  {id: 'copy', label: 'Copy code'}, {id: 'js', label: 'Download song (.js)', shortcut: DOWNLOAD_SHORTCUT}, {id: 'zip', label: 'Export project (.zip)…'}, {id: 'github', label: 'Save to GitHub…'}, {id: 'community', label: 'Submit to the community…'}, {id: 'video', label: 'Export video…'}, {id: 'mp3', label: 'Download MP3'}, {id: 'wav', label: 'Download WAV'}]
import {VIEWS} from './views'

export default function Toolbar({onFolderCopy, code, librarySong, original, onOriginal, onTour, agentOpen, setAgentOpen, notesLabel, onNotes, meta, edited, dirty, eng, view, setView, onSidebar, onRun, onRevert, onHistory, onSave, canSave, onLoop, onBpm, onExport, onShare, agent, slug, onMeta, titleEdit, onDuplicate, saveTo, dock, onDock, views = VIEWS, mcpOpenStudio}: any) {
  const time = useRef(null), bar = useRef(null), section = useRef(null), scope = useRef(null)
  const [bpm, setBpm] = useState(meta.bpm)
  const [stale, setStale] = useState(false)
  useEffect(() => {
    if (!dirty) { setStale(false); return }
    const t = setTimeout(() => setStale(true), 600)
    return () => clearTimeout(t)
  }, [dirty])
  const narrow = useNarrow()
  useEffect(() => setBpm(meta.bpm), [meta.bpm])
  const origin = useRef({slug: null, bpm: meta.bpm})
  if (origin.current.slug !== slug) origin.current = {slug, bpm: meta.bpm}
  function dragBpm(e) {
    if (e.button !== 0 || document.activeElement === e.currentTarget) return
    const el = e.currentTarget, y0 = e.clientY, b0 = Number(bpm) || meta.bpm
    let moved = false, last = b0
    e.preventDefault()
    const move = ev => {
      const dy = y0 - ev.clientY
      if (!moved && Math.abs(dy) < 3) return
      moved = true
      document.documentElement.classList.add('bpmDragging')
      last = Math.max(40, Math.min(220, Math.round(b0 + dy / 3)))
      setBpm(last)
    }
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up)
      document.documentElement.classList.remove('bpmDragging')
      if (!moved) { el.focus(); el.select(); return }
      if (last !== meta.bpm) onBpm(last)
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }

  // Drag the bar, time or section up/right to move forward, down/left back.
  function scrub(e, px, to) {
    if (e.button !== 0) return
    e.preventDefault()
    const x0 = e.clientX, y0 = e.clientY, p0 = engine.position()
    let moved = false, last = null
    const move = ev => {
      const d = (ev.clientX - x0) - (ev.clientY - y0)
      if (!moved && Math.abs(d) < 3) return
      moved = true
      document.documentElement.classList.add('bpmDragging')
      const n = Math.trunc(d / px)
      if (n === last) return
      last = n
      engine.seek(to(p0, n))
    }
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up)
      document.documentElement.classList.remove('bpmDragging')
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  const starts = meta.sections.map(x => x.bar)
  const sectionStep = (p0, n) => {
    let i = 0
    for (let k = 0; k < starts.length; k++) if (starts[k] <= p0 + 1e-6) i = k
    return starts[Math.max(0, Math.min(starts.length - 1, i + n))] ?? 0
  }
  const scrubBar = e => scrub(e, 8, (p0, n) => Math.floor(p0) + n)
  const scrubTime = e => scrub(e, 4, (p0, n) => Math.max(0, p0 + n * meta.bpm / 240))
  const scrubSection = e => scrub(e, 16, sectionStep)

  // Position display and scope update every frame without re-rendering.
  useEffect(() => {
    let lastSection
    const data = new Float32Array(1024)
    const accent = scope.current ? getComputedStyle(scope.current).color : '#0a84ff'
    const draw = () => {
      const pos = engine.position()
      const secs = pos * 240 / meta.bpm
      if (time.current) time.current.textContent = formatTime(secs)
      if (bar.current) bar.current.textContent = formatBar(Math.min(pos, meta.bars - .001))
      const s = sectionAt(meta, pos)?.name
      if (section.current && s !== lastSection) { section.current.textContent = s; lastSection = s }
      const c = scope.current
      if (c) {
        const w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio
        if (c.width !== w * d) { c.width = w * d; c.height = h * d }
        const g = c.getContext('2d')
        g.setTransform(d, 0, 0, d, 0, 0)
        g.clearRect(0, 0, w, h)
        const a = engine.masterAnalyser()
        g.strokeStyle = accent
        g.lineWidth = 1.25
        g.beginPath()
        if (a && engine.getState().playing) a.getFloatTimeDomainData(data)
        else data.fill(0)
        for (let x = 0; x < w; x++) {
          const v = data[Math.floor(x / w * data.length)]
          g.lineTo(x, h / 2 - Math.max(-1, Math.min(1, v * 1.6)) * h * .42)
        }
        g.stroke()
      }
    }
    draw()
    if (eng.playing) return onFrame(draw)
    return engine.subscribe(() => draw())
  }, [meta, eng.playing])

  return <header className="toolbar">
    {!mcpOpenStudio && <IconButton label="Toggle library" tooltip="Show or hide the library" shortcut="⌘0" onPress={onSidebar}><Icon name="sidebar"/></IconButton>}
    <TitleBlock librarySong={librarySong} original={original} onOriginal={onOriginal} meta={meta} edited={edited} onMeta={onMeta} titleEdit={titleEdit} onDuplicate={onDuplicate} onExport={onExport}/>
    <div className="grow"/>
    <div className="glass" role="group" aria-label="Transport">
      <IconButton label="Back to start" shortcut="Home" onPress={() => engine.seek(0)}><Icon name="prev" size={17}/></IconButton>
      <IconButton className="play" label={eng.playing ? 'Pause' : 'Play'} tooltip="Play or pause" shortcut="Space" isDisabled={eng.loading} onPress={() => engine.toggle()}><Icon name={eng.playing ? 'pause' : 'play'} size={18}/></IconButton>
      <IconButton label="Stop" shortcut="⌘ ." onPress={() => engine.stop()}><Icon name="stop" size={17}/></IconButton>
      <ToggleButton label="Loop section" tooltip="Loop the current section" shortcut="L" isSelected={!!eng.loop} onChange={onLoop}><Icon name="loop" size={17}/></ToggleButton>
    </div>
    <div className="lcd" aria-label="Position">
      <div className="scrubField" onPointerDown={scrubBar} onDoubleClick={() => engine.seek(0)} title="Drag to move by bars · double-click for the start"><strong ref={bar}>001.1</strong><small>Bar</small></div>
      <div className="scrubField" onPointerDown={scrubTime} onDoubleClick={() => engine.seek(0)} title="Drag to move by seconds · double-click for the start"><strong ref={time}>0:00</strong><small>Time</small></div>
      <div className="section scrubField" onPointerDown={scrubSection} onDoubleClick={() => engine.seek(sectionStep(engine.position(), 0))} title="Drag to jump between sections · double-click for this section's start"><strong ref={section}>{meta.sections[0]?.name}</strong><small>Section</small></div>
      <div><input type="number" value={bpm} min={40} max={220} aria-label="Tempo" className="bpmField"
        title={`Drag up or down to change · double-click for ${origin.current.bpm}`}
        onChange={e => setBpm(e.target.value)}
        onBlur={() => Number(bpm) !== meta.bpm && onBpm(Number(bpm) || meta.bpm)}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onPointerDown={dragBpm}
        onDoubleClick={() => { const o = origin.current.bpm; setBpm(o); if (o !== meta.bpm) onBpm(o) }}/><small>BPM</small></div>
    </div>
    <canvas ref={scope} className="scope" style={{color: 'var(--accent)'}} aria-hidden="true"/>
    <span className={'toolbarDrummer' + (eng.playing ? ' on' : '')}><Drummer size={40}/></span>
    <div className="grow"/>
    <SegmentedControl label="View" value={view} onChange={setView}
      items={views.map(([id, icon, label], i) => ({id, label, icon: <Icon name={icon} size={15}/>, tooltip: label, shortcut: `⌘ ${i + 1}`}))}/>
    <div className="saveSlot">
      {stale
        ? <Button variant="primary" onPress={onRun} tooltip="Evaluate the code" shortcut="⌘ ↵"><Icon name="run" size={15}/><span>Update</span></Button>
        : mcpOpenStudio
        ? (edited ? <Button variant="quiet" onPress={onRevert} tooltip="Reset edits"><Icon name="revert" size={15}/><span>Reset</span></Button> : null)
        : librarySong && !edited
        ? <Button onPress={onDuplicate} tooltip="Make your own copy with credit to the original"><Icon name="remix" size={15}/><span>Remix</span></Button>
        : <Button onPress={onSave} isDisabled={!edited} tooltip={!edited ? 'No unsaved changes' : saveTo ? `Save to ${saveTo}/` : canSave ? 'Save to songs/' : 'Download the song file'} shortcut="⌘ S"><Icon name={canSave || saveTo ? 'save' : 'download'} size={15}/><span>{edited ? 'Save' : 'Saved'}</span></Button>}
    </div>
    <div className="toolGroup dockToggles" role="group" aria-label="Panels">
      <ToggleButton label="Sounds" tooltip="Sounds" isSelected={dock === 'sounds'} onChange={() => onDock?.('sounds')}><Icon name="wave2" size={17}/></ToggleButton>
      <ToggleButton label="Plugins" tooltip="Plugins" isSelected={dock === 'plugins'} onChange={() => onDock?.('plugins')}><Icon name="plug" size={17}/></ToggleButton>
    </div>
    {mcpOpenStudio ? (
      <Button className="mcpOpenStudio" aria-label="Open in 128.computer" onPress={mcpOpenStudio} tooltip="Open this song in the full 128.computer studio">
        <span>Open ↗</span>
      </Button>
    ) : (
      <div className="toolGroup" role="group" aria-label="Song">
        <ConnectAgent onFolderCopy={onFolderCopy} key={slug} code={code} open={agentOpen} setOpen={setAgentOpen} meta={meta} slug={slug} canSave={canSave} agent={agent}/>
        <MenuButton label="Share" tooltip="Share, download or copy this song" className="iconButton" placement="bottom end" onAction={onExport} items={EXPORTS}>
          <Icon name="export" size={17}/>
        </MenuButton>
        <MenuButton label="More" tooltip="More song options" className="iconButton moreButton" placement="bottom end"
          onAction={id => id === 'remix' ? onDuplicate() : id === 'tour' ? onTour() : id === 'notes' ? onNotes() : id === 'stage' ? openStage() : id === 'history' ? onHistory() : id === 'revert' ? onRevert() : onExport(id)}
          items={[...(librarySong && edited ? [{id: 'remix', label: 'Remix'}] : []), {id: 'tour', label: 'Tour'}, ...(notesLabel ? [{id: 'notes', label: notesLabel}] : []), ...(onHistory ? [{id: 'history', label: 'Version history'}] : []), {id: 'revert', label: 'Revert to saved', isDisabled: !edited}, {id: 'poster', label: 'Set poster…'}, ...(narrow ? [] : [{id: 'stage', label: 'Open visuals window', shortcut: 'V'}])]}>
          <Icon name="more" size={18}/>
        </MenuButton>
      </div>
    )}
  </header>
}
