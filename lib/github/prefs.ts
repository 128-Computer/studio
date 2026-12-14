// SPDX-License-Identifier: AGPL-3.0-or-later
// Where to save and who is connected. Neither is secret, so both live in
// localStorage. Tokens never do.
import {parseRepo, type RepoTarget} from './links.ts'
import {readIdentity, type Identity} from './validate.ts'

const REPO_KEY = '128.github.repo'
const IDENTITY_KEY = '128.github.identity'
const EVENT = '128-github'

const read = (key: string) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const write = (key: string, value: unknown) => {
  try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)) } catch {}
  if (typeof window !== 'undefined') dispatchEvent(new Event(EVENT))
}
export const onPrefsChange = (fn: () => void) => {
  addEventListener(EVENT, fn)
  addEventListener('storage', fn)
  return () => { removeEventListener(EVENT, fn); removeEventListener('storage', fn) }
}

export function savedRepo(): RepoTarget | null {
  const v = read(REPO_KEY)
  return v && typeof v === 'object' ? parseRepo(`${v.owner}/${v.repo}`, v.folder, v.branch) : null
}
export const rememberRepo = (t: RepoTarget | null) => write(REPO_KEY, t && {owner: t.owner, repo: t.repo, branch: t.branch, folder: t.folder})

export function savedIdentity(): Identity | null {
  const v = read(IDENTITY_KEY)
  try { return v ? readIdentity({login: v.login, avatar_url: v.avatar, html_url: v.profile}) : null } catch { return null }
}
export const rememberIdentity = (i: Identity | null) => write(IDENTITY_KEY, i && {login: i.login, avatar: i.avatar, profile: i.profile})
