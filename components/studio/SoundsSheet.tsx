'use client'
import {useEffect, useRef, useState} from 'react'
import {PACKS} from '../../lib/extensions/packs'
import * as us from '../../lib/storage/userSamples'
import Icon from '../Icon'
import {SoundBrowser, SongSounds, PluginList} from '../sounds/SoundBrowser'
import {Sheet as UISheet, Button, IconButton} from '../ui'

export default function SoundsSheet({onClose}) {
  useEffect(() => () => us.stopPreview(), [])
  return <UISheet label="Sounds" className="soundsSheet" onClose={onClose}>
    <h2>Sounds</h2>
    <p>Every song can use these by name.</p>
    <SongSounds/>
    <SoundBrowser/>
    <YourSounds/>
    <PluginList/>
    <h3 className="soundsHeading">Always loaded</h3>
    <div className="packs">
      {PACKS.map(p => <div className="pack" key={p.id}>
        <b>{p.name}</b>
        <small>{p.sounds}</small>
        <small>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.license}</a> : p.license}</small>
      </div>)}
    </div>
    <footer><Button variant="primary" onPress={onClose}>Done</Button></footer>
  </UISheet>
}

function useUserSounds() {
  const [, setV] = useState(0)
  useEffect(() => {
    const off = us.subscribe(s => setV(s.version))
    if (!us.getState().loaded) us.refresh().catch(() => {})
    return off
  }, [])
  return us.getState()
}

function YourSounds() {
  const s = useUserSounds()
  const [over, setOver] = useState(false)
  const files = useRef(null), folder = useRef(null)
  const run = p => p.catch(() => {}) // errors arrive in state.last
  const total = us.totalBytes()
  return <section className="yourSounds" aria-label="Your sounds">
    <h3 className="soundsHeading">Your sounds <small>Kept in this browser</small></h3>
    <div className={'dropZone' + (over ? ' over' : '')}
      onDragOver={e => { if (us.dragHasAudio(e.dataTransfer)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true) } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) }}
      onDrop={e => { e.preventDefault(); setOver(false); run(us.importDrop(e.dataTransfer)) }}>
      <Icon name="folder" size={22}/>
      <b>Drop audio files or a folder</b>
      <small>WAV, MP3, OGG, FLAC, AIFF or M4A, up to 50 MB each. A folder becomes a pack; its subfolders become sounds.</small>
      <div className="dropActions">
        <Button onPress={() => files.current.click()}>Choose files…</Button>
        <Button variant="quiet" className="dropFolder" onPress={() => folder.current.click()}>Choose folder…</Button>
      </div>
      <input ref={files} type="file" multiple accept={us.ACCEPT} hidden onChange={e => { run(us.importFiles(e.target.files)); e.target.value = '' }}/>
      <input ref={folder} type="file" multiple hidden webkitdirectory="" onChange={e => { run(us.importFiles(e.target.files)); e.target.value = '' }}/>
    </div>
    <Status s={s}/>
    {s.packs.map(p => <UserPack key={p.id} pack={p}/>)}
    {s.packs.length > 0 && <small className="yourSoundsFoot">{(total / 1024 / 1024).toFixed(1)} MB of {us.MAX_TOTAL / 1024 / 1024} MB. Songs that use these only play them in this browser.</small>}
  </section>
}

function Status({s}) {
  if (s.busy) return <div className="importStatus" role="status">Importing {s.busy.done} of {s.busy.total}…</div>
  const l = s.last
  if (!l) return null
  if (l.error) return <div className="importStatus err" role="alert">{l.error}</div>
  return <div className="importStatus ok" role="status">
    Added {l.files} file{l.files === 1 ? '' : 's'} to {l.packs.map(p => `“${p}”`).join(', ')}.
    {l.skipped?.length > 0 && <> Skipped {l.skipped.length}: {l.skipped.slice(0, 3).map(x => `${x.name} (${x.reason})`).join('; ')}{l.skipped.length > 3 ? '…' : ''}</>}
  </div>
}

