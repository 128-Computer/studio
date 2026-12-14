// SPDX-License-Identifier: AGPL-3.0-or-later
import type {Song} from '../contracts'
import {display, mono, pairFor, drawMark} from '../brand'
import {createShow, SCENES} from '../stage/show'
import {motionFor} from '../../components/scenes/covers'
import {openScene, type Player} from '../../components/scenes/player'
import {analyser} from './signal'

export const sizes = {square: [1080, 1080], portrait: [1080, 1920], landscape: [1920, 1080]} as const
export type Shape = keyof typeof sizes
export type Design = {song: Song, shape: Shape, scene: string, art: HTMLImageElement | null, from: number}

export async function artwork(svg: SVGElement | null) {
  if (!svg) return null
  const copy = svg.cloneNode(true) as SVGElement
  copy.setAttribute('width', '960')
  copy.setAttribute('height', '1200')
  // SVGs used as images cannot resolve the artwork renderer's nested JPEG.
  for (const node of copy.querySelectorAll('image')) {
    const href = node.href.baseVal
    if (href.startsWith('data:')) continue
    const url = new URL(href, document.baseURI)
    if (url.origin !== location.origin) throw new Error('Cover images must be local.')
    const response = await fetch(url, {mode: 'same-origin'})
    if (!response.ok) throw new Error('Could not load the cover image.')
    const blob = await response.blob()
    const inline = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    node.setAttribute('href', inline)
  }
  const image = new Image()
  image.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], {type: 'image/svg+xml'}))
  try { await image.decode(); return image }
  finally { URL.revokeObjectURL(image.src) }
}

function record(size: number, color: string, text: string) {
  const disc = document.createElement('canvas')
  disc.width = disc.height = size
  const c = disc.getContext('2d')
  c.translate(size / 2, size / 2)
  const ring = (r: number, fill: string) => {
    c.fillStyle = fill
    c.beginPath()
    c.arc(0, 0, r, 0, 2 * Math.PI)
    c.fill()
  }
  ring(size * .499, '#060608')
  for (let i = 0; i < 92; i++) ring(size * (.494 - i * .00356), i % 22 < 2 ? '#09090c' : i % 2 ? '#17171a' : '#0d0d10')
  const glow = c.createConicGradient(.41, 0, 0)
  for (let i = 0; i <= 8; i++) glow.addColorStop(i / 8, i % 4 === 1 ? '#ffffff36' : '#ffffff00')
  c.fillStyle = glow
  c.globalCompositeOperation = 'source-atop'
  c.fillRect(-size / 2, -size / 2, size, size)
  ring(size * .167, color)
  c.fillStyle = text
  c.textAlign = 'center'
  c.font = display(size * .058)
  c.fillText('128', 0, -size * .063)
  drawMark(c, -size * .092, size * .072, size * .184, text)
  ring(size * .015, '#15151a')
  return disc
}

