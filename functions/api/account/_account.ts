// SPDX-License-Identifier: AGPL-3.0-or-later
// Lightweight accounts behind /api/account. Signing in with GitHub keeps a
// profile row: id, login, name, avatar, the email GitHub shares (shown to
// admins only with opt-in), sign-in times and counts. Songs stay with the
// person. Every signed-in call carries the GitHub user token and is checked
// against GET https://api.github.com/user, so the id always comes from
// GitHub. Anonymous usage counts are per day and name only.
//
// Env: DB (D1 API), ADMIN_GITHUB_LOGINS (comma-separated, any case),
// GITHUB_ALLOWED_ORIGINS (comma-separated, default https://128.computer).
//
// /event is anonymous and can't be rate-limited per IP without state, so a
// determined client can inflate the counters. They are for trends, not money.
import {bump, ensureSchema, num, rows, type DB} from './_db.ts'

export type Env = Record<string, any> & {DB?: DB}
type Fetch = typeof fetch

const API = 'https://api.github.com'
const MAX_REPLY = 100_000
const DAY = 86_400_000
const PAGE = 50
export const EVENTS = new Set(['play', 'share_link', 'save_github', 'freesound_add', 'community_open', 'song_create', 'sign_in', 'community_submit'])
export const USER_EVENTS = new Set(['save_github', 'share_link', 'community_submit'])
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const TOKEN = /^[\w.-]{20,255}$/
const EMAIL = /^[^\s@,;"<>]{1,64}@[^\s@,;"<>]{1,255}$/

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), {status,
  headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers}})

export const allowedOrigins = (env: Env) => String(env.GITHUB_ALLOWED_ORIGINS || 'https://128.computer').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)
export const admins = (env: Env) => new Set(String(env.ADMIN_GITHUB_LOGINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean))

// Browsers leave Origin off same-origin GETs, so GETs fall back to the Referer.
export function requestOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== 'null') return origin
  if (request.method !== 'GET') return null
  try { return new URL(request.headers.get('referer') ?? '').origin } catch { return null }
}

export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export type GitHubUser = {id: number, login: string, name: string | null, avatar_url: string | null}

export function readUser(body: any): GitHubUser | null {
  if (!body || typeof body !== 'object') return null
  const id = body.id
  if (!Number.isSafeInteger(id) || id <= 0 || typeof body.login !== 'string' || !LOGIN.test(body.login)) return null
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 255) : null
  let avatar: string | null = null
  try {
    const u = new URL(body.avatar_url)
    if (u.protocol === 'https:' && u.hostname === 'avatars.githubusercontent.com' && u.href.length <= 500) avatar = u.href
  } catch {}
  return {id, login: body.login, name, avatar_url: avatar}
}

export const validEmail = (v: unknown): v is string => typeof v === 'string' && v.length <= 320 && EMAIL.test(v)

// The primary verified address, or null. undefined means GitHub didn't say.
export function readEmail(list: any): string | null | undefined {
  if (!Array.isArray(list)) return undefined
  const primary = list.find(e => e && e.primary === true && e.verified === true)
  return primary && validEmail(primary.email) ? primary.email : null
}

