// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {deflateRawSync} from 'node:zlib'
import {parseMeta, splitTracks, sectionAt} from '../lib/song/parse.ts'
import {validateSong} from '../lib/song/validateSong.ts'
import {diffSongs} from '../lib/song/diff.ts'
import {renameTrack, duplicateTrack, deleteTrack, setMetaField} from '../lib/song/edits.ts'
import {normalizeMaster, MASTER_DEFAULTS} from '../lib/audio/master.ts'
import {addPluginToTrack, declareUse} from '../lib/extensions/pluginEdits.ts'
import {formatValue, writeParam, findCalls} from '../lib/extensions/pluginParams.ts'
import {validatePlugin} from '../lib/extensions/manifest.ts'
import {bankKeys} from '../lib/extensions/packs.ts'
import {sampleFiles} from '../lib/server/packFiles.ts'
import {foreign, foreignPack, isGuestHost, readBody} from '../lib/server/sameOrigin.ts'
import {encodeShare, decodeShare} from '../lib/shareCodec.ts'
import {offerPlugin, allowPlugin, withdrawPlugin, pluginState, loadPlugins, usesOf, blockPlugin} from '../lib/extensions/plugins.ts'

const code = '// @title Test\n// @section 9 Drop\n// @slug bad\n\nsetcpm(132/4)\n\n// Pulse\nbeat: s("bd")\n\n_keys: note("a3")'
const manifest = {id: 'dim', name: 'Dim', version: '1.0.0', license: 'GPL-3.0-or-later',
  provides: {functions: ['dim']}, params: {dim: [{name: 'amount', min: 0, max: 1, step: .0625, default: .25}]}}

test('metadata preserves file identity, zero-based sections, tempo and muted labels', () => {
  const m = parseMeta(code, 'safe')
  assert.equal(m.slug, 'safe')
  assert.equal(m.bpm, 132)
  assert.equal(sectionAt(m, 7).name, 'Start')
  assert.equal(sectionAt(m, 8).name, 'Drop')
  assert.deepEqual(splitTracks(code).map(t => [t.id, t.muted]), [['beat', false], ['keys', true]])
})

test('edits preserve the other track and identify agent changes', () => {
  const renamed = renameTrack(code, splitTracks(code)[0], 'Kick')
  const copy = duplicateTrack(renamed, splitTracks(renamed)[0])
  assert.deepEqual(diffSongs(code, renamed).changed, ['beat'])
  assert.deepEqual(diffSongs(renamed, copy.code).added, [copy.id])
  assert.deepEqual(splitTracks(deleteTrack(copy.code, splitTracks(copy.code).find(t => t.id === copy.id))).map(t => t.id), ['beat', 'keys'])
  assert.equal(parseMeta(setMetaField(code, 'title', 'Mix\n// @bars 4')).bars, 64)
})

test('validation parses without executing the song', async () => {
  const checked = await validateSong(code + '\n\nthrow new Error("do not execute")\nfetch("/test")')
  assert.equal(checked.ok, true)
  assert.ok(checked.warnings.length)
  assert.equal((await validateSong('kick: s(')).ok, false)
})

test('master rejects typos and nonfinite values', () => {
  assert.deepEqual(normalizeMaster(), MASTER_DEFAULTS)
  assert.equal(normalizeMaster(false), null)
  assert.throws(() => normalizeMaster({gain: NaN}))
  assert.throws(() => normalizeMaster({gian: 1}))
})

test('plugin calls keep declared majors, comments and precise fractional steps', () => {
  const declared = declareUse('// @uses dim@1\n' + code, 'dim')
  assert.equal(usesOf(declared).length, 1)
  const edited = addPluginToTrack(declared, splitTracks(declared)[0], manifest, 'dim')
  assert.ok(edited.includes('s("bd").dim(.25)'))
  const call = '/* .dim(8) */ s(".dim(9)").dim({amount: .25, other: f(3, 4)}) // .dim(2)'
  assert.equal(findCalls(call, 'dim').length, 1)
  assert.equal(formatValue(.1875, {step: .0625}, 'label'), '.19')
  assert.equal(formatValue(.1875, {step: .0625}), '.1875')
  assert.equal(writeParam(call, 'amount', manifest.params.dim, 'dim', .1875), call.replace('.25', '.1875'))
})

test('manifests reject mismatched ids, unsafe names and invalid ranges', () => {
  validatePlugin('dim', manifest, true)
  assert.throws(() => validatePlugin('other', manifest))
  assert.throws(() => validatePlugin('dim', {...manifest, provides: {functions: ['.*']}}))
  assert.throws(() => validatePlugin('dim', {...manifest, params: {dim: [{name: 'x', step: 0}]}}))
  assert.throws(() => validatePlugin('dim', {...manifest, license: ''}, true))
})

