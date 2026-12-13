// SPDX-License-Identifier: GPL-3.0-or-later
// A song is a Strudel file: `// @key value` metadata at the top, one top-level
// label per track. Pure, so the server and the browser parse it the same way.

const HUES = ['blue', 'indigo', 'teal', 'cyan', 'green', 'purple', 'orange', 'violet', 'pink', 'red', 'mint', 'sky', 'grape', 'amber', 'magenta', 'gold']

import {parseCredits} from './credits.ts'

export function parseMeta(code: string, slug = '') {
  const meta = {
    from: undefined as string | undefined, remix: undefined as string | undefined,
    description: undefined as string | undefined, cover: undefined as string | undefined,
    slug, title: slug, genre: '', bpm: 0, key: '', bars: 0, by: '', sections: [] as {bar: number, name: string}[], source: '',
  }
  for (const line of code.split('\n')) {
    const m = line.match(/^\/\/\s*@(\w+)\s+(.*)$/)
    if (!m) {
      if (line.trim() && !line.startsWith('//')) break
      continue
    }
    const [, key, raw] = m
    const value = raw.trim()
    if (key === 'section') {
      const s = value.match(/^(\d+)\s+(.+)$/)
      if (s) meta.sections.push({bar: Number(s[1]) - 1, name: s[2]})
    } else if (key === 'bpm' || key === 'bars') meta[key] = Number.isFinite(+value) && +value > 0 ? (key === 'bars' ? Math.min(10000, Math.floor(+value)) : +value) : 0
    else if (!['slug', 'sections', 'constructor', '__proto__', 'prototype'].includes(key)) Reflect.set(meta, key, value)
  }
  if (!meta.bpm) {
    const cpm = code.match(/setcpm\(\s*([\d.]+)\s*\/\s*4\s*\)/)
    if (cpm) meta.bpm = Number(cpm[1])
  }
  meta.bpm ||= 120
  meta.bars ||= 64
  meta.sections.sort((a, b) => a.bar - b.bar)
  if (!meta.sections.length || meta.sections[0].bar > 0) meta.sections.unshift({bar: 0, name: 'Start'})
  return {...meta, credits: parseCredits(meta.by), facts: songFacts(code)}
}

const LABEL = /^(_?)([A-Za-z][\w]*)\s*:(?!:)/

