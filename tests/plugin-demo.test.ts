// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import catalog from '../catalog.json' with {type: 'json'}
import {pluginDemo, appendDemo} from '../lib/extensions/pluginDemo.ts'
import {parseMeta, splitTracks} from '../lib/song/parse.ts'
import {guidedSong, melody, validMelody} from '../components/plugins/guidedSong.ts'

const plugin = (id: string) => JSON.parse(readFileSync('plugins/' + id + '/plugin.json', 'utf8'))

test('every published plugin has a two-bar, single-track demo with real controls', () => {
  for (const id of catalog.plugins) {
    const m = plugin(id)
    const {code, effect, fn} = pluginDemo(m)
    assert.equal(parseMeta(code).bars, 2)
    assert.deepEqual(splitTracks(code).map(t => t.id), ['part'])
    assert.ok(code.includes('.' + fn + '(') && m.params[fn].length)
    for (const dep of code.match(/^\/\/ @uses (.+)$/m)[1].split(' ')) assert.ok([...catalog.packs, ...catalog.plugins].includes(dep))
    assert.equal(pluginDemo(m, {bypass: true}).code.includes('.' + fn + 'Off('), effect)
  }
})

test('adding a tweaked demo preserves the project, avoids label collisions and includes dependencies', () => {
  const m = plugin('bigroom')
  const {code} = pluginDemo(m, {params: {echo: .35}})
  assert.match(code, /echo: \.35/)
  assert.throws(() => pluginDemo(m, {params: {echo: 2}}))
  assert.throws(() => pluginDemo(m, {params: {typo: 1}}))
  const song = '// @title Song\n// @uses bigroom@1\nsetcpm(96/4)\n\npart: s("sbd")'
  const kept = appendDemo(song, code)
  assert.ok(kept.code.startsWith(song))
  assert.equal(kept.id, 'part2')
  const next = appendDemo(kept.code, pluginDemo(plugin('backline')).code)
  assert.match(next.code, /@uses bigroom@1 backline fretboard/)
  assert.equal(parseMeta(next.code).bpm, 96)
  assert.equal(next.id, 'part3')
})

test('guided song is opt-in, adds one layer at a time and accepts only notes and rests', () => {
  assert.equal(splitTracks(readFileSync('songs/demo.js', 'utf8')).length, 0)
  const score = step => guidedSong(step, '10001000', '00100010', 'anima', melody, '.bigroom({echo: .6})')
  assert.equal(splitTracks(score(0)).length, 2)
  assert.equal(splitTracks(score(1)).length, 3)
  assert.doesNotMatch(score(1), /bigroom/)
  assert.match(score(2), /\.bigroom\(\{echo: .6\}\)/)
  assert.ok(validMelody(melody))
  assert.ok(validMelody('eb4 ~ g#4'))
  for (const text of ['~ ~', 'c5")', 'c4 '.repeat(17), '', 'c7']) assert.ok(!validMelody(text))
})
