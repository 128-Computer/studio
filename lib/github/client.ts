// SPDX-License-Identifier: AGPL-3.0-or-later
// One-click GitHub through a GitHub App. The person authorizes the app, the
// token function at /api/github swaps the code for a short-lived user token
// and seals the session in an HttpOnly cookie. JS keeps only a memory copy
// of the access token, and asks the function for it again after a reload.
import {useSyncExternalStore} from 'react'
import {AUTH_PATH, CALLBACK_PATH, GITHUB_CLIENT_ID, LIMITS, ONE_CLICK} from './config.ts'
import {githubLink, safeSegments, validRef} from './links.ts'
import {readCommit, readIdentity, readRef, readSha, readThread, readToken, type Identity, type Token} from './validate.ts'
import {onPrefsChange, rememberIdentity, savedIdentity} from './prefs.ts'

const API = 'https://api.github.com'
const PENDING = '128.github.pending'
const MAX_REPLY = 1_000_000

type State = {identity: Identity | null, busy: boolean}
let token: Token | null = null
let refreshing: Promise<string | null> | null = null
let state: State = {identity: null, busy: false}
const listeners = new Set<() => void>()
const emit = (patch: Partial<State>) => { state = {...state, ...patch}; for (const l of listeners) l() }

export function subscribe(fn: () => void) {
  listeners.add(fn)
  if (listeners.size === 1 && typeof window !== 'undefined') state = {...state, identity: ONE_CLICK ? savedIdentity() : null}
  const off = onPrefsChange(() => {
    const identity = ONE_CLICK ? savedIdentity() : null
    if (identity?.login !== state.identity?.login) token = null
    emit({identity})
  })
  return () => { listeners.delete(fn); off() }
}
export const getState = () => state
const SERVER: State = {identity: null, busy: false}
export const useGitHub = () => useSyncExternalStore(subscribe, getState, () => SERVER)
// A remembered login is only a hint until the session refreshes.
export const hasLiveToken = () => ONE_CLICK && !!token && token.expiresAt > Date.now() + 60_000
export const isConnected = () => ONE_CLICK && (!!token || !!savedIdentity())

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)))

const safeReturnTo = (path: string) => {
  if (typeof path !== 'string' || !/^\/(?![/\\])/.test(path)) return '/'
  try {
    const u = new URL(path, location.origin)
    return u.origin === location.origin ? u.pathname + u.search + u.hash : '/'
  } catch { return '/' }
}

export async function connect(returnTo = location.pathname + location.search + location.hash) {
  if (!ONE_CLICK) throw new Error('GitHub sign-in is not set up on this site.')
  const verifier = random(48)
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  const st = random(24)
  sessionStorage.setItem(PENDING, JSON.stringify({state: st, verifier, returnTo: safeReturnTo(returnTo), at: Date.now()}))
  const q = new URLSearchParams({client_id: GITHUB_CLIENT_ID, redirect_uri: location.origin + CALLBACK_PATH, state: st, code_challenge: challenge, code_challenge_method: 'S256', allow_signup: 'true'})
  location.assign('https://github.com/login/oauth/authorize?' + q)
}

// The cookie is shared by tabs, and each refresh token is single-use.
// Serialize exchanges so a waiting tab sends the latest cookie.
function auth(action: 'token' | 'refresh' | 'logout', body?: object) {
  const send = () => exchange(action, body)
  return globalThis.navigator?.locks ? navigator.locks.request('128.github.session', send) : send()
}

async function exchange(action: 'token' | 'refresh' | 'logout', body?: object) {
  const res = await fetch(`${AUTH_PATH}/${action}`, {method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: {'content-type': 'application/json'}, body: JSON.stringify(body ?? {})})
  if (action === 'logout') return null
  if (res.status === 401) return null
  if (!res.ok) throw new Error(res.status === 404 ? 'The GitHub sign-in service is not running on this site.' : `GitHub sign-in failed (${res.status}).`)
  return readToken(await res.json())
}

