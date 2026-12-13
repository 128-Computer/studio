import {resolve} from 'node:path'
import {readNotes} from '../../../lib/server/linerNotes'
import {listSongs, readSong} from '../../../lib/server/library'

export const dynamic = 'force-static'
export const dynamicParams = false

export async function generateStaticParams() {
  return (await listSongs()).flatMap(({slug, hasLinerNotes}) => [
    {file: slug + '.js'}, ...(hasLinerNotes ? [{file: slug + '.notes.md'}] : []),
  ])
}

export async function GET(_: Request, {params}: {params: Promise<{file: string}>}) {
  const {file} = await params
  if (file.endsWith('.notes.md')) {
    const song = (await listSongs()).find(s => s.hasLinerNotes && file === s.slug + '.notes.md')
    const text = song && await readNotes(resolve('songs'), song.slug)
    if (!text) return new Response('No liner notes', {status: 404})
    return new Response(text, {headers: {'content-type': 'text/markdown; charset=utf-8', 'x-content-type-options': 'nosniff'}})
  }
  const code = file.endsWith('.js') ? await readSong(file.slice(0, -3)) : null
  if (code == null) return new Response('Song not found', {status: 404})
  return new Response(code, {headers: {'content-type': 'text/javascript; charset=utf-8'}})
}
