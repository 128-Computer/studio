// SPDX-License-Identifier: AGPL-3.0-or-later
import sharp from 'sharp'
import {listSongs} from '../../../lib/server/library'
import {PreviewTitle, SongPreview} from '../../../components/brand/SongPreview'

export const dynamic = 'force-static'
export const dynamicParams = false

export async function generateStaticParams() {
  return (await listSongs()).map(({slug}) => ({file: slug + '.png'}))
}

export async function GET(_: Request, {params}: {params: Promise<{file: string}>}) {
  const {file} = await params
  const song = (await listSongs()).find(s => s.slug + '.png' === file)
  if (!song) return new Response('Song not found', {status: 404})
  const {renderToStaticMarkup} = await import('react-dom/server')
  const svg = renderToStaticMarkup(<SongPreview song={song}/>)
  const titleSvg = renderToStaticMarkup(<PreviewTitle song={song}/>)
  const title = await sharp(Buffer.from(titleSvg)).trim().resize(500, 250, {fit: 'inside'}).png()
    .toBuffer({resolveWithObject: true})
  const top = Math.round((song.by ? 280 : 304) - title.info.height / 2)
  const png = await sharp(Buffer.from(svg))
    .composite([{input: title.data, left: 56, top}]).png().toBuffer()
  return new Response(new Uint8Array(png), {headers: {'Content-Type': 'image/png'}})
}
