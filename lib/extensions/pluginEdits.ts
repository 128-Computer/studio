// SPDX-License-Identifier: AGPL-3.0-or-later
// Instrument changes target the note source. Effect calls append to the chain.

import {findCalls} from './pluginParams.ts'
import type {PluginManifest, Track} from '../contracts'

export const PLUGIN_MIME = 'text/x-128-plugin'

type Action = PluginManifest | (import('./nativeEffects').Effect & {native: true})
type Call = {at: number, open: number, close: number}
const num = (v: unknown) => typeof v === 'number' ? String(+v.toFixed(4)).replace(/^0\./, '.').replace(/^-0\./, '-.') : JSON.stringify(v)

export function pluginCall(manifest: Action, fn?: string, meta?: {bars: number}) {
  if ('native' in manifest) return manifest.call(meta)
  fn ??= manifest.provides?.functions?.[0]
  if (!fn) return ''
  const specs = manifest.params?.[fn] ?? []
  if (specs.length === 1 && specs[0].default != null) return `.${fn}(${num(specs[0].default)})`
  const args = specs.filter(p => p.default != null).map(p => `${p.name}: ${num(p.default)}`)
  return `.${fn}(${args.length ? `{${args.join(', ')}}` : ''})`
}

export function declareUse(code: string, id: string) {
  const lines = code.split('\n')
  if (lines.some(l => /^\/\/\s*@uses\s/.test(l) && l.replace(/^\/\/\s*@uses\s+/, '').split(/[\s,]+/).some(x => x.split('@')[0].toLowerCase() === id))) return code
  const existing = lines.findIndex(l => /^\/\/\s*@uses\s/.test(l))
  if (existing >= 0) { lines[existing] = lines[existing].replace(/\s*$/, ' ' + id); return lines.join('\n') }
  let at = 0
  while (at < lines.length && lines[at].startsWith('//')) at++
  lines.splice(at, 0, `// @uses ${id}`)
  return lines.join('\n')
}

// One role per method. A package can expose both an instrument and an effect.
export const isInstrument = (m: PluginManifest, fn?: string) => !!fn && !!m.instruments?.includes(fn)

export function instrumentTrack(code: string, m: PluginManifest, fn: string, ids: string[]) {
  const base = 'part' + m.id.replace(/(^|-)([a-z0-9])/g, (_, space, c) => c.toUpperCase())
  let id = base
  for (let i = 2; ids.includes(id); i++) id = base + i
  const line = id + ': note("e2 ~ [g2 a2] ~").' + fn + '().gain(.25)'
  return {id, code: declareUse(code.trimEnd() + '\n\n// ' + m.name + '\n' + line + '\n', m.id)}
}

export function swapInstrument(code: string, t: Track, call: Call, m: PluginManifest, fn: string) {
  const at = t.start + call.at, end = t.start + call.close + 1
  return declareUse(code.slice(0, at) + '.' + fn + '()' + code.slice(end), m.id)
}

// Index right after the final real expression character in `block` (before any
// trailing `;`, whitespace, `//` or `/* */` comments), or null when `block` has no code.
export function codeInsertEnd(block: string): number | null {
  let i = 0, depth = 0, lastCode = -1, lastBeforeSemi = -1
  while (i < block.length) {
    const c = block[i], next = block[i + 1]
    if (/\s/.test(c)) { i++; continue }
    if (c === '/' && next === '/') { while (i < block.length && block[i] !== '\n') i++; continue }
    if (c === '/' && next === '*') {
      const end = block.indexOf('*/', i + 2)
      i = end < 0 ? block.length : end + 2
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      const q = c
      i++
      while (i < block.length && block[i] !== q) { if (block[i] === '\\') i++; i++ }
      if (i < block.length) i++
      lastCode = lastBeforeSemi = i
      continue
    }
    if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') depth = Math.max(0, depth - 1)
    if (c === ';' && depth === 0) {
      i++
      lastCode = lastBeforeSemi >= 0 ? lastBeforeSemi : i - 1
      continue
    }
    i++
    lastCode = lastBeforeSemi = i
  }
  return lastCode > 0 ? lastCode : null
}

