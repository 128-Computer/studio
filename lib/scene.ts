// SPDX-License-Identifier: GPL-3.0-or-later
// A scene is portable data. No DOM, audio engine or browser globals on import.
export type Spectrum = {bass: number, mid: number, treble: number}

export type SceneFrame = {
  time: number, bar: number, beat: number, audio: Readonly<Spectrum> & {peak?: number, attack?: number},
  cue: number, strength: number
}
export type Paint = (g: ReturnType<typeof graphics>, frame: SceneFrame) => void
export type Motion = {
  fps?: number, decay?: number, cues?: string[], curve?: [number, number][], band?: keyof Spectrum,
  print?: {src: string}, plate?: {src: string}, fragment?: string, paint?: Paint
  prepare?: (gl: WebGL2RenderingContext) => void
}
type Layout = {
  width?: number, height?: number, panel?: boolean, assets?: Record<string,string>,
  draw: (g, props) => unknown
}

export function scene<T extends Layout>(options: T): T & {kind:'layout',size:{width:number,height:number}}
export function scene<T extends Motion>(options: T): T & {kind:'motion',fps:number}
export function scene(options: Layout | Motion) {
  if ('draw' in options) {
    if (typeof options.draw !== 'function' || 'paint' in options || 'fragment' in options) throw Error('Invalid scene layout')
    const {width = options.panel ? 640 : 400, height = options.panel ? 200 : 500} = options
    if (![width,height].every(x => Number.isFinite(x) && x > 0)) throw Error('Invalid scene dimensions')
    return {...options, kind:'layout' as const, size: {width, height}}
  }
  if (!!options.paint === !!options.fragment || (options.fragment && !options.print))
    throw Error('Supply paint or a fragment with a print')
  if (options.prepare !== undefined && (!options.fragment || typeof options.prepare !== 'function'))
    throw Error('Only a WebGL scene can prepare textures')
  if (options.decay !== undefined && !(options.decay > 0 && Number.isFinite(options.decay))) throw Error('Invalid cue decay')
  const fps = options.fps ?? 24
  if (!(fps > 0 && fps <= 60)) throw Error('Scene fps must be between 0 and 60')
  return {...options, kind:'motion' as const, fps}
}

// Local coordinates, regardless of device scale. Share the same drawing code
// across plugin displays, live cover overlays and the offline encoder.
export function graphics(ctx: CanvasRenderingContext2D, width: number, height: number) {
  return {
    ctx, width, height,
    line(x: number,y: number,toX: number,toY: number,color: string,weight = 1) {
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(toX,toY)
      ctx.strokeStyle = color; ctx.lineWidth = weight; ctx.stroke()
    },
    text(value: string,x: number,y: number,color = '#fff',font = '12px monospace') {
      ctx.fillStyle = color; ctx.font = font; ctx.fillText(value,x,y)
    },
    glow(x: number,y: number,radius: number,color: string,opacity = 1) {
      const light = ctx.createRadialGradient(x,y,0,x,y,radius)
      light.addColorStop(0,color); light.addColorStop(1,'transparent')
      ctx.save(); ctx.globalAlpha *= Math.max(0,Math.min(1,opacity))
      ctx.fillStyle = light; ctx.fillRect(x-radius,y-radius,2*radius,2*radius); ctx.restore()
    },
    needle(x: number,y: number,length: number,degrees: number,color: string,weight = 1) {
      const a = degrees*Math.PI/180
      this.line(x,y,x+length*Math.sin(a),y-length*Math.cos(a),color,weight)
    },
    waveform(samples: ArrayLike<number>,color: string,weight = 1) {
      ctx.beginPath()
      for (let i=0;i<samples.length;i++)
        ctx.lineTo(i*width/Math.max(1,samples.length-1),(1-samples[i])*height/2)
      ctx.strokeStyle = color; ctx.lineWidth = weight; ctx.stroke()
    },
  }
}
