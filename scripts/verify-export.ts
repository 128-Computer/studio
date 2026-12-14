// SPDX-License-Identifier: AGPL-3.0-or-later
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readdir, readFile} from 'node:fs/promises'
import {join, relative, posix} from 'node:path'
import catalog from '../catalog.json' with {type: 'json'}
import {publicSamples} from '../lib/server/packFiles.ts'

const out = process.env.NEXT_DIST_DIR || 'out'
const read = (path: string) => readFile(join(out, path), 'utf8')
const json = async (path: string) => JSON.parse(await read(path))
const exact = (actual: string[], expected: string[]) => assert.deepEqual([...actual].sort(), [...expected].sort())
const entries = await readdir(out, {recursive: true, withFileTypes: true})
const files = new Set<string>()
for (const entry of entries) {
  const path = relative(out, join(entry.parentPath, entry.name)).replaceAll('\\', '/')
  assert.ok(!entry.isSymbolicLink(), 'Link in export: ' + path)
  assert.ok(!/^api(\/|$)/.test(path), 'Development route: ' + path)
  if (entry.isFile()) {
    files.add(path)
    if (/\.(js|html|txt|css|json|md)$/.test(path)) {
      const content = await read(path)
      assert.ok(!content.includes(process.cwd()) && !/file:\/\/\/(?:Users|home|private|[a-z]:|var|tmp|opt|root|build)\//i.test(content),
        'Local build path in ' + path)
    }
  }
}
for (const asset of ['stage-scenes.webp', 'studio-tour.mp4', 'studio-tour.vtt', 'studio-tour.jpg', 'producer.txt']) {
  assert.ok(files.has(asset), 'Missing public asset ' + asset)
}
assert.ok((await read('producer.txt')).includes('native audio'))
for (const path of ['SKILL.md', 'producer.txt', 'skills/strudel-producer/SKILL.md']) {
  const guide = await read(path)
  assert.ok(guide.includes('#setup') && guide.includes('create_song'), 'Missing local or remote handoff in ' + path)
}
assert.equal(await read('AGENTS.md'), await readFile('public/AGENTS.md', 'utf8'))
const skills = await json('skills/manifest.json')
assert.ok(!files.has('skills/github-status.py') && !Object.hasOwn(skills.sha256, 'skills/github-status.py'))
// Check the actual static document as seen by an agent with no browser runtime.
const homepage = (await read('index.html')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
assert.match(homepage, /<link[^>]+type="text\/markdown"[^>]+href="[^"]*\/SKILL\.md"/)
assert.match(homepage, /<a[^>]+href="\/SKILL\.md"[^>]*>128\.computer\/SKILL\.md<\/a>/)
assert.ok((await read('SKILL.md')).slice(0, 700).includes('ask one musical question'))
for (const path of ['guide/agent.html', 'AGENTS.md', 'llms.txt', 'skills/README.md']) {
  assert.ok((await read(path)).includes('create_song'), 'Missing new song workflow in ' + path)
  assert.ok((await read(path)).includes('https://128.computer/mcp'), 'Missing remote connector in ' + path)
}
for (const path of ['about.html', 'guide.html', 'guide/agent.html', 'guide/for-agents.html',
  'AGENTS.md', 'robots.txt', 'llms.txt', 'llms-full.txt', ...catalog.songs.map(slug => 's/' + slug + '/llms.txt')]) {
  assert.ok((await read(path)).includes('/SKILL.md'), 'Missing agent entry point in ' + path)
}
assert.ok(skills.sha256['AGENTS.md'], 'Offline download must include the folder instructions')
for (const path of Object.keys(skills.sha256).filter(p => p.endsWith('.md'))) {
  for (const [, href] of (await read(path)).matchAll(/\]\(([^)#\s]+)/g)) {
    if (/^https?:/.test(href)) continue
    const target = posix.join(posix.dirname(path), href)
    assert.ok(Object.hasOwn(skills.sha256, target), 'Missing offline link from ' + path + ' to ' + href)
  }
}
for (const [page, anchor] of [['agent','custom-prompt'],['for-agents','agent-mcp'],['agent','remote-mcp'],['github','github-mcp'],['for-agents','agent-share'],['songs','share']]) {
  assert.ok((await read('guide/'+page+'.html')).includes('id="'+anchor+'"'), 'Broken agent guide destination '+anchor)
}
for (const path of ['guide/agent.html','guide.html','llms.txt']) {
  assert.ok((await read(path)).includes('/guide/github#github-mcp'),'Missing GitHub MCP guide link in '+path)
}
// Both guides should ship the same screenshots, including offline enlargement links.
const guidePages = ['guide.html', ...['studio', 'agent', 'songs', 'github', 'more', 'for-agents'].map(p => `guide/${p}.html`)]
const guideShots = (await Promise.all(guidePages.map(read))).flatMap(html => [...html.matchAll(/href="\/(guide\/[\w-]+\.png)"/g)].map(m => m[1]))
const offlineShots = [...(await read('skills/README.md')).matchAll(/!\[[^\]]+\]\(\.\.\/(guide\/[\w-]+\.png)\)/g)].map(m => m[1])
exact(guideShots, offlineShots)
exact(offlineShots, Object.keys(skills.sha256).filter(path => path.startsWith('guide/')))
for (const shot of guideShots) {
  assert.ok(files.has(shot.replace(/\.png$/, '.webp')), 'Missing WebP for ' + shot)
}
assert.equal(await read('producer.txt'), await read('SKILL.md'))
for (const [path, digest] of Object.entries(skills.sha256)) {
  assert.ok(files.has(path), 'Missing production resource ' + path)
  assert.equal(createHash('sha256').update(await readFile(join(out, path))).digest('hex'), digest,
    'Stale library asset ' + path + '. Run python3 scripts/package-skills.py before building.')
}
for (const name of ['producer', 'listen', 'reference', 'samples', 'arrangement', 'mix', 'mastering']) {
  const path = 'skills/strudel-' + name + '/SKILL.md'
  assert.ok(skills.sha256[path] && (await read('SKILL.md')).includes(path))
  const skill = await read(path)
  assert.ok(skill.includes('name: strudel-' + name))
  assert.ok(skill.includes('https://128.computer/SKILL.md'), 'Missing setup link in ' + path)
  assert.ok((await read('guide/agent.html')).includes('href="/' + path + '"'), 'Missing guide link to ' + path)
}
// A remix loads the editor on two origins. Keep both cold starts small.
// Count the page entry, runtime and legacy fallback as well as both bundles.
for (const path of ['index.html', 'open.html', 's/demo.html', 'share.html']) {
  const html = await read(path)
  const scripts = [...html.matchAll(/<script[^>]* src="(\/_next\/static\/[^"]+)"/g)].map(m => m[1])
  assert.ok(scripts.length <= 6, path + ' startup scripts: ' + scripts.length)
  const startup = scripts.filter(src => src.includes('/chunks/start-'))
  assert.ok(startup.length > 0 && startup.length <= 2, 'Missing startup bundles on ' + path)
  for (const src of startup) assert.ok(files.has(src.slice(1)), 'Missing ' + src)
  if (path === 'open.html') assert.doesNotMatch(html, /<image\b[^>]*href="\/_next\/static\/media\//, 'Hidden library artwork in shared shell')
}

const songFiles = new Set(await readdir('songs'))
const withNotes = catalog.songs.filter(s => songFiles.has(s + '.notes.md'))
exact(await readdir(join(out, 'songs')), [...catalog.songs.map(s => s + '.js'), ...withNotes.map(s => s + '.notes.md')])
exact((await json('library.json')).filter(s => s.hasLinerNotes).map(s => s.slug), withNotes)
for (const slug of withNotes) {
  const file = 'songs/' + slug + '.notes.md'
  assert.equal(await read(file), await readFile(file, 'utf8'))
}
exact((await json('library.json')).map(s => s.slug), catalog.songs)
exact((await json('plugins.json')).map(p => p.id), catalog.plugins)
const sounds = await json('sounds.json')
exact(sounds.packs.map(p => p.id), catalog.packs)
const guide = await read('sounds.txt')
assert.ok(guide.startsWith('# 128.computer sounds\n'), 'sounds.txt was overwritten by the /sounds flight data')
const gm = sounds.builtins.find(b => b.id === 'gm').instruments
assert.ok(gm.length >= 125 && gm.every(row => row.presets.length && guide.includes(row.call)))
assert.ok(sounds.packs.every(p => guide.includes(p.uses)))
const reference = await json('strudel-reference.json')
assert.ok(reference.methods.lpf.aliases.includes('cutoff') && reference.methods.lpf.params.length)
assert.ok(reference.methods.midi.liveOnly && reference.methods.initHydra.example)
assert.ok((await read('llms.txt')).includes('/strudel-reference.json'))
assert.ok((await read('llms-full.txt')).includes('oneTwentyEight.ready()'))
const sitemap = await read('sitemap.xml')
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]))
assert.equal(new Set(urls.map(u => u.pathname)).size, urls.length)
for (const u of urls) {
  assert.ok(!/^\/(poster|embed|stage|admin|render)(\/|$)/.test(u.pathname), 'Utility in sitemap ' + u)
  const html = await read(u.pathname === '/' ? 'index.html' : u.pathname.slice(1) + '.html')
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
  assert.ok(canonical && new URL(canonical).href === u.href, 'Canonical mismatch ' + u)
  assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/i)
}
for (const slug of catalog.songs) {
  assert.ok(urls.some(u => u.pathname === '/s/' + slug))
  assert.match(await read('poster/' + slug + '.html'), /<meta name="robots" content="noindex/)
  const page = await read('s/' + slug + '.html')
  const article = page.match(/<article aria-label="Liner notes for [^"]*">([\s\S]*?)<\/article>/)?.[1]
  assert.equal(!!article, withNotes.includes(slug), 'Embedded notes for ' + slug)
  if (article) assert.match(article, /<p>.+<\/p>/)
}
for (const [section, ids] of [['plugins', catalog.plugins], ['sounds', catalog.packs]] as const) {
  const index = await read(section + '.html')
  assert.ok(sitemap.includes('/' + section + '</loc>'))
  exact([...files].filter(file => file.startsWith(section + '/') && file.endsWith('.html')), ids.map(id => section + '/' + id + '.html'))
  for (const id of ids) {
    const route = '/' + section + '/' + id
    assert.ok(index.includes('href="' + route + '"'), 'Missing catalog link ' + route)
    assert.ok(sitemap.includes(route + '</loc>'), 'Missing sitemap entry ' + route)
    assert.ok((await read(route.slice(1) + '.html')).includes('rel="canonical"'), 'Missing canonical ' + route)
  }
}
exact(await readdir(join(out, 'packs')), catalog.packs)
exact(await readdir(join(out, 'oembed')), catalog.songs.map(s => s + '.json'))
exact([...files].filter(p => /^embed\/[^/]+\.html$/.test(p)), catalog.songs.map(s => 'embed/' + s + '.html'))
const allowed = new Set<string>()
for (const id of catalog.packs) {
  const prefix = 'packs/' + id + '/'
  const manifest = await json(prefix + 'manifest.json')
  assert.equal(manifest.private, false)
  const samples = await publicSamples(id)
  const paths = [...files].filter(p => p.startsWith(prefix)).map(p => p.slice(prefix.length))
  exact(paths, ['manifest.json', 'strudel.json', ...(process.env.NEXT_PUBLIC_PACK_CDN ? [] : samples)])
  for (const name of samples) allowed.add(prefix + name)
}
for (const path of files) if (/\.(wav|mp3|flac|ogg|webm|aiff?|m4a)$/i.test(path)) assert.ok(allowed.has(path), 'Unexpected media ' + path)
assert.equal(await read('_headers'), await readFile('public/_headers', 'utf8'))
assert.equal(await read('_redirects'), await readFile('public/_redirects', 'utf8'))
assert.equal(await read('provider-icons-license.txt'), await readFile('public/provider-icons-license.txt', 'utf8'))
const covers = await json('covers.json')
exact(covers.styles.map(s => s.id), (await readdir('covers', {withFileTypes: true})).filter(e => e.isDirectory() && /^[a-z0-9-]+$/.test(e.name)).map(e => e.name))
assert.ok(covers.styles.some(s => s.id === covers.default))
exact([...files].filter(f => /^s\/[^/]+\/llms\.txt$/.test(f)), catalog.songs.map(s => 's/' + s + '/llms.txt'))
exact(await readdir(join(out, 'og')), catalog.songs.map(slug => slug + '.png'))
// Rich previews need a useful caption and image in the initial response, before JS.
// Keep studio and guide previews understandable before readers learn the language.
for (const route of ['index', 'about', 'community', 'sounds', 'plugins', 'guide', 'guide/studio', 'guide/songs', 'guide/agent']) {
  const head = (await read(route + '.html')).split('</head>')[0]
  for (const key of ['name="description"', 'property="og:title"', 'property="og:description"', 'name="twitter:title"', 'name="twitter:description"']) {
    const value = head.split('<meta ' + key + ' content="')[1]?.split('"')[0]
    assert.ok(value, 'Missing ' + key + ' on ' + route)
    assert.doesNotMatch(value, /\bstrudel\b/i, key + ' on ' + route)
  }
}
const homeHead = (await read('index.html')).split('</head>')[0]
const art = await readFile(join(out, 'opengraph-image.png'))
const version = createHash('sha256').update(art).digest('hex').slice(0, 8)
assert.deepEqual([art.readUInt32BE(16), art.readUInt32BE(20)], [1200, 630])
for (const key of ['property="og:', 'name="twitter:']) {
  const values = (name: string) => homeHead.split('<meta ' + key + name + '" content="').slice(1).map(s => s.split('"')[0])
  assert.deepEqual(values('title'), ['Make songs with code and AI'])
  assert.equal(values('image').length, 1)
  const image = new URL(values('image')[0])
  assert.equal(image.pathname + image.search, '/opengraph-image.png?v=' + version)
  assert.deepEqual(values('image:alt'), [(await readFile('app/opengraph-image.alt.txt', 'utf8')).trim()])
}
assert.ok(files.has('apple-icon.png') && homeHead.includes('rel="apple-touch-icon"'))
const previews = new Set<string>()
const index = await read('llms.txt')
for (const slug of catalog.songs) {
  const path = 's/' + slug + '/llms.txt'
  assert.ok(index.includes('/' + path))
  if (withNotes.includes(slug)) assert.ok((await read(path)).includes('/songs/' + slug + '.notes.md'))
  const html = await read('s/' + slug + '.html')
  assert.ok(html.includes('/' + path))
  const data = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)
  assert.ok(data, slug)
  const composition = JSON.parse(data[1])
  assert.equal(composition['@type'], 'MusicComposition')
  const image = new URL('/og/' + slug + '.png', composition.url)
  assert.equal(composition.image, image.href)
  for (const route of ['s', 'poster', 'embed']) {
    const page = route === 's' ? html : await read(route + '/' + slug + '.html')
    for (const tag of ['property="og:image"', 'name="twitter:image"']) {
      const urls = page.split('<meta ' + tag + ' content="').slice(1).map(s => s.split('"')[0])
      assert.deepEqual(urls, [image.href], route + '/' + slug + ' ' + tag)
    }
  }
  const png = await readFile(join(out, image.pathname))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630])
  assert.ok(png.length < 5_000_000)
  const digest = createHash('sha256').update(png).digest('hex')
  assert.ok(!previews.has(digest), 'Duplicate song preview for ' + slug)
  previews.add(digest)
  assert.equal(composition.encoding['@type'], 'MediaObject')
  assert.equal(composition.encoding.contentUrl, new URL('/songs/' + slug + '.js', composition.url).href)
  assert.match(composition.encoding.duration, /^PT\d+M\d+S$/)
  assert.ok(Array.isArray(composition.composer))
  for (const credit of composition.composer) {
    assert.ok(['Person', 'Organization'].includes(credit['@type']))
    assert.notEqual(credit.name, 'You')
  }
  assert.ok(composition.isAccessibleForFree)
  assert.ok(composition.keywords.includes('Strudel'))
  assert.ok((await read(path)).includes((await read('songs/' + slug + '.js')).trimEnd()))
  assert.ok(index.includes('/songs/' + slug + '.js'))
  assert.ok((await read('s/' + slug + '.html')).includes('/oembed/' + slug + '.json'))
  const embed = await json('oembed/' + slug + '.json')
  assert.equal(embed.type, 'rich')
  assert.equal(embed.thumbnail_url, image.href)
  assert.deepEqual([embed.thumbnail_width, embed.thumbnail_height], [1200, 630])
  assert.ok(embed.html.includes('/embed/' + slug + '"'))
  assert.equal(await read('songs/' + slug + '.js'), await readFile('songs/' + slug + '.js', 'utf8'))
}
assert.ok((await read('llms-full.txt')).includes('window.oneTwentyEight.help()'))
assert.doesNotMatch(await read('_headers'), /^\s*Strict-Transport-Security\s*:/im, 'Spacefast manages Strict-Transport-Security at the platform edge')
console.log('Verified static routes, agent docs, song sources, packs and artwork indexes')
