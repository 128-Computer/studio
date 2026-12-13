'use client'
// Local development study. Use the real Studio renderer and audio bus.
import {type CSSProperties, useEffect, useRef, useState, useSyncExternalStore} from 'react'
import * as engine from '../../lib/audio/engine'
import {listen} from '../motion/bus'
import {Button, SegmentedControl} from '../ui'
import {openScene} from './player'
import bloom, {adjustLayers, locomotive} from '../../covers/artwork/motion/silver-halide'
import css from './SilverStudy.module.css'

// The comparison uses the same engine movement over the original print.
const express = {
  ...bloom, print:bloom.plate, plate:undefined, prepare:undefined,
  fragment:locomotive+'\nvec3 expose(vec2 p,vec3 c) { return train(p,c,false); }',
}
const versions = [{id:'still',label:'Print'},{id:'express',label:'Express'},{id:'bloom',label:'Bloom'}]
const fill = (f:number) => ({'--fill-to': (100*f)+'%'} as CSSProperties)
const quiet = {bass:0,mid:0,treble:0}

export default function SilverStudy({song}) {
  const [version,choose] = useState('bloom')
  const [moving,move] = useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [speed,rate] = useState(1)
  const [layers,setLayers]=useState({Mist:.85,Emulsion:1,Frost:.94})
  const surface=useRef<WebGL2RenderingContext>(null)
  const amounts=useRef(layers)
  useEffect(()=>{
    amounts.current=layers
    const gl=surface.current
    if (!gl) return
    adjustLayers(gl,layers.Mist,layers.Emulsion,layers.Frost)
    gl.drawArrays(gl.TRIANGLES,0,3)
  },[layers])
  const [loading,load] = useState(false)
  const [error,fail] = useState('')
  const ready = useRef(false)
  const state = useSyncExternalStore(engine.subscribe,engine.getState)
  const clock = useRef({bar:128, cue:-Infinity, speed:1, moving})
  const view = useRef<HTMLDivElement>(null)
  const scene = version==='bloom' ? bloom : express
  useEffect(()=>{ clock.current.speed=speed; clock.current.moving=moving },[speed,moving])
  useEffect(()=>()=>{ if (ready.current) engine.stop() },[])
  useEffect(()=>{
    if (version==='still') return
    const el=document.createElement('canvas')
    el.setAttribute('aria-hidden','true')
    view.current.appendChild(el)
    let closed=false, stop: (()=>void) | undefined
    const clockState=clock.current
    openScene(el,scene,640).then(player=>{
      if (closed) { player.close(); return }
      if (version==='bloom') {
        surface.current=el.getContext('webgl2')
        const {Mist,Emulsion,Frost}=amounts.current
        adjustLayers(surface.current,Mist,Emulsion,Frost)
      }
      let last=performance.now()
      player.draw(clockState.bar,song.bpm,clockState.cue,quiet)
      const detach=listen((kind,pos,playing,hit,bands)=>{
        if (!clockState.moving) { last=performance.now(); return }
        if (hit && scene.cues.includes(hit.track)) clockState.cue=clockState.bar
        if (kind!=='frame' || document.hidden) return
        const now=performance.now()
        clockState.bar+=Math.min(.1,(now-last)/1000)*clockState.speed*song.bpm/240
        last=now
        player.draw(clockState.bar,song.bpm,clockState.cue,playing?bands:quiet)
      })
      stop=()=>{ detach?.(); player.close() }
    }).catch(e=>{if (!closed) fail(e.message)})
    return ()=>{closed=true;surface.current=null;stop?.();el.remove()}
  },[scene,version,song.bpm])

  async function toggleAudio() {
    if (state.playing) return engine.pause()
    load(true)
    try {
      if (!ready.current) {
        const response=await fetch('/songs/silver-halide.js')
        if (!response.ok) throw Error('Could not load Silver Halide')
        await engine.load(await response.text(),{bars:song.bars})
        engine.seek(128)
        ready.current=true
      }
      await engine.play()
    } catch(e) { fail(e.message) }
    finally { load(false) }
  }
  return <main className={css.room}>
    <div className={css.stage} ref={view}>
      <img src={bloom.plate.src} alt="Silver Halide locomotive"/>
    </div>
    <section className={css.deck}>
      <header><span>128.computer</span><span>Motion study</span></header>
      <h1>Silver Halide</h1>
      <SegmentedControl label="Exposure" value={version} onChange={choose} items={versions} className={css.tabs}/>
      <div className={css.row}>
        <label htmlFor="travel">Train speed</label><output>{speed.toFixed(2)}×</output>
      </div>
      <input id="travel" aria-label="Train speed" type="range" min=".25" max="2" step=".05" value={speed} style={fill((speed-.25)/1.75)}
        disabled={version==='still'} onChange={e=>rate(+e.target.value)}/>
      {version==='bloom' && <div className={css.layers}>
        {Object.entries(layers).map(([name,value])=>
          <label key={name}>{name}
            <input type="range" min="0" max="1" step=".01" value={value} style={fill(value)}
              onChange={e=>setLayers({...layers,[name]:+e.target.value})}/>
            <output>{Math.round(value*100)}%</output>
          </label>)}
      </div>}
      <div className={css.controls}>
        <Button variant="plain" isDisabled={version==='still'} onPress={()=>move(!moving)}>{moving?'Freeze':'Run'}</Button>
        <Button variant="plain" onPress={()=>view.current?.requestFullscreen?.()}>Full screen</Button>
      </div>
      <div className={css.sound}>
        <Button variant="plain" onPress={toggleAudio} isDisabled={loading}>{loading?'Loading…':state.playing?'Pause song':'Play song'}</Button>
        <span>04:00 · Silver<br/>128 BPM</span>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  </main>
}
