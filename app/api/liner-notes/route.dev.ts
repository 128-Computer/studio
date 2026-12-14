// SPDX-License-Identifier: AGPL-3.0-or-later
import {resolve} from 'node:path'
import {foreign, readBody} from '../../../lib/server/sameOrigin'
import {saveNotes} from '../../../lib/server/linerNotes'

export async function POST(request: Request) {
  if (foreign(request)) return new Response(null, {status: 403})
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return new Response(null, {status: 415})
  const body = await readBody(request, 300000)
  if (body instanceof Response) return body
  let data
  try { data = JSON.parse(body) } catch { return new Response(null, {status: 400}) }
  if (typeof data?.slug !== 'string' || typeof data.text !== 'string' ||
      (data.previous !== null && typeof data.previous !== 'string')) return new Response(null, {status: 400})
  try {
    const status = await saveNotes(resolve('songs'), data.slug, data.previous, data.text)
    return new Response(null, {status})
  } catch (e) {
    return new Response(null, {status: e.code === 'EEXIST' ? 409 : e.code === 'ENOENT' ? 404 : 500})
  }
}
