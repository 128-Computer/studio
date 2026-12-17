'use client'
// Your own samples. Audio you drop into the studio is kept in this browser's
// IndexedDB and registered with superdough the same way remote sample packs
// are (Strudel's samples() with blob: URLs), so songs play it by name.
//
// Naming, following Strudel's conventions:
//   - A dropped folder becomes a pack. Its subfolders become sounds and the
//     files inside are that sound's variants, in filename order: s("kick:2").
//   - Files at a pack's top level, and loose files (which go to the pack
//     "mine"), are named from the filename with trailing digits stripped, so
//     kick1.wav, kick2.wav become variants 0 and 1 of "kick".
//   - Every sound is registered as <pack>_<sound>, which is also what
//     Strudel's .bank() looks up: s("kick").bank("mine") plays mine_kick.
//   - It is also registered under its plain name, s("kick"), unless that name
//     already belongs to a built-in or song sound (built-ins win, so songs
//     keep sounding as written) or to an earlier pack of yours.
//
// Your sounds live in this browser only. Songs on disk that use them play
// silence for anyone else, and the headless renderer (scripts/render.mjs)
// runs in its own browser profile, so it can't see them. The in-page render
// (lib/audio/render.ts) shares the engine and does hear them.

export const EXTENSIONS = ['wav', 'wave', 'mp3', 'ogg', 'oga', 'flac', 'aif', 'aiff', 'aifc', 'm4a']
export const ACCEPT = 'audio/*,' + EXTENSIONS.map(e => '.' + e).join(',')
import {MAX_FILE, MAX_TOTAL} from './audioLimits.ts'
export {MAX_FILE, MAX_TOTAL}
import type {PrivateSound} from './project.ts'
const DEFAULT_PACK = 'mine'
const PREFETCH_BYTES = 150 * 1024 * 1024
const TAG = 'user'

import {runtime as G} from '../audio/hot.ts'
const S = G.userSounds ??= {packs: [], status: {}, urls: new Map(), keys: new Set(), busy: null, last: null, listeners: new Set(), loaded: false}

// ─── Subscriptions ───────────────────────────────────────────

export function subscribe(fn) { S.listeners.add(fn); return () => { S.listeners.delete(fn) } }
const emit = () => { S.version = (S.version ?? 0) + 1; for (const fn of S.listeners) fn(S) }
export const getState = () => S

// ─── IndexedDB ───────────────────────────────────────────────

let dbp
function db() {
  return dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('128-user-sounds', 1)
    r.onupgradeneeded = () => {
      const d = r.result
      d.createObjectStore('packs', {keyPath: 'id'})
      d.createObjectStore('files', {keyPath: 'id'}).createIndex('pack', 'pack')
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => T) {
  const t = (await db()).transaction(stores, mode)
  const out = fn(t)
  return new Promise<Awaited<T>>((resolve, reject) => {
    t.oncomplete = async () => resolve(await out)
    t.onerror = t.onabort = () => reject(t.error ?? new Error('Storage failed'))
  })
}
const req = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)

// ─── Reading ─────────────────────────────────────────────────

// Packs as [{id, name, created, sounds: [{name, files: [...]}]}], oldest first.
export async function refresh() {
  const [packs, files] = await tx(['packs', 'files'], 'readonly', t => Promise.all([req(t.objectStore('packs').getAll()), req(t.objectStore('files').getAll())]))
  packs.sort((a, b) => a.created - b.created)
  S.packs = packs.map(p => {
    const sounds = new Map()
    for (const f of files.filter(f => f.pack === p.id).sort((a, b) => a.order - b.order)) {
      if (!sounds.has(f.sound)) sounds.set(f.sound, [])
      sounds.get(f.sound).push(f)
    }
    return {...p, sounds: [...sounds].map(([name, files]) => ({name, files})).sort((a, b) => a.name.localeCompare(b.name))}
  })
  S.loaded = true
  emit()
  return S.packs
}

export const totalBytes = () => S.packs.reduce((n, p) => n + p.sounds.reduce((m, s) => m + s.files.reduce((k, f) => k + f.size, 0), 0), 0)

// ─── Names ───────────────────────────────────────────────────

