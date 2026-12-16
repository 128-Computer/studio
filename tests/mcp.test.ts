// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {handle} from '../functions/_mcp.ts'
import {tools, type Music} from '../functions/_music.ts'
import {encodeShare, decodeShare} from '../lib/shareCodec.ts'
import {sharedGitHubSource} from '../lib/githubSource.ts'
import {screen} from '../lib/song/screen.ts'

const example = readFileSync('public/skills/first-light.js', 'utf8')
const music: Music = {screen, encodeShare, catalog: {
  example, packs: ['room-takes'],
  songs: [{title: 'Example', slug: 'demo', code: example.repeat(20)}],
  sounds: Array.from({length: 12}, (_, i) => ({name: 'hit' + i, pack: 'room-takes'})),
  plugins: [{id: 'lofi', example: 'keys: note("c4").lofi()'}],
  methods: [{name: 'lpf', aliases: ['cutoff']}],
}}
const endpoint = 'https://128.computer/mcp'
const post = (body: unknown, headers = {}, api = false) => handle(new Request(endpoint, {
  method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers},
  body: typeof body === 'string' ? body : JSON.stringify(body),
}), music, api)
const rpc = (method: string, params = {}, headers = {}) => post({jsonrpc: '2.0', method, id: 0, params}, headers)
const call = async (name: string, args = {}) => (await (await rpc('tools/call', {name, arguments: args})).json()).result
const v = '2026-07-28'
const _meta = {'io.modelcontextprotocol/protocolVersion': v, 'io.modelcontextprotocol/clientInfo': {name: 'test', version: '1'}, 'io.modelcontextprotocol/clientCapabilities': {}}
const modern = (method: string) => ({'mcp-method': method, 'mcp-protocol-version': v})

test('MCP handshake, version negotiation and notifications need no session', async () => {
  for (const version of ['2025-03-26', '2025-06-18', '2025-11-25', 'future']) {
    const r = await rpc('initialize', {protocolVersion: version})
    assert.equal(r.headers.get('set-cookie'), null)
    assert.equal(r.headers.get('mcp-session-id'), null)
    assert.equal(r.headers.get('cache-control'), 'no-store')
    const b = await r.json()
    assert.equal(b.id, 0)
    assert.equal(b.result.protocolVersion, version === 'future' ? '2025-11-25' : version)
  }
  assert.equal((await post({jsonrpc: '2.0', method: 'notifications/initialized'})).status, 202)
  assert.equal((await handle(new Request(endpoint), music)).status, 405)
  const listed = (await rpc('tools/list').then(r => r.json())).result.tools
  assert.equal(listed.length, 16)
  for (const [uiTool, uri] of [
    ['create_song', 'ui://128-computer/song-v1.html'],
    ['preview_song', 'ui://128-computer/song-v1.html'],
    ['show_song', 'ui://128-computer/song-v1.html'],
    ['show_plugin', 'ui://128-computer/plugin-v1.html'],
    ['show_mix', 'ui://128-computer/mix-v2.html'],
  ] as const) {
    const entry = listed.find(t => t.name === uiTool)
    assert.equal(entry?._meta?.ui?.resourceUri, uri)
    assert.equal(entry?._meta?.['openai/outputTemplate'], uri)
    assert.equal(entry?._meta?.['com.google.antigravity/ui'], undefined)
  }
  const resources = (await rpc('resources/list').then(r => r.json())).result.resources
  assert.equal(resources.length, 3)
  assert.deepEqual(resources.map(r => r.uri), [
    'ui://128-computer/song-v1.html',
    'ui://128-computer/plugin-v1.html',
    'ui://128-computer/mix-v2.html',
  ])
  const readRes = (await rpc('resources/read', {uri: 'ui://128-computer/song-v1.html'}).then(r => r.json())).result.contents[0]
  assert.equal(readRes.mimeType, 'text/html;profile=mcp-app')
  assert.ok(readRes.text.includes('ui/initialize'))
  assert.ok(readRes.text.includes('https://play.128.computer'))
  assert.deepEqual(readRes._meta.ui.csp.frameDomains, ['https://play.128.computer'])
  assert.ok((await rpc('resources/read', {uri: 'ui://128-computer/plugin-v1.html'}).then(r => r.json())).result.contents[0].text.includes('/mcp-plugin'))
  assert.ok((await rpc('resources/read', {uri: 'ui://128-computer/mix-v2.html'}).then(r => r.json())).result.contents[0].text.includes('/mcp-mix'))
  assert.ok((await rpc('resources/read', {uri: 'ui://128-computer/mix-v1.html'}).then(r => r.json())).result.contents[0].text.includes('/mcp-mix'))
  assert.equal((await rpc('resources/read', {uri: 'ui://128-computer/studio-v2.html'}).then(r => r.json())).result.contents[0].mimeType, 'text/html;profile=mcp-app')
  assert.equal((await rpc('resources/read', {uri: 'ui://128-computer/mini-studio-v1.html'}).then(r => r.json())).result.contents[0].mimeType, 'text/html;profile=mcp-app')
  assert.equal((await rpc('resources/read', {uri: 'ui://128-computer/missing.html'}).then(r => r.json())).error.code, -32002)
  const shown = (await call('show_song', {slug: 'demo'})).structuredContent
  assert.equal(shown.slug, 'demo')
  assert.ok(shown.previewUrl.startsWith('https://play.128.computer/'))
  assert.ok(shown.code.includes('First light'))
  const starterShown = (await call('show_song', {})).structuredContent
  assert.ok(starterShown.code.includes('First light'))
  const pluginShown = (await call('show_plugin', {plugin: 'lofi'})).structuredContent
  assert.equal(pluginShown.plugin, 'lofi')
  assert.ok(pluginShown.code.includes('.lofi('))
  assert.ok((await call('show_plugin', {plugin: 'nonexistent'})).isError)
  const mixShown = (await call('show_mix', {slug: 'demo'})).structuredContent
  assert.equal(mixShown.slug, 'demo')
  assert.equal((await rpc('unknown').then(r => r.json())).error.code, -32601)
})

