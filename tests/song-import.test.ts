import {test} from 'node:test'
import assert from 'node:assert/strict'
import {songLink, strudelCode, fromStrudel, labelTracks} from '../lib/songImport.ts'
import {splitTracks, parseMeta} from '../lib/song/parse.ts'
import {parseGitHubPath} from '../lib/githubSource.ts'

const strudelHash = (code: string) => encodeURIComponent(btoa(String.fromCharCode(...new TextEncoder().encode(code))))

test('a strudel.cc link carries the whole song, title and author included', () => {
  const code = '// "coastline" @by eddyflux\nnote("c e g").s("piano") // é ✓'
  assert.equal(strudelCode(strudelHash(code)), code)
  const link = songLink('https://strudel.cc/#' + strudelHash(code))
  assert.equal(link.kind, 'strudel')
  assert.equal(link.kind === 'strudel' && link.title, 'coastline')
  assert.ok(link.kind === 'strudel' && link.code.startsWith('// @title coastline\n// @by eddyflux\n// "coastline" @by eddyflux\nmain: note('))
  assert.equal(fromStrudel('// @title Kept\nd1: s("bd")').code, '// @title Kept\nd1: s("bd")')
  assert.equal(songLink('https://strudel.cc/?abc123').kind, 'unsupported')
  assert.equal(songLink('https://strudel.cc/#!!!').kind, 'unsupported')
})

test('GitHub links become shared-song sources, .strudel files included', () => {
  assert.deepEqual(songLink('https://github.com/o/r/blob/main/songs/a.strudel'), {kind: 'github', source: {kind: 'repo', owner: 'o', repo: 'r', ref: 'main', path: 'songs/a.strudel'}})
  assert.deepEqual(songLink('https://gist.github.com/someone/0123456789abcdef0123'), {kind: 'github', source: {kind: 'gist', id: '0123456789abcdef0123'}})
  assert.equal(songLink('https://github.com/o/r/blob/main/README.md').kind, 'unsupported')
  assert.equal(parseGitHubPath('/gh/o/r/main/x.txt'), null)
  assert.equal(songLink('s("bd sd")'), null)
  assert.equal(songLink('https://example.com/song.js'), null)
})

test('unlabeled Strudel code gets one track per pattern and a tempo', () => {
  const one = fromStrudel('// "x"\nsetcps(0.6)\nconst p = "c e"\nstack(\n  s("bd"),\n  note(p)\n).room(.2)\n')
  assert.deepEqual(splitTracks(one.code).map(t => t.id), ['main'])
  assert.equal(parseMeta(one.code).bpm, 144)
  const many = labelTracks('setcpm(30)\n$: s("bd*4")\n\n_$: note("c")\n$: s("hh*8")')
  assert.deepEqual(splitTracks(many).map(t => [t.id, t.muted]), [['track1', false], ['track2', true], ['track3', false]])
  assert.equal(parseMeta(fromStrudel('setcpm(30)\ns("bd")').code).bpm, 120)
  assert.equal(labelTracks('// only a comment'), '// only a comment')
})

test('128.computer/ in front of a GitHub address opens that song', async () => {
  const {parseGitHubPath} = await import('../lib/githubSource.ts')
  assert.deepEqual(parseGitHubPath('/gist.github.com/Jameswlepage/d7ce1fab4cb56b7a3573a6ab33229369'), {kind: 'gist', id: 'd7ce1fab4cb56b7a3573a6ab33229369'})
  assert.deepEqual(parseGitHubPath('/github.com/o/r/blob/main/songs/a.js'), {kind: 'repo', owner: 'o', repo: 'r', ref: 'main', path: 'songs/a.js'})
  assert.deepEqual(parseGitHubPath('/raw.githubusercontent.com/o/r/main/a.strudel'), {kind: 'repo', owner: 'o', repo: 'r', ref: 'main', path: 'a.strudel'})
  assert.equal(parseGitHubPath('/github.com/o/r'), null)
})
