// SPDX-License-Identifier: AGPL-3.0-or-later
// One row per short-lived connection, one outstanding operation. No identity,
// filesystem access or code execution on the relay. An approval link, the agent
// receipt and the browser credential each work on a different interface.
import {readJson} from './_request.ts'

type Statement = {
  bind(...values: unknown[]): Statement
  first<T>(): Promise<T | null>
  run(): Promise<unknown>
}
export type StudioDB = {prepare(sql: string): Statement}
type Phase = 'pending' | 'declined' | 'idle' | 'queued' | 'ready' | 'closed'
type Row = {phase: Phase, writer: string, payload: string, expires: number, job: string, initial: string}
const minute = 60_000
const site = 'https://128.computer'
const hex = (data: Uint8Array) => Array.from(data, b => b.toString(16).padStart(2, '0')).join('')
const id = () => hex(crypto.getRandomValues(new Uint8Array(16)))
const hash = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
const valid = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)

// The second half of each credential is the same per-session encryption key.
// Store only hashes and authenticated ciphertext. Even a stale database backup
// cannot recover a proposed edit, shared source or an audio result on its own.
async function cipher(token: string) {
  const key = Uint8Array.from(token.slice(32).match(/../g)!, b => parseInt(b, 16))
  return crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt','decrypt'])
}

async function seal(token: string, job: string, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const additionalData = new TextEncoder().encode(job)
  const bytes = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData}, await cipher(token),
    new TextEncoder().encode(JSON.stringify(value))))
  let text = ''
  for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.subarray(i, i + 16384))
  return btoa(String.fromCharCode(...iv) + text)
}

// Spacefast rejected single large SQL bindings in production. Keep the common
// case inline. Publish a short reference only after every ciphertext part is
// written, so a failed upload never makes a partial result readable.
const partSize = 40_000
const partTable = `CREATE TABLE IF NOT EXISTS studio_parts (
  batch_id VARCHAR(32) NOT NULL, part_no INT NOT NULL, ciphertext TEXT NOT NULL,
  expires BIGINT NOT NULL, PRIMARY KEY (batch_id, part_no)
)`
async function discard(db: StudioDB, payload: string | null) {
  if (payload?.startsWith('@'))
    await db.prepare('DELETE FROM studio_parts WHERE batch_id = ?').bind(payload.slice(1,33)).run()
}

async function stage(db: StudioDB, ciphertext: string, expires: number) {
  if (ciphertext.length <= partSize) return ciphertext
  const batch = id(), count = Math.ceil(ciphertext.length / partSize)
  const ref = '@' + batch + ':' + count
  await ensureStudioSchema(db)
  try {
    for (let i = 0; i < count; i++) {
      const part = ciphertext.slice(i * partSize, (i + 1) * partSize)
      await db.prepare('INSERT INTO studio_parts (batch_id, part_no, ciphertext, expires) VALUES (?, ?, ?, ?)')
        .bind(batch, i, part, expires).run()
    }
    return ref
  } catch (error) {
    await discard(db, ref)
    throw error
  }
}

async function unseal(db: StudioDB, token: string, row: Row) {
  let payload = row.payload
  if (payload.startsWith('@')) {
    const batch = payload.slice(1,33), count = Number(payload.slice(34))
    if (!Number.isInteger(count) || count < 2 || count > 18) throw Error('Invalid payload size')
    payload = ''
    for (let i = 0; i < count; i++) {
      const part = await db.prepare('SELECT ciphertext FROM studio_parts WHERE batch_id = ? AND part_no = ? AND expires > ?')
        .bind(batch, i, Date.now()).first<{ciphertext:string}>()
      if (!part) throw Error('Missing payload')
      payload += part.ciphertext
    }
  }
  const bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0))
  const additionalData = new TextEncoder().encode(row.job)
  const data = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData}, await cipher(token), bytes.subarray(12))
  return JSON.parse(new TextDecoder().decode(data))
}

const schemaReady = new WeakMap<object, Promise<void>>()
const lastSweep = new WeakMap<object, number>()

function ensureStudioSchema(db: StudioDB) {
  let p = schemaReady.get(db)
  if (!p) {
    p = (async () => {
      await db.prepare(`CREATE TABLE IF NOT EXISTS studio_sessions (
        approval VARCHAR(64) PRIMARY KEY, receipt VARCHAR(64) UNIQUE NOT NULL, writer VARCHAR(64) UNIQUE,
        phase VARCHAR(16) NOT NULL, initial VARCHAR(12) NOT NULL, expires BIGINT NOT NULL,
        job VARCHAR(32) NOT NULL, payload MEDIUMTEXT, last_job BIGINT NOT NULL
      )`).run()
      await db.prepare(partTable).run()
      for (const idx of [
        'CREATE INDEX studio_sessions_expires ON studio_sessions (expires)',
        'CREATE INDEX studio_parts_expires ON studio_parts (expires)',
      ]) await db.prepare(idx).run().catch(() => {})
    })()
    p.catch(() => schemaReady.delete(db))
    schemaReady.set(db, p)
  }
  return p
}

