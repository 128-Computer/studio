// SPDX-License-Identifier: AGPL-3.0-or-later
'use client'
import {useEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'
import * as engine from '../../lib/audio/engine'
import * as us from '../../lib/storage/userSamples'
import {SOUND_MIME, getSoundIndex, onSoundIndex, loadManifest, soundPayload, readSoundDrag, isSoundDrag} from '../../lib/extensions/sounds'
import Icon from '../Icon'
import HelpLink from '../docs/HelpLink'
import {Button, IconButton, SearchField, SegmentedControl} from '../ui'
import FreesoundTab from './FreesoundTab'

const ROW = 44
const label = r => r.group === 'gm' ? r.name.slice(3).replace(/_/g, ' ').replace(/^./, s => s.toUpperCase()) : r.name
const fontLabel = name => name.replace(/^\d+_/, '').replace(/_(?:sf2_)?file$/, '').replace(/_/g, ' ')
const TABS = [{id: 'library', label: 'Library', icon: <Icon name="library" size={13}/>}, {id: 'freesound', label: 'Freesound', icon: <Icon name="freesound" size={13}/>}]
const KINDS: [string, string][] = [['all', 'All'], ['drums', 'Drums'], ['melodic', 'Melodic'], ['fx', 'FX'], ['yours', 'Yours']]
const GROUPS = [['all', 'All sources'], ['pack', '128 packs'], ['folder', 'Folder samples'], ['machine', 'Drum machines'], ['dirt', 'Dirt samples'], ['synth', 'Synths'], ['gm', 'General MIDI'], ['vcsl', 'VCSL'], ['uzu', 'Uzu drums'], ['wavetable', 'Wavetables'], ['mridangam', 'Mridangam'], ['yours', 'Your sounds']]
const credits = r => [r.call, r.source, r.license && 'Licence: ' + r.license, r.credit && 'Credit: ' + r.credit, r.url && 'Source: ' + r.url].filter(Boolean).join('\n')

function useSoundRows() {
  const [, setV] = useState(0)
  useEffect(() => {
    const bump = () => setV(v => v + 1)
    const offs = [onSoundIndex(bump), us.subscribe(bump)]
    loadManifest()
    const {sounds} = engine.internals()
    if (sounds) sounds.then(bump); else engine.init().then(() => engine.internals().sounds?.then(bump)).catch(() => {})
    return () => offs.forEach(f => f())
  }, [])
  return getSoundIndex()
}

const lengthLabel = r => r.seconds ? `${r.seconds < 10 ? r.seconds.toFixed(1) : Math.round(r.seconds)}s`
  : r.variants > 1 ? `${r.variants} ${r.group === 'gm' ? 'presets' : r.pitched ? 'notes' : 'takes'}` : ''

export default function SoundsPanel({actions, onClose, onManage}) {
  const rows = useSoundRows()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [group, setGroup] = useState('all')
  const [top, setTop] = useState(0)
  const [height, setHeight] = useState(600)
  const [playing, setPlaying] = useState(null)
  const [chosen, choose] = useState('')
  const [preset, setPreset] = useState(0)
  const auditionId = useRef(0)
  const [tab, setTab] = useState('library')
  const list = useRef(null), file = useRef(null)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = useMemo(() => rows.filter(r => (kind === 'all' || r.kind === kind || (kind === 'yours' && r.group === 'yours')) && (group === 'all' || r.group === group)
    && words.every(w => `${r.name} ${r.bank ?? ''} ${r.source} ${r.role} ${(r.tags ?? []).join(' ')}`.toLowerCase().includes(w))), [rows, kind, group, query]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = list.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [tab])
  useEffect(() => { list.current?.scrollTo(0, 0); setTop(0) }, [query, kind, group])
  useEffect(() => installSoundDrop(actions), [actions])

  const active = chosen && shown.find(r => r.id === chosen)
  const payload = r => soundPayload(r, r.id === chosen ? preset : 0)
  const select = r => {
    if (chosen !== r.id) { choose(r.id); setPreset(0) }
  }
  async function audition(r, n = payload(r).preset ?? 0) {
    select(r)
    const id = ++auditionId.current
    setPlaying(r.id)
    try {
      const map = engine.internals().webaudio?.soundMap.get()
      if (r.pack && !(map?.[r.key] ?? map?.[r.key?.toLowerCase?.()])) await window.pack(r.pack)
      await engine.audition(r.pitched ? {s: r.key, n, note: r.group === 'synth' ? 'c3' : 'c4', duration: .6} : {s: r.key, duration: 1}, () => id === auditionId.current)
    } catch (e) { toast.error(`Couldn't play ${r.name}`, {description: String(e?.message ?? e)}) }
    setTimeout(() => { if (id === auditionId.current) setPlaying(null) }, 700)
  }

  const first = Math.max(0, Math.floor(top / ROW) - 6)
  const last = Math.min(shown.length, Math.ceil((top + height) / ROW) + 6)

  useEffect(() => () => { auditionId.current++ }, [])
  function keyDown(e) {
    if (e.target.tagName === 'BUTTON') return
    const i = Number(e.target.closest?.('[data-i]')?.dataset.i)
    if (Number.isNaN(i)) return
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.key === ' ' ? audition(shown[i]) : actions?.addSound(payload(shown[i])) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const j = Math.max(0, Math.min(shown.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))
      const el = list.current
      if (j * ROW < el.scrollTop) el.scrollTop = j * ROW
      else if ((j + 1) * ROW > el.scrollTop + el.clientHeight) el.scrollTop = (j + 1) * ROW - el.clientHeight
      requestAnimationFrame(() => el.querySelector(`[data-i="${j}"]`)?.focus())
    }
  }

  const tabs = <SegmentedControl className="segmented soundsPanelTabs" label="Sound source" value={tab} onChange={setTab} items={TABS}/>
  if (tab === 'freesound') return <aside className="soundsPanel" aria-label="Sounds">
    {tabs}
    <FreesoundTab actions={actions} onClose={onClose}/>
  </aside>

  return <aside className="soundsPanel" aria-label="Sounds">
    {tabs}
    <div className="soundsPanelHead">
      <SearchField label="Search sounds" value={query} onChange={setQuery}
        onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); list.current?.querySelector('[data-i]')?.focus() } }}/>
      <HelpLink to="sounds" label="Your sounds"/>
      <a href="/sounds" className="catalogLink" target="_blank" rel="noopener" aria-label="Browse sounds in a new tab">Browse ↗</a>
      <IconButton label="Close sounds" tooltip="Close" onPress={onClose}><Icon name="close" size={14}/></IconButton>
    </div>
    <div className="soundsPanelChips" role="group" aria-label="Kind">
      {KINDS.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}
    </div>
    <div className="soundSourceFilter">
      <select className="studioSelect" value={group} onChange={e => setGroup(e.target.value)} aria-label="Source">
        {GROUPS.map(([g, l]) => <option key={g} value={g}>{l}</option>)}
      </select>
      <span>{shown.length} {shown.length === 1 ? 'sound' : 'sounds'}</span>
    </div>
    <div className="soundsPanelList" ref={list} onScroll={e => setTop(e.currentTarget.scrollTop)} onKeyDown={keyDown} role="list">
      <div style={{height: shown.length * ROW, position: 'relative'}}>
        {shown.slice(first, last).map((r, k) => {
          const i = first + k
          return <div key={r.id} role="listitem" tabIndex={0} data-i={i} onFocus={() => select(r)} onClick={() => select(r)}
            className={'soundsPanelRow' + (chosen === r.id ? ' selected' : '') + (playing === r.id ? ' playing' : '')} style={{top: i * ROW}}
            draggable onDragStart={e => {
              e.dataTransfer.setData(SOUND_MIME, JSON.stringify(payload(r)))
              e.dataTransfer.setData('text/plain', payload(r).call)
              e.dataTransfer.effectAllowed = 'copy'
              document.documentElement.classList.add('soundDragging')
            }}
            onDragEnd={() => document.documentElement.classList.remove('soundDragging')}
            onDoubleClick={e => { if (e.target instanceof Element && !e.target.closest('button')) actions?.addSound(payload(r)) }}>
            <button type="button" className="soundsPanelPlay" tabIndex={-1} aria-label={`Play ${r.name}`} onClick={() => audition(r)}><Icon name={playing === r.id ? 'pause' : 'play'} size={12}/></button>
            <span className="soundsPanelName" title={credits(r)}>
              <b>{label(r)}</b>
              {r.unlicensed ? <em className="soundsPanelFlag" title="No licence recorded: check before you publish a song with it">no licence</em>
                : <small>{r.source}</small>}
              <small className="soundLength">{lengthLabel(r)}</small>
            </span>
            <button type="button" className="soundsPanelAdd" tabIndex={-1} aria-label={`Add ${r.name} as a new track`} title="Add as a new track" onClick={() => actions?.addSound(payload(r))}><Icon name="plus" size={12}/></button>
          </div>
        })}
      </div>
      {!shown.length && <div className="soundsPanelEmpty">{rows.length ? <>
        <p>No sounds match.</p>
        <Button small onPress={() => { setQuery(''); setKind('all'); setGroup('all') }}>Clear filters</Button>
      </> : 'Loading sounds…'}</div>}
    </div>
    {active && <section className="soundDetails" aria-label="Sound details">
      <div className="soundDetailHead">
        <strong>{label(active)}</strong>
        <IconButton label="Hide sound details" onPress={() => choose('')}><Icon name="close" size={12}/></IconButton>
      </div>
      {active.presets && <label>Preset
        <select className="studioSelect" aria-label="Soundfont preset" value={preset} onChange={e => setPreset(Number(e.target.value))}>
          {active.presets.map((font, i) => <option key={i} value={i}>{i} · {fontLabel(font)}</option>)}
        </select>
      </label>}
      <div className="soundDetailActions">
        <Button small onPress={() => audition(active)}><Icon name="play" size={11}/>Preview</Button>
        <Button small variant="primary" onPress={() => actions?.addSound(payload(active))}><Icon name="plus" size={12}/>Add track</Button>
      </div>
      <details className="soundInfo">
        <summary>Code and credits</summary>
        <div className="soundDetailCall">
          <code>{payload(active).call}</code>
          <IconButton label="Copy sound code" tooltip="Copy sound code" onPress={async () => {
            try {
              const snippet = [active.pack && '// @uses ' + active.pack, payload(active).call].filter(Boolean).join('\n')
              await navigator.clipboard.writeText(snippet)
              toast.success('Sound code copied')
            } catch { toast.error('Could not copy. Select the sound code to copy it.') }
          }}><Icon name="copy" size={13}/></IconButton>
        </div>
        <small>{active.presets ? 'WebAudioFont via Strudel' : active.credit || active.source}
          {active.url && /^https:\/\//.test(active.url) && <> · <a href={active.url} target="_blank" rel="noopener noreferrer">Source ↗</a></>}
          {active.license && <span>{active.license}</span>}
        </small>
      </details>
    </section>}
    <div className="soundsPanelFoot">
      <button type="button" onClick={() => file.current?.click()}><Icon name="plus" size={12}/>Add your sounds</button>
      <button type="button" onClick={onManage}>Manage</button>
      <input ref={file} type="file" multiple accept={us.ACCEPT} hidden onChange={e => { us.importFiles(e.target.files).catch(() => {}); e.target.value = '' }}/>
    </div>
  </aside>
}

