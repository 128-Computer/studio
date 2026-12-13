// SPDX-License-Identifier: GPL-3.0-or-later
// iOS (every browser on iPhone) starts audio only from inside a tap, and the
// silent switch mutes Web Audio unless the page asks for media playback. Make
// and resume the context synchronously on the first gesture, play one silent
// sample, and hand the same context to the engine.
import {runtime as G} from './hot'

export function audioContext(): AudioContext {
  G.audioContext ??= new AudioContext({latencyHint: 'interactive'})
  return G.audioContext
}

function unlock() {
  try {
    const nav = navigator as Navigator & {audioSession?: {type: string}}
    if (nav.audioSession) nav.audioSession.type = 'playback'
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
  for (const e of EVENTS) addEventListener(e, unlock, true)
}
