// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, readFile, realpath, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readNotes, saveNotes} from '../lib/server/linerNotes.ts'

test('liner notes stay separate from music and reject edits based on stale text', async t => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'liner-test-')))
  t.after(() => rm(dir, {recursive: true}))
  await writeFile(join(dir, 'demo.js'), '// demo')
  assert.equal(await readNotes(dir, 'demo'), null)
  assert.equal(await saveNotes(dir, 'demo', null, '## The idea\n'), 200)
  assert.equal(await saveNotes(dir, 'demo', null, 'Stale'), 409)
  assert.equal(await saveNotes(dir, 'demo', '## The idea\n', 'New 🎧'), 200)
  await writeFile(join(dir, 'demo.notes.md'), 'Agent edit')
  assert.equal(await saveNotes(dir, 'demo', 'New 🎧', 'My version'), 409)
  assert.equal(await readNotes(dir, 'demo'), 'Agent edit')
  assert.equal(await readFile(join(dir, 'demo.js'), 'utf8'), '// demo')
})

test('notes are bounded, nonempty files belonging to actual library songs', async t => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'liner-test-')))
  t.after(() => rm(dir, {recursive: true}))
  assert.equal(await saveNotes(dir, '../dir', null, 'Text'), 400)
  assert.equal(await saveNotes(dir, 'demo', null, ' \n'), 400)
  assert.equal(await saveNotes(dir, 'demo', null, 'é'.repeat(32769)), 413)
  await assert.rejects(saveNotes(dir, 'missing', null, 'Text'))
  await writeFile(join(dir, 'demo.js'), 'music')
  await symlink(join(dir, 'demo.js'), join(dir, 'demo.notes.md'))
  await assert.rejects(readNotes(dir, 'demo'))
  await assert.rejects(saveNotes(dir, 'demo', 'music', 'New'))
  assert.equal(await readFile(join(dir, 'demo.js'), 'utf8'), 'music')
})
