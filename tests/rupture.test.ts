// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as strudel from '@strudel/core'
import {mini} from '@strudel/mini'
import {chainMethod} from '../lib/extensions/chain.ts'
import {findCalls, readParams, writeParam} from '../lib/extensions/pluginParams.ts'

const id = 'rupture'
const {analyse, boundaries, groove, preview} = await import('../plugins/' + id + '/index.js')
const specs = JSON.parse(readFileSync('plugins/rupture/plugin.json','utf8')).params.rupture
const apply = chainMethod(strudel, specs, (v,p) => ({...v,...p}), null)

test('Rupture retains the original positional arguments, slice count and limits', () => {
  const hit = apply(strudel.pure({s:'beat'}),6,0,1,-3,1,.2,5000).queryArc(0,1)[0]
  assert.deepEqual(hit.value,{s:'beat',slice:6,cut:0,play:1,pitch:-3,reverse:1,fade:.2,tone:5000,count:8,grid:0,marks:0})
})

test('Rupture shares maps with the rack and never creates an empty slice', () => {
  const data = new Float32Array(8001)
  data.fill(1,1200,1300)
  const a = analyse(data,8000)
  assert.ok(a.bounds.includes(1200))
  assert.deepEqual(a.regions(4,1),[0,2000,4001,6001,8001])
  assert.equal(preview(a.wave,4,1),a.regions(4,1))
  for (const count of [2,3,8,12,16,31,32]) {
    for (const grid of [0,1]) {
      const cuts = a.regions(count,grid)
      assert.equal(cuts.length,count+1)
      assert.equal(cuts[0],0)
      assert.equal(cuts.at(-1),data.length)
      assert.ok(cuts.slice(1).every((x,i)=>x>cuts[i]))
    }
  }
  assert.deepEqual(analyse(new Float32Array(3),44100).regions(32),[0,1,2,3])
})

test('Marker edits round-trip and a crossed or stale map falls back to detection', () => {
  const base = [0,100,200,300]
  assert.deepEqual(boundaries(base,[.1,.6]),[0,30,180,300])
  for (const invalid of [null,0,[.5],[.5,.4],[.5,.50001],[0,.6],[.2,1]]) {
    assert.equal(boundaries(base,invalid),base)
  }
  const original = 's("ibTurn*3").rupture({count: 3, slice: "1 3 2"})'
  const code = writeParam(original,'marks',specs,id,[.125,.625])
  const call = findCalls(code,id)[0]
  const {patterned} = readParams(call,specs)
  assert.equal(patterned.slice,'"1 3 2"')
  assert.deepEqual(JSON.parse(patterned.marks),[.125,.625])
  assert.equal(writeParam(code,'marks',specs,id,[NaN]),code)
  assert.equal(writeParam(code,'pitch',specs,id,[1]),code)
})

test('Copy groove recreates the exact source rhythm and sample variant under patterned controls', () => {
  const cuts = [0,124,322,640,800]
  const code = groove({s:'break',bank:'kit',n:2},cuts)
  const source = mini(code.match(/^s\("([^"]+)"/)[1]).s()
  const {values,patterned} = readParams(findCalls(code,id)[0],specs)
  const marks = JSON.parse(patterned.marks)
  const pattern = apply(source, {...values,marks,slice:mini(JSON.parse(patterned.slice)),pitch:mini('0 -7')})
  const hits = pattern.queryArc(0,1).filter(h=>h.hasOnset())
  assert.deepEqual(hits.map(h=>Math.round(+h.whole.begin*800)),cuts.slice(0,-1))
  assert.deepEqual(hits.map(h=>h.value.slice),[1,2,3,4])
  assert.deepEqual(hits.map(h=>h.value.pitch),[0,0,0,-7])
  assert.ok(hits.every(h=>h.value.s==='kit_break' && h.value.n===2))
  for (const h of hits) assert.deepEqual(boundaries([0,200,400,600,800],h.value.marks),cuts)
  assert.equal(groove({s:'a")'},cuts),null)
})
