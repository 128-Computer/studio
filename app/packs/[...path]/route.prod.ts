// SPDX-License-Identifier: AGPL-3.0-or-later
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {packManifest, publicPackFiles, sampleMap} from '../../../lib/extensions/soundIndex'

export const dynamic = 'force-static'
export const dynamicParams = false

const TYPES = {wav: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg', flac: 'audio/flac', aif: 'audio/aiff', aiff: 'audio/aiff', m4a: 'audio/mp4', webm: 'audio/webm'}

export async function generateStaticParams() {
  return (await publicPackFiles()).map(parts => ({path: parts}))
}

export async function GET(_req, {params}) {
  const [id, ...rest] = (await params).path
  const name = rest.join('/')
  if (name === 'strudel.json') return Response.json({...await sampleMap(id), _base: (process.env.NEXT_PUBLIC_PACK_CDN || '/packs/') + id + '/'})
  if (name === 'manifest.json') return Response.json(await packManifest(id))
  const ext = path.extname(name).slice(1).toLowerCase()
  return new Response(await readFile(path.join(process.cwd(), 'packs', id, ...rest)), {headers: {'content-type': TYPES[ext] ?? 'application/octet-stream'}})
}
