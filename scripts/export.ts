// SPDX-License-Identifier: AGPL-3.0-or-later
// Stage one public repository's tree from the files scripts/source.ts selects,
// and write the Copybara config that pushes exactly that folder.
// Usage: node scripts/export.ts <studio|library|skills> <work dir>
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cp, lstat, mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises'
import {dirname, join, relative, resolve} from 'node:path'

const targets = {studio: '128-Computer/studio', library: '128-Computer/library', skills: '128-Computer/skills'} as const
const target = process.argv[2] as keyof typeof targets
const work = resolve(process.argv[3] ?? '')
assert.ok(target in targets && process.argv[3], 'Usage: node scripts/export.ts <studio|library|skills> <work dir>')

const git = (...args: string[]) => execFileSync('git', args, {encoding: 'utf8'}).trim()
const revision = git('rev-parse', 'HEAD')
await rm(work, {recursive: true, force: true})
await mkdir(work, {recursive: true})
execFileSync(process.execPath, ['scripts/source.ts', join(work, 'public.tar.gz')], {stdio: 'inherit'})
execFileSync('tar', ['-xzf', join(work, 'public.tar.gz'), '-C', work])
const publicTree = join(work, '128-computer')

async function files(root: string, dir = root): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await files(root, path))
    else {
      assert.ok(entry.isFile(), 'Unexpected link or special file: ' + relative(root, path))
      out.push(relative(root, path))
    }
  }
  return out.sort()
}

const inLibrary = (path: string) =>
  path === 'lib/scene.ts' ||
  /^songs\/[\w-]+\.(js|notes\.md)$/.test(path) && !path.startsWith('songs/_')
  || /^plugins\/[\w-]+\//.test(path)
  || /^packs\/[\w-]+\//.test(path)
const inSkills = (path: string) => path === 'public/AGENTS.md' || /^public\/skills\/strudel-[\w-]+\//.test(path)
const destination = (path: string) => target === 'skills' ? path.replace(/^public\//, '') : path

const tree = join(work, 'tree')
const selected = await files(publicTree)
// Each public repository keeps its own hand-written .github; exports never touch it.
const chosen = (target === 'studio' ? selected : selected.filter(target === 'library' ? inLibrary : inSkills)).filter(path => !path.startsWith('.github/'))
assert.ok(chosen.length, 'Nothing selected for ' + target)
for (const path of chosen) {
  await mkdir(dirname(join(tree, destination(path))), {recursive: true})
  await cp(join(publicTree, path), join(tree, destination(path)))
}
if (target !== 'studio') await cp('export/' + target, tree, {recursive: true})

if (target === 'skills') {
  assert.deepEqual(await readFile(join(tree, 'AGENTS.md')), await readFile(join(publicTree, 'public/AGENTS.md')),
    'Skills instructions must match the studio folder guide')
}

const shipped = await files(tree)
const overlay = target === 'studio' ? [] : await files(resolve('export/' + target))
const allowed = new Set([...chosen.map(destination), ...overlay])
for (const path of shipped) assert.ok(allowed.has(path), 'Not on the allowlist: ' + path)
for (const path of shipped) assert.ok((await lstat(join(tree, path))).size <= 50 * 1024 * 1024, 'Over 50 MiB: ' + path)

await writeFile(join(work, 'copy.bara.sky'), `core.workflow(
    name = "export",
    origin = folder.origin(),
    destination_files = glob(["**"], exclude = [".github/**"]),
    destination = git.destination(
        url = "https://github.com/${targets[target]}.git",
        push = "main",
    ),
    authoring = authoring.overwrite("128 Computer <bot@128.computer>"),
    mode = "SQUASH",
)
`)
await writeFile(join(work, 'message.txt'), 'Update from 128.computer\n\nGitOrigin-RevId: ' + revision + '\n')
console.log(shipped.length + ' files staged for ' + targets[target] + ' in ' + tree)
