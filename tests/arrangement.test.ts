import test from 'node:test'
import {collectGain, curveGain, formatGain, volumeCurve, volumeGraph} from '../components/arrange/volume.ts'
import assert from 'node:assert/strict'
import {fadeEnd, liveFrames, liveSend} from '../lib/audio/liveRooms.ts'
import {trimBuffers} from '../lib/extensions/pluginBuffers.ts'
import {readAnalysis, writeAnalysis} from '../lib/arrangeCache.ts'
import {analyze, analyzeSteps, notesPath} from '../components/arrange/analyzeTrack.ts'
import {addSoundTrack, setStep, stepsOf, swapTrackSound} from '../lib/song/soundEdits.ts'
import {splitTracks} from '../lib/song/parse.ts'
import {onFrame} from '../lib/audio/frame.ts'

const hit = (begin: number, note: string, onset = true) => ({
  whole: {begin, end: begin + .5}, value: {note}, hasOnset: () => onset,
})

test('timeline bins unordered notes once, skips sustained hits and preserves rests', () => {
  const queryArc = (start: number) => start ? [hit(16, 'eb4')] : [hit(7.5, 'c4'), hit(0, 'b3'), hit(8, 'e4', false)]
  const result = analyze({queryArc}, {bars: 24})
  assert.deepEqual(result.regions.map(r => r.from), [0, 16])
  assert.deepEqual(result.regions.map(r => r.events.map(e => e.p)), [[60, 59], [63]])
})

test('dense arrangements remain bounded and split by clip letter', () => {
  const queryArc = () => Array.from({length: 40010}, (_, i) => hit(i % 8, 'a3'))
  const result = analyze({queryArc}, {bars: 8}, 'arrange([4, bass_.A], [4, bass_.B]\n)')
  assert.deepEqual(result.regions.map(r => [r.letter, r.events.length]), [['A', 20000], ['B', 20000]])
})

test('adding, changing and editing a banked sound preserves rhythm and the other track', () => {
  const code = '// @title Beats\n\nfloor: s("bd")'
  const added = addSoundTrack(code, {name: 'floor', pack: 'afterhours', bank: 'afterhours', role: 'kick'})
  assert.equal(added.id, 'floor2')
  assert.match(added.code, /@uses afterhours/)
  const t = splitTracks(added.code)[1]
  const text = added.code.slice(t.start, t.end)
  assert.equal(stepsOf(text).steps.filter(Boolean).length, 4)
  assert.equal(stepsOf(setStep(text, 1, true)).steps.filter(Boolean).length, 5)
  const next = swapTrackSound(added.code, t, {name: 'step', bank: 'room_takes', pack: 'room-takes'})
  assert.ok(next.includes('.bank("room_takes")') && next.includes('floor: s("bd")'))
})

test('the visual frame clock sleeps when its last view unsubscribes', t => {
  let frame: FrameRequestCallback, pending = 0, hits = 0
  globalThis.requestAnimationFrame = cb => { frame = cb; return ++pending }
  globalThis.cancelAnimationFrame = () => { pending-- }
  t.after(() => { Reflect.deleteProperty(globalThis, 'requestAnimationFrame'); Reflect.deleteProperty(globalThis, 'cancelAnimationFrame') })
  const stopA = onFrame(() => { hits++ }), stopB = onFrame(() => { hits++ })
  assert.equal(pending, 1)
  pending--
  frame(0)
  assert.equal(hits, 2)
  stopA()
  assert.equal(pending, 1)
  stopB()
  assert.equal(pending, 0)
})

test('arrangement uses pitch hints, Hz and sample data and draws single pitches as ticks', () => {
  const queryArc = () => [{...hit(0, ''), value: {pitch: 63, n: 2, s: 'hat'}}, {...hit(1, ''), value: {freq: 440}}]
  const {regions, lo, hi} = analyze({queryArc}, {bars: 8})
  assert.deepEqual([lo, hi], [63, 69])
  assert.equal(regions[0].events[0].v.s, 'hat')
  assert.match(notesPath(regions[0], 63, 63, 24, 40, false), /h2\.4v18\.0/)
})

test('timeline work yields after four bars and cancellation avoids querying the rest', () => {
  const calls: number[] = []
  const pattern = {queryArc(start: number, end: number) {
    calls.push(end - start)
    return [hit(start, 'c3')]
  }}
  const work = analyzeSteps(pattern, {bars: 10000})
  assert.equal(work.next().done, false)
  assert.deepEqual(calls, [4])
  work.return({regions: []})
  assert.deepEqual(calls, [4])
  const complete = analyzeSteps(pattern, {bars: 9})
  let part = complete.next()
  while (!part.done) part = complete.next()
  assert.deepEqual(calls, [4, 4, 4, 1])
  assert.deepEqual(part.value.regions.map(r => r.events.length), [2, 1])
})

