// SPDX-License-Identifier: AGPL-3.0-or-later
import {open, readFile, rename, stat, unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {regularFile, validId} from './packFiles.ts'

const limit = 64 * 1024

export async function readNotes(dir: string, slug: string) {
  if (!validId(slug)) throw new Error('Invalid song')
  try {
    const file = await regularFile(dir, [slug + '.notes.md'])
    if ((await stat(file)).size > limit) throw new Error('Liner notes exceed 64 KB')
    return await readFile(file, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

// The editor and an agent can both be writing. Serialize browser saves,
// compare the original text, then replace the complete file in one rename.
export async function saveNotes(dir: string, slug: string, previous: string | null, text: string) {
  if (!validId(slug) || !text.trim()) return 400
  if (Buffer.byteLength(text) > limit) return 413
  await regularFile(dir, [slug + '.js'])
  const path = join(dir, slug + '.notes.md')
  const temp = path + '.tmp'
  const file = await open(temp, 'wx')
  let moved = false
  try {
    await file.writeFile(text)
    if (await readNotes(dir, slug) !== previous) return 409
    await rename(temp, path)
    moved = true
    return 200
  } finally {
    await file.close()
    if (!moved) await unlink(temp)
  }
}
