// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {editGroups, decodeHistory, nextVersions, summary, versions, type Version} from '../lib/storage/versionHistory.ts'

function row(n: number, kind: Version['kind'] = 'auto'): Version {
  return {id: String(n), at: n * 1000, code: 'take ' + n, kind, name: kind === 'named' ? 'Keep ' + n : undefined}
}

test('one checkpoint for ten minutes of continuous edits, then restart on idle or handoff', () => {
  const capture = editGroups()
  assert.equal(capture('one','auto',0),true)
  for(let i=1;i<=1200;i++) assert.equal(capture('one','auto',i*500),false)
  assert.equal(capture('one','auto',660000),true)
  assert.equal(capture('two','auto',660000),true)
  assert.equal(capture('one','save',660001),true)
  assert.equal(capture('one','save',660002),false)
  assert.equal(capture('one','auto',660003),true)
  for(const kind of ['named','restore','discard'] as const) {
    assert.equal(capture('one',kind,660004),true)
    assert.equal(capture('one','auto',660005),true)
  }
})

test('deduplicate unchanged code but keep named versions and distinct restores', () => {
  const list = [row(10)]
  assert.equal(nextVersions(list,{...row(50), code:'take 10'}),list)
  assert.deepEqual(nextVersions(list,row(25)),[row(25),row(10)])
  assert.equal(nextVersions(list,row(11,'restore')).length,2)
  assert.equal(nextVersions(list,row(10,'named')).length,2)
  assert.equal(nextVersions(list,row(11,'save')).length,2)
})

test('retain 30 recent automatic versions, plus every named checkpoint', () => {
  let list = [row(1,'named')]
  for (let i=2;i<=50;i++) list = nextVersions(list,row(i,i===32 ? 'named' : 'save'))
  assert.equal(list.length,32)
  assert.deepEqual(list.filter(v=>v.name).map(v=>v.id),['32','1'])
  assert.equal(list[0].id,'50')
  assert.equal('code' in summary(list[0]),false)
  assert.deepEqual(decodeHistory({version:1, versions:list}),list)
})

test('unsupported or damaged history is never treated as an empty file', async () => {
  for (const data of [null,{}, {version:2,versions:[]}, {version:1,versions:[null]},
    {version:1,versions:[{...row(1),code:false}]}, {version:1,versions:[{...row(4),at:9e15}]}]) {
    assert.throws(()=>decodeHistory(data))
  }
  await assert.rejects(versions({slug:'fs:birdstrike'}))
  await assert.rejects(versions({slug:'fs:../../other',root:{} as FileSystemDirectoryHandle}))
  await assert.rejects(versions({slug:'vesper'}))
})
