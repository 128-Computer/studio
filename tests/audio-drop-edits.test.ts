// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import test from 'node:test'
import {addAudioDropTrack, classifyAudioClip, rewriteAudioDropTrack} from '../lib/song/audioDropEdits.ts'

const BASE_SONG = `// @title Test Track
// @bpm 120
// @bars 16
setcpm(120/4)

// Kick
kick: s("bd*4").gain(.85)
`

test('classifyAudioClip distinguishes one-shots, tempo-synced loops, and long stems', () => {
  // At 120 BPM, 1 bar = 2.0 seconds
  assert.equal(classifyAudioClip(0.45, 120).mode, 'oneshot')
  const twoBar = classifyAudioClip(3.95, 120)
  assert.equal(twoBar.mode, 'loop')
  assert.equal(twoBar.bars, 2)
  const fourBar = classifyAudioClip(8.1, 120)
  assert.equal(fourBar.mode, 'loop')
  assert.equal(fourBar.bars, 4)
  const longStem = classifyAudioClip(32.0, 120)
  assert.equal(longStem.mode, 'stem')
  assert.equal(longStem.bars, 16)
})

test('addAudioDropTrack generates valid Strudel for loops, bar-placed clips, and mode rewrites', () => {
  // 2-bar loop dropped at bar 1
  const r1 = addAudioDropTrack(BASE_SONG, {key: 'amen_break', name: 'amen_break', duration: 4.0})
  assert.equal(r1.mode, 'loop')
  assert.equal(r1.bars, 2)
  assert.match(r1.code, /amen_break: s\("amen_break"\)\.loopAt\(2\)\.gain\(\.85\)/)

  // One-shot dropped at bar 5 -> wrapped in arrange([4, silence], [1, s(...)])
  const r2 = addAudioDropTrack(BASE_SONG, {key: 'vocal_hit', name: 'vocal_hit', duration: 0.6}, {bar: 5})
  assert.equal(r2.mode, 'oneshot')
  assert.match(r2.code, /vocal_hit: arrange\(\[4, silence\], \[1, s\("vocal_hit"\)\]\)\.gain\(\.85\)/)

  // Quick-switch that loop track into Slice mode
  const r3 = rewriteAudioDropTrack(r1.code, r1.id, {key: 'amen_break', name: 'amen_break', duration: 4.0}, {mode: 'slice'})
  assert.ok(r3)
  assert.equal(r3.mode, 'slice')
  assert.match(r3.code, /amen_break: s\("amen_break"\)\.splice\(8, "0 1 2 3 4 5 6 7"\)\.gain\(\.85\)/)

  // Long stem generates seekable bar-sliced splice(<0 1 ...>)
  const r4 = addAudioDropTrack(BASE_SONG, {key: 'lead_vocal', name: 'lead_vocal', duration: 24.0})
  assert.equal(r4.mode, 'stem')
  assert.match(r4.code, /lead_vocal: s\("lead_vocal"\)\.splice\(12, "<0 1 2 3 4 5 6 7 8 9 10 11>"\)\.gain\(\.85\)/)
})
