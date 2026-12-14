// SPDX-License-Identifier: AGPL-3.0-or-later
import 'server-only'
import {cache} from 'react'
import {notFound} from 'next/navigation'
import catalog from '../../catalog.json'
import {packManifests, pluginManifests, sampleMap} from '../extensions/soundIndex'
import {sampleFiles} from './packFiles'
import {pluginPreview} from './pluginPreview'
import type {PluginManifest, PluginExample} from '../contracts'

// Keep local and folder extensions out of these public permalinks, even in dev.
export const publishedPlugins = cache(async () => {
  const plugins: (PluginManifest & {demo?: PluginExample, uses: string, docsUrl?: string, manual?: string})[] = await pluginManifests()
  return Promise.all(plugins.filter(p => catalog.plugins.includes(p.id)).map(async p => ({...p, preview: await pluginPreview(p.id)})))
})
export const publishedPacks = cache(() => packManifests({includePrivate: false}))

export async function pluginById(id: string) {
  return (await publishedPlugins()).find(p => p.id === id) ?? notFound()
}
export async function packById(id: string) {
  return (await publishedPacks()).find(p => p.id === id) ?? notFound()
}

// Only send file paths to the browser. No sample fetch or audio context on load.
export async function previewBank(pack: Awaited<ReturnType<typeof packById>>) {
  const map = await sampleMap(pack.id)
  sampleFiles(pack.id, map)
  const url = (file: string) => (process.env.NEXT_PUBLIC_PACK_CDN || '/packs/') + pack.id + '/' + file.split('/').map(encodeURIComponent).join('/')
  const sounds = pack.sounds.map(({name, short, call, role, tags, seconds, notes, source}) => {
    const value = map[name]
    const entries = typeof value === 'string' ? [value] : Object.values(value)
    const files = entries.map(file => url(Array.isArray(file) ? file[0] : file))
    return {name, short, call, role, tags, seconds, notes, source, files}
  })
  return {id: pack.id, name: pack.name as string, uses: pack.uses, sounds}
}
export type Bank = Awaited<ReturnType<typeof previewBank>>
export type Plugin = Awaited<ReturnType<typeof pluginById>>
