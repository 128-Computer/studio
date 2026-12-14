// SPDX-License-Identifier: AGPL-3.0-or-later
import {looksLikeSong} from './storage/localSongs'
import {songLink} from './songImport'

const TEXT = /^(text\/|application\/(x-)?javascript)/
const ZIP = /\.zip$/i
const NAME = /\.(js|mjs|txt|strudel)$/i
const hasSongFile = dt => [...(dt?.items ?? [])].some(i => i.kind === 'file' && (i.type === '' || TEXT.test(i.type) || /zip|octet-stream/.test(i.type)))

export function installSongDrop(onSong, onProject: (file: File) => void) {
  const root = document.documentElement
  let depth = 0
  const enter = e => { if (hasSongFile(e.dataTransfer)) { depth++; root.classList.add('songDropping') } }
  const leave = () => { if (--depth <= 0) { depth = 0; root.classList.remove('songDropping') } }
  const over = e => { if (hasSongFile(e.dataTransfer)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } }
  const drop = async e => {
    depth = 0; root.classList.remove('songDropping')
    const files: File[] = [...(e.dataTransfer?.files ?? [])]
    const project = files.find(f => ZIP.test(f.name))
    const file = project ?? files.find(f => NAME.test(f.name) || TEXT.test(f.type))
    if (!file) return
    e.preventDefault(); e.stopPropagation()
    if (project) return onProject(project)
    if (file.size > 500000) return onSong(null, 'That file is too big to be a song (500 KB max).')
    onSong(await file.text(), null, file.name.replace(NAME, ''))
  }
  const paste = e => {
    const t = e.target
    if (t.closest?.('textarea, input, [contenteditable="true"]')) return
    const text = e.clipboardData?.getData('text/plain') ?? ''
    if (!looksLikeSong(text) && !songLink(text)) return
    e.preventDefault()
    onSong(text, null)
  }
  addEventListener('dragenter', enter, true)
  addEventListener('dragleave', leave, true)
  addEventListener('dragover', over, true)
  addEventListener('drop', drop, true)
  addEventListener('paste', paste)
  return () => {
    removeEventListener('dragenter', enter, true)
    removeEventListener('dragleave', leave, true)
    removeEventListener('dragover', over, true)
    removeEventListener('drop', drop, true)
    removeEventListener('paste', paste)
    root.classList.remove('songDropping')
  }
}

export function pickSongFile(onProject: (file: File) => void) {
  return new Promise<{text: string, name: string} | null>(resolve => {
    const input = Object.assign(document.createElement('input'), {type: 'file', accept: '.zip,.js,.mjs,.txt,.strudel,text/plain,text/javascript'})
    input.onchange = async () => {
      const f = input.files?.[0]
      if (f && ZIP.test(f.name)) { onProject(f); return resolve(null) }
      resolve(f ? {text: await f.text(), name: f.name.replace(NAME, '')} : null)
    }
    input.click()
  })
}