function Copy({text, label = undefined}) {
  const [done, setDone] = useState(false)
  return <Button variant="plain" className="snippet" tooltip="Copy" onPress={() => {
    navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1200) }, () => {})
  }}><code>{text}</code><span>{done ? 'Copied' : label ?? <Icon name="copy" size={13}/>}</span></Button>
}

function Rename({value, onSave, onDone}) {
  const [v, setV] = useState(value)
  const [err, setErr] = useState('')
  const save = async () => {
    if (v.trim() === value || !v.trim()) return onDone()
    try { await onSave(v); onDone() } catch (e) { setErr(e.message) }
  }
  return <span className="renameField">
    <input autoFocus value={v} aria-label="New name" onChange={e => { setV(e.target.value); setErr('') }}
      onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); onDone() } }}
      onBlur={save}/>
    {err && <small className="err">{err}</small>}
  </span>
}

function Confirm({label, onConfirm}) {
  const [armed, setArmed] = useState(false)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t) }, [armed])
  return armed
    ? <Button variant="quiet" className="confirmDelete" onPress={onConfirm} autoFocus>Delete</Button>
    : <IconButton label={label} tooltip="Delete" onPress={() => setArmed(true)}><Icon name="close" size={14}/></IconButton>
}

function UserPack({pack}) {
  const [renaming, setRenaming] = useState(false)
  const count = pack.sounds.length
  return <div className="userPack">
    <div className="userPackHead">
      {renaming
        ? <Rename value={pack.name} onSave={n => us.renamePack(pack.id, n)} onDone={() => setRenaming(false)}/>
        : <b>{pack.name}</b>}
      <small>{count} sound{count === 1 ? '' : 's'}</small>
      <span className="grow"/>
      <Copy text={`.bank("${pack.name}")`}/>
      <IconButton label={`Rename pack ${pack.name}`} tooltip="Rename" onPress={() => setRenaming(true)}><Icon name="pencil" size={14}/></IconButton>
      <Confirm label={`Delete pack ${pack.name}`} onConfirm={() => us.deletePack(pack.id)}/>
    </div>
    <ul>{pack.sounds.map(s => <UserSound key={s.name} pack={pack} sound={s}/>)}</ul>
  </div>
}

function UserSound({pack, sound}) {
  const [renaming, setRenaming] = useState(false)
  const [next, setNext] = useState(0)
  const st = us.getState().status[pack.id + '/' + sound.name]
  const n = sound.files.length
  const dur = sound.files[0]?.duration
  const play = i => { us.preview(sound.files[i]); setNext((i + 1) % n) }
  return <li className="userSound">
    <IconButton label={`Preview ${sound.name}`} tooltip={n > 1 ? `Preview variant ${next}` : 'Preview'} onPress={() => play(next)}><Icon name="play" size={14}/></IconButton>
    <span className="userSoundName">
      {renaming
        ? <Rename value={sound.name} onSave={v => us.renameSound(pack.id, sound.name, v)} onDone={() => setRenaming(false)}/>
        : <Copy text={us.snippetFor(pack, sound)}/>}
      <small>
        {n > 1 ? `${n} variants, :0 to :${n - 1}` : sound.files[0]?.name}
        {dur != null && n === 1 ? ` · ${dur < 10 ? dur.toFixed(2) : Math.round(dur)}s` : ''}
        {st?.reason === 'built-in' && ` · "${sound.name}" is a built-in sound, so use ${pack.name}_${sound.name}`}
        {st?.reason === 'pack' && ` · another pack has "${sound.name}"`}
      </small>
    </span>
    <IconButton label={`Rename ${sound.name}`} tooltip="Rename" onPress={() => setRenaming(true)}><Icon name="pencil" size={14}/></IconButton>
    <Confirm label={`Delete ${sound.name}`} onConfirm={() => us.deleteSound(pack.id, sound.name)}/>
  </li>
}
