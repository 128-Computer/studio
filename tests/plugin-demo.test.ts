// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import catalog from '../catalog.json' with {type: 'json'}
import {pluginDemo, appendDemo} from '../lib/extensions/pluginDemo.ts'
import {parseMeta, splitTracks} from '../lib/song/parse.ts'
import {tokenize, transposeNote} from '../lib/song/tokenize.ts'
import {beat, lesson, padRow} from '../components/plugins/guidedSong.ts'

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

test('guided song keeps the empty demo and carries the user’s edits into each lesson', () => {
  assert.equal(splitTracks(readFileSync('songs/demo.js', 'utf8')).length, 0)
  const drums = lesson(0, '', '')
  const edited = padRow(drums.text, 'ahFloor').toggle(3).replace('.65', '.52')
  assert.match(edited, /ahFloor ahFloor/)
  assert.equal(padRow(edited, 'ahSnap').toggle(2).includes('~ ~ ~ ~ ~ ~ ahSnap ~'), true)
  assert.equal(padRow('kick: s("bd*4")', 'ahFloor'), null)
  assert.equal(lesson(0, '', '').text, beat)
  const keys = lesson(1, drums.prefix + edited, '')
  assert.doesNotMatch(keys.prefix, /bigroom/)
  const fx = lesson(2, keys.prefix + keys.text.replace('eb5', 'a4'), '.bigroom({echo: .6})')
  const full = lesson(3, fx.prefix + fx.text, '').text
  assert.equal(splitTracks(full).length, 3)
  assert.ok(full.includes(edited))
  assert.match(full, /@uses afterhours anima bigroom/)
  assert.match(full, /a4 d5/)
  assert.match(full, /\.bigroom\(\{echo: .6\}\)/)
})

test('a bracketed chord drags as one token and stops at the pitch limit', () => {
  const code = 'note("[c4, eb4,g4] g4 [c4 d4]").gain(.2)'
  const html = tokenize(code)
  assert.match(html, /data-o="6">\[c4, eb4,g4\]<\/span>/)
  assert.equal(html.replace(/<[^>]+>/g, ''), code)
  assert.equal(transposeNote('[c4, eb4,g4]', 2), '[d4, f4,a4]')
  assert.equal(transposeNote('[c4,eb4,g4]', -2), '[a#3,db4,f4]')
  assert.equal(transposeNote('[g8,c9]', 1), '[g8,c9]')
})
