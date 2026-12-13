'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// Open a song from one of the person's connected repositories as their own:
// no trust step, a browser copy linked to the file so saving syncs back.
// Only files in repositories from the installation list get here.
import {toast} from 'sonner'
import {listRepos} from '../../lib/github/repos'
import {fetchOwnSong, type FileRef} from '../../lib/github/sync'
import {gitBlobSha, linkFor, linkedId, setLink} from '../../lib/github/linked'
import {createLocal, getLocal, isLocal, putLocal} from '../../lib/storage/localSongs'
import {validateSong} from '../../lib/song/validateSong'

export async function openOwnSong(file: FileRef, open: (id: string) => unknown) {
  const id = toast.loading('Opening from GitHub…', {description: `${file.owner}/${file.repo}/${file.path}`})
  try {
    const {code, link} = await fetchOwnSong(await listRepos(), file)
    const existing = linkedId(link)
    if (existing && isLocal(existing) && getLocal(existing) != null) {
      const old = linkFor(existing)
      // Untouched since the last sync: take GitHub's newer version.
      if (old.blob !== link.blob && await gitBlobSha(getLocal(existing)) === old.blob) { putLocal(existing, code); setLink(existing, link) }
      toast.dismiss(id)
      return open(existing)
    }
    const v = await validateSong(code, file.path.split('/').at(-1).replace(/\.js$/, ''))
    if (!v.ok) throw new Error(v.errors.join(' '))
    const created = createLocal(code)
    setLink(created, link)
    toast.dismiss(id)
    return open(created)
  } catch (e) {
    toast.error("Can't open that song from GitHub", {id, description: String(e?.message ?? e)})
  }
}
