import {useEffect, useRef} from 'react'
import {toast} from 'sonner'
import {diffSongs, describe} from '../../lib/song/diff'
import {getSettings} from '../../lib/storage/settings'
import {isLocal} from '../../lib/storage/localSongs'
import * as folder from '../../lib/storage/folder'
import type {LibrarySong} from '../../lib/contracts'

type Agent = {who: string, at: number, song?: string, track?: string, note?: string}
type Edit = ReturnType<typeof diffSongs> & {id: number, at: number, who: string, text: string}
type Setter<T> = React.Dispatch<React.SetStateAction<T>>
type Watch = {
  slug: string, disk: string, edited: boolean, run(text: string, quiet: boolean): Promise<boolean>
  canSave: boolean, names: Record<string, string>, agentWho?: string
}
type Actions = {
  openRef: React.RefObject<(slug: string) => void>, codeRef: React.RefObject<string>, runRef: React.RefObject<Watch['run']>
  setDiskChanged(on: boolean): void, setSelected(id: string): void, setDisk(text: string): void, setCode(text: string): void
  setEdits: Setter<Edit[]>, setAgent: Setter<Agent>, setAgentLive: Setter<Agent>, setSongs: Setter<LibrarySong[]>
}

// Folder events stay live even on the static site. Only a connected folder
// or a development checkout needs a presence timer.
export function useDiskWatch(state: Watch, connected: boolean,
  {openRef, codeRef, runRef, setDiskChanged, setSelected, setDisk, setCode, setEdits, setAgent, setAgentLive, setSongs}: Actions) {
  const watch = useRef(state)
  watch.current = state
  const enabled = state.canSave || connected
  useEffect(() => { if (!enabled) { setAgent(null); setAgentLive(null) } }, [enabled])
  useEffect(() => {
    // A new version from disk or the folder: diff, toast, and play it without stopping.
    async function take(text) {
      const {disk, edited, run, names} = watch.current
      if (text == null || disk == null || text === disk) return
      if (edited) { setDiskChanged(true); return }
      const d = diffSongs(disk, text)
      const who = watch.current.agentWho || (folder.isFolderId(watch.current.slug) ? 'Folder' : 'Disk')
      const entry = {...d, id: Date.now(), at: Date.now(), who, text: describe(d, names)}
      setEdits(list => [entry, ...list].slice(0, 30))
      const first = d.added[0] ?? d.changed[0]
      if (getSettings().agentToasts) toast(<><b>{who}</b> {entry.text}</>, {id: 'edit-' + entry.id, action: first ? {label: 'Show', onClick: () => setSelected(first)} : undefined})
      setDisk(text)
      setCode(text)
      await run(text, true)
    }
    const offSong = folder.onSongChange((id, text) => { if (id === watch.current.slug) take(text).catch(() => {}) })
    const offRename = folder.onSongRename((from, to) => { if (from === watch.current.slug) openRef.current(to) })
    const offPlugins = folder.onPluginsChange(() => { if (watch.current.slug && /@uses/.test(codeRef.current)) runRef.current(codeRef.current, true) })
    // The dev index usually stays identical across polls. Compare the wire text
    // before parsing it or scheduling a React update.
    let lastLibrary: string | undefined
    let polling = false
    const controller = new AbortController()
    const {signal} = controller
    const t = enabled ? setInterval(async () => {
      if (document.hidden || polling) return
      const {slug, disk, canSave} = watch.current
      if (!canSave && folder.getState().status !== 'open') return
      polling = true
      try {
        const p = canSave ? await fetch('/api/presence', {cache: 'no-store', signal}).then(r => r.ok ? r.json() : null).catch(() => null) : null
        if (signal.aborted || watch.current.slug !== slug) return
        const a = folder.newestAgent(p?.agent, folder.getState().agent)
        const fresh = a && (!a.song || a.song === slug) ? a : null
        setAgent(prev => JSON.stringify(prev) === JSON.stringify(fresh) ? prev : fresh && {...fresh, who: fresh.who || 'Agent'})
        setAgentLive(prev => JSON.stringify(prev) === JSON.stringify(a) ? prev : a)
        if (!canSave) return
        const raw = await fetch('/library.json', {cache: 'no-store', signal}).then(r => r.ok ? r.text() : null)
        if (signal.aborted || watch.current.slug !== slug) return
        if (raw && raw !== lastLibrary) {
          const next: LibrarySong[] = JSON.parse(raw)
          const initial = lastLibrary == null
          lastLibrary = raw
          setSongs(prev => initial && JSON.stringify(prev) === raw ? prev : next)
        }
        if (!slug || disk == null || isLocal(slug) || folder.isFolderId(slug)) return
        const text = await fetch('/songs/' + slug + '.js', {cache: 'no-store', signal}).then(r => r.ok ? r.text() : null)
        if (!signal.aborted && watch.current.slug === slug && watch.current.disk === disk) await take(text)
      } catch {} finally { polling = false }
    }, 1000) : null
    return () => { controller.abort(); if (t) clearInterval(t); offSong(); offRename(); offPlugins() }
  }, [enabled])
}
