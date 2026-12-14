// SPDX-License-Identifier: AGPL-3.0-or-later
// Link previews for songs opened from GitHub (/gist/…, /gh/…). A static page
// can't know the song, so a server function reads its header comments, never
// running the code, and puts them in the page's preview tags. Workers can't run
// sharp, so the card is drawn here in plain JavaScript from letter masks made
// at release time (lib/server/shareAtlas.ts), in the layout of SongPreview.

import type {GitHubSource} from './githubSource.ts'

export type Meta = {title: string, genre: string, bpm: number, key: string, bars: number, by: string}
export type Glyph = {w: number, h: number, left: number, top: number, advance: number, data: Uint8Array}
export type Font = {size: number, glyphs: Record<string, Glyph>}
export type Atlas = {display: Font, mono: Font}
export type Pair = {ground: string, ink: string}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

export function readMeta(code: string, fallbackTitle: string, by = ''): Meta {
  const tags: Record<string, string> = {}
  for (const line of code.slice(0, 20_000).split('\n')) {
    const m = line.match(/^\/\/\s*@(\w+)\s+(.*)$/)
    if (m) { tags[m[1]] ??= m[2].trim(); continue }
    if (line.trim() && !line.startsWith('//')) break
  }
  const num = (s = '', max = 1000) => { const n = Number(s); return Number.isFinite(n) && n > 0 && n <= max ? n : 0 }
  const bpm = num(tags.bpm) || num(code.match(/setcpm\(\s*([\d.]+)\s*\/\s*4\s*\)/)?.[1])
  return {title: clip(tags.title || fallbackTitle, 80), genre: clip(tags.genre || '', 30), bpm: Math.round(bpm), key: clip(tags.key || '', 20),
    bars: Math.floor(num(tags.bars, 10_000)), by: clip(tags.by || by, 30)}
}

const time = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
export function describeSong(m: Meta) {
  const facts = [m.genre, m.key, m.bpm && m.bpm + ' BPM', m.bars && m.bpm && time(m.bars * 240 / m.bpm)].filter(Boolean).join(' · ')
  return `${facts ? facts + '. ' : ''}${m.by ? 'By ' + m.by + '. ' : ''}A song written in code. Open it in 128.computer to play, mix and remix it with your AI.`
}

// ─── Drawing ───────────────────────────────────────────────

type RGB = [number, number, number]
const rgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB
const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v