// Run on the callback page. Returns where to go next.
export async function handleCallback(href = location.href) {
  const url = new URL(href)
  let pending: {state: string, verifier: string, returnTo: string, at: number} | null = null
  try { pending = JSON.parse(sessionStorage.getItem(PENDING)) } catch {}
  sessionStorage.removeItem(PENDING)
  if (url.searchParams.get('error')) throw new Error(url.searchParams.get('error_description') || 'GitHub sign-in was cancelled.')
  const code = url.searchParams.get('code'), st = url.searchParams.get('state')
  if (!pending || !code || !st || st !== pending.state || Date.now() - pending.at > 10 * 60_000 || !/^[\w-]{1,100}$/.test(code)) {
    throw new Error('That sign-in link expired or did not start here. Try connecting again.')
  }
  const t = await auth('token', {code, verifier: pending.verifier, redirect_uri: location.origin + CALLBACK_PATH})
  if (!t) throw new Error('GitHub did not accept the sign-in. Try connecting again.')
  token = t
  await loadIdentity()
  return safeReturnTo(pending.returnTo)
}

export async function accessToken(): Promise<string | null> {
  if (!ONE_CLICK) return null
  if (token && token.expiresAt - Date.now() > 60_000) return token.token
  refreshing ??= auth('refresh').then(t => {
    token = t
    if (!t) rememberIdentity(null)
    return t?.token ?? null
  }).finally(() => { refreshing = null })
  return refreshing
}

export async function disconnect() {
  token = null
  rememberIdentity(null)
  emit({identity: null})
  await auth('logout').catch(() => {})
}

type Init = {method?: string, body?: unknown, allow?: number[]}
export type Reply = {status: number, json: any}
export const request = (path: string, init?: Init): Promise<Reply> => gh(path, init)
async function gh(path: string, {method = 'GET', body, allow = []}: Init = {}) {
  const t = await accessToken()
  if (!t) throw Object.assign(new Error('Connect GitHub first.'), {code: 'signed-out'})
  const res = await fetch(API + path, {method, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store',
    headers: {authorization: 'Bearer ' + t, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(body ? {'content-type': 'application/json'} : {})},
    body: body ? JSON.stringify(body) : undefined})
  if (Number(res.headers.get('content-length')) > MAX_REPLY) throw new Error('GitHub sent a reply too large to read.')
  const text = await res.text()
  if (text.length > MAX_REPLY) throw new Error('GitHub sent a reply too large to read.')
  let json: any = null
  try { json = text ? JSON.parse(text) : null } catch {}
  if (res.ok || allow.includes(res.status)) return {status: res.status, json}
  if (res.status === 401) { token = null; throw new Error('GitHub signed you out. Connect again.') }
  const why = typeof json?.message === 'string' ? json.message.slice(0, 200) : ''
  if (res.status === 403 || res.status === 404) throw Object.assign(new Error(`GitHub refused (${res.status}). Is the 128.computer app installed on that repository?${why ? ' ' + why : ''}`), {code: 'not-installed'})
  throw new Error(`GitHub answered ${res.status}.${why ? ' ' + why : ''}`)
}

export async function loadIdentity() {
  const {json} = await gh('/user')
  const identity = readIdentity(json)
  emit({identity})
  rememberIdentity(identity)
  return identity
}

export type RepoFile = {path: string, content: string | Blob}
const slug = (s: string) => encodeURIComponent(s)
const repoPath = (owner: string, repo: string) => `/repos/${slug(owner)}/${slug(repo)}`

async function base64(content: string | Blob) {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : new Uint8Array(await content.arrayBuffer())
  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(out)
}

export function checkFiles(files: RepoFile[]) {
  if (!files.length) throw new Error('Nothing to save.')
  if (files.length > LIMITS.files + 1) throw new Error(`Save at most ${LIMITS.files} samples with a song.`)
  let total = 0
  const seen = new Set<string>()
  for (const f of files) {
    const parts = f.path.split('/')
    if (!f.path || f.path.length > 400 || !safeSegments(parts) || parts.some(p => !p) || seen.has(f.path)) throw new Error('Bad file path: ' + f.path)
    seen.add(f.path)
    const size = typeof f.content === 'string' ? new TextEncoder().encode(f.content).length : f.content.size
    if (f.path.endsWith('.js') && size > LIMITS.song) throw new Error('The song is over 500 KB.')
    if (size > LIMITS.file) throw new Error(`${f.path} is over 8 MB.`)
    total += size
  }
  if (total > LIMITS.total) throw new Error('Keep a song and its samples under 30 MB.')
}

