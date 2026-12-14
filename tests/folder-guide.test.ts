// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {installFolderGuide} from '../lib/storage/folderGuide.ts'
import {parseMeta, splitTracks} from '../lib/song/parse.ts'

const folderGuide = readFileSync(new URL('../public/AGENTS.md', import.meta.url), 'utf8')

test('the installed guide includes a parseable example and the folder protocol', () => {
  const code = folderGuide.split('```js\n')[1].split('```')[0]
  const meta = parseMeta(code, 'night-bus')
  assert.equal(meta.bpm, 128)
  assert.equal(meta.bars, 8)
  assert.deepEqual(splitTracks(code).map(t => t.id), ['pulse', 'answer'])
  for (const name of ['studio.json', 'agent.json', 'commands.jsonl']) assert.ok(folderGuide.includes('.128/' + name))
  assert.ok(folderGuide.includes('https://github.com/128-Computer/skills#install'))
  assert.ok(folderGuide.includes('https://128.computer/128-skills.zip'))
  assert.doesNotMatch(folderGuide, /\/Users\/|localhost|127\.0\.0\.1/)
})

function directory(initial?: string, onWrite?: () => string) {
  let text = initial
  let writes = 0
  const root = {
    async getFileHandle(name: string, opts?: FileSystemGetFileOptions) {
      assert.equal(name, 'AGENTS.md')
      if (text == null && !opts?.create) throw new DOMException('missing', 'NotFoundError')
      text ??= ''
      return {
        async getFile() { return {size: text.length, lastModified: 1} },
        async createWritable() {
          writes++
          let pending: string
          return {
            async write(value: string) { pending = value; if (onWrite) text = onWrite() },
            async close() { text = pending },
            async abort() { pending = '' },
          }
        },
      }
    },
  } as unknown as FileSystemDirectoryHandle
  return {root, read: () => text, writes: () => writes}
}

test('only a missing guide is created, once across repeated requests', async () => {
  const folder = directory()
  assert.equal(await installFolderGuide(folder.root, folderGuide), true)
  assert.equal(await installFolderGuide(folder.root, folderGuide), false)
  assert.equal(folder.read(), folderGuide)
  assert.equal(folder.writes(), 1)
  for (const existing of ['', '# My production notes\n']) {
    const owned = directory(existing)
    assert.equal(await installFolderGuide(owned.root, folderGuide), false)
    assert.equal(owned.read(), existing)
    assert.equal(owned.writes(), 0)
  }
})

test('an outside edit during installation wins', async () => {
  const folder = directory(undefined, () => 'Local rules')
  assert.equal(await installFolderGuide(folder.root, folderGuide), false)
  assert.equal(folder.read(), 'Local rules')
})

test('access errors do not fall through to creation', async () => {
  const {root} = directory()
  let calls = 0
  root.getFileHandle = async () => {
    calls++
    throw new DOMException('denied', 'NotAllowedError')
  }
  await assert.rejects(installFolderGuide(root, folderGuide), {name: 'NotAllowedError'})
  assert.equal(calls, 1)
})