class Canvas {
  w: number
  h: number
  px: Uint8Array
  constructor(w: number, h: number, fill: RGB) {
    this.w = w
    this.h = h
    this.px = new Uint8Array(w * h * 3)
    for (let i = 0; i < this.px.length; i += 3) this.px.set(fill, i)
  }
  blend(x: number, y: number, a: number, c: RGB) {
    if (a <= 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const i = (y * this.w + x) * 3, p = this.px
    if (a >= 1) { p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; return }
    p[i] += (c[0] - p[i]) * a; p[i + 1] += (c[1] - p[i + 1]) * a; p[i + 2] += (c[2] - p[i + 2]) * a
  }
  // Antialiased by coverage of each pixel's area.
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1) {
    for (let py = Math.floor(y); py < Math.ceil(y + h); py++) {
      const cy = clamp01(Math.min(py + 1, y + h) - Math.max(py, y))
      for (let px = Math.floor(x); px < Math.ceil(x + w); px++) this.blend(px, py, a * cy * clamp01(Math.min(px + 1, x + w) - Math.max(px, x)), c)
    }
  }
  strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGB) {
    this.rect(x - t / 2, y - t / 2, w + t, t, c); this.rect(x - t / 2, y + h - t / 2, w + t, t, c)
    this.rect(x - t / 2, y + t / 2, t, h - t, c); this.rect(x + w - t / 2, y + t / 2, t, h - t, c)
  }
  triangle(pts: [number, number][], c: RGB) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
    const side = (ax: number, ay: number, bx: number, by: number, x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    for (let y = Math.floor(Math.min(...ys)); y < Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x < Math.ceil(Math.max(...xs)); x++) {
      let n = 0
      for (const [sx, sy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
        const s = [0, 1, 2].map(i => side(...pts[i], ...pts[(i + 1) % 3], x + sx, y + sy))
        if (s.every(v => v >= 0) || s.every(v => v <= 0)) n++
      }
      this.blend(x, y, n / 4, c)
    }
  }
  sample(x: number, y: number): RGB {
    const cx = Math.min(this.w - 1, Math.max(0, x)), cy = Math.min(this.h - 1, Math.max(0, y))
    const x0 = Math.floor(cx), y0 = Math.floor(cy), x1 = Math.min(this.w - 1, x0 + 1), y1 = Math.min(this.h - 1, y0 + 1), fx = cx - x0, fy = cy - y0
    const at = (xx: number, yy: number, k: number) => this.px[(yy * this.w + xx) * 3 + k]
    return [0, 1, 2].map(k => (at(x0, y0, k) * (1 - fx) + at(x1, y0, k) * fx) * (1 - fy) + (at(x0, y1, k) * (1 - fx) + at(x1, y1, k) * fx) * fy) as RGB
  }
  // Draw src (or a flat colour) at (tx, ty), turned deg about (cx, cy) like SVG rotate().
  place(src: Canvas | null, size: [number, number], tx: number, ty: number, deg: number, cx: number, cy: number, flat?: RGB, alpha = 1) {
    const a = deg * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a)
    const fwd = (x: number, y: number) => [tx + cx + (x - cx) * cos - (y - cy) * sin, ty + cy + (x - cx) * sin + (y - cy) * cos]
    const corners = [[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]].map(([x, y]) => fwd(x, y))
    const [x0, x1] = [Math.floor(Math.min(...corners.map(c => c[0]))), Math.ceil(Math.max(...corners.map(c => c[0])))]
    const [y0, y1] = [Math.floor(Math.min(...corners.map(c => c[1]))), Math.ceil(Math.max(...corners.map(c => c[1])))]
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      let n = 0
      for (const [sx, sy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
        const dx = x + sx - tx - cx, dy = y + sy - ty - cy
        const lx = cx + dx * cos + dy * sin, ly = cy - dx * sin + dy * cos
        if (lx >= 0 && ly >= 0 && lx < size[0] && ly < size[1]) n++
      }
      if (!n) continue
      const dx = x + .5 - tx - cx, dy = y + .5 - ty - cy
      this.blend(x, y, alpha * n / 4, flat ?? src.sample(cx + dx * cos + dy * sin - .5, cy - dx * sin + dy * cos - .5))
    }
  }
}

// Letters come from masks drawn at font.size and are scaled with an area filter.
function letters(font: Font, text: string) {
  return [...text.toUpperCase()].map(ch => font.glyphs[ch] ? ch : font.glyphs[ch.normalize('NFD')[0]] ? ch.normalize('NFD')[0] : ch === ' ' ? ' ' : '').filter(Boolean)
}
export function measure(font: Font, text: string, size: number, spacing = 0) {
  const s = size / font.size
  return letters(font, text).reduce((w, ch) => w + (ch === ' ' ? font.size * .3 : font.glyphs[ch].advance) * s + spacing, 0) - (text ? spacing : 0)
}
function drawText(c: Canvas, font: Font, text: string, x: number, base: number, size: number, color: RGB, {anchor = 'start', spacing = 0} = {}) {
  const s = size / font.size
  let pen = anchor === 'end' ? x - measure(font, text, size, spacing) : x
  for (const ch of letters(font, text)) {
    if (ch === ' ') { pen += font.size * .3 * s + spacing; continue }
    const g = font.glyphs[ch]
    const gx = pen + g.left * s, gy = base + g.top * s
    for (let py = Math.floor(gy); py < Math.ceil(gy + g.h * s); py++) {
      const sy0 = (py - gy) / s, sy1 = (py + 1 - gy) / s
      for (let px = Math.floor(gx); px < Math.ceil(gx + g.w * s); px++) {
        const sx0 = (px - gx) / s, sx1 = (px + 1 - gx) / s
        let sum = 0, area = 0
        for (let yy = Math.floor(sy0); yy < Math.ceil(sy1); yy++) {
          const wy = Math.min(yy + 1, sy1) - Math.max(yy, sy0)
          if (yy < 0 || yy >= g.h || wy <= 0) { area += Math.max(0, wy) * (sx1 - sx0); continue }
          for (let xx = Math.floor(sx0); xx < Math.ceil(sx1); xx++) {
            const w = wy * (Math.min(xx + 1, sx1) - Math.max(xx, sx0))
            if (w <= 0) continue
            area += w
            if (xx >= 0 && xx < g.w) sum += g.data[yy * g.w + xx] * w
          }
        }
        if (area) c.blend(px, py, sum / area / 255, color)
      }
    }
    pen += g.advance * s + spacing
  }
}

