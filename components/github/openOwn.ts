'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Open a song from one of the person's connected repositories. Only files in
// repositories owned by the signed-in login with zero security warnings open
// straight away; collaborator repos, sync conflicts and flagged code ask first.
import {toast} from 'sonner'
import {listRepos} from '../../lib/github/repos'
import {savedIdentity} from '../../lib/github/prefs'
import {fetchOwnSong, type FileRef} from '../../lib/github/sync'
import {gitBlobSha, linkFor, linkedId, setLink} from '../../lib/github/linked'
import {createLocal, getLocal, isLocal, putLocal} from '../../lib/storage/localSongs'
import {validateSong} from '../../lib/song/validateSong'

export type OpenOwnOptions = {
  conflict?: boolean
  onReview?: (song: {code: string, title: string, from: string}) => void
}

export async function openOwnSong(file: FileRef, open: (id: string) => unknown, opts: OpenOwnOptions = {}) {
  const id = toast.loading('Opening from GitHub…', {description: `${file.owner}/${file.repo}/${file.path}`})
  try {
    const {code, link} = await fetchOwnSong(await listRepos(), file)
    const title = file.path.split('/').at(-1)?.replace(/\.js$/, '') || 'song'
    const v = await validateSong(code, title)
    if (!v.ok) throw new Error(v.errors.join(' '))
    const me = savedIdentity()?.login?.toLowerCase()
    const ownRepo = !!me && file.owner.toLowerCase() === me
    if ((opts.conflict || !ownRepo || v.warnings.length > 0) && opts.onReview) {
      toast.dismiss(id)
      opts.onReview({code, title, from: `${file.owner}/${file.repo}`})
      return
    }
    const existing = linkedId(link)
    if (existing && isLocal(existing) && getLocal(existing) != null) {
      const old = linkFor(existing)
      // Untouched since the last sync: take GitHub's newer version.
      if (old.blob !== link.blob && await gitBlobSha(getLocal(existing)) === old.blob) { putLocal(existing, code); setLink(existing, link) }
      toast.dismiss(id)
      return open(existing)
    }
    const created = createLocal(code)
    setLink(created, link)
    toast.dismiss(id)
    return open(created)
  } catch (e) {
    toast.error("Can't open that song from GitHub", {id, description: String(e?.message ?? e)})
  }
}
