// SPDX-License-Identifier: AGPL-3.0-or-later
// Submit a song to 128-Computer/community, open-authoring style: fork the
// repository to the person's account (or reuse their fork), add
// songs/<slug>/ on a new branch, and open a pull request with the template.
import {openPullRequest, request, saveFiles, type RepoFile} from './client.ts'
import {githubLink, songSlug} from './links.ts'
import {isSha, readRef} from './validate.ts'
import {COMMUNITY} from '../githubSource.ts'
import type {PrivateSound} from '../storage/project.ts'

export const COMMUNITY_URL = `https://github.com/${COMMUNITY.owner}/${COMMUNITY.repo}`
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const NAME = /^[A-Za-z0-9_.-]{1,100}$/
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const enc = encodeURIComponent
const BASE = 'main'

export const communitySlug = (title: string, id = 'song') => songSlug(title, id).slice(0, 60).replace(/-+$/, '') || 'song'

// Audio goes flat in samples/ so the song can load it from one base URL.
export function communityFiles(slug: string, code: string, {notes = '', sounds = []}: {notes?: string, sounds?: PrivateSound[]} = {}): RepoFile[] {
  const dir = `songs/${slug}/`
  const seen = new Set<string>()
  const unique = sounds.filter(s => {
    const key = (s.plain ? s.name : s.bank + '_' + s.name).replace(/[^\w-]/g, '_')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  let songCode = code
  if (unique.length) {
    const base = samplesBase(slug)
    if (!songCode.includes(base)) {
      const map: Record<string, string | string[]> = {}
      for (const s of unique) {
        const key = (s.plain ? s.name : s.bank + '_' + s.name).replace(/[^\w-]/g, '_')
        const rel = s.files.map((f, i) => `${key}${s.files.length > 1 ? '_' + String(i + 1).padStart(2, '0') : ''}.${String(f.ext).replace(/\W/g, '')}`)
        const val = rel.length === 1 ? rel[0] : rel
        map[`${s.bank}_${s.name}`] = val
        if (s.plain) map[s.name] = val
      }
      const line = `await samples(${JSON.stringify(map)}, ${JSON.stringify(base)})`
      const lines = songCode.split('\n')
      let at = 0
      while (at < lines.length && (!lines[at].trim() || lines[at].startsWith('//') || /^\s*setcp[ms]\s*\(/.test(lines[at]))) at++
      lines.splice(at, 0, line)
      songCode = lines.join('\n')
    }
  }
  const files: RepoFile[] = [{path: dir + 'song.js', content: songCode}]
  if (notes.trim()) files.push({path: dir + 'notes.md', content: notes.trim().slice(0, 20_000) + '\n'})
  for (const s of unique) {
    const key = (s.plain ? s.name : s.bank + '_' + s.name).replace(/[^\w-]/g, '_')
    s.files.forEach((f, i) => files.push({path: `${dir}samples/${key}${s.files.length > 1 ? '_' + String(i + 1).padStart(2, '0') : ''}.${String(f.ext).replace(/\W/g, '')}`, content: f.blob}))
  }
  return files
}

export const samplesBase = (slug: string) => `https://raw.githubusercontent.com/${COMMUNITY.owner}/${COMMUNITY.repo}/${BASE}/songs/${slug}/samples/`

export function suggestUrl({title, link = '', by = ''}: {title: string, link?: string, by?: string}) {
  const q = new URLSearchParams({template: 'suggest.yml', title: `Suggest: ${title}`.slice(0, 200)})
  if (link) q.set('link', link)
  if (by) q.set('by', by.slice(0, 200))
  return `${COMMUNITY_URL}/issues/new?${q}`
}

const line = (s: string) => String(s ?? '').replace(/[\r\n<>]/g, ' ').trim().slice(0, 200)
export function prBody({title, by, studioLink, samples = 0}: {title: string, by: string, studioLink: string, samples?: number}) {
  return `<!-- Sent from 128.computer. One song per pull request; nothing is listed until a maintainer merges it. -->

## The song

- **Title:** ${line(title)}
- **Made by:** ${line(by)}
- **Open it in 128 Computer:** ${studioLink}

## What's in the folder

- [ ] \`song.js\` starts with \`// @title\` and \`// @by\`
- [ ] Any audio it plays is in \`samples/\` and loads from this repository${samples ? ` (${samples} file${samples === 1 ? '' : 's'} included)` : ''}
- [ ] It plays from start to end in 128.computer without errors
- [ ] I made this, or I have the right to share everything in it

## Notes for the reviewer

<!-- Anything unusual: custom voices, Web Audio, long samples. -->

---

<details>
<summary>Reviewer checklist</summary>

- [ ] The **Check songs** run passed. Read every "Read closely" line it printed.
- [ ] Read all of \`song.js\`. It only makes sound: no page, storage, network or 128 Computer access, however it is spelled.
- [ ] Opened it in 128 Computer from the pull request link and listened to the whole song.
- [ ] Samples sound like what the song says they are.
- [ ] Notes and cover are fine to show on the community page.

</details>
`
}

export function readFork(body: unknown, login: string) {
  if (!isObj(body) || !isObj(body.owner) || typeof body.owner.login !== 'string' || !OWNER.test(body.owner.login) || typeof body.name !== 'string' || !NAME.test(body.name)) {
    throw new Error('GitHub sent an unexpected fork.')
  }
  if (body.owner.login.toLowerCase() !== login.toLowerCase()) throw new Error('GitHub made the fork somewhere other than your account.')
  return {owner: body.owner.login as string, repo: body.name as string}
}

export type CheckState = {state: 'none' | 'pending' | 'passed' | 'failed', runs: {name: string, status: string, conclusion: string | null, url: string | null}[]}
export function readChecks(body: unknown): CheckState {
  if (!isObj(body) || !Array.isArray(body.check_runs)) throw new Error('GitHub sent unexpected checks.')
  const runs = body.check_runs.slice(0, 20).filter(isObj).map(r => {
    let url: string | null = null
    try { const u = new URL(String(r.html_url)); if (u.protocol === 'https:' && u.hostname === 'github.com') url = u.href } catch {}
    return {name: String(r.name ?? 'Check').slice(0, 100), status: String(r.status ?? ''), conclusion: typeof r.conclusion === 'string' ? r.conclusion : null, url}
  })
  const state = !runs.length ? 'none' : runs.some(r => r.status !== 'completed') ? 'pending'
    : runs.every(r => ['success', 'neutral', 'skipped'].includes(r.conclusion)) ? 'passed' : 'failed'
  return {state, runs}
}

type Repo = {owner: string, repo: string}
export async function checkStatus(sha: string, target: Repo = COMMUNITY) {
  if (!isSha(sha)) throw new Error('Bad commit.')
  return readChecks((await request(`/repos/${target.owner}/${target.repo}/commits/${sha}/check-runs?per_page=20`)).json)
}

const notInstalled = (fork: {owner: string, repo: string}) => Object.assign(
  new Error(`128.computer can't write to your fork ${fork.owner}/${fork.repo} yet. Install the app on it, then try again.`), {code: 'not-installed', fork})

export type Submitted = {pr: {number: number, url: string}, sha: string, fork: {owner: string, repo: string}, branch: string, studioLink: string}

// Fork the target to the person's account (or reuse their fork), commit the
// files on a new branch, and open a pull request back to the target.
export async function forkAndOpen({target, login, branch, files, title, body, studioPath}: {target: Repo, login: string, branch: string, files: RepoFile[], title: string, body: (studioLink: string) => string, studioPath: string},
  {sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), tries = 6} = {}): Promise<Submitted> {
  if (!OWNER.test(login)) throw new Error('Sign in with GitHub first.')
  const fork = readFork((await request(`/repos/${target.owner}/${target.repo}/forks`, {method: 'POST', body: {default_branch_only: true}})).json, login)
  const ref = `/repos/${enc(fork.owner)}/${enc(fork.repo)}/git/ref/heads/${BASE}`
  // A new fork takes a few seconds to appear; one the app can't see never does.
  let ready = null
  for (let i = 0; i < tries && !ready; i++) {
    const res = await request(ref, {allow: [403, 404, 409]})
    if (res.status === 200) ready = res
    else if (i < tries - 1) await sleep(1000 * (i + 1))
  }
  if (!ready) throw notInstalled(fork)
  await request(`/repos/${enc(fork.owner)}/${enc(fork.repo)}/merge-upstream`, {method: 'POST', body: {branch: BASE}, allow: [403, 404, 409, 422]})
  const head = readRef((await request(ref)).json)
  branch = `${branch}-${Math.random().toString(36).slice(2, 6)}`
  const made = await request(`/repos/${enc(fork.owner)}/${enc(fork.repo)}/git/refs`, {method: 'POST', body: {ref: 'refs/heads/' + branch, sha: head}, allow: [403, 404]})
  if (made.status !== 201 && made.status !== 200) throw notInstalled(fork)
  let saved
  try {
    saved = await saveFiles({owner: fork.owner, repo: fork.repo, branch, files, message: `Add ${title}`, parent: head})
  } catch (e) {
    if (e?.code === 'not-installed') throw notInstalled(fork)
    throw e
  }
  const studioLink = githubLink(fork.owner, fork.repo, branch, studioPath)
  const pr = await openPullRequest({owner: target.owner, repo: target.repo, title: `Add ${title}`, head: `${fork.owner}:${branch}`, base: BASE, body: body(studioLink)})
  return {pr, sha: saved.sha, fork, branch, studioLink}
}

export function submitToCommunity({login, title, by, slug, files, samples = 0}: {login: string, title: string, by: string, slug: string, files: RepoFile[], samples?: number}, opts?: {sleep?: (ms: number) => Promise<unknown>, tries?: number}) {
  return forkAndOpen({target: COMMUNITY, login, branch: `song/${slug}`, files, title, studioPath: `songs/${slug}/song.js`,
    body: studioLink => prBody({title, by, studioLink, samples})}, opts)
}
