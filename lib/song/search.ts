// SPDX-License-Identifier: AGPL-3.0-or-later
import type {LibrarySong, Song} from '../contracts'

type SearchableSong = {file?: string} & Pick<Song, 'slug' | 'title' | 'genre' | 'key' | 'by' | 'bpm'>

const isRecent = (song: LibrarySong, now: number) => now - song.modified <= 2 * 864e5

export function browseSongs(songs: LibrarySong[], filter: string, now = Date.now()) {
  if (filter === 'recent') return songs.filter(s => isRecent(s, now))
  if (filter.startsWith('genre:')) return songs.filter(s => s.genre === filter.slice(6))
  return songs
}

export function searchSongs<T extends SearchableSong>(songs: T[], query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return songs
  return songs.filter(song => [song.title, song.file, song.genre, song.key, song.by, song.bpm].some(value =>
    value != null && String(value).toLowerCase().includes(q)))
}

// Keep files, browser drafts and library originals separate, even when
// they share a title. Both library views use the same unpaged results.
export function browseProjects(library: LibrarySong[], mine: LibrarySong[], folder: LibrarySong[],
  filter: string, query: string, now = Date.now()) {
  const genres = new Map<string, number>()
  let recent = 0
  for (const source of [library, mine, folder]) {
    for (const song of source) {
      if (song.genre) genres.set(song.genre, (genres.get(song.genre) ?? 0) + 1)
      if (isRecent(song, now)) recent++
    }
  }
  const matches = (source: LibrarySong[]) => searchSongs(browseSongs(source, filter, now), query)
  const results = {library: matches(library), mine: matches(mine), folder: matches(folder)}
  // Each source is already newest first. No merged list or global sort needed.
  const latest = [results.library[0], results.mine[0], results.folder[0]].filter(Boolean)
    .sort((a, b) => b.modified - a.modified)[0]
  return {
    ...results, latest, recent, genres: [...genres].sort(([a], [b]) => a.localeCompare(b)),
    total: library.length + mine.length + folder.length,
    count: results.library.length + results.mine.length + results.folder.length,
  }
}
