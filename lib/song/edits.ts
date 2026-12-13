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
const TITLE = /^\/\/\s*(?!@)\S.{0,119}$/
export function renameTrack(code: string, track: Pick<Track, 'start' | 'title'>, name: string) {
  const v = oneLine(name).replace(/^@+/, '').slice(0, 80).trim()
  if (!v) return code
  const lineEnd = code.indexOf('\n', track.start)
  const first = code.slice(track.start, lineEnd < 0 ? code.length : lineEnd)
  if (track.title && TITLE.test(first)) return code.slice(0, track.start) + '// ' + v + code.slice(track.start + first.length)
  return code.slice(0, track.start) + '// ' + v + '\n' + code.slice(track.start)
}

function stripNonCode(text: string) {
  let out = '', i = 0
  while (i < text.length) {
    const c = text[i], next = text[i + 1]
    if (c === '/' && next === '/') { while (i < text.length && text[i] !== '\n') { out += ' '; i++ } continue }
    if (c === '/' && next === '*') {
      out += '  '; i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) { out += text[i] === '\n' ? '\n' : ' '; i++ }
      if (i < text.length) { out += '  '; i += 2 }
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      const q = c
      out += ' '; i++
      while (i < text.length && text[i] !== q) {
        if (text[i] === '\\' && i + 1 < text.length) { out += '  '; i += 2; continue }
        out += text[i] === '\n' ? '\n' : ' '
        i++
      }
      if (i < text.length) { out += ' '; i++ }
      continue
    }
    out += c; i++
  }
  return out
}

// Replace identifiers in code, leaving strings, comments and object property keys alone.
function renameIdents(text: string, map: Map<string, string>, labelId: string) {
  if (!map.size) return text
  const TOK = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|([A-Za-z_$][\w$]*)|(\s+)|([\s\S])/g
  let out = '', prev = '', lineStart = true, depth = 0
  const braces: ('obj' | 'block')[] = []
  for (const m of text.matchAll(TOK)) {
    const [s, comment, str, ident, ws] = m
    if (comment || str || ws) {
      out += s
      if (ws && s.includes('\n')) lineStart = true
      else if (comment && s.includes('\n')) lineStart = true
      continue
    }
    if (ident && map.has(ident)) {
      const rest = text.slice((m.index ?? 0) + s.length)
      const nextNonWs = rest.match(/^\s*([\s\S])/)?.[1] ?? ''
      const isTopLabel = lineStart && depth === 0 && (ident === labelId || ident === '_' + labelId) && /^\s*:(?!:)/.test(rest)
      const at = m.index ?? 0
      const isPropAccess = prev === '.' && text.slice(Math.max(0, at - 3), at) !== '...'
      const inObj = braces[braces.length - 1] === 'obj'
      const isObjKey = !isTopLabel && (prev === '{' || prev === ',') && /^\s*:(?!:)/.test(rest)
      const isShorthand = inObj && (prev === '{' || prev === ',') && (nextNonWs === ',' || nextNonWs === '}')
      const renamed = ident.startsWith('_') && map.has(ident.slice(1)) ? '_' + map.get(ident.slice(1))! : map.get(ident)!
      if (isPropAccess || isObjKey) out += s
      else if (isShorthand) out += `${s}: ${renamed}`
      else out += renamed
    } else if (ident && ident.startsWith('_') && lineStart && depth === 0 && ident.slice(1) === labelId && /^\s*:(?!:)/.test(text.slice((m.index ?? 0) + s.length))) {
      out += '_' + map.get(labelId)!
    } else {
      out += s
      if (s === '(' || s === '[') depth++
      else if (s === ')' || s === ']') depth = Math.max(0, depth - 1)
      else if (s === '{') {
        depth++
        const isObj = prev === '' || /[=([{,:?+\-*\/%!&|^~<>]|\breturn$/.test(prev)
        braces.push(isObj ? 'obj' : 'block')
      } else if (s === '}') {
        depth = Math.max(0, depth - 1)
        braces.pop()
      }
    }
    lineStart = false
    prev = ident ?? s
  }
  return out
}

// Copy a track below itself under a new label. Names it declares (consts,
// functions, `kick_` variations) are renamed in the copy so nothing clashes.
export function duplicateTrack(code: string, track: Track) {
  const text = code.slice(track.start, track.end)
  const cleanCode = stripNonCode(code)
  const cleanTrack = stripNonCode(text)
  const taken = (name: string) => new RegExp('(?<![\\w$])' + name.replace(/\$/g, '\\$') + '(?![\\w$])').test(cleanCode)
  let n = 2
  while (taken(track.id + n) || taken(track.id + n + '_')) n++
  const id = track.id + n
  const map = new Map([[track.id, id]])
  for (const m of cleanTrack.matchAll(/\b(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/g)) {
    const name = m[1]
    if (map.has(name)) continue
    if (name.startsWith(track.id)) map.set(name, id + name.slice(track.id.length))
    else { let k = 2; while (taken(name + k)) k++; map.set(name, name + k) }
  }
  let copy = renameIdents(text, map, track.id)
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
