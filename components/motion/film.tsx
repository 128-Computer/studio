'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useRef} from 'react'
import type {Song} from '../../lib/contracts'
import type {Reaction, useMotion} from './useMotion'
import type {Spectrum} from './spectrum'
import {exposure} from './exposure'

type Shot = {
  print: {src: string}
  plate?: {src: string}
  fps: number
  band?: keyof Spectrum
  cues: string[]
  // One-based bar and intensity pairs, in score order.
  curve: [number, number][]
  fragment: string
}
type Frame = {bar: number, last: number, cue: number, visible: boolean,
  draw?: (time: number, bar: number, strength: number, cue: number, audio: number) => void}

const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 v = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(v*2.-1.,0.,1.);
  uv = vec2(v.x, 1.-v.y);
}`

// Author in 640 × 800 print coordinates, even when rendering a thumbnail.
const header = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D art, layer;
uniform float t, bar, strength, cue, audio;
const vec2 size = vec2(640.,800.);
const float tau = 6.283185307;
vec3 photo(vec2 p) { return texture(art,p/size).rgb; }
float sat(float x) { return clamp(x,0.,1.); }
float band(float a, float b, float edge, float x) {
  return smoothstep(a-edge,a+edge,x)*(1.-smoothstep(b-edge,b+edge,x));
}
float spot(vec2 p, vec2 center, vec2 radius) {
  vec2 d=(p-center)/radius;
  return exp(-dot(d,d));
}
float hash(vec2 p) {
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 screen(vec3 base, vec3 light) { return base+(1.-base)*light; }
vec3 expose(vec2 p, vec3 base);
void main() { color=vec4(expose(uv*size,texture(art,uv).rgb),1.); }
`

function renderer(gl: WebGL2RenderingContext, images: HTMLImageElement[], fragment: string) {
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, header+fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program)?.map(s => gl.getShaderInfoLog(s))
    throw new Error([gl.getProgramInfoLog(program), ...logs ?? []].join(' '))
  }
  gl.useProgram(program)
  images.forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0+i)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(gl.getUniformLocation(program,i ? 'layer' : 'art'),i)
  })
  const [time,position,amount,note,energy] = ['t','bar','strength','cue','audio'].map(k => gl.getUniformLocation(program,k))
  return (t: number, bar: number, level: number, cue: number, audio: number) => {
    gl.uniform1f(time,t)
    gl.uniform1f(position,bar)
    gl.uniform1f(amount,level)
    gl.uniform1f(note,cue)
    gl.uniform1f(energy,audio)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
}

async function load(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

// Each mounted print has its own clock state. No RAF or audio tap per cover.
// Leave the original SVG underneath until the first successful exposure.
export function film(shot: Shot) {
  const frames = new WeakMap<SVGElement, Frame>()
  const react: Reaction = (parts,kind,pos,playing,hit,spectrum) => {
    for (const node of parts.film) {
      const f = frames.get(node)
      if (!f) continue
      if (hit && shot.cues.includes(hit.track)) f.cue = f.bar
      if (kind !== 'frame' || !playing) continue
      if (pos < f.bar || pos-f.bar > .25) f.cue = -Infinity
      f.bar = pos
      if (!f.visible || !f.draw || document.hidden) continue
      const seconds = 240 / (Number(node.dataset.bpm) || 120)
      const frame = Math.floor(pos*seconds*shot.fps)
      if (f.last === frame) continue
      const age = Math.max(0, pos-f.cue) * seconds
      const pulse = (1-Math.exp(-age*5))*Math.exp(-age*.86)
      const audio = shot.band && spectrum ? spectrum[shot.band] : 0
      f.draw(frame / shot.fps, pos, exposure(shot.curve, pos+1), pulse, audio)
      f.last = frame
    }
  }

  function Scene({song, reg}: {song: Song, reg: ReturnType<typeof useMotion>['reg']}) {
    const ref = useRef<HTMLCanvasElement>(null)
    useEffect(() => {
      const canvas = ref.current
      const node = canvas.closest('foreignObject')!
      let closed = false, gl: WebGL2RenderingContext | null = null
      const f: Frame = {last: -1, bar: 0, cue: -Infinity, visible: false}
      frames.set(node,f)
      const lost = () => { canvas.style.visibility = 'hidden'; f.draw = undefined }
      canvas.addEventListener('webglcontextlost',lost)
      async function prepare() {
        const sources = shot.plate ? [shot.print,shot.plate] : [shot.print]
        const images = await Promise.all(sources.map(s => load(s.src)))
        if (closed) return
        const width = canvas.getBoundingClientRect().width * devicePixelRatio
        canvas.width = width < 140 ? 128 : width < 340 ? 400 : 640
        canvas.height = canvas.width * 5/4
        gl = canvas.getContext('webgl2',{preserveDrawingBuffer:true, antialias:false, powerPreference:'low-power', depth:false})
        if (gl) f.draw = renderer(gl,images,shot.fragment)
      }
      let started = false
      const observer = new IntersectionObserver(([entry]) => {
        f.visible = entry.isIntersecting
        if (f.visible && !started) {
          started = true
          prepare().catch(error => { if (!closed) console.warn('[cover]',song.slug,error) })
        }
      })
      observer.observe(canvas)
      return () => {
        closed = true
        observer.disconnect()
        frames.delete(node)
        canvas.removeEventListener('webglcontextlost',lost)
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    },[song.slug])
    return <foreignObject ref={reg('film')} data-motion={song.slug} data-bpm={song.bpm} width="400" height="500">
      <canvas ref={ref} style={{display:'block',width:'100%',height:'100%'}}/>
    </foreignObject>
  }
  return {Scene,react}
}