export type Saved = {sha: string, path: string, link: string, branchLink: string, commitUrl: string}

// Writes every file in one commit on the branch with the git data API.
// With `parent`, the commit builds on exactly that head, and a branch that
// moved since then refuses the update (code 'moved') instead of losing work.
export const moved = () => Object.assign(new Error('The branch changed on GitHub while saving. Try again.'), {code: 'moved'})
export async function saveFiles({owner, repo, branch, files, message, parent: expected}: {owner: string, repo: string, branch: string, files: RepoFile[], message: string, parent?: string}): Promise<Saved> {
  checkFiles(files)
  if (!validRef(branch)) throw new Error('Bad branch name.')
  const r = repoPath(owner, repo), head = `/git/ref/heads/${branch.split('/').map(slug).join('/')}`
  emit({busy: true})
  try {
    let ref = await gh(r + head, {allow: [404, 409]})
    let rest = files
    if (ref.status !== 200) {
      // An empty repository has no branch for the git data API yet; the
      // contents API makes its first commit.
      if (ref.status === 404) throw new Error(`There is no branch called ${branch} in ${owner}/${repo}.`)
      const [first, ...others] = files
      await gh(`${r}/contents/${first.path.split('/').map(slug).join('/')}`, {method: 'PUT', body: {message, content: await base64(first.content), branch}})
      ref = await gh(r + head)
      rest = others
    }
    let parent = readRef(ref.json)
    if (expected && rest === files && parent !== expected) throw moved()
    if (rest.length) {
      const baseTree = readCommit((await gh(`${r}/git/commits/${parent}`)).json).tree
      const tree = []
      for (const f of rest) {
        const sha = readSha((await gh(`${r}/git/blobs`, {method: 'POST', body: {content: await base64(f.content), encoding: 'base64'}})).json, 'file')
        tree.push({path: f.path, mode: '100644', type: 'blob', sha})
      }
      const treeSha = readSha((await gh(`${r}/git/trees`, {method: 'POST', body: {base_tree: baseTree, tree}})).json, 'tree')
      parent = readCommit((await gh(`${r}/git/commits`, {method: 'POST', body: {message, tree: treeSha, parents: [parent]}})).json).sha
      const updated = await gh(`${r}/git/refs/heads/${branch.split('/').map(slug).join('/')}`, {method: 'PATCH', body: {sha: parent, force: false}, allow: [422]})
      if (updated.status === 422) throw moved()
      readRef(updated.json)
    }
    const path = files[0].path
    return {sha: parent, path, link: githubLink(owner, repo, parent, path), branchLink: githubLink(owner, repo, branch, path),
      commitUrl: `https://github.com/${owner}/${repo}/commit/${parent}`}
  } finally { emit({busy: false}) }
}

const text = (s: string, max: number) => String(s ?? '').slice(0, max)

export async function openIssue({owner, repo, title, body}: {owner: string, repo: string, title: string, body: string}) {
  return readThread((await gh(repoPath(owner, repo) + '/issues', {method: 'POST', body: {title: text(title, 200), body: text(body, 20_000)}})).json)
}

export async function openPullRequest({owner, repo, title, body, head, base}: {owner: string, repo: string, title: string, body: string, head: string, base: string}) {
  if (!/^[\w.-]+(:[\w./-]+)?$/.test(head) || !validRef(base)) throw new Error('Bad branch for the pull request.')
  return readThread((await gh(repoPath(owner, repo) + '/pulls', {method: 'POST', body: {title: text(title, 200), body: text(body, 20_000), head, base}})).json)
}
