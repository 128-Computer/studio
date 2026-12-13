'use client'
import {onFrame} from '../../lib/audio/frame'
import {useEffect, useRef} from 'react'
import * as engine from '../../lib/audio/engine'

// A hairline showing how far through the song the playhead is. Drag or
// click anywhere on it to move the playhead.
export default function SongProgress() {
  const root = useRef(null), fill = useRef(null)
  useEffect(() => {
    let offFrame: (() => void) | null = null
    const draw = () => {
      const {bars} = engine.getState()
      const t = bars ? Math.min(1, engine.position() / bars) : 0
      fill.current?.style.setProperty('--p', t)
    }
    const sync = () => {
      draw()
      const playing = engine.getState().playing
      if (playing && !offFrame) offFrame = onFrame(draw)
      else if (!playing && offFrame) { offFrame(); offFrame = null }
    }
    sync()
    const offSub = engine.subscribe(sync)
    return () => { offSub(); offFrame?.() }
  }, [])
  const at = e => {
    const r = root.current.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (engine.getState().bars || 0)
  }
  const down = e => {
    if (e.button !== 0) return
    e.preventDefault()
    root.current.setPointerCapture(e.pointerId)
    root.current.classList.add('dragging')
    engine.seek(at(e))
    const move = ev => engine.seek(at(ev))
    const up = () => { root.current?.classList.remove('dragging'); root.current?.removeEventListener('pointermove', move); root.current?.removeEventListener('pointerup', up) }
    root.current.addEventListener('pointermove', move)
    root.current.addEventListener('pointerup', up)
  }
  const key = e => {
    const {bars} = engine.getState(), pos = engine.position()
    if (e.key === 'ArrowRight') engine.seek(Math.floor(pos) + 1)
    else if (e.key === 'ArrowLeft') engine.seek(Math.max(0, Math.ceil(pos) - 1))
    else if (e.key === 'Home') engine.seek(0)
    else if (e.key === 'End') engine.seek(bars - 1)
    else return
    e.preventDefault()
  }
  return <div ref={root} className="songProgress" role="slider" tabIndex={0} aria-label="Song position" aria-valuemin={0}
    onPointerDown={down} onKeyDown={key} title="Drag to move through the song">
    <i ref={fill}/>
  </div>
}
