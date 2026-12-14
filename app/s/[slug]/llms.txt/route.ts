// SPDX-License-Identifier: AGPL-3.0-or-later
import {listSongs, readSong} from '../../../../lib/server/library'
import {songLlms} from '../../../../lib/song/songDocs'
import {textResponse} from '../../../../lib/server/agentDocs'

export const dynamic = 'force-static'

export async function generateStaticParams() {
  return (await listSongs()).map(s => ({slug: s.slug}))
}

export async function GET(_req: Request, {params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const song = (await listSongs()).find(s => s.slug === slug)
  if (!song) return new Response('Not found', {status: 404})
  const code = await readSong(slug)
  if (code === null) return new Response('Not found', {status: 404})
  return textResponse(songLlms(slug, code, song.hasLinerNotes))
}
