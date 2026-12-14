// SPDX-License-Identifier: AGPL-3.0-or-later
// Add a Freesound preview to a song: a credit comment and a samples() line in
// the setup, above the first track, so the song can play s("fs_<name>").
import {splitTracks} from './parse.ts'

export type FreesoundChoice = {id: number, name: string, username: string, licenseName: string, preview: string}

const PREVIEW = /^https:\/\/cdn\.freesound\.org\/previews\/\d+\/[\w-]+\.(mp3|ogg)$/

export function freesoundSlug(name: string, id: number) {
  const base = String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\.(wav|aiff?|flac|mp3|ogg|m4a)$/i, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32).replace(/_+$/, '')
  return 'fs_' + (base || String(id))
}

const oneLine = (s: string) => String(s).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/"/g, "'").trim()

export const freesoundPage = (id: number) => `https://freesound.org/s/${id}/`

export const creditLine = (s: FreesoundChoice) =>
  `// Freesound: "${oneLine(s.name)}" by ${oneLine(s.username)} · ${oneLine(s.licenseName)} · ${freesoundPage(s.id)}`

// The sound's existing registration in this code, if it was added before.
function existing(code: string, s: FreesoundChoice) {
  const lines = code.split('\n')
  const at = lines.findIndex(l => l.startsWith('// Freesound:') && l.includes(freesoundPage(s.id)))
  if (at < 0) return null
  return lines[at + 1]?.match(/^samples\(\{\s*(fs_\w+)\s*:/)?.[1] ?? null
}

export function addFreesound(code: string, s: FreesoundChoice): {code: string, name: string, call: string, added: boolean} {
  if (!Number.isSafeInteger(s.id) || s.id <= 0) throw new Error('Not a Freesound id')
  if (!PREVIEW.test(s.preview)) throw new Error('Not a Freesound preview URL')
  const found = existing(code, s)
  if (found) return {code, name: found, call: `s("${found}")`, added: false}
  const taken = new Set(code.match(/\bfs_\w+/g) ?? [])
  const base = freesoundSlug(s.name, s.id)
  let name = base, n = 2
  while (taken.has(name)) name = `${base}_${n++}`
  const block = `${creditLine(s)}\nsamples({${name}: '${s.preview}'})`

  const lines = code.split('\n')
  const firstTrack = splitTracks(code)[0]
  const trackLine = firstTrack ? code.slice(0, firstTrack.start).split('\n').length - 1 : lines.length
  let last = -1
  for (let i = 0; i < trackLine; i++) if (/^samples\(\{\s*fs_\w+\s*:/.test(lines[i])) last = i
  let next: string
  if (last >= 0) {
    lines.splice(last + 1, 0, block)
    next = lines.join('\n')
  } else if (firstTrack) {
    next = code.slice(0, firstTrack.start) + block + '\n\n' + code.slice(firstTrack.start)
  } else {
    const body = code.trimEnd()
    next = (body ? body + '\n\n' : '') + block + '\n'
  }
  return {code: next, name, call: `s("${name}")`, added: true}
}
