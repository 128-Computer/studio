// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import * as core from '@strudel/core'
import * as transpiler from '@strudel/transpiler'
import {evaluateWithSource} from '../lib/audio/sourceMap.ts'
import assert from 'node:assert/strict'
import {indexScore, noteLine, PerformanceScore, playingLine} from '../lib/stage/score.ts'

test('projection maps real UTF-16 offsets including CRLF, anonymous and generated parts', () => {
  const source = '// 🎵 live\r\nconst riff = note("c4 eb4")\r\n$: riff\r\n  bass: lane(2)\r\n$: s("bd*4")'
  const {lines, parts} = indexScore(source, ['$0', 'bass', '$1'])
  assert.deepEqual(parts.map(p => p.line.no), [3, 4, 5])
  assert.equal(parts[1].line.at, source.indexOf('bass'))
  for (const name of ['c4', 'bd']) {
    const at = source.indexOf(name)
    assert.equal(noteLine(lines, at, at + 2)?.text.includes(name), true)
  }
  for (const at of [-1, 1, source.indexOf('lane'), source.length]) assert.equal(noteLine(lines, at, at + 1), undefined)
  assert.equal(indexScore('s("bd")', ['main']).parts[0].line.no, 1)
  assert.equal(indexScore('bass: s("a")\nbass: s("b")', ['bass']).parts[0].line.no, 2)
})

test('projection keeps code stable between beats, rotates busy tracks and bounds history', () => {
  const s = new PerformanceScore()
  const ids = ['kick', 'hat', 'lead']
  s.load(ids.map(id => id + ': lane()').join('\n'), ids)
  const active = (beat: number) => s.select(1000, beat, 2, 2000).map(p => p.id)
  const hit = (track: string) => ({track, duration: 120, locations: [], at: 975})
  assert.deepEqual(active(0), ['kick', 'hat'])
  s.receive([hit('lead')])
  assert.deepEqual(active(0), ['kick', 'hat'])
  assert.ok(active(1).includes('lead'))
  s.receive(ids.map(hit))
  const before = active(2)
  assert.notDeepEqual(active(8), before)
  s.receive(Array.from({length: 1000}, () => hit('kick')))
  assert.equal(s.events.length, 768)
  s.select(6000, 10, 2, 2000)
  assert.equal(s.events.length, 0)
  s.load('', [])
  assert.deepEqual(active(11), [])
})

test('slot scores point to the phrase and its actual generator without changing the result', async () => {
  const code = [
    "// 🎹",
    "const events=[]",
    "const play=(track,t)=>{if(t>=0) events.push({track,t})}",
    "const phrase=(t)=>{play('piano',t);play('piano',t+1)}",
    "play('ignored',-1)",
    "phrase(19)",
    "play('drums',4)",
    "events.forEach((event,slot)=>{event.slot=slot})",
    "events",
  ].join('\n')
  const {pattern, locations} = await evaluateWithSource(code, core, transpiler)
  assert.deepEqual(pattern, [
    {track: 'piano', t: 19, slot: 0}, {track: 'piano', t: 20, slot: 1}, {track: 'drums', t: 4, slot: 2},
  ])
  const calls = i => locations(pattern[i]).map(m => code.slice(m.start, m.end))
  assert.deepEqual(calls(0), ['phrase(19)', "play('piano',t)"])
  assert.deepEqual(calls(1), ['phrase(19)', "play('piano',t+1)"])
  assert.deepEqual(calls(2), ["play('drums',4)"])
  assert.deepEqual(locations({slot: 42}), [])
  const view = new PerformanceScore()
  view.load(code, ['piano'])
  view.receive([{track: 'piano', at: 0, duration: 200, locations: locations(pattern[1])}])
  assert.equal(view.events[0].marks[0].line.text, 'phrase(19)')
  const row = playingLine(view.source.parts[0], view.events[0], view.events, 80)
  assert.equal(row.text, 'phrase(19)')
  assert.deepEqual(row.ranges, [{start: 0, end: 10}])
  const sorted = await evaluateWithSource(code.replace('phrase(19)', 'phrase(19);events.reverse()'), core, transpiler)
  assert.deepEqual(sorted.locations({slot: 0}), [])
})

test('only exact mini locations from this evaluation survive, including multiline notes', async () => {
  const code = 'const m=(value, offset)=>value; ' + String.fromCharCode(96) + 'c4\n  g4' + String.fromCharCode(96)
  const {locations} = await evaluateWithSource(code, core, transpiler)
  const start = code.indexOf('g4')
  const locs = locations({}, [{start: 1, end: 3}, {start, end: start + 2}])
  assert.deepEqual(locs, [{start, end: start + 2, origin: 'mini' as const}])
  const view = new PerformanceScore()
  view.load(code, ['main'])
  view.receive([{track: 'main', at: 0, duration: 100, locations: locs}])
  assert.equal(view.events[0].marks[0].line.no, 2)
})

test('one line per voice follows a sounding token without repeating its mixer line', () => {
  const code = 'const riff = note("g4 a4")\nlead: riff.gain(.7)'
  const view = new PerformanceScore()
  view.load(code, ['lead'])
  const start = code.indexOf('a4')
  view.receive([{track: 'lead', at: 100, duration: 120, locations: [{start, end: start + 2}]}])
  const row = playingLine(view.source.parts[0], view.events[0], view.events, 80)
  assert.equal(row.text, 'const riff = note("g4 a4")')
  assert.equal(row.text.slice(row.ranges[0].start, row.ranges[0].end), 'a4')
  assert.equal(playingLine(view.source.parts[0], undefined, [], 80).text, 'lead: riff.gain(.7)')
})
