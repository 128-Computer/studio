import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readMeta, describeSong, withPreview, shareHandlers, unpackAtlas} from '../lib/shareCard.ts'
import {buildAtlas} from '../lib/server/shareAtlas.ts'
import {parseGitHubPath} from '../lib/githubSource.ts'
import {pairFor} from '../lib/brand.ts'

const SONG = '// @title Iron Bend × Mobb Deep\n// @genre Hip-Hop\n// @key B-flat minor\n// @bpm 89\n// @bars 64\n\nkick: s("bd*4")\n// @title Not this\n'
const SHELL = '<html><head><title>Home · 128.computer</title><meta name="description" content="Home"/><link rel="canonical" href="https://128.computer"/>' +
  '<meta property="og:title" content="Home"/><meta property="og:image" content="https://128.computer/opengraph-image.png"/><meta property="og:image:width" content="1200"/>' +
  '<meta name="twitter:image" content="https://128.computer/opengraph-image.png"/><meta name="twitter:card" content="summary_large_image"/></head><body></body></html>'

test('song facts come from the header comments only', () => {
  assert.deepEqual(readMeta(SONG, 'file', 'someone'), {title: 'Iron Bend × Mobb Deep', genre: 'Hip-Hop', bpm: 89, key: 'B-flat minor', bars: 64, by: 'someone'})
  assert.deepEqual(readMeta('setcpm(120/4)\n', 'my song'), {title: 'my song', genre: '', bpm: 120, key: '', bars: 0, by: ''})
  assert.equal(readMeta('// @bpm 99999\n// @bars -2\n', 'x').bpm, 0)
  assert.match(describeSong(readMeta(SONG, 'x', 'someone')), /^Hip-Hop · B-flat minor · 89 BPM · 2:52\. By someone\./)
})

test('preview tags replace the home page ones and escape the song text', () => {
  const html = withPreview(SHELL, {title: '<b>"Hi"</b>', description: 'd & e', url: 'https://128.computer/gist/abc', image: 'https://128.computer/share-card/gist/abc.png'})
  assert.equal((html.match(/og:image"/g) ?? []).length, 1)
  assert.ok(!html.includes('opengraph-image.png') && !html.includes('rel="canonical"'))
  assert.ok(html.includes('<title>&#60;b&#62;&#34;Hi&#34;&#60;/b&#62; · 128.computer</title>'))
  assert.ok(html.includes('content="d &#38; e"') && html.includes('name="robots" content="noindex"') && html.includes('twitter:card'))
})

test('gist and repo links get their song card, and failures fall back to the site card', async () => {
  const atlas = await unpackAtlas(await buildAtlas())
  const asked: string[] = []
  const fetcher = (async (url: string) => {
    asked.push(url)
    if (url === 'https://gist.github.com/abcdefabcdefabcdefab') return new Response(null, {status: 302, headers: {location: 'https://gist.github.com/maker/abcdefabcdefabcdefab'}})
    if (url === 'https://gist.githubusercontent.com/maker/abcdefabcdefabcdefab/raw') return new Response('// @title Raw route\n// @bpm 100\n')
    if (url.includes('/gists/0123456789abcdef0123')) return Response.json({owner: {login: 'someone'}, files: {'a.js': {filename: 'a.js', content: SONG}}})
    if (url.startsWith('https://raw.githubusercontent.com/o/r/main/songs/first-light/song.js')) return new Response('// @title First light\n// @bpm 128\n')
    return new Response('no', {status: 404})
  }) as typeof fetch
  const {page, card} = shareHandlers({shell: SHELL, parse: parseGitHubPath, pairFor: s => pairFor(s), atlas: async () => atlas, fetcher})

  const gist = await page(new Request('https://128.computer/gist/0123456789abcdef0123'))
  const html = await gist.text()
  assert.ok(html.includes('og:title" content="Iron Bend × Mobb Deep"'))
  assert.ok(html.includes('og:image" content="https://128.computer/share-card/gist/0123456789abcdef0123.png"'))
  assert.match(gist.headers.get('content-security-policy'), /frame-ancestors 'self' https:\/\/128\.computer/)

  const raw = await (await page(new Request('https://128.computer/gist/abcdefabcdefabcdefab'))).text()
  assert.ok(raw.includes('og:title" content="Raw route"') && raw.includes('By maker.'))

  const repo = await page(new Request('https://128.computer/gh/o/r/main/songs/first-light/song.js'))
  assert.ok((await repo.text()).includes('og:title" content="First light"'))

  const png = await card(new Request('https://128.computer/share-card/gist/0123456789abcdef0123.png'))
  assert.equal(png.headers.get('content-type'), 'image/png')
  assert.deepEqual([...new Uint8Array(await png.arrayBuffer()).slice(0, 4)], [137, 80, 78, 71])

  assert.equal(await (await page(new Request('https://128.computer/gist/ffffffffffffffffffff'))).text(), SHELL)
  const missing = await card(new Request('https://128.computer/share-card/gist/ffffffffffffffffffff.png'))
  assert.equal(missing.status, 302)
  assert.equal(missing.headers.get('location'), 'https://128.computer/opengraph-image.png')
  assert.ok(asked.every(u => /^https:\/\/(api\.github\.com\/gists\/|raw\.githubusercontent\.com\/|gist\.github\.com\/|gist\.githubusercontent\.com\/)/.test(u)))
})
