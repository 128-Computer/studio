// SPDX-License-Identifier: AGPL-3.0-or-later
import {graphics} from '../../lib/scene'
import {useEffect, useRef, type CSSProperties} from 'react'

export {box as rect}
const box = (left, top, width, height): CSSProperties => ({position: 'absolute', left, top, width, height})

export function Panel({face, children}) {
  return <div data-panel={face.plugin.id} style={{...box(0, 0, 640, 200), color: 'white'}}>
    <face.kit.Img art={face.art} name="panel" w={640} h={200}/>
    {children}
  </div>
}

// Sample a stationary part of the panel or lift a cap from its original slot.
export function Detail({face, source, dest, style = {}}) {
  const [x, y, w, h] = source
  return <span aria-hidden style={{...box(dest[0], dest[1], w, h), pointerEvents: 'none',
    background: 'url("' + face.art?.layers.panel.url + '") -' + x + 'px -' + y + 'px / 640px 200px', ...style}}/>
}

export function Dial({face, name, max = undefined, x, y, size, color = '#fff', angle = 0, radius = .45, len = .22, value = undefined, cover = true}) {
  const {Knob} = face.kit
  const c = size / 2
  return <Knob name={name} max={max} size={size} style={{left: x-c, top: y-c}}>
    {({t}) => <>
      {cover && <span style={{...box(0, 0, size, size), transform: 'rotate(' + angle + 'deg)',
        maskImage: 'radial-gradient(ellipse 6px ' + (size*len*.72+3) + 'px at 50% ' + (c-size*(radius-len/2)) + 'px, black 64%, transparent)'}}>
        <Detail face={face} source={[x-c,y-c,size,size]} dest={[0,0]}
          style={{transform: 'rotate(' + (-angle - (size>70 ? 10 : 52)) + 'deg)'}}/>
      </span>}
      <span style={{...box(0,0,size,size), transform: 'rotate(' + ((value ?? t)*270-135) + 'deg)'}}>
        <span style={{...box(c-1.5, c-size*radius, 3, size*len), borderRadius: 2, background: color,
          boxShadow: '0 0 2px #111, 0 0 5px ' + color}}/>
      </span>
    </>}
  </Knob>
}

export function Rail({face, name, x, y, length, vertical = false, cap, round = 5}) {
  const {Fader} = face.kit
  const [,,w,h] = cap
  return <Fader name={name} length={length} thickness={34} vertical={vertical}
    style={{left: x - (vertical ? 17 : 0), top: y - (vertical ? 0 : 17)}}>
    {({t}) => <Detail face={face} source={cap} dest={[(vertical ? 17 : t*length)-w/2,
      (vertical ? (1-t)*length : 17)-h/2]} style={{borderRadius: round, boxShadow: '1px 3px 5px #000b'}}/>}
  </Fader>
}


// Only paint the small animated layer.
export function Screen({face, rect, paint, style = {}}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [x,y,w,h] = rect
  useEffect(() => {
    const ctx = canvas.current.getContext('2d')
    ctx.setTransform(2,0,0,2,0,0)
    const g = graphics(ctx,w,h), meter = face.meter
    const tick = (_, time) => {
      ctx.save()
      try {
        ctx.clearRect(0,0,w,h)
        const bar = meter.position()
        paint(g,{time,bar,beat:bar*4,cue:0,strength:1,meter,audio:meter.audio})
      } finally { ctx.restore() }
    }
    tick(0,0)
    return face.frame(tick)
  }, [face.frame, face.meter, paint, w, h])
  return <canvas aria-hidden ref={canvas} width={w*2} height={h*2} style={{...box(x,y,w,h), pointerEvents: 'none', ...style}}/>
}

// An XY surface or breakpoint editor. All points in one drag share an undo step.
export function Surface({face, rect, names, change, label, relative = false}) {
  const origin = useRef(null)
  const [x,y,w,h] = rect
  const update = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const unit = v => Math.max(0, Math.min(1,v))
    const start = relative && origin.current
    const pairs = start
      ? change(unit(start.x + (e.clientX-start.clientX)/r.width), unit(start.y - (e.clientY-start.clientY)/r.height))
      : change(unit((e.clientX-r.left)/r.width),unit(1-(e.clientY-r.top)/r.height))
    for (const [key,value] of Object.entries(pairs)) if (!(key in face.patterned)) face.edit.set(key,value)
  }
  return <div role="group" aria-label={label} title={label} style={{...box(x,y,w,h), touchAction:'none', cursor:relative?'grab':'crosshair'}}
    onPointerDown={e => {
      if (e.button !== 0 || !e.isPrimary) return
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      if (relative) origin.current = {x:face.params[names[0]], y:face.params[names[1]], clientX:e.clientX, clientY:e.clientY}
      face.edit.begin()
      update(e)
    }}
    onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e) }}
    onLostPointerCapture={face.edit.end}>
    {names.map((name,i) => {
      const spec = face.specs.find(s => s.name === name)
      return <input key={name} type="range" aria-label={spec.label} disabled={name in face.patterned}
        min="0" max="1" step=".01" value={face.params[name]}
        style={{...box(i*w/names.length,0,w/names.length,h), opacity:0, pointerEvents:'none', margin:0}}
        onChange={e => {
          const pairs = change(i/(names.length-1), Number(e.target.value))
          if ('mode' in pairs && !('mode' in face.patterned)) face.set('mode',pairs.mode)
          face.set(name,Number(e.target.value))
        }}/>
    })}
  </div>
}

export function Readout({face, name, x, y, width, text, color = '#ffd48c'}) {
  const {Knob} = face.kit
  return <Knob name={name} size={20} style={{...box(x,y,width,20), borderRadius:3, background:'#070706bd', color,
    textAlign:'center', font:'bold 11px/20px ui-monospace,monospace'}}>
    {({value}) => text(value)}
  </Knob>
}
