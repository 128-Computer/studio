import {test, beforeEach} from 'node:test'
import assert from 'node:assert/strict'

process.env.NEXT_PUBLIC_GITHUB_APP_SLUG = 'test-app'
process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID = 'Iv1.test'

class Store {
  m = new Map<string, string>()
  get length() { return this.m.size }
  key(i: number) { return [...this.m.keys()][i] ?? null }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k) : null }
  setItem(k: string, v: string) { this.m.set(k, String(v)) }
  removeItem(k: string) { this.m.delete(k) }
  clear() { this.m.clear() }
}
const g = globalThis as any
g.localStorage = new Store()
g.sessionStorage = new Store()

const {readInstallations, readRepoList, readFolder, listRepos, listSongs, selectedRepos, songSources, forgetRepos} = await import('../lib/github/repos.ts')
const {setLink, linkFor, unlink, linkedId, readLink, gitBlobSha, isSynced} = await import('../lib/github/linked.ts')
const {pushSong} = await import('../lib/github/sync.ts')
const {submitToCommunity, communityFiles, readChecks, suggestUrl} = await import('../lib/github/community.ts')

const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40), T = 'd'.repeat(40)
type Call = {method: string, path: string, body: any}
type Route = [string, RegExp, (call: Call, n: number) => [number, unknown]]
let calls: Call[] = []

function mock(routes: Route[]) {
  calls = []
  const seen = new Map<Route, number>()
  g.fetch = async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    if (url.startsWith('/api/github/refresh')) return new Response(JSON.stringify({access_token: 'ghu_' + 'x'.repeat(36), expires_in: 28800}))
    const path = url.replace('https://api.github.com', '')
    const call = {method, path, body: init.body ? JSON.parse(String(init.body)) : null}
    calls.push(call)
    const route = routes.find(([m, re]) => m === method && re.test(path))
    if (!route) return new Response(JSON.stringify({message: 'Not Found'}), {status: 404})
    const n = seen.get(route) ?? 0
    seen.set(route, n + 1)
    const [status, json] = route[2](call, n)
    return new Response(json == null ? '' : JSON.stringify(json), {status})
  }
}
const writes = () => calls.filter(c => c.method !== 'GET')
const repo = (owner: string, name: string, extra = {}) => ({name, owner: {login: owner}, default_branch: 'main', private: false, permissions: {push: true}, ...extra})

beforeEach(() => { g.localStorage.clear(); g.sessionStorage.clear(); forgetRepos() })

test('repository lists are validated, deduplicated and paged', async () => {
  assert.deepEqual(readInstallations({installations: [{id: 1}, {id: 'x'}, {id: -2}, {id: 3}]}), [1, 3])
  assert.throws(() => readInstallations({}))
  const {repos} = readRepoList({total_count: 5, repositories: [repo('me', 'songs'), repo('-bad', 'x'), repo('me', 'old', {archived: true}),
    repo('me', 'weird', {default_branch: 'a..b'}), repo('org', 'beats', {private: true, permissions: {push: false}})]})
  assert.deepEqual(repos, [{owner: 'me', repo: 'songs', defaultBranch: 'main', private: false, canWrite: true},
    {owner: 'org', repo: 'beats', defaultBranch: 'main', private: true, canWrite: false}])

  const page1 = Array.from({length: 100}, (_, i) => repo('me', 'r' + String(i).padStart(3, '0')))
  mock([
    ['GET', /^\/user\/installations\?/, () => [200, {total_count: 2, installations: [{id: 7}, {id: 8}]}]],
    ['GET', /^\/user\/installations\/7\/repositories\?per_page=100&page=1$/, () => [200, {total_count: 101, repositories: page1}]],
    ['GET', /^\/user\/installations\/7\/repositories\?per_page=100&page=2$/, () => [200, {total_count: 101, repositories: [repo('me', 'songs')]}]],
    ['GET', /^\/user\/installations\/8\/repositories/, () => [200, {total_count: 2, repositories: [repo('ME', 'Songs'), repo('org', 'beats')]}]],
  ])
  const all = await listRepos()
  assert.equal(all.length, 102)
  assert.equal(all.filter(r => r.repo.toLowerCase() === 'songs').length, 1)
  assert.equal(calls.length, 4)
  await listRepos()
  assert.equal(calls.length, 4, 'cached in sessionStorage')
})