test('permission follows exact plugin contents and major checks precede execution', async () => {
  let store = null, runs = 0
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {getItem: () => store, setItem: (_, s) => { store = s }}})
  const offer = (hash: string) => offerPlugin({manifest, hash, load: async () => { runs++; return {default: () => {}} }})
  const run = (major: number) => loadPlugins(usesOf('// @uses dim@' + major), {strudel: {}, webaudio: {}})
  assert.equal(offer('a'), 'pending')
  assert.equal(offer('b'), 'pending')
  allowPlugin('dim', 'a')
  await assert.rejects(run(1), /needs your OK/)
  allowPlugin('dim', 'b')
  assert.equal(pluginState('dim'), 'allowed')
  await assert.rejects(run(2), /installed/)
  assert.equal(offer('c'), 'pending')
  blockPlugin('dim')
  assert.equal(offer('d'), 'blocked')
  withdrawPlugin('dim')
  assert.equal(pluginState('dim'), 'unknown')
  assert.equal(runs, 0)
  Reflect.deleteProperty(globalThis, 'localStorage')
})

test('note maps, variants and bank aliases share the same source files', () => {
  const map = {_base: '/packs/room-takes/', rtStep: ['one.wav', 'two.wav'], rtAir: {C3: 'one.wav', G3: 'air/a.flac'}}
  assert.deepEqual(Object.keys(bankKeys('room-takes', map)), ['room_takes_step', 'room_takes_air'])
  assert.deepEqual(sampleFiles('room-takes', map), ['air/a.flac', 'one.wav', 'two.wav'])
  for (const file of ['../x.wav', 'a/../x.wav', '/x.wav', 'a\\b.wav', 'x.js', '%2e%2e/x.wav']) assert.throws(() => sampleFiles('room', {hit: file}))
  assert.throws(() => sampleFiles('room', {hit: 'a.wav', HIT: 'b.wav'}))
})

test('local CLI and browser writes must stay on the dev origin', () => {
  const host = 'localhost:3128'
  const check = headers => foreign(new Request('http://' + host, {headers: {host, ...headers}}))
  assert.equal(check({}), false)
  assert.equal(check({origin: 'http://' + host, 'sec-fetch-site': 'same-origin'}), false)
  for (const h of [{host: 'external.invalid'}, {host: '127.0.0.1:3128'}, {origin: 'null'}, {origin: 'http://localhost:8123'}, {'sec-fetch-site': 'cross-site'}]) assert.equal(check(h), true)
  const guestReq = new Request('http://127.0.0.1:3128/packs/index.json', {headers: {host: '127.0.0.1:3128', 'sec-fetch-site': 'same-origin'}})
  assert.equal(isGuestHost(guestReq), true)
  assert.equal(foreign(guestReq), true)
  assert.equal(foreignPack(guestReq), false)
})

test('body limits count bytes even without Content-Length', async () => {
  const request = () => new Request('http://localhost', {method: 'POST', body: 'éé'})
  assert.equal(await readBody(request(), 4), 'éé')
  const over = await readBody(request(), 3)
  assert.ok(over instanceof Response && over.status === 413)
})

test('sharing round trips Unicode and bounds compressed input after inflation', async () => {
  const url = await encodeShare(code, '夜', 'https://example.org')
  assert.deepEqual(await decodeShare(url), {title: '夜', code})
  assert.equal(await decodeShare('#help'), null)
  await assert.rejects(decodeShare('#s=' + deflateRawSync('x'.repeat(500001)).toString('base64url')))
  await assert.rejects(encodeShare('é'.repeat(250001), 'x', ''))
})

test('extension guide contains a valid plugin, song and map', async () => {
  const docs = await readFile('docs/EXTENSIONS.md', 'utf8')
  const blocks = [...docs.matchAll(/```(json|js)\n([\s\S]*?)\n```/g)]
  const [plugin, pack, map] = blocks.filter(m => m[1] === 'json').map(m => m[2])
  const [setup, song] = blocks.filter(m => m[1] === 'js').map(m => m[2])
  validatePlugin('quiet', JSON.parse(plugin), true)
  assert.match(setup, /chain\('quiet'/)
  assert.equal((await validateSong(song)).ok, true)
  assert.equal(usesOf(song)[0].spec, 'quiet@1')
  assert.equal(JSON.parse(pack).private, true)
  assert.deepEqual(sampleFiles('pocket-kit', JSON.parse(map)), ['tap/01.flac', 'tap/02.flac'])
})
