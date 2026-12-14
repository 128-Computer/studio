// SPDX-License-Identifier: AGPL-3.0-or-later
// oEmbed for each library song, at /oembed/<slug>.json. Song pages link here,
// so sites that do oEmbed discovery turn a pasted song link into the player.
import {listSongs, readSong} from '../../../lib/server/library'
import {splitTracks} from '../../../lib/song/parse'
import {embedHtml, embedHeight} from '../../../lib/embed'
import {SITE_URL, songImage} from '../../../lib/site'

export const dynamic = 'force-static'

export async function generateStaticParams() {
  return (await listSongs()).map(s => ({file: `${s.slug}.json`}))
}

export async function GET(_req: Request, {params}: {params: Promise<{file: string}>}) {
  const {file} = await params
  if (!file.endsWith('.json')) return new Response('Not found', {status: 404})
  const slug = file.replace(/\.json$/, '')
  const song = (await listSongs()).find(s => s.slug === slug)
  if (!song) return new Response('Not found', {status: 404})
  const tracks = splitTracks(await readSong(slug)).length
  const preview = songImage(song)
  return Response.json({
    version: '1.0', type: 'rich', provider_name: '128.computer', provider_url: SITE_URL,
    title: song.title, author_name: song.by || undefined, width: 640, height: embedHeight(tracks),
    thumbnail_url: preview.url, thumbnail_width: preview.width, thumbnail_height: preview.height,
    html: embedHtml({origin: SITE_URL, slug, title: song.title, tracks}),
  })
}
