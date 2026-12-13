import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseRepo, planSave, githubLink, newFileUrl, uploadUrl, songSlug, MAX_URL, avatarFor} from '../lib/github/links.ts'
import {readIdentity, readToken, readRef, readCommit, readThread, readSha, readRepo} from '../lib/github/validate.ts'
import {parseGitHubPath} from '../lib/githubSource.ts'
import {cookieKey, seal, open, readCookie, setCookie, readGrant, handle} from '../functions/api/github/_auth.ts'

const SITE = 'https://128.computer'
const sha = 'a'.repeat(40)

test('repositories parse from names and links', () => {
  assert.deepEqual(parseRepo('me/songs'), {owner: 'me', repo: 'songs', branch: 'main', folder: 'songs'})
  assert.deepEqual(parseRepo('https://github.com/me/songs.git', '', 'dev'), {owner: 'me', repo: 'songs', branch: 'dev', folder: ''})
  assert.deepEqual(parseRepo('github.com/me/songs/tree/beats', 'a/b/'), {owner: 'me', repo: 'songs', branch: 'beats', folder: 'a/b'})
  assert.equal(parseRepo('me'), null)
  assert.equal(parseRepo('me/songs', '../up'), null)
  assert.equal(parseRepo('me/songs', 'songs', 'a..b'), null)
  assert.equal(parseRepo('-bad/songs'), null)
})

test('the new-file page is prefilled with the song', () => {
  const t = parseRepo('me/songs')
  const plan = planSave(t, 's("bd*4") // & ?', 'Night Ferry', {site: SITE})
  assert.equal(plan.prefilled, true)
  assert.equal(plan.path, 'songs/night-ferry.js')
  assert.equal(plan.url, 'https://github.com/me/songs/new/main?filename=songs%2Fnight-ferry.js&value=' + encodeURIComponent('s("bd*4") // & ?'))
  assert.equal(new URL(plan.url).searchParams.get('value'), 's("bd*4") // & ?')
  assert.equal(plan.link, 'https://128.computer/gh/me/songs/main/songs/night-ferry.js')
  assert.equal(plan.uploadUrl, null)
  assert.equal(newFileUrl({...t, branch: 'feature/x'}, 'a'), 'https://github.com/me/songs/new/feature/x?filename=songs%2Fa.js')
})

test('long songs fall back to the bare page', () => {
  const t = parseRepo('me/songs')
  const code = 'x'.repeat(MAX_URL)
  const plan = planSave(t, code, 'Long', {site: SITE, hasSamples: true})
  assert.equal(plan.prefilled, false)
  assert.equal(plan.url, 'https://github.com/me/songs/new/main?filename=songs%2Flong.js')
  assert.ok(!plan.url.includes('value='))
  assert.equal(plan.uploadUrl, 'https://github.com/me/songs/upload/main/songs')
  assert.equal(uploadUrl({...t, folder: ''}), 'https://github.com/me/songs/upload/main')
})

test('song slugs come from the title, then the studio slug', () => {
  assert.equal(songSlug('Café Noir!'), 'cafe-noir')
  assert.equal(songSlug('', 'my-abc123'), 'abc123')
  assert.equal(songSlug('', 'fs:night-ferry'), 'night-ferry')
  assert.equal(songSlug('', ''), 'song')
})

test('128 links use the /gh/ format the studio opens', () => {
  const link = githubLink('me', 'songs', sha, 'songs/a b.js', SITE)
  assert.equal(link, `https://128.computer/gh/me/songs/${sha}/songs/a%20b.js`)
  assert.deepEqual(parseGitHubPath(new URL(link).pathname), {kind: 'repo', owner: 'me', repo: 'songs', ref: sha, path: 'songs/a b.js'})
  assert.throws(() => githubLink('me', 'songs', 'main', '../x.js', SITE))
  assert.throws(() => githubLink('me', 'songs', 'main', 'x.txt', SITE))
  assert.throws(() => githubLink('me/x', 'songs', 'main', 'x.js', SITE))
  assert.equal(avatarFor('me'), 'https://avatars.githubusercontent.com/me?size=64')
  assert.equal(avatarFor('../x'), null)
})

