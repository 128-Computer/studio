// SPDX-License-Identifier: AGPL-3.0-or-later
// A narrow proxy to Freesound APIv2 behind /api/freesound, so the studio can
// search with our key without exposing it. Two calls only: text search and one
// sound's details. Inputs are checked, replies are cut down to the fields the
// studio shows, and every media URL must point at cdn.freesound.org. Stateless,
// logs nothing, never echoes the key.
//
// Env: FREESOUND_API_KEY, FREESOUND_ALLOWED_ORIGINS (comma-separated, default
// https://128.computer).

export type Env = Record<string, string | undefined>
type Fetch = typeof fetch

const API = 'https://freesound.org/apiv2'
export const FIELDS = 'id,name,username,license,duration,previews,tags,images,url,avg_rating,num_downloads'
export const MAX_QUERY = 100
export const MAX_PAGE_SIZE = 30
const MAX_PAGE = 200
const MAX_BODY = 1_000_000

export const DURATIONS: Record<string, string> = {lt1: '[0 TO 1]', '1-5': '[1 TO 5]', '5-30': '[5 TO 30]', gt30: '[30 TO *]'}
export const LICENSES: Record<string, string> = {cc0: 'Creative Commons 0', by: 'Attribution', 'by-nc': 'Attribution NonCommercial'}
export const SORTS = new Set(['score', 'duration_desc', 'duration_asc', 'created_desc', 'created_asc', 'downloads_desc', 'downloads_asc', 'rating_desc', 'rating_asc'])
const TAG = /^[a-z0-9][a-z0-9_-]{0,39}$/i

export type Sound = {
  id: number, name: string, username: string, duration: number,
  license: string | null, licenseName: string, preview: string, previewLq: string | null,
  waveform: string | null, tags: string[], url: string, avgRating: number | null, numDownloads: number | null,
}

export const allowedOrigins = (env: Env) => (env.FREESOUND_ALLOWED_ORIGINS || 'https://128.computer').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)

// Browsers leave Origin off same-origin GETs, so fall back to the Referer's origin.
export function requestOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== 'null') return origin
  try { return new URL(request.headers.get('referer') ?? '').origin } catch { return null }
}

export const originAllowed = (request: Request, env: Env) => {
  const origin = requestOrigin(request)
  return !!origin && allowedOrigins(env).includes(origin)
}

type Search = {query: string, filter: string, sort: string, page: number, pageSize: number}

export function readSearch(params: URLSearchParams): Search | {error: string} {
  const query = (params.get('query') ?? params.get('q') ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim()
  if (query.length > MAX_QUERY) return {error: 'query'}
  const filters: string[] = []
  const duration = params.get('duration')
  if (duration && duration !== 'any') {
    if (!Object.hasOwn(DURATIONS, duration)) return {error: 'duration'}
    filters.push('duration:' + DURATIONS[duration])
  }
  const license = params.get('license')
  if (license && license !== 'any') {
    if (!Object.hasOwn(LICENSES, license)) return {error: 'license'}
    filters.push(`license:"${LICENSES[license]}"`)
  }
  const tag = params.get('tag')
  if (tag) {
    if (!TAG.test(tag)) return {error: 'tag'}
    filters.push('tag:' + tag.toLowerCase())
  }
  if (!query && !tag) return {error: 'query'}
  const sort = params.get('sort') || 'score'
  if (!SORTS.has(sort)) return {error: 'sort'}
  const int = (name: string, fallback: number, max: number) => {
    const raw = params.get(name)
    if (raw == null || raw === '') return fallback
    return /^\d{1,4}$/.test(raw) && Number(raw) >= 1 && Number(raw) <= max ? Number(raw) : NaN
  }
  const page = int('page', 1, MAX_PAGE), pageSize = int('page_size', 15, MAX_PAGE_SIZE)
  if (Number.isNaN(page)) return {error: 'page'}
  if (Number.isNaN(pageSize)) return {error: 'page_size'}
  return {query, filter: filters.join(' '), sort, page, pageSize}
}

export function searchUrl(s: Search) {
  const u = new URL(API + '/search/text/')
  u.searchParams.set('query', s.query)
  if (s.filter) u.searchParams.set('filter', s.filter)
  u.searchParams.set('sort', s.sort)
  u.searchParams.set('page', String(s.page))
  u.searchParams.set('page_size', String(s.pageSize))
  u.searchParams.set('fields', FIELDS)
  return u.href
}

export const soundUrl = (id: string) => `${API}/sounds/${id}/?fields=${FIELDS}`

export const isPreviewUrl = (v: unknown): v is string =>
  typeof v === 'string' && v.length < 300 && /^https:\/\/cdn\.freesound\.org\/previews\/\d+\/[\w-]+\.(mp3|ogg)$/.test(v)
export const isImageUrl = (v: unknown): v is string =>
  typeof v === 'string' && v.length < 300 && !v.includes('..') && /^https:\/\/cdn\.freesound\.org\/[\w/.-]+\.(png|jpg|jpeg)$/.test(v)

const LICENSE_NAMES: Record<string, string> = {'creative commons 0': 'CC0 1.0', attribution: 'CC BY', 'attribution noncommercial': 'CC BY-NC'}

// Freesound gives a Creative Commons URL. Keep it (as https) and name it.
export function readLicense(v: unknown): {license: string | null, licenseName: string} {
  if (typeof v !== 'string' || v.length > 200) return {license: null, licenseName: 'Licence unknown'}
  const m = v.match(/^https?:\/\/creativecommons\.org\/(?:licenses\/([a-z+-]{2,12})\/(\d\.\d)|publicdomain\/zero\/(1\.0))\/?$/i)
  if (m) {
    const url = v.replace(/^http:/, 'https:').replace(/\/?$/, '/')
    if (m[3]) return {license: url, licenseName: 'CC0 1.0'}
    const code = m[1].toLowerCase()
    return {license: url, licenseName: code === 'sampling+' ? 'Sampling+ ' + m[2] : `CC ${code.toUpperCase()} ${m[2]}`}
  }
  return {license: null, licenseName: LICENSE_NAMES[v.trim().toLowerCase()] ?? 'Licence unknown'}
}

const text = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, max) : ''
const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null

