// SPDX-License-Identifier: AGPL-3.0-or-later
// A song's address is independent of how the recipient wants to open it.
import {parseGitHubPath, sharedGitHubSource, studioPath, type GitHubSource} from './githubSource.ts'
import {encodeShare} from './shareCodec.ts'

export const views = ['p', 'r', 'embed', 'poster'] as const
export type SongView = typeof views[number]
export type SongSource =
  | {kind: 'library', slug: string}
  | {kind: 'snapshot', hash: string}
  | GitHubSource

export function parseSongPath(pathname: string, hash = '') {
  const match = /^\/(p|r|embed|poster)\/(.+?)\/?$/.exec(pathname)
  if (!match) return null
  const view = match[1] as SongView, key = match[2]
  let source: SongSource
  if (key === 'snapshot') {
    if (!hash.startsWith('#') || !/[#&](s|r)=[A-Za-z0-9_-]+(?:&|$)/.test(hash)) return null
    source = {kind: 'snapshot', hash}
  } else {
    const remote = sharedGitHubSource(pathname)
    if (remote) source = remote
    else if (/^[\w-]+$/.test(key)) source = {kind: 'library', slug: key}
    else return null
  }
  return {view, source}
}

export function songPath(view: SongView, source: SongSource) {
  const key = source.kind === 'library' ? source.slug
    : source.kind === 'snapshot' ? 'snapshot' + source.hash
    : source.kind === 'gist' && !source.file ? source.id : studioPath(source).slice(1)
  return '/' + view + '/' + key
}

// Existing GitHub links still open the editor. Use the same source for new links.
export function editorSource(pathname: string) {
  const route = parseSongPath(pathname)
  if (route?.view !== 'r') return parseGitHubPath(pathname)
  const {source} = route
  return source.kind === 'repo' || source.kind === 'gist' ? source : null
}

export function playerLink(url: string) {
  const u = new URL(url)
  const source = parseGitHubPath(u.pathname)
  return source ? u.origin + songPath('p', source) : url
}

export async function snapshot(code: string, title: string): Promise<SongSource> {
  const link = await encodeShare(code, title, '')
  return {kind: 'snapshot', hash: link.slice(link.indexOf('#'))}
}
