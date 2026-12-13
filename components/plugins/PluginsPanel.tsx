'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useMemo, useState} from 'react'
import Icon from '../Icon'
import HelpLink from '../docs/HelpLink'
import {IconButton, Button, SearchField, Img, SegmentedControl, contextMenu} from '../ui'
import PluginSubmitSheet from '../github/PluginSubmitSheet'
import PluginReview from './PluginReview'
import PluginHelp from './PluginHelp'
import PluginFace from './Face'
import {useFolder, reviewFolderPlugin} from '../../lib/storage/folder'
import {matchesPlugin, PLUGIN_ROLES, pluginMethods} from '../../lib/extensions/manifest'
import {unitsIn} from '../../lib/extensions/pluginUi'
import {NATIVE_EFFECTS} from '../../lib/extensions/nativeEffects'
import {parseMeta, splitTracks} from '../../lib/song/parse'
import {PLUGIN_MIME, pluginCall, isInstrument} from '../../lib/extensions/pluginEdits'

const NATIVE = NATIVE_EFFECTS.map(e => ({...e, id: 'native:' + e.id, native: true as const}))
const GROUPS = [...new Set(NATIVE.map(e => e.group))]

const NOOP = () => {}
const PREVIEW = {id: '__preview', name: 'Preview'}

// A static preview when the plugin ships one: no face code or artwork to load.
function Thumb({m, priority}) {
  const unit = useMemo(() => m.params && !m.preview ? unitsIn('x' + pluginCall(m), [m])[0] : null, [m])
  if (m.preview) return <Img className="pluginThumb" src={m.preview.src} srcSet={m.preview.srcSet} sizes="264px"
    width={m.preview.width} height={m.preview.height} priority={priority} aria-hidden="true"/>
  if (!unit || !m.ui) return null
  return <div className="pluginThumb" aria-hidden="true">
    <PluginFace unit={unit} track={PREVIEW} code="" setCode={NOOP} mode="rack"/>
  </div>
}

