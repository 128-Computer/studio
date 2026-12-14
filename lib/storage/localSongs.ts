// Songs you brought or started here, kept in this browser until accounts
// exist. Ids start with "my-" so they never collide with library slugs.
import {recordVersion} from './versionHistory'
import {toast} from 'sonner'
import {parseMeta} from '../song/parse'

export const LOCAL_SONGS_KEY = '128.mysongs'
const all = (): Record<string, {code: string, created: number, updated: number}> => { try { return JSON.parse(localStorage.getItem(LOCAL_SONGS_KEY)) ?? {} } catch { return {} } }
const save = m => { localStorage.setItem(LOCAL_SONGS_KEY, JSON.stringify(m)); dispatchEvent(new Event('128-mysongs')) }

export const isLocal = id => typeof id === 'string' && id.startsWith('my-')
export const getLocal = id => all()[id]?.code ?? null
export function putLocal(id: string, code: string, kind: 'auto' | 'save' | 'restore' = 'save') {
  const m = all(), old = m[id]
  m[id] = {code, created: old?.created ?? Date.now(), updated: Date.now()}
  save(m)
  if (old && old.code !== code && kind !== 'restore') {
    recordVersion({slug:id}, old.code, {kind}).catch(e =>
      toast.error('Could not save version history', {id: 'version-error', description: e.message}))
  }
}
export function removeLocal(id) { const m = all(); delete m[id]; save(m) }
export function listLocal() {
  return Object.entries(all()).map(([id, s]) => ({...parseMeta(s.code, id), slug: id, modified: s.updated, mine: true}))
    .sort((a, b) => b.modified - a.modified)
}
export function createLocal(code: string, title?: string) {
  const t = title || parseMeta(code, 'untitled').title || 'untitled'
  const base = String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'song'
  const id = 'my-' + base + '-' + Math.random().toString(36).slice(2, 6)
  putLocal(id, code)
  return id
}

// Does this text look like a Strudel song (vs. a URL or prose)?
export const looksLikeSong = text => text.length > 8 && /\b(s|sound|note|n|stack|arrange|samples|setcpm|setcps)\s*\(|\$:|^\s*[a-z_]\w*\s*:/m.test(text)

export const BLANK = title => `// @title ${title}
// @genre
// @bpm 128
// @by You

setcpm(128/4)

`

export const STARTER = `await pack('afterhours')

// Kick
kick: s("floor*4").bank("afterhours").gain(.9)

// Hats
hats: s("~ silk ~ silk").bank("afterhours").gain(.35)

// Bass
bass: note("<c2 c2 eb2 g1>").s("sawtooth").lpf(400).decay(.2).sustain(0)
`
