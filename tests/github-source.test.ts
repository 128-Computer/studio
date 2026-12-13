import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseGitHubPath, studioPathFor, rawUrl, fetchGitHubSong, isCommunity} from '../lib/githubSource.ts'

test('repo paths parse and refuse traversal', () => {
  assert.deepEqual(parseGitHubPath('/gh/128-Computer/community/abc123/songs/first-light/song.js'),
    {kind: 'repo', owner: '128-Computer', repo: 'community', ref: 'abc123', path: 'songs/first-light/song.js'})
  assert.equal(parseGitHubPath('/gh/a/b/main/../secret.js'), null)
  assert.equal(parseGitHubPath('/gh/a/b/main/%2e%2e/x.js'), null)
  assert.equal(parseGitHubPath('/gh/a/b/main/song.txt'), null)
  assert.equal(parseGitHubPath('/gh/a/b/main'), null)
  assert.equal(parseGitHubPath('/my/song'), null)
})

test('gist paths parse', () => {
  assert.deepEqual(parseGitHubPath('/gist/0123456789abcdef0123'), {kind: 'gist', id: '0123456789abcdef0123'})
  assert.deepEqual(parseGitHubPath('/gist/someone/0123456789abcdef0123/beat.js'), {kind: 'gist', id: '0123456789abcdef0123', file: 'beat.js'})
  assert.equal(parseGitHubPath('/gist/not-an-id'), null)
})

test('GitHub links become studio paths', () => {
  assert.equal(studioPathFor('https://github.com/me/songs/blob/main/beats/one.js'), '/gh/me/songs/main/beats/one.js')
  assert.equal(studioPathFor('https://raw.githubusercontent.com/me/songs/refs/heads/main/one.js'), '/gh/me/songs/main/one.js')
  assert.equal(studioPathFor('https://gist.github.com/me/0123456789abcdef0123'), '/gist/me/0123456789abcdef0123')
  assert.equal(studioPathFor('https://example.com/me/songs/blob/main/one.js'), null)
})

test('only GitHub hosts are fetched', () => {
  assert.match(rawUrl(parseGitHubPath('/gh/me/songs/main/a%20b.js')), /^https:\/\/raw\.githubusercontent\.com\/me\/songs\/main\/a%20b\.js$/)
  assert.equal(rawUrl(parseGitHubPath('/gist/0123456789abcdef0123')), 'https://api.github.com/gists/0123456789abcdef0123')
  assert.ok(isCommunity(parseGitHubPath('/gh/128-Computer/community/main/songs/x/song.js')))
})

test('fetches a gist file and refuses oversize ones', async () => {
  const fake = (body: unknown) => (async () => new Response(JSON.stringify(body), {status: 200})) as typeof fetch
  const src = parseGitHubPath('/gist/0123456789abcdef0123')
  const got = await fetchGitHubSong(src, fake({files: {'notes.md': {filename: 'notes.md', content: 'x'}, 'beat.js': {filename: 'beat.js', content: 's("bd")'}}}))
  assert.equal(got.code, 's("bd")')
  assert.equal(got.title, 'beat')
  await assert.rejects(fetchGitHubSong(src, fake({files: {'a.js': {filename: 'a.js', content: 'x', truncated: true}}})), /too big/)
  await assert.rejects(fetchGitHubSong(parseGitHubPath('/gh/a/b/main/x.js'), (async () => new Response('', {status: 404})) as typeof fetch), /public/)
})
