// SPDX-License-Identifier: AGPL-3.0-or-later
// One entry point for the Share sheet and window.oneTwentyEight: commit directly when
// one-click GitHub is connected, otherwise plan GitHub's own prefilled page.
import type {PrivateSound} from '../storage/project.ts'
import {dedupeSounds, planSave, songSlug, songPath, soundUploadKey, withGitHubSamples, type RepoTarget, type SavePlan} from './links.ts'
export {dedupeSounds, withGitHubSamples}
import {isConnected, type RepoFile, type Saved} from './client.ts'
import {linkFor, sameFile} from './linked.ts'
import {freeCopyPath, pushSong, type Conflict, type FileRef} from './sync.ts'
import {suggestedSounds} from '../storage/project.ts'
import {projectSounds as browserSounds} from '../storage/userSamples.ts'
import {projectSounds as folderSounds} from '../storage/folder.ts'

// Sounds from this browser or the open folder that the song names. Library
// packs and Strudel sets are already online and need no upload.
export const localSamplesIn = (code: string) => dedupeSounds(suggestedSounds(code, [...folderSounds(), ...browserSounds()]))

export type SaveResult = ({mode: 'commit'} & Saved & {sampleBase: string | null, file: FileRef, code: string})
  | ({mode: 'page'} & SavePlan)
  | {mode: 'conflict', reason: Conflict['reason'], remote: string | null, file: FileRef}

export const sampleFiles = (t: RepoTarget, sounds: PrivateSound[]): RepoFile[] => dedupeSounds(sounds).flatMap(s => {
  const key = soundUploadKey(s)
  return s.files.map((f, i) => ({path: `${t.folder ? t.folder + '/' : ''}samples/${key}/${String(i + 1).padStart(4, '0')}.${f.ext}`, content: f.blob}))
})

// Connected, the song stays linked to its file (lib/github/linked.ts), so a
// later save updates the same file. A file that isn't the version this song
// last saved is never replaced: the result is a conflict. Pass `expect` (the
// remote blob the person agreed to replace) to overwrite, or `copy` to save
// beside it under a new name.
export async function saveSong(t: RepoTarget | null, {code, title, fallbackSlug = 'song', samples = [], id = fallbackSlug, file: given, expect, copy = false}:
  {code: string, title: string, fallbackSlug?: string, samples?: PrivateSound[], id?: string, file?: FileRef, expect?: string | null, copy?: boolean}): Promise<SaveResult> {
  const uniqueSamples = dedupeSounds(samples)
  if (isConnected()) {
    const link = linkFor(id)
    let file: FileRef = given ?? (t ? {owner: t.owner, repo: t.repo, branch: t.branch, path: songPath(t, songSlug(title, fallbackSlug))} : link)
    if (!file) throw new Error('Choose a repository first.')
    let want = expect !== undefined ? expect : link && sameFile(link, file) ? link.blob : null
    if (copy) { file = {...file, path: await freeCopyPath(file)}; want = null }
    const folder = file.path.split('/').slice(0, -1).join('/')
    const extra = sampleFiles({owner: file.owner, repo: file.repo, branch: file.branch, folder}, uniqueSamples)
    const enc = encodeURIComponent
    const branchBase = `https://raw.githubusercontent.com/${enc(file.owner)}/${enc(file.repo)}/${file.branch.split('/').map(enc).join('/')}/${folder ? folder.split('/').map(enc).join('/') + '/' : ''}samples/`
    const savedCode = extra.length ? withGitHubSamples(code, uniqueSamples, branchBase) : code
    const r = await pushSong(id, file, {code: savedCode, title, extra, expect: want})
    if (r.kind === 'conflict') return {mode: 'conflict', reason: r.reason, remote: r.remote, file}
    const sampleBase = extra.length ? `https://raw.githubusercontent.com/${enc(file.owner)}/${enc(file.repo)}/${r.saved.sha}/${folder ? folder.split('/').map(enc).join('/') + '/' : ''}samples/` : null
    return {mode: 'commit', ...r.saved, sampleBase, file, code: savedCode}
  }
  if (!t) throw new Error('Choose a repository first.')
  return {mode: 'page', ...planSave(t, code, title, {fallbackSlug, hasSamples: uniqueSamples.length > 0})}
}
