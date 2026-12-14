// SPDX-License-Identifier: AGPL-3.0-or-later
// The account behind "Sign in with GitHub". Signing in creates or updates a
// profile through /api/account (functions/api/account). The profile, without
// the email, is cached in localStorage so the menu shows at once; the token
// stays in lib/github/client.ts memory. Songs never leave the browser here.
import {useEffect, useSyncExternalStore} from 'react'
import {accessToken, disconnect, useGitHub} from './github/client.ts'
import {ONE_CLICK} from './github/config.ts'
import {onPrefsChange, savedIdentity} from './github/prefs.ts'

const PATH = '/api/account'
const CACHE = '128.account'
const RESEEN = 12 * 3600_000

export type Profile = {
  github_id: number, login: string, name: string | null, avatar_url: string | null, html_url: string,
  email: string | null, has_email: boolean, email_opt_in: boolean, consent_asked: boolean,
  created_at: number, last_seen_at: number, sign_ins: number, admin: boolean,
}
export type EventName = 'play' | 'share_link' | 'save_github' | 'freesound_add' | 'community_open' | 'song_create' | 'sign_in' | 'community_submit'
type Status = 'idle' | 'loading' | 'ready' | 'off' | 'error'
type State = {profile: Profile | null, status: Status}

let state: State = {profile: null, status: 'idle'}
const listeners = new Set<() => void>()
const emit = (patch: Partial<State>) => { state = {...state, ...patch}; for (const l of listeners) l() }

function readCache(): (Profile & {at: number}) | null {
  try { const v = JSON.parse(localStorage.getItem(CACHE)); return v && typeof v.login === 'string' ? v : null } catch { return null }
}
function writeCache(p: Profile | null) {
  try { p ? localStorage.setItem(CACHE, JSON.stringify({...p, email: null, at: Date.now()})) : localStorage.removeItem(CACHE) } catch {}
}

function readProfile(body: any): Profile | null {
  if (!body || typeof body !== 'object' || typeof body.login !== 'string' || !Number.isSafeInteger(body.github_id)) return null
  const str = (v: unknown) => typeof v === 'string' ? v : null
  const avatar = str(body.avatar_url)
  return {
    github_id: body.github_id, login: body.login, name: str(body.name),
    avatar_url: avatar?.startsWith('https://avatars.githubusercontent.com/') ? avatar : null,
    html_url: 'https://github.com/' + encodeURIComponent(body.login), email: str(body.email), has_email: !!str(body.email),
    email_opt_in: body.email_opt_in === true, consent_asked: body.consent_asked === true,
    created_at: Number(body.created_at) || 0, last_seen_at: Number(body.last_seen_at) || 0, sign_ins: Number(body.sign_ins) || 0, admin: body.admin === true,
  }
}

