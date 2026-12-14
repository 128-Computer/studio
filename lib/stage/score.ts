// SPDX-License-Identifier: AGPL-3.0-or-later
// All offsets are UTF-16 indices in the last successful evaluation. No code is
// evaluated in the projection window, including code from a connected folder.
export type Strike = {track: string, at: number, duration: number, pitch?: number | null, locations: {start: number, end: number, origin?: 'call' | 'mini'}[]}
export type SourceLine = {no: number, at: number, text: string}
export type Part = {id: string, line: SourceLine, order: number, length: number}
export type Score = {parts: Part[], lines: SourceLine[]}

export function indexScore(source: string, ids: string[]): Score {
  const lines: SourceLine[] = []
  const labels = new Map<string, {line: SourceLine, length: number}>()
  const known = new Set(ids)
  let at = 0, anonymous = 0
  for (const raw of source.split('\n')) {
    const text = raw.trim()
    const line = {no: lines.length + 1, at: at + raw.length - raw.trimStart().length, text}
    lines.push(line)
    at += raw.length + 1
    const label = /^([$\w]+)\s*:(?!:)/.exec(text)?.[1]
    if (!label) {
      const named = /\.p\(\s*['"]([\w]+)['"]\s*\)/.exec(text)?.[1]
      if (named && known.has(named)) labels.set(named, {line, length: text.match(/^[\w$.]+/)?.[0].length ?? 1})
      continue
    }
    const name = (label.includes('$') ? label + anonymous++ : label).replace(/^_|_$/g, '')
    if (known.has(name)) labels.set(name, {line, length: label.length})
  }
  if (!labels.size && ids.length === 1) {
    const line = lines.findLast(l => l.text && !l.text.startsWith('//') && !/^[)}.\]]/.test(l.text))
    if (line) labels.set(ids[0], {line, length: line.text.match(/^[\w$]+/)?.[0].length ?? 1})
  }
  const parts: Part[] = []
  for (const id of ids) {
    const entry = labels.get(id)
    if (!entry) continue
    parts.push({id, ...entry, order: parts.length})
  }
  return {parts, lines}
}

function sourceLine(lines: SourceLine[], at: number) {
  let left = 0, right = lines.length
  while (left < right) {
    const mid = (left + right) >> 1
    if (lines[mid].at <= at) left = mid + 1
    else right = mid
  }
  const line = lines[left - 1]
  if (!line || at >= line.at + line.text.length || line.text.startsWith('//')) return
  return line
}

// Runtime-generated mini-notation sometimes reports string-relative positions.
// Only mark tokens inside source strings. Other hits illuminate the track label.
export function noteLine(lines: SourceLine[], start: number, end: number) {
  const line = sourceLine(lines, start)
  if (!line || end <= start || end > line.at + line.text.length) return
  let quote = ''
  for (let i = 0; i < start - line.at; i++) {
    const c = line.text[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = ''
    } else if (c === '"' || c === "'" || c === '`') quote = c
    else if (c === '/' && line.text[i + 1] === '/') return
  }
  return quote ? line : undefined
}

export type Played = Strike & {marks: {line: SourceLine, start: number, end: number, origin?: 'call' | 'mini'}[]}
export class PerformanceScore {
  source: Score = {lines: [], parts: []}
  events: Played[] = []
  visible: Part[] = []
  private lastPick = -Infinity
  private cursor = 0

  load(code: string, ids: string[]) {
    this.source = indexScore(code, ids)
    this.clear()
    this.visible = []
  }

  clear() {
    this.events = []
    this.lastPick = -Infinity
    this.cursor = 0
  }

  receive(hits: Strike[]) {
    for (const h of hits) {
      const marks = []
      for (const loc of h.locations) {
        const line = loc.origin ? sourceLine(this.source.lines, loc.start) : noteLine(this.source.lines, loc.start, loc.end)
        if (line && loc.end > loc.start) marks.push({line, ...loc, end: Math.min(loc.end, line.at + line.text.length)})
      }
      this.events.push({...h, marks})
    }
    if (this.events.length > 768) this.events.splice(0, this.events.length - 768)
  }

  // Favor sounding parts, keep their slots stable, and only replace an idle
  // part at a beat boundary. A drum roll must never scroll the whole screen.
  select(now: number, beat: number, count: number, barMs: number) {
    const size = Math.min(count, this.source.parts.length)
    if (this.lastPick === beat && this.visible.length === size) return this.visible
    const rotate = this.lastPick >= 0 && Math.floor(beat / 8) > Math.floor(this.lastPick / 8)
    this.lastPick = beat
    this.events = this.events.filter(h => now - h.at < Math.max(2 * barMs, h.duration))
    const active = new Set<string>()
    for (const h of this.events) {
      if (h.at <= now + 100 && now - h.at < Math.max(barMs, h.duration)) active.add(h.track)
    }
    const stable = this.visible.length === size && this.visible.every(p => active.has(p.id))
    this.visible = this.visible.slice(0, size)
    const missing = this.source.parts.filter(p => !this.visible.includes(p))
    const incoming = missing.filter(p => active.has(p.id))
    for (let i = 0; i < size; i++) {
      if (this.visible[i] && (active.has(this.visible[i].id) || !incoming.length)) continue
      this.visible[i] = incoming.shift() ?? missing.find(p => !this.visible.includes(p))
    }
    // Dense arrangements can sustain dozens of voices. Rotate one slot per
    // two bars so the first few drum tracks can't monopolize the display.
    if (rotate && stable && size && incoming.length) {
      const index = Math.floor(beat / 8) % size
      const next = incoming.find(p => p.order >= this.cursor) ?? incoming[0]
      this.visible[index] = next
      this.cursor = next.order + 1
    }
    return this.visible
  }
}

// A single contiguous slice of the evaluated source per voice. A sampler
// shows its generating call in place of the mixer declaration.
export function playingLine(part: Part, recent: Played | undefined, hits: Played[], columns: number) {
  const focus = recent?.marks.find(m => m.origin === 'call') ??
    recent?.marks.find(m => m.line !== part.line) ?? recent?.marks.at(-1)
  const line = focus?.line ?? part.line
  const call = focus?.origin === 'call'
  const start = call ? focus.start : line.at
  const end = call ? focus.end : line.at + line.text.length
  const offset = !focus || call ? start : Math.max(start, Math.min(end - columns, focus.start - Math.floor(columns / 2)))
  const text = line.text.slice(offset - line.at, Math.min(end, offset + columns) - line.at)
  const ranges = hits.flatMap(hit => hit.marks.filter(m => m.line === line).map(m => {
    const width = m.origin === 'call' && m.end - m.start > 26
      ? line.text.slice(m.start - line.at).match(/^[\w$]+/)?.[0].length : 0
    return {start: m.start - offset, end: (width ? m.start + width : m.end) - offset}
  }))
  if (!ranges.length && hits.length && line === part.line) ranges.push({start: 0, end: part.length})
  return {text, ranges}
}
