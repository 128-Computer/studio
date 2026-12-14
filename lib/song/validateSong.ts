// SPDX-License-Identifier: AGPL-3.0-or-later
// Checks a song before it's brought in. Never runs the code.
import {parseMeta, splitTracks} from './parse.ts'
import {screen} from './screen.ts'

export async function validateSong(text: unknown, name = '') {
  if (typeof text !== 'string' || !text.trim()) return {ok: false, errors: ['The file is empty.'], warnings: [] as string[]}
  const {errors, warnings} = screen(text, name)
  if (errors.length) return {ok: false, errors, warnings}
  try {
    const {transpiler} = await import('@strudel/transpiler')
    transpiler(text, {emitMiniLocations: false, emitWidgets: false, wrapAsync: true})
  } catch (error) {
    const e = error as {message?: string, loc?: {line: number, column: number}}
    const where = e?.loc ? ` (line ${e.loc.line}, column ${e.loc.column + 1})` : ''
    errors.push(`The code doesn't parse: ${String(e?.message ?? e).replace(/\s*\(\d+:\d+\)\s*$/, '')}${where}.`)
  }

  const tracks = splitTracks(text)
  if (!errors.length && !tracks.length && !/\$:/.test(text)) warnings.push('It has no labelled tracks (like kick: …), so it plays as one track.')
  const meta = parseMeta(text, name || 'song')
  return {ok: !errors.length, errors, warnings, summary: {title: meta.title, tracks: tracks.length, bpm: meta.bpm, bars: meta.bars}}
}