// Sounds dragged from the panel: onto a track's row offers to swap its sound;
// anywhere else in the arrangement adds a new track. The code editor handles
// its own drops.
function installSoundDrop(actions) {
  let target = null
  const mark = el => { if (target !== el) { target?.classList.remove('soundDropTarget'); target = el; el?.classList.add('soundDropTarget') } }
  const over = e => {
    if (!isSoundDrag(e.dataTransfer) || e.target.closest?.('.editor, .soundsPanel') || !e.target.closest?.('.surface')) return mark(null)
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    mark(e.target.closest('.trackRow[data-track]') ?? e.target.closest('.surface'))
  }
  const drop = e => {
    if (!isSoundDrag(e.dataTransfer) || e.target.closest?.('.editor, .soundsPanel') || !e.target.closest?.('.surface')) return
    e.preventDefault()
    const sound = readSoundDrag(e.dataTransfer)
    const row = e.target.closest('.trackRow[data-track]')
    mark(null)
    document.documentElement.classList.remove('soundDragging')
    if (!sound || !actions) return
    if (row) {
      const id = row.dataset.track
      toast(`Swap ${id}'s sound for ${sound.name}?`, {action: {label: 'Swap', onClick: () => actions.swapSound(id, sound)}, cancel: {label: 'New track', onClick: () => actions.addSound(sound)}})
    } else actions.addSound(sound)
  }
  const end = () => { mark(null); document.documentElement.classList.remove('soundDragging') }
  addEventListener('dragover', over)
  addEventListener('drop', drop)
  addEventListener('dragend', end)
  return () => { removeEventListener('dragover', over); removeEventListener('drop', drop); removeEventListener('dragend', end); end() }
}