test('GitHub answers are validated', () => {
  assert.deepEqual(readIdentity({login: 'me', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4', html_url: 'https://github.com/me', email: 'x@y'}),
    {login: 'me', avatar: 'https://avatars.githubusercontent.com/u/1?v=4', profile: 'https://github.com/me'})
  assert.throws(() => readIdentity({login: 'me', avatar_url: 'https://evil.example/a.png', html_url: 'https://github.com/me'}))
  assert.throws(() => readIdentity({login: 'me', avatar_url: 'http://avatars.githubusercontent.com/u/1', html_url: 'https://github.com/me'}))
  assert.throws(() => readIdentity({login: 'me', avatar_url: 'https://avatars.githubusercontent.com/u/1', html_url: 'https://github.com/someone'}))
  assert.throws(() => readIdentity({login: '<script>', avatar_url: 'https://avatars.githubusercontent.com/u/1', html_url: 'https://github.com/x'}))
  const t = readToken({access_token: 'ghu_' + 'x'.repeat(36), expires_in: 99999}, 0)
  assert.equal(t.expiresAt, 8 * 3600 * 1000)
  assert.throws(() => readToken({access_token: 'short'}))
  assert.equal(readRef({object: {sha}}), sha)
  assert.throws(() => readRef({object: {sha: 'main'}}))
  assert.deepEqual(readCommit({sha, tree: {sha: 'b'.repeat(40)}}), {sha, tree: 'b'.repeat(40)})
  assert.throws(() => readSha({sha: 'zz'}))
  assert.deepEqual(readThread({number: 4, html_url: 'https://github.com/me/songs/issues/4'}), {number: 4, url: 'https://github.com/me/songs/issues/4'})
  assert.throws(() => readThread({number: 4, html_url: 'javascript:alert(1)'}))
  assert.equal(readRepo({default_branch: 'main'}).defaultBranch, 'main')
})

const KEY = Buffer.alloc(32, 7).toString('base64')

test('the refresh cookie round-trips and refuses tampering', async () => {
  const key = await cookieKey(KEY)
  const sealed = await seal(key, 'ghr_secret_token_value_123', Date.now() + 60_000)
  assert.match(sealed, /^[\w-]+$/)
  assert.ok(!sealed.includes('ghr_'))
  assert.equal((await open(key, sealed))?.t, 'ghr_secret_token_value_123')
  const flipped = sealed.slice(0, 20) + (sealed[20] === 'A' ? 'B' : 'A') + sealed.slice(21)
  assert.equal(await open(key, flipped), null)
  assert.equal(await open(await cookieKey(Buffer.alloc(32, 8).toString('base64')), sealed), null)
  assert.equal(await open(key, await seal(key, 'ghr_old', Date.now() - 1)), null)
  await assert.rejects(cookieKey('c2hvcnQ='))
  assert.equal(readCookie('a=1; __Host-gh_refresh=abc; b=2'), 'abc')
  assert.equal(readCookie('__Host-gh_refresh=evil; __Host-gh_refresh=real'), null)
  assert.match(setCookie('v', 60), /^__Host-gh_refresh=v; Path=\/; Max-Age=60; HttpOnly; Secure; SameSite=Strict$/)
  assert.match(setCookie('v', 60, false), /^gh_refresh=v; Path=\/api\/github; Max-Age=60; HttpOnly; SameSite=Strict$/)
  assert.equal(readGrant({access_token: 'x'}), null)
})

const env = {GITHUB_CLIENT_ID: 'Iv1.abc', GITHUB_CLIENT_SECRET: 'shh', GITHUB_COOKIE_KEY: KEY}
const req = (path: string, body: unknown, headers: Record<string, string> = {}) => new Request('https://128.computer/api/github/' + path, {method: 'POST',
  headers: {origin: 'https://128.computer', 'content-type': 'application/json', ...headers}, body: JSON.stringify(body)})
const github = (reply: object) => {
  const calls: any[] = []
  const f = (async (url: string, init: RequestInit) => { calls.push({url, body: JSON.parse(String(init.body))}); return new Response(JSON.stringify(reply)) }) as typeof fetch
  return {f, calls}
}

test('the token function exchanges, refreshes and checks the origin', async () => {
  const access = 'ghu_' + 'a'.repeat(36), refresh = 'ghr_' + 'b'.repeat(76)
  const {f, calls} = github({access_token: access, expires_in: 28800, refresh_token: refresh, refresh_token_expires_in: 15897600})
  const verifier = 'v'.repeat(43)
  const res = await handle(req('token', {code: 'abc', verifier, redirect_uri: 'https://128.computer/github/callback'}), env, f)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), {access_token: access, expires_in: 28800})
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(calls[0].body.code_verifier, verifier)
  assert.equal(calls[0].body.client_secret, 'shh')
  const cookie = res.headers.get('set-cookie')
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/)
  assert.ok(!cookie.includes(refresh) && !cookie.includes(access))

  const value = cookie.split(';')[0]
  const tabs = await Promise.all(Array.from({length: 4}, () => handle(req('refresh', {}, {cookie: value}), env, f)))
  for (const tab of tabs) {
    assert.equal(tab.status, 200)
    assert.equal(tab.headers.get('set-cookie'), null)
    const result = await tab.json()
    assert.equal(result.access_token, access)
    assert.ok(result.expires_in > 60 && result.expires_in <= 28800)
  }
  assert.equal(calls.length, 1)

  const key = await cookieKey(KEY)
  const expiring = '__Host-gh_refresh=' + await seal(key, refresh, Date.now() + 600000, access, Date.now() + 10000)
  const again = await handle(req('refresh', {}, {cookie: expiring}), env, f)
  assert.equal(again.status, 200)
  assert.equal(calls[1].body.refresh_token, refresh)
  assert.equal(calls[1].body.grant_type, 'refresh_token')

  assert.equal((await handle(req('refresh', {}), env, f)).status, 401)
  assert.equal((await handle(req('token', {code: 'abc', verifier, redirect_uri: 'https://evil.example/github/callback'}), env, f)).status, 400)
  assert.equal((await handle(req('token', {code: 'abc', verifier, redirect_uri: 'https://128.computer/github/callback'}, {origin: 'https://evil.example'}), env, f)).status, 403)
  assert.equal((await handle(new Request('https://128.computer/api/github/token'), env, f)).status, 405)
  assert.equal((await handle(req('logout', {}), env, f)).headers.get('set-cookie').includes('Max-Age=0'), true)
  assert.equal((await handle(req('token', {code: 'abc', verifier, redirect_uri: 'https://128.computer/github/callback'}), {...env, GITHUB_COOKIE_KEY: ''}, f)).status, 503)
  const refused = github({error: 'bad_verification_code'})
  assert.equal((await handle(req('token', {code: 'abc', verifier, redirect_uri: 'https://128.computer/github/callback'}), env, refused.f)).status, 401)
  const legacy = '__Host-gh_refresh=' + await seal(key, refresh, Date.now() + 600000)
  const late = await handle(req('refresh', {}, {cookie: legacy}), env, refused.f)
  assert.equal(late.status, 401)
  assert.equal(late.headers.get('set-cookie'), null)
  assert.equal((await handle(req('refresh', {}, {cookie: legacy}), env, f)).status, 200)
  assert.equal(calls.length, 3)
})