test('arrangement RAM holds just the latest score without browser storage', () => {
  const score = {bass: {regions: []}}
  writeAnalysis('old', 'one', 64, score)
  writeAnalysis('new', 'two', 64, score)
  assert.equal(readAnalysis('old', 'one', 64), null)
  assert.equal(readAnalysis('new', 'two', 64), score)
  assert.equal(readAnalysis('new', 'edit', 64), null)
})

test('plugin cache counts stereo PCM bytes and leaves pending and playing voices alone', () => {
  const job = {buffer: {length: 100, numberOfChannels: 2} as AudioBuffer}
  const cache = new Map([['old', job], ['pending', {buffer: null}], ['recent', {...job}]])
  trimBuffers(cache, 800)
  assert.deepEqual([...cache.keys()], ['pending', 'recent'])
  assert.equal(job.buffer.length, 100)
  trimBuffers(cache, 799)
  assert.deepEqual([...cache.keys()], ['pending'])
})

test('generated live rooms have a frame budget and a smooth fade without changing custom IRs', () => {
  assert.equal(liveFrames(44100), 110250)
  assert.equal(liveFrames(96000), 120000)
  const custom = {room: .2, roomsize: 7, ir: 'hall'}
  const short = {room: .4, roomsize: 1}
  assert.equal(liveSend(custom, 48000), custom)
  assert.equal(liveSend(short, 48000), short)
  const long = {room: .2, roomsize: 5}
  assert.equal(liveSend(long, 48000).room, .2 * Math.sqrt(3))
  assert.equal(long.room, .2)
  const channel = new Float32Array(48000).fill(1)
  fadeEnd(channel, 48000)
  assert.equal(channel.at(-1), 0)
  assert.equal(channel.at(-1921), .5)
  assert.equal(channel.at(-3841), 1)
})

test('multi-track arrangements keep authored gain points and one-based bar timing', () => {
  const code = Array.from({length: 12}, (_, i) =>
    'part' + i + ': s("sine")\n  .gain(sweep([1,.264],[8,.325],[16,.29],[158,.195]))'
  ).join('\n\n') + '\n\nsteady: s("sine").gain(.4)'
  const curves = splitTracks(code).map(t => volumeCurve(code.slice(t.start, t.end), 160))
  assert.equal(curves.filter(Boolean).length, 12)
  const floor = curves[0]!
  assert.deepEqual(floor.slice(0, 2), [[0, .264], [7, .325]])
  assert.equal(formatGain(curveGain(floor, 7)), '−9.8 dB')
  assert.equal(curveGain(floor, 159), .195)
  assert.ok(Math.abs(curveGain(floor, 3.5) - .2945) < 1e-8)
  assert.equal(formatGain(0), '−∞ dB')
  const graph = volumeGraph({kind: 'curve', points: [[0, 0], [2, 1]]}, 12, 88, 8)
  assert.doesNotMatch(graph.path, /NaN|Infinity/)
  assert.ok(graph.y(0) > graph.y(1))
})

test('only literal, ordered gain curves qualify and inactive mixes stay flat', () => {
  const curve = '.gain(rideFader([1,.5], [4,1]))'
  assert.deepEqual(volumeCurve(curve, 8), [[0, .5], [3, 1]])
  for (const s of ['// ' + curve, '"' + curve + '"', curve.replace('gain', 'lpf'), curve + '.gain(.2)',
    curve.replace('4,1', '1,1'), curve.replace('4,1', '4,fn()')]) assert.equal(volumeCurve(s, 8), undefined)
  const mix = collectGain(8)
  mix.add(0, .2)
  mix.add(1, .2)
  assert.equal(mix.finish('.gain(session ? sweep([1,0],[3,1]) : .2)'), undefined)
  mix.add(3, .8)
  assert.deepEqual(mix.finish('.gain(sweep([1,.2],[4,session ? .8 : .5]))'), {kind: 'curve', points: [[0,.2],[3,.8]]})
})

test('irregular note gains use ordered, bounded peaks without extra pattern queries', () => {
  let calls = 0
  const note = (at: number, gain: number) => ({...hit(at, 'a3'), value: {note: 'a3', gain}})
  const result = analyze({queryArc() {
    calls++
    return [note(2, .25), note(0, .5), note(.02, .7), note(3, NaN), {...note(4, 1), hasOnset: () => false}]
  }}, {bars: 8})
  assert.equal(calls, 1)
  assert.deepEqual(result.volume, {kind: 'events', points: [[.02,.7],[2,.25]]})
  const dense = collectGain(1024)
  for (let i = 0; i < 32768; i++) dense.add(i / 32, i / 32768)
  assert.equal(dense.finish('')?.points.length, 1024)
})
