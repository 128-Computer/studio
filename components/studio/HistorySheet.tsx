'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useCallback, useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'
import {Button, Sheet} from '../ui'
import {historyTarget, isFolderId} from '../../lib/storage/folder'
import {versions, type Version} from '../../lib/storage/versionHistory'
import {parseMeta} from '../../lib/song/parse'
import {renderWav} from '../../lib/exportSong'
import * as engine from '../../lib/audio/engine'
import css from './HistorySheet.module.css'

const labels = {auto: 'Autosave', save: 'Before save', restore: 'Before restore', discard: 'Unsaved draft'}
const stamp = new Intl.DateTimeFormat(undefined, {month:'short', day:'numeric', hour:'numeric', minute:'2-digit', second:'2-digit'})

export default function HistorySheet({slug, code, onCopy, onClose}: {
  slug: string, code: string, onCopy(text: string): Promise<void>, onClose(): void
}) {
  const [rows, setRows] = useState<Version[]>(null)
  const [selected, select] = useState('')
  const [name, setName] = useState('')
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const [bar, setBar] = useState(() => Math.floor(engine.position()) + 1)
  const [preview, setPreview] = useState('')
  const active = useRef<AbortController>(null)
  const row = rows?.find(v => v.id === selected)
  const text = row?.code ?? code
  const bars = Math.max(1, parseMeta(text,slug).bars || 1)
  const first = Math.max(1, Math.min(bars, Math.floor(bar) || 1))
  const last = Math.min(first + 7, bars)

  useEffect(() => {
    let seq = 0
    async function refresh() {
      const n = ++seq
      try {
        const list = await versions(historyTarget(slug))
        if (n === seq) setRows(list)
      } catch (e) { if (n === seq) fail(e.message) }
    }
    const updated = (e: Event) => { if (e instanceof CustomEvent && e.detail === slug) refresh() }
    window.addEventListener('128-history', updated)
    refresh()
    return () => { seq++; window.removeEventListener('128-history', updated) }
  }, [slug])

  const stop = useCallback(() => {
    active.current?.abort()
    active.current = null
    setPreview('')
  }, [])
  useEffect(() => { stop(); return () => active.current?.abort() }, [stop,text,first])

  async function listen() {
    if (active.current) return stop()
    const controller = new AbortController()
    const {signal} = controller
    active.current = controller
    setPreview('Rendering…')
    fail('')
    engine.pause()
    try {
      const wav = await renderWav(text, {from:first-1, to:last, tail:.4, signal})
      signal.throwIfAborted()
      const url = URL.createObjectURL(wav)
      const audio = new Audio(url)
      signal.addEventListener('abort', () => {
        audio.pause()
        URL.revokeObjectURL(url)
      }, {once:true})
      audio.onended = stop
      audio.onerror = () => { if (!signal.aborted) { fail('Could not play the preview.'); stop() } }
      await audio.play()
      if (!signal.aborted) setPreview('Stop preview')
    } catch (e) { if (!signal.aborted) { stop(); fail(e.message) } }
  }

  async function perform(action: () => Promise<void>) {
    stop()
    fail('')
    setBusy(true)
    try { await action() } catch (e) { fail(e.message) } finally { setBusy(false) }
  }
  const checkpoint = () => perform(async () => {
    await window.oneTwentyEight.checkpoint(name)
    setName('')
    select('')
  })
  const restore = () => perform(async () => {
    const result = await window.oneTwentyEight.restore(row.id)
    if (!result.ok) throw new Error(result.error)
    onClose()
    toast('Version restored')
  })

  return <Sheet label="Version history" className={css.sheet} onClose={onClose} dismissable={!busy}>
    <h2>Version history</h2>
    <p>Song code {isFolderId(slug) ? 'in this folder' : 'in this browser'}. Previews use the samples and plugins available now.</p>
    <form className={css.line} onSubmit={e=>{e.preventDefault(); if (!busy && name.trim()) checkpoint()}}>
      <input aria-label="Checkpoint name" placeholder="Name the current version" maxLength={100}
        value={name} onChange={e=>setName(e.target.value)}/>
      <Button type="submit" isDisabled={!name.trim() || busy || !rows}>Save checkpoint</Button>
    </form>
    <div className={css.list} aria-label="Song versions" role="group">
      <button type="button" aria-pressed={!row} onClick={()=>select('')} disabled={busy}>
        <strong>Current version</strong><span>{parseMeta(code,slug).title}</span>
      </button>
      {rows?.map(v=><button type="button" key={v.id} aria-pressed={row===v} onClick={()=>select(v.id)} disabled={busy}>
        <strong>{v.name || labels[v.kind]}</strong><time dateTime={new Date(v.at).toISOString()}>{stamp.format(v.at)}</time>
      </button>)}
    </div>
    {rows?.length === 0 && <p>Earlier versions will appear here as you edit.</p>}
    <div className={css.line}>
      <label>From bar <input type="number" min={1} max={bars} value={bar ? first : ''}
        onChange={e=>setBar(Number(e.target.value))} onBlur={()=>setBar(first)}/></label>
      <span className={css.range}>of {bars}</span>
      <Button isDisabled={busy} onPress={listen}>{preview || 'Preview'}{preview==='Rendering…' ? ' Cancel' : ''}</Button>
    </div>
    {row && <details key={row.id}><summary>View code</summary><pre>{text}</pre></details>}
    {error && <p className={css.error} role="alert">{error}</p>}
    <footer>
      <Button isDisabled={busy} onPress={onClose}>Done</Button>
      <Button isDisabled={busy || !row} onPress={()=>perform(()=>onCopy(text))}>Save as copy</Button>
      <Button variant="primary" isDisabled={busy || !row || code===text} onPress={restore}>Restore</Button>
    </footer>
  </Sheet>
}
