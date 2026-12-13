// SPDX-License-Identifier: GPL-3.0-or-later
'use client'
import {useEffect, useMemo, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import * as us from '../../lib/storage/userSamples'
import Icon from '../Icon'
import {Button, IconButton, SearchField} from '../ui'

const SOURCES = [['all', 'All'], ['pack', '128 packs'], ['yours', 'Yours'], ['machine', 'Drum machines'], ['dirt', 'Dirt'], ['synth', 'Synths']]
const LIMIT = 80
const licence = id => id && id.replace(/LicenseRef-128-Original/g, 'original').replace(/LicenseRef-PublicDomain/g, 'public domain').replace(/LicenseRef-Private/g, 'private').replace(/LicenseRef-Unknown/g, 'licence unknown').replace(/ AND /g, ' + ')

let indexPromise
const loadIndex = () => indexPromise ??= fetch('/sounds.json').then(r => r.ok ? r.json() : null).catch(() => null)

function useIndex() {
  const [index, setIndex] = useState(null)
  useEffect(() => { let live = true; loadIndex().then(i => live && setIndex(i)); return () => { live = false } }, [])
  return index
}

function rowsFrom(index, map) {
  const rows = [], packKeys = new Set()
  for (const p of index?.packs ?? []) for (const s of p.sounds) {
    packKeys.add(`${p.bank}_${s.short}`.toLowerCase()); packKeys.add(s.name.toLowerCase())
    rows.push({id: `p/${p.id}/${s.name}`, label: s.short, call: s.call, kind: 'pack', source: p.name, role: s.role, variants: s.variants, pitched: !!s.notes, pack: p.id, key: `${p.bank}_${s.short}`, license: licence(p.spdx)})
  }
  for (const [key, v] of Object.entries<{data?: {samples?: object, tag?: string, type?: string}}>(map)) {
    if (packKeys.has(key)) continue
    const d = v?.data ?? {}
    const variants = Array.isArray(d.samples) ? d.samples.length : d.samples ? Object.keys(d.samples).length : 1
    const pitched = d.samples && !Array.isArray(d.samples)
    if (d.tag === 'user') {
      if (!key.includes('_')) continue
      const [bank, ...rest] = key.split('_')
      rows.push({id: 'u/' + key, label: rest.join('_'), call: `s("${rest.join('_')}").bank("${bank}")`, kind: 'yours', source: `Yours · ${bank}`, variants, key})
    } else if (d.type === 'synth') rows.push({id: 's/' + key, label: key, call: `note("c3 e3 g3").s("${key}")`, kind: 'synth', source: 'Synth', variants: 1, pitched: true, key})
    else if (d.type === 'sample' && key.includes('_')) {
      const i = key.indexOf('_'), bank = key.slice(0, i), name = key.slice(i + 1)
      rows.push({id: 'm/' + key, label: name, call: `s("${name}").bank("${bank}")`, kind: 'machine', source: bank, variants, pitched, key})
    } else if (d.type === 'sample') rows.push({id: 'd/' + key, label: key, call: `s("${key}")`, kind: 'dirt', source: key === 'piano' ? 'Salamander piano' : 'Dirt samples', variants, pitched, key})
  }
  return rows
}

export function SoundBrowser() {
  const index = useIndex()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [version, setVersion] = useState(0)
  const [playing, setPlaying] = useState(null)
  useEffect(() => {
    const {webaudio, sounds} = engine.internals()
    if (!webaudio) engine.init().then(() => setVersion(v => v + 1)).catch(() => {})
    sounds?.then(() => setVersion(v => v + 1))
    const off = us.subscribe(() => setVersion(v => v + 1))
    return off
  }, [])
  const rows = useMemo(() => rowsFrom(index, engine.internals().webaudio?.soundMap.get() ?? {}), [index, version])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = rows.filter(r => (kind === 'all' || r.kind === kind) && words.every(w => `${r.label} ${r.source} ${r.role ?? ''} ${r.call}`.toLowerCase().includes(w)))
  const counts = Object.fromEntries(SOURCES.map(([k]) => [k, k === 'all' ? rows.length : rows.filter(r => r.kind === k).length]))

  async function audition(r, n = 0) {
    setPlaying(r.id)
    try {
      const {webaudio} = engine.internals()
      if (r.pack && !webaudio?.soundMap.get()[r.key.toLowerCase()]) await window.pack(r.pack)
      await engine.audition(r.pitched ? {s: r.key, note: r.kind === 'synth' ? 'c3' : 'c4', duration: .6} : {s: r.key, n, duration: 1})
    } catch (e) { console.warn('[128] Could not play', r.key, e) }
    setTimeout(() => setPlaying(p => p === r.id ? null : p), 600)
  }

  return <section className="soundBrowser" aria-label="Find a sound">
    <h3 className="soundsHeading">Find a sound <small>{rows.length ? `${rows.length} sounds` : 'Loading…'}</small></h3>
    <SearchField label="Search sounds" placeholder="Search: kick, 909, pad, harp…" value={query} onChange={setQuery}/>
    <div className="soundKinds" role="group" aria-label="Source">
      {SOURCES.map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{label}<small>{counts[k]}</small></button>)}
    </div>
    <ul className="soundRows">
      {shown.slice(0, LIMIT).map(r => <li key={r.id} className="soundRow">
        <IconButton label={`Play ${r.label}`} tooltip="Play" onPress={() => audition(r)}><Icon name={playing === r.id ? 'pause' : 'play'} size={14}/></IconButton>
        <span className="soundRowName">
          <SnippetCopy text={r.call}/>
          <small>{[r.source, r.role !== 'other' && r.role, r.variants > 1 && `${r.variants} ${r.pitched ? 'notes' : 'variants'}`, r.license].filter(Boolean).join(' · ')}</small>
        </span>
      </li>)}
    </ul>
    {shown.length > LIMIT && <small className="soundMore">{shown.length - LIMIT} more. Keep typing to narrow it down.</small>}
    {!shown.length && rows.length > 0 && <small className="soundMore">Nothing called that. Try a role like kick, hat, pad or vox.</small>}
  </section>
}