// Words in up to `lines` rows, the split that keeps the longest row shortest.
export function rows(font: Font, title: string, lines = 3) {
  const words = title.toUpperCase().split(/\s+/).filter(Boolean)
  if (!words.length) return ['UNTITLED']
  let best = [words.join(' ')], bestW = measure(font, best[0], font.size)
  const split = (from: number, left: number): string[][] => left === 1 || from === words.length - 1 ? [[words.slice(from).join(' ')]]
    : [[words.slice(from).join(' ')], ...Array.from({length: words.length - from - 1}, (_, i) => i + from + 1)
      .flatMap(cut => split(cut, left - 1).map(rest => [words.slice(from, cut).join(' '), ...rest]))]
  for (const option of split(0, Math.min(lines, words.length))) {
    const w = Math.max(...option.map(r => measure(font, r, font.size)))
    if (w < bestW * .97 || (option.length < best.length && w <= bestW)) { best = option; bestW = w }
  }
  return best
}

function disc(c: Canvas, cx: number, cy: number, label: RGB) {
  const stops: [number, RGB][] = [[0, rgb('#080809')], [.3, rgb('#323235')], [.59, rgb('#09090a')], [.88, rgb('#28282a')], [1, rgb('#101011')]]
  const shade = (t: number): RGB => {
    let i = 0
    while (i < stops.length - 2 && t > stops[i + 1][0]) i++
    const [t0, a] = stops[i], [t1, b] = stops[i + 1], f = clamp01((t - t0) / (t1 - t0))
    return a.map((v, k) => v + (b[k] - v) * f) as RGB
  }
  const R = 247, white: RGB = [255, 255, 255]
  for (let y = cy - R - 3; y < cy + R + 3; y++) for (let x = cx - R - 3; x < cx + R + 3; x++) {
    const d = Math.hypot(x + .5 - cx, y + .5 - cy)
    if (d > R + 3) continue
    const u = (x + .5 - cx + R) / (2 * R), v = (y + .5 - cy + R) / (2 * R)
    c.blend(x, y, clamp01(R + .5 - d), shade((u + v * .36) / (1 + .36 * .36)))
    const i = Math.round((244 - d) / 3)
    if (i >= 0 && i < 49) { const ten = i % 10 === 0; c.blend(x, y, (ten ? .23 : .09) * clamp01((ten ? .9 : .5) + .5 - Math.abs(d - (244 - i * 3))), white) }
    c.blend(x, y, clamp01(2.5 + .5 - Math.abs(d - R)), rgb('#080808'))
    c.blend(x, y, clamp01(83 + .5 - d), label)
    c.blend(x, y, .35 * clamp01(1 - Math.abs(d - 75)), [0, 0, 0])
  }
}

