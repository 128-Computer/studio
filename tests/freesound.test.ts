import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readSearch, searchUrl, pickSound, readLicense, isPreviewUrl, isImageUrl, requestOrigin, originAllowed, handle, FIELDS, BUSY} from '../functions/api/freesound/_freesound.ts'
import {addFreesound, freesoundSlug, creditLine} from '../lib/song/freesoundEdits.ts'

const KEY = ['fixture', 'only'].join('-')
const env = {FREESOUND_API_KEY: KEY, FREESOUND_ALLOWED_ORIGINS: 'http://localhost:3128, https://128.computer/'}
const PREVIEW = 'https://cdn.freesound.org/previews/123/12345_678-hq.mp3'
const raw = {
  id: 12345, name: 'Vinyl crackle.wav', username: 'someone', license: 'http://creativecommons.org/licenses/by/4.0/',
  duration: 3.25, previews: {'preview-hq-mp3': PREVIEW, 'preview-lq-mp3': 'https://cdn.freesound.org/previews/123/12345_678-lq.mp3', 'preview-hq-ogg': 'https://evil.example/x.ogg'},
  images: {waveform_m: 'https://cdn.freesound.org/displays/123/12345_678_wave_M.png', spectral_m: 'x'},
  tags: ['vinyl', 'noise'], url: 'https://freesound.org/people/someone/sounds/12345/', avg_rating: 4.5, num_downloads: 99,
  description: 'secret-ish extra', geotag: '1 2', pack: 'https://freesound.org/apiv2/packs/1/',
}
const req = (path: string, headers: Record<string, string> = {origin: 'https://128.computer'}, method = 'GET') =>
  new Request('https://128.computer' + path, {method, headers})
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {status, headers: {'content-type': 'application/json', ...headers}})

test('search input is validated against the whitelist', () => {
  const ok = (q: string): any => readSearch(new URLSearchParams(q))
  assert.deepEqual(ok('query=vinyl'), {query: 'vinyl', filter: '', sort: 'score', page: 1, pageSize: 15})
  const s = ok('query=kick&duration=1-5&license=cc0&tag=Drum&page=2&page_size=30&sort=downloads_desc')
  assert.deepEqual(s, {query: 'kick', filter: 'duration:[1 TO 5] license:"Creative Commons 0" tag:drum', sort: 'downloads_desc', page: 2, pageSize: 30})
  assert.equal(ok('query=a&duration=gt30').filter, 'duration:[30 TO *]')
  assert.equal(ok('query=a&license=by-nc').filter, 'license:"Attribution NonCommercial"')
  assert.equal(ok('query=a&duration=any&license=any').filter, '')
  assert.deepEqual(ok('query=' + 'x'.repeat(101)), {error: 'query'})
  assert.deepEqual(ok('query='), {error: 'query'})
  assert.equal(ok('tag=rain').query, '')
  assert.deepEqual(ok('query=a&duration=0-999'), {error: 'duration'})
  assert.deepEqual(ok('query=a&license=all-rights'), {error: 'license'})
  assert.deepEqual(ok('query=a&license=__proto__'), {error: 'license'})
  assert.deepEqual(ok('query=a&tag=a%20OR%20b'), {error: 'tag'})
  assert.deepEqual(ok('query=a&page_size=31'), {error: 'page_size'})
  assert.deepEqual(ok('query=a&page=0'), {error: 'page'})
  assert.deepEqual(ok('query=a&page=1.5'), {error: 'page'})
  assert.deepEqual(ok('query=a&sort=id'), {error: 'sort'})
  assert.equal(ok('query=a%0Ab').query, 'a b')
  const url = new URL(searchUrl(s as any))
  assert.equal(url.origin + url.pathname, 'https://freesound.org/apiv2/search/text/')
  assert.equal(url.searchParams.get('fields'), FIELDS)
  assert.equal(url.searchParams.get('filter'), 'duration:[1 TO 5] license:"Creative Commons 0" tag:drum')
  assert.equal(url.searchParams.has('token'), false)
})

test('replies keep only whitelisted fields and Freesound CDN URLs', () => {
  const s = pickSound(raw)
  assert.deepEqual(s, {
    id: 12345, name: 'Vinyl crackle.wav', username: 'someone', duration: 3.25,
    license: 'https://creativecommons.org/licenses/by/4.0/', licenseName: 'CC BY 4.0',
    preview: PREVIEW, previewLq: 'https://cdn.freesound.org/previews/123/12345_678-lq.mp3',
    waveform: 'https://cdn.freesound.org/displays/123/12345_678_wave_M.png', tags: ['vinyl', 'noise'],
    url: 'https://freesound.org/people/someone/sounds/12345/', avgRating: 4.5, numDownloads: 99,
  })
  assert.equal(pickSound({...raw, previews: {'preview-hq-mp3': 'https://evil.example/previews/1/1_1-hq.mp3'}}), null)
  assert.equal(pickSound({...raw, id: '12'}), null)
  const odd = pickSound({...raw, url: 'javascript:alert(1)', images: {waveform_m: 'https://cdn.freesound.org/../x.png'}, name: 'a\nb', tags: 'x'})
  assert.equal(odd.url, 'https://freesound.org/s/12345/')
  assert.equal(odd.waveform, null)
  assert.equal(odd.name, 'a b')
  assert.deepEqual(odd.tags, [])
})

