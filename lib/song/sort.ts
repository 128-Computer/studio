// SPDX-License-Identifier: AGPL-3.0-or-later
import type {LibrarySong} from '../contracts'

export type SongColumn = 'title' | 'modified' | 'genre' | 'key' | 'bpm' | 'duration'
export type SongSort = {column: SongColumn, descending: boolean}
export const newest: SongSort = {column: 'modified', descending: true}

export function duration(song: Pick<LibrarySong, 'bpm' | 'bars'>) {
  return song.bars && song.bpm ? song.bars * 240 / song.bpm : 0
}

const names = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'})

// Keep empty fields at the bottom in either direction. Stable ties preserve
// the source's newest-first order. Never reorder the shared playback queue.
export function sortSongs<T extends LibrarySong>(songs: T[], {column, descending}: SongSort) {
  const value = (song: T) => column === 'duration' ? duration(song) : song[column]
  return songs.slice().sort((a, b) => {
    const left = value(a), right = value(b)
    if (!left || !right) return Number(!left) - Number(!right)
    const order = typeof left === 'number' && typeof right === 'number'
      ? left - right : names.compare(String(left), String(right))
    return descending ? -order : order
  })
}
