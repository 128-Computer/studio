// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useMemo} from 'react'
import type {LibrarySong} from '../../lib/contracts'
import {SITE_URL, homeMeta, songMeta, songSchema, pluginsMeta, soundsMeta} from '../../lib/site'

const application = {
  '@context': 'https://schema.org', '@type': 'WebApplication', name: '128.computer', url: SITE_URL,
  applicationCategory: 'MultimediaApplication', operatingSystem: 'Web browser',
  description: homeMeta.description, offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'},
}

// In-app navigation keeps the player alive with pushState. Mirror the public
// page identity without reading the editor, local projects or folder names.
export default function StudioMetadata({song, browse, detail, privateSong}: {
  song?: LibrarySong, browse: string, detail: boolean, privateSong: boolean
}) {
  const meta = useMemo(() => song ? songMeta(song) : privateSong ? homeMeta : detail ? null
    : browse === 'plugins' ? pluginsMeta : browse === 'sounds' ? soundsMeta : homeMeta, [song, privateSong, detail, browse])
  useEffect(() => {
    if (!meta) return
    if (!privateSong) document.title = meta.title
    const url = new URL(meta.alternates.canonical, SITE_URL).href
    const image = meta.openGraph.images[0]
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url)
    const update = (key: string, value: string) => {
      document.querySelectorAll('meta[name="' + key + '"],meta[property="' + key + '"]').forEach(tag => tag.setAttribute('content', value))
    }
    update('description', meta.description)
    update('og:url', url)
    update('og:type', meta.openGraph.type)
    for (const kind of ['og', 'twitter']) {
      update(kind + ':title', kind === 'og' ? meta.openGraph.title : meta.twitter.title)
      update(kind + ':description', meta.description)
      update(kind + ':image', new URL(image.url, SITE_URL).href)
      update(kind + ':image:alt', image.alt)
    }
    const alternate = (type: string, href: string, title: string) => {
      const link = document.createElement('link')
      Object.assign(link, {rel: 'alternate', type, href, title})
      document.head.append(link)
    }
    document.querySelectorAll('link[rel="alternate"]').forEach(tag => {
      if (tag.getAttribute('type') === 'application/json+oembed' || tag.getAttribute('href')?.includes('/s/')) tag.remove()
    })
    if (song) {
      alternate('application/json+oembed', SITE_URL + '/oembed/' + song.slug + '.json', song.title)
      alternate('text/markdown', url + '/llms.txt', song.title + ' for agents')
    }
  }, [meta, privateSong, song])
  const schema = useMemo(() => song ? songSchema(song) : meta === homeMeta && !privateSong ? application : null, [song, meta, privateSong])
  return schema && <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(schema).replace(/</g, '\\u003c')}}/>
}
