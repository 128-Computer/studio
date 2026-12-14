// SPDX-License-Identifier: AGPL-3.0-or-later
import {readFile, readdir, realpath, stat} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {shortNames} from '../extensions/packs.ts'

const audio = /\.(wav|mp3|ogg|flac|aif|aiff|m4a|webm)$/i
const root = resolve('packs')
export const validId = (id: string) => /^[a-z0-9][a-z0-9-]*$/.test(id)
export function safeParts(parts: string[]) {
  return parts.every(part => !!part && !part.startsWith('.') && !/[\\/?#%\0]/.test(part))
}

export async function regularFile(base: string, parts: string[]) {
  if (!safeParts(parts)) throw new Error('Invalid file name')
  const file = resolve(base, ...parts)
  if (await realpath(file) !== file || !(await stat(file)).isFile()) throw new Error('Expected a regular file at ' + file)
  return file
}

export async function sampleMap(id: string): Promise<Record<string, unknown>> {
  if (!validId(id)) throw new Error('Invalid pack id')
  const dir = join(root, id)
  if (await realpath(dir) !== dir) throw new Error('Expected a pack directory')
  try {
    const file = await regularFile(dir, ['strudel.json'])
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const map: Record<string, unknown> = {_base: '/packs/' + id + '/'}
  const add = (name: string, files: string[]) => {
    if (Object.hasOwn(map, name)) throw new Error('Duplicate sound in ' + id + ': ' + name)
    map[name] = files
  }
  for (const e of await readdir(dir, {withFileTypes: true})) {
    if (e.name.startsWith('.')) continue
    if (e.isDirectory()) {
      const files = (await readdir(join(dir, e.name), {withFileTypes: true})).filter(f => f.isFile() && audio.test(f.name)).map(f => e.name + '/' + f.name).sort()
      if (files.length) add(e.name, files)
    } else if (e.isFile() && audio.test(e.name)) add(e.name.replace(audio, '').replace(/\W+/g, '_'), [e.name])
  }
  return map
}

// The public build and source archive have the same, explicit file boundary.
export function sampleFiles(id: string, map: Record<string, unknown>) {
  if (!validId(id) || !map || typeof map !== 'object' || Array.isArray(map) || (map._base && map._base !== '/packs/' + id + '/')) throw new Error('Invalid sample map for ' + id)
  const files = new Set<string>()
  const visit = (value: unknown) => {
    if (value && typeof value === 'object' && Object.keys(value).length) { Object.values(value).forEach(visit); return }
    if (typeof value !== 'string' || !audio.test(value) || !safeParts(value.split('/'))) throw new Error('Invalid sample path in ' + id + ': ' + value)
    files.add(value)
  }
  const names = Object.keys(map).filter(k => k !== '_base')
  if (!names.length || new Set(Object.values(shortNames(names))).size !== names.length) throw new Error('Empty or ambiguous bank ' + id)
  for (const name of names) visit(map[name])
  return [...files].sort()
}

const restrictedLicense = /private|do not redistribute|must not be redistributed|no (?:sample )?redistribution|keep the recordings out of public/i

export async function publicSamples(id: string) {
  const dir = join(root, id)
  if (!validId(id)) throw new Error('Invalid pack id')
  const meta = JSON.parse(await readFile(await regularFile(dir, ['pack.json']), 'utf8'))
  // ownerApproved records that the owner chose to publish a pack whose source terms restrict redistribution.
  if (meta.private !== false || !meta.license?.trim() || !meta.credit?.trim() || restrictedLicense.test(meta.license) && meta.ownerApproved !== true)
    throw new Error('Check privacy, license and credit in packs/' + id + '/pack.json')
  const files = sampleFiles(id, await sampleMap(id))
  const hasLocalAudio = !files.length || (await stat(join(dir, ...files[0].split('/'))).catch(() => null)) !== null
  if (!process.env.NEXT_PUBLIC_PACK_CDN || id === 'room-takes' || hasLocalAudio) {
    await Promise.all(files.map(file => regularFile(dir, file.split('/'))))
  }
  return files
}
