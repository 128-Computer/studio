// SPDX-License-Identifier: AGPL-3.0-or-later
import {listSongs} from '../lib/server/library'
import catalog from '../catalog.json'
import {SITE_URL} from '../lib/site'
import {loadBuildIndex} from '../lib/community'

export const dynamic = 'force-static'

export default async function sitemap() {
  const songs = await listSongs()
  const community = (await loadBuildIndex())?.songs ?? []
  // File mtimes and the most recent song do not date unrelated pages.
  const page = (path: string) => ({url: SITE_URL + path})
  return [
    ...['/', '/guide', '/about', '/community', '/privacy', '/plugins', '/sounds', '/stickers'].map(page),
    ...community.map(s => page('/community/' + s.slug)),
    ...catalog.plugins.map(id => page('/plugins/' + id)),
    ...catalog.packs.map(id => page('/sounds/' + id)),
    ...songs.map(s => page('/s/' + s.slug)),
  ]
}
