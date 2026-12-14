'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useCallback, useEffect, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {onFrame} from '../../lib/audio/frame'
import {bindPlaybackSpace} from '../../lib/audio/playbackSpace'
import type {Song} from '../../lib/contracts'
import {formatTime} from '../../lib/song/parse'
import {mainOrigin, isGuest} from '../../lib/guest'
import {songPath, type SongSource} from '../../lib/songLinks'
import {ComposerCredit} from '../brand/ProviderMark'
import LiveCover from '../brand/LiveCover'
import Icon from '../Icon'
import styles from './Listener.module.css'

export default function Listener({song, code, source}: {song: Song, code: string, source: SongSource}) {
  const {bars, bpm, sections, title} = song
  const [state, setState] = useState(engine.getState)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [position, setPosition] = useState(0)
  const ready = useRef(false), attempt = useRef(0), pending = useRef(0)
  const loading = busy || state.starting
  const duration = bars * 240 / bpm
  const section = sections.filter(s => s.bar <= position).at(-1)
  const url = (mode: 'p' | 'r' | 'poster') => mainOrigin() + songPath(mode, source)
  const target = isGuest() ? '_blank' : '_self'

  useEffect(() => {
    const off = engine.subscribe(() => setState(engine.getState()))
    let last = 0
    const stopFrame = onFrame(now => {
      if (ready.current && now - last > 80) { last = now; setPosition(engine.position()) }
    })
    return () => { ++attempt.current; off(); stopFrame(); if (ready.current) engine.pause() }
  }, [])
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(''), 2400)
    return () => clearTimeout(timer)
  }, [copied])

  const toggle = useCallback(async () => {
    const id = ++attempt.current
    if (busy || engine.getState().starting || engine.getState().playing) {
      engine.pause()
      setBusy(false)
      return
    }
    setError('')
    setBusy(true)
    try {
      if (!ready.current) {
        const result = await engine.load(code, {bars})
        if (id !== attempt.current || result?.stale) return
        ready.current = true
        engine.seek(pending.current)
      }
      await engine.play()
    } catch (e) {
      if (id === attempt.current) setError(e.message || 'Couldn’t play this song. Try again.')
    } finally {
      if (id === attempt.current) setBusy(false)
    }
  }, [busy, code, bars])
  useEffect(() => bindPlaybackSpace(toggle), [toggle])

  function seek(bar: number) {
    pending.current = bar
    setPosition(bar)
    if (ready.current) engine.seek(bar)
  }

  return <main className={styles.page}>
    <nav className={styles.nav}>
      <a className="brandRow" aria-label="128.computer" href={mainOrigin() + '/'} target={target} rel="noopener">
        <span className="brandMark">128</span><span className="brandName">128<span>.computer</span></span>
      </a>
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(url('p')); setCopied('Link copied') }
        catch { setCopied('Copy the address above') }
      }}><Icon name="copy" size={16}/><span aria-live="polite">{copied || 'Copy link'}</span></button>
    </nav>
    <article className={styles.record}>
      <div className={styles.sleeve}><LiveCover song={song} size="large" res="full" playing={state.playing}/></div>
      <div className={styles.info}>
        <div className={styles.facts}>{[song.genre, bpm + ' BPM', song.key].filter(Boolean).join(' · ')}</div>
        <h1>{title}</h1>
        {song.by && <div className={styles.by}><ComposerCredit by={song.by}/></div>}
        <div className={styles.controls}>
          <button className={styles.play} onClick={toggle} aria-label={loading ? 'Cancel loading' : state.playing ? 'Pause' : 'Play'}>
            {loading ? <span className="previewSpinner" aria-hidden="true" style={{width:26,height:26}}/> : <Icon name={state.playing ? 'pause' : 'play'} size={32}/>}
          </button>
          <div className={styles.transport}>
            <div className={styles.current}>
              <span>{loading ? 'Loading…' : section?.name || title}</span>
              <time>{formatTime(position * 240 / bpm)} / {formatTime(duration)}</time>
            </div>
            <div className={styles.timeline} style={{'--pos': (100 * position / bars) + '%'}}>
              <div className={styles.rail}>{sections.slice(1).filter(s => s.bar < bars).map((s, i) =>
                <i key={i} style={{left: (s.bar * 100 / bars) + '%'}}/>)}</div>
              <input type="range" min={0} max={bars} step={0.01} value={position} aria-label="Seek"
                onKeyDown={e => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                  e.preventDefault()
                  seek(Math.max(0, Math.min(bars, position + (e.key === 'ArrowRight' ? 5 : -5) * bpm / 240)))
                }}
                aria-valuetext={formatTime(position * 240 / bpm)} onChange={e => seek(e.target.valueAsNumber)}/>
            </div>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className={styles.links}>
          <a href={url('r')} target={target} rel="noopener" onClick={() => engine.pause()}><Icon name="remix" size={17}/>Open in 128 Computer ↗</a>
          <a href={url('poster')} target={target} rel="noopener"><Icon name="poster" size={17}/>Poster</a>
        </div>
      </div>
    </article>
  </main>
}
