// SPDX-License-Identifier: AGPL-3.0-or-later
// Every song has a real path: library songs at /s/<slug>, songs kept in this
// browser at /my/<name>, songs in a connected folder at /local/<folder>/<file>.
// The static host rewrites /my/* and /local/* to the studio (public/_redirects),
// which opens the song from the path. Old /folder/<file> and /?song=<id> links still open.
import {parseSongPath} from './songLinks'
import {isLocal} from './storage/localSongs'
import {getState} from './storage/folder'
import {isFolderId, slugOf, folderSlug, parseFolderPath} from './storage/folderPath'

export const songUrl = (id: string) => isLocal(id) ? '/my/' + id.replace(/^my-/, '')
  : isFolderId(id) ? '/local/' + folderSlug(getState().name) + '/' + encodeURIComponent(slugOf(id))
    : '/s/' + id

export function songFromLocation(loc = location) {
  const p = loc.pathname
  let m
  if ((m = p.match(/^\/s\/([\w-]+)\/?$/))) return m[1]
  const route = parseSongPath(p)
  if (route?.view === 'r' && route.source.kind === 'library') return route.source.slug
  if ((m = p.match(/^\/my\/([\w-]+)\/?$/))) return 'my-' + m[1]
  const local = parseFolderPath(p)
  if (local) return local.id
  const own = new URLSearchParams(loc.search).get('song')
  return isLocal(own) || isFolderId(own) ? own : null
}

// The folder a /local/<folder>/<file> path names, as a path slug.
export const folderFromLocation = (loc = location) => parseFolderPath(loc.pathname)?.folder ?? null
