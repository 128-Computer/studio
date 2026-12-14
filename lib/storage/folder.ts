// SPDX-License-Identifier: AGPL-3.0-or-later
// Folder mode: songs as files in a folder on the person's computer, through
// the File System Access API (Chrome, Edge, Arc). No server is involved, so
// it works on the static site. Every <slug>.js in the folder is a song,
// samples/ holds audio, and .128/ is how an agent and the studio talk:
//   .128/agent.json      written by the agent: who, song, track, note, status
//   .128/studio.json     written here when something changes: what the person sees
//   .128/commands.jsonl  appended by the agent, run here once each
//   .128/history/        one JSON file per song, maintained by Studio
//   .128/trash/          deleted songs and plugins, so they can be restored
// samples/<name>.json sits beside audio with its licence and credit, and
// plugins/<id>/ holds plugin.json + index.js (the format lib/extensions/plugins.ts reads).
// The handle is kept in IndexedDB. A folder is only ever opened by a click.
import {useSyncExternalStore} from 'react'
import {hasFolderGuide, installFolderGuide} from './folderGuide'
import folderGuide from '../../public/AGENTS.md'
import {toast} from 'sonner'
import * as engine from '../audio/engine'
import {githubStatus} from '../github/status'
import {discovery, lookup, lookupCommands} from '../strudelReference'
import {parseMeta} from '../song/parse'
import {cleanName, soundFromFile, EXTENSIONS, aiffToWav} from './userSamples'
import {registerSoundSource} from '../extensions/sounds'
import {validatePlugin} from '../extensions/manifest'
import * as plugins from '../extensions/plugins'
import {bundledPlugins} from '../extensions/pluginCatalog'

import {recordVersion, type VersionTarget} from './versionHistory'
import {PREFIX, isFolderId, slugOf, folderId, folderSlug} from './folderPath'
export {PREFIX, isFolderId, slugOf, folderId, folderSlug}
const SONG = /^[\w-]+\.js$/
const POLL = 700
const FRESH = 90000

import {runtime as G} from '../audio/hot'
import {isGuest} from '../guest.ts'
const H = G.folder ??= {}
for (const [k, v] of Object.entries({dir: null, stored: null, files: new Map(), written: new Map(), offset: null, report: {}, lastStudio: '', recent: [],
  songListeners: new Set(), renameListeners: new Set(), pluginListeners: new Set(), commandListeners: new Set(), listeners: new Set(),
  timer: 0, observer: null, dirty: false, tick: 0, busy: null, soundKey: '', soundKeys: new Set(), soundUrls: [], levels: {peak: 0, clipped: new Set()},
  plugins: new Map(), asked: new Set(), started: false})) H[k] ??= v
const INITIAL = {pendingFolder: null, supported: false, status: 'none', name: null, path: '', songs: [], agent: null, sounds: [], plugins: [], error: null, others: [] as string[]}
let S = H.state ?? INITIAL

const set = patch => { S = H.state = {...S, ...patch}; for (const fn of H.listeners) fn() }
export const getState = () => S
export function subscribe(fn) { H.listeners.add(fn); return () => { H.listeners.delete(fn) } }
export const useFolder = () => useSyncExternalStore(subscribe, getState, () => INITIAL)
export const onSongChange = fn => { H.songListeners.add(fn); return () => { H.songListeners.delete(fn) } }
export const onCommand = fn => { H.commandListeners.add(fn); return () => { H.commandListeners.delete(fn) } }
export const onSongRename = fn => { H.renameListeners.add(fn); return () => { H.renameListeners.delete(fn) } }
export const onPluginsChange = fn => { H.pluginListeners.add(fn); return () => { H.pluginListeners.delete(fn) } }

// ─── IndexedDB ───────────────────────────────────────────────

