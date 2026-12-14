// SPDX-License-Identifier: AGPL-3.0-or-later
// Repositories the person connected by installing the app, and the songs in
// their folders. Everything GitHub returns is validated and capped. Short
// caches live in sessionStorage; nothing here is secret.
import {savedIdentity} from './prefs.ts'
import {request} from './client.ts'
import {LIMITS} from './config.ts'
import {cleanFolder, safeSegments, validRef} from './links.ts'
import {isSha} from './validate.ts'

export type Repo = {owner: string, repo: string, defaultBranch: string, private: boolean, canWrite: boolean}
export type SongFile = {owner: string, repo: string, branch: string, path: string, name: string, sha: string, size: number}

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const NAME = /^[A-Za-z0-9_.-]{1,100}$/
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
export const MAX_INSTALLATIONS = 10, MAX_REPOS = 300, MAX_FILES = 500, PAGE = 100
const CACHE_MS = 2 * 60_000

export function readInstallations(body: unknown): number[] {
  if (!isObj(body) || !Array.isArray(body.installations)) throw new Error('GitHub sent an unexpected installation list.')
  return body.installations.map(i => isObj(i) && Number.isSafeInteger(i.id) && i.id > 0 ? i.id as number : null).filter(Boolean).slice(0, MAX_INSTALLATIONS)
}

export function readRepoList(body: unknown): {repos: Repo[], total: number} {
  if (!isObj(body) || !Array.isArray(body.repositories)) throw new Error('GitHub sent an unexpected repository list.')
  const repos: Repo[] = []
  for (const r of body.repositories) {
    if (!isObj(r) || !isObj(r.owner)) continue
    const owner = r.owner.login, repo = r.name, branch = r.default_branch
    if (typeof owner !== 'string' || !OWNER.test(owner) || typeof repo !== 'string' || !NAME.test(repo) || repo === '.' || repo === '..') continue
    if (typeof branch !== 'string' || !validRef(branch)) continue
    if (r.archived === true || r.disabled === true) continue
    repos.push({owner, repo, defaultBranch: branch, private: r.private === true, canWrite: !isObj(r.permissions) || r.permissions.push !== false})
  }
  return {repos, total: Number.isSafeInteger(body.total_count) ? body.total_count : repos.length}
}

export function readFolder(body: unknown, at: {owner: string, repo: string, branch: string}, folder = ''): SongFile[] {
  if (!Array.isArray(body)) throw new Error('GitHub sent an unexpected folder listing.')
  const out: SongFile[] = []
  for (const f of body.slice(0, MAX_FILES)) {
    if (!isObj(f) || f.type !== 'file' || typeof f.name !== 'string' || typeof f.path !== 'string' || !isSha(f.sha)) continue
    const parts = f.path.split('/')
    if (!f.name.endsWith('.js') || f.name.length > 120 || f.path !== (folder ? folder + '/' : '') + f.name || !safeSegments(parts) || parts.some(p => !p)) continue
    const size = Number(f.size)
    if (!Number.isFinite(size) || size < 0 || size > LIMITS.song) continue
    out.push({...at, path: f.path, name: f.name, sha: f.sha, size})
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

// The current blob of a file on a ref, or null when it isn't there.
export function readFileSha(body: unknown): {sha: string, content: string | null} {
  if (!isObj(body) || body.type !== 'file' || !isSha(body.sha)) throw new Error('GitHub sent an unexpected file.')
  let content: string | null = null
  if (body.encoding === 'base64' && typeof body.content === 'string' && body.content.length < LIMITS.song * 1.4) {
    const bin = atob(body.content.replace(/\s/g, ''))
    content = new TextDecoder('utf-8', {ignoreBOM: true}).decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
  }
  return {sha: body.sha, content}
}

const cache = {
  get<T>(key: string): T | null {
    try { const v = JSON.parse(sessionStorage.getItem(key)); return v && Date.now() - v.at < CACHE_MS ? v.value : null } catch { return null }
  },
  set(key: string, value: unknown) { try { sessionStorage.setItem(key, JSON.stringify({at: Date.now(), value})) } catch {} },
  clear(prefix: string) {
    try { for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k?.startsWith(prefix)) sessionStorage.removeItem(k) } } catch {}
  },
}
const REPOS_KEY = '128.github.repos', FOLDER_KEY = '128.github.folder.'
export const forgetRepos = () => { cache.clear(REPOS_KEY); cache.clear(FOLDER_KEY) }

