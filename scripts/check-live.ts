// SPDX-License-Identifier: AGPL-3.0-or-later
// Test the published Space against the prepared release in .release/site.
// Usage: node scripts/check-live.ts [base URL]. While the Space is private,
// set SPACEFAST_SHARE to a share link secret (sfl_...). Spacefast then serves
// its own robots.txt, noindex and frame lockdown, so those are checked by meaning.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import catalog from '../catalog.json' with {type: 'json'}

const site = (process.argv[2] ?? 'https://128.computer').replace(/\/$/, '')
const share = process.env.SPACEFAST_SHARE
const locked = Boolean(share)
const release = '.release/site'
const at = (path: string) => site + path + (share ? (path.includes('?') ? '&' : '?') + '__=' + share : '')
const ancestors = (headers: Headers) => headers.get('content-security-policy')?.match(/frame-ancestors ([^;]+)/)?.[1] ?? null

async function check(path: string, file = path, status = 200, compare = true) {
  const res = await fetch(at(path), {redirect: 'manual'})
  assert.equal(res.status, status, path + ' status')
  if (status === 200 && compare) {
    const actual = Buffer.from(await res.arrayBuffer())
    const expected = await readFile(join(release, file))
    assert.ok(actual.equals(expected), 'Live content differs from .release/site at ' + path)
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', path)
  } else await res.body?.cancel()
  return res.headers
}
const sameOrigin = (headers: Headers, path: string) =>
  assert.ok(headers.get('x-frame-options') === 'SAMEORIGIN' || ["'self'", "'self' https://128.computer https://www.128.computer"].includes(ancestors(headers) ?? ''), path + ' should only be framed by 128.computer')

for (const path of ['/', '/my/my-local', '/folder/local', '/local/folder/local']) sameOrigin(await check(path, '/index.html'), path)
sameOrigin(await check('/render', '/render.html'), '/render')
for (const path of ['/stage', '/guide', '/about', '/stickers', '/plugins', '/sounds']) await check(path, path + '.html')
for (const mcpPath of ['/mcp-studio', '/mcp-plugin', '/mcp-mix']) {
  const mcpHeaders = await check(mcpPath, mcpPath + '.html')
  if (!locked) {
    assert.equal(mcpHeaders.get('x-frame-options'), null, mcpPath)
    assert.ok(!["'none'", "'self'"].includes(ancestors(mcpHeaders) ?? ''), mcpPath + ' must allow MCP Apps hosts to frame it')
  }
}
const library = JSON.parse(await readFile(join(release, 'library.json'), 'utf8'))
for (const slug of catalog.songs) {
  for (const prefix of ['/s/', '/embed/', '/poster/']) {
    const path = prefix + slug
    const headers = await check(path, path + '.html')
    if (prefix !== '/embed/') sameOrigin(headers, path)
    else if (!locked) {
      assert.equal(headers.get('x-frame-options'), null, path)
      assert.ok(!["'none'", "'self'"].includes(ancestors(headers) ?? ''), path + ' must allow other sites to frame it')
    }
  }
  await check('/s/' + slug + '/llms.txt')
  await check('/songs/' + slug + '.js')
  if (library.some(s => s.slug === slug && s.hasLinerNotes)) await check('/songs/' + slug + '.notes.md')
  await check('/oembed/' + slug + '.json')
  assert.match((await check('/og/' + slug + '.png')).get('content-type') ?? '', /^image\/png/)
}
for (const path of ['/AGENTS.md', '/llms.txt', '/sitemap.xml', '/library.json', '/sounds.json', '/sounds.txt', '/strudel-reference.json', '/plugins.json']) await check(path)
const robots = await check('/robots.txt', '/robots.txt', 200, !locked)
if (locked) assert.match(robots.get('x-robots-tag') ?? '', /noindex/, 'A private Space should send noindex')
for (const path of ['/api/save', '/api/liner-notes', '/.env', '/not-a-song', '/s/not-a-song', '/packs/private/sample.wav']) await check(path, '', 404)
for (const name of ['128-computer', 'room-takes']) {
  assert.equal((await check('/source/' + name + '.tar.gz')).get('content-disposition'), 'attachment')
}
const html = await readFile(join(release, 'index.html'), 'utf8')
const chunk = html.match(/src="(\/_next\/static\/[^"]+\.js)"/)?.[1]
assert.ok(chunk)
await check(chunk)
console.log('Live routes, ' + (locked ? 'private lockdown' : 'embeds') + ', headers, source downloads and 404s match the release at ' + site)