async function github(fetcher: Fetch, token: string, path: string) {
  try {
    const res = await fetcher(API + path, {redirect: 'manual', signal: AbortSignal.timeout(5000),
      headers: {authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': '128.computer'}})
    if (res.status === 403 && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.get('retry-after'))) return {status: 429, json: null}
    if (Number(res.headers.get('content-length')) > MAX_REPLY) return {status: 502, json: null}
    const text = await res.text()
    if (text.length > MAX_REPLY) return {status: 502, json: null}
    let body: unknown = null
    try { body = text ? JSON.parse(text) : null } catch {}
    if (res.status === 403 && typeof (body as any)?.message === 'string' && /rate limit/i.test((body as any).message)) return {status: 429, json: body}
    return {status: res.status, json: body}
  } catch { return {status: 504, json: null} }
}

const bearer = (request: Request) => {
  const m = (request.headers.get('authorization') ?? '').match(/^Bearer ([^\s]+)$/)
  return m && TOKEN.test(m[1]) ? m[1] : null
}

type Who = {user: GitHubUser, token: string} | {error: Response}

async function verify(request: Request, fetcher: Fetch): Promise<Who> {
  const token = bearer(request)
  if (!token) return {error: json({error: 'signed out'}, 401)}
  const r = await github(fetcher, token, '/user')
  if (r.status === 429) return {error: json({error: 'github rate limited'}, 503)}
  if (r.status === 401 || r.status === 403) return {error: json({error: 'signed out'}, 401)}
  const user = r.status === 200 ? readUser(r.json) : null
  if (!user) return {error: json({error: 'github unavailable'}, 502)}
  return {user, token}
}

async function readBody(request: Request, max: number) {
  if (Number(request.headers.get('content-length')) > max) return {error: json({error: 'body'}, 413)}
  const text = await request.text()
  if (text.length > max) return {error: json({error: 'body'}, 413)}
  if (!text) return {body: {}}
  try { return {body: JSON.parse(text)} } catch { return {error: json({error: 'body'}, 400)} }
}

const COLUMNS = 'github_id, login, name, avatar_url, email, email_opt_in, consent_at, created_at, last_seen_at, sign_ins'

function profile(row: any, env: Env) {
  return {
    github_id: num(row.github_id), login: row.login, name: row.name ?? null, avatar_url: row.avatar_url ?? null,
    html_url: 'https://github.com/' + row.login, email: row.email ?? null, email_opt_in: num(row.email_opt_in) === 1,
    consent_asked: row.consent_at != null, created_at: num(row.created_at), last_seen_at: num(row.last_seen_at),
    sign_ins: num(row.sign_ins), admin: admins(env).has(String(row.login).toLowerCase()),
  }
}

const findUser = (db: DB, id: number) => db.prepare(`SELECT ${COLUMNS} FROM users WHERE github_id = ?`).bind(id).first()

async function hello(db: DB, env: Env, who: {user: GitHubUser, token: string}, signIn: boolean, fetcher: Fetch, now: number) {
  const {user} = who
  const r = await github(fetcher, who.token, '/user/emails')
  // 403/404: the app has no email permission (yet). Keep what we had.
  const email = r.status === 200 ? readEmail(r.json) : undefined
  const existing = await findUser(db, user.id)
  const update = () => db.prepare(`UPDATE users SET login = ?, name = ?, avatar_url = ?, ${email !== undefined ? 'email = ?, ' : ''}last_seen_at = ?, sign_ins = sign_ins + ? WHERE github_id = ?`)
    .bind(...[user.login, user.name, user.avatar_url, ...(email !== undefined ? [email] : []), now, signIn ? 1 : 0, user.id]).run()
  if (existing) await update()
  else {
    try {
      await db.prepare(`INSERT INTO users (${COLUMNS}) VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, 1)`)
        .bind(user.id, user.login, user.name, user.avatar_url, email ?? null, now, now).run()
    } catch { await update() }
  }
  if (signIn || !existing) await bump(db, 'events', ['day', dayOf(now)], ['name', 'sign_in'])
  return profile(await findUser(db, user.id), env)
}

async function summary(db: DB, now: number) {
  const count = async (sql: string, ...args: unknown[]) => num((await db.prepare(sql).bind(...args).first<{n: unknown}>())?.n)
  const days = Array.from({length: 30}, (_, i) => dayOf(now - (29 - i) * DAY))
  const since = Date.parse(days[0] + 'T00:00:00Z')
  const totals = {
    users: await count('SELECT COUNT(*) AS n FROM users'),
    newThisWeek: await count('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', now - 7 * DAY),
    active7: await count('SELECT COUNT(*) AS n FROM users WHERE last_seen_at >= ?', now - 7 * DAY),
    active30: await count('SELECT COUNT(*) AS n FROM users WHERE last_seen_at >= ?', now - 30 * DAY),
    optedIn: await count('SELECT COUNT(*) AS n FROM users WHERE email_opt_in = 1 AND email IS NOT NULL'),
  }
  const index = new Map(days.map((d, i) => [d, i]))
  const signups = days.map(() => 0)
  for (const r of await rows<{created_at: unknown}>(db.prepare('SELECT created_at FROM users WHERE created_at >= ? LIMIT 100000').bind(since))) {
    const i = index.get(dayOf(num(r.created_at)))
    if (i != null) signups[i]++
  }
  const events: Record<string, number[]> = {}
  for (const r of await rows<{day: string, name: string, count: unknown}>(db.prepare('SELECT day, name, count FROM events WHERE day >= ?').bind(days[0]))) {
    const i = index.get(String(r.day))
    if (i == null || !EVENTS.has(r.name)) continue
    ;(events[r.name] ??= days.map(() => 0))[i] += num(r.count)
  }
  return {totals, days, signups, events}
}

export function readCursor(raw: string | null) {
  if (!raw) return null
  const m = raw.match(/^(\d{1,16})-(\d{1,16})$/)
  return m ? {at: Number(m[1]), id: Number(m[2])} : undefined
}

async function users(db: DB, cursor: {at: number, id: number} | null) {
  const where = cursor ? 'WHERE created_at < ? OR (created_at = ? AND github_id < ?) ' : ''
  const list = await rows<any>(db.prepare(`SELECT ${COLUMNS} FROM users ${where}ORDER BY created_at DESC, github_id DESC LIMIT ${PAGE + 1}`)
    .bind(...(cursor ? [cursor.at, cursor.at, cursor.id] : [])))
  const page = list.slice(0, PAGE)
  const counts = new Map<number, Record<string, number>>()
  if (page.length) {
    const ids = page.map(u => num(u.github_id))
    for (const r of await rows<any>(db.prepare(`SELECT github_id, name, count FROM user_events WHERE github_id IN (${ids.map(() => '?').join(', ')})`).bind(...ids))) {
      const c = counts.get(num(r.github_id)) ?? {}
      c[r.name] = num(r.count)
      counts.set(num(r.github_id), c)
    }
  }
  const last = page.at(-1)
  return {
    users: page.map(u => ({
      github_id: num(u.github_id), login: u.login, name: u.name ?? null, avatar_url: u.avatar_url ?? null, html_url: 'https://github.com/' + u.login,
      email: num(u.email_opt_in) === 1 ? u.email ?? null : null, created_at: num(u.created_at), last_seen_at: num(u.last_seen_at),
      sign_ins: num(u.sign_ins), counts: counts.get(num(u.github_id)) ?? {},
    })),
    next_cursor: list.length > PAGE && last ? `${num(last.created_at)}-${num(last.github_id)}` : null,
  }
}

// Quotes every field and defuses spreadsheet formulas.
export const csvField = (v: unknown) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return '"' + s.replace(/"/g, '""') + '"'
}

async function emailsCsv(db: DB) {
  const list = await rows<any>(db.prepare('SELECT login, name, email, consent_at FROM users WHERE email_opt_in = 1 AND email IS NOT NULL ORDER BY created_at LIMIT 100000'))
  const lines = [['email', 'login', 'name', 'opted_in_at'].join(',')]
  for (const u of list) if (validEmail(u.email)) lines.push([u.email, u.login, u.name, u.consent_at == null ? '' : new Date(num(u.consent_at)).toISOString()].map(csvField).join(','))
  return lines.join('\r\n') + '\r\n'
}

export async function handle(request: Request, env: Env, fetcher: Fetch = fetch, now = Date.now()): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/\/+$/, '').replace(/^.*?\/api\/account\/?/, '')
  const admin = path.startsWith('admin/')
  const method = admin ? 'GET' : 'POST'
  if (!['hello', 'consent', 'delete', 'event', 'admin/summary', 'admin/users', 'admin/emails.csv'].includes(path)) return json({error: 'not found'}, 404)
  if (request.method !== method) return json({error: 'method'}, 405, {allow: method})
  const origin = requestOrigin(request)
  if (!origin || !allowedOrigins(env).includes(origin)) return json({error: 'origin'}, 403)
  if (method === 'POST' && !/^(application\/json|text\/plain)\b/.test(request.headers.get('content-type') ?? '')) return json({error: 'content-type'}, 415)
  const db = env.DB
  if (!db || typeof db.prepare !== 'function') return json({error: 'not configured'}, 503)

  try {
    if (path === 'event') {
      const read = await readBody(request, 200)
      if ('error' in read) return read.error
      const name = read.body?.name
      if (typeof name !== 'string' || !EVENTS.has(name)) return json({error: 'name'}, 400)
      await ensureSchema(db)
      await bump(db, 'events', ['day', dayOf(now)], ['name', name])
      if (USER_EVENTS.has(name) && bearer(request)) {
        const who = await verify(request, fetcher)
        if ('user' in who && await findUser(db, who.user.id)) await bump(db, 'user_events', ['github_id', who.user.id], ['name', name])
      }
      return json({ok: true})
    }

    const who = await verify(request, fetcher)
    if ('error' in who) return who.error
    await ensureSchema(db)

    if (admin) {
      if (!admins(env).has(who.user.login.toLowerCase())) return json({error: 'not an admin'}, 403)
      if (path === 'admin/summary') return json(await summary(db, now))
      if (path === 'admin/users') {
        const cursor = readCursor(new URL(request.url).searchParams.get('cursor'))
        if (cursor === undefined) return json({error: 'cursor'}, 400)
        return json(await users(db, cursor))
      }
      return new Response(await emailsCsv(db), {headers: {'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store',
        'x-content-type-options': 'nosniff', 'content-disposition': `attachment; filename="128-emails-${dayOf(now)}.csv"`}})
    }

    const read = await readBody(request, 1000)
    if ('error' in read) return read.error
    const body = read.body ?? {}
    if (path === 'hello') return json(await hello(db, env, who, body.signIn === true, fetcher, now))
    if (path === 'delete') {
      await db.prepare('DELETE FROM user_events WHERE github_id = ?').bind(who.user.id).run()
      await db.prepare('DELETE FROM users WHERE github_id = ?').bind(who.user.id).run()
      return json({ok: true})
    }
    // consent
    if (typeof body.optIn !== 'boolean') return json({error: 'optIn'}, 400)
    if (!await findUser(db, who.user.id)) return json({error: 'no account'}, 404)
    await db.prepare('UPDATE users SET email_opt_in = ?, consent_at = ? WHERE github_id = ?').bind(body.optIn ? 1 : 0, now, who.user.id).run()
    return json(profile(await findUser(db, who.user.id), env))
  } catch {
    return json({error: 'database'}, 503)
  }
}