// A track is a paragraph containing a label, with its comments and consts.
// A paragraph with several labels splits before each one's leading comments.
export function splitTracks(code: string) {
  const lines = code.split('\n')
  const starts: number[] = []
  let at = 0
  for (const line of lines) { starts.push(at); at += line.length + 1 }
  const tracks: {id: string, title?: string, muted: boolean, start: number, labelAt: number, end: number}[] = []
  let i = 0
  while (i < lines.length) {
    if (!lines[i].trim()) { i++; continue }
    let j = i
    while (j < lines.length && lines[j].trim()) j++
    const labels: {k: number, id: string, muted: boolean}[] = []
    for (let k = i; k < j; k++) {
      const m = lines[k].match(LABEL)
      if (m && !RESERVED.test(m[2])) labels.push({k, id: m[2], muted: m[1] === '_'})
    }
    labels.forEach((l, n) => {
      let from = n === 0 ? i : l.k
      if (n > 0) while (from > labels[n - 1].k + 1 && /^\/\//.test(lines[from - 1])) from--
      const to = n + 1 < labels.length ? (() => {
        let t = labels[n + 1].k
        while (t > l.k + 1 && /^\/\//.test(lines[t - 1])) t--
        return t
      })() : j
      const end = starts[to - 1] + lines[to - 1].length
      const title = lines[from].match(/^\/\/\s*(?!@)(\S.{0,40})$/)?.[1]?.trim()
      tracks.push({id: l.id, title, muted: l.muted, start: starts[from], labelAt: starts[l.k], end})
    })
    i = j
  }
  return tracks.map((t, index) => ({...t, index, name: t.title || titleCase(t.id), hue: HUES[index % HUES.length]}))
}

const RESERVED = /^(https?|const|let|var|return|default|case)$/

export function titleCase(id: string) {
  const words = id.replace(/_+$/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function sectionAt(meta: {sections: {bar: number, name: string}[]}, bar: number) {
  let found = meta.sections[0]
  for (const s of meta.sections) if (s.bar <= bar) found = s
  return found
}

export function formatTime(seconds: number) {
  const s = Math.max(0, seconds)
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
}

export function formatBar(cycle: number) {
  const c = Math.max(0, cycle)
  return String(Math.floor(c) + 1).padStart(3, '0') + '.' + (1 + Math.floor((c % 1) * 4))
}

// ─── Facts for covers ──────────────────────────────────────
// A light reading of the code, no Strudel needed: each track's kind, its
// first rhythm as 16 steps, the notes it names, and the sounds it calls.
// Covers draw from this, so every song's cover comes from its own music.
const KINDS: [string, RegExp][] = [
  ['kick', /\b(kick|bd|bassdrum|sbd|goabd)\b/i], ['snare', /\b(snare|sd|clap|cp|rim|rs)\b/i],
  ['hat', /\b(hats?|hh|oh|ch|ride|cymbal|cr|shaker|perc)\b/i], ['bass', /\b(bass|sub|808|reese)\b/i],
  ['pad', /\b(pad|chords?|strings?|choir|drone|wash|keys|piano|rhodes|organ)\b/i], ['lead', /\b(lead|melody|arp|pluck|bell|vox|vocal|hook)\b/i],
]
const NOTE = /^([a-g])([#bs]*)(-?\d)?$/i
const SEMI: Record<string, number> = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11}
const toMidi = (t: string) => {
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t) + (Number(t) < 24 ? 48 : 0)
  const m = t.match(NOTE)
  if (!m) return null
  const acc = [...m[2]].reduce((a, c) => a + (c === 'b' ? -1 : 1), 0)
  return 12 * ((m[3] != null ? Number(m[3]) : 3) + 1) + SEMI[m[1].toLowerCase()] + acc
}
function steps(mini: string) {
  const top = mini.replace(/<([^<>]*)>/g, (_, s) => s.trim().split(/\s+/)[0] ?? '~').replace(/[[\]{}]/g, ' ').replace(/,[^\s]*/g, '')
  const out: number[] = []
  for (const tok of top.trim().split(/\s+/).filter(Boolean)) {
    const rep = Number(tok.match(/[*!](\d+)/)?.[1] ?? 1)
    const rest = /^[~-]$|^~/.test(tok)
    for (let i = 0; i < Math.min(rep, 32); i++) out.push(rest ? 0 : 1)
  }
  if (!out.length) return '0'.repeat(16)
  return Array.from({length: 16}, (_, i) => out[Math.floor(i * out.length / 16)]).join('')
}

export function songFacts(code: string) {
  const tracks = splitTracks(code).map(t => {
    const text = code.slice(t.start, t.end)
    const sounds = [...text.matchAll(/\bs(?:ound)?\(\s*["'`]([^"'`]+)["'`]/g)].flatMap(m => m[1].split(/[\s,<>[\]~*!:\d]+/)).filter(Boolean)
    const mini = text.match(/\b(?:s|sound|note|n)\(\s*["'`]([^"'`]+)["'`]/)?.[1] ?? ''
    const noteStr = text.match(/\b(?:note|n)\(\s*["'`]([^"'`]+)["'`]/)?.[1] ?? ''
    const notes = noteStr.replace(/[<>[\]{}~,*!@?|]/g, ' ').split(/\s+/).map(toMidi).filter(n => n != null).slice(0, 24)
    const probe = `${t.id} ${t.name} ${sounds.join(' ')}`
    const kind = KINDS.find(([, re]) => re.test(probe))?.[0] ?? (notes.length ? (Math.min(...notes) < 48 ? 'bass' : 'lead') : 'perc')
    return {id: t.id, name: t.name, kind, steps: steps(mini), notes, sounds: [...new Set(sounds)].slice(0, 6), muted: t.muted}
  })
  return {tracks, uses: [...code.matchAll(/^\/\/\s*@uses\s+(.+)$/gm)].flatMap(m => m[1].split(/[\s,]+/)).map(u => u.split('@')[0]).filter(Boolean)}
}

export const lineOf = (code: string, offset: number) => code.slice(0, offset).split('\n').length
