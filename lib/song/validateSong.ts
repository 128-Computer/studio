// SPDX-License-Identifier: GPL-3.0-or-later
// Checks a song before it's brought in. Never runs the code.
import {parseMeta, splitTracks} from './parse.ts'

const MAX = 500000
const STRUDEL = /\b(s|sound|note|n|stack|cat|seq|arrange|samples|setcpm|setcps|chord|voicing)\s*\(|\$:|^\s*_?[a-zA-Z]\w*\s*:\s*\S/m
const RISKY: [RegExp, string][] = [
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/, 'talks to the network'],
  [/\bimport\s*\(/, 'loads other code'],
  [/\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(/, 'builds code from text (eval)'],
  [/localStorage|sessionStorage|indexedDB|document\.cookie/, 'reads or writes this browser\'s storage'],
  [/\b(window\.)?location\s*(=|\.href\s*=|\.assign|\.replace)|window\.open\s*\(/, 'can navigate the page'],
  [/document\.(body|head|createElement|querySelector|getElementById)|innerHTML/, 'changes the page outside the music'],
  [/postMessage\s*\(|navigator\.(clipboard|credentials|geolocation)/, 'uses browser features beyond audio'],
]

export async function validateSong(text: unknown, name = '') {
  const errors: string[] = [], warnings: string[] = []
  if (typeof text !== 'string' || !text.trim()) return {ok: false, errors: ['The file is empty.'], warnings}
  if (text.length > MAX) return {ok: false, errors: ['That is too big to be a song (500 KB max).'], warnings}
  if (/\u0000/.test(text) || (text.match(/[\u0001-\u0008\u000e-\u001f]/g)?.length ?? 0) > 8)
    return {ok: false, errors: [`${name || 'That'} isn't a text file.`], warnings}
  if (!STRUDEL.test(text)) errors.push('No Strudel patterns found. A song needs things like s("bd*4") or note("c e g").')

  try {
    const {transpiler} = await import('@strudel/transpiler')
    transpiler(text, {emitMiniLocations: false, emitWidgets: false, wrapAsync: true})
  } catch (error) {
    const e = error as {message?: string, loc?: {line: number, column: number}}
    const where = e?.loc ? ` (line ${e.loc.line}, column ${e.loc.column + 1})` : ''
    errors.push(`The code doesn't parse: ${String(e?.message ?? e).replace(/\s*\(\d+:\d+\)\s*$/, '')}${where}.`)
  }

  const code = text.replace(/(^|[\s;])\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [re, what] of RISKY) if (re.test(code)) warnings.push(`It ${what}.`)
  const tracks = splitTracks(text)
  if (!errors.length && !tracks.length && !/\$:/.test(text)) warnings.push('It has no labelled tracks (like kick: …), so it plays as one track.')
  const meta = parseMeta(text, name || 'song')
  return {ok: !errors.length, errors, warnings, summary: {title: meta.title, tracks: tracks.length, bpm: meta.bpm, bars: meta.bars}}
}
