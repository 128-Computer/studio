// Edits made in the UI that are written back into the song's code: the
// header (`// @title`, `// @genre`, `// @section`…), track names (the
// `// Name` comment above a track) and whole tracks. Everything is pure and
// returns new code; the studio sets it and re-evaluates like any other edit.
import type {Track} from '../contracts'
import {splitTracks} from './parse.ts'

const oneLine = (v: unknown) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim()

// The header is the run of comment and blank lines before the first code.
function headerEnd(lines: string[]) {
  let i = 0
  while (i < lines.length && (!lines[i].trim() || lines[i].startsWith('//'))) i++
  return i
}

// Set `// @key value`, adding the line if it's missing. An empty value removes
// the line (except @title, which is never emptied here).
export function setMetaField(code: string, key: string, value: string | number) {
  const v = oneLine(value)
  const lines = code.split('\n')
  const end = headerEnd(lines)
  const re = new RegExp('^//\\s*@' + key + '(\\s|$)')
  const at = lines.slice(0, end).findIndex(l => re.test(l))
  if (at >= 0) {
    if (!v && key !== 'title') lines.splice(at, 1)
    else lines[at] = `// @${key} ${v}`
    return lines.join('\n')
  }
  if (!v) return code
  if (key === 'title') return `// @title ${v}\n` + code
  // After the title, or after the last header field.
  let after = lines.slice(0, end).findIndex(l => /^\/\/\s*@title\b/.test(l))
  if (key !== 'genre') lines.slice(0, end).forEach((l, i) => { if (/^\/\/\s*@\w+/.test(l) && !/^\/\/\s*@section\b/.test(l)) after = i })
  lines.splice(after + 1, 0, `// @${key} ${v}`)
  return lines.join('\n')
}

// Rename the section starting at `bar` (0-based). The implicit "Start"
// section at bar 1 gets its own `// @section 1 Name` line.
export function renameSection(code: string, bar: number, name: string) {
  const v = oneLine(name)
  if (!v) return code
  const lines = code.split('\n')
  const end = headerEnd(lines)
  for (let i = 0; i < end; i++) {
    const m = lines[i].match(/^(\/\/\s*@section\s+)(\d+)(\s+).*$/)
    if (m && Number(m[2]) - 1 === bar) { lines[i] = m[1] + m[2] + m[3] + v; return lines.join('\n') }
  }
  const firstSection = lines.slice(0, end).findIndex(l => /^\/\/\s*@section\b/.test(l))
  let at = firstSection
  if (at < 0) { at = 0; lines.slice(0, end).forEach((l, i) => { if (/^\/\/\s*@\w+/.test(l)) at = i + 1 }) }
  lines.splice(at, 0, `// @section ${bar + 1} ${v}`)
  return lines.join('\n')
}

// A track's display name is the `// Name` comment on its first line.
const TITLE = /^\/\/\s*([^@].{0,40})$/
export function renameTrack(code: string, track: Pick<Track, 'start' | 'title'>, name: string) {
  const v = oneLine(name).replace(/^@+/, '').slice(0, 40).trim()
  if (!v) return code
  const lineEnd = code.indexOf('\n', track.start)
  const first = code.slice(track.start, lineEnd < 0 ? code.length : lineEnd)
  if (track.title && TITLE.test(first)) return code.slice(0, track.start) + '// ' + v + code.slice(track.start + first.length)
  return code.slice(0, track.start) + '// ' + v + '\n' + code.slice(track.start)
}

// Replace identifiers in code, leaving strings and comments alone.
function renameIdents(text: string, map: Map<string, string>) {
  if (!map.size) return text
  const re = new RegExp('(?<![\\w$.])(' + [...map.keys()].map(k => k.replace(/\$/g, '\\$')).join('|') + ')(?![\\w$])', 'g')
  let out = '', i = 0
  const code = (s: string) => s.replace(re, m => map.get(m) ?? m)
  while (i < text.length) {
    let j = i
    while (j < text.length && !'"\'`/'.includes(text[j])) j++
    if (text[j] === '/' && text[j + 1] !== '/' && text[j + 1] !== '*') { out += code(text.slice(i, j + 1)); i = j + 1; continue }
    out += code(text.slice(i, j))
    if (j >= text.length) break
    let k = j + 1
    if (text[j] === '/' && text[k] === '/') { while (k < text.length && text[k] !== '\n') k++ }
    else if (text[j] === '/') { k = text.indexOf('*/', k + 1); k = k < 0 ? text.length : k + 2 }
    else { while (k < text.length && text[k] !== text[j]) { if (text[k] === '\\') k++; k++ } k++ }
    out += text.slice(j, k)
    i = k
  }
  return out
}

// Copy a track below itself under a new label. Names it declares (consts,
// functions, `kick_` variations) are renamed in the copy so nothing clashes.
export function duplicateTrack(code: string, track: Track) {
  const text = code.slice(track.start, track.end)
  const taken = (name: string) => new RegExp('(?<![\\w$])' + name.replace(/\$/g, '\\$') + '(?![\\w$])').test(code)
  let n = 2
  while (taken(track.id + n) || taken(track.id + n + '_')) n++
  const id = track.id + n
  const map = new Map([[track.id, id]])
  for (const m of text.matchAll(/\b(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/g)) {
    const name = m[1]
    if (map.has(name)) continue
    if (name.startsWith(track.id)) map.set(name, id + name.slice(track.id.length))
    else { let k = 2; while (taken(name + k)) k++; map.set(name, name + k) }
  }
  let copy = renameIdents(text, map)
  const copyTrack = splitTracks(copy).find(t => t.id === id) ?? {start: 0}
  copy = renameTrack(copy, copyTrack, track.name + ' copy')
  return {code: code.slice(0, track.end) + '\n\n' + copy + code.slice(track.end), id}
}

export function deleteTrack(code: string, track: Track) {
  const before = code.slice(0, track.start).replace(/\n+$/, '\n')
  const after = code.slice(track.end).replace(/^\n+/, '')
  return before + (after ? '\n' + after : '')
}

// Does it still parse? Edits that break the code are not applied.
export async function parses(code: string) {
  try {
    const {transpiler} = await import('@strudel/transpiler')
    transpiler(code, {emitMiniLocations: false, emitWidgets: false, wrapAsync: true})
    return true
  } catch { return false }
}
