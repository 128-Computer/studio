'use client'
import {runtime as G} from '../audio/hot'
import {validatePlugin} from './manifest'
import {usesOf} from './plugins'
// Bundled plugins by what they provide, so a song that calls .glacier() or
// s("foldsaw") loads the plugin without an @uses line.
let catalog: import('../contracts').PluginManifest[]
function load() {
  if (catalog) return catalog
  catalog = []
  try {
    const ctx = import.meta.webpackContext('../../plugins', {recursive: true, regExp: /^\.\/[a-z0-9][a-z0-9-]*\/plugin\.json$/, mode: 'sync'})
    for (const k of ctx.keys()) {
      const mod = ctx(k)
      const manifest = mod.default ?? mod
      try { validatePlugin(k.split('/')[1], manifest, true); catalog.push(manifest) }
      catch (error) { console.warn(error) }
    }
  } catch (error) { console.warn('Could not read the bundled plugins', error) }
  return catalog
}

export function implicitUses(code: string, have: import('../contracts').Dependency[] = [], taken: (name: string) => boolean = () => false) {
  const seen = new Set(have.map(u => u.id)), out = []
  for (const m of load()) {
    if (!m?.id || seen.has(m.id)) continue
    const fns = (m.provides?.functions ?? []).filter(f => !taken(f)), sounds = m.provides?.sounds ?? []
    const hit = fns.some(f => new RegExp(`[.\\s(]${f}(?:Off)?\\s*\\(`).test(code)) ||
      sounds.some(s => new RegExp(`["'\`][^"'\`]*\\b${s}\\b`).test(code))
    if (hit) out.push({id: m.id, version: '', spec: m.id, implicit: true})
  }
  return out
}

export const bundledPlugins = () => load()

const native = f => typeof window !== 'undefined' && !!G?.nativeNames?.has(f)
export function allUses(code) {
  const declared = usesOf(code ?? '')
  return [...declared, ...implicitUses(code ?? '', declared, native)]
}
