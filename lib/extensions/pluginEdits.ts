// SPDX-License-Identifier: GPL-3.0-or-later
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
  const lines = block.split('\n')
  let k = lines.length - 1
  while (k >= 0 && (!lines[k].trim() || lines[k].trim().startsWith('//'))) k--
  if (k < 0) return null
  const m = lines[k].match(/^(.*?)(\s+\/\/[^"'`]*)?$/)
  if (!m) return null
  lines[k] = m[1].replace(/\s+$/, '') + call + (m[2] ?? '')
  const next = code.slice(0, t.start) + lines.join('\n') + code.slice(t.end)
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
