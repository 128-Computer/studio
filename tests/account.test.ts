import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handle, readUser, readEmail, csvField, readCursor, dayOf, EVENTS} from '../functions/api/account/_account.ts'
import {ensureSchema} from '../functions/api/account/_db.ts'
import {d1} from '../scripts/d1-sqlite.ts'

const ORIGIN = 'https://128.computer'
const NOW = Date.UTC(2026, 11, 12, 15)
const ALICE = {id: 101, login: 'alice', name: 'Alice A', avatar_url: 'https://avatars.githubusercontent.com/u/101?v=4', html_url: 'https://github.com/alice'}
const BOB = {id: 202, login: 'Bob-B', name: null, avatar_url: 'https://evil.example/x.png', html_url: 'https://github.com/Bob-B'}
const TOKENS: Record<string, typeof ALICE> = {['tok_alice_' + 'x'.repeat(20)]: ALICE, ['tok_bob_' + 'x'.repeat(20)]: BOB}
const alice = Object.keys(TOKENS)[0], bob = Object.keys(TOKENS)[1]

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}})

function github({emails = {} as Record<string, unknown>} = {}) {
  const calls: string[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push(url)
    const token = String((init.headers as Record<string, string>).authorization).replace('Bearer ', '')
    const user = TOKENS[token]
    if (!user) return reply({message: 'Bad credentials'}, 401)
    if (url === 'https://api.github.com/user') return reply(user)
    if (url === 'https://api.github.com/user/emails') {
      const e = emails[user.login]
      return e === undefined ? reply({message: 'Resource not accessible by integration'}, 403) : reply(e)
    }
    return reply({}, 404)
  }) as typeof fetch
  return {fetcher, calls}
}

function setup(opts?: Parameters<typeof github>[0]) {
  const DB = d1()
  const env = {DB, ADMIN_GITHUB_LOGINS: ' ALICE , someone', GITHUB_ALLOWED_ORIGINS: 'http://localhost:3128, https://128.computer/'}
  const gh = github(opts)
  const call = (path: string, {method = 'POST', token, body, headers = {}, now = NOW}: {method?: string, token?: string, body?: unknown, headers?: Record<string, string>, now?: number} = {}) =>
    handle(new Request(ORIGIN + '/api/account/' + path, {method,
      headers: {...(method === 'POST' ? {origin: ORIGIN, 'content-type': 'application/json'} : {referer: ORIGIN + '/admin'}), ...(token ? {authorization: 'Bearer ' + token} : {}), ...headers},
      body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body ?? {})) : undefined}), env, gh.fetcher, now)
  return {DB, env, call, calls: gh.calls}
}

test('the D1 shim answers in D1 shapes', async () => {
  const db = d1()
  await db.prepare('CREATE TABLE t (a INTEGER, b TEXT)').run()
  const r = await db.prepare('INSERT INTO t (a, b) VALUES (?, ?)').bind(true, 'x').run()
  assert.equal(r.meta.changes, 1)
  assert.deepEqual((await db.prepare('SELECT a, b FROM t').all()).results, [{a: 1, b: 'x'}])
  assert.deepEqual(await db.prepare('SELECT a, b FROM t WHERE b = ?').bind('x').first(), {a: 1, b: 'x'})
  assert.equal(await db.prepare('SELECT b FROM t').first('b'), 'x')
  assert.equal(await db.prepare('SELECT b FROM t WHERE a = ?').bind(9).first(), null)
  assert.throws(() => db.prepare('SELECT 1').bind(undefined))
})

test('schema creation is idempotent', async () => {
  const db = d1()
  await ensureSchema(db)
  await ensureSchema(db)
  await ensureSchema(d1())
  assert.deepEqual((await db.prepare('SELECT COUNT(*) AS n FROM users').first()), {n: 0})
})

