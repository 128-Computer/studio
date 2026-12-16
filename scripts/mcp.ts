// SPDX-License-Identifier: AGPL-3.0-or-later
// Assemble the remote handlers from the verified static export. No public
// request can pick a filesystem path, contact a repository or fetch a URL.
import {readFile, mkdir, writeFile, copyFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {d1} from './d1-sqlite.ts'
import {decodeShare} from '../lib/shareCodec.ts'
import assert from 'node:assert/strict'
import catalog from '../catalog.json' with {type: 'json'}
import type {Catalog} from '../functions/_music.ts'

export async function publicCatalog(out: string): Promise<Catalog> {
  const read = (path: string) => readFile(join(out, path), 'utf8')
  const json = async (path: string) => JSON.parse(await read(path))
  const library = await json('library.json')
  const songs = await Promise.all(catalog.songs.map(async slug => {
    assert.match(slug, /^[a-z0-9-]+$/)
    const {title, genre, key, bpm, bars, by, description} = library.find(s => s.slug === slug)
    return {slug, title, genre, key, bpm, bars, by, description, url: 'https://128.computer/s/' + slug, code: await read('songs/' + slug + '.js')}
  }))
  const index = await json('sounds.json')
  const sounds = index.synths.sounds.map(({name, role, call}) => ({name, role, call, source: 'synth'}))
  for (const {id, name, license, instruments, sounds: example} of index.builtins) {
    sounds.push({name, id, license, example})
    for (const {key, call} of instruments ?? []) sounds.push({name: key, call, source: id, license})
  }
  for (const pack of index.packs) {
    assert.ok(catalog.packs.includes(pack.id) && !pack.private)
    for (const {name, short, call, role, tags, variants} of pack.sounds)
      sounds.push({name, short, call, role, tags, variants, pack: pack.id, uses: pack.uses, license: pack.spdx || pack.license,
        url: 'https://128.computer/sounds/' + pack.id})
  }
  const plugins = (await json('plugins.json')).map(({id, name, description, tags, uses, example, provides}) => {
    assert.ok(catalog.plugins.includes(id))
    return {id, name, description, tags, uses, example, provides, url: 'https://128.computer/plugins/' + id}
  })
  const methods = Object.values((await json('strudel-reference.json')).methods) as Catalog['methods']
  const example = await read('skills/first-light.js')
  assert.ok(songs.length && methods.length && sounds.length && plugins.length && example)
  return {songs, sounds, plugins, methods, packs: catalog.packs, example}
}

export async function prepareMcp(root: string, out: string) {
  const dir = join(out, 'functions')
  await mkdir(join(dir, 'api'), {recursive: true})
  const data = await publicCatalog(out)
  for (const [file, dest] of [
    ['functions/_request.ts', '_request.ts'], ['functions/_studio.ts', '_studio.ts'],
    ['functions/api/studio.ts', 'api/studio.ts'],
    ['functions/_mcpApp.ts', '_mcpApp.ts'],
    ['functions/_music.ts', '_music.ts'], ['functions/_mcp.ts', '_mcp.ts'],
    ['lib/shareCodec.ts', '_codec.ts'], ['lib/song/screen.ts', '_screen.ts'],
  ]) await copyFile(join(root, file), join(dir, dest))
  // Spacefast routes by file name. Underscore modules are private helpers.
  await writeFile(join(dir, '_platform.ts'), [
    "import {handle} from './_mcp.ts'",
    "import {encodeShare} from './_codec.ts'",
    "import {screen} from './_screen.ts'",
    'const music = {encodeShare, screen, catalog: ' + JSON.stringify(data) + '}',
    "import type {StudioDB} from './_studio.ts'",
    'type Context = {env: {DB: StudioDB}}',
    'export const connector = (request: Request, ctx?: Context) => handle(request, {...music, db: ctx?.env.DB})',
    'export const api = (request: Request, ctx?: Context) => handle(request, {...music, db: ctx?.env.DB}, true)',
  ].join('\n'))
  // A person who opens the connector URL gets the setup guide. MCP clients that ask for a stream get a plain 405.
  await writeFile(join(dir, 'mcp.ts'), "import {connector} from './_platform.ts'\nexport const POST = connector\nexport const OPTIONS = connector\nexport const GET = (request: Request) => /text\\/html/.test(request.headers.get('accept') ?? '')\n  ? new Response(null, {status: 302, headers: {location: '/guide/agent#remote-mcp'}})\n  : new Response('Use POST for MCP requests.', {status: 405, headers: {allow: 'POST, OPTIONS', 'content-type': 'text/plain'}})\n")
  await writeFile(join(dir, 'api/v1.ts'), "import {api} from '../_platform.ts'\nexport const GET = api\nexport const POST = api\nexport const OPTIONS = api\n")

  // Exercise the exact published modules in memory, without a network listener.
  const route = await import(pathToFileURL(resolve(dir, 'mcp.ts')).href)
  assert.equal((await route.GET(new Request('https://128.computer/mcp', {headers: {accept: 'text/html'}}))).headers.get('location'), '/guide/agent#remote-mcp')
  assert.equal((await route.GET(new Request('https://128.computer/mcp', {headers: {accept: 'text/event-stream'}}))).status, 405)
  const res = await route.POST(new Request('https://128.computer/mcp', {
    method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json, text/event-stream'},
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/call', params: {name: 'preview_song', arguments: {code: data.example}}}),
  }))
  const link = new URL((await res.json()).result.structuredContent.url)
  assert.equal(link.origin, 'https://play.128.computer')
  assert.equal((await decodeShare(link.hash))?.code, data.example)
  const api = await import(pathToFileURL(resolve(dir, 'api/v1.ts')).href)
  assert.equal((await (await api.GET(new Request('https://128.computer/api/v1'))).json()).tools.length, 16)
  const uiList = await route.POST(new Request('https://128.computer/mcp', {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({jsonrpc: '2.0', id: 10, method: 'resources/list', params: {}}),
  }))
  const listedResources = (await uiList.json()).result.resources
  assert.equal(listedResources.length, 3)
  assert.deepEqual(listedResources.map((r: {uri: string}) => r.uri), [
    'ui://128-computer/song-v1.html',
    'ui://128-computer/plugin-v1.html',
    'ui://128-computer/mix-v1.html',
  ])
  const uiRead = await route.POST(new Request('https://128.computer/mcp', {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({jsonrpc: '2.0', id: 11, method: 'resources/read', params: {uri: 'ui://128-computer/plugin-v1.html'}}),
  }))
  const uiContent = (await uiRead.json()).result.contents[0]
  assert.equal(uiContent.mimeType, 'text/html;profile=mcp-app')
  assert.ok(uiContent.text.includes('/mcp-plugin'))

  // Verify that all three generated entry points share the deployment DB.
  const studio = await import(pathToFileURL(resolve(dir, 'api/studio.ts')).href)
  const db = d1()
  try {
    const ctx = {env: {DB: db}}
    const origin = 'https://128.computer'
    const post = (path: string, body: object) => new Request(origin + path, {
      method: 'POST', headers: {origin, 'content-type': 'application/json'}, body: JSON.stringify(body),
    })
    const connected = await route.POST(post('/mcp', {
      jsonrpc: '2.0', id: 2, method: 'tools/call', params: {name: 'connect_studio', arguments: {}},
    }), ctx)
    const {url, session} = (await connected.json()).result.structuredContent
    const approval = new URLSearchParams(new URL(url).hash.slice(1)).get('connect')
    const approved = await studio.POST(post('/api/studio', {action: 'allow', approval}), ctx)
    assert.equal((await approved.json()).status, 'idle')
    const state = await api.POST(post('/api/v1', {name: 'studio_status', arguments: {session}}), ctx)
    assert.equal((await state.json()).status, 'idle')
  } finally { db.close() }
}
