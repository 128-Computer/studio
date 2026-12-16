// SPDX-License-Identifier: AGPL-3.0-or-later
// Where text sits in an editor. The editor is monospaced with fixed-height
// lines, so an offset maps to x/y with arithmetic: no DOM reads per note.

export function lineStarts(text) {
  const a = [0]
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) a.push(i + 1)
  return a
}

export function lineAt(starts, offset) {
  let lo = 0, hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= offset) lo = mid; else hi = mid - 1
  }
  return lo
}

export function colOf(text, from, to) {
  let c = 0
  for (let i = from; i < to; i++) c += text.charCodeAt(i) === 9 ? 2 - (c % 2) : 1
  return c
}

// {line, x, y} in the editor layer for a text offset; null before measuring.
export function pointAt(entry, offset) {
  const {text, lines, m} = entry
  if (!m?.ch || !lines) return null
  const line = lineAt(lines, offset)
  return {line, x: m.left + colOf(text, lines[line], offset) * m.ch, y: m.top + line * m.lh}
}

// One box per line a range covers.
export function boxesFor(entry, start, end) {
  const {text, lines, m} = entry
  if (!m?.ch || !lines) return []
  const out = []
  let a = start
  while (a < end) {
    const line = lineAt(lines, a)
    const lineEnd = (lines[line + 1] ?? text.length + 1) - 1
    const b = Math.min(end, lineEnd)
    if (b > a) {
      const x = m.left + colOf(text, lines[line], a) * m.ch
      out.push({x, y: m.top + line * m.lh, w: colOf(text, a, b) * m.ch})
    }
    a = lineEnd + 1
  }
  return out
}

// Like boxesFor, but includes newline tails and blank lines for multi-card selection highlights.
export function selectionBoxes(entry, start, end) {
  const {text, lines, m} = entry
  if (!m?.ch || !lines || end <= start) return []
  const out = []
  let a = Math.max(0, start)
  const limit = Math.min(text.length, end)
  while (a < limit) {
    const line = lineAt(lines, a)
    const lineEnd = (lines[line + 1] ?? text.length + 1) - 1
    const b = Math.min(limit, lineEnd)
    const spansNewline = limit > lineEnd
    const cols = colOf(text, a, b)
    const w = cols > 0 ? (cols + (spansNewline ? 0.5 : 0)) * m.ch : (spansNewline ? 0.65 * m.ch : 0)
    if (w > 0) {
      const x = m.left + colOf(text, lines[line], a) * m.ch
      out.push({x, y: m.top + line * m.lh, w, h: m.lh})
    }
    a = lineEnd + 1
  }
  return out
}

// The text offset nearest a point in the layer.
export function offsetAt(entry, x, y) {
  const {text, lines, m} = entry
  if (!m?.ch || !lines) return 0
  const line = Math.max(0, Math.min(lines.length - 1, Math.floor((y - m.top) / m.lh)))
  const start = lines[line], end = (lines[line + 1] ?? text.length + 1) - 1
  const want = Math.max(0, Math.round((x - m.left) / m.ch))
  let i = start
  while (i < end && colOf(text, start, i + 1) <= want) i++
  return i
}
