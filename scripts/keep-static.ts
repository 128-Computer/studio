// SPDX-License-Identifier: AGPL-3.0-or-later
// Keeps the script and style files of the last few releases online. A page
// cached before a deploy, or a tab left open across one, still asks for its own
// hashed files; without them it never starts.
//   node scripts/keep-static.ts <release site> <history folder>
import {cp, mkdir, readdir, rm, stat} from 'node:fs/promises'
import {join, relative} from 'node:path'

const KEEP = 5
const [site, history] = process.argv.slice(2)
if (!site || !history) throw new Error('Usage: node scripts/keep-static.ts <release site> <history folder>')
const current = join(site, '_next', 'static')

async function files(dir: string): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(dir, {withFileTypes: true, recursive: true})) {
    if (entry.isFile()) out.push(relative(dir, join(entry.parentPath, entry.name)))
  }
  return out
}

await mkdir(history, {recursive: true})
const builds = (await readdir(history)).sort()
const fresh = new Set(await files(current))
let added = 0
for (const build of builds.slice(-KEEP)) {
  for (const file of await files(join(history, build))) {
    if (fresh.has(file)) continue
    const to = join(current, file)
    if (await stat(to).then(() => true, () => false)) continue
    await mkdir(join(to, '..'), {recursive: true})
    await cp(join(history, build, file), to)
    added++
  }
}
// Record this release before the older files were merged in.
const name = String(Date.now())
await mkdir(join(history, name), {recursive: true})
for (const file of fresh) await cp(join(current, file), join(history, name, file), {recursive: true})
for (const old of [...builds, name].sort().slice(0, -KEEP)) await rm(join(history, old), {recursive: true, force: true})
console.log(`Kept ${added} files from ${Math.min(builds.length, KEEP)} earlier releases`)
