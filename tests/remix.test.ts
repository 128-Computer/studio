// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {parseMeta} from '../lib/song/parse.ts'
import {remixCode, copiedTemplate} from '../lib/song/remix.ts'
import {withFrom} from '../lib/song/attribution.ts'

const site = 'https://128.computer'
const song = {slug: 'vesper', title: 'Vesper'}
const code = '// @title Vesper\n// @by Ada, Claude (strings)\n// @source Field recordings\n// @section 1 Intro\n\nbeat: s("bd*4")'

test('a remix credits the original, keeps the track code and survives re-export', () => {
  const copy = remixCode(code, song, site)
  const m = parseMeta(copy)
  assert.equal(m.title, 'Vesper (Remix)')
  assert.equal(m.remix, song.slug)
  assert.equal(m.from, site + '/s/vesper')
  assert.equal(m.by, parseMeta(code).by)
  assert.equal(m.source, parseMeta(code).source)
  assert.deepEqual(m.sections, parseMeta(code).sections)
  assert.equal(copy.split('\n\n')[1], code.split('\n\n')[1])
  assert.equal(withFrom(copy, site), copy)
  assert.equal(copiedTemplate(copy, [song], site), undefined)
})

test('renamed drafts keep their title and earlier source when remixed', () => {
  const draft = withFrom(code.replace('Vesper', 'Air'), site + '/s/night')
  const copy = remixCode(draft, song, site)
  assert.equal(parseMeta(copy).title, 'Air')
  assert.equal(parseMeta(copy).from, site + '/s/night')
  assert.equal(parseMeta(copy).remix, song.slug)
})

test('only attribute copied templates from a known song URL in the header', () => {
  const local = 'http://localhost:3128'
  const find = (text: string) => copiedTemplate(text, [song], local)
  assert.equal(find(code), undefined)
  assert.equal(find(withFrom(code, site + '/s/vesper')), song)
  assert.equal(find(withFrom(code, local + '/s/vesper')), song)
  assert.equal(find(withFrom(code, 'https://other.example/s/vesper')), undefined)
  assert.equal(find(withFrom(code, site + '/s/unknown')), undefined)
  assert.equal(find(code + '\n// @from ' + site + '/s/vesper'), undefined)
})
