// SPDX-License-Identifier: AGPL-3.0-or-later
// The GitHub token exchange behind /api/github. Stateless: it swaps a code or
// a refresh token for a user token. Tabs reuse the short-lived grant inside
// the same encrypted HttpOnly cookie. No server-side token storage or logs.
//
// Env: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_COOKIE_KEY (32 random
// bytes, base64), GITHUB_ALLOWED_ORIGINS (comma-separated, default
// https://128.computer).

export type Env = Record<string, string | undefined>
type Fetch = typeof fetch

export const COOKIE = '__Host-gh_refresh'
export const DEV_COOKIE = 'gh_refresh'
const DEV_COOKIE_PATH = '/api/github'
const AAD = new TextEncoder().encode('128.computer github refresh v1')
const TOKEN_URL = 'https://github.com/login/oauth/access_token'
const CALLBACK = '/github/callback'

const b64 = {
  encode: (bytes: Uint8Array) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') },
  decode: (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
}

export async function cookieKey(secret: string | undefined) {
  let raw: Uint8Array
  try { raw = b64.decode(String(secret ?? '').trim().replace(/=+$/, '')) } catch { raw = new Uint8Array() }
  if (raw.length !== 32) throw new Error('GITHUB_COOKIE_KEY must be 32 bytes, base64')
  return crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

type Session = {t: string, e: number, access?: string, until?: number}

export async function seal(key: CryptoKey, token: string, expiresAt: number, access?: string, until?: number) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new TextEncoder().encode(JSON.stringify({t: token, e: expiresAt, access, until}))
  const box = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: AAD}, key, data))
  const out = new Uint8Array(iv.length + box.length)
  out.set(iv)
  out.set(box, iv.length)
  return b64.encode(out)
}

export async function open(key: CryptoKey, sealed: string | null | undefined, now = Date.now()): Promise<Session | null> {
  if (!sealed || sealed.length > 4096 || !/^[\w-]+$/.test(sealed)) return null
  try {
    const bytes = b64.decode(sealed)
    if (bytes.length < 29) return null
    const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: AAD}, key, bytes.slice(12))
    const session = JSON.parse(new TextDecoder().decode(plain))
    return typeof session.t === 'string' && typeof session.e === 'number' && session.e > now ? session : null
  } catch { return null }
}

export function readCookie(header: string | null, name = COOKIE) {
  let found: string | null = null
  for (const part of (header ?? '').split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === name) {
      if (found !== null) return null
      found = part.slice(at + 1).trim()
    }
  }
  return found
}

export const setCookie = (value: string, maxAge: number, secure = true) => {
  const age = Math.max(0, Math.floor(maxAge))
  return secure
    ? `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`
    : `${DEV_COOKIE}=${value}; Path=${DEV_COOKIE_PATH}; Max-Age=${age}; HttpOnly; SameSite=Strict`
}

export const allowedOrigins = (env: Env) => (env.GITHUB_ALLOWED_ORIGINS || 'https://128.computer').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), {status,
  headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers}})

// What GitHub answers with. Only the fields we use, checked.
export function readGrant(body: any) {
  if (!body || typeof body !== 'object' || typeof body.access_token !== 'string' || !/^[\w.-]{20,255}$/.test(body.access_token)) return null
  const refresh = typeof body.refresh_token === 'string' && /^[\w.-]{20,255}$/.test(body.refresh_token) ? body.refresh_token : null
  const num = (v: unknown, d: number) => Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d
  return {access: body.access_token as string, expiresIn: num(body.expires_in, 28800), refresh, refreshIn: num(body.refresh_token_expires_in, 15897600)}
}

async function exchange(fetcher: Fetch, params: Record<string, string>) {
  const res = await fetcher(TOKEN_URL, {method: 'POST', redirect: 'manual',
    headers: {accept: 'application/json', 'content-type': 'application/json', 'user-agent': '128.computer'}, body: JSON.stringify(params)})
  if (!res.ok) return null
  const text = await res.text()
  if (text.length > 10_000) return null
  try { return readGrant(JSON.parse(text)) } catch { return null }
}

export async function handle(request: Request, env: Env, fetcher: Fetch = fetch): Promise<Response> {
  const action = new URL(request.url).pathname.replace(/\/+$/, '').split('/').pop()
  if (request.method !== 'POST') return json({error: 'method'}, 405, {allow: 'POST'})
  const origin = request.headers.get('origin')
  if (!origin || !allowedOrigins(env).includes(origin)) return json({error: 'origin'}, 403)
  if (!/^application\/json\b/.test(request.headers.get('content-type') ?? '')) return json({error: 'content-type'}, 415)
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return json({error: 'not configured'}, 503)
  let key: CryptoKey
  try { key = await cookieKey(env.GITHUB_COOKIE_KEY) } catch { return json({error: 'not configured'}, 503) }
  const secure = origin.startsWith('https:')
  const cookieName = secure ? COOKIE : DEV_COOKIE
  const clear = setCookie('', 0, secure)
  const client = {client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET}

  if (action === 'logout') return json({ok: true}, 200, {'set-cookie': clear})

  let grant: ReturnType<typeof readGrant>
  if (action === 'token') {
    const body = await request.text()
    if (body.length > 2000) return json({error: 'body'}, 413)
    let input: any
    try { input = JSON.parse(body) } catch { return json({error: 'body'}, 400) }
    const {code, verifier, redirect_uri} = input ?? {}
    if (typeof code !== 'string' || !/^[\w-]{1,100}$/.test(code)) return json({error: 'code'}, 400)
    if (typeof verifier !== 'string' || !/^[\w.~-]{43,128}$/.test(verifier)) return json({error: 'verifier'}, 400)
    if (redirect_uri !== origin + CALLBACK) return json({error: 'redirect_uri'}, 400)
    grant = await exchange(fetcher, {...client, code, code_verifier: verifier, redirect_uri})
  } else if (action === 'refresh') {
    const session = await open(key, readCookie(request.headers.get('cookie'), cookieName))
    if (!session) return json({error: 'signed out'}, 401)
    // GitHub revokes both previous tokens on rotation. A page load must
    // not rotate another tab's live session. Older cookies rotate once.
    const remaining = Math.floor(((session.until ?? 0) - Date.now()) / 1000)
    if (session.access && remaining > 60) return json({access_token: session.access, expires_in: remaining})
    grant = await exchange(fetcher, {...client, grant_type: 'refresh_token', refresh_token: session.t})
  } else return json({error: 'not found'}, 404)

  // A late failure must never erase a newer cookie from another tab.
  if (!grant) return json({error: 'github refused'}, 401)
  const now = Date.now()
  const cookie = grant.refresh ? setCookie(await seal(key, grant.refresh, now + grant.refreshIn * 1000,
    grant.access, now + grant.expiresIn * 1000), grant.refreshIn, secure) : clear
  return json({access_token: grant.access, expires_in: grant.expiresIn}, 200, {'set-cookie': cookie})
}