// One sound, reduced to the whitelisted fields. Null when it has no usable preview.
export function pickSound(raw: any): Sound | null {
  if (!raw || typeof raw !== 'object') return null
  const id = raw.id
  if (!Number.isSafeInteger(id) || id <= 0) return null
  const preview = raw.previews?.['preview-hq-mp3']
  if (!isPreviewUrl(preview)) return null
  const lq = raw.previews?.['preview-lq-mp3']
  const waveform = raw.images?.waveform_m
  const username = text(raw.username, 80)
  const page = typeof raw.url === 'string' && /^https:\/\/freesound\.org\/[\w/.%@+-]*$/.test(raw.url) && raw.url.length < 300 ? raw.url : `https://freesound.org/s/${id}/`
  return {
    id, name: text(raw.name, 120) || `Sound ${id}`, username: username || 'unknown',
    duration: typeof raw.duration === 'number' && Number.isFinite(raw.duration) && raw.duration >= 0 ? raw.duration : 0,
    ...readLicense(raw.license), preview, previewLq: isPreviewUrl(lq) ? lq : null,
    waveform: isImageUrl(waveform) ? waveform : null,
    tags: Array.isArray(raw.tags) ? raw.tags.map((t: unknown) => text(t, 40)).filter(Boolean).slice(0, 20) : [],
    url: page, avgRating: count(raw.avg_rating), numDownloads: count(raw.num_downloads),
  }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), {status,
  headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers}})

export const BUSY = 'Freesound is busy, try again in a minute'

async function upstream(fetcher: Fetch, url: string, key: string) {
  let res: Response
  try {
    res = await fetcher(url, {redirect: 'manual', headers: {authorization: 'Token ' + key, accept: 'application/json', 'user-agent': '128.computer'},
      signal: AbortSignal.timeout(10_000)})
  } catch { return {fail: json({error: 'freesound unreachable'}, 502)} }
  if (res.status >= 300 && res.status < 400 || res.type === 'opaqueredirect') return {fail: json({error: 'freesound unreachable'}, 502)}
  if (res.status === 429) {
    const retry = res.headers.get('retry-after')
    return {fail: json({error: 'busy', message: BUSY}, 429, /^\d{1,5}$/.test(retry ?? '') ? {'retry-after': retry} : {'retry-after': '60'})}
  }
  if (res.status === 404) return {fail: json({error: 'not found'}, 404)}
  if (!res.ok) return {fail: json({error: 'freesound error'}, 502)}
  const body = await res.text()
  if (body.length > MAX_BODY) return {fail: json({error: 'freesound error'}, 502)}
  try { return {data: JSON.parse(body)} } catch { return {fail: json({error: 'freesound error'}, 502)} }
}

export async function handle(request: Request, env: Env, fetcher: Fetch = fetch): Promise<Response> {
  if (request.method !== 'GET') return json({error: 'method'}, 405, {allow: 'GET'})
  if (!originAllowed(request, env)) return json({
    error: 'origin',
    message: 'Freesound requires a studio page. Use await window.oneTwentyEight.freesound(query) in the studio. For the public studio catalog, fetch /sounds.json.',
  }, 403)
  const key = env.FREESOUND_API_KEY?.trim()
  if (!key) return json({error: 'not configured'}, 503)
  const url = new URL(request.url)
  const path = url.pathname.replace(/^\/api\/freesound\/?/, '').replace(/\/+$/, '')

  if (path === 'search') {
    const s = readSearch(url.searchParams)
    if ('error' in s) return json({error: 'bad ' + s.error}, 400)
    const r = await upstream(fetcher, searchUrl(s), key)
    if (r.fail) return r.fail
    const results = Array.isArray(r.data?.results) ? r.data.results.map(pickSound).filter(Boolean) : []
    const total = count(r.data?.count) ?? results.length
    return json({count: total, page: s.page, pageSize: s.pageSize, more: !!r.data?.next && s.page < MAX_PAGE, results}, 200,
      {'cache-control': 'public, max-age=300', vary: 'Origin, Referer'})
  }

  const m = path.match(/^sounds\/(\d{1,10})$/)
  if (m) {
    const r = await upstream(fetcher, soundUrl(m[1]), key)
    if (r.fail) return r.fail
    const sound = pickSound(r.data)
    if (!sound || String(sound.id) !== m[1]) return json({error: 'not found'}, 404)
    return json(sound, 200, {'cache-control': 'public, max-age=86400', vary: 'Origin, Referer'})
  }
  return json({error: 'not found'}, 404)
}
