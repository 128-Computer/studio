// SPDX-License-Identifier: AGPL-3.0-or-later
// One newest-first list per song. Only source text is versioned.
import {isFolderId, slugOf} from './folderPath.ts'

export type Version = {
  id: string
  at: number
  kind: 'auto' | 'save' | 'restore' | 'discard' | 'named'
  name?: string
  code: string
}
export type VersionTarget = {slug: string, root?: FileSystemDirectoryHandle}
type Reason = Pick<Version,'kind' | 'name'>
const limit = 30

export function summary({id, at, kind, name}: Version) { return {id, at, kind, name} }

export function nextVersions(list: Version[], v: Version) {
  const last = list[0]
  if (last?.code === v.code && v.kind !== 'named') return list
  let n = 0
  return [v, ...list].filter(row => row.kind === 'named' || ++n <= limit)
}

export function decodeHistory(data: unknown): Version[] {
  const file = data as {version: number, versions: Version[]}
  if (file?.version !== 1 || !Array.isArray(file.versions) || !file.versions.every(v =>
    typeof v?.id === 'string' && Number.isSafeInteger(v.at) && Number.isFinite(new Date(v.at).getTime()) && typeof v.code === 'string' &&
    ['auto','save','restore','discard','named'].includes(v.kind) && (v.name == null || typeof v.name === 'string'))) {
    throw new Error('Unrecognized version history. The existing file was left untouched.')
  }
  return file.versions
}

type Update = (rows: Version[]) => Version[]
async function inFolder(root: FileSystemDirectoryHandle, name: string, update?: Update) {
  let dir: FileSystemDirectoryHandle
  let rows: Version[] = []
  const options = {create: !!update}
  try {
    const meta = await root.getDirectoryHandle('.128', options)
    dir = await meta.getDirectoryHandle('history', options)
    const file = await (await dir.getFileHandle(name)).getFile()
    rows = decodeHistory(JSON.parse(await file.text()))
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e
    if (!update) return []
    if (!dir) throw e
  }
  const next = update ? update(rows) : rows
  if (next !== rows) {
    const writable = await (await dir.getFileHandle(name, {create: true})).createWritable()
    try {
      await writable.write(JSON.stringify({version: 1, versions: next}))
      await writable.close()
    } catch (e) {
      await writable.abort().catch(() => {})
      throw e
    }
  }
  return next
}

let db: Promise<IDBDatabase>
function database() {
  return db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('128-history', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('songs')
    r.onsuccess = () => {
      r.result.onversionchange = () => { r.result.close(); db = null }
      resolve(r.result)
    }
    r.onerror = () => { db = null; reject(r.error) }
  })
}

// IndexedDB serializes read-modify-write across tabs in one transaction.
async function inBrowser(slug: string, update?: Update) {
  const connection = await database()
  return new Promise<Version[]>((resolve, reject) => {
    const tx = connection.transaction('songs', update ? 'readwrite' : 'readonly')
    const store = tx.objectStore('songs')
    const request = store.get(slug)
    let next: Version[]
    tx.oncomplete = () => resolve(next)
    tx.onabort = () => reject(tx.error ?? new Error('Could not save history in this browser.'))
    request.onsuccess = () => {
      try {
        const rows = request.result == null ? [] : decodeHistory(request.result)
        next = update ? update(rows) : rows
        if (next !== rows) {
          if (!next.length) store.delete(slug)
          else store.put({version: 1, versions: next}, slug)
        }
      } catch (e) { tx.abort(); reject(e) }
    }
  })
}

async function access({slug, root}: VersionTarget, update?: Update) {
  if (isFolderId(slug)) {
    const key = slugOf(slug)
    if (!root || !/^[\w-]+$/.test(key)) throw new Error('Reconnect the song folder first.')
    // The folder watcher, editor, and agent channel can all write at once.
    return navigator.locks.request('128-history:' + key, () => inFolder(root, key + '.json', update))
  }
  if (!/^my-[\w-]+$/.test(slug)) throw new Error('Open a browser or connected folder song first.')
  return inBrowser(slug, update)
}

// A minute of *inactivity*, not a minute from the first keystroke.
// A browser save and an external file edit are separate streams. A handoff
// keeps the previous writer's last take, even within the same minute.
export function editGroups() {
  const recent = new Map<string, {kind: Version['kind'], at: number}>()
  return (slug: string, kind: Version['kind'], at: number) => {
    if (kind !== 'auto' && kind !== 'save') {
      recent.delete(slug)
      return true
    }
    const prev = recent.get(slug)
    recent.set(slug, {kind, at})
    return !prev || prev.kind !== kind || at < prev.at || at - prev.at >= 60_000
  }
}

const browser = editGroups()
const folders = new WeakMap<FileSystemDirectoryHandle, ReturnType<typeof editGroups>>()
function groups({root}: VersionTarget) {
  if (!root) return browser
  if (!folders.has(root)) folders.set(root, editGroups())
  return folders.get(root)
}

export const versions = (target: VersionTarget) => access(target)
export async function recordVersion(target: VersionTarget, code: string, reason: Reason) {
  const name = reason.name?.trim()
  if (reason.kind === 'named' && (!name || name.length > 100)) throw new Error('Choose a checkpoint name of 1 to 100 characters.')
  const at = Date.now()
  const capture = groups(target)
  // Browser-only songs can autosave and receive an explicit save in
  // the same edit. Both go through the same browser writer.
  const stream = !target.root && reason.kind === 'save' ? 'auto' : reason.kind
  if (!capture(target.slug, stream, at)) return null
  try {
    const rows = await access(target, list => nextVersions(list, {
      id: crypto.randomUUID(), at, kind: reason.kind, name, code,
    }))
    window.dispatchEvent(new CustomEvent('128-history', {detail: target.slug}))
    return summary(rows[0])
  } catch (e) {
    capture(target.slug, 'discard', at)
    throw e
  }
}

// Keep the rows in memory only for the lifetime of the existing deletion undo.
export async function takeBrowserHistory(slug: string) {
  let removed: Version[] = []
  await inBrowser(slug, rows => { removed = rows; return [] })
  return () => inBrowser(slug, rows => [...rows, ...removed])
}
