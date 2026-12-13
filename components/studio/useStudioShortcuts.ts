import {useEffect, useEffectEvent} from 'react'
import * as engine from '../../lib/audio/engine'
import {bindPlaybackSpace} from '../../lib/audio/playbackSpace'
import {splitTracks} from '../../lib/song/parse'
import {openStage} from '../../lib/stage/feed'
import {playTrack} from '../../lib/audio/playBlock'
import {toggleShowWidgets} from '../../lib/storage/widgetPref'
import type {LibrarySong, Song, Track} from '../../lib/contracts'

type Setter<T> = React.Dispatch<React.SetStateAction<T>>
type Shortcuts = {
  slug: string, cued: string, cue(slug: string): void, selected: string, view: string, terminal: boolean
  meta: Song, tracks: Track[], songs: LibrarySong[], codeRef: React.RefObject<string>
  setAutomation: Setter<boolean>, setSheet: Setter<string>, setSidebar: Setter<boolean>, setView: Setter<string>, setSelected: Setter<string>
  showTerminal(on: boolean): void, open(slug: string): void, run(): void, save(): void, downloadSong(): void
  toggleLoop(): void, say(text: string): void, actions: {deleteTrack(track: Track): void}
}

export function useStudioShortcuts({slug, cued, cue, downloadSong, setAutomation, selected, view, terminal, meta, tracks, songs, setSheet, setSidebar, setView, setSelected, showTerminal, open, run, save, toggleLoop, say, codeRef, actions}: Shortcuts) {
  useEffect(() => {
    if (slug) return bindPlaybackSpace(engine.toggle)
    if (cued) return bindPlaybackSpace(() => cue(cued))
  }, [slug, cued, cue])

  const key = useEffectEvent((e: KeyboardEvent) => {
      if (!(e.target instanceof HTMLElement)) return
      if (e.defaultPrevented || e.target.closest('.linerSheet, [data-studio-tour]')) return
      if ((e.metaKey || e.ctrlKey) && e.key === ',') { e.preventDefault(); setSheet(v => v === 'settings' ? null : 'settings'); return }
      if (!slug) {
        if (e.key === '?' || (e.key === '/' && e.shiftKey)) setSheet('keys')
        else if ((e.metaKey || e.ctrlKey) && e.key === '0') { e.preventDefault(); setSidebar(v => !v) }
        return
      }
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable
      // Keep browser and native editing shortcuts outside the song workspace.
      if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'd') {
        if (e.isComposing || !codeRef.current || e.target.closest('[role="dialog"], [role="menu"]')) return
        if (typing && !e.target.closest('.editor')) return
        e.preventDefault()
        if (!e.repeat) downloadSong()
        return
      }
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.shiftKey && e.key === 'Enter') { e.preventDefault(); if (selected) playTrack(selected, meta); return }
      if (mod && e.key === 'Enter') { e.preventDefault(); run(); return }
      if (mod && e.key === 's') { e.preventDefault(); save(); return }
      if (mod && e.key === '.') { e.preventDefault(); engine.stop(); return }
      if (mod && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); setView(['visual', 'mix', 'code'][+e.key - 1]); return }
      if (mod && e.key === '4') { e.preventDefault(); if (view !== 'code') { setView('code'); showTerminal(true) } else showTerminal(!terminal); return }
      if (mod && e.key === '0') { e.preventDefault(); setSidebar(v => !v); return }
      if (typing || mod || e.target.closest('[data-rack-dialog]')) return
      if (e.key === 'Enter' && e.target.closest('button, a, [role="button"], [data-rack-trigger]')) return
      if (e.altKey) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); stepSong(e.key === 'ArrowUp' ? -1 : 1) }
        return
      }
      if (e.target.closest?.('[role="slider"]') && e.key.startsWith('Arrow')) return
      const k = e.key
      if (k === 'Home' || k === 'Enter') { e.preventDefault(); engine.seek(0) }
      else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); step(k === 'ArrowLeft' ? -1 : 1, e.shiftKey) }
      else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); stepTrack(k === 'ArrowUp' ? -1 : 1) }
      else if (k.toLowerCase() === 'a' && view === 'visual' && !e.repeat && !e.target.closest('[role="dialog"], [role="menu"]')) setAutomation(on => !on)
      else if (k === 'l' || k === 'L') toggleLoop()
      else if (k === 'M' && e.shiftKey) { engine.clearSolo(); say('Cleared mutes and solos') }
      else if ((k === 'm' || k === 's') && selected) {
        const field = k === 'm' ? 'mute' : 'solo'
        const on = !engine.getState().mix[selected]?.[field]
        engine.setMix(selected, {[field]: on})
        say(`${on ? (field === 'mute' ? 'Muted' : 'Soloed') : (field === 'mute' ? 'Unmuted' : 'Unsoloed')} ${tracks.find(t => t.id === selected)?.name ?? selected}`)
      }
      else if (k === 'Escape' && selected) setSelected(null)
      else if ((k === 'Backspace' || k === 'Delete') && selected) { const t = splitTracks(codeRef.current).find(x => x.id === selected); if (t) { e.preventDefault(); actions.deleteTrack(t) } }
      else if (k === 'v' || k === 'V') openStage()
      else if (k === 'w' || k === 'W') toggleShowWidgets()
      else if (k === '?' || (k === '/' && e.shiftKey)) setSheet('keys')
      else return
  })
  useEffect(() => {
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  // ← → move a bar; with ⇧, jump between sections.
  function step(dir, bySection) {
    const pos = engine.position()
    if (!bySection) { engine.seek(Math.floor(pos + (dir > 0 ? 1 : -0.001))); return }
    const starts = meta.sections.map(x => x.bar)
    // Going back from just inside a section returns to its start first.
    const target = dir > 0 ? starts.find(b => b > pos + .01) : [...starts].reverse().find(b => b < pos - .5)
    if (target != null) engine.seek(target)
    else if (dir < 0) engine.seek(0)
  }
  function stepTrack(dir) {
    if (!tracks.length) return
    const i = tracks.findIndex(t => t.id === selected)
    const next = i < 0 ? (dir > 0 ? 0 : tracks.length - 1) : Math.max(0, Math.min(tracks.length - 1, i + dir))
    setSelected(tracks[next].id)
  }
  function stepSong(dir) {
    const i = songs.findIndex(s => s.slug === slug)
    const next = songs[i + dir]
    if (next) open(next.slug)
  }
}
