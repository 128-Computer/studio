import {useCallback} from 'react'
import {toast} from 'sonner'
import type {Song} from '../../lib/contracts'
import {copyLater, canNativeShare} from '../../lib/share'
import {downloadCode, downloadBlob, renderWav, renderMp3} from '../../lib/exportSong'
import {withFrom} from '../../lib/song/attribution'
import catalog from '../../catalog.json'
import {embedForUrl} from '../../lib/embed'
import {slugOf} from '../../lib/storage/folder'

import {mainOrigin} from '../../lib/guest'
import {localSamplesIn} from '../../lib/github/save'
import {songPath, snapshot, type SongSource, type SongView} from '../../lib/songLinks'

type Input = {code: string, title: string, published?: string, source?: SongSource}

function address({code, title, published, source}: Input, view: SongView) {
  const url = (s: SongSource) => mainOrigin() + songPath(view, s)
  if (source) return Promise.resolve(url(source))
  if (published && catalog.songs.includes(published)) return Promise.resolve(url({kind: 'library', slug: published}))
  if (localSamplesIn(code).length) toast.warning('This link only includes the code. Export a project ZIP to include local samples.')
  return snapshot(code, title).then(url)
}

async function copyAddress(url: Promise<string>, label: string) {
  try {
    await copyLater(url)
    toast.success(label, {description: (await url).length > 32000 ? 'Some apps cut off long links. Consider saving to GitHub.' : undefined})
  } catch (e) { toast.error("Couldn't copy the link", {description: e.message}) }
}

export function copyListeningLink(input: Promise<Input>) {
  return copyAddress(input.then(s => address(s, 'p')), 'Listening link copied')
}

export function useExport(code: string, slug: string, meta: Song, inLibrary: boolean, tracks: number, disk: string | null, original?: {code: string, source: SongSource}) {
  const published = inLibrary && code === disk ? slug : null
  const source = original && original.code === code ? original.source : null
  const title = meta.title
  const link = useCallback((view: SongView) => address({code, title, published, source}, view), [code, title, published, source])
  const share = useCallback(async (via = 'auto') => {
    const url = link('p')
    if (canNativeShare() && (via === 'sheet' || (via === 'auto' && matchMedia('(hover: none)').matches))) {
      try { await navigator.share({title, text: title + ' on 128.computer', url: await url}) }
      catch (e) { if (e?.name !== 'AbortError') toast.error("Couldn't share", {description: String(e?.message ?? e)}) }
      return
    }
    await copyAddress(url, 'Listening link copied')
  }, [link, title])

  const exportAs = useCallback(kind => {
    const from = inLibrary ? `${location.origin}/s/${slug}` : location.origin
    if (kind === 'js') {
      const name = slugOf(slug)
      downloadCode(code, name, from)
      toast(`Downloaded ${name}.js`)
    } else if (kind === 'copy') navigator.clipboard.writeText(withFrom(code, from)).then(() => toast('Copied the code'))
    else if (kind === 'link') share('copy')
    else if (kind === 'remix-link') copyAddress(link('r'), 'Remix link copied')
    else if (kind === 'poster-link') copyAddress(link('poster'), 'Poster link copied')
    else if (kind === 'poster') {
      const tab = window.open('about:blank', '_blank')
      if (!tab) return toast.error('Allow popups to open the poster.')
      tab.opener = null
      link('poster').then(url => tab.location.replace(url)).catch(e => { tab.close(); toast.error(e.message) })
    } else if (kind === 'embed') {
      const html = link('embed').then(url => embedForUrl(url, title, tracks))
      copyAddress(html, 'Embed code copied')
    } else if (kind === 'wav' || kind === 'mp3') {
      const format = kind.toUpperCase()
      const notice = {className: 'sExport', description: meta.title}
      const id = toast.loading(`Rendering ${format}`, notice)
      const render = kind === 'mp3' ? renderMp3 : renderWav
      let lastPercent = 0
      render(code, {onProgress: fraction => {
        // The final audio buffers still have to be encoded before download.
        const percent = Math.min(99, Math.round(fraction * 100))
        if (percent <= lastPercent) return
        lastPercent = percent
        toast.loading(`Rendering ${format} · ${percent}%`, {
          ...notice, id, className: 'sExport sProgress', style: {'--render-progress': percent + '%'},
        })
      }})
        .then(blob => {
          downloadBlob(blob, slug.replace(/^my-/, '') + '.' + kind)
          toast.success(`Downloaded ${format}`, {...notice, id})
        })
        .catch(e => toast.error("Couldn't render the audio", {id, className: '', description: String(e.message ?? e)}))
    }
  }, [code, slug, title, share, link, inLibrary, tracks])
  return {share, exportAs}
}