test('preview and image URLs must be on cdn.freesound.org', () => {
  assert.ok(isPreviewUrl(PREVIEW))
  assert.ok(isPreviewUrl('https://cdn.freesound.org/previews/0/42_1-lq.ogg'))
  for (const bad of ['http://cdn.freesound.org/previews/123/1_2-hq.mp3', 'https://cdn.freesound.org.evil.com/previews/1/1.mp3',
    'https://cdn.freesound.org/sounds/1/1.wav', 'https://cdn.freesound.org/previews/1/../1.mp3', "https://cdn.freesound.org/previews/1/a'b.mp3", 42])
    assert.equal(isPreviewUrl(bad), false, String(bad))
  assert.ok(isImageUrl('https://cdn.freesound.org/displays/1/1_2_wave_M.png'))
  assert.equal(isImageUrl('https://freesound.org/displays/1.png'), false)
})

test('licences are named from their Creative Commons URL', () => {
  assert.deepEqual(readLicense('http://creativecommons.org/publicdomain/zero/1.0/'), {license: 'https://creativecommons.org/publicdomain/zero/1.0/', licenseName: 'CC0 1.0'})
  assert.equal(readLicense('https://creativecommons.org/licenses/by-nc/3.0/').licenseName, 'CC BY-NC 3.0')
  assert.equal(readLicense('http://creativecommons.org/licenses/sampling+/1.0/').licenseName, 'Sampling+ 1.0')
  assert.deepEqual(readLicense('Attribution'), {license: null, licenseName: 'CC BY'})
  assert.deepEqual(readLicense('https://evil.example/licenses/by/4.0/'), {license: null, licenseName: 'Licence unknown'})
})

test('only allowlisted origins are served', () => {
  assert.equal(requestOrigin(req('/', {origin: 'https://128.computer'})), 'https://128.computer')
  assert.equal(requestOrigin(req('/', {referer: 'http://localhost:3128/s/demo'})), 'http://localhost:3128')
  assert.equal(requestOrigin(req('/', {})), null)
  assert.ok(originAllowed(req('/', {referer: 'http://localhost:3128/'}), env))
  assert.ok(originAllowed(req('/', {origin: 'https://128.computer'}), {}))
  assert.equal(originAllowed(req('/', {origin: 'https://evil.example', referer: 'https://128.computer/'}), env), false)
  assert.equal(originAllowed(req('/', {origin: 'null'}), env), false)
})

