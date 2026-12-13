// SPDX-License-Identifier: GPL-3.0-or-later
import {listSongs} from '../lib/server/library'
import catalog from '../catalog.json'
import {SITE_URL} from '../lib/site'
import {loadBuildIndex, songTime} from '../lib/community'

export const dynamic = 'force-static'

export default async function sitemap() {
  const songs = await listSongs()
  const community = (await loadBuildIndex())?.songs ?? []
  const latest = songs.length ? new Date(Math.max(...songs.map(s => s.modified))) : new Date()
  const page = (path, lastModified = latest, priority = .7) => ({url: SITE_URL + path, lastModified, priority})
  return [
    page('/', latest, 1),
    page('/guide', latest, .9),
    page('/about'),
    page('/community'),
    page('/privacy', latest, .3),
    ...community.map(s => page('/community/' + s.slug, new Date(Date.parse(s.updated ?? '') || songTime(s) || latest.getTime()), .6)),
    page('/plugins'),
    page('/sounds'),
    ...catalog.plugins.map(id => page('/plugins/' + id)),
    ...catalog.packs.map(id => page('/sounds/' + id)),
    page('/stickers', latest, .4),
    ...songs.map(s => page(`/s/${s.slug}`, new Date(s.modified), .8)),
    ...songs.map(s => page(`/poster/${s.slug}`, new Date(s.modified), .5)),
  ]
}
