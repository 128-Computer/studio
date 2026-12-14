// SPDX-License-Identifier: AGPL-3.0-or-later
import type {LibrarySong} from './contracts'

export const DONATE_URL = process.env.NEXT_PUBLIC_DONATE_URL || ''
export const SOURCE_URL = process.env.NEXT_PUBLIC_SOURCE_URL || ''
export const CONTRIBUTE_URL = 'https://github.com/128-Computer/studio/blob/main/CONTRIBUTING.md'
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://128.computer').replace(/\/$/, '')

const SITE_NAME = '128.computer'
export const SITE_DESCRIPTION = 'Tell your AI what you want to hear. It writes the code so you can play, mix, and remix every track in your browser for free.'

// A page's openGraph and alternates replace the layout's, so every page
// repeats the shared image and the llms.txt link.
export const PREVIEW_SIZE = {width: 1200, height: 630}
const IMAGE = {url: '/opengraph-image.png?v=616264e8', ...PREVIEW_SIZE, alt: '128 Computer with a smiling computer, a drummer, and a four-beat pattern.'}

export function songImage(song: {slug: string, title: string}) {
  return {url: SITE_URL + '/og/' + song.slug + '.png', ...PREVIEW_SIZE, alt: song.title + ' — cover art on 128.computer'}
}

export function pageMeta({title = '', description = SITE_DESCRIPTION, path = '/', type = 'website', image = IMAGE}) {
  const full = title ? `${title} · ${SITE_NAME}` : SITE_NAME
  // Messages displays the domain below the caption.
  const caption = path === '/' && title ? title : full
  return {
    title: full,
    description,
    alternates: {canonical: path, types: {'text/markdown': [
      ...(path === '/' ? [{url: '/SKILL.md', title: 'Start here to make a song with your AI'}] : []),
      {url: '/llms.txt', title: 'llms.txt'},
    ]}},
    openGraph: {title: caption, description, url: path, siteName: SITE_NAME, type, locale: 'en_US', images: [image]},
    twitter: {card: 'summary_large_image', title: caption, description, images: [image]},
  }
}

export const homeMeta = pageMeta({title: 'Make songs with code and AI'})

const describe = (s: LibrarySong) => s.description ? `${s.description} ${s.genre ? s.genre + ', ' : ''}${s.bpm} BPM${s.key ? `, ${s.key}` : ''}${s.by ? `, by ${s.by}` : ''}. Play, mix and remix it on 128.computer.` : `${s.title}${s.genre ? `, ${s.genre}` : ''} at ${s.bpm} BPM${s.key ? ` in ${s.key}` : ''}${s.by ? `, by ${s.by}` : ''}. Play it in your browser, mix the tracks, or ask your AI to rewrite the code on 128.computer.`

export function songMeta(song: LibrarySong) {
  return pageMeta({title: song.title, description: describe(song), path: '/s/' + song.slug, type: 'music.song', image: songImage(song)})
}

export function songSchema(song: LibrarySong) {
  const {slug} = song
  const seconds = Math.round((song.bars || 0) * 240 / (song.bpm || 120))
  return {
    '@context': 'https://schema.org', '@type': 'MusicComposition', name: song.title, url: `${SITE_URL}/s/${slug}`,
    image: songImage(song).url, genre: song.genre || undefined, musicalKey: song.key || undefined,
    composer: song.credits.filter(c => !c.ai && c.name !== 'You').map(c => ({'@type': 'Person', name: c.name})),
    description: describe(song),
    encoding: {
      '@type': 'MediaObject', encodingFormat: 'text/javascript', contentUrl: SITE_URL + '/songs/' + slug + '.js',
      duration: seconds ? 'PT' + Math.floor(seconds / 60) + 'M' + seconds % 60 + 'S' : undefined,
    },
    isAccessibleForFree: true,
    keywords: [song.genre, song.key, `${song.bpm} BPM`, 'Strudel', 'live coding', ...(song.facts?.tracks ?? []).map(t => t.name)].filter(Boolean).join(', '),
  }
}

export const pluginsMeta = pageMeta({
  title: 'Plugins', path: '/plugins',
  description: 'Play a beat, try an instrument, or add an effect. Hear what each plugin does before you use it in your song.',
})

export const soundsMeta = pageMeta({
  title: 'Sounds', path: '/sounds',
  description: 'Listen to drum hits, synths, and field recordings. Explore the credits or copy a sound’s code into your song.',
})
