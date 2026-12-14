// SPDX-License-Identifier: AGPL-3.0-or-later
// Development only: serves a plugin's own artwork from plugins/<id>/.
// Raster images and JSON only, never executable SVG or code.
import {foreignPack} from '../../../../lib/server/sameOrigin'
import {regularFile} from '../../../../lib/server/packFiles'
import {readFile} from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.join(process.cwd(), 'plugins')
const TYPES = {webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', avif: 'image/avif', json: 'application/json'}

export async function GET(req: Request, {params}) {
  if (foreignPack(req)) return new Response('Forbidden', {status: 403})
  const {id, file} = await params
  const parts = [id, ...file]
  const full = path.join(ROOT, ...parts)
  const ext = path.extname(full).slice(1).toLowerCase()
  if (!TYPES[ext] || !full.startsWith(ROOT + path.sep) || parts.some(p => p.startsWith('.') || p.startsWith('_')) || parts.at(-1) === 'plugin.json') return new Response('Not found', {status: 404})
  try {
    await regularFile(ROOT, parts)
    return new Response(await readFile(full), {headers: {'content-type': TYPES[ext], 'cache-control': 'no-cache'}})
  } catch { return new Response('Not found', {status: 404}) }
}
