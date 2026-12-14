// SPDX-License-Identifier: AGPL-3.0-or-later
// "Copy reference": a plain-text pointer to part of a song that can be pasted
// into any AI chat. Right-click anything in the studio, or Cmd/Ctrl/Shift-click
// several things first, then copy them together.

export type RefItem =
  | {kind: 'song'}
  | {kind: 'track', track: string}
  | {kind: 'region', track: string, from: number, to: number, letter?: string}
  | {kind: 'section', name: string, from: number, to: number}

export type RefTrack = {id: string, name: string, start?: number, end?: number}
export type RefSource = {
  title: string, slug: string, bpm?: number, key?: string, genre?: string, bars?: number, by?: string,
  code: string, tracks: RefTrack[], url?: string, where?: string,
}

const MAX_LINES = 80
const bars = (from: number, to: number) => to - from <= 1 ? `bar ${from + 1}` : `bars ${from + 1}–${to}`
export const refKey = (r: RefItem) => r.kind === 'song' ? 'song' : r.kind === 'track' ? 't:' + r.track
  : r.kind === 'region' ? `r:${r.track}:${r.from}:${r.to}` : `s:${r.from}:${r.to}`

function line(src: RefSource, r: RefItem) {
  const t = 'track' in r ? src.tracks.find(x => x.id === r.track) : null
  const name = t ? `track “${t.name}” (\`${t.id}:\`)` : 'track' in r ? `track \`${r.track}\`` : ''
  if (r.kind === 'song') return 'the whole song'
  if (r.kind === 'track') return name[0].toUpperCase() + name.slice(1)
  if (r.kind === 'region') return `${name[0].toUpperCase() + name.slice(1)}, ${bars(r.from, r.to)}${r.letter ? ` (region ${r.letter})` : ''}`
  return `Section “${r.name}”, ${bars(r.from, r.to)}`
}

function codeOf(src: RefSource, t: RefTrack) {
  if (t.start == null || t.end == null) return null
  const first = src.code.slice(0, t.start).split('\n').length
  const lines = src.code.slice(t.start, t.end).replace(/\s+$/, '').split('\n')
  const shown = lines.slice(0, MAX_LINES)
  const more = lines.length - shown.length
  return {first, last: first + lines.length - 1, text: shown.join('\n') + (more > 0 ? `\n// … ${more} more lines` : '')}
}

export function referenceText(src: RefSource, items: RefItem[]): string {
  const facts = [src.bpm ? Math.round(src.bpm) + ' BPM' : '', src.key, src.genre, src.bars ? src.bars + ' bars' : ''].filter(Boolean).join(' · ')
  const out = [`128.computer song: “${src.title}” (${src.slug})`]
  if (facts) out.push(facts)
  if (src.url) out.push(src.url)
  if (src.where) out.push(src.where)
  const list = items.length ? items : [{kind: 'song'} as RefItem]
  out.push('', list.length === 1 ? 'Looking at: ' + line(src, list[0]) : 'Looking at:')
  if (list.length > 1) for (const r of list) out.push('- ' + line(src, r))
  const ids = [...new Set(list.flatMap(r => 'track' in r ? [r.track] : []))]
  const blocks = ids.map(id => src.tracks.find(t => t.id === id)).filter(Boolean).map(t => ({t, c: codeOf(src, t)})).filter(b => b.c)
  for (const {t, c} of blocks) out.push('', `Code for “${t.name}” (lines ${c.first}–${c.last}):`, '```js', c.text, '```')
  out.push('', 'Bars count from 1. Tracks are the labelled patterns in the song file (`label: pattern`).')
  return out.join('\n')
}

// One shared selection, so several views can add to it.
let picked: RefItem[] = []
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
export const subscribePicks = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const getPicks = () => picked
export const isPicked = (r: RefItem) => picked.some(p => refKey(p) === refKey(r))
let anchor: RefItem | null = null
export const getAnchor = () => anchor
export function togglePick(r: RefItem) {
  picked = isPicked(r) ? picked.filter(p => refKey(p) !== refKey(r)) : [...picked, r]
  anchor = r
  emit()
}
// Add a run of items (Shift-click), keeping what's already picked.
export function addPicks(items: RefItem[], last?: RefItem) {
  const have = new Set(picked.map(refKey))
  picked = [...picked, ...items.filter(r => !have.has(refKey(r)))]
  if (last) anchor = last
  emit()
}
export function clearPicks() { anchor = null; if (picked.length) { picked = []; emit() } }

let source: () => RefSource | null = () => null
export function setReferenceSource(get: () => RefSource | null) { source = get }

async function copy(text: string, what: string) {
  const {toast} = await import('sonner')
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Reference copied', {description: `${what}. Paste it into any AI chat.`})
  } catch {
    toast.error("Couldn't copy the reference", {description: 'The browser blocked the clipboard.'})
  }
}

export function copyReference(items: RefItem[]) {
  const src = source()
  if (!src) return
  const n = items.length
  return copy(referenceText(src, items), n > 1 ? `${n} items from ${src.title}` : src.title)
}

export function copySongReference(song: {title: string, slug: string, bpm?: number, key?: string, genre?: string, bars?: number}, extra: {url?: string, where?: string} = {}) {
  return copy(referenceText({...song, ...extra, code: '', tracks: []}, [{kind: 'song'}]), song.title)
}

// Menu items for a thing that can be referenced. When it's part of a
// multi-selection, the first item copies the whole selection.
export function referenceItems(r: RefItem) {
  const sel = getPicks()
  const inSel = sel.length > 1 && isPicked(r)
  return [
    inSel ? {label: `Copy reference to ${sel.length} items`, onAction: () => { copyReference(sel); clearPicks() }}
      : {label: 'Copy reference', onAction: () => copyReference([r])},
    {label: isPicked(r) ? 'Remove from selection' : 'Add to selection', shortcut: '⌘-click', onAction: () => togglePick(r)},
    sel.length > 0 && !inSel && {label: `Copy reference to selection + this (${sel.length + (isPicked(r) ? 0 : 1)})`, onAction: () => { copyReference(isPicked(r) ? sel : [...sel, r]); clearPicks() }},
    sel.length > 0 && {label: 'Clear selection', onAction: clearPicks},
  ]
}
