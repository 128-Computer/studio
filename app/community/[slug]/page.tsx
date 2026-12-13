// SPDX-License-Identifier: GPL-3.0-or-later
// A page per song in the index at build time, plus one fallback shell
// (SHELL_SLUG) that public/_redirects serves for songs merged since. The
// export needs at least one param, so the shell also keeps an empty or
// unreachable index from failing the build.
import CommunitySongView from '../../../components/community/CommunitySongView'
import CommunityShell from '../../../components/community/CommunityShell'
import {buildToken, coverUrl, facts, fetchNotes, loadBuildIndex, SHELL_SLUG} from '../../../lib/community'
import {pageMeta} from '../../../lib/site'

type Props = {params: Promise<{slug: string}>}

export async function generateStaticParams() {
  const index = await loadBuildIndex()
  return [...(index?.songs ?? []).map(s => ({slug: s.slug})), {slug: SHELL_SLUG}]
}

async function find(slug: string) {
  const index = await loadBuildIndex()
  const song = slug === SHELL_SLUG ? null : index?.songs.find(s => s.slug === slug)
  return song ? {song, collection: index.collections.find(c => c.id === song.collection) ?? null} : null
}

export async function generateMetadata({params}: Props) {
  const found = await find((await params).slug)
  if (!found) return {...pageMeta({title: 'Community song', path: '/community'}), robots: {index: false}}
  const {song} = found
  const line = facts(song)
  const description = song.description || `${song.title}${song.by ? ' by ' + song.by : ''}${line ? ', ' + line : ''}. A community song written in Strudel code. Open it in 128 Computer on 128.computer.`
  const base = pageMeta({title: song.title, description, path: '/community/' + song.slug, type: 'music.song'})
  const cover = coverUrl(song)
  if (!cover) return base
  const image = {url: cover, alt: song.title + ' cover art'}
  return {...base, openGraph: {...base.openGraph, images: [image]}, twitter: {...base.twitter, images: [image]}}
}

export default async function CommunitySongPage({params}: Props) {
  const found = await find((await params).slug)
  if (!found) return <CommunityShell/>
  const notes = await fetchNotes(found.song, {token: buildToken()})
  return <CommunitySongView song={found.song} notes={notes} collection={found.collection}/>
}
