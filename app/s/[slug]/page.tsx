// SPDX-License-Identifier: AGPL-3.0-or-later
import {resolve} from 'node:path'
import {readNotes} from '../../../lib/server/linerNotes'
import {notFound} from 'next/navigation'
import Studio from '../../../components/studio/Studio'
import {listSongs, readSong} from '../../../lib/server/library'
import {SITE_URL, songMeta} from '../../../lib/site'

export async function generateStaticParams() {
  return (await listSongs()).map(s => ({slug: s.slug}))
}

export async function generateMetadata({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const song = (await listSongs()).find(s => s.slug === slug)
  if (!song) return {title: '128.computer'}
  const base = songMeta(song)
  return {...base, alternates: {...base.alternates, types: {'text/markdown': [{url: `/s/${slug}/llms.txt`, title: `${song.title} for agents`}, {url: '/llms.txt', title: 'llms.txt'}], 'application/json+oembed': `${SITE_URL}/oembed/${slug}.json`}}}
}

export default async function SongPage({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const songs = await listSongs()
  const song = songs.find(s => s.slug === slug)
  if (!song) notFound()
  const [code, notes] = await Promise.all([
    readSong(slug), song.hasLinerNotes ? readNotes(resolve('songs'), slug) : null,
  ])
  return <Studio songs={songs} initialSlug={slug} initialCode={code} initialNotes={notes}/>
}