export default function PluginsPanel({onDemo, onClose, code = '', selected, onAdd}) {
  const [list, setList] = useState([])
  const [submitting, setSubmitting] = useState(null)
  const folder = useFolder()
  // Only use validated metadata here. Folder JSON cannot supply a native
  // effect, a remote thumbnail or a face that runs while browsing.
  const local = useMemo(() => folder.plugins.map(({id, name, description, author, tags, provides, instruments, params, docs, state}) =>
    ({id, name, description, author, tags, provides, instruments, params, docs, state})), [folder.plugins])
  const [role, setRole] = useState('all')
  const [q, setQ] = useState('')
  useEffect(() => { fetch('/plugins.json').then(r => r.json()).then(setList).catch(() => setList([])) }, [])
  useEffect(() => installPluginDrop([...local.filter(p => p.state === 'allowed'), ...list, ...NATIVE], onAdd), [local, list, onAdd])
  const meta = useMemo(() => parseMeta(code), [code])
  const tracks = useMemo(() => splitTracks(code), [code])
  const target = tracks.find(t => t.id === selected)
  const usedOn = m => tracks.filter(t => (m.provides?.functions ?? []).some(f => code.slice(t.start, t.end).includes(`.${f}(`))).map(t => t.name)
  const methods = p => pluginMethods(p, role)
  const show = p => matchesPlugin(p, q) && (role === 'all' || methods(p).length > 0)
  const fromFolder = local.filter(show)
  const shown = list.filter(show)
  const natives = role === 'instrument' ? [] : NATIVE.filter(p => !q || [p.name, p.description, p.group, p.call(meta)].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  const drag = (e, p, fn?: string) => {
    e.dataTransfer.setData(PLUGIN_MIME, JSON.stringify({id: p.id, fn}))
    e.dataTransfer.setData('text/plain', pluginCall(p, fn, meta))
    e.dataTransfer.effectAllowed = 'copy'
    document.documentElement.classList.add('pluginDragging')
  }
  const undrag = () => document.documentElement.classList.remove('pluginDragging')
  const row = (p, i, fromDisk) => {
    const locked = fromDisk && p.state !== 'allowed'
    const choices = methods(p)
    const fn = !locked && choices[0]
    const used = usedOn(p)
    return <div key={p.id} className="pluginRow" draggable={!!fn}
      onDragStart={e => fn && drag(e, p, fn)} onDragEnd={undrag}
      {...(fromDisk ? contextMenu(() => [{label: 'Submit to the library…', onAction: () => setSubmitting(p)}], {label: p.name}) : {})}>
      {!fromDisk && <Thumb m={p} priority={i < 3}/>}
      <div className="pluginRowText">
        <b>{p.name} <PluginHelp plugin={p}/>
          {!fromDisk && p.demo && <Button small variant="quiet" className="pluginTry" onPress={() => onDemo(p.id)}>Try demo</Button>}
        </b>
        <small>{[...new Set(choices.map(f => isInstrument(p, f) ? 'Instrument' : 'Effect'))].join(' · ')}</small>
        {p.description && <span>{p.description}</span>}
        {fromDisk && <code>{fn ? pluginCall(p, fn) : `// @uses ${p.id}`}</code>}
        {fromDisk && <Button small variant="quiet" className="pluginSubmit" onPress={() => setSubmitting(p)}>Submit to the library…</Button>}
        {used.length > 0 && <small>On {used.join(', ')}</small>}
      </div>
      {locked && <PluginReview plugin={p} onReview={reviewFolderPlugin}/>}
      {fn && choices.map(f => <div className="pluginChoices" key={f}>
        {target && <Button className="pluginAdd" onPress={() => onAdd?.(target.id, p, f)}>
          {isInstrument(p, f) ? 'Use on ' : choices.length > 1 ? '.' + f + ' on ' : 'Add to '}{target.name}
        </Button>}
        {isInstrument(p, f) && <Button className="pluginAdd" onPress={() => onAdd?.(null, p, f)}><Icon name="plus" size={12}/>New track</Button>}
      </div>)}
    </div>
  }
  return <aside className="soundsPanel pluginsPanel" aria-label="Plugins">
    <div className="soundsPanelHead">
      <SearchField label="Search plugins" value={q} onChange={setQ}/>
      <a href="/plugins" className="catalogLink" target="_blank" rel="noopener" aria-label="Browse plugins in a new tab">Browse ↗</a>
      <IconButton label="Close plugins" tooltip="Close" onPress={onClose}><Icon name="close" size={14}/></IconButton>
    </div>
    <SegmentedControl className="segmented soundsPanelTabs" label="Plugin type" value={role} onChange={setRole} items={PLUGIN_ROLES}/>
    <p className="pluginsHint">Drag onto a track. Instruments replace the voice. Effects stack in order. <HelpLink to="effects" label="Effects and plugins"/></p>
    <div className="soundsPanelList pluginsList">
      {fromFolder.length > 0 && <section className="folderPlugins" aria-label="Folder plugins">
        <h3><Icon name="folder" size={14}/>{folder.name}</h3>
        {fromFolder.map((p, i) => row(p, i, true))}
      </section>}
      {shown.map((p, i) => row(p, i, false))}
      {natives.length > 0 && <section className="nativeFx" aria-label="Built into Strudel">
        <h3>Built into Strudel <HelpLink to="effects" label="Effects and plugins"/></h3>
        <p className="pluginsHint">Plain Strudel code: the song still plays anywhere Strudel runs.</p>
        {GROUPS.map(g => {
          const rows = natives.filter(e => e.group === g)
          return rows.length > 0 && <div key={g} className="nativeGroup">
            <h4>{g}</h4>
            {rows.map(e => <div key={e.id} className="nativeRow" draggable onDragStart={ev => drag(ev, e)} onDragEnd={undrag} title={e.description}>
              <div className="nativeText"><b>{e.name}</b><code>{e.call(meta)}</code><span>{e.description}</span></div>
              {target && <Button className="pluginAdd" onPress={() => onAdd?.(target.id, e)}><Icon name="plus" size={12}/>{target.name}</Button>}
            </div>)}
          </div>
        })}
      </section>}
    </div>
    {submitting && <PluginSubmitSheet plugin={submitting} onClose={() => setSubmitting(null)}/>}
  </aside>
}

function installPluginDrop(list, onAdd) {
  let marked = null
  const mark = el => { if (marked !== el) { marked?.classList.remove('soundDropTarget'); marked = el; el?.classList.add('soundDropTarget') } }
  const isPlugin = dt => [...(dt?.types ?? [])].includes(PLUGIN_MIME)
  const over = e => {
    if (!isPlugin(e.dataTransfer)) return
    const el = e.target.closest?.('[data-drop-track]')
    if (!el) return mark(null)
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
    mark(el)
  }
  const drop = e => {
    if (!isPlugin(e.dataTransfer)) return
    const el = e.target.closest?.('[data-drop-track]')
    mark(null)
    document.documentElement.classList.remove('pluginDragging')
    if (!el) return
    e.preventDefault()
    e.stopPropagation()
    let data = null
    try { data = JSON.parse(e.dataTransfer.getData(PLUGIN_MIME)) } catch {}
    const m = data && list?.find(p => p.id === data.id)
    if (m?.native || m?.provides?.functions?.includes(data.fn)) onAdd?.(el.dataset.dropTrack, m, data.fn)
  }
  const end = () => { mark(null); document.documentElement.classList.remove('pluginDragging') }
  addEventListener('dragover', over, true)
  addEventListener('drop', drop, true)
  addEventListener('dragend', end)
  return () => { removeEventListener('dragover', over, true); removeEventListener('drop', drop, true); removeEventListener('dragend', end); end() }
}
