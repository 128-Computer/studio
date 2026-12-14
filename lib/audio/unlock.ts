// SPDX-License-Identifier: AGPL-3.0-or-later
// iOS (every browser on iPhone) starts audio only from inside a tap, and the
// silent switch mutes Web Audio unless the page asks for media playback. Make
// and resume the context synchronously on the first gesture, play one silent
// sample, and hand the same context to the engine.
import {runtime as G} from './hot'

export function audioContext(): AudioContext {
  G.audioContext ??= new AudioContext({latencyHint: 'interactive'})
  return G.audioContext
}

function playbackSession() {
  try {
    const nav = navigator as Navigator & {audioSession?: {type: string}}
    if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback'
  } catch {}
}

// A playing media element moves iOS into media playback, which the silent
// switch does not mute. Web Audio alone stays on the ringer. Half a second of
// silence, looped, does it where audioSession is missing or ignored in a frame.
function silentLoop() {
  if (G.silentLoop) return
  const rate = 8000, samples = rate / 2, data = new Uint8Array(44 + samples)
  const view = new DataView(data.buffer)
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) data[at + i] = s.charCodeAt(i) }
  text(0, 'RIFF'); view.setUint32(4, 36 + samples, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true)
  text(36, 'data'); view.setUint32(40, samples, true); data.fill(128, 44)
  const el = new Audio(URL.createObjectURL(new Blob([data], {type: 'audio/wav'})))
  el.loop = true
  el.setAttribute('playsinline', '')
  el.setAttribute('x-webkit-airplay', 'deny')
  G.silentLoop = el
  el.play().catch(() => { G.silentLoop = null })
}

function unlock() {
  try {
    playbackSession()
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))) silentLoop()
    const ctx = audioContext()
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    const src = ctx.createBufferSource()
    src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    src.connect(ctx.destination)
    src.start(0)
  } catch {}
  if (G.audioContext?.state === 'running') for (const e of EVENTS) removeEventListener(e, unlock, true)
}

const EVENTS = ['touchend', 'pointerup', 'click', 'keydown'] as const
export function installUnlock() {
  if (typeof window === 'undefined' || G.unlockInstalled) return
  G.unlockInstalled = true
  playbackSession()
  document.addEventListener('visibilitychange', () => { if (!document.hidden && G.silentLoop?.paused) G.silentLoop.play().catch(() => {}) })
  for (const e of EVENTS) addEventListener(e, unlock, true)
}
