// Regions depend only on the code, so they're cached per code hash; recent songs persist within a size budget.

const memory = new Map()
const PREFIX = '128.arrange2.'
const BUDGET = 1_500_000

export function hashCode(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(36) + '.' + text.length.toString(36)
}

const keyFor = (code, bars) => 'source3.' + hashCode(code) + '.' + bars
const stored = () => Object.keys(localStorage).filter(k => k.startsWith(PREFIX))

export function readAnalysis(slug, code, bars) {
  if (!slug || !code) return null
  const key = keyFor(code, bars)
  const hit = memory.get(slug)
  if (hit?.key === key) return hit.value
  try {
    const entry = JSON.parse(localStorage.getItem(PREFIX + slug))
    if (entry?.key !== key) return null
    memory.clear()
    memory.set(slug, entry)
    return entry.value
  } catch { return null }
}

export function writeAnalysis(slug, code, bars, value) {
  if (!slug || !code) return
  const entry = {key: keyFor(code, bars), value, at: Date.now()}
  memory.clear()
  memory.set(slug, entry)
  try {
    // Ignore oversized entries before allocating a giant JSON string.
    let notes = 0
    for (const track of Object.values<{regions: {events?: unknown[]}[]}>(value)) {
      for (const region of track.regions) notes += region.events?.length ?? 0
      if (notes > 15000) return
    }
    const text = JSON.stringify(entry)
    if (text.length > BUDGET) return
    let room = BUDGET - text.length
    const others = stored().filter(k => k !== PREFIX + slug)
      .map((k): [string, number, number] => { const v = localStorage.getItem(k) ?? ''; return [k, v.length, Number(v.match(/"at":(\d{13})}$/)?.[1] ?? 0)] }).sort((a, b) => b[2] - a[2])
    for (const [k, size] of others) { if (size <= room) room -= size; else localStorage.removeItem(k) }
    localStorage.setItem(PREFIX + slug, text)
  } catch { /* Quota or storage disabled. The current song remains in memory. */ }
}

// Run fn in idle time, falling back to a timeout where requestIdleCallback is missing.
export function whenIdle(fn) {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(fn, {timeout: 50})
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(() => fn({timeRemaining: () => 12, didTimeout: true}), 0)
  return () => clearTimeout(id)
}

// Placeholder blocks for a track before its analysis exists: the same 8-bar
// grid the real regions use, minus spans its arrange() marks as silence.
export function skeletonRegions(bars, text = '') {
  const silent = new Uint8Array(bars)
  const arr = text.match(/arrange\(([\s\S]*?)\n\)/) ?? text.match(/arrange\(([^\n]*)\)/)
  if (arr) {
    let at = 0
    for (const m of arr[1].matchAll(/\[\s*(\d+)\s*,\s*([^\]]*?)\s*\]/g)) {
      const n = Number(m[1])
      if (/^silence$/.test(m[2])) silent.fill(1, at, Math.min(bars, at + n))
      at += n
    }
  }
  const out = []
  for (let b = 0; b < bars; b += 8) {
    const end = Math.min(bars, b + 8)
    let from = b
    while (from < end && silent[from]) from++
    let to = end
    while (to > from && silent[to - 1]) to--
    if (to > from) out.push({from, to})
  }
  return out
}