function SnippetCopy({text}) {
  const [done, setDone] = useState(false)
  return <Button variant="plain" className="snippet" tooltip="Copy" onPress={() => {
    navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1200) }, () => {})
  }}><code>{text}</code><span>{done ? 'Copied' : <Icon name="copy" size={13}/>}</span></Button>
}

export function SongSounds() {
  const [list, setList] = useState([])
  useEffect(() => {
    let controller: AbortController
    const refresh = () => {
      controller?.abort()
      controller = new AbortController()
      const {signal} = controller
      engine.usedSounds(signal).then(rows => { if (!signal.aborted) setList(rows) })
    }
    const off = engine.subscribe(type => { if (type === 'load') refresh() })
    refresh()
    return () => { controller.abort(); off() }
  }, [])
  if (!list.length) return null
  const missing = list.filter(s => !s.ok).length
  return <section className="songSounds" aria-label="Sounds in this song">
    <h3 className="soundsHeading">In this song <small>{list.length} sounds{missing ? `, ${missing} not found` : ''}</small></h3>
    <ul className="soundRows">
      {list.map(s => <li key={s.key} className={'soundRow' + (s.ok ? '' : ' missing')}>
        <span className="soundRowName">
          <SnippetCopy text={s.call}/>
          <small>{s.ok ? s.tracks.join(', ') : `Not found. Used by ${s.tracks.join(', ')}. Check the name, or add its pack with // @uses.`}</small>
        </span>
      </li>)}
    </ul>
  </section>
}

export function PluginList() {
  const index = useIndex()
  const plugins = index?.plugins ?? []
  if (!plugins.length) return null
  return <section className="pluginList" aria-label="Plugins">
    <h3 className="soundsHeading">Plugins <small>Add to a song's header</small></h3>
    <ul className="soundRows">
      {plugins.map(p => <li key={p.id} className="soundRow">
        <span className="soundRowName">
          <SnippetCopy text={`// @uses ${p.id}`}/>
          <small>{p.name} {p.version}. {p.description}</small>
        </span>
      </li>)}
    </ul>
  </section>
}
