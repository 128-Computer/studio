// SPDX-License-Identifier: AGPL-3.0-or-later
// Saving a song to a linked file without losing anyone's work. Before a write
// it reads the file's blob on the branch head; if that isn't the blob this
// browser last saved, it stops and reports a conflict. The commit then builds
// on that exact head and the ref moves without force, so a change that lands
// in between refuses the update instead of being overwritten.
import {request, saveFiles, type RepoFile, type Saved} from './client.ts'
import {validRef} from './links.ts'
import {readRef} from './validate.ts'
import {contentsPath, findRepo, readFileSha, type Repo} from './repos.ts'
import {gitBlobSha, setLink, type Link} from './linked.ts'

export type FileRef = {owner: string, repo: string, branch: string, path: string}
export type Conflict = {kind: 'conflict', reason: 'changed' | 'exists' | 'deleted', remote: string | null, head: string | null}
export type Pushed = {kind: 'saved', link: Link, saved: Saved}

const enc = encodeURIComponent
const refPath = (t: FileRef) => `/repos/${enc(t.owner)}/${enc(t.repo)}/git/ref/heads/${t.branch.split('/').map(enc).join('/')}`

// The branch head, or null for a repository with no commits yet.
export async function headOf(t: FileRef): Promise<string | null> {
  if (!validRef(t.branch)) throw new Error('Bad branch name.')
  const res = await request(refPath(t), {allow: [404, 409]})
  if (res.status === 409) return null
  if (res.status === 404) throw new Error(`There is no branch called ${t.branch} in ${t.owner}/${t.repo}.`)
  return readRef(res.json)
}

export async function remoteFile(t: FileRef, head: string | null) {
  if (!head) return null
  const res = await request(contentsPath(t.owner, t.repo, t.path, head), {allow: [404]})
  return res.status === 404 ? null : readFileSha(res.json)
}

export async function pushSong(id: string, t: FileRef, {code, title, extra = [], expect, force = false}:
  {code: string, title: string, extra?: RepoFile[], expect: string | null, force?: boolean}): Promise<Pushed | Conflict> {
  const files = [{path: t.path, content: code}, ...extra]
  for (let attempt = 0; ; attempt++) {
    const head = await headOf(t)
    const remote = (await remoteFile(t, head))?.sha ?? null
    if (!force && remote !== expect) return {kind: 'conflict', reason: !expect ? 'exists' : !remote ? 'deleted' : 'changed', remote, head}
    const message = `${remote ? 'Update' : 'Save'} ${title || t.path.split('/').at(-1)} from 128.computer`
    try {
      const saved = await saveFiles({owner: t.owner, repo: t.repo, branch: t.branch, files, message, parent: head ?? undefined})
      const link: Link = {owner: t.owner, repo: t.repo, branch: t.branch, path: t.path, commit: saved.sha, blob: await gitBlobSha(code), savedAt: Date.now()}
      setLink(id, link)
      return {kind: 'saved', link, saved}
    } catch (e) {
      if (e?.code !== 'moved' || attempt >= 2) throw e
    }
  }
}

// "Keep both": the first free <name>-copy.js, <name>-copy-2.js… beside it.
export async function freeCopyPath(t: FileRef) {
  const head = await headOf(t)
  const base = t.path.replace(/\.js$/, '')
  for (let n = 1; n <= 20; n++) {
    const path = `${base}-copy${n > 1 ? '-' + n : ''}.js`
    if (!await remoteFile({...t, path}, head)) return path
  }
  throw new Error('Too many copies of this song already. Rename it first.')
}

// The person's own song from a repository they connected: read through the
// API (private repositories work too) at the branch head.
export async function fetchOwnSong(repos: Repo[], t: FileRef): Promise<{code: string, link: Link}> {
  const known = findRepo(repos, t.owner, t.repo)
  if (!known) throw new Error(`${t.owner}/${t.repo} isn't one of your connected repositories.`)
  const file = {...t, owner: known.owner, repo: known.repo}
  const head = await headOf(file)
  const remote = await remoteFile(file, head)
  if (!remote) throw new Error(`${t.path} isn't on ${t.branch} any more.`)
  if (remote.content == null) throw new Error('That file is too big to be a song.')
  if (await gitBlobSha(remote.content) !== remote.sha) throw new Error('GitHub sent a file that does not match its SHA.')
  return {code: remote.content, link: {...file, commit: head, blob: remote.sha, savedAt: Date.now()}}
}
