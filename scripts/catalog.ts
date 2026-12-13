// SPDX-License-Identifier: GPL-3.0-or-later
import {readFile, readdir} from 'node:fs/promises'
import {readNotes} from '../lib/server/linerNotes.ts'
import {publicSamples, regularFile, validId} from '../lib/server/packFiles.ts'
import {readPluginManual} from '../lib/server/pluginManual.ts'
import {validatePlugin} from '../lib/extensions/manifest.ts'
import {validateSong} from '../lib/song/validateSong.ts'
import {bankFor} from '../lib/extensions/packs.ts'
import catalog from '../catalog.json' with {type: 'json'}

export const assets = new Set<string>()
for (const ids of [catalog.songs, catalog.packs]) {
  if (!ids.every(validId) || new Set(ids.map(bankFor)).size !== ids.length) throw new Error('Invalid or duplicate catalog ids')
}
const motion = new Set(await readdir('covers/artwork/motion').catch(error => {
  if (error.code === 'ENOENT') return []
  throw error
}))
const covers = new Set(await readdir('covers/artwork/prints'))
for (const slug of catalog.songs) {
  const file = await regularFile('songs', [slug + '.js'])
  const code = await readFile(file, 'utf8')
  // Development can see packs that are absent on the static site.
  for (const [, id] of code.matchAll(/^\s*(?:await\s+)?pack\(\s*['"]([\w-]+)['"]/gm)) {
    if (!catalog.packs.includes(id)) throw new Error(slug + ' needs a pack outside the public catalog: ' + id)
  }
  for (const [, specs] of code.matchAll(/^\/\/\s*@uses[ \t]+(.+)$/gm)) {
    for (const spec of specs.split(/[\s,]+/).filter(Boolean)) {
      const id = spec.split('@')[0]
      if (![...catalog.packs, ...catalog.plugins].includes(id)) throw new Error(slug + ' needs a missing dependency: ' + id)
    }
  }
  const result = await validateSong(code, slug)
  if (!result.ok) throw new Error(slug + ': ' + result.errors.join(' '))
  assets.add('songs/' + slug + '.js')
  // Keep unreleased song artwork out of public source archives.
  if (covers.has(slug + '.jpg')) {
    await regularFile('covers/artwork/prints', [slug + '.jpg'])
    assets.add('covers/artwork/prints/' + slug + '.jpg')
    for (const dir of ['thumb', 'card']) {
      await regularFile('covers/artwork/prints/' + dir, [slug + '.webp']).catch(() => { throw new Error('Run pnpm images: missing ' + dir + ' copy of ' + slug + '.jpg') })
      assets.add('covers/artwork/prints/' + dir + '/' + slug + '.webp')
    }
    // Optional playback scene and its matching background follow the same allowlist.
    for (const ext of ['jsx', 'jpg']) {
      const name = slug + '.' + ext
      if (!motion.has(name)) continue
      await regularFile('covers/artwork/motion', [name])
      assets.add('covers/artwork/motion/' + name)
    }
  }
  const notes = await readNotes('songs', slug)
  if (notes !== null) {
    if (!notes.trim()) throw new Error('Empty liner notes for ' + slug)
    assets.add('songs/' + slug + '.notes.md')
  }
}
for (const id of catalog.packs) {
  const prefix = 'packs/' + id + '/'
  for (const file of await publicSamples(id)) assets.add(prefix + file)
  for (const file of await readdir(prefix)) if (['pack.json', 'sounds.json', 'strudel.json'].includes(file)) {
    await regularFile(prefix, [file])
    assets.add(prefix + file)
  }
}
const plugins = []
const previews = new Set(await readdir('public/plugin-faces').catch(() => []))
for (const entry of await readdir('plugins', {withFileTypes: true})) {
  const id = entry.name
  if (entry.isSymbolicLink()) throw new Error('Linked plugin: ' + id)
  if (!entry.isDirectory() || /^[._]/.test(id)) continue
  const dir = 'plugins/' + id
  const manifest = JSON.parse(await readFile(await regularFile(dir, ['plugin.json']), 'utf8'))
  validatePlugin(id, manifest, true)
  if (catalog.packs.includes(id)) throw new Error('Ambiguous @uses ' + id)
  await regularFile(dir, ['index.js'])
  if (manifest.ui) {
    if (!['face.jsx','face.js'].includes(manifest.ui)) throw Error('Invalid scene file for '+id)
    await regularFile(dir, [manifest.ui])
    assets.add(dir + '/' + manifest.ui)
  }
  if (!catalog.plugins.includes(id)) throw new Error('Review plugins/' + id + ' before adding it to catalog.json')
  const manual = await readPluginManual(manifest)
  if (manual) assets.add(dir + '/' + manual.file)
  plugins.push(id)
  const preview = 'public/plugin-faces/' + id + '.webp'
  if (previews.has(id + '.webp')) {
    await regularFile('public/plugin-faces', [id + '.webp'])
    assets.add(preview)
    for (const w of [640, 1280]) if (previews.has(id + '.' + w + 'w.webp')) assets.add('public/plugin-faces/' + id + '.' + w + 'w.webp')
  }
  for (const file of ['index.js', 'plugin.json']) assets.add(dir + '/' + file)
  const art = await readdir(dir + '/art', {withFileTypes: true}).catch(() => [])
  for (const e of art) {
    if (e.isSymbolicLink()) throw new Error('Linked artwork in ' + dir)
    if (e.isFile() && /^[^._].*\.(webp|png|jpe?g|svg|avif)$/i.test(e.name)) {
      await regularFile(dir, ['art', e.name])
      assets.add(dir + '/art/' + e.name)
    }
  }
}
if (catalog.plugins.length !== plugins.length || !catalog.plugins.every(id => plugins.includes(id))) throw new Error('Check missing plugins in catalog.json')
console.log(catalog.songs.length + ' songs, ' + catalog.packs.length + ' public packs, ' + plugins.length + ' plugins')
