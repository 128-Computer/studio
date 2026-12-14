'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {lazy, Suspense, useEffect, useRef, useState, type ReactNode} from 'react'
import Cover from '../../components/brand/Cover'
import Icon from '../../components/Icon'
import type {LibrarySong} from '../../lib/contracts'
import {formatTime} from '../../lib/song/parse'
import styles from './about.module.css'

const LiveCover = lazy(() => import('../../components/brand/LiveCover'))
type Engine = typeof import('../../lib/audio/engine')

export default function ListeningRoom({song, children}: {song: LibrarySong, children: ReactNode}) {
  const engine = useRef<Engine | null>(null)
  const request = useRef<AbortController | null>(null)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [bar, setBar] = useState(0)
  const seconds = 240 / song.bpm
  const ending = Math.max(0, song.bars - 6)
  const still = <Cover song={song} size="large" res="card"/>

  useEffect(() => {
    const stop = () => {
      request.current?.abort()
      request.current = null
      engine.current?.stop()
      engine.current = null
      setPlaying(false)
      setBusy(false)
      setBar(0)
    }
    window.addEventListener('pagehide', stop)
    return () => { window.removeEventListener('pagehide', stop); stop() }
  }, [])

  useEffect(() => {
    const audio = engine.current
    if (!playing || !audio) return
    const timer = window.setInterval(() => setBar(audio.position()), 250)
    return () => clearInterval(timer)
  }, [playing])

  async function play(from = bar) {
    if (busy) return
    setBusy(true)
    setFailed(false)
    // Only fetch the public song and boot Strudel on the first play gesture.
    request.current ??= new AbortController()
    const {signal} = request.current
    try {
      if (!engine.current) {
        const [audio, response] = await Promise.all([
          import('../../lib/audio/engine'), fetch('/songs/' + song.slug + '.js', {signal}),
        ])
        if (!response.ok) throw Error('Song unavailable')
        const code = await response.text()
        if (signal.aborted) return
        await audio.load(code, {bars: song.bars, warmSamples: false})
        if (signal.aborted) return
        engine.current = audio
        const unsubscribe = audio.subscribe((_, state) => {
          setPlaying(state.playing)
          setBar(audio.position())
          if (state.error) setFailed(true)
        })
        signal.addEventListener('abort', unsubscribe, {once: true})
      }
      engine.current.seek(from >= song.bars ? 0 : from)
      await engine.current.play()
    } catch {
      if (!signal.aborted) setFailed(true)
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }

  return <section className={styles.feature} aria-labelledby="record">
    <a href={'/s/' + song.slug} aria-label={'Open ' + song.title + ' in 128 Computer'} className={styles.art}>
      {playing ? <Suspense fallback={still}><LiveCover song={song} playing size="large" res="card"/></Suspense> : still}
    </a>
    <div className={styles.track}>
      <h2 id="record">{song.title}</h2>
      <div className={styles.meta}>{song.genre} · {song.bpm} BPM · {song.bars} bars</div>
    </div>
    <div className={styles.player}>
      <button type="button" aria-disabled={busy} className={styles.play}
        aria-label={(busy ? 'Loading ' : playing ? 'Pause ' : 'Play ') + song.title}
        onClick={() => { if (!busy) playing ? engine.current?.pause() : void play() }}>
        {busy ? '…' : <Icon name={playing ? 'pause' : 'play'} size={21}/>}
      </button>
      <input type="range" min={0} max={song.bars} step={0.1} value={bar} disabled={busy} aria-label="Song position"
        style={{'--fill-to': (100 * bar / song.bars) + '%'}}
        aria-valuetext={formatTime(bar * seconds)} onChange={e => {
          const next = e.currentTarget.valueAsNumber
          setBar(next)
          engine.current?.seek(next)
        }}/>
      <span className={styles.time}>{formatTime(bar * seconds)} / {formatTime(song.bars * seconds)}</span>
    </div>
    <div className={styles.story}>
      {failed && <p role="alert">Couldn’t play the track. Try again or open it in 128 Computer.</p>}
      {children}
      <div className={styles.links}>
        <button type="button" disabled={busy} onClick={() => play(ending)}>Play from bar {ending + 1}</button>
        <a href={'/s/' + song.slug}>Open in 128 Computer ↗</a>
        {song.hasLinerNotes && <a href={'/s/' + song.slug + '#notes'}>Liner notes</a>}
      </div>
    </div>
  </section>
}
