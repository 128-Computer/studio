// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeMaster, MASTER_DEFAULTS} from '../lib/audio/master.ts'
import {editorState, writeMaster} from '../lib/audio/masterEdit.ts'
import {measure, trimForMatch} from '../lib/audio/loudness.ts'

test('master preserves original defaults, validates the chain and keeps its order', () => {
  assert.deepEqual(normalizeMaster(), MASTER_DEFAULTS)
  assert.equal(editorState(null).limiter, false)
  assert.ok(editorState(null).fx.every(f => f.bypass))
  const m = normalizeMaster({limiter: false, fx: [{type: 'tape'}, {type: 'eq', high: 8}]})
  assert.deepEqual(m.fx.map(f => f.type), ['tape', 'eq'])
  assert.equal(m.fx[1].high, 6)
  for (const bad of [null, {}, [{type:'constructor'}], [{type:'eq', tilt:0}], [{type:'glue', ratio:NaN}],
    [{type:'tape', bypass:'yes'}], [{type:'eq'},{type:'eq'}]]) {
    assert.throws(() => normalizeMaster({fx: bad}))
  }
  assert.throws(() => normalizeMaster({limiter: 0}))
})

test('Master FX writes one standalone call and preserves comments and computed gain', () => {
  const setup = '// @bpm 120\n// master({gain:7})\n\n'
  const rest = 'setcpm(120/4)\nlead: note("c4")'
  const draft = editorState(null)
  draft.fx[1] = {...draft.fx[1], bypass:false}
  const next = writeMaster(setup + rest, draft, null)
  assert.ok(next.startsWith(setup + 'master({') && next.endsWith(rest))
  assert.equal(writeMaster(next, draft, normalizeMaster(draft)), next)
  const code = setup + 'master({gain: session ? 3.27 : 3.32})\n' + rest
  const orig = normalizeMaster({gain:3.27})
  assert.match(writeMaster(code, {...draft, gain:3.27}, orig), /session \? 3.27 : 3.32/)
  assert.throws(() => writeMaster(code, draft, orig), /computed gain/)
  for (const arg of ['settings','{gain}', '{...settings}', '{fx: [{type: "tape", drive}]}',
    '{fx: [{type: "tape", drive: 1 - amt}]}','{gain: 1, /* note */ drive: 0}']) {
    assert.throws(() => writeMaster('master(' + arg + ')', draft, orig), /custom code/)
  }
})

test('integrated loudness, intersample peaks, crest and attenuation-only monitoring', () => {
  for (const rate of [44100, 48000]) {
    const sine = Float32Array.from({length: rate}, (_,i) => .1 * Math.sin(2*Math.PI*1000*i/rate))
    const read = measure([sine,sine], rate)
    assert.ok(Math.abs(read.lufs + 20) < .1)
    assert.ok(Math.abs(read.tp + 20) < .01)
    assert.ok(Math.abs(read.crest - 3.01) < .02)
    const inter = Float32Array.from(sine, (_,i) => Math.sin(i*Math.PI/2 + Math.PI/4))
    assert.ok(Math.abs(measure([inter,inter], rate).tp) < .02)
    assert.throws(() => trimForMatch(read.lufs, measure([sine.fill(0)], rate).lufs), /No measurable/)
  }
  assert.deepEqual(trimForMatch(-14,-10), [0,-4])
  assert.deepEqual(trimForMatch(-10,-14), [-4,0])
  assert.deepEqual(trimForMatch(-14,-14), [0,0])
})
