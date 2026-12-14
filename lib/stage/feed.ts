'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Feeds the visuals window over a BroadcastChannel. Hits come from the
// scheduler with the time they will sound, so visuals land on the beat.
import type {Strike} from './score'
import * as engine from '../audio/engine'
import {hitOf, midiOf, silentHap} from './hits'
export {COARSE, hitOf, silentHap} from './hits'

const NAME = '128-stage'
// A studio owns its pop-out. Commands in one window must never toggle
// playback or seek in another open song.
const studioId = Math.random().toString(36).slice(2)
let screen: Window | null

export function openStage() {
  if (!screen || screen.closed) screen = window.open('/stage', NAME + '-' + studioId, 'popup,width=1280,height=720')
  screen?.focus()
}

function kindOf(track = '', value: import('../contracts').Voice = {}) { return hitOf(track, value).kind }

export function startStageFeed(getSong: () => Partial<import('../contracts').Song> & {names?: Record<string, string>, source?: string} = () => ({})) {
  const channel = new BroadcastChannel(NAME)
  const spec = new Uint8Array(1024), wave = new Uint8Array(2048)
  const specOut = new Uint8Array(128), waveOut = new Uint8Array(512)
  let hits = [], last = 0, lastSong = '', raf = 0, expires = 0
  let hidden: ReturnType<typeof setInterval> | undefined

  // Source never goes on the shared broadcast channel. Only the same-origin
  // pop-out opened by this tab can request it, and only while Live code is on.
  let until = 0, sent: string | undefined, strikes: Strike[] = []
  const request = (e: MessageEvent) => {
    // Reloading the studio replaces its JS state, but the browser retains
    // the opener relationship. Recover that exact window, even after HMR.
    if (e.origin === location.origin && e.data?.type === 'stage-link' && e.source) {
      const popup = e.source as Window
      try {
        if (popup.opener !== window || popup.location.pathname !== '/stage') return
        if (screen && !screen.closed && screen !== popup) return
        screen = popup
        popup.postMessage({type: 'stage-linked', studioId}, location.origin)
      } catch { /* The pop-out navigated away. */ }
      return
    }
    if (!screen || e.source !== screen || e.origin !== location.origin || e.data?.type !== 'stage-code' || e.data.studioId !== studioId) return
    until = e.data.enabled ? performance.now() + 3500 : 0
    if (!until || e.data.refresh) { sent = undefined; strikes = [] }
  }
  window.addEventListener('message', request)
  const offHap = engine.onHap(h => {
    if (!hidden || silentHap(h.value)) return
    const at = Date.now() + h.delay * 1000
    hits.push({k: kindOf(h.track, h.value), at, g: Math.min(1, (h.value?.gain ?? 1) * (h.value?.velocity ?? 1))})
    if (until && h.track && h.value?.velocity !== 0 && strikes.length < 256) {
      const ctx = engine.internals().webaudio?.getAudioContext?.()
      const latency = ctx?.outputLatency || ctx?.baseLatency || 0
      strikes.push({track: h.track, pitch: midiOf(h.value), at: at + latency * 1000,
        duration: Math.max(95, Math.min(8000, h.duration * 1000)), locations: h.locations.slice(0, 12).map(({start, end, origin}) => ({start, end, origin}))})
    }
    if (hits.length > 256) hits = hits.slice(-256)
  })

  const send = (force = false, reset = false) => {
    const now = performance.now()
    const s = engine.getState()
    if (!force && now - last < (s.playing ? 14 : 150)) return
    last = now
    const an = engine.masterAnalyser()
    let energy = 0
    if (an && s.playing) {
      an.getByteFrequencyData(spec)
      an.getByteTimeDomainData(wave)
      for (let i = 0; i < 128; i++) {
        const a = Math.floor(2 * Math.pow(370, i / 128)), b = Math.max(a + 1, Math.floor(2 * Math.pow(370, (i + 1) / 128)))
        let m = 0
        for (let k = a; k < b && k < spec.length; k++) m = Math.max(m, spec[k])
        specOut[i] = m
      }
      for (let i = 0; i < 512; i++) { const v = wave[i * 4]; waveOut[i] = v; energy += ((v - 128) / 128) ** 2 }
      energy = Math.sqrt(energy / 512)
    } else { specOut.fill(0); waveOut.fill(128) }
    const band = (a, b) => { let x = 0; for (let i = a; i < b; i++) x += specOut[i]; return x / (b - a) / 255 }
    const song = getSong()
    if (!song.slug) {
      if (lastSong || force) channel.postMessage({type: 'idle', studioId})
      lastSong = ''
      sent = undefined
      hits = []; strikes = []
      return
    }
    const pos = engine.position()
    const sections = song.sections ?? []
    let si = 0
    sections.forEach((x, k) => { if (x.bar <= pos) si = k })
    const active = engine.trackIds().filter(id => engine.trackLevel(id) > .04).map(id => song.names?.[id] ?? id)
    const msg = {
      type: 'audio', studioId, song: undefined, pos, bpm: engine.currentBpm() || song.bpm || 128, playing: s.playing,
      energy, low: band(0, 24), mid: band(24, 80), high: band(80, 128),
      spec: specOut, wave: waveOut, hits, active,
      section: sections[si]?.name ?? '', sectionIndex: si,
      sectionStart: sections[si]?.bar ?? 0, sectionEnd: sections[si + 1]?.bar ?? song.bars ?? 0,
      time: Date.now(),
    }
    const key = song.slug + '|' + song.title + '|' + song.bars + '|' + sections.length
    if (force || key !== lastSong) { msg.song = {title: song.title, genre: song.genre, key: song.key, bars: song.bars, sections, slug: song.slug}; lastSong = key }
    if (until && (now > until || !screen || screen.closed)) { until = 0; sent = undefined; strikes = [] }
    if (until) {
      const code = song.source ?? ''
      const changed = code !== sent
      if (changed || strikes.length || reset) {
        screen.postMessage({type: 'stage-score', studioId, reset,
          source: changed ? code : undefined, tracks: changed ? engine.trackIds() : undefined, strikes}, location.origin)
        sent = code
        strikes = []
      }
    }
    channel.postMessage(msg)
    hits = []
  }
  const stop = () => {
    cancelAnimationFrame(raf)
    clearInterval(hidden)
    hidden = undefined
    until = 0; sent = undefined; strikes = []
    hits = []
  }
  const loop = () => {
    if (performance.now() > expires) return stop()
    send()
    raf = requestAnimationFrame(loop)
  }
  let started = 0
  const offer = () => {
    if (getSong().slug) channel.postMessage({type: 'offer', studioId, playing: engine.getState().playing, started})
  }
  const offState = engine.subscribe((type, state) => {
    if (type !== 'transport' && type !== 'load') return
    if (!state.playing || type === 'load') { hits = []; strikes = [] }
    if (type === 'transport' && state.playing) {
      started = Date.now()
      offer()
    }
    // Transport changes must arrive even when the browser suspends rAF.
    if (hidden) send(true, state.playing || type === 'load')
  })
  channel.onmessage = ({data}) => {
    if (data?.type === 'discover') { offer(); return }
    if (data?.studioId !== studioId) return
    if (data.type === 'toggle') {
      if (getSong().slug) Promise.resolve(engine.toggle()).catch(() => channel.postMessage({type: 'blocked', studioId}))
      return
    }
    if (data.type === 'seek' && Number.isFinite(data.bar)) {
      if (getSong().slug) engine.seek(data.bar)
      return
    }
    if (data.type !== 'hello' && data.type !== 'ping') return
    expires = performance.now() + 3500
    if (!hidden) {
      hidden = setInterval(() => {
        if (performance.now() > expires) stop()
        else if (document.hidden) send()
      }, 33)
      raf = requestAnimationFrame(loop)
      send(true)
    } else if (data.type === 'hello') send(true)
  }
  return () => { stop(); offState(); offHap(); channel.close(); window.removeEventListener('message', request) }
}