let dbp
const idb = () => dbp ??= new Promise((resolve, reject) => {
  const r = indexedDB.open('128-folder', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('kv')
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
type SavedFolder = {handle: FileSystemDirectoryHandle, path: string, offset: number | null}
async function kv<T = SavedFolder>(key: string, value?: T | null): Promise<T> {
  const t = (await idb()).transaction('kv', value === undefined ? 'readonly' : 'readwrite').objectStore('kv')
  const r = value === undefined ? t.get(key) : value === null ? t.delete(key) : t.put(value, key)
  return new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
}
// Every folder opened here is remembered; one is connected at a time.
const shelf = async () => (await kv<SavedFolder[]>('folders').catch(() => null)) ?? []
async function shelve(list: SavedFolder[]) {
  await kv('folders', list).catch(() => {})
  set({others: list.filter(f => f.handle.name !== S.name).map(f => f.handle.name)})
}
async function sameEntry(a: FileSystemDirectoryHandle, b: FileSystemDirectoryHandle) {
  return a === b || (a.name === b.name && await a.isSameEntry?.(b).catch(() => false))
}
const remember = async () => {
  if (!H.stored) return
  const current = {handle: H.stored, path: S.path, offset: H.offset}
  await kv('folder', current).catch(() => {})
  const list = await shelf()
  const kept = []
  for (const f of list) if (!await sameEntry(f.handle, H.stored)) kept.push(f)
  await shelve([current, ...kept].slice(0, 12))
}

// ─── Connecting ──────────────────────────────────────────────

export const supported = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function' && !isGuest()

// Called once by the oneTwentyEight. Restores the last folder if the browser still
// allows it; otherwise offers "Reconnect" (a click is needed to ask again).
export async function start() {
  if (H.started || typeof window === 'undefined') return
  H.started = true
  set({supported: supported()})
  if (S.status === 'open' && H.dir) return watch()
  const saved = await kv('folder').catch(() => null)
  const list = await shelf()
  if (saved?.handle && !list.length) await kv('folders', [saved]).catch(() => {})
  set({others: (list.length ? list : saved ? [saved] : []).filter(f => f.handle.name !== saved?.handle?.name).map(f => f.handle.name)})
  if (!saved?.handle) return
  H.stored = saved.handle
  H.offset = saved.offset ?? null
  set({name: saved.handle.name, path: saved.path ?? ''})
  if (await permission(saved.handle, false) === 'granted') connect(saved.handle)
  else set({status: 'prompt'})
}

async function permission(handle, ask) {
  if (!handle.queryPermission) return 'granted'
  const opts = {mode: 'readwrite'}
  const now = await handle.queryPermission(opts).catch(() => 'denied')
  return now === 'granted' || !ask ? now : handle.requestPermission(opts).catch(() => 'denied')
}

export async function pick() {
  let handle
  try { handle = await window.showDirectoryPicker({id: '128-songs', mode: 'readwrite', startIn: 'music'}) }
  catch (e) { if (e?.name === 'AbortError') return null; throw e }
  // Ask once for this selection. Restores and switches never enter this flow.
  const hasGuide = await hasFolderGuide(handle).catch(() => null)
  set({pendingFolder: {handle, hasGuide}})
}

export function cancelPick() {
  set({pendingFolder: null})
}

export async function connectPicked(handle: FileSystemDirectoryHandle, addGuide: boolean) {
  const pending = S.pendingFolder
  if (pending?.handle !== handle) return
  cancelPick()
  await use(handle)
  if (H.dir !== handle) return
  if (S.error) toast.error(S.error)
  if (addGuide && pending.hasGuide === false) await setupFolderGuide(handle)
}

export async function reconnect() {
  if (!H.stored) return pick()
  if (await permission(H.stored, true) !== 'granted') { set({error: `128.computer wasn't allowed to open ${H.stored.name}.`}); return null }
  return connect(H.stored)
}

// A folder handle from the picker (or, in development, from OPFS).
async function use(handle) {
  const same = H.stored && await H.stored.isSameEntry?.(handle).catch(() => false)
  if (!same) {
    const saved = (await shelf()).find(f => f.handle.name === handle.name)
    const path = saved && await sameEntry(saved.handle, handle) ? saved.path : ''
    H.offset = null
    set({path: path ?? ''})
  }
  H.stored = handle
  await connect(handle)
  remember()
  return S
}

// Stop using the open folder but keep it in the list to switch back to.
export async function close() {
  if (H.stored) await remember()
  stopWatch()
  unregisterSounds()
  H.dir = H.stored = null
  H.files.clear()
  H.written.clear()
  clearPlugins()
  await kv('folder', null).catch(() => {})
  set({status: 'none', name: null, path: '', songs: [], agent: null, sounds: [], plugins: [], error: null})
  set({others: (await shelf()).map(f => f.handle.name)})
}

export async function disconnect() {
  const closing = H.stored
  stopWatch()
  unregisterSounds()
  H.dir = H.stored = null
  H.files.clear()
  H.written.clear()
  clearPlugins()
  await kv('folder', null).catch(() => {})
  set({status: 'none', name: null, path: '', songs: [], agent: null, sounds: [], plugins: [], error: null})
  const kept = []
  for (const f of await shelf()) if (!closing || !await sameEntry(f.handle, closing)) kept.push(f)
  await shelve(kept)
}

// Switch to another remembered folder by name or path slug. Needs a click if
// the browser asks for permission again.
export async function switchTo(name: string, {ask = true} = {}) {
  const list = await shelf()
  const target = list.find(f => f.handle.name === name || folderSlug(f.handle.name) === name)
  if (!target) return null
  if (H.stored && await sameEntry(target.handle, H.stored)) return S.status === 'open' ? S : reconnect()
  if (await permission(target.handle, ask) !== 'granted') { if (ask) set({error: `128.computer wasn't allowed to open ${target.handle.name}.`}); return null }
  if (H.stored) await remember()
  stopWatch()
  unregisterSounds()
  H.stored = target.handle
  H.offset = target.offset ?? null
  set({path: target.path ?? ''})
  await connect(target.handle)
  await remember()
  return S
}

// Folder handles expose a name, not an OS path. The path is a local
// preference shared with the agent prompt. Never switch folders to copy it.
export async function rememberedPath(name: string) {
  return (await shelf()).find(f => f.handle.name === name)?.path
}

export async function saveFolderPath(name: string, path: string) {
  if (name === S.name) return setPath(path)
  const list = await shelf()
  const entry = list.find(f => f.handle.name === name)
  if (!entry) throw new Error('Folder is no longer remembered')
  entry.path = path
  await kv('folders', list)
}

export function setPath(path: string) {
  set({path})
  return remember()
}

async function setupFolderGuide(handle: FileSystemDirectoryHandle) {
  try {
    const created = await navigator.locks.request('128-folder-guide', () =>
      H.dir === handle && installFolderGuide(handle, folderGuide))
    if (H.dir !== handle) return
    if (created) toast.success('Created AGENTS.md in ' + handle.name)
    else toast('Kept the existing AGENTS.md in ' + handle.name)
  } catch (error) {
    if (H.dir === handle) toast.warning('Couldn’t add AGENTS.md to ' + handle.name, {
      description: 'You can still work on songs. ' + String(error?.message ?? error),
    })
  }
}

async function connect(handle) {
  stopWatch()
  H.dir = handle
  H.files.clear()
  H.written.clear()
  clearPlugins()
  H.lastStudio = ''
  set({status: 'open', name: handle.name, error: null, songs: [], agent: null, plugins: []})
  try {
    const meta = await dir('.128', true)
    if (H.offset == null) {
      const prev = await readStudio(meta)
      H.offset = prev?.commands?.offset ?? (await size(meta, 'commands.jsonl'))
    }
    await scan(true)
  } catch (e) { set({error: String(e?.message ?? e)}) }
  if (H.dir !== handle) return S
  await lead()
  watch()
  loadSounds().catch(e => console.warn('[128] Folder samples failed to load', e))
  return S
}

// ─── One studio per folder ───────────────────────────────────

// Every open tab follows the folder, but only the one used last writes
// studio.json and runs commands, so two tabs never both obey "play".
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('128-folder') : null
H.tab ??= Math.random().toString(36).slice(2)
H.leader ??= false
H.otherLeader ??= ''
async function lead(force = false) {
  if (!H.dir) return
  const visible = typeof document === 'undefined' || document.visibilityState === 'visible'
  if (!visible && !force && H.otherLeader === S.name) return
  if (!H.leader) {
    const prev = await dir('.128', false).then(m => m && readStudio(m)).catch(() => null)
    H.offset = Math.max(H.offset ?? 0, prev?.commands?.offset ?? 0)
    H.lastStudio = ''
  }
  H.leader = true
  H.otherLeader = ''
  channel?.postMessage({leader: H.tab, folder: S.name})
}
if (typeof window !== 'undefined' && !H.leadHooks) {
  H.leadHooks = true
  channel?.addEventListener('message', e => {
    const d = e.data
    if (!d || d.folder !== S.name) return
    if (d.leader && d.leader !== H.tab) {
      H.leader = false
      H.otherLeader = S.name
    } else if (d.ping && d.ping !== H.tab && H.leader) {
      channel?.postMessage({leader: H.tab, folder: S.name})
    }
  })
  addEventListener('focus', () => lead(true))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lead(true) })
}

// ─── Watching ────────────────────────────────────────────────

function watch() {
  stopWatch()
  if (typeof window.FileSystemObserver === 'function') {
    try {
      H.observer = new window.FileSystemObserver(() => { H.dirty = true })
      H.observer.observe(H.dir, {recursive: true}).catch(() => { H.observer = null })
    } catch { H.observer = null }
  }
  H.timer = setInterval(loop, POLL)
  H.level = setInterval(meter, 100)
  H.offLoad = engine.subscribe(type => { if (type === 'load') H.levels = {peak: 0, clipped: new Set()} })
}
function stopWatch() {
  clearInterval(H.timer); clearInterval(H.level)
  H.offLoad?.(); H.offLoad = null
  try { H.observer?.disconnect() } catch {}
  H.observer = null
}

// With an observer, scan when it reports a change (and every few seconds in
// case it missed one); without, every tick.
function loop() {
  if (!H.dir || H.busy) return
  const n = ++H.tick
  const due = !H.observer || H.dirty || n % 5 === 0
  H.dirty = false
  H.busy = (async () => {
    if (due) await scan(false)
    if (due) await loadPlugins()
    if (n % 4 === 0) await loadSounds()
    if (H.leader) await writeStudio()
  })().catch(async e => {
    if (e?.name !== 'NotAllowedError' && e?.name !== 'NotFoundError') return
    const alive = await (async () => { for await (const _ of H.dir.keys()) break; return true })().catch(() => false)
    if (!alive) { stopWatch(); set({status: 'prompt', error: `Lost access to ${S.name}.`}) }
  }).finally(() => { H.busy = null })
}

async function scan(first) {
  const root = H.dir
  const seen = new Set(), changed = []
  let listChanged = first
  for await (const [name, h] of H.dir.entries()) {
    if (h.kind !== 'file' || !SONG.test(name)) continue
    const slug = name.slice(0, -3)
    let file
    try { file = await h.getFile() } catch { continue }
    seen.add(slug)
    const key = file.lastModified + ':' + file.size
    const prev = H.files.get(slug)
    if (prev?.key === key) continue
    const text = await file.text()
    if (prev?.text === text) { prev.key = key; continue }
    H.files.set(slug, {known: !!prev, key, text, meta: {...parseMeta(text, slug), slug: folderId(slug), file: name, modified: file.lastModified, folder: true}})
    listChanged = true
    if (prev && !first && H.written.get(slug) !== text) {
      // Capture what was actually on disk, including unopened songs. Never
      // put an editor's unsaved draft in place of this previous version.
      if (H.leader) {
        await recordVersion({slug: folderId(slug), root}, prev.text, {kind: 'auto'}).catch(historyWarning)
        if (root !== H.dir) return
      }
      changed.push(slug)
    }
  }
  const added = first ? [] : [...seen].filter(slug => !H.files.get(slug)?.known)
  for (const [slug, f] of H.files) {
    if (seen.has(slug)) { f.known = true; continue }
    H.files.delete(slug)
    listChanged = true
    const to = added.find(a => H.files.get(a)?.text === f.text)
    if (to) for (const fn of H.renameListeners) fn(folderId(slug), folderId(to))
  }
  if (listChanged) set({songs: [...H.files.values()].map(f => f.meta).sort((a, b) => b.modified - a.modified)})
  for (const slug of changed) for (const fn of H.songListeners) fn(folderId(slug), H.files.get(slug).text)
  const meta = await dir('.128', false)
  if (meta) {
    await readAgent(meta)
    await readCommands(meta)
  }
}

// ─── Songs ───────────────────────────────────────────────────

const need = () => { if (!H.dir || S.status !== 'open') throw new Error(S.name ? `Reconnect ${S.name} to open its songs.` : 'Open your songs folder first.') }

export function historyTarget(slug: string): VersionTarget {
  if (!isFolderId(slug)) return {slug}
  need()
  return {slug, root: H.dir}
}

export function historyWarning(e: Error) {
  toast.error('Could not save version history', {id: 'version-error', description: e.message})
}

export async function readSong(id) {
  need()
  const slug = slugOf(id)
  try { return await (await (await H.dir.getFileHandle(slug + '.js')).getFile()).text() }
  catch (e) { if (e?.name === 'NotFoundError') throw new Error(`${slug}.js is no longer in ${S.name}`); throw e }
}

export async function writeSong(id, text, {create = false, expected, restoring = false}: {create?: boolean, expected?: string, restoring?: boolean} = {}) {
  need()
  const slug = slugOf(id)
  if (!SONG.test(slug + '.js')) throw new Error('Song file names use letters, digits, dashes and underscores')
  const root = H.dir
  const name = slug + '.js'
  return navigator.locks.request('128-song:' + slug, async () => {
    if (root !== H.dir) throw new Error('The connected folder changed')
    return saveFile(root, slug, name, text, create, expected, restoring)
  })
}

async function saveFile(root, slug, name, text, create, expected, restoring) {
  const before = await fileOf(root, name)
  if (create && before) throw Object.assign(new Error('A song with that name exists'), {exists: true})
  const old = await before?.text()
  if (old === text) return folderId(slug)
  if (expected != null && old !== expected) throw Object.assign(new Error('Song changed on disk. Resolve the change before saving.'), {conflict:true})
  if (old != null) {
    if (!restoring) await recordVersion({slug: folderId(slug), root}, old, {kind:'save'}).catch(historyWarning)
    // A restore has already backed up the open draft and saved file.
    if (await (await fileOf(root, name))?.text() !== old) throw Object.assign(new Error('Song changed on disk while saving. Try again.'), {conflict:true})
  }
  if (root !== H.dir) throw new Error('The connected folder changed')
  H.written.set(slug, text)
  let file: File
  try {
    file = await writeVerified(root, name, text)
    if (root !== H.dir) throw new Error('The connected folder changed')
  } finally {
    if (root === H.dir) H.written.delete(slug)
  }
  H.files.set(slug, {known: true, key: file.lastModified + ':' + file.size, text, meta: {...parseMeta(text, slug), slug: folderId(slug), file: slug + '.js', modified: file.lastModified, folder: true}})
  set({songs: [...H.files.values()].map(f => f.meta).sort((a, b) => b.modified - a.modified)})
  return folderId(slug)
}

// Deleting a song moves it into .128/trash/, and the returned function puts it back.
export async function trashSong(id) {
  need()
  const slug = slugOf(id), name = slug + '.js', root = H.dir
  return navigator.locks.request('128-song:' + slug, async () => {
    if (root !== H.dir) throw new Error('The connected folder changed')
    const file = await fileOf(root, name)
    if (!file) throw new Error(name + ' is no longer in the folder')
    const text = await file.text()
    const trash = await (await root.getDirectoryHandle('.128', {create: true})).getDirectoryHandle('trash', {create: true})
    const kept = slug + '-' + Date.now() + '.js'
    await writeText(trash, kept, text)
    await root.removeEntry(name)
    H.files.delete(slug)
    set({songs: [...H.files.values()].map(f => f.meta).sort((a, b) => b.modified - a.modified)})
    return async () => {
      await writeSong(folderId(slug), text, {create: true})
      await trash.removeEntry(kept).catch(() => {})
    }
  })
}

export async function listTrash(): Promise<{file: string, slug: string, modified: number}[]> {
  need()
  const meta = await dir('.128', false)
  if (!meta) return []
  let trash: FileSystemDirectoryHandle | null = null
  try { trash = await meta.getDirectoryHandle('trash') } catch { return [] }
  const out: {file: string, slug: string, modified: number}[] = []
  for await (const [name, h] of (trash as any).entries()) {
    if (h.kind !== 'file' || !name.endsWith('.js')) continue
    const f = await h.getFile().catch(() => null)
    if (!f) continue
    out.push({file: name, slug: name.replace(/-\d+\.js$/, '').replace(/\.js$/, ''), modified: f.lastModified})
  }
  return out.sort((a, b) => b.modified - a.modified)
}

export async function restoreTrash(target?: string): Promise<string> {
  need()
  const items = await listTrash()
  if (!items.length) throw new Error('The folder trash is empty')
  const q = String(target ?? '').trim().replace(/\.js$/, '')
  const hit = !q ? items[0] : items.find(i => i.file === target || i.file.replace(/\.js$/, '') === q || i.slug === q)
  if (!hit) throw new Error(`No trashed song matching "${target}"`)
  const trash = await (await dir('.128', false))!.getDirectoryHandle('trash')
  const f = await fileOf(trash, hit.file)
  if (!f) throw new Error(`${hit.file} is no longer in .128/trash/`)
  const text = await f.text()
  const restored = await createSong(hit.slug, text)
  await trash.removeEntry(hit.file).catch(() => {})
  return restored
}

// A drop on a remembered folder must not switch the open project, samples
// or plugins. Only create a new file there, under the same lock as writeSong.
export async function createSong(title, text, destination = S.name) {
  const connected = destination === S.name
  const root = H.dir
  let other: FileSystemDirectoryHandle
  if (!connected) {
    if (!S.others.includes(destination) || isGuest()) throw new Error('The connected folder changed')
    const matches = (await shelf()).filter(f => f.handle.name === destination)
    if (matches.length !== 1) throw new Error('Open the destination folder first.')
    other = matches[0].handle
    if (await permission(other, false) !== 'granted') throw new Error('Reconnect ' + destination + ' before copying a song there.')
  }
  const base = String(title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'untitled'
  for (let n = 1; n < 100; n++) {
    const slug = n === 1 ? base : `${base}-${n}`
    if (other) {
      const created = await navigator.locks.request('128-song:' + slug, async () => {
        const name = slug + '.js'
        if (await fileOf(other, name)) return false
        await writeVerified(other, name, text)
        return true
      })
      if (created) return folderId(slug)
      continue
    }
    if (H.dir !== root) throw new Error('The connected folder changed')
    try { return await writeSong(folderId(slug), text, {create: true}) }
    catch (e) { if (!e.exists) throw e }
  }
  throw new Error("Couldn't find a free file name")
}

// ─── Files ───────────────────────────────────────────────────

async function dir(name, create) {
  try { return await H.dir.getDirectoryHandle(name, {create}) } catch (e) { if (e?.name === 'NotFoundError' || e?.name === 'TypeMismatchError') return null; throw e }
}
async function fileOf(parent, name) {
  try { return await (await parent.getFileHandle(name)).getFile() } catch (e) { if (e?.name === 'NotFoundError') return null; throw e }
}
async function readJson(parent, name) {
  const f = await fileOf(parent, name)
  try { return f ? JSON.parse(await f.text()) : null } catch { return null }
}
// A browser API rename briefly changed the snapshot filename too. Recover
// the latest command offset from either version so commands aren't replayed.
async function readStudio(meta) {
  const [current, renamed] = await Promise.all([
    readJson(meta, 'studio.json'), readJson(meta, 'oneTwentyEight.json'),
  ])
  return (renamed?.at ?? 0) > (current?.at ?? 0) ? renamed : current
}
const size = async (parent, name) => (await fileOf(parent, name))?.size ?? 0
async function writeVerified(root, name, text) {
  await writeText(root, name, text)
  const file = await (await root.getFileHandle(name)).getFile()
  if (await file.text() !== text) throw Object.assign(new Error('The file changed during the save.'), {conflict:true})
  return file
}
async function writeText(parent, name, text) {
  const w = await (await parent.getFileHandle(name, {create: true})).createWritable()
  await w.write(text)
  await w.close()
}

// ─── Presence: .128/agent.json ───────────────────────────────

async function readAgent(meta) {
  const f = await fileOf(meta, 'agent.json')
  let agent = null
  if (f && Date.now() - f.lastModified < FRESH * 2) {
    try {
      const a = JSON.parse(await f.text())
      const clean = v => typeof v === 'string' ? v.slice(0, 200) : null
      const at = Math.max(Number(a.at) || 0, f.lastModified)
      if (!a.clear && a.status !== 'done' && Date.now() - at < FRESH)
        agent = {who: clean(a.who), song: a.song ? folderId(clean(a.song).replace(/\.js$/, '')) : null, track: clean(a.track), note: clean(a.note), status: clean(a.status), at, via: 'folder'}
    } catch {}
  }
  if (JSON.stringify(agent) !== JSON.stringify(S.agent)) set({agent})
}

// The freshest of the dev server's presence and the folder's.
export function newestAgent(...list) {
  return list.filter(a => a && Date.now() - a.at < FRESH).sort((a, b) => b.at - a.at)[0] ?? null
}

// ─── Commands: .128/commands.jsonl ───────────────────────────

async function readCommands(meta) {
  const f = await fileOf(meta, 'commands.jsonl')
  if (!f) { if (H.offset) { H.offset = 0; remember() } return }
  if (H.offset == null || f.size < H.offset) H.offset = f.size < (H.offset ?? 0) ? 0 : f.size
  if (f.size === H.offset) return
  if (!H.leader) return
  const bytes = new Uint8Array(await f.slice(H.offset).arrayBuffer())
  const end = bytes.lastIndexOf(10)
  if (end < 0) return
  H.offset += end + 1
  remember()
  for (const line of new TextDecoder().decode(bytes.subarray(0, end)).split('\n')) {
    if (!line.trim()) continue
    const c = parseCommand(line)
    let result
    try {
      if (!c) throw new Error('not a command')
      const fn = [...H.commandListeners][0]
      if (!fn) throw new Error('no song open')
      result = {ok: true, result: await fn(c)}
    } catch (e) { result = {ok: false, result: String(e?.message ?? e)} }
    H.recent = [...H.recent, {line: line.trim().slice(0, 200), ...result, at: Date.now()}].slice(-10)
  }
}

// "seek 17", or {"cmd":"seek","bar":17}.
export function parseCommand(line) {
  const t = line.trim()
  if (t.startsWith('{')) {
    try {
      const o = JSON.parse(t)
      const head = String(o.cmd ?? o.command ?? o.type ?? '').trim()
      if (!head) return null
      const [cmd, ...rest] = head.split(/\s+/)
      if (lookupCommands.includes(cmd.toLowerCase()) || cmd.toLowerCase() === 'listen') {
        return {cmd: cmd.toLowerCase(), args: rest.length ? rest : [String(o.query ?? o.name ?? o.topic ?? '')],
          offset: o.offset, limit: o.limit, song: o.song}
      }
      if (cmd === 'checkpoint' || cmd === 'restore' || cmd === 'history') {
        const value = cmd === 'checkpoint' ? o.name : o.id
        return {cmd, args: rest.length ? rest : value == null ? [] : [String(value)], song: o.song}
      }
      const args = rest.length ? rest : [o.bar ?? o.slug ?? o.song ?? o.track ?? o.from, o.to].filter(v => v != null).map(String)
      return {cmd: cmd.toLowerCase(), args}
    } catch { return null }
  }
  const [cmd, ...args] = t.split(/\s+/)
  return {cmd: cmd.toLowerCase(), args}
}

// Runs a command against the oneTwentyEight. ctx: {open(id), tracks, songs}.
export async function runCommand({cmd, args, song = undefined, offset = 0, limit = 12}, ctx) {
  const n = i => { const v = Number(args[i]); if (!Number.isFinite(v) || v < 1) throw new Error(`${cmd} needs a bar number (from 1)`); return v }
  const track = () => {
    const q = (args[0] ?? '').toLowerCase()
    const t = ctx.tracks.find(t => t.id === args[0] || t.name.toLowerCase() === q) ?? ctx.tracks.find(t => t.id.startsWith(q))
    if (!q || !t) throw new Error(`no track "${args[0] ?? ''}" (tracks: ${ctx.tracks.map(t => t.id).join(', ')})`)
    return t
  }
  if (lookupCommands.includes(cmd)) return lookup(window.oneTwentyEight, cmd, args.join(' '), offset, limit)
  switch (cmd) {
    case 'listen': case 'checkpoint': case 'history': case 'restore': {
      const oneTwentyEight = window.oneTwentyEight
      const slug = oneTwentyEight?.song().slug
      if (!isFolderId(slug) || !H.files.has(slugOf(slug)) || (song && slugOf(String(song)) !== slugOf(slug))) {
        throw new Error('Open the intended song in this folder first')
      }
      if (cmd === 'history') return oneTwentyEight.history()
      if (oneTwentyEight.song().code !== H.files.get(slugOf(slug)).text) {
        throw new Error('128 Computer has a different draft. Wait for the reload or resolve unsaved edits first.')
      }
      if (cmd === 'listen') {
        const directory = H.dir, code = oneTwentyEight.song().code
        const {peakDb, clipped, preMaster, silentBars, rmsDbPerBar} = await oneTwentyEight.listen()
        if (directory !== H.dir || oneTwentyEight.song().slug !== slug || oneTwentyEight.song().code !== code || H.files.get(slugOf(slug))?.text !== code)
          throw new Error('The connected song changed')
        return {slug, peakDb, clipped, preMaster, silentBars, rmsDbPerBar}
      }
      if (cmd === 'restore') {
        const result = await oneTwentyEight.restore(args[0])
        if (!result.ok) throw new Error(result.error)
        return result
      }
      return oneTwentyEight.checkpoint(args.join(' '))
    }
    case 'analyze': {
      const oneTwentyEight = window.oneTwentyEight
      const slug = oneTwentyEight?.song().slug
      if (!isFolderId(slug) || !S.songs.some(s => s.slug === slug)) throw new Error('Open a song in this connected folder first')
      const directory = H.dir
      const report = await oneTwentyEight.analyze({from: args.length ? n(0) : 1, to: args.length > 1 ? n(1) : undefined,
        tracks: args.length > 2 ? args.slice(2) : undefined, limit: 4})
      if (directory !== H.dir || report.slug !== slug) throw new Error('The connected song changed')
      return report
    }
    case 'conflicts': case 'check': {
      const oneTwentyEight = window.oneTwentyEight
      const slug = oneTwentyEight?.song().slug
      if (!isFolderId(slug) || !S.songs.some(s => s.slug === slug)) throw new Error('Open a song in this connected folder first')
      const directory = H.dir
      const report = cmd === 'conflicts'
        ? await oneTwentyEight.conflicts({from: args.length ? n(0) : 1, to: args.length > 1 ? n(1) : undefined, inspect: args.includes('inspect')})
        : await oneTwentyEight.checkConflict(args.length >= 4 ? {from: n(0), to: n(1), tracks: args.slice(2, 4)} : args[0])
      if (directory !== H.dir || oneTwentyEight.song().slug !== slug) throw new Error('The connected song changed')
      return report
    }
    case 'play':
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) throw new Error('the browser only plays after the person clicks in 128 Computer once')
      await Promise.race([engine.play(), new Promise(r => setTimeout(r, 2000))])
      return engine.getState().playing ? 'playing' : 'the browser is waiting for a click before it can play'
    case 'pause': engine.pause(); return 'paused'
    case 'stop': engine.stop(); return 'stopped'
    case 'seek': { const b = n(0); engine.seek(b - 1); return 'bar ' + b }
    case 'open': {
      const q = slugOf(String(args[0] ?? '').replace(/\.js$/, ''))
      const id = S.songs.some(s => s.slug === folderId(q)) ? folderId(q) : ctx.songs.some(s => s.slug === q) ? q : null
      if (!id) throw new Error(`no song "${q}"`)
      await ctx.open(id)
      return 'opened ' + q
    }
    case 'solo': case 'unsolo': {
      if (!args[0] || args[0] === 'off') { engine.clearSolo(); return 'solo off' }
      const t = track()
      engine.setMix(t.id, {solo: cmd === 'solo'})
      return `${cmd} ${t.id}`
    }
    case 'mute': case 'unmute': { const t = track(); engine.setMix(t.id, {mute: cmd === 'mute'}); return `${cmd} ${t.id}` }
    case 'loop': {
      if (!args[0] || args[0] === 'off') { engine.setLoop(null); return 'loop off' }
      const from = n(0), to = args[1] != null ? n(1) : from
      if (to < from) throw new Error('loop <from> <to> needs to >= from')
      engine.setLoop([from - 1, to])
      return `looping bars ${from}–${to}`
    }
    case 'trash': return listTrash()
    case 'untrash': {
      const id = await restoreTrash(args[0])
      await ctx.open(id)
      return 'restored ' + slugOf(id)
    }
    case 'share': {
      if (!ctx.share) throw new Error('no song open')
      await ctx.share(args[0] === 'sheet' ? 'sheet' : 'copy')
      return 'shared'
    }
    default: throw new Error(`unknown command "${cmd}" (capabilities, methods, describe, instruments, docs strudel, listen, play, pause, stop, seek <bar>, open <slug>, checkpoint <name>, history, restore <id>, trash, untrash [slug], analyze [from to], conflicts [from to] [inspect], check <id> | check <from> <to> <a> <b>, solo <track>, mute <track>, loop <from> <to>, share)`)
  }
}

// ─── Studio state: .128/studio.json ──────────────────────────

// The studio passes what it knows (song, title, track, view, error); the
// playhead and levels are read here.
export function report(patch) { H.report = {...H.report, ...patch} }

const db = v => v > 0 ? Math.round(20 * Math.log10(v) * 10) / 10 : null
let meterBuf
function meter() {
  const e = engine.getState()
  if (!e.playing) return
  const stage = G.masterFor
  if (stage?.pre && H.meterFor !== stage) {
    try { H.analyser?.disconnect() } catch {}
    H.meterFor = stage
    H.analyser = stage.pre.context.createAnalyser()
    H.analyser.fftSize = 2048
    stage.pre.connect(H.analyser)
  }
  const a = H.analyser ?? engine.masterAnalyser()
  if (!a) return
  if (meterBuf?.length !== a.fftSize) meterBuf = new Float32Array(a.fftSize)
  a.getFloatTimeDomainData(meterBuf)
  let peak = 0
  for (let i = 0; i < meterBuf.length; i++) { const v = meterBuf[i] < 0 ? -meterBuf[i] : meterBuf[i]; if (v > peak) peak = v }
  const L = H.levels
  if (peak > L.peak) { L.peak = peak; L.peakBar = Math.floor(engine.position()) + 1 }
  if (peak >= 1 && L.clipped.size < 64) L.clipped.add(Math.floor(engine.position()) + 1)
}

function snapshot() {
  const e = engine.getState(), r = H.report
  const err = r.error
  const line = err?.loc?.line ?? err?.lineNumber ?? null
  const col = err?.loc?.column != null ? err.loc.column + 1 : err?.columnNumber ?? null
  const song = r.song ?? null
  const pos = engine.position()
  return {
    app: '128.computer',
    folder: S.name,
    song: song ? slugOf(song) : null,
    source: !song ? null : isFolderId(song) ? 'folder' : song.startsWith('my-') ? 'browser' : 'library',
    title: song ? r.title ?? null : null,
    track: r.track ?? null,
    view: r.view ?? null,
    playing: e.playing,
    bar: Number.isFinite(pos) ? Math.floor(pos) + 1 : null,
    bars: e.bars,
    loop: e.loop ? {from: e.loop[0] + 1, to: e.loop[1]} : null,
    error: err ? {message: String(err.message ?? err).slice(0, 800), line, column: col} : null,
    levels: H.levels.peak ? {peakDb: db(H.levels.peak), peakBar: H.levels.peakBar, clippedBars: [...H.levels.clipped].sort((a, b) => a - b), measured: 'before the limiter, since the song last loaded'} : null,
    plugins: S.plugins.map(p => ({id: p.id, state: p.state})),
    sounds: S.sounds.map(s => ({name: s.name, bank: s.bank, call: s.call, variants: s.variants, license: s.license || null})),
    capabilities: {history: 1, github: githubStatus(song), strudel: discovery.version, discovery: discovery.folder},
    commands: {offset: H.offset ?? 0, recent: H.recent},
  }
}

async function writeStudio() {
  const s = snapshot()
  const json = JSON.stringify(s)
  if (json === H.lastStudio) return
  H.lastStudio = json
  const meta = await dir('.128', true)
  await writeText(meta, 'studio.json', JSON.stringify({...s, at: Date.now()}, null, 2) + '\n')
}

// ─── Samples: samples/ ───────────────────────────────────────

// Licence ids as written in sidecars, normalised to SPDX where there is one.
export function licenceId(v) {
  const t = String(v ?? '').trim()
  if (!t) return 'LicenseRef-Unknown'
  if (/^(own|own work|original|mine|self)$/i.test(t)) return 'LicenseRef-OwnWork'
  if (/^(cc0|cc-0|public ?domain|pd)$/i.test(t)) return /^cc/i.test(t) ? 'CC0-1.0' : 'LicenseRef-PublicDomain'
  const cc = t.match(/^cc[ -]?(by(?:[ -](?:sa|nc|nd|nc[ -]sa|nc[ -]nd))?)[ -]?(\d\.\d)?$/i)
  if (cc) return `CC-${cc[1].toUpperCase().replace(/ /g, '-')}-${cc[2] ?? '4.0'}`
  return t.slice(0, 60)
}

const ext = name => (name.match(/\.([^.]+)$/)?.[1] ?? '').toLowerCase()
async function sampleFiles() {
  const root = await dir('samples', false)
  if (!root) return {files: [], sidecars: {}}
  const files = [], sidecars = {}
  const sidecar = async (h, ...keys) => {
    let parsed
    try { parsed = {...JSON.parse(await (await h.getFile()).text()), _ok: true} } catch { parsed = {_bad: true} }
    for (const k of keys) if (k) sidecars[k] = parsed
  }
  for await (const [name, h] of root.entries()) {
    if (name.startsWith('.')) continue
    if (h.kind === 'file' && EXTENSIONS.includes(ext(name))) {
      const raw = cleanName(name.replace(/\.[^.]+$/, ''))
      files.push({sound: soundFromFile(name), raw, name, file: await h.getFile()})
    } else if (h.kind === 'file' && ext(name) === 'json') {
      const base = name.slice(0, -5)
      await sidecar(h, cleanName(base), soundFromFile(base))
    } else if (h.kind === 'directory') for await (const [n2, h2] of h.entries()) {
      if (n2.startsWith('.') || h2.kind !== 'file') continue
      if (EXTENSIONS.includes(ext(n2))) files.push({sound: cleanName(name), raw: cleanName(name), name: name + '/' + n2, file: await h2.getFile()})
      else if (ext(n2) === 'json') await sidecar(h2, cleanName(name))
    }
  }
  for (const f of files) {
    const meta = sidecars[f.raw] ?? sidecars[f.sound]
    if (typeof meta?.name === 'string' && meta.name.trim()) {
      const override = cleanName(meta.name)
      sidecars[override] ??= meta
      f.sound = override
    }
  }
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}))
  return {files, sidecars}
}

