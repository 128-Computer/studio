// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import test from 'node:test'
import {editorSource, parseSongPath, playerLink, snapshot, songPath, views, type SongSource} from '../lib/songLinks.ts'
import {embedForUrl} from '../lib/embed.ts'
import {decodeShare} from '../lib/shareCodec.ts'

const id = '0123456789abcdef0123456789abcdef'
const origin = 'https://128.computer'
test('the song key survives every change of view, including named files and refs', async () => {
  const code = '// @title Brûlée\nlead: note("e3")'
  const draft = await snapshot(code, 'Brûlée')
  const sources: SongSource[] = [
    {kind: 'library', slug: 'iron-bend'}, {kind: 'gist', id}, {kind: 'gist', id, file: 'Take Two.js'},
    {kind: 'repo', owner: '128-Computer', repo: 'community', ref: 'main', path: 'songs/Test 1/song.js'}, draft,
  ]
  for (const source of sources) for (const view of views) {
    const url = new URL(songPath(view, source), origin)
    assert.deepEqual(parseSongPath(url.pathname, url.hash), {view, source})
    if (source === draft) assert.deepEqual(await decodeShare(url.hash), {code, title: 'Brûlée'})
  }
})
test('old and new GitHub links resolve to the same source', () => {
  assert.equal(playerLink(origin + '/gist/owner/' + id), origin + '/p/' + id)
  assert.deepEqual(editorSource('/gist/' + id), editorSource('/r/' + id))
  assert.deepEqual(editorSource('/gh/a/b/main/song.js'), editorSource('/r/gh/a/b/main/song.js'))
  assert.equal(editorSource('/p/' + id), null)
})
test('reject missing songs and malformed file paths', () => {
  for (const path of ['/p/', '/p/snapshot', '/p/gh/o/r/main/%2e%2e/a.js', '/r/gh/a/b/main/x.mp3', '/poster/gist/bad/id', '/p/a/b']) {
    assert.equal(parseSongPath(path), null)
  }
  assert.equal(parseSongPath('/r/snapshot', '#t=demo&s='), null)
})
test('embed code escapes the URL and title as HTML attributes', () => {
  const html = embedForUrl(origin + '/embed/snapshot#t=Demo&r=YQ', '"< &', 2)
  assert.ok(html.includes('snapshot#t=Demo&amp;r=YQ"'))
  assert.ok(html.includes('title="&quot;&lt; &amp; on 128.computer"'))
})
