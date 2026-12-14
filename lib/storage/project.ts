// SPDX-License-Identifier: AGPL-3.0-or-later
import {readZip, storeZip, type Entry} from './projectZip.ts'
import {MAX_FILE, MAX_TOTAL} from './audioLimits.ts'

export type Recording = {ext: string, blob: Blob}
export type PrivateSound = {bank: string, name: string, plain: boolean, files: Recording[]}
export type Project = {code: string, sounds: PrivateSound[]}

const MIME = {wav: 'audio/wav', wave: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4'}
export const soundKey = (s: PrivateSound) => s.bank + '_' + s.name
export const soundSize = (s: PrivateSound) => s.files.reduce((sum, file) => sum + file.blob.size, 0)
const filePath = (s: PrivateSound, i: number, ext: string) =>
  'samples/' + s.bank + '/' + s.name + '/' + String(i + 1).padStart(4, '0') + '.' + ext

// Suggestions only. Computed patterns can reference other sounds, and only
// files explicitly selected in the export sheet are ever passed to writeProject.
export function suggestedSounds(code: string, sounds: PrivateSound[]) {
  const names = new Set<string>(), banks = new Set<string>()
  for (const m of code.matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|\b(s|sound|bank)\s*\(\s*(["'`])([^"'\n`]*)\2/g)) {
    if (!m[1]) continue
    const target = m[1] === 'bank' ? banks : names
    for (const word of m[3].toLowerCase().match(/\w+/g) ?? []) target.add(word)
  }
  return sounds.filter(s => names.has(soundKey(s)) || names.has(s.name) && (s.plain || banks.has(s.bank)))
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('This ZIP is not a valid 128.computer project.')
}
const validName = (n: unknown) => typeof n === 'string' && /^[a-z0-9][a-z0-9_]{0,40}$/.test(n) && !Object.hasOwn(Object.prototype, n)
function validate({code, sounds}: Project) {
  if (!code.trim() || new Blob([code]).size > 500000) throw new Error('The song must contain code and fit in 500 KB.')
  const keys = new Set<string>()
  let total = 0
  for (const s of sounds) {
    check(validName(s.bank) && validName(s.name) && typeof s.plain === 'boolean' && s.files.length)
    for (const key of s.plain ? [s.name, soundKey(s)] : [soundKey(s)]) {
      if (keys.has(key)) throw new Error('Two sounds use the same name, ' + key + '. Choose just one.')
      keys.add(key)
    }
    for (const {ext, blob} of s.files) {
      check(Object.hasOwn(MIME, ext) && blob.size > 0)
      if (blob.size > MAX_FILE) throw new Error('Each audio file must fit in 50 MB.')
      total += blob.size
    }
  }
  if (total > MAX_TOTAL) throw new Error('Choose up to 500 MB of audio per project.')
}

export function writeProject(project: Project) {
  validate(project)
  const sounds = project.sounds.map(({bank, name, plain, files}) => ({bank, name, plain, files: files.map(f => f.ext)}))
  const entries: Entry[] = [
    {path: 'project.json', blob: new Blob([JSON.stringify({format: '128.computer/1', sounds})])},
    {path: 'song.js', blob: new Blob([project.code])},
  ]
  for (const s of project.sounds) s.files.forEach(({ext, blob}, i) => entries.push({path: filePath(s, i, ext), blob}))
  return storeZip(entries)
}

export async function readProject(file: Blob): Promise<Project> {
  const files = await readZip(file)
  function take(path: string, limit: number) {
    const blob = files.get(path)
    check(blob && blob.size <= limit)
    files.delete(path)
    return blob
  }
  const manifest = JSON.parse(await take('project.json', 500000).text())
  check(manifest?.format === '128.computer/1' && Array.isArray(manifest.sounds) && manifest.sounds.length <= files.size)
  const code = await take('song.js', 500000).text()
  const sounds: PrivateSound[] = []
  for (const entry of manifest.sounds) {
    check(validName(entry?.bank) && validName(entry.name) && Array.isArray(entry.files))
    const sound: PrivateSound = {name: entry.name, bank: entry.bank, plain: entry.plain, files: []}
    for (const ext of entry.files) {
      check(typeof ext === 'string' && Object.hasOwn(MIME, ext))
      const blob = take(filePath(sound, sound.files.length, ext), MAX_FILE)
      sound.files.push({ext, blob: blob.slice(0, blob.size, MIME[ext])})
    }
    sounds.push(sound)
  }
  check(files.size === 0)
  validate({code, sounds})
  return {code, sounds}
}
