import assert from 'node:assert/strict'
import test from 'node:test'
import {analyser} from '../lib/video/signal.ts'
import {barRange, enclosingBars, initialClip, renderWindow, timeClip, validClip} from '../lib/video/range.ts'

test('video clips start at a loop or the playhead and stay inside the song', () => {
  assert.deepEqual(initialClip(96, [8, 16], 33), {unit: 'bars', from: 8, to: 16})
  assert.deepEqual(initialClip(96, null, 24.6), {unit: 'bars', from: 24, to: 32})
  assert.deepEqual(initialClip(96, null, 96), {unit: 'bars', from: 95, to: 96})
  assert.deepEqual(initialClip(3, [8, 16], 0), {unit: 'bars', from: 2, to: 3})
})

test('clip times preserve duration at the end and render enclosing whole bars', () => {
  assert.deepEqual(timeClip(115, 15, 120), {unit: 'seconds', from: 105, to: 120})
  assert.deepEqual(timeClip(0, 30, 4.3), {unit: 'seconds', from: 0, to: 4.3})
  const range = barRange(timeClip(20.5, 1.5, 120), 192)
  assert.deepEqual(range, {from: 16.4, to: 17.6})
  assert.deepEqual(renderWindow(range), {from: 14, to: 18})
  assert.deepEqual(renderWindow({from: .5, to: 1}), {from: 0, to: 1})
  assert.deepEqual(enclosingBars(0, 1.3, 1.25, 96), {unit: 'bars', from: 0, to: 1})
  assert.deepEqual(enclosingBars(20.5, 22, 1.25, 96), {unit: 'bars', from: 16, to: 18})
})

test('one bar is valid, empty, reversed and out-of-range cuts are rejected', () => {
  assert.ok(validClip({unit: 'bars', from: 4, to: 5}, 5))
  for (const [from, to] of [[0, 0], [3, 1], [-1, 2], [0, 6], [NaN, 2], [0, NaN]]) {
    assert.equal(validClip({unit: 'seconds', from, to}, 5), false)
  }
  assert.equal(validClip({unit: 'bars', from: .1, to: 2}, 5), false)
})

test('video metering starts silent and follows the frequencies in the actual audio', () => {
  const rate = 44100
  const samples = Float32Array.from({length: rate}, (_, i) => {
    if (i < rate / 4) return 0
    const hz = i < rate / 2 ? 66 : 45 * 320 ** (110 / 127)
    return .4 * Math.sin(2 * Math.PI * hz * i / rate)
  })
  const frame = analyser(samples, samples, rate)
  const quiet = frame(0)
  assert.equal(quiet.energy, 0)
  assert.ok(quiet.spec.every(x => !x))
  const bass = frame(.4)
  assert.ok(bass.low > bass.high && bass.low > .3)
  for (let i = 16; i < 24; i++) frame(i / 30)
  const treble = frame(.8)
  assert.ok(treble.high > treble.low && treble.high > .3)
  assert.ok(Math.abs(treble.energy - Math.sqrt(.08)) < .01)
})
