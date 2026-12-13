'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useMemo, useState} from 'react'
import Icon from '../Icon'
import HelpLink from '../docs/HelpLink'
import {IconButton, Button, SearchField, Img} from '../ui'
import PluginHelp from './PluginHelp'
import PluginFace from './Face'
import {unitsIn} from '../../lib/extensions/pluginUi'
import {NATIVE_EFFECTS} from '../../lib/extensions/nativeEffects'
import {parseMeta, splitTracks} from '../../lib/song/parse'
import {PLUGIN_MIME, pluginCall} from '../../lib/extensions/pluginEdits'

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

export default function PluginsPanel({onClose, code = '', selected, onAdd}) {
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  useEffect(() => { fetch('/plugins.json').then(r => r.json()).then(setList).catch(() => setList([])) }, [])
  useEffect(() => installPluginDrop([...(list ?? []), ...NATIVE], onAdd), [list, onAdd])
  const meta = useMemo(() => parseMeta(code), [code])
  const tracks = useMemo(() => splitTracks(code), [code])
  const target = tracks.find(t => t.id === selected)
  const usedOn = m => tracks.filter(t => (m.provides?.functions ?? []).some(f => code.slice(t.start, t.end).includes(`.${f}(`))).map(t => t.name)
  const match = p => !q || (p.name + ' ' + p.description + ' ' + (p.tags ?? []).join(' ') + ' ' + (p.group ?? '') + ' ' + (p.native ? p.call(meta) : '')).toLowerCase().includes(q.toLowerCase())
  const shown = (list ?? []).filter(match)
  const natives = NATIVE.filter(match)
  const drag = (e, p, fn?: string) => {
    e.dataTransfer.setData(PLUGIN_MIME, JSON.stringify({id: p.id, fn}))
    e.dataTransfer.setData('text/plain', pluginCall(p, fn, meta))
    e.dataTransfer.effectAllowed = 'copy'
    document.documentElement.classList.add('pluginDragging')
  }
  const undrag = () => document.documentElement.classList.remove('pluginDragging')
  return <aside className="soundsPanel pluginsPanel" aria-label="Plugins">
    <div className="soundsPanelHead">
      <SearchField label="Search plugins" value={q} onChange={setQ}/>
      <a href="/plugins" className="catalogLink" target="_blank" rel="noopener" aria-label="Browse plugins in a new tab">Browse ↗</a>
      <IconButton label="Close plugins" tooltip="Close" onPress={onClose}><Icon name="close" size={14}/></IconButton>
    </div>
    <p className="pluginsHint">{target ? <>Drag onto a track, or add to <b>{target.name}</b>. Plugins stack in order.</> : 'Drag a plugin onto a track. Drop several to stack them.'} <HelpLink to="effects" label="Effects and plugins"/></p>
    <div className="soundsPanelList pluginsList">
      {list && shown.map((p, i) => {
        const fn = p.provides?.functions?.[0]
        const used = usedOn(p)
        return <div key={p.id} className="pluginRow" draggable={!!fn}
          onDragStart={e => fn && drag(e, p, fn)} onDragEnd={undrag}>
          <Thumb m={p} priority={i < 3}/>
          <div className="pluginRowText">
            <b>{p.name} <PluginHelp plugin={p}/></b>
            <span>{p.description}</span>
            {used.length > 0 && <small>On {used.join(', ')}</small>}
          </div>
          {fn && target && <Button className="pluginAdd" onPress={() => onAdd?.(target.id, p, fn)}><Icon name="plus" size={12}/>{target.name}</Button>}
        </div>
      })}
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