test('the handler refuses, explains and caches', async () => {
  let calls: {url: string, init: any}[] = []
  const fetcher = (body: unknown, status = 200, headers = {}) => (async (url: any, init: any) => { calls.push({url: String(url), init}); return reply(body, status, headers) }) as typeof fetch
  const read = async (r: Response) => ({status: r.status, cache: r.headers.get('cache-control'), body: await r.json()})

  let r = await read(await handle(req('/api/freesound/search?query=a', {origin: 'https://evil.example'}), env, fetcher({})))
  assert.deepEqual([r.status, r.body.error], [403, 'origin'])
  r = await read(await handle(req('/api/freesound/search?query=a', {}), env, fetcher({})))
  assert.deepEqual([r.status, r.body.error, r.cache], [403, 'origin', 'no-store'])
  assert.ok(r.body.message.includes('window.oneTwentyEight.freesound(query)'))
  assert.ok(r.body.message.includes('/sounds.json'))
  assert.equal(calls.length, 0)
  r = await read(await handle(req('/api/freesound/search?query=a'), {}, fetcher({})))
  assert.deepEqual([r.status, r.body, r.cache], [503, {error: 'not configured'}, 'no-store'])
  r = await read(await handle(req('/api/freesound/search?query=a', undefined, 'POST'), env, fetcher({})))
  assert.equal(r.status, 405)
  assert.equal(calls.length, 0)

  r = await read(await handle(req('/api/freesound/search?query=a&page_size=99'), env, fetcher({})))
  assert.equal(r.status, 400)
  assert.equal(calls.length, 0)

  r = await read(await handle(req('/api/freesound/search?query=vinyl&license=cc0'), env, fetcher({count: 2, next: 'https://freesound.org/apiv2/search/text/?page=2', results: [raw, {id: 1, previews: {}}]})))
  assert.equal(r.status, 200)
  assert.equal(r.cache, 'public, max-age=300')
  assert.deepEqual(Object.keys(r.body), ['count', 'page', 'pageSize', 'more', 'results'])
  assert.equal(r.body.more, true)
  assert.equal(r.body.results.length, 1)
  assert.equal(r.body.results[0].description, undefined)
  assert.equal(calls[0].init.headers.authorization, 'Token ' + KEY)
  assert.equal(calls[0].init.redirect, 'manual')
  assert.ok(!calls[0].url.includes(KEY))

  r = await read(await handle(req('/api/freesound/sounds/12345'), env, fetcher(raw)))
  assert.equal(r.cache, 'public, max-age=86400')
  assert.equal(r.body.preview, PREVIEW)
  assert.equal(calls.at(-1).url, 'https://freesound.org/apiv2/sounds/12345/?fields=' + FIELDS)
  r = await read(await handle(req('/api/freesound/sounds/12346'), env, fetcher(raw)))
  assert.equal(r.status, 404)
  r = await read(await handle(req('/api/freesound/sounds/12a'), env, fetcher(raw)))
  assert.equal(r.status, 404)

  const busy = await handle(req('/api/freesound/search?query=a'), env, fetcher({detail: 'Request was throttled ' + KEY}, 429, {'retry-after': '42'}))
  assert.equal(busy.status, 429)
  assert.equal(busy.headers.get('retry-after'), '42')
  assert.equal(busy.headers.get('cache-control'), 'no-store')
  const text = await busy.text()
  assert.deepEqual(JSON.parse(text), {error: 'busy', message: BUSY})
  assert.ok(!text.includes(KEY))

  r = await read(await handle(req('/api/freesound/search?query=a'), env, fetcher('oops ' + KEY, 500)))
  assert.deepEqual([r.status, r.body], [502, {error: 'freesound error'}])
  r = await read(await handle(req('/api/freesound/search?query=a'), env, (async () => { throw new Error(KEY) }) as typeof fetch))
  assert.deepEqual([r.status, r.body], [502, {error: 'freesound unreachable'}])
})

const sound = {id: 12345, name: 'Vinyl crackle.wav', username: 'someone', licenseName: 'CC BY 4.0', preview: PREVIEW}
const SONG = `// @title Test
// @bpm 90

setcpm(90/4)

// Kick
kick: s("bd*4")
`

test('names are fs_ plus a slug of the sound name', () => {
  assert.equal(freesoundSlug('Vinyl crackle.wav', 1), 'fs_vinyl_crackle')
  assert.equal(freesoundSlug('Café Ambience — Morning #2', 1), 'fs_cafe_ambience_morning_2')
  assert.equal(freesoundSlug('!!!', 77), 'fs_77')
  assert.equal(freesoundSlug('a'.repeat(50), 1), 'fs_' + 'a'.repeat(32))
  assert.equal(creditLine({...sound, name: 'Say "hi"\nnow'}), `// Freesound: "Say 'hi' now" by someone · CC BY 4.0 · https://freesound.org/s/12345/`)
})

test('adding a sound puts its credit and registration in the setup', () => {
  const r = addFreesound(SONG, sound)
  assert.equal(r.name, 'fs_vinyl_crackle')
  assert.equal(r.call, 's("fs_vinyl_crackle")')
  assert.equal(r.code, SONG.replace('// Kick', `// Freesound: "Vinyl crackle.wav" by someone · CC BY 4.0 · https://freesound.org/s/12345/
samples({fs_vinyl_crackle: '${PREVIEW}'})

// Kick`))

  const again = addFreesound(r.code, sound)
  assert.deepEqual([again.added, again.name, again.code], [false, 'fs_vinyl_crackle', r.code])

  const other = addFreesound(r.code, {...sound, id: 999, preview: 'https://cdn.freesound.org/previews/0/999_1-hq.mp3'})
  assert.equal(other.name, 'fs_vinyl_crackle_2')
  const lines = other.code.split('\n')
  const first = lines.findIndex(l => l.startsWith('samples({fs_vinyl_crackle:'))
  assert.equal(lines[first + 1], '// Freesound: "Vinyl crackle.wav" by someone · CC BY 4.0 · https://freesound.org/s/999/')
  assert.equal(lines[first + 2], "samples({fs_vinyl_crackle_2: 'https://cdn.freesound.org/previews/0/999_1-hq.mp3'})")
  assert.ok(other.code.indexOf('samples({fs_vinyl_crackle_2') < other.code.indexOf('kick:'))

  const bare = addFreesound('setcpm(120/4)', sound)
  assert.equal(bare.code, `setcpm(120/4)\n\n${creditLine(sound)}\nsamples({fs_vinyl_crackle: '${PREVIEW}'})\n`)
  assert.throws(() => addFreesound(SONG, {...sound, preview: "https://evil.example/x.mp3'})"}))
})
