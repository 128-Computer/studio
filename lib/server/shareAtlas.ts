// SPDX-License-Identifier: AGPL-3.0-or-later
// Letter masks for the link preview cards (lib/shareCard.ts), drawn with sharp
// in the same fonts and fallbacks as the library's preview images.
import {deflateSync} from 'node:zlib'
import sharp from 'sharp'
import {DISPLAY, MONO} from '../brand.ts'
import type {PackedAtlas} from '../shareCard.ts'

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&!?\'’‘"“”-–—:;.,()[]/+#@×*%$€£=_~ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝŒ'
const esc = (ch: string) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'})[ch] ?? ch

async function glyph(ch: string, family: string, weight: number, size: number) {
  const W = Math.ceil(size * 1.6), H = Math.ceil(size * 1.6), pad = Math.ceil(size * .3), base = Math.ceil(size * 1.2)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><text x="${pad}" y="${base}" font-family='${family}' font-weight="${weight}" font-size="${size}" fill="#fff">${esc(ch)}</text></svg>`
  const {data, info} = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({resolveWithObject: true})
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * info.channels + 3] > 0) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
  }
  if (x1 < 0) return null
  const w = x1 - x0 + 1, h = y1 - y0 + 1, mask = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = data[((y + y0) * W + x + x0) * info.channels + 3]
  return {w, h, left: x0 - pad, top: y0 - base, mask}
}

export async function buildAtlas(): Promise<PackedAtlas> {
  const chunks: Uint8Array[] = []
  const font = async (family: string, weight: number, size: number, advance: (g: {left: number, w: number}) => number) => {
    const glyphs: PackedAtlas['fonts']['display']['glyphs'] = []
    for (const ch of UPPER) {
      const g = await glyph(ch, family, weight, size)
      if (!g) continue
      chunks.push(g.mask)
      glyphs.push([ch, g.w, g.h, g.left, g.top, Math.round(advance(g) * 100) / 100])
    }
    return {size, glyphs}
  }
  const display = await font(DISPLAY, 800, 200, g => Math.max(0, g.left) + g.w + 200 * .07)
  const mono = await font(MONO, 700, 26, () => 26 * .6)
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  chunks.reduce((at, c) => (all.set(c, at), at + c.length), 0)
  return {fonts: {display, mono}, data: deflateSync(all, {level: 9}).toString('base64')}
}