export function createFilm(canvas: HTMLCanvasElement, design: Design, buffer?: AudioBuffer, cues: number[] = []) {
  const {shape, scene, song, art, from} = design
  const [w, h] = sizes[shape], wide = w > h, tall = h > w
  const {ground, ink} = pairFor(song)
  const spectrum = buffer && analyser(buffer.getChannelData(0), buffer.getChannelData(1), buffer.sampleRate)
  const g = canvas.getContext('2d', {alpha: false})
  const stage = document.createElement('canvas')
  const cover = scene === 'cover'
  stage.width = Math.round(canvas.width * .75)
  stage.height = Math.round(canvas.height * .75)
  const show = cover ? null : createShow(stage, {offline: true})
  show?.scene(SCENES.findIndex(x => x.id === scene))
  // A decoded mix has no note metadata. Its spectrum still drives the same
  // scene. The static SVG remains the fallback without WebGL or a texture.
  let player: Player | undefined, closed = false, nextCue = 0
  const shot = cover ? motionFor(song) : null
  const ready = shot && openScene(document.createElement('canvas'),shot,640).then(p=>{
    if (closed) p.close()
    else player = p
  }).catch(error=>console.warn('[cover]',song.slug,error))
  const accent = ground === '#0c0c0d' ? ink : ground
  const disc = cover && record(820, accent, ground === accent ? ink : ground)
  const margin = wide ? 94 : 64, bottom = tall ? h - 236 : h - 72
  const top = tall ? 196 : 75
  const text = (label: string, x: number, y: number, max: number, font: string, color = '#fff', right = false) => {
    g.fillStyle = color
    g.font = font
    g.textAlign = right ? 'right' : 'left'
    g.fillText(label, x, y, max)
  }
  const sleeve = (x: number, y: number, height: number) => {
    const width = height * .8
    if (player && shot && shot.fragment) g.drawImage(player.canvas,x,y,width,height)
    else if (art) g.drawImage(art, x, y, width, height)
    else {
      g.fillStyle = ground
      g.fillRect(x, y, width, height)
      text('128.COMPUTER', x + 32, y + 62, width - 64, mono(27), ink)
      text(song.title.toUpperCase(), x + 32, y + height * .6, width - 64, display(height * .17), ink)
      drawMark(g, x + 32, y + height - 68, width - 64, ink)
    }
    if (player && shot && shot.paint) {
      g.shadowBlur = 0
      g.drawImage(player.canvas,x,y,width,height)
    }
  }
  return {
    ready,
    close() { closed = true; player?.close(); show?.stop() },
    draw(time: number, start = from) {
      const pos = start + time * song.bpm / 240
      const section = song.sections.findLast(s => s.bar <= pos)?.name ?? ''
      // The still is a layout proof. Exported frames always use decoded PCM.
      const audio = spectrum ? spectrum(time) : {
        spec: Uint8Array.from({length: 128}, (_, i) => 42 + 150 * Math.abs(Math.cos(i * .38) * Math.sin(.9 + i * .15))),
        wave: Uint8Array.from({length: 512}, (_, i) => 127 + 90 * Math.sin(i * .075)),
        low: .4, mid: .32, high: .24, energy: .17,
      }
      if (player) {
        while (nextCue && cues[nextCue-1] > pos) nextCue--
        while (nextCue < cues.length && cues[nextCue] <= pos) nextCue++
        if (player.lost()) {
          player.close()
          player = undefined
        } else player.draw(pos, song.bpm, cues[nextCue-1] ?? -Infinity,
          {bass:audio.low,mid:audio.mid,treble:audio.high,peak:audio.energy})
      }
      g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
      if (show) {
        show.drawFrame(time, {...audio, pos, bpm: song.bpm})
        g.drawImage(stage, 0, 0, w, h)
        const shade = g.createLinearGradient(0, 0, 0, h)
        shade.addColorStop(0, '#050506ba')
        shade.addColorStop(.4, '#05050600')
        shade.addColorStop(1, '#050506ed')
        g.fillStyle = shade
        g.fillRect(0, 0, w, h)
      } else {
        g.fillStyle = '#111114'
        g.fillRect(0, 0, w, h)
        const halo = g.createRadialGradient(w * .51, h * .44, 1, w * .51, h * .44, w * .72)
        halo.addColorStop(0, accent + '65')
        halo.addColorStop(1, accent + '00')
        g.fillStyle = halo
        g.fillRect(0, 0, w, h)
        const height = (tall ? 788 : wide ? 730 : 642) * (1 + .013 * audio.low)
        const x = wide ? margin : (w - height * 1.275) / 2
        const y = (tall ? 824 : wide ? 508 : 460) - height / 2
        g.save()
        g.translate(x + height * .78, y + height / 2)
        g.rotate(time * Math.PI * 10 / 9)
        g.drawImage(disc, -height / 2, -height / 2, height, height)
        g.restore()
        g.shadowColor = '#000b'
        g.shadowBlur = canvas.width * .027
        sleeve(x, y, height)
        g.shadowBlur = 0
      }
      const white = '#f7f6f3'
      drawMark(g, margin, top - 19, 174, white)
      text('128.COMPUTER', margin + 197, top, 290, mono(29, 700), white)
      text(Math.round(song.bpm) + ' BPM', w - margin, top, 225, mono(28), white, true)
      const x = cover && wide ? 1120 : margin
      const end = w - margin, width = end - x
      const labelY = cover && wide ? 568 : bottom - (tall ? 168 : 91)
      const title = song.title.toUpperCase()
      const lines = cover && wide && title.length > 9 ? title.split(/\s+(?=\S+$)/) : [title]
      const fontSize = cover && wide ? 121 : tall ? 95 : 68
      lines.forEach((line, i) => text(line, x, labelY - (lines.length - 1 - i) * fontSize, width, display(fontSize), white))
      const baseline = cover && wide ? 646 : labelY + (tall ? 74 : 51)
      text(section.toUpperCase(), x, baseline, width * .71, mono(tall ? 35 : 28, 600), white)
      text('BAR ' + String(Math.floor(pos) + 1).padStart(2, '0'), end, baseline, width * .26, mono(tall ? 34 : 27), white, true)
      for (let i = 0; i < 64; i++) {
        const a = audio.spec[i * 2] / 255
        const v = 4 + (tall ? 118 : wide ? 109 : 58) * a * a
        g.fillStyle = i >> 2 === Math.floor(pos * 16) % 16 ? '#d8ff1f' : white
        g.fillRect(margin + (end - margin) * i / 64, bottom + 44 - v, (end - margin) / 64 * .71, v)
      }
    },
  }
}
