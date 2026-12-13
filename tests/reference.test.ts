import {test} from 'node:test'
import assert from 'node:assert/strict'
import {referenceText, togglePick, getPicks, clearPicks, isPicked} from '../lib/reference.ts'

const code = 'setcpm(128/4)\n\n// Relay\nrelay: s("bell*4")\n  .gain(.5)\n\nbass: note("c2")\n'
const start = code.indexOf('relay:'), mid = code.indexOf('bass:')
const src = {title: 'Silver Halide', slug: 'silver-halide', bpm: 128, key: 'F# minor', bars: 232, code, url: 'https://128.computer/s/silver-halide',
  tracks: [{id: 'relay', name: 'Relay', start, end: mid}, {id: 'bass', name: 'Bass', start: mid, end: code.length}]}

test('a region reference names the song, bars and code', () => {
  const text = referenceText(src, [{kind: 'region', track: 'relay', from: 112, to: 120, letter: 'B'}])
  assert.match(text, /“Silver Halide” \(silver-halide\)/)
  assert.match(text, /128 BPM · F# minor · 232 bars/)
  assert.match(text, /Track “Relay” \(`relay:`\), bars 113–120 \(region B\)/)
  assert.match(text, /Code for “Relay” \(lines 4–5\):\n```js\nrelay: s\("bell\*4"\)\n  \.gain\(\.5\)\n```/)
  assert.doesNotMatch(text, /Code for “Bass”/)
})

test('several items list once and share code blocks', () => {
  const text = referenceText(src, [{kind: 'section', name: 'Wheels', from: 40, to: 56}, {kind: 'track', track: 'bass'}, {kind: 'region', track: 'bass', from: 0, to: 1}])
  assert.match(text, /Looking at:\n- Section “Wheels”, bars 41–56\n- Track “Bass” \(`bass:`\)\n- Track “Bass” \(`bass:`\), bar 1/)
  assert.equal(text.match(/Code for “Bass”/g).length, 1)
})

test('selection toggles and clears', () => {
  clearPicks()
  togglePick({kind: 'track', track: 'bass'})
  togglePick({kind: 'region', track: 'relay', from: 0, to: 4})
  assert.equal(getPicks().length, 2)
  togglePick({kind: 'track', track: 'bass'})
  assert.ok(!isPicked({kind: 'track', track: 'bass'}))
  clearPicks()
  assert.equal(getPicks().length, 0)
})
