// SPDX-License-Identifier: AGPL-3.0-or-later
import {splitTracks} from './parse.ts'

export function diffSongs(before: string, after: string) {
  const a = new Map(splitTracks(before).map(t => [t.id, before.slice(t.start, t.end)]))
  const bTracks = splitTracks(after)
  const b = new Map(bTracks.map(t => [t.id, after.slice(t.start, t.end)]))
  const added = [], changed = [], removed = []
  for (const [id, src] of b) if (!a.has(id)) added.push(id); else if (a.get(id) !== src) changed.push(id)
  for (const id of a.keys()) if (!b.has(id)) removed.push(id)

  const pool = new Map()
  for (const l of before.split('\n')) pool.set(l, (pool.get(l) ?? 0) + 1)
  const lines: number[] = []
  after.split('\n').forEach((l, i) => {
    const n = pool.get(l) ?? 0
    if (n > 0) pool.set(l, n - 1); else if (l.trim()) lines.push(i)
  })
  const names = Object.fromEntries(bTracks.map(t => [t.id, t.name]))
  return {added, changed, removed, lines, names}
}

export function describe(d: ReturnType<typeof diffSongs>, oldNames: Record<string, string> = {}) {
  const name = (id: string) => d.names[id] ?? oldNames[id] ?? id
  const parts = []
  if (d.changed.length) parts.push('changed ' + list(d.changed.map(name)))
  if (d.added.length) parts.push('added ' + list(d.added.map(name)))
  if (d.removed.length) parts.push('removed ' + list(d.removed.map(name)))
  return parts.join(' · ') || (d.lines.length ? `edited ${d.lines.length} line${d.lines.length > 1 ? 's' : ''}` : 'saved')
}
const list = (xs: string[]) => xs.length <= 3 ? xs.join(', ') : xs.slice(0, 2).join(', ') + ` and ${xs.length - 2} more`
