// SPDX-License-Identifier: AGPL-3.0-or-later
import {graphics, type Motion, type SceneFrame} from '../../lib/scene.ts'
import {exposure} from '../motion/exposure.ts'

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
uniform vec3 bands;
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
  const bands = gl.getUniformLocation(program,'bands')
  return (t: number, bar: number, level: number, cue: number, audio: number, signal: SceneFrame['audio']) => {
    gl.uniform1f(time,t)
    gl.uniform1f(position,bar)
    gl.uniform1f(amount,level)
    gl.uniform1f(note,cue)
    gl.uniform1f(energy,audio)
    if (bands) gl.uniform3f(bands,signal.bass,signal.mid,signal.treble)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
}

async function load(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

// Shared clock for playback and export. A scene owns no animation loop.
// bar is absolute, including for a clip that starts between two downbeats.
export async function openScene(canvas: HTMLCanvasElement, shot: Motion, width: number) {
  canvas.width = width
  canvas.height = width*5/4
  let gl: WebGL2RenderingContext | null = null
  let render: (frame: SceneFrame) => void
  const close = () => { gl?.getExtension('WEBGL_lose_context')?.loseContext(); gl = null }
  if (shot.paint) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('Canvas 2D unavailable')
    const g = graphics(ctx,400,500)
    render = frame => {
      ctx.save()
      try {
        ctx.scale(width/400,width/400)
        ctx.clearRect(0,0,400,500)
        shot.paint(g,frame)
      } finally { ctx.restore() }
    }
  } else {
    const images = await Promise.all([shot.print,shot.plate].filter(Boolean).map(s=>load(s.src)))
    gl = canvas.getContext('webgl2',{preserveDrawingBuffer:true, antialias:false, powerPreference:'low-power', depth:false})
    if (!gl) throw Error('WebGL 2 unavailable')
    try {
      const draw = renderer(gl,images,shot.fragment)
      shot.prepare?.(gl)
      render = f => draw(f.time,f.bar,f.strength,f.cue,shot.band ? f.audio[shot.band] : 0,f.audio)
    } catch (error) { close(); throw error }
  }
  let last = -1
  const fps = shot.fps ?? 24
  return {canvas,close,lost:()=>!!gl?.isContextLost(),draw(bar:number,bpm:number,cue:number,audio:SceneFrame['audio']) {
    const seconds = 240/(bpm || 120)
    const frame = Math.floor(bar*seconds*fps)
    if (frame === last) return
    const age = Math.max(0,bar-cue)*seconds
    render({time:frame/fps,bar,beat:bar*4,strength:exposure(shot.curve ?? [],bar+1),
      cue:shot.decay ? Math.exp(-age/shot.decay) : (1-Math.exp(-age*5))*Math.exp(-age*.86),audio})
    if (last < 0) canvas.setAttribute?.('data-painted',shot.paint ? '2d' : 'webgl2')
    last = frame
  }}
}
export type Player = Awaited<ReturnType<typeof openScene>>