// Lowercase letters, digits and underscores: what mini-notation reads as one
// word and superdough looks up case-insensitively.
export function cleanName(s, fallback = 'sound') {
  let n = String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40).replace(/_+$/, '')
  if (!n) n = fallback
  if (/^\d+$/.test(n)) n = 's' + n // "808" would parse as a number
  return n
}
const stem = name => name.replace(/\.[^.]+$/, '')
const ext = name => (name.match(/\.([^.]+)$/)?.[1] ?? '').toLowerCase()
// kick01 -> kick, "Snare 2" -> snare, while preserving pitched note suffixes
// (ukg_vln_d5, piano_c4) and 3-4 digit model/BPM tokens (kick_808, loop_128).
export function soundFromFile(name) {
  const base = stem(name)
  if (/(?:^|[\s_\-.])[a-gA-G](?:#|b|s)?-?\d$/.test(base)) return cleanName(base)
  if (/(?:^|[\s_\-.])\d{3,4}$/.test(base)) return cleanName(base)
  return cleanName(base.replace(/[\s_\-.]*\d{1,2}$/, '') || base)
}
const hidden = path => path.split('/').some(p => p.startsWith('.') || p === '__MACOSX')
const natural = (a, b) => a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'})
const mb = n => (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + ' MB'

// ─── Collecting dropped and picked files ─────────────────────

// [{file, path}] from a drop. Folder entries must be taken synchronously,
// inside the drop event, before the browser clears the DataTransfer.
export function entriesFromDrop(dt) {
  const roots = []
  for (const item of dt.items ?? []) {
    if (item.kind !== 'file') continue
    const entry = item.webkitGetAsEntry?.()
    if (entry) roots.push(entry)
    else { const f = item.getAsFile(); if (f) roots.push(f) }
  }
  if (!roots.length) for (const f of dt.files ?? []) roots.push(f)
  return Promise.all(roots.map(root => walk(root))).then(a => a.flat())
}
async function walk(entry, prefix = '') {
  if (entry instanceof File) return [{file: entry, path: entry.name}]
  if (entry.isFile) return [{file: await new Promise((res, rej) => entry.file(res, rej)), path: prefix + entry.name}]
  if (!entry.isDirectory) return []
  const reader = entry.createReader(), all = []
  for (;;) { // readEntries returns at most 100 at a time
    const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej))
    if (!batch.length) break
    all.push(...batch)
  }
  return (await Promise.all(all.map(e => walk(e, prefix + entry.name + '/')))).flat()
}
// [{file, path}] from <input type=file>, with or without webkitdirectory.
export const entriesFromFiles = files => [...files].map(file => ({file, path: file.webkitRelativePath || file.name}))

// True when a drag carries files that could be audio or folders.
export function dragHasAudio(dt) {
  if (!dt || ![...dt.types ?? []].includes('Files')) return false
  const items = [...dt.items ?? []].filter(i => i.kind === 'file')
  return !items.length || items.some(i => !i.type || i.type.startsWith('audio/') || i.type === 'video/ogg')
}

// ─── Import ──────────────────────────────────────────────────

let decoder
async function decode(buf) {
  decoder ??= new OfflineAudioContext(1, 1, 44100)
  return decoder.decodeAudioData(buf.slice(0))
}

// Import [{file, path}]. Returns {packs, sounds, files, skipped: [{name, reason}]}.
// Throws an Error with a readable message when nothing could be stored.
export async function importEntries(entries, {pack: into}: {pack?: string} = {}) {
  const skipped = []
  const usable = []
  for (const e of entries) {
    if (hidden(e.path)) continue
    const name = e.path.split('/').pop()
    if (!EXTENSIONS.includes(ext(name))) { skipped.push({name, reason: 'not an audio file 128.computer can read'}); continue }
    if (e.file.size > MAX_FILE) { skipped.push({name, reason: `${mb(e.file.size)}; sounds can be up to ${mb(MAX_FILE)} each. Trim it or export it as MP3.`}); continue }
    usable.push(e)
  }
  if (!usable.length) {
    S.last = {error: skipped.length ? (skipped.length === 1 ? `${skipped[0].name}: ${skipped[0].reason}` : `None of those ${skipped.length} files are audio 128.computer can read (WAV, MP3, OGG, FLAC, AIFF or M4A, up to ${mb(MAX_FILE)} each).`) : 'No audio files found there.', skipped}
    emit()
    throw new Error(S.last.error)
  }
  if (!S.loaded) await refresh()
  const incoming = usable.reduce((n, e) => n + e.file.size, 0)
  const have = totalBytes()
  if (have + incoming > MAX_TOTAL) {
    S.last = {error: `That's ${mb(incoming)} of audio, and your sounds can use ${mb(MAX_TOTAL)} in this browser (${mb(have)} used). Delete a pack or import fewer files.`, skipped}
    emit()
    throw new Error(S.last.error)
  }
  const est = await navigator.storage?.estimate?.().catch(() => null)
  if (est?.quota && est.usage + incoming * 1.1 > est.quota) {
    S.last = {error: `This browser only has ${mb(Math.max(0, est.quota - est.usage))} of storage left for this site. Free up disk space or delete a pack.`, skipped}
    emit()
    throw new Error(S.last.error)
  }
  navigator.storage?.persist?.().catch(() => {}) // ask the browser not to evict them

  if (S.busy) throw new Error('Finish the other sound import first.')
  S.busy = {done: 0, total: usable.length}
  S.last = null
  emit()
  try {
    // Group: folder/sub/file -> pack folder, sound sub; folder/file and loose
    // files -> sound from the filename.
    const groups = new Map() // pack -> sound -> [{file, path, name}]
    for (const e of usable) {
      const parts = e.path.split('/')
      const name = parts.pop()
      const pack = into ? cleanName(into, DEFAULT_PACK) : parts.length ? cleanName(parts[0], DEFAULT_PACK) : DEFAULT_PACK
      const sound = parts.length >= 2 && !into ? cleanName(parts[1]) : soundFromFile(name)
      if (!groups.has(pack)) groups.set(pack, new Map())
      const g = groups.get(pack)
      if (!g.has(sound)) g.set(sound, [])
      g.get(sound).push({...e, name})
    }
    let files = 0
    const touchedPacks = new Set(), touchedSounds = new Set()
    const droppedRefs: Array<{pack: string, sound: string}> = []
    for (const [packName, sounds] of groups) {
      let pack = S.packs.find(p => p.name === packName)
      const rows = []
      for (const [sound, list] of sounds) {
        droppedRefs.push({pack: packName, sound})
        const existing = pack?.sounds.find(s => s.name === sound)?.files ?? []
        let order = existing.reduce((n, f) => Math.max(n, f.order + 1), 0)
        list.sort((a, b) => natural(a.path, b.path))
        for (const e of list) {
          S.busy = {...S.busy, done: S.busy.done + 1}
          emit()
          if (existing.some(f => f.name === e.name && f.size === e.file.size) || rows.some(r => r.sound === sound && r.name === e.name && r.size === e.file.size)) continue
          try {
            let buf = await e.file.arrayBuffer()
            let type = e.file.type || 'audio/' + ext(e.name)
            if (['aif', 'aiff', 'aifc'].includes(ext(e.name))) { buf = aiffToWav(buf); type = 'audio/wav' }
            const audio = await decode(buf)
            rows.push({id: uid(), sound, order: order++, name: e.name, size: buf.byteLength, type, duration: audio.duration, channels: audio.numberOfChannels, added: Date.now(), blob: new Blob([buf], {type})})
          } catch (err) {
            skipped.push({name: e.name, reason: err?.aiff ?? 'this browser could not decode it'})
          }
        }
      }
      if (!rows.length) continue
      if (!pack) pack = {id: uid(), name: packName, created: Date.now()}
      const packRow = {id: pack.id, name: pack.name, created: pack.created}
      await tx(['packs', 'files'], 'readwrite', t => {
        t.objectStore('packs').put(packRow)
        for (const r of rows) t.objectStore('files').put({...r, pack: pack.id})
      })
      files += rows.length
      touchedPacks.add(packName)
      for (const r of rows) touchedSounds.add(packName + '_' + r.sound)
    }
    await refresh()
    await registerUserSounds()
    const imported = []
    const seen = new Set()
    for (const ref of droppedRefs) {
      const p = S.packs.find(x => x.name === ref.pack)
      const s = p?.sounds.find(x => x.name === ref.sound)
      if (!p || !s) continue
      const st = S.status[p.id + '/' + s.name]
      const key = st?.key ?? (st?.plain ? s.name : `${p.name}_${s.name}`)
      if (seen.has(key)) continue
      seen.add(key)
      imported.push({key, name: s.name, pack: p.name, duration: s.files[0]?.duration ?? 0})
    }
    S.last = {packs: [...touchedPacks], sounds: [...touchedSounds], imported, files, skipped}
    if (!files && !imported.length) S.last.error = skipped.length ? `Couldn't import those files: ${skipped.slice(0, 3).map(s => `${s.name} (${s.reason})`).join(', ')}${skipped.length > 3 ? '…' : ''}` : 'Those sounds are already in your library.'
    return S.last
  } catch (err) {
    S.last = {error: /quota/i.test(err?.name + err?.message) ? 'The browser ran out of storage for this site. Delete a pack or free up disk space.' : `Import failed: ${err?.message ?? err}`, skipped}
    throw err
  } finally {
    S.busy = null
    emit()
  }
}

export const importFiles = (files, opts = {}) => importEntries(entriesFromFiles(files), opts)
export async function importDrop(dt, opts = {}) { return importEntries(await entriesFromDrop(dt), opts) }

// Project imports preserve variant order and add every new sound in one
// transaction. Never merge, rename or replace an existing set of variants.
export function projectSounds(): PrivateSound[] {
  return S.packs.flatMap(p => p.sounds.map(s => ({
    bank: p.name, name: s.name, plain: !!S.status[p.id + '/' + s.name]?.plain,
    files: s.files.map(f => ({blob: f.blob, ext: ['aif', 'aiff', 'aifc'].includes(ext(f.name)) ? 'wav' : ext(f.name)})),
  })))
}

async function sameAudio(a: Blob, b: Blob) {
  if (a.size !== b.size) return false
  const step = 1024 * 1024
  for (let i = 0; i < a.size; i += step) {
    const x = new Uint8Array(await a.slice(i, i + step).arrayBuffer())
    const y = new Uint8Array(await b.slice(i, i + step).arrayBuffer())
    if (!x.every((v, j) => v === y[j])) return false
  }
  return true
}

export async function importProjectSounds(sounds: PrivateSound[]) {
  if (!sounds.length) return
  if (S.busy) throw new Error('Finish the other sound import first.')
  S.busy = {done: 0, total: sounds.reduce((n, s) => n + s.files.length, 0)}
  try {
    await refresh()
    const existing = projectSounds()
    const packs = new Map(S.packs.map(p => [p.name, p.id] as [string, string]))
    const added = new Map<string, string>()
    const rows = []
    let total = totalBytes()
    const registry = S.webaudio?.soundMap.get() ?? {}
    const keys = new Set(Object.keys(registry))
    for (const s of existing) {
      keys.add(s.bank + '_' + s.name)
      if (s.plain) keys.add(s.name)
    }
    for (const s of sounds) {
      const key = s.bank + '_' + s.name
      const previous = existing.find(x => x.bank === s.bank && x.name === s.name)
      const conflict = () => new Error('A different sound already uses ' + key + ' or its short name. No sounds were replaced.')
      if (previous) {
        if (s.plain && !previous.plain || previous.files.length !== s.files.length) throw conflict()
        for (const [i, f] of s.files.entries()) if (!await sameAudio(previous.files[i].blob, f.blob)) throw conflict()
        continue
      }
      if (keys.has(key) || s.plain && keys.has(s.name)) throw conflict()
      keys.add(key)
      if (s.plain) keys.add(s.name)
      if (!packs.has(s.bank) && !added.has(s.bank)) added.set(s.bank, uid())
      const pack = packs.get(s.bank) ?? added.get(s.bank)
      for (const [order, {blob, ext}] of s.files.entries()) {
        total += blob.size
        if (total > MAX_TOTAL || blob.size > MAX_FILE) throw new Error('Not enough room in Your sounds. The library limit is 500 MB.')
        const audio = await decode(await blob.arrayBuffer()).catch(() => { throw new Error('Could not decode ' + key + ', take ' + (order + 1) + '.') })
        rows.push({id: uid(), pack, sound: s.name, order, name: s.name + (order + 1) + '.' + ext,
          bankOnly: !s.plain, size: blob.size, type: blob.type, duration: audio.duration, channels: audio.numberOfChannels, added: Date.now(), blob})
        S.busy.done++
        emit()
      }
    }
    if (!rows.length) return
    await tx(['packs', 'files'], 'readwrite', t => {
      for (const [name, id] of added) t.objectStore('packs').add({id, name, created: Date.now()})
      for (const row of rows) t.objectStore('files').add(row)
    })
    await refresh()
    await registerUserSounds()
  } finally {
    S.busy = null
    emit()
  }
}

// ─── Editing ─────────────────────────────────────────────────

export async function renamePack(id, name) {
  const n = cleanName(name, '')
  if (!n) throw new Error('Pack names need a letter or number.')
  if (S.packs.some(p => p.name === n && p.id !== id)) throw new Error(`You already have a pack called "${n}".`)
  const p = S.packs.find(p => p.id === id)
  await tx(['packs'], 'readwrite', t => t.objectStore('packs').put({id, name: n, created: p.created}))
  await refresh(); await registerUserSounds()
  return n
}

export async function renameSound(packId, from, to) {
  const n = cleanName(to, '')
  if (!n) throw new Error('Sound names need a letter or number.')
  const p = S.packs.find(p => p.id === packId)
  if (n !== from && p.sounds.some(s => s.name === n)) throw new Error(`"${p.name}" already has a sound called "${n}".`)
  const files = p.sounds.find(s => s.name === from)?.files ?? []
  await tx(['files'], 'readwrite', t => { for (const f of files) t.objectStore('files').put({...f, sound: n}) })
  await refresh(); await registerUserSounds()
  return n
}

export async function deleteSound(packId, sound) {
  const p = S.packs.find(p => p.id === packId)
  const files = p?.sounds.find(s => s.name === sound)?.files ?? []
  await tx(['packs', 'files'], 'readwrite', t => {
    for (const f of files) t.objectStore('files').delete(f.id)
    if (p.sounds.length === 1) t.objectStore('packs').delete(packId)
  })
  await refresh(); await registerUserSounds()
}

export async function deletePack(packId) {
  const p = S.packs.find(p => p.id === packId)
  await tx(['packs', 'files'], 'readwrite', t => {
    for (const s of p?.sounds ?? []) for (const f of s.files) t.objectStore('files').delete(f.id)
    t.objectStore('packs').delete(packId)
  })
  await refresh(); await registerUserSounds()
}

// ─── Registration with superdough ────────────────────────────

const urlFor = f => {
  if (!S.urls.has(f.id)) S.urls.set(f.id, URL.createObjectURL(f.blob))
  return S.urls.get(f.id)
}

// The code that plays a sound: s("kick") when the plain name is yours,
// otherwise s("mine_kick").
export const snippetFor = (pack, sound) => `s("${S.status[pack.id + '/' + sound.name]?.plain ? sound.name : pack.name + '_' + sound.name}")`

// Register every stored sound. The engine calls this once its default packs
// are in (so built-in names are known); edits call it again.
export async function registerUserSounds(webaudio = G.webaudio) {
  if (webaudio) S.webaudio = webaudio
  const wa = S.webaudio ?? G.webaudio
  if (!wa?.samples || typeof window === 'undefined') return []
  if (!S.loaded) await refresh().catch(e => { console.warn('[128] Could not open your sounds', e); return [] })
  const map = wa.soundMap
  // Drop our previous registrations (not ones a song has since replaced).
  const current = {...map.get()}
  let removed = false
  for (const k of S.keys) if (current[k]?.data?.tag === TAG) { delete current[k]; removed = true }
  if (removed) map.set(current)
  S.keys = new Set()
  const taken = new Set(Object.keys(map.get()))
  const sampleMap = {}, status = {}, meta = Object.create(null), live = new Set()
  for (const p of S.packs) for (const s of p.sounds) {
    const urls = s.files.map(f => { live.add(f.id); return urlFor(f) })
    const prefixed = `${p.name}_${s.name}`
    sampleMap[prefixed] = urls
    meta[prefixed.toLowerCase()] = {bank: p.name, name: s.name, alias: false}
    let plain = false, reason = ''
    if (s.files[0]?.bankOnly) reason = 'pack'
    else if (taken.has(s.name)) reason = 'built-in'
    else if (sampleMap[s.name]) reason = 'pack'
    else {
      sampleMap[s.name] = urls
      meta[s.name.toLowerCase()] = {bank: p.name, name: s.name, alias: true}
      plain = true
    }
    status[p.id + '/' + s.name] = {plain, reason, key: plain ? s.name : prefixed, prefixed}
  }
  // Forget blob URLs of deleted files.
  for (const [id, url] of S.urls) if (!live.has(id)) { URL.revokeObjectURL(url); S.urls.delete(id) }
  if (Object.keys(sampleMap).length) await wa.samples(sampleMap, '', {tag: TAG})
  S.keys = new Set(Object.keys(sampleMap))
  S.status = status
  S.meta = meta
  emit()
  prefetch(wa)
  shareIndex()
  return [...S.keys]
}

// In a local checkout, tell the dev server which sounds you have (names
// only), so agents can read them at /api/sounds.
function shareIndex() {
  if (process.env.NODE_ENV === 'production') return
  const packs = S.packs.map(p => ({name: p.name, bank: p.name, sounds: p.sounds.map(s => {
    const st = S.status[p.id + '/' + s.name]
    return {name: s.name, call: st?.plain ? `s("${s.name}")` : `s("${s.name}").bank("${p.name}")`, variants: s.files.length, seconds: s.files[0]?.duration ?? null}
  })}))
  if (process.env.NODE_ENV === 'development') fetch('/api/sounds', {method: 'POST', body: JSON.stringify({packs})}).catch(() => {})
}

// Decode ahead of time so the first hit isn't skipped while it loads.
let prefetching
function prefetch(wa) {
  if (prefetching || !wa.loadBuffer || !wa.getAudioContext) return
  prefetching = (async () => {
    let bytes = 0
    for (const p of S.packs) for (const s of p.sounds) for (const f of s.files) {
      if ((bytes += f.size) > PREFETCH_BYTES) return
      const url = S.urls.get(f.id)
      if (url) await wa.loadBuffer(url, wa.getAudioContext()).catch(() => {})
    }
  })().finally(() => { prefetching = null })
}

// ─── Preview (user-initiated only) ───────────────────────────

export function preview(file) {
  S.preview?.pause()
  const a = new Audio(urlFor(file))
  S.preview = a
  a.play().catch(() => {})
  return a
}
export function stopPreview() { S.preview?.pause(); S.preview = null }

// ─── Window-wide drops ───────────────────────────────────────

// Lets the whole studio take audio drops. onDrop runs as soon as a drop lands
// (open the Sounds sheet there); the import continues in the background and
// its progress and result arrive through subscribe(). Returns a cleanup.
export function installAudioDrop(onDrop) {
  const root = document.documentElement
  let depth = 0
  let hovered: Element | null = null
  const clearHover = () => { hovered?.classList.remove('soundDropTarget'); hovered = null }
  const setHover = (target: EventTarget | null) => {
    const el = target instanceof Element ? target.closest('[data-drop-track]') : null
    if (el === hovered) return
    clearHover()
    if (el) { el.classList.add('soundDropTarget'); hovered = el }
  }
  const over = e => {
    if (!dragHasAudio(e.dataTransfer)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    setHover(e.target)
  }
  const enter = e => {
    if (!dragHasAudio(e.dataTransfer)) return
    depth++
    root.classList.add('audioDropping')
    setHover(e.target)
  }
  const leave = () => {
    if (--depth <= 0) { depth = 0; root.classList.remove('audioDropping'); clearHover() }
  }
  const drop = e => {
    depth = 0
    root.classList.remove('audioDropping')
    clearHover()
    if (!dragHasAudio(e.dataTransfer) || [...e.dataTransfer.files].some(f => /\.zip$/i.test(f.name))) return
    // Capture phase: keep the code editor from pasting the file in as text.
    e.preventDefault(); e.stopPropagation()
    const target = e.target instanceof Element ? e.target : null
    const trackId = target?.closest('[data-drop-track]')?.getAttribute('data-drop-track') ?? null
    const inWorkspace = !!target?.closest('.arrange, .codeView, .mixer, .surface') && !target?.closest('.soundsPanel, .soundsSheet')
    const lane = target?.closest('.lane') as HTMLElement | null
    let bar = 1
    if (lane) {
      const canvas = lane.closest('.arrangeCanvas') as HTMLElement | null
      const barW = parseFloat(getComputedStyle(canvas || lane).getPropertyValue('--bar')) || 56
      const rect = lane.getBoundingClientRect()
      bar = Math.max(1, Math.floor((e.clientX - rect.left) / barW) + 1)
    }
    importDrop(e.dataTransfer)
      .then(result => onDrop?.({result, trackId, bar, inWorkspace}))
      .catch(() => onDrop?.({result: null, trackId, bar, inWorkspace}))
  }
  addEventListener('dragenter', enter, true)
  addEventListener('dragleave', leave, true)
  addEventListener('dragover', over, true)
  addEventListener('drop', drop, true)
  return () => {
    removeEventListener('dragenter', enter, true)
    removeEventListener('dragleave', leave, true)
    removeEventListener('dragover', over, true)
    removeEventListener('drop', drop, true)
    root.classList.remove('audioDropping')
    clearHover()
  }
}

// ─── AIFF ────────────────────────────────────────────────────

// Chrome and Firefox can't decode AIFF, so it's stored as WAV. Handles PCM
// (8 to 32 bit, big- or little-endian) and 32/64-bit float AIFF-C.
export function aiffToWav(buf) {
  const v = new DataView(buf)
  const id = o => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))
  const fail = msg => { const e = new Error(msg); Object.assign(e, {aiff: msg}); throw e }
  if (id(0) !== 'FORM' || !['AIFF', 'AIFC'].includes(id(8))) fail('not a valid AIFF file')
  let ch, frames, bits, rate, comp = 'NONE', data
  for (let o = 12; o + 8 <= v.byteLength;) {
    const kind = id(o), size = v.getUint32(o + 4)
    if (kind === 'COMM') {
      ch = v.getUint16(o + 8); frames = v.getUint32(o + 10); bits = v.getUint16(o + 14)
      const exp = v.getUint16(o + 16) & 0x7fff, hi = v.getUint32(o + 18), lo = v.getUint32(o + 22)
      rate = (hi * 2 ** -31 + lo * 2 ** -63) * 2 ** (exp - 16383)
      if (id(8) === 'AIFC' && size >= 22) comp = id(o + 26)
    } else if (kind === 'SSND') {
      const off = v.getUint32(o + 8)
      data = new Uint8Array(buf, o + 16 + off, Math.min(size - 8 - off, v.byteLength - o - 16 - off))
    }
    o += 8 + size + (size & 1)
  }
  if (!ch || !data) fail('AIFF file has no audio')
  const c = comp.toLowerCase()
  const float = c === 'fl32' || c === 'fl64'
  if (float) bits = c === 'fl32' ? 32 : 64
  else if (c !== 'none' && c !== 'sowt') fail(`compressed AIFF (${comp.trim()}) isn't supported; export it as WAV`)
  const bytes = Math.ceil(bits / 8)
  const n = Math.min(frames * ch * bytes, data.length - (data.length % bytes))
  const out = new ArrayBuffer(44 + n), w = new DataView(out), b = new Uint8Array(out)
  const str = (o, s) => { for (let i = 0; i < 4; i++) w.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); w.setUint32(4, 36 + n, true); str(8, 'WAVE')
  str(12, 'fmt '); w.setUint32(16, 16, true); w.setUint16(20, float ? 3 : 1, true); w.setUint16(22, ch, true)
  w.setUint32(24, Math.round(rate), true); w.setUint32(28, Math.round(rate) * ch * bytes, true)
  w.setUint16(32, ch * bytes, true); w.setUint16(34, bytes * 8, true)
  str(36, 'data'); w.setUint32(40, n, true)
  const little = c === 'sowt'
  for (let i = 0; i < n; i += bytes) {
    for (let k = 0; k < bytes; k++) b[44 + i + k] = data[i + (little ? k : bytes - 1 - k)]
    if (bytes === 1) b[44 + i] = (data[i] + 128) & 255 // WAV 8-bit is unsigned
  }
  return out
}
