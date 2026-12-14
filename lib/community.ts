// SPDX-License-Identifier: AGPL-3.0-or-later
// The community index (version 2): songs maintainers picked, each pinned to a
// commit. Every field is untrusted, so entries that don't validate are dropped.

export const COMMUNITY_REPO = {owner: '128-Computer', repo: 'community'}
export const INDEX_URL = `https://raw.githubusercontent.com/${COMMUNITY_REPO.owner}/${COMMUNITY_REPO.repo}/index/index.json`
export const REPO_URL = `https://github.com/${COMMUNITY_REPO.owner}/${COMMUNITY_REPO.repo}`
export const SUGGEST_URL = REPO_URL + '/issues/new?template=suggest.yml'
// Not a valid song slug, so it never clashes with one.
export const SHELL_SLUG = '_fallback'

export type CommunitySource = {owner: string, repo: string, commit: string, path: string}
export type CommunitySong = {
  slug: string, title: string, by: string, genre: string, bpm: number | null, key: string, bars: number | null
  description: string, remix: string | null, featured: boolean, collection: string | null
  source: CommunitySource, notes: string | null, cover: string | null, samples: number
  added: string | null, updated: string | null
}
export type CommunityCollection = {
  id: string, title: string, by: string, description: string, featured: boolean
  source: CommunitySource, songs: string[]
}
export type CommunityIndex = {version: 2, commit: string, generated: string | null, songs: CommunitySong[], collections: CommunityCollection[]}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const OWNER = /^[A-Za-z0-9-]+$/
const REPO = /^[A-Za-z0-9._-]+$/
const COMMIT = /^[0-9a-f]{40}$/
const SEGMENT = /^[\w.@ -]+$/
const MAX_NOTES = 64_000

class Invalid extends Error {}
const fail = (why: string): never => { throw new Invalid(why) }
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export const isSlug = (s: unknown): s is string => typeof s === 'string' && s.length <= 100 && SLUG.test(s)

export function isSafePath(p: unknown, ext?: RegExp): p is string {
  if (typeof p !== 'string' || !p || p.length > 300) return false
  const parts = p.split('/')
  return parts.every(s => s && s !== '.' && s !== '..' && SEGMENT.test(s)) && (!ext || ext.test(p))
}

function text(v: unknown, max: number, required = false): string {
  if (v == null) return required ? fail('missing text') : ''
  if (typeof v !== 'string') return fail('text is not a string')
  const clean = v.replace(/[\u0000-\u0008\u000b-\u001f\u007f‪-‮⁦-⁩]/g, ' ').trim().slice(0, max)
  if (required && !clean) fail('empty text')
  return clean
}

function count(v: unknown, max: number): number | null {
  if (v == null) return null
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > max) return fail('bad number')
  return v
}

function flag(v: unknown) {
  if (v == null) return false
  return typeof v === 'boolean' ? v : fail('bad flag')
}

function date(v: unknown) {
  if (v == null) return null
  return typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : fail('bad date')
}

function optionalPath(v: unknown, ext: RegExp) {
  if (v == null) return null
  return isSafePath(v, ext) ? v : fail('unsafe path')
}

function source(v: unknown, kind: 'song' | 'collection'): CommunitySource {
  if (!isObject(v)) return fail('source is not an object')
  const {owner, repo, commit, path} = v
  if (typeof owner !== 'string' || owner.length > 39 || !OWNER.test(owner)) fail('bad owner')
  if (typeof repo !== 'string' || repo.length > 100 || !REPO.test(repo) || repo === '.' || repo === '..') fail('bad repo')
  if (typeof commit !== 'string' || !COMMIT.test(commit)) fail('bad commit')
  if (kind === 'song' ? !isSafePath(path, /\.js$/) : !(path === '' || isSafePath(path))) fail('unsafe source path')
  return {owner: owner as string, repo: repo as string, commit: commit as string, path: path as string}
}

export function parseSong(v: unknown): CommunitySong {
  if (!isObject(v)) return fail('song is not an object')
  if (!isSlug(v.slug)) fail('bad slug')
  if (v.collection != null && !isSlug(v.collection)) fail('bad collection id')
  if (v.remix != null && typeof v.remix !== 'string') fail('bad remix')
  const samples = v.samples == null ? 0 : v.samples
  if (typeof samples !== 'number' || !Number.isInteger(samples) || samples < 0) fail('bad samples')
  const bars = count(v.bars, 10_000)
  return {
    slug: v.slug as string,
    title: text(v.title, 100, true), by: text(v.by, 100), genre: text(v.genre, 40),
    bpm: count(v.bpm, 999), key: text(v.key, 24), bars: bars && Math.round(bars),
    description: text(v.description, 400),
    remix: v.remix == null ? null : text(v.remix, 200) || null,
    featured: flag(v.featured), collection: (v.collection as string) ?? null,
    source: source(v.source, 'song'),
    notes: optionalPath(v.notes, /\.md$/i), cover: optionalPath(v.cover, /\.(webp|png|jpe?g)$/i),
    samples: samples as number, added: date(v.added), updated: date(v.updated),
  }
}

