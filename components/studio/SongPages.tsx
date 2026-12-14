'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {IconButton} from '../ui'
import Icon from '../Icon'
import type {SongSort} from '../../lib/song/sort'

export type CollectionPosition = {source: string, index: number, sort: SongSort}
export type ArchivePosition = {
  filter: string, scrollTop: number
  library: CollectionPosition, mine: CollectionPosition, folder: CollectionPosition
}

type Options = {scope: string, active?: string, initial?: number, sidebar?: boolean}

// Page the matching metadata before constructing any cards, SVGs or menu triggers.
export function useSongPage<T extends {slug: string}>(songs: T[], {scope, active, initial = 0, sidebar}: Options) {
  const size = sidebar ? 24 : 48
  const last = Math.max(0, Math.ceil(songs.length / size) - 1)
  const selected = useMemo(() => active ? songs.findIndex(s => s.slug === active) : -1, [songs, active])
  const [cursor, setCursor] = useState({scope, selected, index: selected < 0 ? initial : Math.floor(selected / size)})
  const index = Math.min(last, scope !== cursor.scope ? 0 :
    selected >= 0 && selected !== cursor.selected ? Math.floor(selected / size) : cursor.index)
  if (scope !== cursor.scope || selected !== cursor.selected || index !== cursor.index) {
    setCursor({scope, selected, index})
  }
  const start = index * size
  const heading = useRef<HTMLHeadingElement>(null)
  const turning = useRef(false)
  useLayoutEffect(() => {
    if (!turning.current) return
    turning.current = false
    heading.current?.focus({preventScroll: true})
    heading.current?.scrollIntoView({block: 'start'})
  }, [index])
  function go(next: number) {
    if (next < 0 || next > last || next === index) return
    turning.current = true
    setCursor({scope, selected, index: next})
  }
  return {items: songs.slice(start, start + size), heading, index, last, size, total: songs.length, go}
}

type Page = ReturnType<typeof useSongPage>
export function SongPages({page, label}: {page: Page, label: string}) {
  const {index, last, size, total, go} = page
  if (!last) return null
  const range = (i: number) => {
    const from = i * size + 1, to = Math.min(total, (i + 1) * size)
    return from === to ? String(from) : from + '–' + to
  }
  return <nav className="songPages" aria-label={label + ' pages'}>
    <span className="songRange" aria-live="polite">
      {range(index)} of {total}
      {last > 1 && <>
        <Icon name="chevronDown" size={12}/>
        <select aria-label={'Jump to page of ' + label} value={index} onChange={e => go(Number(e.target.value))}>
          {Array.from({length: last + 1}, (_, i) => <option key={i} value={i}>{range(i)}</option>)}
        </select>
      </>}
    </span>
    <IconButton label={'Previous page of ' + label} tooltip={false} isDisabled={!index} onPress={() => go(index - 1)}>
      <Icon name="chevronDown" size={16} className="pageBack"/>
    </IconButton>
    <IconButton label={'Next page of ' + label} tooltip={false} isDisabled={index === last} onPress={() => go(index + 1)}>
      <Icon name="chevronDown" size={16} className="pageNext"/>
    </IconButton>
  </nav>
}
