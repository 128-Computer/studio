// SPDX-License-Identifier: AGPL-3.0-or-later
import {PerformanceScore, playingLine} from './score'

type AudioFrame = {pos: number, bpm: number, playing: boolean}
type Program = {p: WebGLProgram, u: Record<string, WebGLUniformLocation>}
const mono = 'ui-monospace, "SF Mono", Menlo, monospace'
const cell = 48, rows = 16, stride = 4, maxColumns = 88

// The only font rasterization is a small, reusable alphabet. No source line
// or screen-sized image passes through a 2D canvas.
function glyphCache(gl: WebGL2RenderingContext) {
  const sheet = document.createElement('canvas')
  sheet.width = cell * rows
  sheet.height = cell * 1.5 * rows
  const g = sheet.getContext('2d')
  g.font = '500 60px ' + mono
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = 'white'
  const letters = new Map<string, number>()
  const texture = gl.createTexture()
  let changed = false
  function index(char: string) {
    if (letters.has(char)) return letters.get(char)
    const i = letters.size
    if (i >= rows * rows) return letters.get('�')
    letters.set(char, i)
    g.fillText(char, (i % rows + .5) * cell, (Math.floor(i / rows) + .5) * cell * 1.5, cell - 4)
    changed = true
    return i
  }
  index('�')
  for (let n = 33; n < 127; n++) index(String.fromCharCode(n))
  function bind() {
    gl.bindTexture(gl.TEXTURE_2D, texture)
    if (!changed) return
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sheet)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
    changed = false
  }
  return {index, bind, dispose: () => gl.deleteTexture(texture)}
}

export class LiveCode {
  readonly score = new PerformanceScore()
  enabled = false
  revision = 0
  readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private lastPos = 0
  private sourceTime = 0
  private previous = ''
  private lastUpdate = -Infinity
  private data = new Float32Array(stride * maxColumns)
  private gl: WebGL2RenderingContext
  private shader: Program
  private atlas: ReturnType<typeof glyphCache>
  private vao: WebGLVertexArrayObject
  private buffer: WebGLBuffer

  init(gl: WebGL2RenderingContext, shader: Program) {
    this.gl = gl
    this.shader = shader
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    this.buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, stride, gl.FLOAT, false, stride * 4, 0)
    gl.vertexAttribDivisor(0, 1)
    gl.bindVertexArray(null)
  }

  dispose() {
    this.atlas?.dispose()
    this.gl.deleteVertexArray(this.vao)
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteProgram(this.shader.p)
  }

  toggle(on: boolean) {
    this.enabled = on
    this.clear()
    if (!on) {
      this.score.load('', [])
      this.data.fill(0)
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer)
      this.gl.bufferData(this.gl.ARRAY_BUFFER, this.data.byteLength, this.gl.DYNAMIC_DRAW)
    }
  }

  clear() { this.score.clear(); this.revision++; this.previous = ''; this.lastUpdate = -Infinity }

  private phrase(f: AudioFrame | null, width: number) {
    if (!f || !this.score.source.parts.length) {
      const text = !window.opener ? 'Open Visuals from 128 Computer with V' : !f ? 'Connecting to 128 Computer…' : 'Open a song to see its code'
      return {text, ranges: []}
    }
    // Hold the sounding call during pause, including while resizing.
    const bar = 240000 / Math.max(1, f.bpm)
    if (!f.playing && Math.abs(f.pos - this.lastPos) > .1) this.score.clear()
    if (f.playing || !this.sourceTime) this.sourceTime = Date.now()
    this.lastPos = f.pos
    const time = this.sourceTime
    const [part] = this.score.select(time, Math.floor(f.pos * 4), 1, bar)
    const events = this.score.events.filter(h => h.track === part.id && h.at <= time)
    const recent = events.at(-1)
    const hits = events.filter(h => time - h.at < Math.min(Math.max(h.duration, 165), bar)).slice(-12)
    const columns = Math.min(maxColumns, Math.max(18, Math.floor(width / 11)))
    return playingLine(part, recent && time - recent.at < 2 * bar ? recent : undefined, hits, columns)
  }

  // A narrow two-channel texture carries coverage and sounding tokens only.
  // The scene chooses the surface, motion, lighting and occlusion every frame.
  draw(now: number, f: AudioFrame | null, width: number, height: number, resized: boolean) {
    if (!resized && f?.playing && now - this.lastUpdate < 30) return false
    this.lastUpdate = now
    const {gl, shader} = this
    const {text, ranges} = this.phrase(f, width)
    const key = JSON.stringify([width, height, text, ranges])
    if (!resized && key === this.previous) return false
    this.previous = key
    this.atlas ??= glyphCache(gl)
    const step = Math.min(width * .86 / Math.max(1, text.length), height * .32)
    const left = (width - step * text.length) * .5
    let col = 0, count = 0
    for (const char of text) {
      if (!/\s/.test(char)) {
        const i = count++ * stride
        this.data[i] = left + (col + .5) * step
        this.data[i + 1] = step
        this.data[i + 2] = this.atlas.index(char)
        this.data[i + 3] = +ranges.some(r => col >= r.start && col < r.end)
      }
      col += char.length
    }
    gl.useProgram(shader.p)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    if (count) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, count * stride)
    gl.activeTexture(gl.TEXTURE0)
    this.atlas.bind()
    gl.uniform1i(shader.u.alphabet, 0)
    gl.uniform2f(shader.u.R, width, height)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
    return true
  }
}
