// SPDX-License-Identifier: AGPL-3.0-or-later
// Right-sized WebP copies of the site's raster images. Sources stay as they
// are; copies are written next to them and skipped while newer than the
// source. Run `pnpm images` after adding or changing one (--force redoes all).
import {mkdir, readdir, stat} from 'node:fs/promises'
import {join} from 'node:path'
import sharp from 'sharp'

const force = process.argv.includes('--force')
let made = 0, kept = 0, before = 0, after = 0

async function fresh(src: string, out: string) {
  if (force) return false
  const [a, b] = await Promise.all([stat(src), stat(out).catch(() => null)])
  return !!b && b.mtimeMs >= a.mtimeMs
}

async function webp(src: string, out: string, opts: {width?: number, height?: number, quality: number}) {
  if (await fresh(src, out)) { kept++; return }
  await sharp(src).resize(opts.width, opts.height, {fit: 'cover', withoutEnlargement: true}).webp({quality: opts.quality, effort: 6}).toFile(out)
  const [a, b] = await Promise.all([stat(src), stat(out)])
  before += a.size; after += b.size; made++
}

const list = async (dir: string, re: RegExp) => (await readdir(dir).catch(() => [])).filter(f => re.test(f)).sort()

// Plugin previews: 640w for the grid and phones, 1280w for wide and 2x screens.
for (const f of await list('public/plugin-faces', /^[a-z0-9-]+\.webp$/)) {
  const src = join('public/plugin-faces', f), id = f.slice(0, -5)
  const {width = 0} = await sharp(src).metadata()
  for (const w of [640, 1280]) if (width >= w && width > 640) await webp(src, `public/plugin-faces/${id}.${w}w.webp`, {width: w, quality: 80})
}

// Guide screenshots: a WebP at full size, and 800w when the shot is wider.
for (const f of await list('public/guide', /^[a-z0-9-]+\.png$/)) {
  const src = join('public/guide', f), name = f.slice(0, -4)
  const {width = 0} = await sharp(src).metadata()
  await webp(src, `public/guide/${name}.webp`, {quality: 82})
  if (width > 1000) await webp(src, `public/guide/${name}.800w.webp`, {width: 800, quality: 82})
}

// Cover prints: small for sidebar rows, medium for library cards.
const prints = 'covers/artwork/prints'
for (const [dir, width, height, quality] of [['thumb', 160, 200, 75], ['card', 480, 600, 78]] as const) {
  await mkdir(join(prints, dir), {recursive: true})
  for (const f of await list(prints, /^[a-z0-9-]+\.jpg$/)) await webp(join(prints, f), join(prints, dir, f.slice(0, -4) + '.webp'), {width, height, quality})
}

const kb = (n: number) => Math.round(n / 1024) + ' KB'
console.log(`${made} images written (${kb(before)} sources → ${kb(after)}), ${kept} already current`)
