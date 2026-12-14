'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef} from 'react'
import type {Motion} from '../../lib/scene'
import type {Song} from '../../lib/contracts'
import {listen} from '../motion/bus'
import {openScene, type Player} from './player'

// The still stays underneath. The bench can request a single deterministic
// exposure without subscribing to Studio or starting an animation loop.
export default function MotionLayer({song, scene, preview}: {song: Song, scene: Motion, preview?: number}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const canvas = ref.current
    const host = canvas.ownerDocument
    let player: Player | undefined, detach: (()=>void) | undefined
    let visible = false, closed = false, started = false
    let bar = 0, cue = -Infinity
    const lost = () => { canvas.style.visibility = 'hidden'; detach?.() }
    canvas.addEventListener('webglcontextlost',lost)
    const observer = new IntersectionObserver(([entry])=>{
      visible = entry.isIntersecting
      if (!visible || started) return
      started = true
      const width = canvas.getBoundingClientRect().width * host.defaultView.devicePixelRatio
      openScene(canvas,scene,width < 140 ? 128 : width < 340 ? 400 : 640).then(p=>{
        if (closed) return p.close()
        player = p
        if (preview !== undefined) {
          p.draw(preview,song.bpm,-Infinity,{bass:.4,mid:.3,treble:.2})
          return
        }
        detach = listen((kind,pos,playing,hit,spectrum)=>{
          if (hit && scene.cues?.includes(hit.track)) cue = bar
          if (kind !== 'frame' || !playing) return
          if (pos < bar || pos-bar > .25) cue = -Infinity
          bar = pos
          if (visible && !host.hidden) p.draw(pos,song.bpm,cue,spectrum)
        })
      }).catch(error=>{ if (!closed) console.warn('[cover]',song.slug,error) })
    })
    observer.observe(canvas)
    return ()=>{
      closed = true
      detach?.()
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost',lost)
      player?.close()
    }
  },[song.slug,song.bpm,scene,preview])
  return <foreignObject aria-hidden="true" data-motion={song.slug} width="400" height="500">
    <canvas ref={ref} style={{display:'block',width:'100%',height:'100%'}}/>
  </foreignObject>
}
