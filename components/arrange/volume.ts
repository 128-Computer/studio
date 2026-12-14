// SPDX-License-Identifier: AGPL-3.0-or-later
// All positions are zero-based cycles internally. Song authors number bars from one.
export type Point = [cycle: number, gain: number]
export type Volume = {kind: 'curve' | 'events', points: Point[]}
const MAX_POINTS = 1024

// Read literal pairs only. Never re-evaluate song code to draw a graph.
// These two helpers use cosine interpolation in the existing agent scores.
export function volumeCurve(text: string, bars: number, session = false): Point[] | undefined {
  const source = text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, ' ')
  const match = source.match(/\.gain\s*\(\s*(?:session\s*\?\s*)?(?:sweep|rideFader)\s*\(([^()]*)\)/)
  if (!match || source.match(/\.gain\s*\(/g)?.length !== 1) return
  const pair = /\s*\[\s*((?:\d*\.)?\d+)\s*,\s*((?:\d*\.)?\d+)\s*\]\s*(?:,|$)/y
  const points: Point[] = []
  const list = match[1].replace(/\bsession\s*\?\s*((?:\d*\.)?\d+)\s*:\s*((?:\d*\.)?\d+)/g, session ? '$1' : '$2').trim()
  while (pair.lastIndex < list.length) {
    const m = pair.exec(list)
    if (!m || points.length >= MAX_POINTS) return
    const x = Number(m[1]) - 1, gain = Number(m[2])
    if (x < 0 || x > bars || !Number.isFinite(gain) || (points.length && x <= points[points.length - 1][0])) return
    points.push([x, gain])
  }
  if (points.some(p => p[1] !== points[0][1])) return points
}

const blend = (from: number, to: number, t: number) => from + (to - from) * (.5 - .5 * Math.cos(Math.PI * t))

export function curveGain(points: Point[], at: number) {
  const index = nearestPoint(points, at)
  const right = points[index][0] < at ? index + 1 : index
  if (!right) return points[0][1]
  if (right === points.length) return points[right - 1][1]
  const [a, from] = points[right - 1], [b, to] = points[right]
  return blend(from, to, (at - a) / (b - a))
}

// Reuse the pattern queries made by the arrangement. For generated parts,
// retain the peak programmed gain per time bin, independently of velocity,
// recorded audio, voice envelopes, postgain and the live mixer.
export function collectGain(bars: number) {
  const bins = Math.min(MAX_POINTS, Math.ceil(bars * 8))
  const samples = new Map<number, Point>()
  let min = Infinity, max = -Infinity
  return {
    add(at: number, gain = 1) {
      if (!Number.isFinite(gain) || gain < 0 || !Number.isFinite(at) || at < 0 || at >= bars) return
      min = Math.min(min, gain)
      max = Math.max(max, gain)
      const key = Math.floor(at * bins / bars)
      const old = samples.get(key)
      if (!old || gain > old[1]) samples.set(key, [at, gain])
    },
    finish(text: string): Volume | undefined {
      // Includes conditional scores where the current mix uses a constant instead.
      if (max - min < 1e-7) return
      let curve = volumeCurve(text, bars)
      if (curve) {
        // Some scores switch individual values between two mixes. Match
        // the branch to the events already produced by this session.
        if (/\[\s*(?:\d*\.)?\d+\s*,\s*session\s*\?/.test(text)) {
          const alternate = volumeCurve(text, bars, true)
          if (alternate) {
            let difference = 0
            for (const [at, gain] of samples.values()) {
              difference += Math.abs(curveGain(curve, at) - gain) - Math.abs(curveGain(alternate, at) - gain)
            }
            if (difference > 0) curve = alternate
          }
        }
        return {kind: 'curve', points: curve}
      }
      const points = [...samples.values()].sort((a, b) => a[0] - b[0])
      if (points.some(p => p[1] !== points[0][1])) return {kind: 'events', points}
    },
  }
}

const db = (gain: number) => 20 * Math.log10(gain)
export function formatGain(gain: number) {
  return gain === 0 ? '−∞ dB' : (gain > 1 ? '+' : '') + db(gain).toFixed(1).replace('-', '−') + ' dB'
}

export function nearestPoint(points: Point[], at: number) {
  let left = 0, right = points.length - 1
  while (left < right) {
    const mid = (left + right) >> 1
    if (points[mid][0] < at) left = mid + 1
    else right = mid
  }
  return left && at - points[left - 1][0] < points[left][0] - at ? left - 1 : left
}

export function volumeGraph({kind, points}: Volume, barW: number, height: number, bars: number) {
  const levels = points.map(p => Math.max(-72, db(p[1])))
  const top = Math.ceil(Math.max(...levels) / 6) * 6
  const bottom = Math.min(top - 12, Math.floor(Math.min(...levels) / 6) * 6)
  const y = (gain: number) => 6 + (height - 12) * (top - Math.max(-72, db(gain))) / (top - bottom)
  const xy = (at: number, gain: number) => (at * barW).toFixed(2) + ' ' + y(gain).toFixed(2)
  let path = '', marks = ''
  if (kind === 'curve') path = 'M' + xy(0, points[0][1])
  points.forEach(([at, gain], i) => {
    const pos = xy(at, gain)
    if (kind === 'events') {
      path += 'M' + pos + 'h1.5'
      return
    }
    if (i) {
      const [start, from] = points[i - 1]
      const steps = Math.min(32, Math.ceil((at - start) * barW / 4))
      for (let k = 1; k < steps; k++) {
        const t = k / steps
        path += 'L' + xy(start + t * (at - start), blend(from, gain, t))
      }
    }
    path += 'L' + pos
    marks += 'M' + pos + 'h.01'
  })
  if (kind === 'curve') path += 'H' + (bars * barW).toFixed(2)
  return {path, marks, y, top, bottom}
}