function unregisterSounds() {
  const wa = engine.internals().webaudio
  if (wa && H.soundKeys.size) {
    const current = {...wa.soundMap.get()}
    for (const k of H.soundKeys) if (current[k]?.data?.tag === 'user') delete current[k]
    wa.soundMap.set(current)
  }
  H.soundKeys = new Set()
  for (const u of H.soundUrls) URL.revokeObjectURL(u)
  H.soundUrls = []
  H.sampleMap = {}
  H.projectSounds = []
  H.soundKey = ''
  H.offSource?.()
  H.offSource = null
}

export function projectSounds(): import('./project').PrivateSound[] {
  return H.projectSounds ?? []
}

async function loadSounds() {
  if (!H.dir) return
  const {files, sidecars} = await sampleFiles()
  const key = S.name + '|' + files.map(f => f.name + ':' + f.file.size + ':' + f.file.lastModified).join('|') + '|' + JSON.stringify(sidecars)
  if (key === H.soundKey) return
  await engine.init()
  const {webaudio: wa, sounds} = engine.internals()
  await sounds
  unregisterSounds()
  H.soundKey = key
  if (!files.length) return set({sounds: []})
  const pack = cleanName(S.name, 'folder')
  const taken = new Set(Object.keys(wa.soundMap.get()))
  const groups = new Map<string, import('./project').Recording[]>()
  for (const f of files) {
    let blob = f.file
    if (['aif', 'aiff', 'aifc'].includes(ext(f.name))) try { blob = new Blob([aiffToWav(await f.file.arrayBuffer())], {type: 'audio/wav'}) } catch { continue }
    if (!groups.has(f.sound)) groups.set(f.sound, [])
    groups.get(f.sound).push({blob, ext: blob === f.file ? ext(f.name) : 'wav'})
  }
  const map = {}, list = []
  const portable: import('./project').PrivateSound[] = []
  for (const [sound, recordings] of groups) {
    const urls = recordings.map(f => URL.createObjectURL(f.blob))
    H.soundUrls.push(...urls)
    portable.push({bank: pack, name: sound, plain: !taken.has(sound), files: recordings})
    map[`${pack}_${sound}`] = urls
    const plain = !taken.has(sound)
    if (plain) map[sound] = urls
    const meta = sidecars[sound] ?? {}
    const licence = typeof (meta.license ?? meta.licence) === 'string' && (meta.license ?? meta.licence).trim()
    const tags = Array.isArray(meta.tags) ? meta.tags.map(String).slice(0, 12) : []
    const role = typeof meta.role === 'string' ? meta.role : typeof meta.kind === 'string' ? meta.kind : tags[0] ?? 'other'
    list.push({
      name: sound, bank: pack, short: sound, call: plain ? `s("${sound}")` : `s("${sound}").bank("${pack}")`, legacy: `s("${pack}_${sound}")`,
      role, tags: [...new Set([role, ...tags])].filter(t => t !== 'other'), variants: urls.length, seconds: null,
      source: typeof meta.source === 'string' ? meta.source : null, credit: typeof meta.credit === 'string' ? meta.credit : '',
      license: licence ?? '', spdx: licenceId(licence || ''), missingLicence: !licence,
      bpm: Number(meta.bpm) || null, key: typeof meta.key === 'string' ? meta.key : null, notes: typeof meta.notes === 'string' ? meta.notes : '', sidecar: meta._bad ? 'invalid JSON' : meta._ok ? 'ok' : 'missing',
    })
  }
  await wa.samples(map, '', {tag: 'user'})
  H.sampleMap = map
  H.projectSounds = portable
  H.soundKeys = new Set(Object.keys(map))
  H.offSource = registerSoundSource('folder', {name: S.name, sounds: list.map(s => ({...s, key: `${pack}_${s.name}`, license: s.missingLicence ? '' : s.spdx, role: s.role === 'other' ? undefined : s.role}))})
  const missing = list.filter(s => s.missingLicence).map(s => s.name)
  if (missing.length && !H.asked.has('licence:' + missing.join())) {
    H.asked.add('licence:' + missing.join())
    toast.warning(`${missing.length === 1 ? missing[0] + ' has' : missing.length + ' samples have'} no licence`, {description: `Add samples/<name>.json with "license" (an SPDX or CC id, or "own work") in ${S.name}.`})
  }
  set({sounds: list})
}

