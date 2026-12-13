'use client'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'
import type {LibrarySong} from '../../lib/contracts'
import LiveCover from '../brand/LiveCover'
import Markdown from '../docs/Markdown'
import {Button, IconButton, Sheet} from '../ui'
import Icon from '../Icon'

type Props = {
  song: LibrarySong
  initialNotes?: string | null
  open: boolean
  playing: boolean
  canEdit: boolean
  onClose(): void
  onSaved(): void
  onBar(bar: number): void
}

export default function LinerNotes({song, initialNotes, open, playing, canEdit, onClose, onSaved, onBar}: Props) {
  const file = '/songs/' + song.slug + '.notes.md'
  const [artOpen, setArtOpen] = useState(false)
  const [saved, setSaved] = useState<string | null>(initialNotes ?? null)
  const [draft, setDraft] = useState(initialNotes ?? '')
  const [mode, setMode] = useState<'read' | 'write' | 'preview'>(song.hasLinerNotes ? 'read' : 'write')
  const [loading, setLoading] = useState(!!song.hasLinerNotes && !initialNotes)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const editor = useRef<HTMLTextAreaElement>(null)
  const editing = canEdit && mode !== 'read'
  const dirty = draft !== (saved ?? '')

  useEffect(() => {
    if (!song.hasLinerNotes || initialNotes) return
    const controller = new AbortController()
    fetch(file, {signal: controller.signal, cache: 'no-store'}).then(async response => {
      if (!response.ok) throw new Error()
      const text = await response.text()
      if (!controller.signal.aborted) { setSaved(text); setDraft(text) }
    }).catch(() => {
      if (!controller.signal.aborted) setError('Couldn’t load the liner notes. Reopen them to try again.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [file, song.hasLinerNotes, initialNotes])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    if (open) return
    setArtOpen(false)
    setDraft(saved ?? '')
    setMode(song.hasLinerNotes ? 'read' : 'write')
    if (saved) setError('')
  }, [open, saved, song.hasLinerNotes])

  const canLeave = () => !saving && (!dirty || confirm('Discard your unsaved liner notes?'))
  const close = () => { if (canLeave()) onClose() }
  async function save() {
    if (!editing || saving || !draft.trim() || !dirty) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/liner-notes', {
        method: 'POST', headers: {'content-type': 'application/json'},
        body: JSON.stringify({slug: song.slug, text: draft, previous: saved}),
      })
      if (response.status === 409) return setError('The file changed on disk. Copy your draft before reopening the notes.')
      if (response.status === 413) return setError('Keep the notes under 64 KB.')
      if (!response.ok) throw new Error()
      setSaved(draft)
      setMode('read')
      onSaved()
      toast.success('Saved ' + file.slice(1))
    } catch { setError('Couldn’t save the file. Your draft is still here.') }
    finally { setSaving(false) }
  }

  function insertSection(bar: number) {
    const input = editor.current
    const section = song.sections.find(s => s.bar === bar)
    if (!input || !section) return
    const label = section.name.replace(/[[\]]/g, '') + ', bar ' + (bar + 1)
    input.setRangeText('[' + label + '](#bar-' + (bar + 1) + ')', input.selectionStart, input.selectionEnd, 'end')
    setDraft(input.value)
    input.focus()
  }

  // The article ships in the song HTML. Move the same content into the
  // accessible modal when opened, without requesting a second document.
  const article = <article aria-label={'Liner notes for ' + song.title}>
    <Markdown text={draft} song={{bars: song.bars, jump: bar => { if (canLeave()) onBar(bar) }}}/>
  </article>
  if (!open) return <dialog id="notes" aria-label={'Liner notes for ' + song.title}>{article}</dialog>
  return <Sheet label={'Liner notes for ' + song.title} className="linerSheet" onClose={close}>
    <div className="linerBody" onKeyDown={event => {
      if ((event.metaKey || event.ctrlKey) && event.key === 's') { event.preventDefault(); save() }
    }}>
      <header>
        <button type="button" aria-label="Enlarge cover" title="Enlarge cover" onClick={() => setArtOpen(true)}
          style={{padding: 0, border: 0, background: 'none', cursor: 'zoom-in', borderRadius: 5}}>
          <LiveCover song={song} playing={playing && !artOpen} size="large" res="thumb"/>
        </button>
        {artOpen && <Sheet label={'Cover art for ' + song.title} onClose={() => setArtOpen(false)}>
          <button type="button" aria-label="Close enlarged cover" onClick={() => setArtOpen(false)}
            style={{display: 'block', width: 'min(100%, 56dvh)', margin: 'auto', padding: 0, border: 0, background: 'none', cursor: 'zoom-out'}}>
            <LiveCover song={song} playing={playing} size="large"/>
          </button>
        </Sheet>}
        <div>
          <div className="linerLabel">Liner notes</div>
          <h2>{song.title}</h2>
          <span>{[song.genre, song.bpm + ' BPM', song.key].filter(Boolean).join(' · ')}</span>
        </div>
        <IconButton label="Close liner notes" onPress={close}><Icon name="close" size={16}/></IconButton>
      </header>
      {editing && <div className="linerTools">
        <Button small variant={mode === 'write' ? 'default' : 'quiet'} onPress={() => setMode('write')}>Write</Button>
        <Button small variant={mode === 'preview' ? 'default' : 'quiet'} onPress={() => setMode('preview')}>Preview</Button>
        {mode === 'write' && <select aria-label="Insert section link" value="" disabled={saving} onChange={e => insertSection(Number(e.target.value))}>
          <option value="" disabled>Link to section…</option>
          {song.sections.map(s => <option key={s.bar} value={s.bar}>{s.bar + 1} · {s.name}</option>)}
        </select>}
      </div>}
      {loading ? <p role="status">Loading liner notes…</p> : editing && mode === 'write'
        ? <textarea ref={editor} autoFocus aria-label="Liner notes Markdown" placeholder="What sparked this song? Where did the sounds come from?" value={draft} disabled={saving} onChange={e => setDraft(e.target.value)}/>
        : article}
      {error && <p role="alert">{error}</p>}
      {editing ? <>
        <small>Markdown · {file.slice(1)}<br/>Public when the song ships. Saving only updates the local file.</small>
        <footer>
          <Button isDisabled={saving} onPress={() => {
            if (!canLeave()) return
            if (!saved) return onClose()
            setDraft(saved); setError(''); setMode('read')
          }}>Cancel</Button>
          <Button variant="primary" isDisabled={saving || !dirty || !draft.trim()} onPress={save}>{saving ? 'Saving…' : 'Save notes'}</Button>
        </footer>
      </> : saved && <footer>
        <Button variant="quiet" onPress={() => navigator.clipboard.writeText(location.origin + '/s/' + song.slug + '#notes')
          .then(() => toast.success('Copied liner notes link'), () => toast.error('Couldn’t copy the link'))}><Icon name="copy" size={14}/>Copy link</Button>
        <span className="grow"/>
        {canEdit && <Button onPress={() => setMode('write')}>Edit notes</Button>}
        <Button variant="primary" onPress={onClose}>Done</Button>
      </footer>}
    </div>
  </Sheet>
}
