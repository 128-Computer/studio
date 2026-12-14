// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import test from 'node:test'
import {drumReport} from '../lib/stage/drumReport.ts'
import {hitOf} from '../lib/stage/hits.ts'

test('Birdstrike roll on an opaque kit needs tags, then all 18 strokes register at bar 88', () => {
  const missing = drumReport(84), tagged = drumReport(84)
  for (let i=0; i<18; i++) {
    const pos = 87 + 7/16 + i/36
    missing.add('ratchets', {s:'siKit'}, pos, pos*1.25)
    tagged.add('ratchets', {s:'siKit', drum:'snare', drumRoll:i}, pos, pos*1.25)
  }
  const {flags} = missing.result()
  assert.equal(flags.length, 1)
  assert.deepEqual([flags[0].bar, flags[0].track, flags[0].sound, flags[0].count], [88,'ratchets','siKit',18])
  assert.deepEqual(tagged.result(), {flags: [], tracks: [
    {track:'ratchets', notes:18, tagged:18, inferred:0, extraSteps:0, rollHits:18, longestRoll:18, rollBar:88},
  ]})
})

test('first stroke is counted once and silent hits do not create drum warnings', () => {
  const check = drumReport(0)
  check.add('breaks', {s:'siKit', drum:'kick', drumSteps:['kick', 'hat', null, 'snare']}, 0, 0)
  check.add('breaks', {s:'hh'}, .5, 1)
  for (const v of [{gain:0}, {velocity:0}, {s:'~'}, {s:'-'}]) check.add('breaks', v, .75, 1.5)
  check.add('keys', {s:'piano', note:62}, .75, 1.5)
  const {tracks, flags} = check.result()
  assert.equal(flags.length, 0)
  assert.equal(tracks[0].notes, 2)
  assert.equal(tracks[0].extraSteps, 2)
  assert.equal(tracks[0].inferred, 1)
  assert.equal(tracks[0].tagged, 1)
  assert.equal(hitOf('kick', {s:'hh', drum:'rim'}).drum, 'rim')
})

test('invalid tags, mismatched steps and oversize grids are actionable', () => {
  const check = drumReport(0)
  check.add('loop', {drum:'wrong'}, 0, 0)
  check.add('loop', {drum:'kick', drumSteps:['hat', 'missing']}, 1, 2)
  check.add('loop', {drum:'kick', drumSteps:Array(33).fill('kick')}, 2, 4)
  const {flags, tracks} = check.result()
  assert.deepEqual(flags.map(f=>f.bar), [1,2,2,3])
  assert.equal(tracks[0].extraSteps, 0)
})

test('restarting the index on every stroke leaves a rapid fill on one hand', () => {
  const check = drumReport(0)
  for (let i=0; i<4; i++) check.add('fill', {drum:'snare', drumRoll:0}, i/50, i*.04)
  assert.equal(check.result().flags[0].count, 3)
  assert.equal(check.result().tracks[0].longestRoll, 1)
})

test('rapid repeated hits need sticking and partial renders can begin inside a roll', () => {
  const check = drumReport(4)
  for (let i=0; i<6; i++) check.add('snare', {s:'sd'}, 4+i/50, i*.04)
  for (const [i, drumRoll] of [6,7,8,0,1,3,-1].entries())
    check.add('roll', {drum:'rim', drumRoll}, 4+i/50, i*.04)
  const {flags, tracks} = check.result()
  assert.deepEqual(flags.map(f=>f.track), ['snare','roll','roll'])
  assert.equal(tracks[1].longestRoll, 3)
})
