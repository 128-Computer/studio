// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzeScore, musicMath, options, scoreNote, type Event} from '../lib/song/scoreAnalysis.ts'
import {describeRecording, sampleInventory} from '../lib/audio/scoreSamples.ts'

const note = (track: string, at: number, midi: number | null, end = at + .25): Event => ({track, at, end, midi})
const chord = (at: number, notes: number[]) => notes.map(p => note('keys',at,p))
const range = options({from: 2, to: 2, phraseBars: 1}, 3, ['keys','low','perc'])

test('4/4 timing, pitch and varispeed use the same units as Studio', () => {
  assert.equal(musicMath.stepMs(120),125)
  assert.equal(musicMath.cycles(20,120),.01)
  assert.equal(musicMath.hz(musicMath.midi('a4')),440)
  assert.equal(musicMath.fromHz(440),69)
  assert.equal(musicMath.midi('cs4'),musicMath.midi('Db4'))
  assert.equal(musicMath.midi('sd'),null)
  assert.deepEqual(musicMath.loop(4,2,60),{sourceBpm:120, speed:.5, semitones:-12})
  assert.throws(() => musicMath.loop(0,1,120))
  for (const bad of [{from:0}, {to:4}, {from:2,to:1}, {tracks:['kit']}, {grid:0}, {withinMs:NaN}, {limit:200}]) {
    assert.throws(() => options(bad,3,['keys']))
  }
})

test('pitch coverage distinguishes an opaque instrument from a known pitch', () => {
  assert.equal(scoreNote({s:'custom',n:12}),null)
  assert.equal(scoreNote({s:'custom',scoreMidi:61}),61)
  assert.equal(scoreNote({freq:440}),69)
  const score = analyzeScore([note('keys',1,null)],range,120,[])
  assert.equal(score.harmony.available,false)
  assert.deepEqual(score.harmony.coverage[0],{track:'keys',events:1,pitched:0})
})

test('one attack per chord, signed offsets, inclusive window, no rest or sample pitch guesses', () => {
  const events = [...chord(1.01,[60,64,67]), note('low',1,61), note('perc',1.5,null), note('low',2,60)]
  const a = analyzeScore(events, {...range,withinMs:20}, 120, [])
  assert.equal(a.attacks,3)
  assert.equal(a.events,5)
  assert.equal(a.collisions.count,1)
  assert.deepEqual(a.collisions.pairs[0].examples,[{bar:2,beat:1,offsetMs:-20}])
  assert.equal(a.harmony.pitchedNotes,4)
  assert.equal(a.harmony.closeIntervals,1)
  assert.equal(a.harmony.overlaps[0].ms,480)
  assert.equal(a.groove.tracks[0].medianMs,20)
  assert.equal(analyzeScore(events,{...range,withinMs:19},120,[]).collisions.count,0)
  assert.equal(analyzeScore(events,{...range,tracks:['perc']},120,[]).harmony.pitchedNotes,0)
})

test('look back one phrase for a chord change and compare rhythm independent of pitch', () => {
  const events = [...chord(0,[60,64,67]), ...chord(1,[62,65,69]), note('low',.5,62,1.25), note('low',1.5,64)]
  const a = analyzeScore(events,range,120,[{bar:1,name:'Return'}])
  assert.equal(a.harmony.heldAcrossChanges,1)
  assert.equal(a.harmony.unisons,1)
  assert.equal(a.harmony.overlaps[0].ms,500)
  assert.equal(a.momentum.phrases[0].similarityPct,100)
  assert.deepEqual(a.momentum.transitions[0].entering,[])
  assert.equal(a.momentum.transitions[0].previousAttacks,2)
  const quiet = analyzeScore([],range,120,[])
  assert.equal(quiet.momentum.peakBar,null)
  assert.equal(quiet.momentum.phrases[0].similarityPct,null)
  assert.equal(quiet.groove.tracks[0].medianMs,null)
})

test('sustained intervals remain analyzable in a bar without fresh attacks', () => {
  const held = analyzeScore([note('keys',0,60,1.5), note('low',0,61,1.25)],range,120,[])
  assert.equal(held.attacks,0)
  assert.equal(held.harmony.available,true)
  assert.equal(held.harmony.carriedNotes,2)
  assert.equal(held.harmony.overlaps[0].ms,500)
})

test('marked strokes count once in time order without adding notes or sample triggers', () => {
  const a = analyzeScore([{...note('perc',.75,null,2.5),strokes:[1.25,1.75,2.1]},
    note('perc',1.75,null), note('keys',1.26,60)],range,120,[])
  assert.equal(a.events,2)
  assert.equal(a.attacks,3)
  assert.equal(a.collisions.count,1)
  assert.equal(a.collisions.pairs[0].examples[0].offsetMs,-20)
  assert.equal(a.groove.tracks[2].attacks,2)
  assert.equal(a.momentum.peakAttacks,3)
  assert.equal(a.harmony.pitchedNotes,1)
})

test('source analysis detects delayed hits, keeps stereo and reports silence', () => {
  const x = new Float32Array(48000)
  for (let i=0;i<x.length;i++) if ((i>=4800 && i<9600) || (i>=24000 && i<28800)) x[i]=.5*Math.sin(440*2*Math.PI*i/48000)
  const f = describeRecording([x,x.map(n=>-n)],48000)
  assert.deepEqual(f.attacksMs,[100,500])
  assert.equal(f.peakDbFS,-6)
  assert.ok(f.strongestHz.every(n => Math.abs(n-440)<15))
  assert.equal(describeRecording([x.fill(0)],48000).peakDbFS,null)
})

test('default sound inventory never requests a buffer and preserves separate slice counts', async () => {
  const samples = sampleInventory({soundMap:{get:()=>({bank_cut:{data:{type:'sample',samples:['local']}}})}},12,false)
  samples.add('break',1,{s:'cut',bank:'bank'})
  samples.add('break',1.5,{s:'cut',bank:'bank',begin:.5})
  samples.add('voice',2,{s:'missing'})
  const result = await samples.finish(()=>{})
  assert.deepEqual(result.unresolved,['missing'])
  assert.equal(result.sounds[1].slices,2)
  assert.equal(result.recordings,undefined)
})
