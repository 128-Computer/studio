'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import type {KeyboardEvent, ReactNode} from 'react'
import type {LibrarySong} from '../../lib/contracts'
import {formatTime} from '../../lib/song/parse'
import {duration, type SongColumn, type SongSort} from '../../lib/song/sort'
import {songUrl} from '../../lib/songUrl'
import Icon from '../Icon'
import {useSongDrag} from './SongDrag'
import LiveCover from '../brand/LiveCover'
import {IconButton, InlineEdit, NavLink, contextMenu, openContextMenu} from '../ui'
import type {ContextItem} from '../ui/types'

const columns: [SongColumn, string][] = [
  ['title', 'Name'], ['modified', 'Date Modified'], ['genre', 'Genre'],
  ['key', 'Key'], ['bpm', 'BPM'], ['duration', 'Time'],
]
const dates = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'})

type Props = {
  label: string
  songs: (LibrarySong & {file?: string})[]
  sort: SongSort
  onSort: (column: SongColumn) => void
  cued: string
  playing: boolean
  onOpen: (id: string) => void
  onCue: (id: string) => void
  menuFor: (song: LibrarySong, where: 'welcome') => (ContextItem | '-' | false | null)[]
  renaming?: {id: string, where: string}
  onRename: (id: string, name: string) => void
  onRenameEnd: () => void
  details: (song: LibrarySong) => ReactNode
  originals: Map<string, string>
}

function moveRow(e: KeyboardEvent<HTMLAnchorElement>) {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  const row = e.currentTarget.closest('tr')
  const next = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling
  next?.querySelector<HTMLAnchorElement>('.projectName')?.focus()
}

export default function SongTable({label, songs, sort, onSort, cued, playing, onOpen, onCue, menuFor,
  renaming, onRename, onRenameEnd, details, originals}: Props) {
  const drag = useSongDrag()
  return <div className="projectList">
    <table className="projectTable" aria-label={label}>
      <thead><tr>
        {columns.map(([id, name]) => {
          const active = id === sort.column
          return <th key={id} scope="col" data-col={id} aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}>
            <button type="button" onClick={() => onSort(id)}>
              {name}{active && <Icon name="chevronDown" size={12}/>}
            </button>
          </th>
        })}
        <th scope="col" data-col="actions" aria-label="Actions"/>
      </tr></thead>
      <tbody>{songs.map(s => {
        const on = s.slug === cued, active = on && playing
        const original = originals.get(s.remix)
        const time = duration(s)
        const menu = () => menuFor(s, 'welcome')
        return <tr key={s.slug} {...(renaming?.id === s.slug ? {} : drag.source(s))} className={on ? 'cued' : undefined} {...contextMenu(menu, {label: s.title})}>
          <td data-col="title">
            <div className="projectTitle">
              <IconButton label={(active ? 'Pause ' : 'Play ') + s.title} tooltip={false} onPress={() => onCue(s.slug)}>
                <Icon name={active ? 'pause' : 'play'} size={13}/>
              </IconButton>
              {renaming?.id === s.slug && renaming.where === 'welcome'
                ? <InlineEdit value={s.title} label={'Rename ' + s.title} onCommit={v => { onRenameEnd(); onRename(s.slug, v) }} onCancel={onRenameEnd}/>
                : <NavLink className="projectName" href={songUrl(s.slug)} onOpen={() => onOpen(s.slug)}
                    title={[s.title, s.file, original && 'Remix of ' + original].filter(Boolean).join(' · ')}
                    aria-label={'Open ' + s.title} onKeyDown={moveRow}>
                    <LiveCover song={s} playing={active}/>
                    <span>{s.title}{original && <small> · Remix of {original}</small>}</span>
                  </NavLink>}
            </div>
          </td>
          <td data-col="modified">{s.modified ? dates.format(s.modified) : '—'}</td>
          <td data-col="genre" title={s.genre}>{s.genre || '—'}</td>
          <td data-col="key" title={s.key}>{s.key || '—'}</td>
          <td data-col="bpm">{s.bpm || '—'}</td>
          <td data-col="duration">{time ? formatTime(time) : '—'}</td>
          <td data-col="actions"><div className="projectActions">
            {details(s)}
            <IconButton label={'Actions for ' + s.title} tooltip="More" onPress={e => {
              const rect = e.target.getBoundingClientRect()
              openContextMenu(menu(), {x: rect.left, y: rect.bottom, label: s.title, keyboard: e.pointerType === 'keyboard'})
            }}><Icon name="more" size={17}/></IconButton>
          </div></td>
        </tr>
      })}</tbody>
    </table>
  </div>
}
