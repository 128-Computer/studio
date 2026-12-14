// SPDX-License-Identifier: AGPL-3.0-or-later
export const ROT = v => ({rotate: v + 'deg'})
export const SQ = v => ({scale: `${1 + v} ${1 - v}`})
export const SC = v => ({scale: 1 + v})
export const TX = v => ({translate: `${v}px 0`})
export const TY = v => ({translate: `0 ${v}px`})
const caches = new WeakMap<Function, Map<string, Keyframe[]>>()
// v(t) = amp·e^(−d·t)·cos(2πf·t)
export function spring(fmt, amp, f = 1.6, d = 5, attack = .1) {
  let springs = caches.get(fmt)
  if (!springs) caches.set(fmt, springs = new Map())
  const key = amp + ':' + f + ':' + d + ':' + attack
  let fr = springs.get(key)
  if (!fr) {
    fr = []
    for (let i = 0; i <= 14; i++) {
      const t = i / 14
      fr.push({...fmt(i === 14 ? 0 : Math.round(amp * Math.exp(-d * t) * Math.cos(2 * Math.PI * f * t) * 1000) / 1000), offset: attack + (1 - attack) * t})
    }
    springs.set(key, fr)
  }
  return fr
}
// Dropping the first keyframe lets a retrigger start from the current pose.
const soft = new WeakMap(), lastHit = new WeakMap()
function implicit(frames) {
  let out = soft.get(frames)
  if (!out) {
    const n = frames.length
    out = frames.map((f, i) => ({...f, offset: f.offset ?? i / (n - 1)}))
    if (out[0].offset === 0 && out.length > 2) out = out.slice(1)
    soft.set(frames, out)
  }
  return out
}
export function play(els, frames, ms = 420, delay = 0, gap = 60) {
  const fr = implicit(frames), prop = Object.keys(fr[0]).find(k => k !== 'offset'), now = performance.now()
  for (const el of els) {
    const seen = lastHit.get(el) ?? {}
    if (now - (seen[prop] ?? -1e9) < gap) continue
    seen[prop] = now
    lastHit.set(el, seen)
    el.animate(fr, {duration: ms, delay, easing: 'linear'})
  }
}
export function lean(els, deg, ms = 440) {
  for (const el of els) {
    const from = parseFloat(el.style.rotate) || 0
    el.style.rotate = deg + 'deg'
    el.animate([{rotate: from + 'deg'}, {rotate: deg + (deg - from) * .14 + 'deg', offset: .62}, {rotate: deg - (deg - from) * .04 + 'deg', offset: .85}, {rotate: deg + 'deg'}], {duration: ms, easing: 'cubic-bezier(.4, 0, .3, 1)'})
  }
}
export const flash = (els, ms = 260) => play(els, [{opacity: .25}, {opacity: 1}], ms)
