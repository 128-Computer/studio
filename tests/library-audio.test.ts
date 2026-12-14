// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import catalog from '../catalog.json' with {type: 'json'}
import {sampleMap} from '../lib/server/packFiles.ts'

test('published songs use the same sample selection on localhost and production', async () => {
  for (const slug of catalog.songs) {
    const code = (await readFile('songs/' + slug + '.js', 'utf8')).replace(/^\s*\/\/.*$/gm, '')
    assert.doesNotMatch(code, /\blocation\s*\.\s*host(?:name)?\b/, slug + ' branches on host')
    assert.doesNotMatch(code, /\bpack\s*\([^)]*\blocal\s*:/, slug + ' loads an alternate pack')
  }
})

test('Birdstrike uses the approved session recordings under cache-safe URLs', async () => {
  const id = 'birdstrike-196'
  const map = await sampleMap(id)
  const score = await readFile('songs/birdstrike.js', 'utf8')
  assert.match(score, /await pack\(['"]birdstrike-196['"]\)/)
  const cuts = {cutveil: 'c6c25d58ac63', cutmist: '88be930e5691', cutiron: '05fefbd698be',
    cutglass: '997d2ca46ed1', cutburn: '92fc3f13f922', cutrazor: 'd0cb8cd2b2c3'}
  for (const [sound, hash] of Object.entries(cuts)) {
    const file = sound + '-' + hash + '.flac'
    assert.deepEqual(map[sound], [file])
    const bytes = await readFile('packs/' + id + '/' + file).catch(err => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT' && process.env.NEXT_PUBLIC_PACK_CDN) return null
      throw err
    })
    if (bytes) assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 12), hash, sound)
  }
})