test('starter guide and public GitHub links work in the real listener and remix routes', async () => {
  const {guides,github,entry} = (await call('get_started')).structuredContent
  assert.match(entry, /ask what the person wants to hear/)
  assert.match(entry, /create_song is missing.*\.js file.*preview_song with permission/)
  assert.equal(guides.setup,'https://128.computer/guide/agent')
  assert.equal(guides.instructions,'https://128.computer/SKILL.md')
  assert.equal(guides.start,'https://128.computer/guide')
  assert.equal(guides.github,'https://128.computer/guide/github#github-mcp')
  assert.match(github,/github_status/)
  const args = {repository:'maker/songs',ref:'1'.repeat(40),path:'songs/Night bus.js',visibility:'public'}
  const result = (await call('github_song_links',args)).structuredContent
  for (const [key,prefix] of [['listen','p'],['remix','r']]) {
    const url = new URL(result[key])
    assert.equal(url.origin,'https://128.computer')
    assert.ok(url.pathname.startsWith('/'+prefix+'/gh/'))
    assert.deepEqual(sharedGitHubSource(url.pathname),{kind:'repo',owner:'maker',repo:'songs',ref:args.ref,path:args.path})
  }
  assert.equal(result.source,'https://github.com/maker/songs/blob/'+args.ref+'/songs/Night%20bus.js')
  for (const invalid of [{visibility:'private'},{visibility:undefined},{repository:'o/..'},{repository:'o/r/more'},
    {path:'../song.js'},{path:'songs/secret.txt'},{path:'%2e%2e/a.js'},{ref:'topic/foo'},{ref:'..'},{token:'no'}])
    assert.ok((await call('github_song_links',{...args,...invalid})).isError)
})