export function drawCard(m: Meta, atlas: Atlas, pair: Pair, steps = '1000100010001000') {
  const ground = rgb(pair.ground), ink = rgb(pair.ink)
  const c = new Canvas(1200, 630, ink)
  disc(c, 994, 300, pair.ground === '#0c0c0d' ? ink : ground)

  const jacket = new Canvas(400, 500, ground)
  drawText(jacket, atlas.mono, '128.COMPUTER', 20, 32, 11, ink)
  if (m.bpm) drawText(jacket, atlas.mono, m.bpm + ' BPM', 380, 32, 11, ink, {anchor: 'end'})
  const jRows = rows(atlas.display, m.title)
  const jSize = Math.min(85, 360 / Math.max(...jRows.map(r => measure(atlas.display, r, 1))))
  jRows.forEach((r, i) => drawText(jacket, atlas.display, r, 20, 423 - (jRows.length - 1 - i) * jSize * .9, jSize, ink, {spacing: -.025 * jSize}))
  if (m.bars) drawText(jacket, atlas.mono, m.bars + ' BARS', 20, 470, 11, ink)
  c.place(null, [400, 500], 628, 77, -6, 200, 250, [0, 0, 0], .22)
  c.place(jacket, [400, 500], 620, 65, -6, 200, 250)

  drawText(c, atlas.mono, '128.COMPUTER', 58, 79, 26, ground, {spacing: 1})
  for (let i = 0; i < 16; i++) {
    if (steps[i] === '1') c.rect(318 + i * 15 - 1, 62, 12, 16, ground)
    else c.strokeRect(318 + i * 15, 63, 10, 14, 2, ground)
  }
  c.rect(58, 103.5, 496, 3, ground)
  c.rect(58, 508.5, 496, 3, ground)

  const tRows = rows(atlas.display, m.title)
  const wide = Math.max(...tRows.map(r => measure(atlas.display, r, 1, -.025)))
  const size = Math.min(185, 500 / wide, 250 / (1 + .88 * (tRows.length - 1)))
  const cap = -(atlas.display.glyphs.H?.top ?? -atlas.display.size * .72) / atlas.display.size
  const top = (m.by ? 280 : 304) - (size * cap + (tRows.length - 1) * size * .88) / 2 + size * cap
  tRows.forEach((r, i) => drawText(c, atlas.display, r, 58, top + i * size * .88, size, ground, {spacing: -.025 * size}))

  if (m.by) drawText(c, atlas.mono, m.by, 58, 459, 22, ground)
  c.triangle([[58, 539], [58, 565], [80, 552]], ground)
  const genre = m.genre?.toUpperCase() || 'WRITTEN IN CODE'
  drawText(c, atlas.mono, genre, 99, 560, Math.min(22, 360 / genre.length), ground)
  if (m.bpm) drawText(c, atlas.mono, m.bpm + ' BPM', 432, 560, 22, ground, {anchor: 'end'})
  if (m.bpm && m.bars) drawText(c, atlas.mono, time(m.bars * 240 / m.bpm), 554, 560, 22, ground, {anchor: 'end'})
  return c
}

// ─── PNG ───────────────────────────────────────────────────

const CRC = Array.from({length: 256}, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (bytes: Uint8Array) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
async function deflate(bytes: Uint8Array) {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
}
export async function inflate(bytes: Uint8Array) {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
}
export async function encodePng(c: Canvas) {
  const row = c.w * 3 + 1, raw = new Uint8Array(row * c.h)
  for (let y = 0; y < c.h; y++) raw.set(c.px.subarray(y * c.w * 3, (y + 1) * c.w * 3), y * row + 1)
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer)
    view.setUint32(0, data.length)
    out.set([...type].map(ch => ch.charCodeAt(0)), 4)
    out.set(data, 8)
    view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
    return out
  }
  const head = new Uint8Array(13), hv = new DataView(head.buffer)
  hv.setUint32(0, c.w); hv.setUint32(4, c.h); head.set([8, 2, 0, 0, 0], 8)
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array())]
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  parts.reduce((at, p) => (png.set(p, at), at + p.length), 0)
  return png
}

// ─── Atlas packing ─────────────────────────────────────────
// Glyph boxes as JSON plus one deflated byte string of every mask, base64.

export type PackedAtlas = {fonts: Record<keyof Atlas, {size: number, glyphs: [string, number, number, number, number, number][]}>, data: string}
export async function unpackAtlas(p: PackedAtlas): Promise<Atlas> {
  const bytes = await inflate(Uint8Array.from(atob(p.data), ch => ch.charCodeAt(0)))
  let at = 0
  const font = (f: PackedAtlas['fonts']['display']): Font => ({size: f.size, glyphs: Object.fromEntries(f.glyphs.map(([ch, w, h, left, top, advance]) => {
    const data = bytes.subarray(at, at + w * h); at += w * h
    return [ch, {w, h, left, top, advance, data}]
  }))})
  return {display: font(p.fonts.display), mono: font(p.fonts.mono)}
}

