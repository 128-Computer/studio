'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {createContext, useContext, useEffect, useState, type DragEvent, type ReactNode} from 'react'
import {isLocal} from '../../lib/storage/localSongs'
import {isFolderId, useFolder} from '../../lib/storage/folder'
import Icon from '../Icon'

type Song = {slug: string, title: string}
type Destination = string | null // null is browser storage
type Area = 'sidebar' | 'collection' | 'picker' | 'tray'
type Copy = (song: Song, destination: Destination) => void
const MIME = 'application/x-128-song'
const label = (name: Destination) => name ?? 'Your songs'
const original = (s: Song) => !isLocal(s.slug) && !isFolderId(s.slug)

export function copyActions(song: Song, folder: string | null, copy: Copy) {
  if (isFolderId(song.slug)) return [{label: 'Copy to Your songs', onAction: () => copy(song, null)}]
  if (!folder) return []
  // Remix already uses the connected folder. Offer the other location too.
  return isLocal(song.slug)
    ? [{label: 'Copy to ' + folder, onAction: () => copy(song, folder)}]
    : [{label: 'Remix in Your songs', onAction: () => copy(song, null)}]
}

function useTransfers(copy: Copy, guest: boolean) {
  const dir = useFolder()
  const folder = dir.status === 'open' ? dir.name : null
  const [active, setActive] = useState<{song: Song, folder: string | null} | null>(null)
  const destinations: Destination[] = folder ? [folder, null] : [null]
  const [over, setOver] = useState<string>()
  function end() {
    setActive(null)
    setOver(undefined)
  }
  useEffect(() => {
    if (!active) return
    if (guest || active.folder !== folder) { end(); return }
    window.addEventListener('dragend', end)
    window.addEventListener('drop', end)
    return () => {
      window.removeEventListener('dragend', end)
      window.removeEventListener('drop', end)
    }
  }, [active, folder, guest])

  function allowed(song: Song, to: Destination) {
    if (guest || !song.slug) return false
    return to === null ? !isLocal(song.slug) : !isFolderId(song.slug) || to !== folder
  }

  function source(song: Song) {
    if (!destinations.some(to => allowed(song, to)) && !dir.others.some(to => allowed(song, to))) return {}
    return {
      draggable: true,
      onDragStart(e: DragEvent) {
        // Keep the song itself in this studio. Never import executable text
        // or a project ID supplied by another page through this drop path.
        e.dataTransfer.clearData()
        e.dataTransfer.setData(MIME, 'song')
        e.dataTransfer.effectAllowed = 'copy'
        setActive({song, folder})
      },
      onDragEnd: end,
    }
  }

  function target(to: Destination, area: Area = 'sidebar') {
    if (!active || active.folder !== folder || !allowed(active.song, to)) return {}
    const key = area + '/' + (to ?? '')
    return {
      'data-song-drop': over === key ? 'over' : 'ready',
      onDragOver(e: DragEvent) {
        if (!e.dataTransfer.types.includes(MIME)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setOver(key)
      },
      onDragLeave(e: DragEvent) {
        if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
        setOver(last => last === key ? undefined : last)
      },
      onDrop(e: DragEvent) {
        if (e.dataTransfer.getData(MIME) !== 'song') return
        e.preventDefault()
        end()
        copy(active.song, to)
      },
    }
  }

  const visible = active && active.folder === folder ? destinations.filter(to => allowed(active.song, to)) : []
  const menu = (song: Song) => guest ? [] : copyActions(song, folder, copy)
  return {source, target, active, destinations: visible, menu}
}

const Transfers = createContext<ReturnType<typeof useTransfers>>(null)
export const useSongDrag = () => useContext(Transfers)

export function SongTransfers({copy, guest, children}: {copy: Copy, guest: boolean, children: ReactNode}) {
  const drag = useTransfers(copy, guest)
  return <Transfers.Provider value={drag}>
    {children}
    {!!drag.destinations.length && <div className="songDestinations">
      <span>{original(drag.active.song) ? 'Remix in' : 'Copy to'}</span>
      {drag.destinations.map(to => <div key={to === null ? 'browser' : 'folder'} {...drag.target(to, 'tray')}>
        <Icon name={to === null ? 'library' : 'folder'} size={16}/><b>{label(to)}</b>
      </div>)}
    </div>}
  </Transfers.Provider>
}