// ─── Plugins: plugins/<id>/ ──────────────────────────────────

// Plugins are code that runs here, like songs. Folder plugins are offered to
// lib/extensions/plugins.ts, which keeps them pending until the person allows them
// (remembered per id and code hash); this file asks.
// Pass only the approved object URLs into the isolated render context. The
// renderer rechecks each content hash before loading the plugin.
export function renderSources(): import('../contracts').FolderSources {
  const enabled = []
  for (const {manifest, hash, url} of H.plugins.values()) {
    if (plugins.pluginState(manifest.id) === 'allowed') enabled.push({manifest, hash, url})
  }
  return {plugins: enabled, samples: H.sampleMap ?? {}}
}

function clearPlugins() {
  for (const p of H.plugins.values()) {
    plugins.withdrawPlugin(p.manifest.id)
    toast.dismiss('plugin-' + p.manifest.id)
    if (p.url) URL.revokeObjectURL(p.url)
  }
  H.asked.clear()
  H.plugins = new Map()
}

const sha = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('')

async function loadPlugins() {
  const root = await dir('plugins', false)
  const seen = new Set()
  let changed = false
  if (root) for await (const [id, h] of root.entries()) {
    if (h.kind !== 'directory' || !/^[a-z0-9][a-z0-9-]*$/.test(id)) continue
    // The loader always prefers the native plugin. Do not prompt for a shadowed folder copy.
    if (bundledPlugins().some(m => m.id === id)) continue
    const [mf, code] = await Promise.all([fileOf(h, 'plugin.json'), fileOf(h, 'index.js')])
    if (!mf || !code) continue
    const key = mf.lastModified + ':' + mf.size + ':' + code.lastModified + ':' + code.size
    if (H.plugins.get(id)?.key === key) { seen.add(id); continue }
    let manifest
    try {
      const data: unknown = JSON.parse(await mf.text())
      validatePlugin(id, data)
      manifest = {...data, folder: S.name}
    } catch (error) {
      const issue = 'invalid:' + id + ':' + key
      if (!H.asked.has(issue)) toast.error('Cannot load plugin ' + id, {description: error.message, id: 'invalid-' + id})
      H.asked.add(issue)
      continue
    }
    seen.add(id)
    const text = await code.text()
    const prev = H.plugins.get(id)
    if (prev?.url) { URL.revokeObjectURL(prev.url); H.asked.delete(id + ':' + prev.hash); toast.dismiss('plugin-' + id) }
    const url = URL.createObjectURL(new Blob([text], {type: 'text/javascript'}))
    const hash = await sha(JSON.stringify([manifest, text]))
    H.plugins.set(id, {key, manifest, url, hash})
    plugins.offerPlugin({manifest, hash, load: () => import(/* webpackIgnore: true */ url)})
    changed = true
  }
  for (const [id, plugin] of H.plugins) if (!seen.has(id)) {
    URL.revokeObjectURL(plugin.url)
    H.asked.delete(id + ':' + plugin.hash)
    H.plugins.delete(id)
    plugins.withdrawPlugin(id)
    toast.dismiss('plugin-' + id)
    changed = true
  }
  if (changed) syncPlugins()
}

