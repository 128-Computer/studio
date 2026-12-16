// SPDX-License-Identifier: AGPL-3.0-or-later
// Songs linked to a file on GitHub, StackEdit style: song id → where it was
// last saved and the blob it saved. Not secret, so it lives in localStorage.
// A song is synced when the git blob SHA of its code matches the saved blob.
import {useEffect, useState} from 'react'
import {safeSegments, validRef} from './links.ts'
import {isSha} from './validate.ts'

export type Link = {owner: string, repo: string, branch: string, path: string, commit: string, blob: string, savedAt: number}

const KEY = '128.github.links'
const EVENT = '128-github-links'
const MAX_LINKS = 500
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const NAME = /^[A-Za-z0-9_.-]{1,100}$/

export function readLink(v: unknown): Link | null {
  if (!v || typeof v !== 'object') return null
  const l = v as Record<string, unknown>
  const parts = typeof l.path === 'string' ? l.path.split('/') : []
  if (typeof l.owner !== 'string' || !OWNER.test(l.owner) || typeof l.repo !== 'string' || !NAME.test(l.repo) || l.repo === '.' || l.repo === '..') return null
  if (typeof l.branch !== 'string' || !validRef(l.branch) || !parts.length || !safeSegments(parts) || parts.some(p => !p) || !parts.at(-1).endsWith('.js')) return null
  if (!isSha(l.commit) || !isSha(l.blob)) return null
  return {owner: l.owner, repo: l.repo, branch: l.branch, path: l.path as string, commit: l.commit, blob: l.blob, savedAt: Number(l.savedAt) || 0}
}

function all(): Record<string, Link> {
  let raw: unknown = null
  try { raw = JSON.parse(localStorage.getItem(KEY)) } catch {}
  const out: Record<string, Link> = {}
  if (raw && typeof raw === 'object') for (const [id, v] of Object.entries(raw)) { const l = readLink(v); if (l) out[id] = l }
  return out
}
function save(m: Record<string, Link>) {
  const kept = Object.entries(m).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, MAX_LINKS)
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept))) } catch {}
  if (typeof dispatchEvent === 'function') dispatchEvent(new Event(EVENT))
}

export const linkFor = (id: string | null | undefined): Link | null => id ? all()[id] ?? null : null
export const allLinks = () => all()
export function setLink(id: string, link: Link) {
  const l = readLink(link)
  if (!l) throw new Error('Bad GitHub link.')
  save({...all(), [id]: l})
}
export function unlink(id: string) { const m = all(); delete m[id]; save(m) }
export const sameFile = (a: Pick<Link, 'owner' | 'repo' | 'branch' | 'path'>, b: Pick<Link, 'owner' | 'repo' | 'branch' | 'path'>) =>
  a.owner.toLowerCase() === b.owner.toLowerCase() && a.repo.toLowerCase() === b.repo.toLowerCase() && a.branch === b.branch && a.path === b.path
export const linkedId = (file: Pick<Link, 'owner' | 'repo' | 'branch' | 'path'>) => Object.entries(all()).find(([, l]) => sameFile(l, file))?.[0] ?? null

export function onLinksChange(fn: () => void) {
  addEventListener(EVENT, fn)
  addEventListener('storage', fn)
  return () => { removeEventListener(EVENT, fn); removeEventListener('storage', fn) }
}

// The SHA git gives a file's contents, so it compares directly with GitHub's.
export async function gitBlobSha(text: string) {
  const body = new TextEncoder().encode(text)
  const head = new TextEncoder().encode(`blob ${body.length}\0`)
  const all = new Uint8Array(head.length + body.length)
  all.set(head); all.set(body, head.length)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', all))
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
}

export async function isSynced(code: string, link: Link | null) {
  return !!link && await gitBlobSha(code) === link.blob
}

export function useLink(id: string | null | undefined) {
  const [link, setState] = useState<Link | null>(null)
  useEffect(() => { setState(linkFor(id)); return onLinksChange(() => setState(linkFor(id))) }, [id])
  return link
}

export function useAllLinks() {
  const [links, setLinks] = useState<Record<string, Link>>({})
  useEffect(() => { setLinks(allLinks()); return onLinksChange(() => setLinks(allLinks())) }, [])
  return links
}
