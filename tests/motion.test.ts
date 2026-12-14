// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import test from 'node:test'
import {play, ROT, spring, TX, TY} from '../components/motion/animate.ts'
import {exposure} from '../components/motion/exposure.ts'
import {followBand} from '../components/motion/spectrum.ts'

test('mix motion rejects background noise and fades smoothly to rest', () => {
  assert.equal(followBand(0, .08, .09, 16), 0)
  const peak = followBand(0, 1, .09, 85)
  const fading = followBand(peak, 0, .09, 85)
  assert.ok(peak > .6 && peak < .65)
  assert.ok(fading > peak/2 && fading < peak)
  assert.ok(followBand(fading, 0, .09, 1800) < .001)
})

test('band response is independent of display refresh rate', () => {
  function sample(hz: number) {
    let level = 0
    for (let i=0; i<hz; i++) level = followBand(level, i<hz/2 ? .74 : 0, .43, 1000/hz)
    return level
  }
  assert.ok(Math.abs(sample(30) - sample(120)) < 1e-9)
})

test('film intensity follows one-based section marks and holds the two ends', () => {
  const curve: [number, number][] = [[1,0],[9,1],[17,.25]]
  assert.equal(exposure(curve,-2),0)
  assert.equal(exposure(curve,3),.15625)
  assert.equal(exposure(curve,9),1)
  assert.equal(exposure(curve,13),.625)
  assert.equal(exposure(curve,25),.25)
  assert.equal(exposure([],1),0)
})

test('motion springs return to rest and keep each joint axis independent', () => {
  const turn = spring(ROT, 12)
  assert.equal(turn[0].rotate, '12deg')
  assert.equal(turn.at(-1).rotate, '0deg')
  assert.equal(turn.at(-1).offset, 1)
  assert.equal(spring(TX, 12)[0].translate, '12px 0')
  assert.equal(spring(TY, 12)[0].translate, '0 12px')
  assert.ok(turn.every((frame, i) => !i || frame.offset > turn[i-1].offset))
})

test('sticker outline and ink both retrigger from their current poses', () => {
  const values: Keyframe[][] = []
  const layer = () => ({animate: (frames: Keyframe[]) => values.push(frames)})
  const parts = [layer(), layer()]
  const frames = [{opacity: 0}, {opacity: 1}, {opacity: 0}]
  play(parts, frames, 250, 0, 5000)
  play(parts, frames, 250, 0, 5000)
  assert.equal(values.length, 2)
  assert.equal(values[0][0].offset, .5)
  assert.deepEqual(values[0], values[1])
  play(parts, spring(ROT, 15))
  assert.equal(values.length, 4)
})