function syncPlugins() {
  set({plugins: [...H.plugins.values()].map(p => ({...p.manifest, state: plugins.pluginState(p.manifest.id), uses: `// @uses ${p.manifest.id}`}))})
  for (const p of H.plugins.values()) if (plugins.pluginState(p.manifest.id) === 'pending') askPlugin(p)
}

// The files of plugins/<id>/ that the library accepts, for a pull request.
export async function pluginFiles(id: string, accept: RegExp) {
  need()
  const root = await dir('plugins', false)
  const top = root && await root.getDirectoryHandle(id).catch(() => null)
  if (!top) throw new Error(`plugins/${id} is no longer in the folder`)
  const out: {path: string, content: string | Blob}[] = []
  const walk = async (h: FileSystemDirectoryHandle, base: string) => {
    for await (const [name, e] of h.entries()) {
      const path = base + name
      if (e.kind === 'directory') { if (base === '' && name === 'art') await walk(e as FileSystemDirectoryHandle, 'art/'); continue }
      if (!accept.test(path)) continue
      const f = await (e as FileSystemFileHandle).getFile()
      out.push({path, content: /\.(webp|png)$/.test(path) ? f : await f.text()})
    }
  }
  await walk(top, '')
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

export function reviewFolderPlugin(id: string) {
  const p = H.plugins.get(id)
  if (!p || plugins.pluginState(id) === 'allowed') return
  H.asked.delete(id + ':' + p.hash)
  askPlugin(p)
}

function askPlugin(p) {
  const m = p.manifest
  if (H.asked.has(m.id + ':' + p.hash)) return
  H.asked.add(m.id + ':' + p.hash)
  toast(`New plugin from your agent: ${m.name ?? m.id}`, {
    id: 'plugin-' + m.id,
    description: `${m.description ? m.description + ' ' : ''}It's code in ${S.name}/plugins/${m.id} and runs in this page, like your songs. Enable it?`,
    duration: Infinity,
    action: {label: 'Enable', onClick: () => plugins.allowPlugin(m.id, p.hash)},
    cancel: {label: 'Block', onClick: () => plugins.blockPlugin(m.id)},
  })
}

if (typeof window !== 'undefined' && !H.pluginHooks) {
  H.pluginHooks = true
  plugins.onPluginsChange(() => {
    if (!H.dir) return
    set({plugins: S.plugins.map(p => ({...p, state: plugins.pluginState(p.id)}))})
    for (const fn of H.pluginListeners) fn()
  })
  // A song that needs a pending plugin asks again, even if the toast was dismissed.
  engine.subscribe((type, st) => {
    if (type === 'error' && st.error?.code === 'plugin-pending') reviewFolderPlugin(st.error.plugin?.id)
  })
}

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  // Development only: drive folder mode without the native picker, e.g. with
  // a folder from navigator.storage.getDirectory() (OPFS).
  window.__128folder = {use, disconnect, getState, report, parseCommand, H}
}
