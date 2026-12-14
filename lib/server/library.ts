// SPDX-License-Identifier: AGPL-3.0-or-later
import 'server-only'
import catalog from '../../catalog.json'
import {readdir, readFile, stat} from 'node:fs/promises'
import path from 'node:path'
import {parseMeta} from '../song/parse'

const dir = path.join(process.cwd(), 'songs')

// Dev polls this listing every second. Reparse only files whose size or
// timestamps changed and evict removed songs on the next listing.
const cache = new Map<string, {key: string, song: import('../contracts').LibrarySong}>()
export async function listSongs() {
  const entries = (await readdir(dir, {withFileTypes: true})).filter(f => f.isFile()).map(f => f.name)
  const notes = new Set(entries.filter(name => name.endsWith('.notes.md')))
  const files = process.env.NODE_ENV === 'production'
    ? catalog.songs.map(slug => slug + '.js')
    : entries.filter(name => /^[a-z0-9-]+\.js$/.test(name))
  const active = new Set(files)
  for (const name of cache.keys()) if (!active.has(name)) cache.delete(name)
  const songs = await Promise.all(files.map(async f => {
    const file = path.join(dir, f)
    const info = await stat(file)
    const slug = f.slice(0, -3)
    const hasLinerNotes = notes.has(slug + '.notes.md')
    const key = [hasLinerNotes, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':')
    const entry = cache.get(f)
    if (entry?.key === key) return entry.song
    const code = await readFile(file, 'utf8')
    const song = {...parseMeta(code, slug), hasLinerNotes, modified: info.mtimeMs}
    cache.set(f, {key, song})
    return song
  }))
  return songs.sort((a, b) => b.modified - a.modified)
}

export async function readSong(slug: string) {
  if (process.env.NODE_ENV === 'production' && !catalog.songs.includes(slug)) return null
  if (!/^_?[a-z0-9-]+$/.test(slug)) return null
  try { return await readFile(path.join(dir, slug + '.js'), 'utf8') } catch { return null }
}
