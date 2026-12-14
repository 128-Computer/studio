// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readProject, suggestedSounds, writeProject, type PrivateSound} from '../lib/storage/project.ts'
import {readZip, storeZip} from '../lib/storage/projectZip.ts'

const code = '// @title Perú\nkeys: s("light:1").bank("field_takes")\n'
const audio = (name: string, text = 'a'): PrivateSound => ({
  bank: 'field_takes', name, plain: false,
  files: [text, 'second'].map(t => ({ext: 'wav', blob: new Blob([t])})),
})

test('project ZIP preserves code, bank, alias policy, variant order and only selected audio', async () => {
  const sounds = [audio('private'), audio('light')]
  const zip = await writeProject({code, sounds: [sounds[1]]})
  assert.deepEqual([...(await readZip(zip)).keys()], [
    'project.json', 'song.js', 'samples/field_takes/light/0001.wav', 'samples/field_takes/light/0002.wav',
  ])
  const project = await readProject(zip)
  assert.equal(project.code, code)
  assert.equal(project.sounds[0].plain, false)
  assert.equal(project.sounds[0].bank, 'field_takes')
  assert.deepEqual(await Promise.all(project.sounds[0].files.map(f => f.blob.text())), ['a', 'second'])
  assert.deepEqual(await readProject(await writeProject({code, sounds: []})), {code, sounds: []})
})

test('suggest plain names, prefixed names and banks without reading comments as instructions', () => {
  const list = [audio('light'), audio('not_used'), {...audio('hand'), plain: true}]
  assert.deepEqual(suggestedSounds(code + '// s("field_takes_not_used")\nhi: sound("hand ~")', list), [list[0], list[2]])
  assert.deepEqual(suggestedSounds('s("field_takes_light:1*2")', list), [list[0]])
  assert.deepEqual(suggestedSounds('s("light")', list), [])
})

test('reject corrupt, ambiguous, oversized and unexpected project data', async () => {
  const zip = await writeProject({code, sounds: [audio('light')]})
  const data = new Uint8Array(await zip.arrayBuffer())
  data[50] ^= 1
  await assert.rejects(readProject(new Blob([data])))
  await assert.rejects(readProject(zip.slice(0, -1)))
  assert.throws(() => writeProject({code, sounds: [audio('light'), audio('light')]}))
  assert.throws(() => writeProject({code, sounds: [audio('../other')]}))
  assert.throws(() => writeProject({code: 'x'.repeat(500001), sounds: []}))
  const entries = Array.from(await readZip(zip), ([path, blob]) => ({path, blob}))
  await assert.rejects(readProject(await storeZip([...entries, entries[1]])))
  await assert.rejects(readProject(await storeZip([...entries, {path: 'other.js', blob: new Blob(['x'])}])))
  const bad = {format: '128.computer/1', sounds: [{bank: '../x', name: 'light', files: ['wav']}]}
  entries[0].blob = new Blob([JSON.stringify(bad)])
  await assert.rejects(readProject(await storeZip(entries)))
})
