'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// The player inside an <iframe>: cover, title, play, and every stem as a lane
// with its waveform. Click a stem to solo it.
import {useEffect, useMemo, useRef, useState} from 'react'
import {bindPlaybackSpace} from '../lib/audio/playbackSpace'
import {onFrame} from '../lib/audio/frame'
import type {LibrarySong} from '../lib/contracts'
import * as engine from '../lib/audio/engine'
import * as waves from '../lib/audio/waves'
import {splitTracks} from '../lib/song/parse'
import {HUE} from '../lib/colors'
import LiveCover from './brand/LiveCover'
import SongProgress from './code/SongProgress'
import Icon from './Icon'

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const BAR = 8, LANE = 14

async function eventsOf(id: string, bars: number, signal: AbortSignal) {
  const pattern = engine.getTrackPattern(id), out: waves.SampleEvent[] = []
  if (!pattern) return out
  let yieldAt = performance.now() + 4
  for (let start = 0; start < bars; start += 4) {
    if (performance.now() >= yieldAt) {
      await new Promise(resolve => setTimeout(resolve, 0))
      yieldAt = performance.now() + 4
    }
    if (signal.aborted) return []
    for (const h of pattern.queryArc(start, Math.min(start + 4, bars))) {
      if (!h.hasOnset() || !h.value || typeof h.value !== 'object') continue
      const v = h.value
      out.push({at: +h.whole.begin, len: +h.whole.end - +h.whole.begin, v: v.s ? {s: v.s, bank: v.bank, n: v.n, gain: v.gain, speed: v.speed, clip: v.clip, legato: v.legato} : undefined})
      if (out.length >= 20000) return out
    }
  }
  return out
}

const ticks = events => events.map(e => `M${(e.at * BAR).toFixed(1)} 3h${Math.max(.8, Math.min(e.len, 4) * BAR - .6).toFixed(1)}v${LANE - 6}h-${Math.max(.8, Math.min(e.len, 4) * BAR - .6).toFixed(1)}z`).join('')

export default function EmbedPlayer({song, code, href}: {song: LibrarySong, code: string, href: string}) {
  const [eng, setEng] = useState(engine.getState())
  const [phase, setPhase] = useState('loading')
  const [events, setEvents] = useState({})
  const [, setTick] = useState(0)
  const time = useRef(null), head = useRef(null), dots = useRef<Record<string, HTMLElement | null>>({})
  const tracks = useMemo(() => splitTracks(code), [code])
  const bars = song.bars || 1

  useEffect(() => engine.subscribe(() => setEng(engine.getState())), [])
  useEffect(() => waves.onWaves(v => setTick(v)), [])
  useEffect(() => {
    const controller = new AbortController()
    let live = true, detach: (() => void) | undefined
    engine.load(code, {bars}).then(async () => {
      if (!live) return
      detach = waves.observeSong(song.slug, bars, Object.fromEntries(tracks.map(t => [t.id, code.slice(t.start, t.end)])))
      const ev: Record<string, waves.SampleEvent[]> = Object.create(null)
      for (const id of engine.trackIds()) {
        ev[id] = await eventsOf(id, bars, controller.signal)
        if (!live) return
      }
      setEvents(ev)
      setPhase('ready')
      await engine.internals().sounds
      if (!live) return
      await waves.guessTracks(song.slug, Object.entries(ev), controller.signal)
    }).catch(() => live && setPhase('error'))
    return () => { live = false; controller.abort(); detach?.() }
  }, [code, bars, song.slug, tracks])
  useEffect(() => {
    const draw = () => {
      const pos = engine.position()
      if (time.current) time.current.textContent = clock(pos * 240 / (song.bpm || 120))
      head.current?.style.setProperty('--p', Math.min(1, pos / bars))
      for (const [id, el] of Object.entries(dots.current)) {
        if (!el) continue
        const [l, r] = engine.trackPeaks(id)
        el.style.opacity = String(.25 + Math.min(1, Math.sqrt(Math.max(l, r)) * 1.4) * .75)
      }
    }
    return onFrame(draw)
  }, [song.bpm, bars])

  useEffect(() => {
    if (phase === 'ready') return bindPlaybackSpace(engine.toggle)
  }, [phase])

  const toggle = () => phase === 'ready' && engine.toggle()
  const anySolo = Object.values(eng.mix ?? {}).some(m => m?.solo)
  const solo = id => engine.setMix(id, {solo: !eng.mix?.[id]?.solo})
  const total = clock(bars * 240 / (song.bpm || 120))

  return <main className="embed">
    <header className="embedHead">
      <a className="embedCover" href={href} target="_blank" rel="noopener"><LiveCover song={song} playing={eng.playing} size="large"/></a>
      <div className="embedBody">
        <a className="embedTitle" href={href} target="_blank" rel="noopener">{song.title}</a>
        <div className="embedMeta">{[song.by && `by ${song.by}`, song.genre, song.bpm && `${song.bpm} BPM`].filter(Boolean).join(' · ')}</div>
        <div className="embedControls">
          <button type="button" className={'embedPlay' + (phase === 'loading' ? ' busy' : '')} onClick={toggle} disabled={phase !== 'ready'}
            aria-label={phase === 'loading' ? 'Loading' : eng.playing ? 'Pause' : 'Play'}>
            {phase === 'loading' ? <i className="embedSpin" aria-hidden="true"/> : <Icon name={eng.playing ? 'pause' : 'play'} size={18}/>}
          </button>
          <span className="embedTime">{phase === 'error' ? "Couldn't load this song" : <><span ref={time}>0:00</span> / {total}</>}</span>
          <a className="embedBrand" href={href} target="_blank" rel="noopener">Open in 128.computer ↗</a>
        </div>
        <SongProgress/>
      </div>
    </header>
    <ol className="embedStems" aria-label="Stems" ref={head}>
      {tracks.map(t => {
        const env = waves.envelope(song.slug, t.id), wave = waves.wavePath(env, 0, bars, BAR, LANE)
        const on = eng.mix?.[t.id]?.solo, dim = t.muted || (anySolo && !on)
        return <li key={t.id} className={'embedStem' + (on ? ' solo' : '') + (dim ? ' dim' : '')} style={{color: HUE[t.hue], '--c': HUE[t.hue]}}>
          <button type="button" onClick={() => solo(t.id)} aria-pressed={!!on} title={on ? 'Unsolo' : 'Solo'}>
            <i ref={el => { dots.current[t.id] = el }}/>{t.name}
          </button>
          <svg viewBox={`0 0 ${bars * BAR} ${LANE}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={wave || ticks(events[t.id] ?? [])}/>
          </svg>
        </li>
      })}
      <span className="embedPlayhead" aria-hidden="true"/>
    </ol>
  </main>
}
