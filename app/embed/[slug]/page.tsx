// SPDX-License-Identifier: AGPL-3.0-or-later
import {notFound} from 'next/navigation'
import EmbedPlayer from '../../../components/EmbedPlayer'
import {listSongs, readSong} from '../../../lib/server/library'
import {SITE_URL, pageMeta, songImage} from '../../../lib/site'

export async function generateStaticParams() {
  return (await listSongs()).map(s => ({slug: s.slug}))
}

export async function generateMetadata({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const song = (await listSongs()).find(s => s.slug === slug)
  if (!song) notFound()
  return {...pageMeta({title: song.title, image: songImage(song), path: '/s/' + slug, type: 'music.song'}), robots: {index: false}}
}

export default async function EmbedPage({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const song = (await listSongs()).find(s => s.slug === slug)
  if (!song) notFound()
  return <EmbedPlayer song={song} code={await readSong(slug)} href={`${SITE_URL}/s/${slug}`}/>
}
