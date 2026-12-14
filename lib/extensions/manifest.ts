// SPDX-License-Identifier: AGPL-3.0-or-later
import type {PluginExample, PluginManifest} from '../contracts'

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const identifier = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z_]\w*$/.test(v) && !['__proto__', 'prototype', 'constructor'].includes(v)
const numeric = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim()

// Manual files live directly beside plugin.json. Links are never fetched by the server.
export function manualFile(docs?: string) {
  return docs?.match(/^(?:\.\/)?([a-zA-Z0-9][\w.-]*\.md)$/)?.[1]
}

function webLink(v: unknown): v is string {
  if (!text(v) || /[\s\\\x00-\x1f]/.test(v) || !/^(https:\/\/[^/]|\/(?!\/))/i.test(v)) return false
  try {
    const url = new URL(v, 'https://128.computer')
    return !!url.hostname && !url.username && !url.password
  } catch { return false }
}

export const PLUGIN_ROLES = [{id: 'all', label: 'All'}, {id: 'instrument', label: 'Instruments'}, {id: 'effect', label: 'Effects'}]
export function pluginMethods(p: PluginManifest, role: string) {
  return (p.provides?.functions ?? []).filter(fn =>
    role === 'all' || !!p.instruments?.includes(fn) === (role === 'instrument'))
}

export function matchesPlugin(p: PluginManifest, query: string) {
  return [p.id, p.name, p.description, p.author, ...(p.tags ?? []), ...Object.values(p.provides ?? {}).flat()]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

export function pluginDocumentation(m: PluginManifest, published: boolean) {
  const examples: PluginExample[] = [...(m.examples ?? [])]
  const legacy = m.example?.trim()
  if (legacy && !examples.some(e => e.code.trim() === legacy)) examples.unshift({title: 'Quick start', code: legacy})
  return {docsUrl: pluginDocsUrl(m, published), examples, example: legacy ? m.example : examples[0]?.code}
}

export function pluginDocsUrl(m: PluginManifest, published: boolean) {
  if (webLink(m.docs)) return m.docs
  return published ? '/plugins/' + m.id + (manualFile(m.docs) ? '#manual' : '') : undefined
}

export function validatePlugin(id: string, m: unknown, bundled = false): asserts m is PluginManifest {
  const error = (field: string) => new Error('plugins/' + id + '/plugin.json has invalid ' + field)
  if (!record(m) || !/^[a-z0-9][a-z0-9-]*$/.test(id) || m.id !== id) throw error('id (must match the directory)')
  if (typeof m.name !== 'string' || !m.name.trim()) throw error('name')
  if (typeof m.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(m.version)) throw error('version (expected x.y.z)')
  if (typeof m.license !== 'string' || (bundled && !m.license.trim())) throw error('license')
  for (const k of ['author', 'description', 'example', 'ui']) if (k in m && typeof m[k] !== 'string') throw error(k)
  if ('docs' in m && !webLink(m.docs) && !(text(m.docs) && manualFile(m.docs))) throw error('docs')
  if ('homepage' in m && !webLink(m.homepage)) throw error('homepage')
  if ('tags' in m && (!Array.isArray(m.tags) || !m.tags.every(text))) throw error('tags')
  if ('examples' in m) {
    if (!Array.isArray(m.examples)) throw error('examples')
    for (const [index, e] of m.examples.entries()) {
      if (!record(e) || !text(e.title) || !text(e.code) || ('description' in e && typeof e.description !== 'string'))
        throw error('examples[' + index + ']')
    }
  }
  if (m.provides !== undefined) {
    if (!record(m.provides)) throw error('provides')
    for (const [kind, names] of Object.entries(m.provides)) {
      if (!['functions', 'effects', 'worklets', 'sounds'].includes(kind) || !Array.isArray(names)
        || new Set(names).size !== names.length || !names.every(n => kind === 'functions' ? identifier(n) : typeof n === 'string' && /^[\w-]+$/.test(n))) throw error('provides.' + kind)
    }
  }
  if (m.instruments !== undefined) {
    const functions = record(m.provides) && m.provides.functions
    if (!Array.isArray(m.instruments) || !Array.isArray(functions) ||
        !m.instruments.every(fn => functions.includes(fn) && record(m.params) && Array.isArray(m.params[fn]))) throw error('instruments')
  }
  if (m.params === undefined) return
  if (!record(m.params)) throw error('params')
  for (const [fn, specs] of Object.entries(m.params)) {
    if (!identifier(fn) || !Array.isArray(specs)) throw error('params.' + fn)
    const seen = new Set<string>()
    for (const p of specs) {
      if (!record(p) || !identifier(p.name) || seen.has(p.name)) throw error('parameter name in ' + fn)
      seen.add(p.name)
      if ('list' in p && typeof p.list !== 'boolean') throw error('list for ' + p.name)
      const {min = -Infinity, max = Infinity, step = 1} = p
      for (const k of ['min', 'max', 'step', 'default']) if (k in p && !numeric(p[k])) throw error(fn + '.' + p.name + '.' + k)
      if (typeof min !== 'number' || typeof max !== 'number' || typeof step !== 'number' || min >= max || step <= 0
        || (numeric(p.default) && (p.default < min || p.default > max))) throw error('range in ' + fn + '.' + p.name)
      for (const k of ['label', 'description', 'unit', 'format']) if (k in p && typeof p[k] !== 'string') throw error(k + ' for ' + p.name)
    }
  }
}
