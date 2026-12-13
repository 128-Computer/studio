import test from 'node:test'
import assert from 'node:assert/strict'
import {readPreset, registerGM} from '../lib/audio/fonts.ts'
import {brokerURL} from '../lib/audio/broker.ts'
import {padState} from '../lib/audio/sensors.ts'
import {midiMessages} from '../lib/audio/routing.ts'
import {loadVCSL} from '../lib/extensions/packs.ts'
import {addSoundTrack, swapTrackSound} from '../lib/song/soundEdits.ts'

test('GM presets are data, never remote executable code', async () => {
  const zones = await readPreset("throw Error(); var font={zones:[{file:'abcd', // zone\n keyRangeLow:0}]} ;")
  assert.equal(zones[0].file, 'abcd')
  await assert.rejects(readPreset('var font={zones:[{file:alert(1)}]}'))
})

test('the pinned GM bank registers both guitars without loading audio', () => {
  const map = new Map()
  registerGM({}, {registerSound: (key, _, data) => map.set(key, data)})
  assert.equal(map.size, 125)
  for (const k of ['gm_electric_guitar_clean', 'gm_electric_guitar_muted']) {
    assert.equal(map.get(k).type, 'soundfont')
    assert.ok(map.get(k).fonts.length > 1)
    assert.match(addSoundTrack('', {name:k, kind:'melodic', group:'gm'}).code, /note\("c3 .*\.s\("gm_electric/)
  }
})

test('GM preset selection follows a sound into a track and replaces the previous selection', () => {
  const gm = {name: 'gm_electric_guitar_clean', kind: 'melodic', group: 'gm', preset: 2}
  const {code} = addSoundTrack('', gm)
  assert.ok(code.includes('.s("gm_electric_guitar_clean").n(2)'))
  const range = {start: 0, end: code.length}
  const next = swapTrackSound(code, range, {...gm, preset: 3})
  assert.equal(next, code.replace('.n(2)', '.n(3)'))
  assert.equal(swapTrackSound(code, range, {...gm, preset: 0}), code.replace('.n(2)', ''))
})

test('VCSL always has a bank and preserves earlier registrations', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({_base: 'https://example.org/', harp:['1.wav'], clap:['2.wav']}))
  let map
  await loadVCSL({soundMap: {get: () => ({clap: true})}, samples: async data => { map = data }})
  assert.deepEqual(Object.keys(map).sort(), ['harp', 'vcsl_clap', 'vcsl_harp'])
  assert.match(addSoundTrack('', {name:'harp', kind:'melodic', group:'vcsl', bank:'vcsl'}).code, /\.s\("harp"\)\.bank\("vcsl"\)/)
})

test('MIDI uses one-based channels, scaled CC, note-off and controller-only mode', () => {
  const v = {midichan: 3, ccn: 7, ccv: .5, note: 'd3', velocity: 1}
  assert.deepEqual(midiMessages({valueToMidi: () => 50}, v, {}, 500),
    [[[178, 7, 64], 0], [[146, 50, 127], 0], [[130, 50, 0], 498]])
  assert.deepEqual(midiMessages({}, v, {isController: true}, 500), [[[178, 7, 64], 0]])
  assert.throws(() => midiMessages({}, {midichan: 17}, {}, 500))
})

test('SysEx validates manufacturer and data bytes, pitch bend spans the 14-bit range', () => {
  const msg = (value: object) => midiMessages({}, value, {}, 125).map(([packet]) => packet)
  assert.deepEqual(msg({sysexid:[0,20,32],sysexdata:[1,2,3]}), [[240,0,20,32,1,2,3,247]])
  assert.throws(() => msg({sysexid:0,sysexdata:1}))
  assert.throws(() => msg({sysexid:125,sysexdata:[128]}))
  assert.deepEqual(msg({midibend:1}), [[224,127,127]])
  assert.deepEqual(msg({midibend:-1}), [[224,0,0]])
})

test('MQTT accepts secure brokers and loopback bridges only', () => {
  assert.equal(brokerURL('ws://localhost:8080/mqtt'),'ws://localhost:8080/mqtt')
  assert.equal(brokerURL('wss://example.org'),'wss://example.org/')
  assert.throws(() => brokerURL('ws://example.org'))
  assert.throws(() => brokerURL('wss://user:secret@example.org'))
})

test('gamepad holds toggle once, stick range is bipolar or unipolar, sequences expire', () => {
  const pad = padState()
  const press = (value: number) => pad.update({buttons:[{value}], axes:[-.5]} as unknown as Gamepad, 100)
  press(1)
  press(1)
  assert.equal(pad.values.tgla,1)
  assert.equal(pad.values.x1,.25)
  assert.equal(pad.values.x1_2,-.5)
  press(0)
  press(1)
  assert.equal(pad.values.tgla,0)
  assert.equal(pad.sequence(['a','a'],200),1)
  assert.equal(pad.sequence(['a','a'],1200),0)
})
