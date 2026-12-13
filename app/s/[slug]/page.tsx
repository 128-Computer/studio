// SPDX-License-Identifier: GPL-3.0-or-later
import type {LibrarySong} from '../../../lib/contracts'
import {notFound} from 'next/navigation'
import Studio from '../../../components/studio/Studio'
import {listSongs, readSong} from '../../../lib/server/library'
import {SITE_URL, pageMeta, songImage} from '../../../lib/site'

export async function generateStaticParams() {
  return (await listSongs()).map(s => ({slug: s.slug}))
}

export async function generateMetadata({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const song = (await listSongs()).find(s => s.slug === slug)
  if (!song) return {title: '128.computer'}
  const base = pageMeta({title: song.title, description: describe(song), path: `/s/${slug}`, type: 'music.song', image: songImage(song)})
  return {...base, alternates: {...base.alternates, types: {'text/markdown': [{url: `/s/${slug}/llms.txt`, title: `${song.title} for agents`}, {url: '/llms.txt', title: 'llms.txt'}], 'application/json+oembed': `${SITE_URL}/oembed/${slug}.json`}}}
}

const describe = (s: LibrarySong) => s.description ? `${s.description} ${s.genre ? s.genre + ', ' : ''}${s.bpm} BPM${s.key ? `, ${s.key}` : ''}${s.by ? `, by ${s.by}` : ''}. Play, mix and remix it on 128.computer.` : `${s.title}${s.genre ? `, ${s.genre}` : ''} at ${s.bpm} BPM${s.key ? ` in ${s.key}` : ''}${s.by ? `, by ${s.by}` : ''}. Written in Strudel code: play it, mix it and rewrite it in the browser on 128.computer.`

export default async function SongPage({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const songs = await listSongs()
  const song = songs.find(s => s.slug === slug)
  if (!song) notFound()
  const secs = Math.round((song.bars || 0) * 240 / (song.bpm || 120))
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'MusicComposition', name: song.title, url: `${SITE_URL}/s/${slug}`,
    image: songImage(song).url, genre: song.genre || undefined, musicalKey: song.key || undefined,
    composer: song.credits.map(c => ({'@type': c.ai ? 'SoftwareApplication' : 'Person', name: c.name})),
    description: describe(song), encodingFormat: 'text/javascript', sameAs: `${SITE_URL}/songs/${slug}.js`,
    duration: secs ? `PT${Math.floor(secs / 60)}M${secs % 60}S` : undefined, isAccessibleForFree: true,
    keywords: [song.genre, song.key, `${song.bpm} BPM`, 'Strudel', 'live coding', ...(song.facts?.tracks ?? []).map(t => t.name)].filter(Boolean).join(', '),
  }
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(jsonLd).replace(/</g, '\\u003c')}}/>
    <Studio songs={songs} initialSlug={slug} initialCode={await readSong(slug)}/>
  </>
}
