import {foreign, readBody} from '../../../lib/server/sameOrigin'
// Development only. Who is doing what right now, so a person and their agent
// can see each other: the studio posts what the person has selected, and an
// agent can post what it's working on.
//
//   curl -s localhost:3128/api/presence
//   curl -s -X POST localhost:3128/api/presence -d '{"who":"GPT-6.3","song":"iron-bend","track":"bass","note":"tightening the low end"}'
const state = globalThis.__128presence ??= {person: null, agent: null}

export async function GET(request: Request) {
  if (foreign(request)) return new Response('Forbidden', {status: 403})
  return Response.json(state, {headers: {'cache-control': 'no-store'}})
}

export async function POST(request: Request) {
  if (foreign(request)) return new Response('Forbidden', {status: 403})
  const raw = await readBody(request, 16384)
  if (raw instanceof Response) return raw
  let body
  try { body = JSON.parse(raw); if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error() } catch { return new Response('Send JSON', {status: 400}) }
  const role = body.role === 'person' ? 'person' : 'agent'
  const clean = v => typeof v === 'string' ? v.slice(0, 200) : v == null ? null : undefined
  const entry: Record<string, string | number | boolean | null> = {}
  for (const k of ['who', 'song', 'track', 'note', 'view']) if (clean(body[k]) !== undefined) entry[k] = clean(body[k])
  if (typeof body.bar === 'number') entry.bar = body.bar
  if (typeof body.playing === 'boolean') entry.playing = body.playing
  state[role] = body.clear ? null : {...entry, at: Date.now()}
  return Response.json(state[role] ?? {})
}