// ─── Handlers ──────────────────────────────────────────────

const esc = (s: string) => s.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)
const PREVIEW = /<title>[^<]*<\/title>|<meta (?:name|property)="(?:description|og:(?:title|description|url|image(?::\w+)?|type)|twitter:(?:title|description|image(?::\w+)?))" content="[^"]*"\/?>|<link rel="canonical" href="[^"]*"\/?>/g

export function withPreview(shell: string, {title, description, url, image}: {title: string, description: string, url: string, image: string}) {
  const tags = [`<title>${esc(title)} · 128.computer</title>`, `<meta name="description" content="${esc(description)}"/>`, `<meta name="robots" content="noindex"/>`,
    `<meta property="og:title" content="${esc(title)}"/>`, `<meta property="og:description" content="${esc(description)}"/>`,
    `<meta property="og:url" content="${esc(url)}"/>`, `<meta property="og:type" content="music.song"/>`,
    `<meta property="og:image" content="${esc(image)}"/>`, `<meta property="og:image:width" content="1200"/>`, `<meta property="og:image:height" content="630"/>`,
    `<meta property="og:image:alt" content="${esc(title)}, a song on 128.computer"/>`,
    `<meta name="twitter:title" content="${esc(title)}"/>`, `<meta name="twitter:description" content="${esc(description)}"/>`, `<meta name="twitter:image" content="${esc(image)}"/>`]
  return shell.replace(PREVIEW, '').replace('</head>', tags.join('') + '</head>')
}

export type ShareDeps = {
  shell: string, listener?: string, library?: Record<string, Meta>, atlas: () => Promise<Atlas>, pairFor: (seed: string) => Pair,
  parse: (pathname: string) => GitHubSource | null, fetcher?: typeof fetch,
}
const HEADERS = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "base-uri 'self'; object-src 'none'; frame-ancestors 'self' https://128.computer https://www.128.computer",
}
const HEAD_LIMIT = 64_000
const GIST_API_LIMIT = 250_000

