import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseIndex, parseSong, fetchIndex, fetchNotes, studioPath, coverUrl, isSafePath, SHELL_SLUG, isSlug, INDEX_URL} from '../lib/community.ts'
import {parseGitHubPath} from '../lib/githubSource.ts'

const SHA = 'a'.repeat(40)
const song = (over: Record<string, unknown> = {}) => ({
  slug: 'first-light', title: 'First Light', by: '128.computer', genre: 'House', bpm: 124, key: 'A minor', bars: 64,
  description: 'Morning.', remix: null, featured: true, collection: null,
  source: {owner: '128-Computer', repo: 'community', commit: SHA, path: 'songs/first-light/song.js'},
  notes: 'songs/first-light/notes.md', cover: 'songs/first-light/cover.webp', samples: 0,
  added: '2026-12-13T00:00:00Z', updated: '2026-12-13T00:00:00Z', ...over,
})
const index = (songs: unknown[], extra: Record<string, unknown> = {}) => ({version: 2, commit: SHA, generated: '2026-12-13T00:00:00Z', songs, collections: [], ...extra})

test('a well-formed index parses', () => {
  const parsed = parseIndex(index([song()]))
  assert.ok(parsed)
  assert.deepEqual(parsed.rejected, [])
  assert.equal(parsed.index.songs[0].title, 'First Light')
  assert.equal(parsed.index.songs[0].featured, true)
})

test('the index as a whole must be version 2 with a full commit', () => {
  assert.equal(parseIndex(index([song()], {version: 1})), null)
  assert.equal(parseIndex(index([song()], {commit: 'main'})), null)
  assert.equal(parseIndex(index([song()], {commit: SHA.slice(0, 7)})), null)
  assert.equal(parseIndex({...index([]), songs: 'nope'}), null)
  assert.equal(parseIndex(null), null)
  assert.equal(parseIndex([]), null)
})

test('malformed songs are dropped, the rest kept', () => {
  const src = song().source
  const bad = [
    song({slug: 'Bad Slug'}),
    song({slug: 'a', title: 42}),
    song({slug: 'b', title: ''}),
    song({slug: 'c', bpm: '120'}),
    song({slug: 'd', featured: 'yes'}),
    song({slug: 'e', source: {...src, commit: 'b'.repeat(39)}}),
    song({slug: 'f', source: {...src, commit: 'main'}}),
    song({slug: 'g', source: {...src, owner: 'evil/../x'}}),
    song({slug: 'h', source: {...src, owner: 'a_b'}}),
    song({slug: 'i', source: {...src, repo: 'r/s'}}),
    song({slug: 'j', source: {...src, repo: '..'}}),
    song({slug: 'k', source: {...src, path: '../secret.js'}}),
    song({slug: 'l', source: {...src, path: '/abs.js'}}),
    song({slug: 'm', source: {...src, path: 'songs/x/song.txt'}}),
    song({slug: 'n', cover: '../../cover.png'}),
    song({slug: 'o', cover: 'songs/x/cover.svg'}),
    song({slug: 'p', notes: 'songs/x/notes.html'}),
    song({slug: 'q', source: null}),
    song({slug: 'r', added: 'not a date'}),
    song({slug: 's', samples: -1}),
    'not an object',
  ]
  const parsed = parseIndex(index([...bad, song(), song()]))
  assert.deepEqual(parsed.index.songs.map(s => s.slug), ['first-light'])
  assert.equal(parsed.rejected.length, bad.length + 1)
})

test('text is cleaned of control and direction characters', () => {
  const s = parseSong(song({title: 'Hi‮ there\u0007', description: 'x'.repeat(1000)}))
  assert.equal(s.title, 'Hi  there')
  assert.equal(s.description.length, 400)
})

test('collections keep only songs that are in the index', () => {
  const c = {id: 'pick', title: 'Mine', by: 'Someone', description: '', featured: false,
    source: {owner: 'someone', repo: 'songs.js', commit: SHA, path: 'songs'}, songs: ['first-light', 'gone']}
  const parsed = parseIndex(index([song()], {collections: [c, {...c, id: 'Bad'}]}))
  assert.deepEqual(parsed.index.collections.map(c => [c.id, c.songs]), [['pick', ['first-light']]])
  assert.equal(parsed.rejected.length, 1)
})

test('studio paths open through the /gh/ parser at the pinned commit', () => {
  const s = parseSong(song({source: {owner: 'some-one', repo: 'my.songs', commit: SHA, path: 'songs/two words.js'}}))
  assert.equal(studioPath(s), `/gh/some-one/my.songs/${SHA}/songs/two%20words.js`)
  assert.deepEqual(parseGitHubPath(studioPath(s)), {kind: 'repo', owner: 'some-one', repo: 'my.songs', ref: SHA, path: 'songs/two words.js'})
  assert.equal(coverUrl(s), `https://raw.githubusercontent.com/some-one/my.songs/${SHA}/songs/first-light/cover.webp`)
})

test('paths and slugs', () => {
  assert.ok(isSafePath('songs/a/song.js', /\.js$/))
  assert.ok(!isSafePath('songs//a.js'))
  assert.ok(!isSafePath('songs/./a.js'))
  assert.ok(!isSlug(SHELL_SLUG))
})

test('fetching never throws and sends the token only to the community repo', async () => {
  const seen: [string, string | undefined][] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    seen.push([url, (init.headers as Record<string, string>).authorization])
    if (url.endsWith('index.json')) return new Response(JSON.stringify(index([song(), song({slug: 'other', notes: 'n.md', source: {owner: 'x', repo: 'y', commit: SHA, path: 'a.js'}})])))
    return new Response('# Notes')
  }) as typeof fetch
  const got = await fetchIndex(INDEX_URL, {fetcher, token: 'secret'})
  assert.equal(got.songs.length, 2)
  assert.equal(await fetchNotes(got.songs[0], {fetcher, token: 'secret'}), '# Notes')
  await fetchNotes(got.songs[1], {fetcher, token: 'secret'})
  assert.deepEqual(seen.map(([, auth]) => auth), ['Bearer secret', 'Bearer secret', undefined])
  assert.equal(await fetchIndex('https://example.invalid/i.json', {fetcher: (async () => new Response('', {status: 404})) as typeof fetch}), null)
  assert.equal(await fetchIndex('https://example.invalid/i.json', {fetcher: (async () => { throw new Error('offline') }) as typeof fetch}), null)
  assert.equal(await fetchIndex('https://example.invalid/i.json', {fetcher: (async () => new Response('{not json')) as typeof fetch}), null)
})
