// SPDX-License-Identifier: GPL-3.0-or-later
import type {Track} from '../contracts'
import {splitTracks, titleCase} from './parse.ts'

export type SoundChoice = {name: string, bank?: string, role?: string, kind?: string, group?: string, pack?: string, preset?: number}
export const presetCall = (s: SoundChoice) => s.group === 'gm' && s.preset != null && Number.isSafeInteger(s.preset) && s.preset > 0 ? '.n(' + s.preset + ')' : ''
const STEPS = 16
const DEFAULT: Record<string, number[]> = {kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], cymbal: [0], perc: [2, 6, 10, 14]}

const label = (name: string) => {
  let l = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'sound'
  if (/^\d/.test(l)) l = 's' + l
  return l
}

export const stepString = (name: string, on: number[]) => Array.from({length: STEPS}, (_, i) => on.includes(i) ? name : '~').join(' ')

function withUses(code: string, pack?: string) {
  if (!pack) return code
  const lines = code.split('\n')
  let last = -1
  for (let i = 0; i < lines.length; i++) {
    if (/^\/\/\s*@uses\b/.test(lines[i]) && new RegExp(`(^|[\\s,])${pack}(@|[\\s,]|$)`).test(lines[i].replace(/^\/\/\s*@uses/, ' '))) return code
    if (/^\/\/\s*@\w+/.test(lines[i])) last = i
    else if (lines[i].trim() && !lines[i].startsWith('//')) break
  }
  lines.splice(last + 1, 0, `// @uses ${pack}`)
  return lines.join('\n')
}

// A new track at the end of the song: `// Name` then `label: s("...")`.
export function addSoundTrack(code: string, sound: SoundChoice) {
  const ids = new Set(splitTracks(code).map(t => t.id))
  let id = label(sound.name), n = 2
  while (ids.has(id)) id = label(sound.name) + n++
  const on = DEFAULT[sound.role ?? ''] ?? (sound.kind === 'melodic' ? [0] : [0, 4, 8, 12])
  const bank = sound.bank ? `.bank("${sound.bank}")` : ''
  const body = sound.kind === 'melodic' && ['synth', 'gm', 'vcsl'].includes(sound.group ?? '')
    ? `note("${stepString('c3', on)}").s("${sound.name}")${bank}${presetCall(sound)}`
    : `s("${stepString(sound.name, on)}")${bank}`
  const block = `// ${titleCase(id)}\n${id}: ${body}`
  return {code: withUses(code.trimEnd(), sound.pack) + '\n\n' + block + '\n', id}
}

const SOUND_CALL = /(^|[^\w.])(\.?s|\.?sound)\(\s*"([^"]*)"\s*\)/

// Swap the sound a track plays: the one sound name in its first s("..."),
// and its .bank(). Returns null when the track plays several sounds.
export function swapTrackSound(code: string, track: Pick<Track, 'start' | 'end'>, sound: SoundChoice) {
  const text = code.slice(track.start, track.end)
  const m = text.match(SOUND_CALL)
  if (!m) return null
  const names = [...new Set(m[3].match(/[A-Za-z_][\w.]*(?=[:*!@\]\s>,]|$)/g) ?? [])].filter(n => n !== '~')
  if (names.length !== 1) return null
  const old = names[0]
  const inner = m[3].replace(new RegExp(`(^|[^\\w.])${old.replace(/\./g, '\\.')}(?![\\w.])`, 'g'), `$1${sound.name}`)
  const at = (m.index ?? 0) + m[1].length
  let next = text.slice(0, at) + `${m[2]}("${inner}")` + text.slice(at + m[0].length - m[1].length)
  const preset = presetCall(sound)
  if (preset || sound.preset === 0) next = next.replace(/(\.?(?:s|sound)\(\s*"[^"]*"\s*\))(?:\.n\(\d+\))?/, '$1' + preset)
  const hadBank = /\.bank\(\s*"[^"]*"\s*\)/.test(next)
  if (sound.bank) next = hadBank ? next.replace(/\.bank\(\s*"[^"]*"\s*\)/, `.bank("${sound.bank}")`) : next.replace(/(\.?s|\.?sound)\(\s*"[^"]*"\s*\)/, c => c + `.bank("${sound.bank}")`)
  else if (hadBank) next = next.replace(/\.bank\(\s*"[^"]*"\s*\)/, '')
  return withUses(code.slice(0, track.start) + next + code.slice(track.end), sound.pack)
}

// A track whose sound pattern is a plain row of 16 steps (one name, or ~),
// such as s("bd ~ ~ ~ bd ~ ~ ~ ..."): what the step row can edit and write back.
export function stepsOf(text: string) {
  const m = [text.match(SOUND_CALL), text.match(/(^|[^\w.])(note|n)\(\s*"([^"]*)"\s*\)/)].find(x => x && x[3].trim().split(/\s+/).length === STEPS)
  if (!m) return null
  const tokens = m[3].trim().split(/\s+/)
  const names = [...new Set(tokens.filter(t => t !== '~'))]
  if (names.length > 1 || !tokens.every(t => t === '~' || /^[A-Za-z0-9_#]+(:\d+)?$/.test(t))) return null
  const start = (m.index ?? 0) + m[0].indexOf('"') + 1
  return {start, end: start + m[3].length, name: names[0] ?? null, steps: tokens.map(t => t !== '~')}
}

export function setStep(text: string, i: number, on: boolean, fallback?: string) {
  const s = stepsOf(text)
  if (!s) return text
  const name = s.name ?? fallback
  if (!name) return text
  const steps = s.steps.slice()
  steps[i] = on
  if (!steps.some(Boolean)) return text
  return text.slice(0, s.start) + stepString(name, steps.flatMap((x, k) => x ? [k] : [])) + text.slice(s.end)
}
