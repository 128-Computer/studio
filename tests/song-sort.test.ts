// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseMeta} from '../lib/song/parse.ts'
import {browseProjects, searchSongs} from '../lib/song/search.ts'
import {sortSongs, newest, type SongColumn} from '../lib/song/sort.ts'

const song = (title: string, bpm: number, bars: number, genre: string, modified: number) =>
  ({...parseMeta('', title), title, bpm, bars, genre, modified})
const songs = [song('Take 10', 120, 32, '', 7), song('take 2', 90, 32, 'Jazz', 1), song('Take 1', 120, 64, 'Ambient', 4)]
const sorted = (column: SongColumn, descending = false) => sortSongs(songs, {column, descending}).map(s => s.title)

test('project order is natural, numeric, stable and independent of the playback queue', () => {
  assert.deepEqual(sorted('title'), ['Take 1', 'take 2', 'Take 10'])
  assert.deepEqual(sorted('bpm'), ['take 2', 'Take 10', 'Take 1'])
  assert.deepEqual(sorted('duration', true), ['Take 1', 'take 2', 'Take 10'])
  assert.deepEqual(sortSongs(songs, newest).map(s => s.modified), [7, 4, 1])
  assert.deepEqual(songs.map(s => s.modified), [7, 1, 4])
})

test('empty fields stay last, and connected projects can be found by file name', () => {
  assert.deepEqual(sorted('genre'), ['Take 1', 'take 2', 'Take 10'])
  assert.deepEqual(sorted('genre', true), ['take 2', 'Take 1', 'Take 10'])
  const folder = {...songs[0], file: 'demo-mix.js'}
  assert.deepEqual(searchSongs([...songs, folder], 'DEMO-mix'), [folder])
})

test('home and sidebar browse every source, keeping originals and local copies separate', () => {
  const now = 10 * 864e5
  const original = song('Take 1', 120, 64, 'House', now - 100)
  const local = {...original, slug: 'fs:take', modified: now, file: 'draft.js'}
  const draft = {...song('Preview', 90, 32, 'Big Beat', 1), slug: 'my-sample'}
  const browse = (filter: string, query = '') => browseProjects([original], [draft], [local], filter, query, now)
  const all = browse('all')
  assert.equal(all.total, 3)
  assert.equal(all.count, 3)
  assert.equal(all.latest, local)
  assert.deepEqual(all.genres, [['Big Beat', 1], ['House', 2]])
  assert.equal(all.recent, 2)
  assert.equal(browse('recent').count, 2)
  assert.equal(browse('genre:House').count, 2)
  assert.equal(browse('genre:Big Beat').latest, draft)
  const files = browse('all', 'draft.js')
  assert.equal(files.count, 1)
  assert.deepEqual(files.folder, [local])
  assert.equal(browse('genre:House', 'Preview').count, 0)
})
