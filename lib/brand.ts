// SPDX-License-Identifier: AGPL-3.0-or-later

export const DISPLAY = '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif'
const DISPLAY_WEIGHT = 800
export const MONO = '"SF Mono", ui-monospace, Menlo, monospace'

// Each pair passes WCAG AA for large text both ways.
export const PAIRS = [
  {id: 'signal', ground: '#d8ff1f', ink: '#2323ff'},
  {id: 'flare', ground: '#ff4a1c', ink: '#fff3df'},
  {id: 'ultra', ground: '#2323ff', ink: '#f1efe6'},
  {id: 'night', ground: '#0c0c0d', ink: '#e4ff3a'},
  {id: 'paper', ground: '#eeebe2', ink: '#0c0c0d'},
  {id: 'bubblegum', ground: '#ff9fd4', ink: '#141414'},
  {id: 'mint', ground: '#9dffcf', ink: '#0d2a1f'},
  {id: 'sun', ground: '#ffd21f', ink: '#141414'},
  {id: 'lilac', ground: '#c9b6ff', ink: '#1d1450'},
  {id: 'forest', ground: '#0f3d2b', ink: '#d8ff1f'},
  {id: 'cobalt', ground: '#0c0c0d', ink: '#6f8bff'},
]

export function hash(s) {
  let h = 2166136261
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return h
}
export function pairFor(song, shift = 0) {
  const slug = typeof song === 'string' ? song : song?.slug ?? ''
  const words = typeof song === 'object' && song?.cover ? String(song.cover).replace(/\{.*$/s, '').trim().toLowerCase().split(/\s+/) : []
  const named = PAIRS.findIndex(p => words.includes(p.id))
  const i = named >= 0 ? named : hash(slug) % PAIRS.length
  return PAIRS[(i + shift) % PAIRS.length]
}

export function drawMark(g, x, y, size, color, steps = '1000100010001000') {
  const cell = size / 16, gap = Math.max(1, cell * .22)
  g.save()
  g.fillStyle = color
  g.strokeStyle = color
  g.lineWidth = Math.max(1, cell * .12)
  for (let i = 0; i < 16; i++) {
    const cx = x + i * cell
    if (steps[i] === '1') g.fillRect(cx, y, cell - gap, cell - gap)
    else g.strokeRect(cx + g.lineWidth / 2, y + g.lineWidth / 2, cell - gap - g.lineWidth, cell - gap - g.lineWidth)
  }
  g.restore()
}

export const display = px => `${DISPLAY_WEIGHT} ${px}px ${DISPLAY}`
export const mono = (px, weight = 500) => `${weight} ${px}px ${MONO}`