export function appendChainToTrack(code: string, t: Pick<Track, 'start' | 'end'>, chain: string): string | null {
  const block = code.slice(t.start, t.end)
  const at = codeInsertEnd(block)
  if (at == null) return null
  return code.slice(0, t.start + at) + chain + code.slice(t.start + at)
}

export function addPluginToTrack(code: string, t: Track, manifest: Action, fn?: string, meta?: {bars: number}, plugins: PluginManifest[] = []) {
  const call = pluginCall(manifest, fn, meta)
  const block = code.slice(t.start, t.end)
  if (!('native' in manifest) && fn && isInstrument(manifest, fn)) {
    const registry = [...new Set([...plugins, manifest].flatMap(p => p.instruments ?? []))]
    const sources = registry.flatMap(name => [name, name + 'Off'].flatMap(method => findCalls(block, method).map(call => ({call, name}))))
    const notes = findCalls(block, 'note', true)
    // A drop onto a whole stack must never collapse independent layers.
    if (sources.length > 1 || notes.length > 1 || findCalls(block, 'stack', true).length) return null
    if (sources.length === 1) {
      if (sources[0].name === fn) return code
      return swapInstrument(code, t, sources[0].call, manifest, fn)
    }
    const sample = [...findCalls(block, 's'), ...findCalls(block, 'sound')]
    if (sample.length > 1) return null
    const source = sample[0] ?? notes[0] ?? findCalls(block, 's', true)[0]
    if (!source) return null
    const at = t.start + source.close + 1
    return declareUse(code.slice(0, at) + '.' + fn + '()' + code.slice(at), manifest.id)
  }
  const next = appendChainToTrack(code, t, call)
  if (!next) return null
  return 'native' in manifest ? next : declareUse(next, manifest.id)
}

export function undeclareUse(code: string, id: string) {
  return code.split('\n').flatMap(l => {
    if (!/^\/\/\s*@uses\s/.test(l)) return [l]
    const ids = l.replace(/^\/\/\s*@uses\s+/, '').split(/[\s,]+/).filter(x => x && x.split('@')[0].toLowerCase() !== id)
    return ids.length ? ['// @uses ' + ids.join(' ')] : []
  }).join('\n')
}

// Only swap neighbouring calls on the same receiver. Never cross an
// intervening expression, inline comment, branch or closing bracket.
export function reorderEffects(code: string, t: Track, first: Call, second: Call) {
  const a = t.start + first.at, b = t.start + first.close + 1
  const c = t.start + second.at, d = t.start + second.close + 1
  if (b > c || code.slice(b, c).trim() || d > t.end) return null
  return code.slice(0,a) + code.slice(c,d) + code.slice(b,c) + code.slice(a,b) + code.slice(d)
}

export function removePluginCall(code: string, t: Track, call: Call, manifest: PluginManifest) {
  let block = code.slice(t.start, t.end)
  block = block.slice(0, call.at) + block.slice(call.close + 1)
  block = block.split('\n').filter(l => l.trim() !== '').join('\n')
  let next = code.slice(0, t.start) + block + code.slice(t.end)
  const fns = Object.keys(manifest?.params ?? {}).concat(manifest?.provides?.functions ?? [])
  const sounds = manifest?.provides?.sounds ?? []
  const used = fns.some(f => new RegExp('\\.\\s*' + f + '(Off)?\\s*\\(').test(next)) || sounds.some(n => new RegExp('\\b' + n + '\\b').test(next.replace(/^\/\/.*$/gm, '')))
  if (manifest && !used) next = undeclareUse(next, manifest.id)
  return next
}

export function togglePluginCall(code: string, t: Track, call: Call) {
  const block = code.slice(t.start, t.end)
  const name = block.slice(call.at, call.open)
  const head = /Off\s*$/.test(name) ? name.replace(/Off(\s*)$/, '$1') : name.replace(/(\s*)$/, 'Off$1')
  return code.slice(0, t.start) + block.slice(0, call.at) + head + block.slice(call.open) + code.slice(t.end)
}
