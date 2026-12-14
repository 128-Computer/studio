// SPDX-License-Identifier: AGPL-3.0-or-later
// Saving to the person's own GitHub repository without any server: build the
// prefilled "new file" page on github.com and the /gh/ link that opens it.

import {SITE_URL} from '../site.ts'
import {folderSlug} from '../storage/folderPath.ts'
import type {PrivateSound} from '../storage/project.ts'

export type RepoTarget = {owner: string, repo: string, branch: string, folder: string}

const NAME = /^[A-Za-z0-9_.-]{1,100}$/
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const REF = /^[A-Za-z0-9_./-]{1,200}$/
const SEGMENT = /^[\w.@ -]+$/
// GitHub's front end refuses request lines much longer than this.
export const MAX_URL = 8000

const segments = (path: string) => path.split('/').filter(Boolean)
export const safeSegments = (parts: string[]) => parts.every(p => p !== '.' && p !== '..' && SEGMENT.test(p))
const enc = (path: string) => segments(path).map(encodeURIComponent).join('/')

export function cleanFolder(folder: string | null | undefined) {
  const parts = segments(String(folder ?? '').trim())
  return parts.length && safeSegments(parts) ? parts.join('/') : parts.length ? null : ''
}

export function validRef(ref: string) {
  return REF.test(ref) && !ref.split('/').some(p => !p || p === '.' || p === '..') && !ref.includes('..')
}

// Accepts "owner/repo", "https://github.com/owner/repo" or "owner/repo/tree/branch".
export function parseRepo(input: string, folder = 'songs', branch = 'main'): RepoTarget | null {
  let text = String(input ?? '').trim().replace(/\.git$/, '')
  text = text.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
  const parts = segments(text)
  if (parts.length < 2) return null
  const [owner, repo] = parts
  if (parts[2] === 'tree' && parts[3]) branch = parts[3]
  const dir = cleanFolder(folder)
  branch = String(branch ?? '').trim() || 'main'
  if (!OWNER.test(owner) || !NAME.test(repo) || repo === '.' || repo === '..' || dir == null || !validRef(branch)) return null
  return {owner, repo, branch, folder: dir}
}

const slugify = (text: string) => { const s = folderSlug(text); return s === 'folder' && !/folder/i.test(text) ? '' : s }
export const songSlug = (title: string, fallback = 'song') => slugify(title || '') || slugify(String(fallback).replace(/^(my-|fs:)/, '')) || 'song'

export const songPath = (t: Pick<RepoTarget, 'folder'>, slug: string) => (t.folder ? t.folder + '/' : '') + slug + '.js'

const repoUrl = (t: RepoTarget) => `https://github.com/${t.owner}/${t.repo}`

export function newFileUrl(t: RepoTarget, slug: string, code?: string) {
  const q = 'filename=' + encodeURIComponent(songPath(t, slug)) + (code == null ? '' : '&value=' + encodeURIComponent(code))
  return `${repoUrl(t)}/new/${enc(t.branch)}?${q}`
}

export const uploadUrl = (t: RepoTarget) => `${repoUrl(t)}/upload/${enc(t.branch)}${t.folder ? '/' + enc(t.folder) : ''}`
export const fileUrl = (t: RepoTarget, slug: string) => `${repoUrl(t)}/blob/${enc(t.branch)}/${enc(songPath(t, slug))}`

// A branch link follows later edits; a commit SHA never changes.
export function githubLink(owner: string, repo: string, ref: string, path: string, site = SITE_URL) {
  const parts = segments(String(path ?? ''))
  if (!OWNER.test(owner) || !NAME.test(repo) || !validRef(ref) || !parts.length || !safeSegments(parts) || !parts.at(-1).endsWith('.js')) {
    throw new Error('githubLink(owner, repo, ref, path) needs a GitHub owner, repository, branch or commit, and a path to a .js file')
  }
  return `${site.replace(/\/$/, '')}/gh/${owner}/${repo}/${ref.split('/').map(encodeURIComponent).join('/')}/${parts.map(encodeURIComponent).join('/')}`
}

export type SavePlan = {url: string, prefilled: boolean, path: string, link: string, uploadUrl: string | null}

// The page to open. Too long for GitHub: open it with only the file name and
// have the person paste the code, which the caller copies to the clipboard.
export function planSave(t: RepoTarget, code: string, title: string, {fallbackSlug = 'song', hasSamples = false, site = SITE_URL} = {}): SavePlan {
  const slug = songSlug(title, fallbackSlug)
  const full = newFileUrl(t, slug, code)
  const prefilled = full.length <= MAX_URL
  return {
    url: prefilled ? full : newFileUrl(t, slug),
    prefilled,
    path: songPath(t, slug),
    link: githubLink(t.owner, t.repo, t.branch, songPath(t, slug), site),
    uploadUrl: hasSamples ? uploadUrl(t) : null,
  }
}

export const avatarFor = (owner: string) => OWNER.test(owner) ? `https://avatars.githubusercontent.com/${owner}?size=64` : null

export const soundUploadKey = (s: PrivateSound) => s.plain ? s.name : `${s.bank}_${s.name}`

export function dedupeSounds(sounds: PrivateSound[]): PrivateSound[] {
  const seen = new Set<string>()
  const out: PrivateSound[] = []
  for (const s of sounds) {
    const key = soundUploadKey(s)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
  }
  return out
}

export function withGitHubSamples(code: string, sounds: PrivateSound[], baseUrl: string): string {
  const list = dedupeSounds(sounds)
  if (!list.length) return code
  const map: Record<string, string | string[]> = {}
  for (const s of list) {
    const key = soundUploadKey(s)
    const rel = s.files.map((f, i) => `${key}/${String(i + 1).padStart(4, '0')}.${f.ext}`)
    const val = rel.length === 1 ? rel[0] : rel
    map[`${s.bank}_${s.name}`] = val
    if (s.plain) map[s.name] = val
  }
  const line = `await samples(${JSON.stringify(map)}, ${JSON.stringify(baseUrl)}) // 128-github-samples`
  if (/^[^\n]*\/\/ 128-github-samples$/m.test(code)) {
    return code.replace(/^[^\n]*\/\/ 128-github-samples$/m, line)
  }
  if (code.includes(baseUrl)) return code
  const lines = code.split('\n')
  let at = 0
  while (at < lines.length && (!lines[at].trim() || lines[at].startsWith('//') || /^\s*setcp[ms]\s*\(/.test(lines[at]))) at++
  lines.splice(at, 0, line)
  return lines.join('\n')
}
