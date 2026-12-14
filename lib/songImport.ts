// SPDX-License-Identifier: AGPL-3.0-or-later
// Links people paste instead of code: a song on strudel.cc, or a song file on
// GitHub. A strudel.cc link carries the whole song in its hash, so it is decoded
// here with no request; GitHub links open through the shared-song route.
import {parseGitHubPath, studioPathFor, type GitHubSource} from './githubSource.ts'

export type SongLink = {kind: 'github', source: GitHubSource} | {kind: 'strudel', code: string, title: string} | {kind: 'unsupported', message: string}

const STRUDEL = /^(?:www\.)?strudel\.(?:cc|tidalcycles\.org)$/

export function strudelCode(hash: string) {
  try {
    const bin = atob(decodeURIComponent(hash).replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, ''))
    const code = new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(bin, ch => ch.charCodeAt(0)))
    return code.trim() ? code : null
  } catch { return null }
}

const SETUP = /^(setcps|setcpm|samples|const|let|var|function|import|await|register|aliasBank|soundAlias|initHydra|hush)\b/

// Songs on strudel.cc are usually one unlabeled expression or several $: blocks.
// 128 Computer shows one track per label, so name them.
export function labelTracks(code: string) {
  const lines = code.split('\n')
  if (lines.some(l => /^_?[A-Za-z]\w*\s*:(?!:)/.test(l) && !/^(https?|default|case)\s*:/.test(l))) return code
  let n = 0
  const named = lines.map(l => /^_?\$\s*:/.test(l) ? l.replace(/^(_?)\$\s*:\s*/, (_, m) => `${m}track${++n}: `) : l)
  if (n) return named.join('\n')
  let last = -1
  lines.forEach((l, i) => { if (/^[^\s.)\]},/]/.test(l) && !SETUP.test(l)) last = i })
  if (last < 0) return code
  lines[last] = 'main: ' + lines[last]
  return lines.join('\n')
}

function tempo(code: string) {
  const cps = code.match(/^\s*setcps\(\s*([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/m)
  if (cps) return Math.round(+cps[1] / (+cps[2] || 1) * 240 * 100) / 100
  const cpm = code.match(/^\s*setcpm\(\s*([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/m)
  if (cpm) return Math.round(+cpm[1] / (+cpm[2] || 1) * 4 * 100) / 100
  return 0
}

// Strudel's examples open with // "title" @by name. Keep both as 128 Computer metadata.
export function fromStrudel(code: string) {
  const head = code.match(/^\s*\/\/\s*["“]([^"”\n]{1,80})["”]\s*(?:@by\s+([^\n]{1,60}))?/)
  const title = head?.[1].trim() || 'Imported song'
  const bpm = tempo(code)
  const tags = [
    !/^\/\/\s*@title\s/m.test(code) && `// @title ${title}`,
    head?.[2] && !/^\/\/\s*@by\s/m.test(code) && `// @by ${head[2].trim()}`,
    bpm > 0 && bpm < 1000 && !/^\/\/\s*@bpm\s/m.test(code) && `// @bpm ${bpm}`,
  ].filter(Boolean)
  const body = labelTracks(code)
  return {title, code: tags.length ? tags.join('\n') + '\n' + body : body}
}

export function songLink(text: string): SongLink | null {
  const t = text.trim()
  if (!/^https?:\/\/\S+$/.test(t)) return null
  let u: URL
  try { u = new URL(t) } catch { return null }
  if (STRUDEL.test(u.hostname)) {
    if (!u.hash.slice(1)) return {kind: 'unsupported', message: 'Short Strudel links keep the song on strudel.cc. Open it there, copy the code and paste it here.'}
    const code = strudelCode(u.hash.slice(1))
    return code ? {kind: 'strudel', ...fromStrudel(code)} : {kind: 'unsupported', message: "That Strudel link doesn't contain a song."}
  }
  const path = studioPathFor(t)
  const source = path && parseGitHubPath(path)
  if (source) return {kind: 'github', source}
  if (/(^|\.)github(usercontent)?\.com$/.test(u.hostname)) return {kind: 'unsupported', message: 'Link to a .js or .strudel file in a public repository, or to a gist.'}
  return null
}

const SONG_BODY = /\b(s|sound|note|n|stack|arrange|samples|setcpm|setcps)\s*\(|\$:|^\s*[a-z_]\w*\s*:/m

// Strip a wrapping ```js ... ``` fence, or pull the song block out of a full AI chat reply.
export function unwrapSongFence(text: string) {
  const raw = String(text ?? '')
  const exact = raw.match(/^\s*```(?:js|javascript|strudel)?[ \t]*\r?\n([\s\S]*?)\r?\n```\s*$/i)
  if (exact) return exact[1]
  const blocks = [...raw.matchAll(/(?:^|\r?\n)[ \t]*```(?:js|javascript|strudel)?[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```(?=\r?\n|$)/gi)]
    .map(m => m[1])
    .filter(b => b.length > 8 && SONG_BODY.test(b))
  if (!blocks.length) return raw
  return blocks.sort((a, b) => {
    const score = (s: string) => (/^\/\/\s*@title\b/m.test(s) ? 100000 : 0) + (/\bsetcp[ms]\s*\(/.test(s) ? 50000 : 0) + s.length
    return score(b) - score(a)
  })[0]
}

// Does this text look like a Strudel song (vs. a URL or prose)?
export const looksLikeSong = (text: string) => {
  const body = unwrapSongFence(String(text ?? ''))
  return body.length > 8 && SONG_BODY.test(body)
}
