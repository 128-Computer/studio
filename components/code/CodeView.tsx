'use client'
import {referenceItems} from '../../lib/reference'
import {useEffect, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {SongVisuals} from './CodeWidgets'
import Editor from './Editor'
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
  const cards = useRef(new Map())
  const preambleEnd = tracks[0]?.start ?? code.length
  const preamble = code.slice(0, preambleEnd).replace(/\s+$/, '')

  useEffect(() => {
    if (selected) cards.current.get(selected)?.scrollIntoView({block: 'nearest', behavior: 'smooth'})
  }, [selected])

  const replace = (start, end, text) => setCode(code.slice(0, start) + text + code.slice(end))
  const anySolo = tracks.some(t => eng.mix[t.id]?.solo)
  const song = {sections: api?.meta.sections, bars: api?.meta.bars}
  const {block} = usePlayBlock()
  const showWidgets = useShowWidgets()

  function gapCard(from: number, to: number, key: string) {
    const raw = code.slice(from, to)
    if (!raw.trim()) return null
    const lead = raw.match(/^\n+/)?.[0].length ?? 0
    const trail = raw.match(/\s+$/)?.[0].length ?? 0
    const start = from + lead, end = to - trail
    if (end <= start) return null
    const text = code.slice(start, end)
    return <section key={key} className="codeCard preamble">
      <div className="codeCardHead"><Icon name="code" size={15}/><span className="trackName">Shared code</span><span className="lineInfo">line {lineOf(code, start)}</span></div>
      <Editor value={text} flash={flash} base={start} live={live} onRun={onRun} onLive={onLive} firstLine={lineOf(code, start)} label="Shared code" song={song}
        onChange={next => replace(start, end, next)}/>
    </section>
  }

  return <div className="codeWrap">
  <div className="codeView">
    <div className="codeColumn">
      <div className="codeTools">
        {hasWidgets(code) && <ToggleButton className="widgetToggle" isSelected={showWidgets} onChange={setShowWidgets} label="Show sliders and scopes in the code"
          tooltip="Draw slider() calls as faders and scopes and piano rolls as live pictures, right in the code" shortcut="W"><Icon name="knobs" size={12}/>{showWidgets ? 'Hide' : 'Show'} sliders and scopes</ToggleButton>}
      </div>
      <SongVisuals/>
      {(preamble || tracks.length === 0) && <section className="codeCard preamble">
        <div className="codeCardHead"><Icon name="info" size={15}/><span className="trackName">Song</span><span className="lineInfo">Metadata and tempo</span></div>
        <Editor value={preamble} flash={flash} base={0} live={live} onRun={onRun} onLive={onLive} label="Song header" song={song}
          onChange={text => replace(0, preamble.length, text)}/>
      </section>}
      {tracks.map((t, idx) => {
        const m = eng.mix[t.id] ?? {}
        const muted = t.muted || m.mute || (anySolo && !m.solo)
        const text = code.slice(t.start, t.end)
        const between = idx > 0 ? gapCard(tracks[idx - 1].end, t.start, 'gap:' + idx) : null
        return <div key={t.id} style={{display: 'contents'}}>
          {between}
          <section data-drop-track={t.id} ref={n => { cards.current.set(t.id, n) }}
            className={'codeCard' + (selected === t.id ? ' selected' : '') + (muted ? ' muted' : '')} style={{'--c': HUE[t.hue]}}>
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
              label={t.name + ' code'} onFocus={() => onSelect(t.id)} onChange={next => replace(t.start, t.end, next)}/>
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