test('GitHub replies are read narrowly', () => {
  assert.deepEqual(readUser(ALICE), {id: 101, login: 'alice', name: 'Alice A', avatar_url: ALICE.avatar_url})
  assert.equal(readUser(BOB).avatar_url, null)
  assert.equal(readUser({...ALICE, id: '101'}), null)
  assert.equal(readUser({...ALICE, login: 'bad login'}), null)
  assert.equal(readEmail([{email: 'a@b.co', primary: false, verified: true}, {email: 'p@b.co', primary: true, verified: true}]), 'p@b.co')
  assert.equal(readEmail([{email: 'p@b.co', primary: true, verified: false}]), null)
  assert.equal(readEmail([{email: 'not an email', primary: true, verified: true}]), null)
  assert.equal(readEmail({message: 'nope'}), undefined)
  assert.equal(csvField('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`)
  assert.equal(readCursor('123-45').id, 45)
  assert.equal(readCursor('1;DROP'), undefined)
  assert.equal(dayOf(NOW), '2026-12-12')
})

test('hello needs a GitHub token that GitHub accepts', async () => {
  const {call} = setup()
  assert.equal((await call('hello')).status, 401)
  assert.equal((await call('hello', {token: 'tok_nobody_' + 'x'.repeat(20)})).status, 401)
  assert.equal((await call('hello', {headers: {authorization: 'Basic abc'}})).status, 401)
})

test('hello creates the user, then updates it', async () => {
  const {call, DB, calls} = setup()
  const first = await call('hello', {token: alice, body: {signIn: true}})
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('cache-control'), 'no-store')
  const p = await first.json()
  assert.deepEqual({id: p.github_id, login: p.login, name: p.name, signIns: p.sign_ins, optIn: p.email_opt_in, asked: p.consent_asked, admin: p.admin, email: p.email},
    {id: 101, login: 'alice', name: 'Alice A', signIns: 1, optIn: false, asked: false, admin: true, email: null})
  assert.ok(calls.includes('https://api.github.com/user'))

  TOKENS[alice] = {...ALICE, login: 'alice2', name: 'Alice Two'}
  const seen = await (await call('hello', {token: alice, body: {signIn: false}, now: NOW + 1000})).json()
  assert.equal(seen.sign_ins, 1)
  assert.equal(seen.login, 'alice2')
  assert.equal(seen.last_seen_at, NOW + 1000)
  assert.equal(seen.created_at, NOW)
  assert.equal((await (await call('hello', {token: alice, body: {signIn: true}})).json()).sign_ins, 2)
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM users').first())?.n, 1)
  TOKENS[alice] = ALICE
  const ev = await DB.prepare('SELECT count FROM events WHERE day = ? AND name = ?').bind('2026-12-12', 'sign_in').first('count')
  assert.equal(ev, 2)
})

test('the email is kept only when GitHub grants access', async () => {
  const none = setup()
  assert.equal((await (await none.call('hello', {token: alice})).json()).email, null)
  assert.equal(await none.DB.prepare('SELECT email FROM users WHERE github_id = 101').first('email'), null)

  const {call, DB} = setup({emails: {alice: [{email: 'alice@example.com', primary: true, verified: true}]}})
  assert.equal((await (await call('hello', {token: alice})).json()).email, 'alice@example.com')
  assert.equal(await DB.prepare('SELECT email FROM users WHERE github_id = 101').first('email'), 'alice@example.com')
})

test('consent is stored and needs an account', async () => {
  const {call} = setup({emails: {alice: [{email: 'alice@example.com', primary: true, verified: true}]}})
  assert.equal((await call('consent', {token: alice, body: {optIn: true}})).status, 404)
  await call('hello', {token: alice})
  assert.equal((await call('consent', {token: alice, body: {optIn: 'yes'}})).status, 400)
  const on = await (await call('consent', {token: alice, body: {optIn: true}})).json()
  assert.equal(on.email_opt_in, true)
  assert.equal(on.consent_asked, true)
  assert.equal((await (await call('consent', {token: alice, body: {optIn: false}})).json()).email_opt_in, false)
})

test('delete removes the user and their counts', async () => {
  const {call, DB} = setup()
  await call('hello', {token: alice})
  await call('event', {token: alice, body: {name: 'save_github'}})
  assert.equal(await DB.prepare('SELECT count FROM user_events WHERE github_id = 101').first('count'), 1)
  assert.equal((await call('delete', {token: alice})).status, 200)
  assert.equal(await DB.prepare('SELECT github_id FROM users WHERE github_id = 101').first(), null)
  assert.equal(await DB.prepare('SELECT github_id FROM user_events WHERE github_id = 101').first(), null)
  assert.equal((await call('delete')).status, 401)
})

test('admin routes need an admin login from GitHub', async () => {
  const {call} = setup()
  await call('hello', {token: bob})
  assert.equal((await call('admin/summary', {method: 'GET'})).status, 401)
  assert.equal((await call('admin/summary', {method: 'GET', token: bob})).status, 403)
  assert.equal((await call('admin/users', {method: 'GET', token: bob})).status, 403)
  assert.equal((await call('admin/emails.csv', {method: 'GET', token: bob})).status, 403)
  assert.equal((await call('admin/summary', {method: 'POST', token: alice})).status, 405)
  const s = await (await call('admin/summary', {method: 'GET', token: alice})).json()
  assert.equal(s.days.length, 30)
  assert.equal(s.days.at(-1), '2026-12-12')
  assert.equal(s.totals.users, 1)
  assert.equal(s.signups.at(-1), 1)
  assert.equal(s.events.sign_in.at(-1), 1)
})

test('events are whitelisted, size-capped and counted per day', async () => {
  const {call, DB} = setup()
  for (let i = 0; i < 3; i++) assert.equal((await call('event', {body: {name: 'play'}})).status, 200)
  await call('event', {body: {name: 'play'}, now: NOW + 86_400_000})
  assert.equal((await call('event', {body: {name: 'drop_tables'}})).status, 400)
  assert.equal((await call('event', {body: {name: 'constructor'}})).status, 400)
  assert.equal((await call('event', {body: JSON.stringify({name: 'play', pad: 'x'.repeat(200)})})).status, 413)
  assert.equal((await call('event', {body: 'not json'})).status, 400)
  assert.equal((await call('event', {body: {name: 'play'}, headers: {'content-type': 'text/plain'}})).status, 200)
  const counts = (await DB.prepare('SELECT day, name, count FROM events ORDER BY day').all()).results
  assert.deepEqual(counts, [{day: '2026-12-12', name: 'play', count: 4}, {day: '2026-12-13', name: 'play', count: 1}])
  assert.ok(EVENTS.has('song_create'))
  // A bad token on a per-user event still counts anonymously.
  assert.equal((await call('event', {token: 'tok_nobody_' + 'x'.repeat(20), body: {name: 'share_link'}})).status, 200)
  assert.equal(await DB.prepare('SELECT COUNT(*) AS n FROM user_events').first('n'), 0)
})

test('users list and CSV show email only with opt-in', async () => {
  const {call} = setup({emails: {alice: [{email: 'alice@example.com', primary: true, verified: true}], 'Bob-B': [{email: '=bob@example.com', primary: true, verified: true}]}})
  await call('hello', {token: alice})
  await call('hello', {token: bob, now: NOW + 1})
  let list = await (await call('admin/users', {method: 'GET', token: alice})).json()
  assert.deepEqual(list.users.map(u => [u.login, u.email]), [['Bob-B', null], ['alice', null]])
  assert.equal(list.next_cursor, null)
  assert.equal((await (await call('admin/emails.csv', {method: 'GET', token: alice})).text()), 'email,login,name,opted_in_at\r\n')

  await call('consent', {token: bob, body: {optIn: true}})
  list = await (await call('admin/users', {method: 'GET', token: alice})).json()
  assert.deepEqual(list.users.map(u => [u.login, u.email]), [['Bob-B', '=bob@example.com'], ['alice', null]])
  const csv = await call('admin/emails.csv', {method: 'GET', token: alice})
  assert.match(csv.headers.get('content-type'), /^text\/csv/)
  assert.match(csv.headers.get('content-disposition'), /attachment/)
  const lines = (await csv.text()).trim().split('\r\n')
  assert.equal(lines.length, 2)
  assert.match(lines[1], /^"'=bob@example.com","Bob-B","","2026-12-12T15:00:00.000Z"$/)
  assert.equal((await call('admin/users?cursor=bad', {method: 'GET', token: alice})).status, 400)
})

test('users page through with a cursor', async () => {
  const {call, DB} = setup()
  await ensureSchema(DB)
  for (let i = 1; i <= 60; i++) await DB.prepare('INSERT INTO users (github_id, login, created_at, last_seen_at, sign_ins) VALUES (?, ?, ?, ?, 1)').bind(1000 + i, 'u' + i, NOW - i, NOW).run()
  await DB.prepare('INSERT INTO users (github_id, login, created_at, last_seen_at, sign_ins) VALUES (?, ?, ?, ?, 1)').bind(101, 'alice', NOW - 1, NOW).run()
  const a = await (await call('admin/users', {method: 'GET', token: alice})).json()
  assert.equal(a.users.length, 50)
  const b = await (await call('admin/users?cursor=' + a.next_cursor, {method: 'GET', token: alice})).json()
  assert.equal(b.users.length, 11)
  assert.equal(b.next_cursor, null)
  assert.equal(new Set([...a.users, ...b.users].map(u => u.github_id)).size, 61)
})

test('requests from other origins are refused', async () => {
  const {call} = setup()
  assert.equal((await call('event', {body: {name: 'play'}, headers: {origin: 'https://evil.example'}})).status, 403)
  assert.equal((await call('hello', {token: alice, headers: {origin: 'https://evil.example'}})).status, 403)
  assert.equal((await call('admin/summary', {method: 'GET', token: alice, headers: {referer: 'https://evil.example/admin'}})).status, 403)
  assert.equal((await call('admin/summary', {method: 'GET', token: alice, headers: {referer: ''}})).status, 403)
  assert.equal((await call('hello', {token: alice, headers: {origin: 'http://localhost:3128'}})).status, 200)
  assert.equal((await call('event', {body: {name: 'play'}, headers: {'content-type': 'application/x-www-form-urlencoded'}})).status, 415)
  assert.equal((await call('nope')).status, 404)
})

test('no database means not configured', async () => {
  const res = await handle(new Request(ORIGIN + '/api/account/event', {method: 'POST', headers: {origin: ORIGIN, 'content-type': 'application/json'}, body: '{"name":"play"}'}), {}, fetch)
  assert.equal(res.status, 503)
})
