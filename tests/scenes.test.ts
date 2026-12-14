// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scene, type SceneFrame} from '../lib/scene.ts'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {sceneView} from '../components/scenes/view.ts'
import {openScene} from '../components/scenes/player.ts'

test('scene layout size and motion options are checked when imported',()=>{
  const draw=()=>{}
  assert.deepEqual(scene({draw}).size,{width:400,height:500})
  assert.deepEqual(scene({draw,panel:true}).size,{width:640,height:200})
  assert.throws(()=>scene({draw,width:0}))
  assert.throws(()=>scene({paint:draw,fps:Infinity}))
  assert.throws(()=>scene({paint:draw,decay:0}))
  assert.throws(()=>scene({fragment:'bad'}))
  assert.throws(()=>scene({paint:draw,prepare(){}}),/WebGL/)
  assert.throws(()=>scene({paint:draw,fragment:'bad',print:{src:'x'}}))
})

test('cover paint follows the absolute clip position, caps fps and seeks backwards', async()=>{
  let depth=0
  const ctx={save(){depth++},restore(){depth--},scale(){},clearRect(){}}
  const canvas={getContext:()=>ctx} as unknown as HTMLCanvasElement
  const frames: SceneFrame[]=[]
  const player=await openScene(canvas,{fps:10,curve:[[1,0],[9,1]],paint(g,f){
    assert.equal(g.width,400)
    assert.equal(g.height,500)
    frames.push(f)
  }},640)
  const bands={bass:.6,mid:.3,treble:.4}
  player.draw(4,120,3.9,bands)
  player.draw(4.01,120,3.9,bands)
  player.draw(1,120,-Infinity,bands)
  assert.equal(frames.length,2)
  assert.equal(frames[0].time,8)
  assert.equal(frames[0].beat,16)
  assert.equal(frames[0].strength,.5)
  assert.equal(frames[0].audio.bass,.6)
  assert.ok(frames[0].cue>0)
  assert.equal(frames[1].time,2)
  assert.equal(frames[1].cue,0)
  assert.equal(canvas.height,800)
  assert.equal(depth,0)
  player.close()
})

test('layout loader rejects bare functions, imperative objects and motion layers',()=>{
  for (const value of [()=>null,{render(){}},scene({paint(){}}),null]) {
    assert.throws(()=>sceneView(value),/layout/)
  }
})

test('a cover scene can render a still without a DOM, canvas or audio engine',()=>{
  const def=scene({draw(g,{song}) {
    g.image('/print.jpg')
    g.text(song.title,30,75)
  }})
  const Still=sceneView(def)
  assert.equal(Still,sceneView(def))
  const svg=renderToStaticMarkup(createElement('svg',null,
    createElement(Still,{kit:{},song:{title:'A & B'},ink:'#333'})))
  assert.match(svg,/<image href="\/print.jpg"/)
  assert.match(svg,/<text .*fill="#333".*>A &amp; B<\/text>/)
})

test('percussive scenes catch an immediate hit and release in song seconds',async()=>{
  const canvas={getContext:()=>({save(){},restore(){},scale(){},clearRect(){}})} as unknown as HTMLCanvasElement
  const levels:number[]=[]
  const shot=scene({decay:.125,paint(_,frame){levels.push(frame.cue)}})
  const player=await openScene(canvas,shot,400)
  for (const pos of [80,80.0625,81]) player.draw(pos,120,80,{bass:0,mid:0,treble:0})
  assert.equal(levels[0],1)
  assert.ok(Math.abs(levels[1]-Math.exp(-1))<.00001)
  assert.ok(levels[2]<.00001)
  player.close()
})
