// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import * as strudel from '@strudel/core'
import {chainMethod} from '../lib/extensions/chain.ts'

// Run the serialized worklet in its own scope with a deterministic frame clock.
async function processor(id: string) {
  const mod = await import('../plugins/' + id + '/index.js')
  const manifest = JSON.parse(readFileSync('plugins/' + id + '/plugin.json', 'utf8'))
  const params = Object.fromEntries(manifest.params[id].map(s => [s.name, s.default]))
  let Processor
  const scope = {
    sampleRate: 8000, currentFrame: 0,
    AudioWorkletProcessor: class {port = {postMessage() {}}},
    registerProcessor(name, impl) {assert.equal(name,id+'-128'); Processor = impl},
  }
  await mod.default({chain() {}, sound() {}, worklet(_, fn) {runInNewContext('('+fn+')()',scope)}})
  return {scope, params, make: (p = {}, options = {}) => new Processor({processorOptions: {
    at: 0, cps: 2, params: {...params,...p}, ...options,
  }})}
}

test('later controls can change faster than a constant first argument', () => {
  const source = strudel.sequence(...Array.from({length:8},()=>({s:'loop'})))
  const chain = chainMethod(strudel, [{name:'slice'}, {name:'reverse'}], (_, p) => p, null)
  const pattern = chain(source, 2, strudel.sequence(0,1,0,1))
  const hits = pattern.queryArc(0,1).map(h => h.value)
  assert.deepEqual(hits.map(x => x.reverse), [0,0,1,1,0,0,1,1])
  assert.ok(hits.every(x => x.slice===2))
})

test('Rupture finds unevenly spaced attacks and fills silent gaps', async () => {
  const id = 'rupture'
  const {analyse} = await import('../plugins/' + id + '/index.js')
  const samples = new Float32Array(8000)
  const cuts = [0,600,1600,2400,3440,4400,5600,7080,8000]
  for (const i of cuts) samples.fill(1, i, i+40)
  assert.deepEqual(analyse(samples,8000).bounds,cuts)
  assert.equal(new Set(analyse(samples.fill(0),8000).bounds).size,9)
})

test('Overtime retains the entire preceding window for reverse and hold edits', async () => {
  const {make,scope,params} = await processor('overtime')
  const n = 32000
  const input = Float32Array.from({length:n},(_,i)=>i/n)
  const run = (node, data) => {
    const left = new Float32Array(n)
    node.process([[data]],[[left, new Float32Array(n)]])
    scope.currentFrame += n
    return left
  }
  const node = make({length:8, mode:2, mix:1})
  run(node,input)
  const reversed = run(node,new Float32Array(n))
  assert.equal(reversed[n-200],input[199])
  scope.currentFrame = 0
  const hold = make({length:8, mode:0, mix:1})
  run(hold,input)
  hold.port.onmessage({data:{edit:{...params, mode:3, length:8, mix:1}}})
  for (let i=0;i<3;i++) assert.equal(run(hold,new Float32Array(n))[n/2],.5)
})

test('Crosswire at centre requires a carrier on an external bus', async () => {
  const {make} = await processor('crosswire')
  const signal = Float32Array.from({length:4096},(_,i)=>Math.sin(i*.2)*.2)
  const through = b => {
    const out = new Float32Array(signal.length)
    make({bus:1, morph:.5}).process([[signal],[b]],[[out, new Float32Array(signal.length)]])
    return out
  }
  assert.ok(through(new Float32Array(4096)).every(x=>x===0))
  assert.ok(through(signal).some(x=>Math.abs(x)>.01))
})

test('Anima and Organism produce finite voices between the scheduled frames', async () => {
  for (const id of ['anima','organism']) {
    const {make,params} = await processor(id)
    const voice = make({}, {p:params,hz:220,start:32,end:3800,duration:2000,gate:2000})
    const out = new Float32Array(4096)
    assert.equal(voice.process([[]],[[out,new Float32Array(4096)]]),false)
    assert.ok(out.every(Number.isFinite))
    assert.ok(out.subarray(0,32).every(x=>x===0))
    assert.ok(out.some(x=>Math.abs(x)>.005))
    assert.ok(out.subarray(32+3800).every(x=>x===0))
  }
})

test('Backline preserves dry stereo, smooths a timed change and keeps the cab tail', async () => {
  const {make, params, scope} = await processor('backline')
  const node = make({mix:0})
  const left = Float32Array.from({length:256}, (_,i)=>Math.sin(i*.17)*.31)
  const right = new Float32Array(256)
  const run = (input) => {
    const out = [new Float32Array(256), new Float32Array(256)]
    assert.equal(node.process([input],[out]),true)
    scope.currentFrame += 256
    return out
  }
  node.port.onmessage({data:{at:128,params}})
  const [a,b] = run([left,right])
  assert.deepEqual(a.slice(0,128),left.slice(0,128))
  assert.ok(Math.abs(a[128]-left[128])<.01)
  assert.notDeepEqual(a.slice(200),left.slice(200))
  assert.ok(b.every(x=>x===0))
  const [tail] = run([])
  assert.ok(tail.every(Number.isFinite) && tail.some(x=>Math.abs(x)>.001))
  node.port.onmessage({data:{stop:true}})
  assert.equal(node.process([[]],[[]]),false)
})

test('Backline applies ride offsets without changing the shared knobs', async () => {
  const mod = await import('../plugins/backline/index.js')
  const controls = {drive:.6,tight:.4,mic:.7}
  await mod.default({
    chain(name, apply) {
      assert.equal(name,'backline')
      const v = {ampRide:{drive:.7,tight:-.9,mic:-.2}}
      assert.deepEqual(apply(v,controls),{drive:1,tight:0,mic:.7-.2})
      assert.deepEqual(apply({},controls),{drive:.6,tight:.4,mic:.7})
    },
    insert: (_, processor, p) => { assert.equal(processor,'backline-128'); return p },
    worklet() {},
  })
})

test('Backline cone follows low frequencies without altering the audio',async()=>{
  const {make,scope}=await processor('backline')
  function level(hz:number) {
    const samples=Float32Array.from({length:512},(_,i)=>.4*Math.sin(i*hz*2*Math.PI/scope.sampleRate))
    let bass=0
    const render=(live:boolean)=>{
      const amp=make({mix:0},{live})
      amp.port.postMessage=reading=>{bass=reading.bass}
      const out=[new Float32Array(512),new Float32Array(512)]
      amp.process([[samples,samples]],[out])
      return out
    }
    assert.deepEqual(render(true),render(false))
    return bass
  }
  assert.ok(level(80)>4*level(2400))
})
