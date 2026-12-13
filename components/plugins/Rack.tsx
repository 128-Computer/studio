'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// Share one rack per track across the arrangement, mixer, code cards and windows.
import {createContext, useContext, useMemo, useRef, type ReactNode} from 'react'
import type {Track} from '../../lib/contracts'
import {Button, Dialog, DialogTrigger} from 'react-aria-components'
import Icon from '../Icon'
import {HUE} from '../../lib/colors'
import {useManifests, unitsIn, openWindow, closeWindow, focusWindow, moveWindow, useWindows, undoEdit, canUndo} from '../../lib/extensions/pluginUi'
import {useNarrow} from '../../lib/useNarrow'
import PluginHelp from './PluginHelp'
import PluginFace from './Face'
import {toast} from 'sonner'
import {contextMenu, IconButton, Popover, Tooltip} from '../ui'
import {removePluginCall, togglePluginCall} from '../../lib/extensions/pluginEdits'
import css from './plugins.module.css'

export function removeUnit({code, setCode, onLive, t, u}) {
  const prev = code
  setCode(removePluginCall(code, t, u.call, u.plugin))
  onLive?.()
  toast(`Removed ${u.plugin.name ?? u.plugin.id} from ${t.name}`, {action: {label: 'Undo', onClick: () => { setCode(prev); onLive?.() }}})
}

export function toggleUnit({code, setCode, onLive, t, u}) {
  setCode(togglePluginCall(code, t, u.call))
  onLive?.()
}

const POWER = <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.2v4.3M3.4 3a4 4 0 1 0 5.2 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>

const label = u => (u.plugin.name ?? u.plugin.id) + (Object.keys(u.plugin.params).length > 1 ? ` · .${u.fn}()` : '')

type RackState = {
  code: string
  setCode: (next: string) => void
  onLive: () => void
  tracks: Track[]
  racks: Map<Track, ReturnType<typeof unitsIn>>
  ready: boolean
}
const Racks = createContext<RackState | null>(null)

// Inspect the source once per edit. Only mount the faces and their meters
// when a rack or an individual plugin window is open.
export function PluginRackProvider({code, setCode, onLive, tracks, evaluated, children}:
  Omit<RackState, 'racks' | 'ready'> & {evaluated: boolean, children: ReactNode}) {
  const manifests = useManifests(code, evaluated)
  const racks = useMemo(() => {
    const result: RackState['racks'] = new Map()
    if (manifests.length) for (const t of tracks) {
      const units = unitsIn(code.slice(t.start, t.end), manifests)
      if (units.length) result.set(t, units)
    }
    return result
  }, [code, tracks, manifests])
  const state = useMemo(() => ({code, setCode, onLive, tracks, racks, ready: manifests.length > 0}),
    [code, setCode, onLive, tracks, racks, manifests])
  return <Racks.Provider value={state}>{children}</Racks.Provider>
}

export function RackButton({t, onSelect, placement}: {
  t: Track, onSelect: (id: string) => void, placement: 'top' | 'right' | 'bottom start'
}) {
  const units = useContext(Racks).racks.get(t)
  if (!units) return null
  const off = units.every(u => u.off)
  const names = units.map(u => label(u) + (u.off ? ' (off)' : '')).join(' → ')
  return <DialogTrigger onOpenChange={open => { if (open) onSelect(t.id) }}>
    <Tooltip content={<span className={css.rackTip}>{names}</span>} placement={placement}>
      <Button className={css.rackButton} data-rack-trigger="" data-bypassed={off || undefined}
        aria-label={'Open plugin rack for ' + t.name + ', ' + names}>
        <Icon name="plug" size={14}/>
        {units.length > 1 && <span>{units.length}</span>}
      </Button>
    </Tooltip>
    <Popover className={css.rackPopover} placement={placement} isNonModal>
      <Dialog className={css.rackDialog} data-rack-dialog="" aria-label={'Plugin rack for ' + t.name}>
        {({close}) => <>
          <header><strong>{t.name}</strong><span>Plugins</span>
            <IconButton label="Close plugin rack" onPress={close}><Icon name="close" size={14}/></IconButton>
          </header>
          <RackUnits t={t} theme={HUE[t.hue]} onPopOut={close}/>
        </>}
      </Dialog>
    </Popover>
  </DialogTrigger>
}

export function RackUnits({t, theme, onPopOut = undefined}) {
  const {code, setCode, onLive, racks} = useContext(Racks)
  const units = racks.get(t)
  if (!units) return null
  return <div className={css.rack} aria-label={t.name + ' plugins'} role="group">
    {units.map(u => {
      const open = () => { onPopOut?.(); openWindow({track: t.id, unit: u.key, theme}) }
      const remove = () => removeUnit({code, setCode, onLive, t, u})
      const toggle = () => toggleUnit({code, setCode, onLive, t, u})
      const name = u.plugin.name ?? u.plugin.id
      return <div key={u.key} className={css.unit + (u.off ? ' ' + css.off : '')}
        {...contextMenu(() => [{label: 'Open in a window', onAction: open}, {label: u.off ? 'Turn on' : 'Turn off', onAction: toggle}, {label: `Remove ${name}`, danger: true, onAction: remove}], {label: label(u)})}>
        <div className={css.unitBar}>
          <input type="checkbox" role="switch" className="setSwitch small" checked={!u.off} onChange={toggle} aria-label={`${name} on ${t.name}`} title={u.off ? 'Turn on' : 'Turn off'}/>
          <span className={css.unitName}>{label(u)}</span>
          {u.off && <span className={css.unitState}>Off</span>}
          <span className={css.grow}/>
          <PluginHelp plugin={u.plugin}/>
          <button type="button" className={css.barButton} onClick={open} aria-label={`Open ${label(u)} on ${t.name} in a window`} title="Open in a window">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M7 1h4v4M11 1 6.5 5.5M5 2H2v8h8V7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <button type="button" className={css.barButton} onClick={remove} aria-label={`Remove ${label(u)} from ${t.name}`} title="Remove">
            <svg width="12" height="12" viewBox="0 0 13 13" aria-hidden="true"><path d="M2 3.5h9M5 3.5V2h3v1.5M3.5 3.5l.6 7.5h4.8l.6-7.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
        </div>
        <div className={css.unitFace} onDoubleClick={open}>
          <PluginFace unit={u} track={t} theme={theme} code={code} setCode={setCode} onLive={onLive} mode="rack"/>
        </div>
      </div>
    })}
  </div>
}

