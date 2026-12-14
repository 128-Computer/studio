// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {splitTracks} from '../lib/song/parse.ts'
import {findCalls} from '../lib/extensions/pluginParams.ts'
import {validatePlugin} from '../lib/extensions/manifest.ts'
import {addPluginToTrack, instrumentTrack, swapInstrument, reorderEffects} from '../lib/extensions/pluginEdits.ts'

const manifest = (id: string) => JSON.parse(readFileSync('plugins/' + id + '/plugin.json','utf8'))
const guitar = manifest('fretboard')
const saw = manifest('slipstream')
const plugins = [guitar, saw]

test('instrument roles require callable methods and real parameter lists', () => {
  validatePlugin('fretboard', guitar)
  assert.throws(() => validatePlugin('fretboard', {...guitar, instruments:['fretvoice']}))
  assert.throws(() => validatePlugin('fretboard', {...guitar, params:{}}))
})

test('a source change preserves expressions, comments, unrelated tracks and amp settings', () => {
  const code = '// @uses backline\n\nlead: note("a2").s("saw").backline({drive: sine}).gain(.2) // .fretboard()\n\nkick: s("bd")'
  const next = addPluginToTrack(code, splitTracks(code)[0], guitar, 'fretboard', undefined, plugins)!
  assert.ok(next.includes('.s("saw").fretboard().backline({drive: sine})'))
  const swapped = addPluginToTrack(next, splitTracks(next)[0], saw, 'slipstream', undefined, plugins)!
  assert.ok(swapped.endsWith('.s("saw").slipstream().backline({drive: sine}).gain(.2) // .fretboard()\n\nkick: s("bd")'))
  assert.equal(addPluginToTrack(swapped, splitTracks(swapped)[0], saw, 'slipstream', undefined, plugins), swapped)
})

test('layer changes target one occurrence and new tracks avoid existing labels', () => {
  const code = 'lead: stack(note("e2").fretboard(), note("c3").fretboard({pick: .4})).tape()'
  const track = splitTracks(code)[0]
  assert.equal(addPluginToTrack(code, track, saw, 'slipstream', undefined, plugins), null)
  const changed = swapInstrument(code, track, findCalls(code, 'fretboard')[1], saw, 'slipstream')
  assert.ok(changed.endsWith('note("e2").fretboard(), note("c3").slipstream()).tape()'))
  const added = instrumentTrack(code, guitar, 'fretboard', ['partFretboard'])
  assert.equal(added.id, 'partFretboard2')
  assert.equal(splitTracks(added.code)[1].id, added.id)
})

test('effect moves preserve automation and never jump between layers', () => {
  const swap = (code: string) => reorderEffects(code,splitTracks(code)[0],findCalls(code,'tape')[0],findCalls(code,'backline')[0])
  assert.equal(swap('lead: note(48).tape(sine)\n  .backline({drive:.3})'), 'lead: note(48).backline({drive:.3})\n  .tape(sine)')
  assert.equal(swap('lead: stack(note(48).tape(), note(52).backline())'),null)
})

test('six strings and movable chord shapes preserve pitch', async () => {
  const {voicing, fingering} = await import('../plugins/fretboard/index.js')
  const open = [40,45,50,55,59,64]
  for (const notes of [[40,47,52,55,59,64],[67,60,64],[55,59,60],[64,65]]) {
    const chord = voicing(notes, 0)
    assert.equal(new Set(chord.map(f => f.string)).size, notes.length)
    assert.deepEqual(chord.map(f => f.fret + open[f.string]), notes)
  }
  assert.deepEqual(fingering(64,0), {string:5, fret:0})
  assert.deepEqual(fingering(64,5), {string:4, fret:5})
  assert.equal(voicing([40,41],0), undefined)
})

test('plucked string starts on time, rings, mutes, responds to feedback and terminates', async () => {
  const plugin = await import('../plugins/fretboard/index.js')
  const params = Object.fromEntries(guitar.params.fretboard.map(s => [s.name,s.default]))
  const scope = {sampleRate:44100,currentFrame:0,AudioWorkletProcessor:class {port = {}},
    registerProcessor: (_name, impl) => { Processor = impl }}
  let Processor
  await plugin.default({manifest:guitar,chain(){},sound(){},worklet:(_name,fn)=>runInNewContext('('+fn+')()',scope)})
  const render = (options, hz = 110, pull = 0) => {
    const node = new Processor({processorOptions:{at:32,gate:44100,end:50000,p:{...params,...options},seed:14,string:1,fret:0,hz}})
    const signal = new Float32Array(50176)
    for (scope.currentFrame = 0; scope.currentFrame < signal.length; scope.currentFrame += 128) {
      const i = scope.currentFrame
      if (i === 8192 && pull) node.port.onmessage({data:{bend:pull}})
      node.process([], [[signal.subarray(i,i+128)]])
    }
    assert.ok(signal.every(v => Number.isFinite(v) && Math.abs(v) <= .66))
    assert.equal(node.process([], [[new Float32Array(128)]]), false)
    return signal
  }
  const energy = a => a.reduce((sum,x)=>sum+x*x,0)
  const dry = render({feedback:0})
  assert.equal(energy(dry.subarray(0,32)),0)
  assert.ok(energy(dry.subarray(32,3000)) > 1)
  const tail = a => energy(a.subarray(28000,43500))
  assert.ok(tail(render({feedback:1})) > tail(dry))
  assert.ok(tail(render({mute:1})) < .01 * tail(dry))
  assert.deepEqual(dry,render({feedback:0}))
  const bent = render({feedback:0},110,3)
  assert.deepEqual(bent.subarray(0,8192),dry.subarray(0,8192))
  // Compare the period after the worklet slews to +3 semitones.
  const correlation = (a, lag) => {
    let error = 0
    for (let i=16000; i<26000; i++) error += (a[i]-a[i-lag])**2
    return error
  }
  assert.ok(correlation(bent,337) < correlation(bent,401))
  assert.ok(correlation(dry,401) < correlation(dry,337))
  assert.deepEqual(bent,render({feedback:0},110,10))
  render({feedback:1,slide:-12,bend:-3,position:12},36)
  render({feedback:1,slide:12,bend:3,position:12},2400)
})
