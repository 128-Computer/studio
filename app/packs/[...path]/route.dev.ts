// Development only: serves sound packs from packs/<id>/. Private packs never
// leave this machine; public ones get copied into the static build later.
//
//   /packs/index.json            every pack's pack.json, plus its id
//   /packs/<id>/strudel.json     sample map (generated from folders if missing)
//   /packs/<id>/<file>           the audio
import catalog from '../../../catalog.json'
import {foreignPack, isGuestHost} from '../../../lib/server/sameOrigin'
import {sampleMap, sampleFiles, safeParts, regularFile} from '../../../lib/server/packFiles'
import {readFile, readdir} from 'node:fs/promises'
import path from 'node:path'
import {packManifest} from '../../../lib/extensions/soundIndex'

const ROOT = path.join(process.cwd(), 'packs')
const PUBLIC_PACKS = new Set(catalog.packs)
const TYPES = {wav: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg', flac: 'audio/flac', aif: 'audio/aiff', aiff: 'audio/aiff', m4a: 'audio/mp4', webm: 'audio/webm', json: 'application/json'}

async function packIds() {
  const entries = await readdir(ROOT, {withFileTypes: true}).catch(() => [])
  return entries.filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name).sort()
}

const json = data => new Response(JSON.stringify(data), {headers: {'content-type': 'application/json', 'cache-control': 'no-store'}})

// A worktree can reuse private audio without duplicating it or following symlinks.
async function packFile(parts: string[]) {
  try { return await regularFile(ROOT, parts) }
  catch (error) {
    const base = process.env.STUDIO_PACKS_DIR
    if (!base || !path.isAbsolute(base) || error?.code !== 'ENOENT') throw error
    const [id, ...rest] = parts
    const meta = JSON.parse(await readFile(await regularFile(ROOT, [id, 'pack.json']), 'utf8'))
    if (meta.private !== true || !sampleFiles(id, await sampleMap(id)).includes(rest.join('/'))) throw error
    return regularFile(base, parts)
  }
}

export async function GET(req: Request, {params}) {
  if (foreignPack(req)) return new Response('Forbidden', {status: 403})
  const guest = isGuestHost(req)
  const parts: string[] = (await params).path
  if (!safeParts(parts)) return new Response('Not found', {status: 404})
  if (parts.length === 1 && parts[0] === 'index.json') {
    const packs = []
    for (const id of await packIds()) {
      if (guest && !PUBLIC_PACKS.has(id)) continue
      const meta = JSON.parse(await readFile(path.join(ROOT, id, 'pack.json'), 'utf8').catch(() => '{}'))
      if (guest && meta.private !== false) continue
      packs.push({id, name: id, private: true, ...meta})
    }
    return json(packs)
  }
  try {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(parts[0])) throw new Error()
    if (guest && !PUBLIC_PACKS.has(parts[0])) throw new Error()
    if (parts.length === 2 && parts[1] === 'manifest.json') return json(await packManifest(parts[0]))
    if (parts.length === 2 && parts[1] === 'strudel.json') return json(await sampleMap(parts[0]))
    const file = await packFile(parts)
    const ext = path.extname(file).slice(1).toLowerCase()
    if (!Object.hasOwn(TYPES, ext)) throw new Error()
    return new Response(await readFile(file), {headers: {'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'max-age=3600'}})
  } catch { return new Response('Not found', {status: 404}) }
}
