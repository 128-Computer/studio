// SPDX-License-Identifier: GPL-3.0-or-later
// Create an archive from reviewed, tracked files. Never traverse a working
// directory looking for extra media or include private Git history.
import {execFileSync} from 'node:child_process'
import {closeSync, openSync} from 'node:fs'
import {assets} from './catalog.ts'
import {join} from 'node:path'

const git = (...args: string[]) => execFileSync('git', args, {encoding: 'utf8'})
const release = process.argv[2] === '--release'
const revision = git('rev-parse', 'HEAD').trim()
if (!release && git('status', '--porcelain', '--untracked-files=no').trim()) throw new Error('Commit tracked edits before archiving.')
const selected = new Set([
  '.github/workflows/ci.yml', '.github/dependabot.yml', '.gitignore', 'AGENTS.md', 'CLAUDE.md', 'LICENSE', 'LICENSES/AGPL-3.0.txt', 'README.md', 'CONTRIBUTING.md', 'SOURCES.md',
  'docs/ARCHITECTURE.md', 'docs/EXTENSIONS.md', 'docs/screenshot.jpg', 'songs/README.md', 'songs/_example-web-audio.js',
  'catalog.json', 'next.config.mjs', 'package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'tsconfig.core.json',
  'lib/agent-guide.md', 'lib/solar.json',
  'public/stage-scenes.webp', 'public/studio-tour.jpg', 'public/studio-tour.mp4', 'public/studio-tour.vtt', 'public/producer.txt', 'public/_headers', 'public/_redirects', 'public/provider-icons-license.txt', 'app/icon.svg', 'app/apple-icon.png', 'app/opengraph-image.png', 'app/opengraph-image.alt.txt',
  'scripts/package-skills.py', 'public/skills/manifest.json',
  'public/AGENTS.md', 'public/SKILL.md', 'public/128-skills.zip', 'public/skills/README.md', 'public/skills/first-light.js',
  ...['visual', 'code', 'mix', 'mastering', 'plugins', 'sounds', 'setup', 'folder', 'agent', 'bring', 'share', 'stage', 'phone', 'connector', 'create', 'approval', 'paired'].flatMap(name => ['png', 'webp'].map(ext => 'public/guide/' + name + '.' + ext)),
  ...['visual', 'code', 'mix', 'mastering', 'setup', 'bring', 'connector', 'create', 'approval', 'paired'].map(name => 'public/guide/' + name + '.800w.webp'), 'scripts/images.ts',
  ...['producer', 'reference', 'samples', 'arrangement', 'mix', 'mastering', 'listen'].flatMap(name =>
    ['SKILL.md', 'agents/openai.yaml'].map(path => 'public/skills/strudel-' + name + '/' + path)),
  'public/skills/github-extension/manifest.json',
  'public/skills/github-extension/status.html', 'public/skills/github-extension/status.js',
  'public/skills/strudel-producer/references/memory.md', 'public/skills/strudel-reference/references/studies.md',
  'public/skills/strudel-listen/scripts/hear.py', 'public/skills/strudel-mix/scripts/study.py',
  'public/skills/strudel-arrangement/scripts/score.cjs',
  ...assets,
])
const tree = new Map<string, string>()
for (const line of git('ls-tree', '-r', '-z', revision).split('\0').filter(Boolean)) {
  const [meta, file] = line.split('\t')
  tree.set(file, meta.split(' ')[0])
  if (/^(app|components|lib)\/[^.].*\.(tsx?|css)$/.test(file)
    || /^covers\/[\w-]+\/cover\.(json|jsx)$/.test(file)
    || /^scripts\/(aliases\.ts|mcp\.ts|share-cards\.ts|keep-static\.ts|release\.ts|export\.ts|check-live\.ts|verify-export\.ts|catalog\.ts|source\.ts|d1-sqlite\.ts|import-pr\.ts|scene\.mjs|check-plugins\.mjs|render\.mjs|smoke(?:-devices|-discovery|-github|-server|-studio|-upstream)?\.mjs|strudel-url\.mjs)$/.test(file)
    || /^functions\/[\w/.[\]-]+\.ts$/.test(file)
    || /^tests\/[\w-]+\.test\.ts$/.test(file)) selected.add(file)
}
for (const file of selected) {
  if (!['100644', '100755'].includes(tree.get(file) ?? '')) throw new Error('Missing, linked or untracked file: ' + file)
}
function archive(output: string, files: string[]) {
  if (!files.length) throw new Error('Refusing to archive an empty selection')
  const fd = openSync(output, 'wx')
  try {
    execFileSync('git', ['--literal-pathspecs', 'archive', '--format=tar.gz', '--prefix=128-computer/', revision + '^{tree}', '--', ...files], {stdio: ['ignore', fd, 'inherit']})
  } finally { closeSync(fd) }
}

if (release) {
  // Other agents may have drafts and draft credits. Always use the committed
  // credits, and refuse changes to inputs used to select or build the release.
  const paths = [...selected].filter(path => path !== 'SOURCES.md')
  if (git('--literal-pathspecs', 'diff', '--name-only', revision, '--', ...paths).trim())
    throw new Error('Commit the pending public build inputs before preparing a release.')
  const dir = process.argv[3]
  const room = (path: string) => path.startsWith('packs/room-takes/')
  const packAudio = (path: string) => /^packs\/[\w-]+\/.+\.(wav|flac|mp3|ogg|aiff?|m4a)$/i.test(path)
  archive(join(dir, '128-computer.tar.gz'), [...selected].filter(path => !room(path) && !packAudio(path)))
  archive(join(dir, 'room-takes.tar.gz'), [...selected].filter(room))
  // Used to build the release, not served: every pack is in the public repository and under /packs/.
  archive(join(dir, 'pack-audio.build.tar.gz'), [...selected].filter(path => !room(path) && packAudio(path)))
  console.log('Archived public files from ' + revision)
} else if (process.argv[2]) archive(process.argv[2], [...selected])
console.log(selected.size + ' public files checked')
