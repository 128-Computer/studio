// SPDX-License-Identifier: AGPL-3.0-or-later
// Build only the public tree for Spacefast. Keep local drafts and development routes out
// of the deployment even if the main checkout changes during the build.
import assert from 'node:assert/strict'
import {prepareMcp} from './mcp.ts'
import {prepareShareCards} from './share-cards.ts'
import {execFileSync} from 'node:child_process'
import {cp, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, symlink, utimes} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {validateSupportUrl} from '../lib/support.ts'
import catalog from '../catalog.json' with {type: 'json'}

const env: NodeJS.ProcessEnv = {NEXT_PUBLIC_PACK_CDN: 'https://128-computer.github.io/library/packs/', ...process.env, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_BUNDLED_SOURCE: '1'}
delete env.NEXT_DIST_DIR
delete env.STUDIO_PACKS_DIR
validateSupportUrl(env.NEXT_PUBLIC_DONATE_URL, {production: true})
for (const key of ['NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_SOURCE_URL', 'NEXT_PUBLIC_GUEST_ORIGIN']) {
  if (!env[key]) continue
  const u = new URL(env[key])
  assert.ok(u.protocol === 'https:' && !u.username && !u.password, 'Expected a public HTTPS URL for ' + key)
  if (key === 'NEXT_PUBLIC_SITE_URL') assert.equal(u.href, u.origin + '/', 'Set the canonical origin without a path, query or fragment')
  if (key === 'NEXT_PUBLIC_GUEST_ORIGIN') assert.equal(u.origin, env[key]!.replace(/\/+$/, ''), 'Set NEXT_PUBLIC_GUEST_ORIGIN to an origin without a path, query or fragment')
}
if (env.NEXT_PUBLIC_SITE_URL) {
  const siteOrigin = new URL(env.NEXT_PUBLIC_SITE_URL).origin
  if (siteOrigin !== 'https://128.computer' && siteOrigin !== 'https://www.128.computer') {
    assert.ok(env.NEXT_PUBLIC_GUEST_ORIGIN, 'Set NEXT_PUBLIC_GUEST_ORIGIN to a separate HTTPS origin when deploying to a custom NEXT_PUBLIC_SITE_URL')
    assert.notEqual(new URL(env.NEXT_PUBLIC_GUEST_ORIGIN).origin, siteOrigin, 'NEXT_PUBLIC_GUEST_ORIGIN must differ from NEXT_PUBLIC_SITE_URL')
  }
}
const run = (cmd: string, args: string[], cwd = process.cwd()) =>
  execFileSync(cmd, args, {cwd, env, stdio: 'inherit'})

await mkdir('.release', {recursive: true})
const work = await mkdtemp(resolve('.release/build-'))
const source = join(work, 'source')
const root = join(work, '128-computer')
const out = join(root, 'out')
try {
  await mkdir(source)
  run(process.execPath, ['scripts/source.ts', '--release', source])
  for (const file of await readdir(source)) run('tar', ['-xzf', join(source, file), '-C', work])
  // Archives give every file one timestamp. Date each song by its last commit so
  // newest-first ordering, the recent filter and the sitemap stay meaningful.
  const git = (...args: string[]) => execFileSync('git', args, {encoding: 'utf8'}).trim()
  assert.equal(git('rev-parse', '--is-shallow-repository'), 'false', 'Song dates need full history. Fetch with fetch-depth: 0.')
  for (const slug of catalog.songs) {
    const at = Number(git('log', '-1', '--format=%ct', '--', 'songs/' + slug + '.js'))
    assert.ok(at > 0, 'No commit found for songs/' + slug + '.js')
    await utimes(join(root, 'songs', slug + '.js'), at, at)
  }
  // Reuse the checkout's frozen installation for this short-lived build.
  await symlink(resolve('node_modules'), join(root, 'node_modules'), 'dir')
  run('pnpm', ['run', 'gate'], root)
  await rm(join(source, 'pack-audio.build.tar.gz'))
  await rename(source, join(out, 'source'))
  await prepareMcp(root, out)
  await prepareShareCards(root, out)
  // The Freesound proxy always ships (it answers 503 until its key is set).
  // The GitHub token and account functions ship only once the GitHub App is configured.
  await cp(join(root, 'functions/api/freesound'), join(out, 'functions/api/freesound'), {recursive: true})
  if (env.NEXT_PUBLIC_GITHUB_APP_SLUG && env.NEXT_PUBLIC_GITHUB_CLIENT_ID) {
    for (const dir of ['github', 'account']) await cp(join(root, 'functions/api', dir), join(out, 'functions/api', dir), {recursive: true})
  }
  const about = await readFile(join(out, 'about.html'), 'utf8')
  if (env.NEXT_PUBLIC_DONATE_URL) {
    assert.ok(about.includes('href="' + env.NEXT_PUBLIC_DONATE_URL + '"'), 'Support link missing from the static About page')
  }
  for (const name of await readdir(join(out, 'source'))) assert.ok(about.includes('/source/' + name))
  const files = await readdir(out, {recursive: true, withFileTypes: true})
  let count = 0, largest = 0
  for (const file of files) {
    if (file.isDirectory()) continue
    const path = join(file.parentPath, file.name)
    assert.ok(file.isFile(), 'Unexpected link or special file: ' + path)
    const {size} = await stat(path)
    assert.ok(size <= 1024 ** 3, 'File exceeds the Spacefast limit of 1 GiB: ' + path)
    largest = Math.max(largest, size)
    count++
  }
  assert.ok(count <= 100000, 'More than 100,000 files in one Spacefast version')
  console.log(count + ' files checked. Largest asset ' + (largest / 1048576).toFixed(2) + ' MiB.')
  // Replace only generated output. Nothing publishes the temporary tree.
  await rm('.release/site', {recursive: true, force: true})
  await rename(out, '.release/site')
} finally {
  await rm(work, {recursive: true, force: true})
}
console.log('Release prepared in .release/site. Publish it with pnpm release:publish.')