export async function listRepos({fresh = false} = {}): Promise<Repo[]> {
  const key = REPOS_KEY + '.' + (savedIdentity()?.login ?? '')
  if (!fresh) { const hit = cache.get<Repo[]>(key); if (hit) return hit }
  const ids = readInstallations((await request(`/user/installations?per_page=${PAGE}`)).json)
  const seen = new Set<string>(), repos: Repo[] = []
  for (const id of ids) {
    for (let page = 1; page <= MAX_REPOS / PAGE && repos.length < MAX_REPOS; page++) {
      const {repos: got, total} = readRepoList((await request(`/user/installations/${id}/repositories?per_page=${PAGE}&page=${page}`)).json)
      for (const r of got) {
        const k = `${r.owner}/${r.repo}`.toLowerCase()
        if (!seen.has(k) && repos.length < MAX_REPOS) { seen.add(k); repos.push(r) }
      }
      if (got.length < PAGE || page * PAGE >= total) break
    }
  }
  repos.sort((a, b) => `${a.owner}/${a.repo}`.localeCompare(`${b.owner}/${b.repo}`, undefined, {sensitivity: 'base'}))
  cache.set(key, repos)
  return repos
}

export const findRepo = (repos: Repo[], owner: string, repo: string) =>
  repos.find(r => r.owner.toLowerCase() === owner.toLowerCase() && r.repo.toLowerCase() === repo.toLowerCase()) ?? null

const enc = (path: string) => path.split('/').filter(Boolean).map(encodeURIComponent).join('/')
export const contentsPath = (owner: string, repo: string, path: string, ref: string) =>
  `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents${enc(path) ? '/' + enc(path) : ''}?ref=${encodeURIComponent(ref)}`

// Song files in one folder of a connected repository. The repository must be
// in `repos` (from listRepos), so a link or typed address can't widen this.
export async function listSongs(repos: Repo[], at: {owner: string, repo: string, branch: string, folder: string}, {fresh = false} = {}): Promise<SongFile[]> {
  const known = findRepo(repos, at.owner, at.repo)
  const folder = cleanFolder(at.folder)
  if (!known || folder == null || !validRef(at.branch)) return []
  const key = FOLDER_KEY + [savedIdentity()?.login ?? '', known.owner, known.repo, at.branch, folder].join('/')
  if (!fresh) { const hit = cache.get<SongFile[]>(key); if (hit) return hit }
  const res = await request(contentsPath(known.owner, known.repo, folder, at.branch), {allow: [404]})
  const files = res.status === 404 || !Array.isArray(res.json) ? [] : readFolder(res.json, {owner: known.owner, repo: known.repo, branch: at.branch}, folder)
  cache.set(key, files)
  return files
}

export const repoName = (r: Pick<Repo, 'owner' | 'repo'>) => r.owner + '/' + r.repo
export const selectedRepos = (repos: Repo[], names: string[]) => {
  const selected = new Set(names.map(name => name.toLowerCase()))
  return repos.filter(r => selected.has(repoName(r).toLowerCase()))
}

export type Source = {owner: string, repo: string, branch: string, folder: string}
// Folders to list in the sidebar: the chosen repository, folders of linked
// songs, then each other connected repository's songs/ folder. Anything not
// in the installation list is dropped.
export function songSources(repos: Repo[], {saved = null, links = []}: {saved?: Source | null, links?: {owner: string, repo: string, branch: string, path: string}[]}, max = 6): Source[] {
  const out: Source[] = [], seen = new Set<string>()
  const add = (owner: string, repo: string, branch: string, folder: string) => {
    const r = findRepo(repos, owner, repo), dir = cleanFolder(folder)
    if (!r || dir == null || !validRef(branch)) return
    const key = [r.owner, r.repo, branch, dir].join('/').toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push({owner: r.owner, repo: r.repo, branch, folder: dir})
  }
  if (saved) add(saved.owner, saved.repo, saved.branch, saved.folder)
  for (const l of links) add(l.owner, l.repo, l.branch, l.path.split('/').slice(0, -1).join('/'))
  for (const r of repos) add(r.owner, r.repo, r.defaultBranch, 'songs')
  return out.slice(0, max)
}
