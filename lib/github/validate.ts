// SPDX-License-Identifier: AGPL-3.0-or-later
// Everything read back from GitHub or the token function passes through here
// first, so a surprising answer becomes an error instead of a bad link.

export type Identity = {login: string, avatar: string, profile: string}
export type Token = {token: string, expiresAt: number}

const SHA = /^[0-9a-f]{40}$/
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)

function fail(what: string): never { throw new Error(`GitHub sent an unexpected ${what}.`) }

export const isSha = (v: unknown): v is string => typeof v === 'string' && SHA.test(v)

function httpsOn(value: unknown, host: string, what: string) {
  if (typeof value !== 'string' || value.length > 500) fail(what)
  let u: URL
  try { u = new URL(value) } catch { fail(what) }
  if (u.protocol !== 'https:' || u.hostname !== host || u.username || u.password) fail(what)
  return u.href
}

export function readIdentity(body: unknown): Identity {
  if (!isObj(body) || typeof body.login !== 'string' || !LOGIN.test(body.login)) fail('account')
  const avatar = httpsOn(body.avatar_url, 'avatars.githubusercontent.com', 'avatar')
  const profile = httpsOn(body.html_url, 'github.com', 'profile link')
  if (new URL(profile).pathname.toLowerCase() !== '/' + body.login.toLowerCase()) fail('profile link')
  return {login: body.login, avatar, profile}
}

export function readToken(body: unknown, now = Date.now()): Token {
  if (!isObj(body) || typeof body.access_token !== 'string' || !/^[\w.-]{20,255}$/.test(body.access_token)) fail('token')
  const seconds = Number(body.expires_in)
  const life = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 8 * 3600) : 8 * 3600
  return {token: body.access_token, expiresAt: now + life * 1000}
}

export const readSha = (body: unknown, what = 'answer') => isObj(body) && isSha(body.sha) ? body.sha : fail(what)

export function readRef(body: unknown) {
  if (!isObj(body) || !isObj(body.object) || !isSha(body.object.sha)) fail('branch')
  return body.object.sha as string
}

export function readCommit(body: unknown) {
  if (!isObj(body) || !isSha(body.sha) || !isObj(body.tree) || !isSha(body.tree.sha)) fail('commit')
  return {sha: body.sha as string, tree: body.tree.sha as string}
}

export function readRepo(body: unknown) {
  if (!isObj(body) || typeof body.default_branch !== 'string' || !body.default_branch || body.default_branch.length > 200) fail('repository')
  return {defaultBranch: body.default_branch as string, private: body.private === true}
}

// Issues and pull requests both answer with a number and a page on github.com.
export function readThread(body: unknown) {
  if (!isObj(body) || !Number.isInteger(body.number) || body.number < 1) fail('reply')
  return {number: body.number as number, url: httpsOn(body.html_url, 'github.com', 'link')}
}