test('links are stored per song and validated', () => {
  const link = {owner: 'me', repo: 'songs', branch: 'main', path: 'songs/a.js', commit: A, blob: B, savedAt: 1}
  setLink('my-a', link)
  assert.deepEqual(linkFor('my-a'), link)
  assert.equal(linkedId({owner: 'ME', repo: 'Songs', branch: 'main', path: 'songs/a.js'}), 'my-a')
  assert.equal(linkedId({owner: 'me', repo: 'songs', branch: 'dev', path: 'songs/a.js'}), null)
  assert.throws(() => setLink('x', {...link, path: '../a.js'}))
  assert.equal(readLink({...link, commit: 'main'}), null)
  assert.equal(readLink({...link, path: 'songs/a.txt'}), null)
  g.localStorage.setItem('128.github.links', JSON.stringify({'my-a': link, bad: {owner: '<x>'}}))
  assert.equal(linkFor('bad'), null)
  unlink('my-a')
  assert.equal(linkFor('my-a'), null)
})

test('unsynced songs are found by comparing git blob SHAs', async () => {
  assert.equal(await gitBlobSha('hello\n'), 'ce013625030ba8dba906f756967f9e9ca394464a')
  assert.equal(await gitBlobSha(''), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391')
  const blob = await gitBlobSha('s("bd*4")')
  const link = {owner: 'me', repo: 'songs', branch: 'main', path: 'songs/a.js', commit: A, blob, savedAt: 1}
  assert.equal(await isSynced('s("bd*4")', link), true)
  assert.equal(await isSynced('s("bd*4").gain(.5)', link), false)
  assert.equal(await isSynced('s("bd*4")', null), false)
})

const fileRoutes = (remoteSha: string | null, patch: (n: number) => [number, unknown] = () => [200, {object: {sha: C}}]): Route[] => [
  ['GET', /\/git\/ref\/heads\/main$/, () => [200, {object: {sha: A}}]],
  ['GET', /\/contents\/songs\/a\.js\?ref=/, () => remoteSha ? [200, {type: 'file', sha: remoteSha, encoding: 'base64', content: ''}] : [404, {message: 'Not Found'}]],
  ['GET', /\/git\/commits\//, () => [200, {sha: A, tree: {sha: T}}]],
  ['POST', /\/git\/blobs$/, () => [201, {sha: B}]],
  ['POST', /\/git\/trees$/, () => [201, {sha: T}]],
  ['POST', /\/git\/commits$/, () => [201, {sha: C, tree: {sha: T}}]],
  ['PATCH', /\/git\/refs\/heads\/main$/, (_, n) => patch(n)],
]
const at = {owner: 'me', repo: 'songs', branch: 'main', path: 'songs/a.js'}

test('a file changed on GitHub is never overwritten', async () => {
  mock(fileRoutes(C))
  const r = await pushSong('my-a', at, {code: 'x', title: 'A', expect: B})
  assert.deepEqual(r, {kind: 'conflict', reason: 'changed', remote: C, head: A})
  assert.deepEqual(writes(), [], 'no write on a SHA mismatch')

  mock(fileRoutes(B))
  assert.equal((await pushSong('my-a', at, {code: 'x', title: 'A', expect: null})).kind, 'conflict', 'an unlinked save never replaces an existing file')
  assert.deepEqual(writes(), [])

  mock(fileRoutes(null))
  assert.equal((await pushSong('my-a', at, {code: 'x', title: 'A', expect: B}) as any).reason, 'deleted')
  assert.deepEqual(writes(), [])
})

test('a matching file is updated on the checked head, without force, and relinked', async () => {
  mock(fileRoutes(B))
  const r = await pushSong('my-a', at, {code: 'x', title: 'A', expect: B})
  assert.equal(r.kind, 'saved')
  assert.deepEqual(writes().map(c => c.method + ' ' + c.path.replace('/repos/me/songs', '')), ['POST /git/blobs', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main'])
  assert.deepEqual(writes()[2].body.parents, [A])
  assert.equal(writes()[3].body.force, false)
  const link = linkFor('my-a')
  assert.equal(link.commit, C)
  assert.equal(link.blob, await gitBlobSha('x'))

  // The branch moved between the check and the update: check again, then save.
  mock(fileRoutes(B, n => n === 0 ? [422, {message: 'Update is not a fast forward'}] : [200, {object: {sha: C}}]))
  assert.equal((await pushSong('my-a', at, {code: 'x', title: 'A', expect: B})).kind, 'saved')
  assert.equal(calls.filter(c => c.method === 'GET' && c.path.includes('/contents/')).length, 2)
})

const forkRoutes = (refReady: (n: number) => boolean): Route[] => [
  ['POST', /^\/repos\/128-Computer\/community\/forks$/, () => [202, {name: 'community', owner: {login: 'me'}, fork: true}]],
  ['GET', /^\/repos\/me\/community\/git\/ref\/heads\/main$/, (_, n) => refReady(n) ? [200, {object: {sha: A}}] : [404, {message: 'Not Found'}]],
  ['POST', /^\/repos\/me\/community\/merge-upstream$/, () => [200, {merge_type: 'none'}]],
  ['POST', /^\/repos\/me\/community\/git\/refs$/, () => [201, {ref: 'x', object: {sha: A}}]],
  ['GET', /^\/repos\/me\/community\/git\/ref\/heads\/song\//, () => [200, {object: {sha: A}}]],
  ['GET', /^\/repos\/me\/community\/git\/commits\//, () => [200, {sha: A, tree: {sha: T}}]],
  ['POST', /^\/repos\/me\/community\/git\/blobs$/, () => [201, {sha: B}]],
  ['POST', /^\/repos\/me\/community\/git\/trees$/, () => [201, {sha: T}]],
  ['POST', /^\/repos\/me\/community\/git\/commits$/, () => [201, {sha: C, tree: {sha: T}}]],
  ['PATCH', /^\/repos\/me\/community\/git\/refs\/heads\/song\//, () => [200, {object: {sha: C}}]],
  ['POST', /^\/repos\/128-Computer\/community\/pulls$/, () => [201, {number: 12, html_url: 'https://github.com/128-Computer/community/pull/12'}]],
]

test('submitting forks, branches, commits and opens a pull request', async () => {
  mock(forkRoutes(n => n > 0))
  const files = communityFiles('night-bus', '// @title Night Bus\n// @by me\n', {notes: 'Late.'})
  assert.deepEqual(files.map(f => f.path), ['songs/night-bus/song.js', 'songs/night-bus/notes.md'])
  const r = await submitToCommunity({login: 'me', title: 'Night Bus', by: 'me', slug: 'night-bus', files}, {sleep: async () => {}})
  assert.deepEqual(r.pr, {number: 12, url: 'https://github.com/128-Computer/community/pull/12'})
  assert.equal(r.sha, C)
  const seq = calls.map(c => c.method + ' ' + c.path.replace(/song\/night-bus-\w+/, 'song/BRANCH'))
  assert.deepEqual(seq, [
    'POST /repos/128-Computer/community/forks',
    'GET /repos/me/community/git/ref/heads/main',
    'GET /repos/me/community/git/ref/heads/main',
    'POST /repos/me/community/merge-upstream',
    'GET /repos/me/community/git/ref/heads/main',
    'POST /repos/me/community/git/refs',
    'GET /repos/me/community/git/ref/heads/song/BRANCH',
    `GET /repos/me/community/git/commits/${A}`,
    'POST /repos/me/community/git/blobs',
    'POST /repos/me/community/git/blobs',
    'POST /repos/me/community/git/trees',
    'POST /repos/me/community/git/commits',
    'PATCH /repos/me/community/git/refs/heads/song/BRANCH',
    'POST /repos/128-Computer/community/pulls',
  ])
  const pr = calls.at(-1).body
  assert.equal(pr.base, 'main')
  assert.match(pr.head, /^me:song\/night-bus-\w+$/)
  assert.match(pr.body, /Open it in 128 Computer:\*\* https:\/\/128\.computer\/gh\/me\/community\/song\/night-bus-\w+\/songs\/night-bus\/song\.js/)
  assert.deepEqual(calls.find(c => c.path.endsWith('/git/trees')).body.tree.map(t => t.path), files.map(f => f.path))
})

test('a fork the app cannot reach asks for the install, and writes nothing there', async () => {
  mock(forkRoutes(() => false))
  await assert.rejects(submitToCommunity({login: 'me', title: 'A', by: 'me', slug: 'a', files: communityFiles('a', 'x')}, {sleep: async () => {}, tries: 3}),
    (e: any) => e.code === 'not-installed' && e.fork.repo === 'community')
  assert.deepEqual(writes().map(c => c.path), ['/repos/128-Computer/community/forks'])
  await assert.rejects(submitToCommunity({login: 'someone', title: 'A', by: 'x', slug: 'a', files: []}, {sleep: async () => {}}), /other than your account/)
})

test('checks and suggestions', () => {
  assert.equal(readChecks({check_runs: []}).state, 'none')
  assert.equal(readChecks({check_runs: [{name: 'Check songs', status: 'in_progress'}]}).state, 'pending')
  assert.equal(readChecks({check_runs: [{name: 'Check songs', status: 'completed', conclusion: 'success', html_url: 'https://github.com/x'}]}).state, 'passed')
  const failed = readChecks({check_runs: [{name: 'Check songs', status: 'completed', conclusion: 'failure', html_url: 'javascript:alert(1)'}]})
  assert.equal(failed.state, 'failed')
  assert.equal(failed.runs[0].url, null)
  const u = new URL(suggestUrl({title: 'Night Bus', link: 'https://128.computer/gh/me/songs/main/a.js', by: 'me'}))
  assert.equal(u.pathname, '/128-Computer/community/issues/new')
  assert.equal(u.searchParams.get('template'), 'suggest.yml')
  assert.equal(u.searchParams.get('link'), 'https://128.computer/gh/me/songs/main/a.js')
})

test('the sidebar lists only .js songs from connected repositories', async () => {
  const listing = [
    {type: 'file', name: 'a.js', path: 'songs/a.js', sha: A, size: 100},
    {type: 'file', name: 'notes.md', path: 'songs/notes.md', sha: A, size: 10},
    {type: 'dir', name: 'dir.js', path: 'songs/dir.js', sha: A, size: 0},
    {type: 'file', name: 'huge.js', path: 'songs/huge.js', sha: A, size: 900_000},
    {type: 'file', name: 'b.js', path: 'other/b.js', sha: A, size: 1},
    {type: 'file', name: 'c.js', path: 'songs/c.js', sha: 'nope', size: 1},
  ]
  assert.deepEqual(readFolder(listing, {owner: 'me', repo: 'songs', branch: 'main'}, 'songs').map(f => f.path), ['songs/a.js'])

  const repos = readRepoList({repositories: [repo('me', 'songs'), repo('me', 'beats', {default_branch: 'trunk'})]}).repos
  assert.deepEqual(selectedRepos(repos, []), [])
  assert.deepEqual(selectedRepos(repos, ['ME/BEATS', 'other/beats']).map(r => r.repo), ['beats'])
  assert.deepEqual(songSources(selectedRepos(repos, ['me/beats']), {
    saved: {owner: 'me', repo: 'songs', branch: 'main', folder: 'songs'},
    links: [{owner: 'me', repo: 'songs', branch: 'main', path: 'drafts/a.js'}],
  }).map(s => s.repo), ['beats'])
  const sources = songSources(repos, {saved: {owner: 'me', repo: 'songs', branch: 'main', folder: 'songs'},
    links: [{owner: 'stranger', repo: 'x', branch: 'main', path: 'a.js'}, {owner: 'me', repo: 'songs', branch: 'main', path: 'drafts/a.js'}]})
  assert.deepEqual(sources.map(s => `${s.repo}@${s.branch}:${s.folder}`), ['songs@main:songs', 'songs@main:drafts', 'beats@trunk:songs'])

  mock([['GET', /^\/repos\/me\/songs\/contents\/songs\?ref=main$/, () => [200, listing]]])
  assert.deepEqual((await listSongs(repos, {owner: 'me', repo: 'songs', branch: 'main', folder: 'songs'})).map(f => f.name), ['a.js'])
  assert.deepEqual(await listSongs(repos, {owner: 'stranger', repo: 'x', branch: 'main', folder: 'songs'}), [])
  assert.equal(calls.length, 1, 'never asks GitHub about a repository that is not connected')
})