async function prepare(db: StudioDB, forceSweep = false) {
  await ensureStudioSchema(db)
  const now = Date.now()
  if (!forceSweep && now - (lastSweep.get(db) ?? 0) < 30_000) return
  lastSweep.set(db, now)
  await db.prepare('DELETE FROM studio_parts WHERE expires <= ?').bind(now).run()
  await db.prepare('DELETE FROM studio_sessions WHERE expires <= ?').bind(now).run()
}

async function lookup(db: StudioDB, kind: 'approval'|'receipt'|'writer', token: string) {
  if (!valid(token)) return null
  return db.prepare('SELECT phase, writer, job, payload, expires, initial FROM studio_sessions WHERE ' + kind + ' = ? AND expires > ?')
    .bind(await hash(token), Date.now()).first<Row>()
}

async function close(db: StudioDB, kind: 'receipt'|'writer', token: string, row: Row) {
  await db.prepare("UPDATE studio_sessions SET phase = 'closed', payload = NULL WHERE " + kind + " = ? AND phase <> 'declined'")
    .bind(await hash(token)).run()
  await discard(db, row.payload)
  return {status: 'closed'}
}

export const actions = ['measure','analyze','presence','read_code','github_status','propose_edit','gain','audio','play','pause','seek','disconnect'] as const
export type Operation = {action: typeof actions[number], code?: string, bar?: number, revision?: string, track?: string, percent?: number, firstTake?: boolean, note?: string, status?: 'working'|'done'}

export async function connect(db: StudioDB, initial: 'measure'|'idle'|{code: string}, who?: string) {
  await prepare(db, true)
  const secret = id(), approval = id() + secret, session = id() + secret
  const job = id()
  const expires = Date.now() + 5 * minute
  const creating = typeof initial === 'object'
  const payload = creating || who ? await stage(db, await seal(approval, job, {code: creating ? initial.code : undefined, who}), expires) : null
  try {
    await db.prepare(`INSERT INTO studio_sessions (approval, receipt, phase, initial, expires, job, last_job, payload)
      VALUES (?, ?, 'pending', ?, ?, ?, 0, ?)`)
      .bind(await hash(approval), await hash(session), creating ? 'create' : initial, expires, job, payload).run()
  } catch (error) {
    await discard(db, payload)
    throw error
  }
  return {
    url: site + '/#connect=' + approval, session,
    next: creating
      ? 'Show only the clickable URL. Ask the user to review and create the song within five minutes, leave the tab open and tell you when ready. Keep session private. Call studio_status for the first clip and levels. If your client rejects audio, retry with format summary.'
      : 'Show only the clickable approval URL. Keep session private and out of links. Ask the listener to approve within five minutes and tell you when ready. Call studio_status with session. Never ask them for a code.'
  }
}

export async function status(db: StudioDB, session: string) {
  let row = await lookup(db, 'receipt', session)
  // Disconnect and replacement discard old clip parts immediately. If a
  // multipart read races either operation, report the new state. Never return
  // a partial clip or silently suppress an error on an unchanged job.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!row) return {status: 'expired'}
    if (row.phase !== 'ready') return {status: row.phase}
    if (!row.payload.startsWith('@')) return {status: 'ready', job: row.job, result: await unseal(db, session, row)}
    let result: Record<string, unknown>
    try { result = await unseal(db, session, row) }
    catch (error) {
      const current = await lookup(db, 'receipt', session)
      if (current?.phase === 'ready' && current.job === row.job) throw error
      row = current
      continue
    }
    const current = await lookup(db, 'receipt', session)
    if (current?.phase === 'ready' && current.job === row.job)
      return {status: 'ready', job: row.job, result}
    row = current
  }
  return {status: row?.phase === 'ready' ? 'queued' : row?.phase ?? 'expired', retryAfterSeconds: 1}
}