async function readBoundedText(res: Response, maxBytes: number, strict = false): Promise<string> {
  if (strict && Number(res.headers.get('content-length')) > maxBytes) throw new Error('Reply too large')
  if (!res.body) {
    const text = await res.text()
    if (strict && text.length > maxBytes) throw new Error('Reply too large')
    return text.slice(0, maxBytes)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let size = 0, out = ''
  while (true) {
    const {value, done} = await reader.read()
    if (done) return out + decoder.decode()
    if (size + value.byteLength > maxBytes) {
      if (!strict) out += decoder.decode(value.subarray(0, maxBytes - size))
      await reader.cancel().catch(() => {})
      if (strict) throw new Error('Reply too large')
      return out
    }
    size += value.byteLength
    out += decoder.decode(value, {stream: true})
  }
}

async function fetchSong(src: GitHubSource, fetcher: typeof fetch) {
  const headers = {'user-agent': '128.computer link preview'}
  const timeout = () => AbortSignal.timeout(5000)
  if (src.kind === 'repo') {
    const res = await fetcher(`https://raw.githubusercontent.com/${src.owner}/${src.repo}/${src.ref}/${src.path.split('/').map(encodeURIComponent).join('/')}`, {headers, signal: timeout()})
    if (!res.ok) throw new Error('GitHub answered ' + res.status)
    const code = await readBoundedText(res, HEAD_LIMIT)
    const parts = src.path.split('/')
    return readMeta(code, (parts.at(-1) === 'song.js' && parts.length > 1 ? parts.at(-2) : parts.at(-1).replace(/\.(js|strudel)$/, '')).replace(/[-_]+/g, ' '), src.owner)
  }
  // The API limits callers by address, and workers share theirs. The gist page's
  // redirect names the owner, and the raw host serves the file without that limit.
  const named = await fetcher(`https://gist.github.com/${src.id}`, {headers, redirect: 'manual', signal: timeout()}).catch(() => null)
  const owner = /^https:\/\/gist\.github\.com\/([\w-]{1,39})\/[0-9a-f]+\/?$/i.exec(named?.headers.get('location') ?? '')?.[1]
  if (owner) {
    const raw = await fetcher(`https://gist.githubusercontent.com/${owner}/${src.id}/raw${src.file ? '/' + encodeURIComponent(src.file) : ''}`, {headers, signal: timeout()})
    if (raw.ok) return readMeta(await readBoundedText(raw, HEAD_LIMIT), (src.file ?? 'untitled').replace(/\.(js|strudel)$/, '').replace(/[-_]+/g, ' '), owner)
  }
  const res = await fetcher(`https://api.github.com/gists/${src.id}`, {headers: {...headers, accept: 'application/vnd.github+json'}, signal: timeout()})
  if (!res.ok) throw new Error('GitHub answered ' + res.status)
  const gist = JSON.parse(await readBoundedText(res, GIST_API_LIMIT, true)) as {owner?: {login?: string}, files?: Record<string, {filename: string, content?: string}>}
  const files = Object.values(gist.files ?? {})
  const file = src.file ? files.find(f => f.filename === src.file) : files.find(f => /\.(js|strudel)$/.test(f.filename)) ?? files[0]
  if (typeof file?.content !== 'string') throw new Error('No song in that gist')
  return readMeta(file.content.slice(0, HEAD_LIMIT), file.filename.replace(/\.(js|strudel)$/, '').replace(/[-_]+/g, ' '), gist.owner?.login ?? '')
}

// Repeat unfurls of one link read GitHub once an hour, where the runtime has a cache.
async function cachedSong(src: GitHubSource, key: string, fetcher: typeof fetch) {
  const cache = (globalThis as {caches?: {default?: Cache}}).caches?.default
  const id = 'https://128.computer/__share-meta' + key
  const hit = await cache?.match(id).catch(() => null)
  if (hit) return await hit.json() as Meta
  const meta = await fetchSong(src, fetcher)
  await cache?.put(id, new Response(JSON.stringify(meta), {headers: {'content-type': 'application/json', 'cache-control': 'public, max-age=3600'}})).catch(() => {})
  return meta
}

export function shareHandlers(deps: ShareDeps) {
  const fetcher = deps.fetcher ?? fetch
  const page = async (request: Request) => {
    const url = new URL(request.url)
    const src = deps.parse(url.pathname)
    const html = (body: string) => new Response(body, {headers: {...HEADERS, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=60, must-revalidate'}})
    const shell = url.pathname.startsWith('/p/') ? deps.listener ?? deps.shell : deps.shell
    // The framed player fetches the song itself. It never needs link previews.
    if (url.hostname === 'play.128.computer') return html(shell)
    const slug = /^\/(?:p|r)\/([\w-]+)\/?$/.exec(url.pathname)?.[1]
    if (slug && deps.library && Object.hasOwn(deps.library, slug)) {
      const meta = deps.library[slug]
      return html(withPreview(shell, {title: meta.title, description: describeSong(meta), url: url.origin + url.pathname,
        image: url.origin + '/og/' + slug + '.png'}))
    }
    if (!src) return html(shell)
    try {
      const meta = await cachedSong(src, url.pathname, fetcher)
      return html(withPreview(shell, {title: meta.title, description: describeSong(meta), url: url.origin + url.pathname,
        image: url.origin + '/share-card' + url.pathname + '.png'}))
    } catch { return html(shell) }
  }
  const card = async (request: Request) => {
    const url = new URL(request.url)
    const path = url.pathname.replace(/^\/share-card/, '').replace(/\.png$/, '')
    const src = deps.parse(path)
    const fallback = () => Response.redirect(url.origin + '/opengraph-image.png', 302)
    if (!src) return fallback()
    try {
      const meta = await cachedSong(src, path, fetcher)
      const png = await encodePng(drawCard(meta, await deps.atlas(), deps.pairFor(path)))
      return new Response(png as BodyInit, {headers: {'content-type': 'image/png', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff'}})
    } catch { return fallback() }
  }
  return {page, card}
}
