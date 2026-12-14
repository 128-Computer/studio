'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import catalog from '../../catalog.json'
import {focusGuest, guestOrigin, isFramed, isGuest, mainOrigin} from '../../lib/guest'
import {decodeShare} from '../../lib/shareCodec'
import {fetchGitHubSong} from '../../lib/githubSource'
import {parseSongPath, songPath, type SongSource} from '../../lib/songLinks'
import {validateSong} from '../../lib/song/validateSong'
import {parseMeta} from '../../lib/song/parse'
import EmbedPlayer from '../EmbedPlayer'
import Poster from '../brand/Poster'
import Listener from './Listener'
import styles from './Listener.module.css'

async function resolveSong(source: SongSource) {
  if (source.kind === 'library') {
    if (!catalog.songs.includes(source.slug)) throw Error('This song is not in the library.')
    const res = await fetch('/songs/' + source.slug + '.js')
    if (!res.ok) throw Error('Could not load the library song.')
    return {code: await res.text(), title: source.slug}
  }
  // Never evaluate, or even fetch, someone else's score on the account origin.
  if (!isGuest() || !isFramed()) throw Error('This song needs the 128 Computer sandbox.')
  const file = source.kind === 'snapshot' ? await decodeShare(source.hash) : await fetchGitHubSong(source)
  if (!file) throw Error('The song link is incomplete.')
  const check = await validateSong(file.code)
  if (!check.ok) throw Error(check.errors.join(' '))
  return file
}

type Address = NonNullable<ReturnType<typeof parseSongPath>>
type Resolved = {address: Address, code: string, title: string}

export default function SharedView() {
  const [resolved, setResolved] = useState<Resolved>()
  const iframe = useRef<HTMLIFrameElement>(null)
  const [frame, setFrame] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let revision = 0
    async function open() {
      const id = ++revision
      setResolved(null)
      setError('')
      setFrame('')
      try {
        const {pathname, hash} = location
        const address = parseSongPath(pathname, hash)
        if (!address || address.view === 'r') throw Error('This song link is incomplete.')
        if (isGuest() && !isFramed()) return location.replace(mainOrigin() + pathname + hash)
        if (address.source.kind !== 'library' && !isGuest()) {
          const guest = guestOrigin()
          if (!guest || guest === location.origin) throw Error('Open this link on 128.computer to use the sandbox.')
          setFrame(guest + pathname + hash)
          return
        }
        const file = await resolveSong(address.source)
        if (id === revision) setResolved({address, ...file})
      } catch (e) { if (id === revision) setError(e.message || 'Could not open this song.') }
    }
    function receive(event: MessageEvent) {
      if (!iframe.current || event.source !== iframe.current.contentWindow || event.origin !== guestOrigin()) return
      if (event.data?.type === '128:title' && typeof event.data.title === 'string') {
        if (location.pathname.startsWith('/p/')) focusGuest(iframe.current)
        document.title = event.data.title.slice(0, 160) + ' · 128.computer'
      }
    }
    open()
    addEventListener('message', receive)
    addEventListener('hashchange', open)
    return () => {
      ++revision
      removeEventListener('message', receive)
      removeEventListener('hashchange', open)
    }
  }, [])
  if (frame) return <iframe ref={iframe} className={styles.frame} title="Shared song" src={frame} allow="autoplay; clipboard-write"
    sandbox="allow-scripts allow-same-origin allow-downloads allow-popups allow-popups-to-escape-sandbox"/>
  if (!resolved) return <main className={styles.status}>
    {error ? <div role="alert"><h1>Couldn’t open this song</h1><p>{error}</p>
      <button onClick={() => location.reload()}>Try again</button></div> : <span role="status">Loading song…</span>}
  </main>
  return <SongView key={location.href} {...resolved}/>
}

function SongView({address: {view, source}, code, title}: Resolved) {
  const library = source.kind === 'library'
  const song = parseMeta(code, library ? source.slug : title || 'Shared song')
  const url = (mode: 'p' | 'r') => mainOrigin() + songPath(mode, source)
  useEffect(() => {
    document.title = song.title + ' · 128.computer'
    if (isGuest()) parent.postMessage({type: '128:title', title: song.title}, mainOrigin())
  }, [song.title])
  if (view === 'embed') return <EmbedPlayer song={{...song, modified: 0}} code={code} href={url('r')} trusted={library}/>
  if (view === 'poster') return <Poster slug={song.slug} code={code} number={library ? catalog.songs.indexOf(song.slug) + 1 : 1}
    total={library ? catalog.songs.length : 1} back={url('p')} shared={!library}/>
  return <Listener song={song} code={code} source={source}/>
}