export function parseCollection(v: unknown): CommunityCollection {
  if (!isObject(v)) return fail('collection is not an object')
  if (!isSlug(v.id)) fail('bad collection id')
  if (!Array.isArray(v.songs) || !v.songs.every(isSlug)) fail('bad collection songs')
  return {
    id: v.id as string, title: text(v.title, 100) || (v.id as string), by: text(v.by, 100), description: text(v.description, 400),
    featured: flag(v.featured), source: source(v.source, 'collection'), songs: v.songs as string[],
  }
}

// Returns null when the index as a whole is unusable. Bad entries are skipped.
export function parseIndex(data: unknown): {index: CommunityIndex, rejected: string[]} | null {
  if (!isObject(data) || data.version !== 2 || typeof data.commit !== 'string' || !COMMIT.test(data.commit)) return null
  if (!Array.isArray(data.songs) || (data.collections != null && !Array.isArray(data.collections))) return null
  const rejected: string[] = []
  const take = <T>(list: unknown[], parse: (v: unknown) => T, id: (v: T) => string) => {
    const seen = new Set<string>(), out: T[] = []
    list.forEach((raw, i) => {
      try {
        const v = parse(raw)
        if (seen.has(id(v))) fail('duplicate')
        seen.add(id(v))
        out.push(v)
      } catch (e) {
        if (!(e instanceof Invalid)) throw e
        const name = isObject(raw) && typeof (raw.slug ?? raw.id) === 'string' ? String(raw.slug ?? raw.id).slice(0, 100) : '#' + i
        rejected.push(name + ': ' + e.message)
      }
    })
    return out
  }
  const songs = take(data.songs, parseSong, s => s.slug)
  const slugs = new Set(songs.map(s => s.slug))
  const collections = take((data.collections ?? []) as unknown[], parseCollection, c => c.id)
    .map(c => ({...c, songs: c.songs.filter(s => slugs.has(s))}))
  let generated: string | null = null
  try { generated = date(data.generated) } catch {}
  return {index: {version: 2, commit: data.commit, generated, songs, collections}, rejected}
}

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/')

export function rawFileUrl(src: CommunitySource, path: string) {
  return `https://raw.githubusercontent.com/${src.owner}/${src.repo}/${src.commit}/${encodePath(path)}`
}
export const coverUrl = (s: CommunitySong) => s.cover ? rawFileUrl(s.source, s.cover) : null
export const notesUrl = (s: CommunitySong) => s.notes ? rawFileUrl(s.source, s.notes) : null
export const studioPath = (s: CommunitySong) => `/gh/${s.source.owner}/${s.source.repo}/${s.source.commit}/${encodePath(s.source.path)}`
export const songPagePath = (slug: string) => '/community/' + slug
export const facts = (s: CommunitySong) => [s.genre, s.bpm ? Math.round(s.bpm) + ' BPM' : '', s.key].filter(Boolean).join(' · ')
export const songTime = (s: CommunitySong) => Date.parse(s.added ?? s.updated ?? '') || 0

type FetchOptions = {token?: string, fetcher?: typeof fetch, timeout?: number}

const isCommunityRaw = (url: string) => url.startsWith(`https://raw.githubusercontent.com/${COMMUNITY_REPO.owner}/${COMMUNITY_REPO.repo}/`)

// The token only ever goes to the community repository's own raw files.
// During a build, a no-store fetch would make Next treat the page as dynamic.
function request(url: string, {token, fetcher = fetch, timeout = 10_000}: FetchOptions) {
  const headers: Record<string, string> = {}
  if (token && isCommunityRaw(url)) headers.authorization = 'Bearer ' + token
  const browser = typeof window !== 'undefined'
  return fetcher(url, {headers, credentials: 'omit', referrerPolicy: 'no-referrer', ...(browser && {cache: 'no-cache' as const}), signal: AbortSignal.timeout(timeout)})
}

// Never throws: a missing, private or malformed index is null.
export async function fetchIndex(url = INDEX_URL, options: FetchOptions = {}): Promise<CommunityIndex | null> {
  try {
    const res = await request(url, options)
    if (!res.ok) return null
    return parseIndex(await res.json())?.index ?? null
  } catch { return null }
}

export async function fetchNotes(song: CommunitySong, options: FetchOptions = {}): Promise<string | null> {
  const url = notesUrl(song)
  if (!url) return null
  try {
    const res = await request(url, options)
    if (!res.ok) return null
    const body = await res.text()
    return body.length > MAX_NOTES ? body.slice(0, MAX_NOTES) : body
  } catch { return null }
}

// At build time. COMMUNITY_INDEX_URL points elsewhere (a fork, a local
// server); COMMUNITY_INDEX_TOKEN reads the repository while it is private.
let building: Promise<CommunityIndex | null> | null = null
export const buildToken = () => process.env.COMMUNITY_INDEX_TOKEN || undefined
export function loadBuildIndex() {
  building ??= fetchIndex(process.env.COMMUNITY_INDEX_URL || INDEX_URL, {token: buildToken()})
  return building
}
