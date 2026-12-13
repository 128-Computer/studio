// Development only (see pageExtensions in next.config.mjs): saves a song from
// the editor back to songs/<slug>.js.
import {constants} from 'node:fs'
import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {foreign, readBody} from '../../../lib/server/sameOrigin'

// The songs folder's path goes in a header so "Connect your agent" can name it.
export async function HEAD(request: Request) {
  if (foreign(request)) return new Response('Forbidden', {status: 403})
  return new Response(null, {status: 200, headers: {'x-songs-dir': path.join(process.cwd(), 'songs')}})
}

export async function POST(request: Request) {
  if (foreign(request)) return new Response('Forbidden', {status: 403})
  const slug = new URL(request.url).searchParams.get('slug') ?? ''
  if (!/^[a-z0-9-]+$/.test(slug)) return new Response('Invalid song name', {status: 400})
  const code = await readBody(request, 500000)
  if (code instanceof Response) return code
  if (code.length > 500000) return new Response('Song too large', {status: 413})
  const create = new URL(request.url).searchParams.has('create')
  try {
    await writeFile(path.join(process.cwd(), 'songs', slug + '.js'), code, {flag: constants.O_NOFOLLOW | constants.O_WRONLY | constants.O_CREAT | (create ? constants.O_EXCL : constants.O_TRUNC)})
  } catch (e) {
    if (e.code === 'EEXIST') return new Response('A song with that name exists', {status: 409})
    throw e
  }
  return new Response('ok')
}
