// SPDX-License-Identifier: GPL-3.0-or-later
// Put a plugin on a track: declare it with // @uses and append its call,
// with the manifest's defaults, to the end of the track's expression.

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

export function addPluginToTrack(code: string, t: Track, manifest: Action, fn?: string, meta?: {bars: number}) {
  const call = pluginCall(manifest, fn, meta)
  const block = code.slice(t.start, t.end)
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
