import test from 'node:test'
import {callAt} from '../lib/song/tokenize.ts'
import assert from 'node:assert/strict'
import {strudelDocs} from '../lib/server/strudelDocs.ts'
import {discovery, lookup, methodName, pageOf, search} from '../lib/strudelReference.ts'

test('editor help follows nested calls and ignores method names in comments and mini-notation', () => {
  const here = (s: string) => callAt(s.replace('|',''), s.indexOf('|'))
  assert.equal(here('s("bd").l|pf(900)'), 'lpf')
  assert.equal(here('s("bd").lpf(slider(8|00,0,2000))'), 'slider')
  assert.equal(here('s("bd").lpf(\n  slider(800), |'), 'lpf')
  assert.equal(here('s("gain(|)")'), 's')
  assert.equal(here('// .gain(|)'), '')
  assert.equal(here('/* .gain(|) */'), '')
  assert.equal(here('note("c4").fretboard({pick: .5})|'), 'fretboard')
  assert.equal(here('note("c4").gain(.8) |'), '')
})

test('installed reference covers both named docs and documented exports', async () => {
  const {methods, versions} = await strudelDocs()
  assert.ok(versions['@strudel/core'])
  assert.ok(methods.lpf.params.length && methods.cutoff.aliases.includes('lpf'))
  for (const name of ['arrange', 'cat', 'jux', 'midin', 'initHydra', ...discovery.visuals.inline])
    assert.ok(methods[name]?.example, name)
  assert.equal(methods.sysex.routed, true)
  for (const name of [...discovery.inputs.motionSignals, ...discovery.mqtt.calls, ...discovery.notation.calls, ...discovery.csound.calls, ...discovery.midi.calls])
    assert.ok(methods[name]?.description, name)
  assert.equal(methods.ccv.routed, true)
})

test('rank exact method names first and match multiword instrument keys', () => {
  const rows = ['gm_electric_guitar_muted', 'electric_guitar', 'guitar'].map(name => ({name}))
  assert.deepEqual(search(rows, 'electric guitar', () => []), [rows[1], rows[0]])
  assert.equal(methodName(' .lpf() '), 'lpf')
  assert.deepEqual(pageOf(rows, 1, 1), {total: 3, items: [rows[1]], offset: 1, next: 2})
  assert.equal(pageOf(rows, 2).next, null)
  assert.throws(() => pageOf(rows, 0, 26))
  assert.throws(() => pageOf(rows, -1))
})

test('command lookups wait for readiness and never call arbitrary studio operations', async () => {
  let ready = false
  const studio = {ready: async () => {ready = true}, describe: n => ready && n === 'lpf' ? {name: n} : null}
  assert.deepEqual(await lookup(studio, 'docs', 'strudel:lpf'), {name: 'lpf'})
  await assert.rejects(lookup(studio, 'docs', 'song'), /docs strudel/)
  await assert.rejects(lookup(studio, 'describe', 'constructor'), /Unknown method/)
})