test('stateless discovery and modern method, tool and version headers', async () => {
  const hello = await rpc('server/discover', {_meta}, modern('server/discover')).then(r => r.json())
  assert.ok(hello.result.supportedVersions.includes(v))
  const p = {_meta, name: 'get_started'}
  const headers = {...modern('tools/call'), 'mcp-name': p.name}
  const b = await rpc('tools/call', p, headers).then(r => r.json())
  assert.equal(b.result.resultType, 'complete')
  assert.equal(b.result.structuredContent.example, example)
  for (const h of [modern('tools/call'), {...headers, 'mcp-method': 'ping'}, {...headers, 'mcp-name': 'read_song'}]) {
    assert.equal((await rpc('tools/call', p, h).then(r => r.json())).error.code, -32020)
  }
  assert.equal((await rpc('tools/list', {}, {'mcp-protocol-version': '2099-01-01'})).status, 400)
})

test('bounded public reads, exact matching, no file paths or private methods', async () => {
  for (const name of ['github_status', 'write', 'play', 'saveToGitHub', '__proto__']) {
    assert.equal((await rpc('tools/call', {name}).then(r => r.json())).error.code, -32602)
  }
  const list = (await call('list_songs')).structuredContent
  assert.equal(list.items[0].code, undefined)
  assert.equal((await call('read_song', {slug: '../../private'})).isError, true)
  const first = (await call('read_song', {slug: 'demo'})).structuredContent
  const last = (await call('read_song', {slug: 'demo', offset: first.next})).structuredContent
  assert.equal(first.code + last.code, example.repeat(20))
  assert.equal(last.next, null)
  assert.equal((await call('search_sounds', {query: 'room takes'})).structuredContent.next, 10)
  assert.equal((await call('search_sounds', {offset: 10})).structuredContent.items.length, 2)
  assert.equal((await call('search_reference', {query: 'cutoff'})).structuredContent.items[0].name, 'lpf')
  assert.equal((await call('search_plugins', {query: 'lofi'})).structuredContent.total, 1)
})

test('guest drafts round-trip, stay out of the library, and never execute', async () => {
  const code = example.replace('First light', 'Lumière 🌗 &keep=1')
  const check = await call('check_song', {code})
  assert.equal(check.structuredContent.tracks, 4)
  assert.ok(check.structuredContent.ok)
  const result = await call('preview_song', {code})
  const link = new URL(result.structuredContent.url)
  assert.equal(link.origin, 'https://play.128.computer')
  assert.equal(link.search, '')
  assert.equal(new URLSearchParams(link.hash.slice(1)).has('keep'), false)
  assert.equal((await decodeShare(link.hash)).code, code)
  assert.equal((await call('list_songs')).structuredContent.total, 1)
  for (const bad of ['hello world', 'fetch("x"); s("bd")', '// @uses private-pack\nkick: s("bd")', 's("local:mine")', 'n'.repeat(48001)]) {
    assert.ok((await call('preview_song', {code: bad})).isError)
  }
  assert.ok((await call('check_song', {code: 'throw Error("do not run"); fetch("x"); s("bd")'})).structuredContent.warnings.length)
})

test('rejects invalid origins, malformed inputs and oversized bodies', async () => {
  assert.equal((await post('{}', {origin: 'https://not-128.computer'})).status, 403)
  assert.equal((await post('{')).status, 400)
  assert.equal((await post('[]')).status, 400)
  assert.equal((await post('{}', {'content-type': 'text/plain'})).status, 415)
  assert.equal((await post('x'.repeat(131073))).status, 413)
  for (const args of [{query: 1}, {offset: -1}, {offset: 0.5}, {path: 'file'}, {constructor: 'a'}]) {
    assert.ok((await call('search_sounds', args)).isError)
  }
})

test('JSON API and connector expose the same operations and results', async () => {
  const api = await handle(new Request('https://128.computer/api/v1'), music, true)
  assert.deepEqual((await api.json()).tools, tools)
  const result = await post({name: 'get_started'}, {}, true)
  assert.deepEqual(await result.json(), (await call('get_started')).structuredContent)
})
