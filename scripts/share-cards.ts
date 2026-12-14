// SPDX-License-Identifier: AGPL-3.0-or-later
// Server functions that give /gist/… and /gh/… links the song's own preview
// tags and card (lib/shareCard.ts), built from the verified static export.
import assert from 'node:assert/strict'
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readMeta} from '../lib/shareCard.ts'
import {buildAtlas} from '../lib/server/shareAtlas.ts'

export async function prepareShareCards(root: string, out: string) {
  const dir = join(out, 'functions')
  const routes = ['gist', 'gh', 'p', 'r', 'github.com', 'gist.github.com', 'raw.githubusercontent.com', 'gist.githubusercontent.com']
  for (const sub of [...routes, 'share-card']) await mkdir(join(dir, sub), {recursive: true})
  for (const [file, dest] of [['lib/shareCard.ts', '_shareCard.ts'], ['lib/githubSource.ts', '_githubSource.ts'], ['lib/brand.ts', '_brand.ts']]) {
    await copyFile(join(root, file), join(dir, dest))
  }
  const shell = await readFile(join(out, 'open.html'), 'utf8')
  const listener = await readFile(join(out, 'share.html'), 'utf8')
  const {songs} = JSON.parse(await readFile(join(root, 'catalog.json'), 'utf8'))
  const library = Object.fromEntries(await Promise.all(songs.map(async (slug: string) =>
    [slug, readMeta(await readFile(join(out, 'songs', slug + '.js'), 'utf8'), slug)])))
  await writeFile(join(dir, '_shareData.ts'), `export const listener = ${JSON.stringify(listener)}\nexport const library = ${JSON.stringify(library)}\nexport const shell = ${JSON.stringify(shell)}\nexport const packed = ${JSON.stringify(await buildAtlas())}\n`)
  await writeFile(join(dir, '_share.ts'), [
    "import {shareHandlers, unpackAtlas, type Atlas} from './_shareCard.ts'",
    "import {sharedGitHubSource} from './_githubSource.ts'",
    "import {pairFor} from './_brand.ts'",
    "import {shell, listener, library, packed} from './_shareData.ts'",
    'let atlas: Promise<Atlas> | undefined',
    'export const {page, card} = shareHandlers({shell, listener, library, parse: sharedGitHubSource, pairFor: seed => pairFor(seed), atlas: () => (atlas ??= unpackAtlas(packed as never))})',
  ].join('\n') + '\n')
  // Spacefast routes by file name.
  for (const sub of routes) await writeFile(join(dir, sub, '[...rest].ts'), "import {page} from '../_share.ts'\nexport const GET = page\nexport const HEAD = page\n")
  await writeFile(join(dir, 'share-card', '[...rest].ts'), "import {card} from '../_share.ts'\nexport const GET = card\nexport const HEAD = card\n")

  // Redirects run before functions, so the static rewrites for these paths must go.
  const redirects = await readFile(join(out, '_redirects'), 'utf8')
  const served = (line: string) => routes.some(r => line.startsWith(`/${r}/* `))
  for (const r of routes) assert.ok(redirects.split('\n').some(line => line.startsWith(`/${r}/* `)), `Expected a /${r}/* rewrite in _redirects`)
  const kept = redirects.split('\n').filter(line => !served(line))
  await writeFile(join(out, '_redirects'), kept.join('\n'))

  // Exercise the published modules without the network.
  const {page} = await import(pathToFileURL(resolve(dir, '_share.ts')).href)
  const home = await page(new Request('https://128.computer/gist/not-a-gist'))
  assert.equal(await home.text(), shell)
  const draft = await page(new Request('https://128.computer/p/snapshot'))
  assert.equal(await draft.text(), listener)
  const libraryPage = await page(new Request('https://128.computer/p/' + songs[0]))
  assert.ok((await libraryPage.text()).includes('/og/' + songs[0] + '.png'))
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'self' https:\/\/128\.computer/)
}