export async function enqueue(db: StudioDB, session: string, op: Operation) {
  const row = await lookup(db, 'receipt', session)
  if (!row) return {status: 'expired'}
  if (op.action === 'disconnect') return close(db, 'receipt', session, row)
  if (row.phase !== 'idle' && row.phase !== 'ready') return {status: row.phase, accepted: false}
  const job = id(), now = Date.now()
  const payload = await stage(db, await seal(session, job, op), row.expires)
  await db.prepare(`UPDATE studio_sessions SET job = ?, phase = 'queued', payload = ?, last_job = ?
    WHERE receipt = ? AND job = ? AND phase = ? AND expires > ? AND last_job <= ?`)
    .bind(job, payload, now, await hash(session), row.job, row.phase, now, now - 1000).run()
  const current = await lookup(db, 'receipt', session)
  if (current?.job !== job || current.phase === 'closed') {
    await discard(db, payload)
    return {accepted: false, status: current?.phase ?? 'expired', retryAfterSeconds: 2}
  }
  await discard(db, row.payload)
  return {accepted: true, job, status: current.phase, next: 'Check studio_status after a few seconds. The browser may need approval.'}
}

const studioOrigins = (env: Record<string, string | undefined> = {}) => {
  const list = [site, 'https://www.128.computer', ...(env.SITE_URL ? [env.SITE_URL] : []), ...(env.GITHUB_ALLOWED_ORIGINS ? env.GITHUB_ALLOWED_ORIGINS.split(',') : [])]
  return new Set(list.map(s => s.trim().replace(/\/+$/, '')).filter(Boolean))
}

// The browser has no agent credential. A used link can never read a job,
// recover a browser credential or choose a different song for a session.
export async function browserSession(request: Request, db: StudioDB, env: Record<string, string | undefined> = {}) {
  const reply = (status: string, code = 200, fields = {}) =>
    Response.json({status, ...fields}, {status: code, headers: {'Cache-Control': 'private, no-store'}})
  const origin = request.headers.get('origin') ?? ''
  if (request.method !== 'POST' || !studioOrigins(env).has(origin) ||
      request.headers.get('content-type') !== 'application/json') return reply('forbidden', 403)
  if (!db) return reply('unavailable', 503)
  await ensureStudioSchema(db)
  const body = await readJson(request, 512 * 1024).catch(() => null) as Record<string, unknown> | null
  if (!body) return reply('invalid', 400)
  const {action, approval, writer, job, result} = body
  try {
    if (valid(approval)) {
      const row = await lookup(db, 'approval', approval)
      if (!row) return reply('expired', 410)
      if (row.phase !== 'pending') return reply('used', 409)
      const creating = row.initial === 'create'
      if (action === 'inspect') {
        const draft = row.payload ? await unseal(db, approval, row) : null
        return reply('pending', 200, {initial: row.initial, remaining: Number(row.expires) - Date.now(), code: draft?.code, who: draft?.who})
      }
      // A stale browser must never pair a creation link to an existing project.
      if (action !== (creating ? 'allow_create' : 'allow') && action !== 'decline') return reply('invalid', 400)
      // Conditional update plus a unique marker works on SQLite and MySQL
      // without relying on driver-specific affected-row counts.
      const client = id() + approval.slice(32), marker = await hash(client)
      const queued = (creating || row.initial === 'measure') && action !== 'decline'
      const phase = action === 'decline' ? 'declined' : queued ? 'queued' : 'idle'
      const payload = queued ? await seal(client, row.job, creating ? {action: 'audio', firstTake: true} : {action: 'measure'}) : null
      await db.prepare("UPDATE studio_sessions SET phase = ?, writer = ?, expires = ?, payload = ? WHERE approval = ? AND phase = 'pending' AND expires > ?")
        .bind(phase, marker, Date.now() + (phase === 'declined' ? 5 : 60) * minute, payload, await hash(approval), Date.now()).run()
      if ((await lookup(db, 'approval', approval))?.writer !== marker) return reply('used', 409)
      await discard(db, row.payload)
      return reply(phase, 200, action === 'decline' ? {} : {writer: client})
    }
    if (!valid(writer)) return reply('invalid', 400)
    const row = await lookup(db, 'writer', writer)
    if (!row) return reply('expired', 410)
    if (action === 'disconnect') {
      await close(db, 'writer', writer, row)
      return reply('closed')
    }
    if (action === 'poll') return reply(row.phase, 200, row.phase === 'queued'
      ? {job: row.job, operation: await unseal(db, writer, row)} : {})
    if (action !== 'finish' || row.phase !== 'queued' || job !== row.job || !result || typeof result !== 'object')
      return reply('stale', 409)
    const payload = await stage(db, await seal(writer, row.job, result), row.expires)
    await db.prepare("UPDATE studio_sessions SET phase = 'ready', payload = ? WHERE writer = ? AND job = ? AND phase = 'queued' AND expires > ?")
      .bind(payload, await hash(writer), job, Date.now()).run()
    if (payload.startsWith('@')) {
      const current = await lookup(db, 'writer', writer)
      if (current?.payload !== payload) {
        await discard(db, payload)
        return reply('stale', 409)
      }
    }
    await discard(db, row.payload)
    return reply('ready')
  } catch { return reply('unavailable', 503) }
}
