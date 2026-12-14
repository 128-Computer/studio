// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {trackSignal} from '../lib/extensions/trackSignal.ts'

function meter() {
  const context = {currentTime: 0, sampleRate: 48000}
  const calls = {wave: 0, fft: 0}
  const node = {
    context, fftSize: 1024, frequencyBinCount: 512,
    getFloatTimeDomainData(data: Float32Array) {
      calls.wave++
      data.fill(context.currentTime < .1 ? .125 : 0)
    },
    getByteFrequencyData(data: Uint8Array) {
      calls.fft++
      data.fill(255,1,3)
    },
  }
  return {node:node as unknown as AnalyserNode, context, calls}
}

test('racks on one track share the waveform and request the spectrum only on demand',()=>{
  const {node,calls,context} = meter()
  const left=trackSignal(node), right=trackSignal(node)
  assert.equal(left.read().peak,.125)
  assert.equal(right.read().rms,.125)
  assert.equal(left.read().samples,right.read().samples)
  assert.deepEqual(calls,{wave:1,fft:0})
  assert.equal(left.band(40,130),1)
  assert.equal(right.band(7000,13000),0)
  assert.equal(right.spectrum()[1],255)
  assert.equal(calls.fft,1)
  context.currentTime+=.033
  right.band(40,130)
  assert.deepEqual(calls,{wave:1,fft:2})
  assert.notEqual(trackSignal(meter().node),left)
})

test('a track attack follows a rise and decays through sustain and silence',()=>{
  const {node,context}=meter()
  const signal=trackSignal(node)
  assert.equal(signal.read().attack,1)
  context.currentTime=.05
  const sustained=signal.read().attack
  assert.ok(sustained>0 && sustained<1)
  context.currentTime=.6
  assert.equal(signal.read().peak,0)
  assert.ok(signal.read().attack<.001)
  node.fftSize=2048
  assert.equal(trackSignal(node).read().samples.length,2048)
})
