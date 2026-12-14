// SPDX-License-Identifier: AGPL-3.0-or-later
import {setMetaField} from './edits.ts'
import {withFrom} from './attribution.ts'
import {parseMeta} from './parse.ts'

type Template = {slug: string, title: string}

// @remix names the immediate library parent. @from can already credit an
// earlier source. Keep that credit, the full byline and every @source intact.
export function remixCode(code: string, source: Template, origin: string) {
  const meta = parseMeta(code)
  const title = meta.title && meta.title !== source.title ? meta.title : source.title + ' (Remix)'
  const next = setMetaField(setMetaField(code, 'title', title), 'remix', source.slug)
  return withFrom(next, origin + '/s/' + source.slug)
}

// Copy code and .js downloads include @from. Never guess from a title or
// render a link supplied by pasted code. Only resolve known library songs.
export function copiedTemplate(code: string, songs: Template[], origin: string) {
  if (!code.includes('@from')) return
  const {from, remix} = parseMeta(code)
  if (!from || remix) return
  return songs.find(s => from === origin + '/s/' + s.slug || from === 'https://128.computer/s/' + s.slug)
}
