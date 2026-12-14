import {foreign, readBody} from '../../../lib/server/sameOrigin'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Development only. Every sound a song can call, plus the person's own
// sounds, which the open studio posts here (names only, never audio).
//
//   curl -s localhost:3128/api/sounds
import {soundIndex} from '../../../lib/extensions/soundIndex'

const state = globalThis.__128userSounds ??= {packs: [], at: 0}

export async function GET(request: Request) {
  if (foreign(request)) return new Response('Forbidden', {status: 403})
  return Response.json({...await soundIndex(), yours: state}, {headers: {'cache-control': 'no-store'}})
}

export async function POST(request: Request) {
  if (foreign(request)) return new Response('Forbidden', {status: 403})
  const raw = await readBody(request, 500000)
  if (raw instanceof Response) return raw
  let body
  try { body = JSON.parse(raw); if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error() } catch { return new Response('Send JSON', {status: 400}) }
  if (!Array.isArray(body.packs)) return new Response('Send {packs: [...]}', {status: 400})
  state.packs = body.packs.slice(0, 200)
  state.at = Date.now()
  return Response.json({ok: true})
}