async function post(action: string, token: string | null, body: object = {}) {
  const res = await fetch(`${PATH}/${action}`, {method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: {'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body)})
  let json: any = null
  try { json = await res.json() } catch {}
  return {status: res.status, json}
}

const unavailable = (status: number) => status === 404 || status === 405 || status === 503

function accepted(status: number, json: unknown) {
  if (unavailable(status)) { emit({status: 'off'}); return null }
  const profile = status === 200 ? readProfile(json) : null
  if (!profile) { emit({status: 'error'}); return null }
  const saved = savedIdentity()
  if (saved && profile.login.toLowerCase() !== saved.login.toLowerCase()) {
    void signOut()
    return null
  }
  writeCache(profile)
  emit({profile, status: 'ready'})
  return profile
}

// Creates or updates the profile. signIn counts a sign-in; otherwise it only
// marks the person as seen.
export async function hello(token: string, {signIn = false} = {}) {
  emit({status: state.profile ? state.status : 'loading'})
  try {
    const r = await post('hello', token, {signIn})
    return accepted(r.status, r.json)
  } catch { emit({status: 'error'}); return null }
}

async function signedIn() {
  const token = await accessToken()
  if (!token) throw new Error('Sign in with GitHub first.')
  return token
}

export async function setConsent(optIn: boolean) {
  const r = await post('consent', await signedIn(), {optIn})
  if (r.json?.error === 'no account') throw new Error('Your account is not set up yet. Reload and try again.')
  if (r.status !== 200) throw new Error(`Couldn't save that (${r.status}).`)
  return accepted(r.status, r.json)
}

export async function signOut() {
  writeCache(null)
  emit({profile: null, status: 'idle'})
  await disconnect()
}

export async function deleteAccount() {
  const r = await post('delete', await signedIn())
  if (r.status !== 200) throw new Error(`Couldn't delete the account (${r.status}).`)
  await signOut()
}

// Anonymous usage counts. Saves, shares and submissions also count for the
// signed-in person. Never throws; stops once the function isn't there.
const USER_EVENTS = new Set<EventName>(['save_github', 'share_link', 'community_submit'])
let trackingOff = false
const lastSent = new Map<string, number>()

export function track(name: EventName) {
  if (trackingOff || typeof window === 'undefined') return
  const now = Date.now()
  if (now - (lastSent.get(name) ?? 0) < 5000) return
  lastSent.set(name, now)
  const send = (token: string | null) => {
    const body = JSON.stringify({name})
    try {
      fetch(`${PATH}/event`, {method: 'POST', keepalive: true, credentials: 'omit', cache: 'no-store',
        headers: {'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})}, body})
        .then(r => { if (unavailable(r.status)) trackingOff = true }, () => {})
    } catch {
      try { navigator.sendBeacon?.(`${PATH}/event`, new Blob([body], {type: 'text/plain'})) } catch {}
    }
  }
  if (ONE_CLICK && USER_EVENTS.has(name) && savedIdentity()) accessToken().then(send, () => send(null))
  else send(null)
}

// Runs hello once per page for the connected login: a sign-in when this
// browser hasn't seen that login yet, otherwise at most every 12 hours.
let synced: string | null = null
async function sync(login: string) {
  if (synced === login) return
  synced = login
  // Every open tab sees the same sign-in. Recheck the shared profile
  // after the first tab has finished recording it.
  if (navigator.locks) return navigator.locks.request('128.account.sync', () => syncProfile(login))
  return syncProfile(login)
}

async function syncProfile(login: string) {
  if (savedIdentity()?.login !== login) return
  const cache = readCache()
  const known = cache?.login === login
  if (known && !state.profile) emit({profile: {...cache}, status: 'ready'})
  if (known && Date.now() - cache.at < RESEEN) return
  const token = await accessToken().catch(() => null)
  if (!token) { synced = null; return }
  // The account service already counts a successful sign-in.
  await hello(token, {signIn: !known})
}

function forget() {
  synced = null
  if (readCache()) writeCache(null)
  if (state.profile) emit({profile: null, status: 'idle'})
}

let offPrefs: (() => void) | null = null
function subscribe(fn: () => void) {
  listeners.add(fn)
  if (listeners.size === 1) offPrefs = onPrefsChange(() => { if (!savedIdentity()) forget() })
  return () => { listeners.delete(fn); if (!listeners.size) { offPrefs?.(); offPrefs = null } }
}
const SERVER: State = {profile: null, status: 'idle'}

export function useAccount() {
  const {identity} = useGitHub()
  const account = useSyncExternalStore(subscribe, () => state, () => SERVER)
  const login = ONE_CLICK ? identity?.login ?? null : null
  useEffect(() => { if (login) sync(login); else if (identity === null && ONE_CLICK && !savedIdentity()) forget() }, [login, identity])
  // Plugin examples open on the guest origin. Its capability flag is
  // client-only, so keep the server and first hydration snapshot identical.
  return {...account, identity, ready: account !== SERVER, enabled: account !== SERVER && ONE_CLICK, profile: account.profile?.login === login ? account.profile : null}
}
