import {useCallback} from 'react'
import {toast} from 'sonner'
import type {Song} from '../../lib/contracts'
import {shareUrl, copyLater, canNativeShare} from '../../lib/share'
import {downloadCode, downloadBlob, renderWav, renderMp3} from '../../lib/exportSong'
import {withFrom} from '../../lib/song/attribution'
import {embedHtml} from '../../lib/embed'
import {slugOf} from '../../lib/storage/folder'

export function useExport(code: string, slug: string, meta: Song, inLibrary: boolean, tracks: number, disk: string | null) {
  // Crawlers can read a published page. Never drop edits or send private source to a server.
  const published = process.env.NODE_ENV === 'production' && inLibrary && code === disk
  const share = useCallback(async (via = 'auto') => {
    const title = meta.title
    const url = published ? location.origin + '/s/' + slug : shareUrl(code, title)
    if (canNativeShare() && (via === 'sheet' || (via === 'auto' && matchMedia('(hover: none)').matches))) {
      try { await navigator.share({title, text: title + ' on 128.computer', url: await url}) }
      catch (e) { if (e?.name !== 'AbortError') toast.error("Couldn't share", {description: String(e?.message ?? e)}) }
      return
    }
    try { await copyLater(url) } catch { return toast.error("Couldn't copy the link") }
    const long = !published && (await url).length > 32000
    toast.success(`Copied a link to ${title}`, {description: published ? 'This link opens the published song.' : 'The whole song is in the link, so it opens anywhere and nothing is uploaded.' + (long ? ' It\'s a long link, so some apps may cut it off. If it won\'t open, send the .js file.' : ''),
      action: canNativeShare() && via !== 'copy' ? {label: 'Share…', onClick: () => share('sheet')} : undefined})
  }, [code, meta.title, published, slug])
  // Export menu: the code as a file or on the clipboard, a link, or the audio.
  const exportAs = useCallback(kind => {
    const from = inLibrary ? `${location.origin}/s/${slug}` : location.origin
    if (kind === 'js') {
      const name = slugOf(slug)
      downloadCode(code, name, from)
      toast(`Downloaded ${name}.js`)
    } else if (kind === 'copy') navigator.clipboard.writeText(withFrom(code, from)).then(() => toast('Copied the code'))
    else if (kind === 'link') share('copy')
    else if (kind === 'embed') {
      if (!inLibrary) return toast('Embeds are for library songs', {description: 'Put the song in songs/ and deploy, then its embed code is here. Songs only in this browser can be shared as a link.'})
      const html = embedHtml({origin: location.origin, slug, title: meta.title, tracks})
      navigator.clipboard.writeText(html).then(() => toast.success('Copied the embed code', {description: 'Paste it into your blog. Sites that read oEmbed also accept the song link itself.'})).catch(() => toast.error("Couldn't copy the embed code"))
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
  }, [code, slug, meta.title, share, inLibrary, tracks])
  return {share, exportAs}
}
