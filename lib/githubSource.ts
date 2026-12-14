// SPDX-License-Identifier: AGPL-3.0-or-later
// Songs shared through GitHub: a file in a public repository, or a gist.
//   /gh/<owner>/<repo>/<ref>/<path to .js>
//   /gist/<id>  or  /gist/<owner>/<id>  (optionally /<file name>)
// Only GitHub's own raw hosts are ever fetched, and the text still goes
// through the shared-song check before it can run.

export type GitHubSource = {kind: 'repo', owner: string, repo: string, ref: string, path: string}
  | {kind: 'gist', id: string, file?: string}

const NAME = /^[A-Za-z0-9_.-]{1,100}$/
const REF = /^[A-Za-z0-9_./-]{1,200}$/
const GIST = /^[0-9a-f]{20,40}$/i
const MAX = 500_000
export const COMMUNITY = {owner: '128-Computer', repo: 'community'}

const safePath = (parts: string[]) => parts.length > 0 && parts.every(p => p && p !== '.' && p !== '..' && /^[\w.@ -]+$/.test(p))

// Putting 128.computer/ in front of a GitHub address opens the song and keeps the source in the address bar.
export const SOURCE_HOSTS = ['github.com', 'gist.github.com', 'raw.githubusercontent.com', 'gist.githubusercontent.com']

export function parseGitHubPath(pathname: string): GitHubSource | null {
  const host = pathname.split('/')[1]
  if (SOURCE_HOSTS.includes(host)) {
    const path = studioPathFor('https:/' + pathname)
    return path ? parseGitHubPath(path) : null
  }
  const parts = pathname.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p) } catch { return '' } })
  if (parts[0] === 'gh' && parts.length >= 5) {
    const [, owner, repo, ref, ...rest] = parts
    if (!NAME.test(owner) || !NAME.test(repo) || !REF.test(ref) || !safePath(rest) || !/\.(js|strudel)$/.test(rest.at(-1))) return null
    return {kind: 'repo', owner, repo, ref, path: rest.join('/')}
  }
  if (parts[0] === 'gist') {
    const rest = parts.slice(1)
    const at = rest.findIndex(p => GIST.test(p))
    if (at < 0 || at > 1 || (at === 1 && !NAME.test(rest[0]))) return null
    const file = rest[at + 1]
    if (rest.length > at + 2 || (file != null && !safePath([file]))) return null
    return {kind: 'gist', id: rest[at].toLowerCase(), ...(file && {file})}
  }
  return null
}

// New player and remix links use the same GitHub source as old editor links.
export function sharedGitHubSource(pathname: string) {
  const key = pathname.replace(/^\/(p|r|embed|poster)\//, '').replace(/\/$/, '')
  if (GIST.test(key)) return {kind: 'gist' as const, id: key.toLowerCase()}
  return parseGitHubPath('/' + key)
}

// Turns a GitHub web or raw link into the studio path that opens it.
export function studioPathFor(url: string): string | null {
  let u: URL
  try { u = new URL(url.trim()) } catch { return null }
  const p = u.pathname.split('/').filter(Boolean)
  const enc = (xs: string[]) => xs.map(encodeURIComponent).join('/')
  if (u.hostname === 'github.com' && p[2] === 'blob' && p.length >= 5) return '/gh/' + enc([p[0], p[1], ...p.slice(3)])
  if (u.hostname === 'raw.githubusercontent.com' && p.length >= 4) return '/gh/' + enc(p[2] === 'refs' && p[3] === 'heads' ? [p[0], p[1], ...p.slice(4)] : p)
  if (u.hostname === 'gist.github.com' && p.length >= 1) return '/gist/' + enc(p.slice(0, 2))
  if (u.hostname === 'gist.githubusercontent.com' && p.length >= 2) return '/gist/' + enc([p[0], p[1], ...(p[2] === 'raw' && p.length >= 4 ? [p.at(-1)] : [])])
  return null
}

export function rawUrl(src: GitHubSource): string {
  if (src.kind === 'repo') return `https://raw.githubusercontent.com/${src.owner}/${src.repo}/${src.ref}/${src.path.split('/').map(encodeURIComponent).join('/')}`
  return `https://api.github.com/gists/${src.id}`
}

export function describe(src: GitHubSource) {
  return src.kind === 'repo' ? `${src.owner}/${src.repo}/${src.path}` : `gist ${src.id.slice(0, 8)}${src.file ? ' · ' + src.file : ''}`
}

export const studioPath = (src: GitHubSource) => src.kind === 'gist'
  ? ['/gist', src.id, ...(src.file ? [src.file] : [])].map((p, i) => i ? encodeURIComponent(p) : p).join('/')
  : ['/gh', src.owner, src.repo, src.ref, ...src.path.split('/')].map((p, i) => i ? encodeURIComponent(p) : p).join('/')
export const isCommunity = (src: GitHubSource) => src.kind === 'repo' && src.owner === COMMUNITY.owner && src.repo === COMMUNITY.repo

async function text(res: Response) {
  if (!res.ok) throw new Error(res.status === 404 ? "GitHub can't find it. Is the repository public?" : `GitHub answered ${res.status}.`)
  if (Number(res.headers.get('content-length')) > MAX) throw new Error('That file is too big to be a song.')
  const body = await res.text()
  if (body.length > MAX) throw new Error('That file is too big to be a song.')
  return body
}

export async function fetchGitHubSong(src: GitHubSource, fetcher: typeof fetch = fetch): Promise<{code: string, title: string, from: string}> {
  const opts: RequestInit = {credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store'}
  if (src.kind === 'repo') {
    const code = await text(await fetcher(rawUrl(src), opts))
    const parts = src.path.split('/')
    const title = parts.at(-1) === 'song.js' && parts.length > 1 ? parts.at(-2) : parts.at(-1).replace(/\.(js|strudel)$/, '')
    return {code, title, from: describe(src)}
  }
  const res = await fetcher(rawUrl(src), {...opts, headers: {accept: 'application/vnd.github+json'}})
  const gist = JSON.parse(await text(res))
  const files = Object.values(gist?.files ?? {}) as {filename: string, content?: string, truncated?: boolean, size?: number}[]
  const file = src.file ? files.find(f => f.filename === src.file) : files.find(f => /\.(js|strudel)$/.test(f.filename)) ?? files[0]
  if (!file) throw new Error(src.file ? `The gist has no file called ${src.file}.` : 'The gist is empty.')
  if (file.truncated || typeof file.content !== 'string' || file.content.length > MAX) throw new Error('That file is too big to be a song.')
  return {code: file.content, title: file.filename.replace(/\.(js|strudel)$/, ''), from: describe(src)}
}
