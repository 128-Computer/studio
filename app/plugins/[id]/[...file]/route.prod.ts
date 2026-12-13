// SPDX-License-Identifier: GPL-3.0-or-later
// A plugin's artwork, copied into the static build: plugins/<id>/art/*.
import {readFile, readdir} from 'node:fs/promises'
import path from 'node:path'

export const dynamic = 'force-static'
export const dynamicParams = false

const ROOT = path.join(process.cwd(), 'plugins')
const TYPES = {webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', avif: 'image/avif', svg: 'image/svg+xml', json: 'application/json'}

export async function generateStaticParams() {
  const out = []
  for (const id of await readdir(ROOT).catch(() => [])) {
    if (id.startsWith('.') || id.startsWith('_')) continue
    for (const f of await readdir(path.join(ROOT, id, 'art')).catch(() => []))
      if (!f.startsWith('_') && !f.startsWith('.') && TYPES[path.extname(f).slice(1).toLowerCase()]) out.push({id, file: ['art', f]})
  }
  return out.length ? out : [{id: '_none', file: ['art', 'none.json']}]
}

export async function GET(_req, {params}) {
  const {id, file} = await params
  const ext = path.extname(file.at(-1)).slice(1).toLowerCase()
  const body = await readFile(path.join(ROOT, id, ...file)).catch(() => null)
  return body ? new Response(body, {headers: {'content-type': TYPES[ext]}}) : new Response('Not found', {status: 404})
}
