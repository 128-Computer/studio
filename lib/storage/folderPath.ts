// SPDX-License-Identifier: AGPL-3.0-or-later
// Ids and paths for songs in a connected folder. Kept free of browser APIs.
export const PREFIX = 'fs:'
export const isFolderId = (id: unknown): id is string => typeof id === 'string' && id.startsWith(PREFIX)
export const slugOf = (id: string) => isFolderId(id) ? id.slice(PREFIX.length) : id
export const folderId = (slug: unknown) => PREFIX + String(slug)
// The folder's name as it appears in song paths: "128 Projects" → 128-projects.
export const folderSlug = (name: string | null) => String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'folder'

// /local/<folder>/<file>, or the older /folder/<file>.
export function parseFolderPath(pathname: string) {
  const m = pathname.match(/^\/(?:local\/([\w-]+)|folder)\/([^/]+)\/?$/)
  if (!m) return null
  try {
    const name = decodeURIComponent(m[2])
    return /^[\w-]+$/.test(name) ? {folder: m[1] ?? null, id: folderId(name)} : null
  } catch { return null }
}