export function PluginChips({t, theme}) {
  const units = useContext(Racks).racks.get(t)
  if (!units) return null
  return <span className={css.chips}>
    {units.map(u => <button key={u.key} type="button" className={css.chip} style={{'--c': theme}}
      onClick={e => { e.stopPropagation(); openWindow({track: t.id, unit: u.key, theme}) }} title={`Open ${label(u)}`} aria-label={`Open ${label(u)} on ${t.name}`}>
      <i/>{u.plugin.name ?? u.plugin.id}
    </button>)}
  </span>
}

export function PluginWindows() {
  const wins = useWindows()
  const narrow = useNarrow()
  const {code, setCode, onLive, tracks, racks, ready} = useContext(Racks)
  if (!wins.length) return null
  const shown = narrow ? wins.slice().sort((a, b) => b.z - a.z).slice(0, 1) : wins
  return shown.map(w => {
    const t = tracks.find(x => x.id === w.track)
    const u = racks.get(t)?.find(x => x.key === w.unit)
    return <Win key={w.key} w={w} plugin={u?.plugin} narrow={narrow} title={u ? u.plugin.name ?? u.plugin.id : 'Plugin'} sub={t?.name ?? w.track}
      onRemove={u ? () => { closeWindow(w.key); removeUnit({code, setCode, onLive, t, u}) } : null}
      off={u?.off} onToggle={u ? () => { closeWindow(w.key); toggleUnit({code, setCode, onLive, t, u}) } : null}
      onUndo={() => { const next = undoEdit(); if (next != null) { setCode(next); onLive?.() } }}>
      {u ? <PluginFace unit={u} track={t} theme={w.theme} code={code} setCode={setCode} onLive={onLive} mode={narrow ? 'sheet' : 'window'} maxScale={narrow ? 1 : 1.25}/>
        : ready || !t ? <p className={css.gone}>This plugin isn't on {t?.name ?? w.track} any more.</p> : null}
    </Win>
  })
}

function Win({w, plugin, narrow, title, sub, children, onUndo, onRemove, onToggle, off}) {
  const el = useRef(null)
  const drag = e => {
    if (narrow || e.button !== 0 || e.target.closest('button, a')) return
    focusWindow(w.key)
    const x0 = e.clientX - w.x, y0 = e.clientY - w.y
    const node = el.current
    e.currentTarget.setPointerCapture(e.pointerId)
    let x = w.x, y = w.y
    const move = ev => {
      x = Math.max(-node.offsetWidth + 80, Math.min(innerWidth - 80, ev.clientX - x0))
      y = Math.max(0, Math.min(innerHeight - 32, ev.clientY - y0))
      node.style.left = x + 'px'; node.style.top = y + 'px'
    }
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); moveWindow(w.key, x, y) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  return <div ref={el} className={css.window} style={{left: w.x, top: w.y, zIndex: 60 + w.z, '--c': w.theme}} role="dialog" aria-modal="false" aria-label={`${title} on ${sub}`}
    onPointerDown={() => focusWindow(w.key)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); closeWindow(w.key) } }}>
    <header className={css.titlebar} onPointerDown={drag}>
      <i/>{title}<span>{sub}</span><span className={css.grow}/>
      {plugin && <PluginHelp plugin={plugin}/>}
      <button type="button" className={css.winButton} onClick={onUndo} disabled={!canUndo()} aria-label="Undo plugin edit" title="Undo (⌘Z)">
        <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true"><path d="M4.5 2 1.5 5l3 3M2 5h6a3.5 3.5 0 0 1 0 7H5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>
      {onToggle && <button type="button" className={css.winButton} onClick={onToggle} aria-pressed={!off} aria-label={off ? `Turn on ${title}` : `Turn off ${title}`} title={off ? 'Turn on' : 'Turn off'}>{POWER}</button>}
      {onRemove && <button type="button" className={css.winButton} onClick={onRemove} aria-label={`Remove ${title} from ${sub}`} title="Remove from track">
        <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true"><path d="M2 3.5h9M5 3.5V2h3v1.5M3.5 3.5l.6 7.5h4.8l.6-7.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>}
      <button type="button" className={css.winButton} onClick={() => closeWindow(w.key)} aria-label={`Close ${title}`} title="Close">
        <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true"><path d="M1.5 1.5l8 8M9.5 1.5l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
      </button>
    </header>
    <div className={css.winBody}>{children}</div>
  </div>
}
