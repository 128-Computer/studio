// SPDX-License-Identifier: AGPL-3.0-or-later
import {notFound} from 'next/navigation'
import Poster from '../../../components/brand/Poster'
import {listSongs, readSong} from '../../../lib/server/library'
import {pageMeta, songImage} from '../../../lib/site'

export async function generateStaticParams() {
  return (await listSongs()).map(s => ({slug: s.slug}))
}

export async function generateMetadata({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const song = (await listSongs()).find(s => s.slug === slug)
  if (!song) return {title: '128.computer'}
  return {...pageMeta({image: songImage(song), title: `${song.title} · Poster`, description: `A set poster for ${song.title}, drawn from the song's own arrangement: the tracks billed as the lineup and the sections as set times.`, path: `/poster/${slug}`}), robots: {index: false}}
}

export default async function PosterPage({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const songs = await listSongs()
  const index = songs.findIndex(s => s.slug === slug)
  if (index < 0) notFound()
  return <Poster slug={slug} code={await readSong(slug)} number={songs.length - index} total={songs.length}/>
}
