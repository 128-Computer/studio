// SPDX-License-Identifier: AGPL-3.0-or-later
// Bring open pull requests from the public studio, skills and library repositories into
// this repository as pull requests, with paths mapped back and the author kept.
// The patch is only applied, never run. Usage:
//   node scripts/import-pr.ts scan                 import every open PR not yet imported
//   node scripts/import-pr.ts import <repo> <n>    import one PR
//   node scripts/import-pr.ts close <monorepo PR>  close the public PR after a merge
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {checkChanged} from './check-plugins.mjs'

export const sources = {studio: '128-Computer/studio', skills: '128-Computer/skills', library: '128-Computer/library'} as const
export type Source = keyof typeof sources
const home = process.env.GITHUB_REPOSITORY || '128-Computer/monorepo'
const LABEL = 'imported'
const APPROVE_LABEL = 'import-ok'
const MARK = /(?:^|\n)Imports: (128-Computer\/(?:studio|skills|library))#(\d+)\s*$/
const TEAM = new Set(['OWNER', 'MEMBER', 'COLLABORATOR'])

const skillsOverlay = new Set(['LICENSE', 'README.md'])

export function parseImportedRef(body: string): {repo: string, number: number} | null {
  const m = String(body ?? '').match(MARK)
  return m ? {repo: m[1], number: Number(m[2])} : null
}

export function mapPath(source: Source, path: string): string | null {
  if (!path || path.includes('..') || path.includes('\0') || path.includes('\\') || path.startsWith('/') || path.startsWith('.github/')) return null
  if (source === 'studio') return path
  if (source === 'library') {
    if (path === 'lib/scene.ts') return path
    if (path === 'README.md' || path === 'CONTRIBUTING.md' || /^LICENSES\/[\w.-]+$/.test(path)) return 'export/library/' + path
    if (/^songs\/[\w-]+\.(js|notes\.md)$/.test(path) && !path.startsWith('songs/_')) return path
    if (/^(plugins|packs)\/[\w-]+\/[\w./-]+$/.test(path)) return path
    return null
  }
  if (skillsOverlay.has(path)) return 'export/skills/' + path
  if (path === 'AGENTS.md' || /^skills\/strudel-[\w-]+\//.test(path)) return 'public/' + path
  return null
}

export function validTargetPath(source: Source, target: string): boolean {
  if (!target || target.includes('..') || target.includes('\0') || target.includes('\\') || target.startsWith('/') || target.startsWith('.github/')) return false
  if (source === 'studio') return true
  if (source === 'library') {
    return target === 'lib/scene.ts'
      || target === 'export/library/README.md'
      || target === 'export/library/CONTRIBUTING.md'
      || /^export\/library\/LICENSES\/[\w.-]+$/.test(target)
      || (/^songs\/[\w-]+\.(js|notes\.md)$/.test(target) && !target.startsWith('songs/_'))
      || /^(plugins|packs)\/[\w-]+\/[\w./-]+$/.test(target)
  }
  return target === 'export/skills/LICENSE'
    || target === 'export/skills/README.md'
    || target === 'public/AGENTS.md'
    || /^public\/skills\/strudel-[\w-]+\//.test(target)
}

export function canAutoImport(source: Source, pr: {author_association?: string, labels?: {name: string}[]}, targets: string[]): boolean {
  if (TEAM.has(pr.author_association ?? '')) return true
  if (pr.labels?.some(l => l.name === APPROVE_LABEL)) return true
  if (source === 'skills') return targets.every(t => validTargetPath('skills', t))
  if (source === 'library') return targets.length > 0 && targets.every(t => t.endsWith('.md') || t.startsWith('export/library/'))
  return false
}

export function remapPatch(source: Source, patch: string): {patch: string, refused: string[], targets: string[]} {
  const refused: string[] = []
  const targets: string[] = []
  const map = (p: string) => {
    const to = mapPath(source, p)
    if (to == null) refused.push(p)
    else targets.push(to)
    return to ?? p
  }
  const out = patch.split('\n').map(line => {
    if (line.startsWith('diff --git ')) {
      if (line.includes('"')) { refused.push('quoted-path'); return line }
      const m = line.match(/^diff --git a\/(.+) b\/(.+)$/)
      if (!m) { refused.push('malformed-diff-header'); return line }
      return `diff --git a/${map(m[1])} b/${map(m[2])}`
    }
    if (/^(---|\+\+\+) "/.test(line)) { refused.push('quoted-path'); return line }
    let m = line.match(/^(---|\+\+\+) ([ab])\/(.+)$/)
    if (m) return `${m[1]} ${m[2]}/${map(m[3])}`
    m = line.match(/^(rename from|rename to) (.+)$/)
    if (m) {
      if (m[2].startsWith('"')) { refused.push('quoted-path'); return line }
      return `${m[1]} ${map(m[2])}`
    }
    m = line.match(/^(copy from|copy to) (.+)$/)
    if (m) { refused.push(m[2]); return line }
    if (/^(old|new) (file )?mode (120000|160000)\b/.test(line)) { refused.push('special-file-mode'); return line }
    return line
  }).join('\n')
  return {patch: out, refused: [...new Set(refused)], targets: [...new Set(targets)]}
}

// A plugin added in a library pull request is listed when the import merges.
export function addedPlugins(patch: string): string[] {
  const ids = [...patch.matchAll(/^\+\+\+ b\/plugins\/([a-z0-9][a-z0-9-]*)\/plugin\.json$/gm)].map(m => m[1])
  return [...new Set(ids)]
}
export function withPlugins(catalog: string, ids: string[]): string | null {
  const c = JSON.parse(catalog)
  const fresh = ids.filter(id => !c.plugins.includes(id))
  if (!fresh.length) return null
  c.plugins = [...c.plugins, ...fresh].sort()
  return catalog.replace(/"plugins":\s*\[[^\]]*\]/, '"plugins": ' + JSON.stringify(c.plugins).replaceAll(',', ', '))
}

async function api(path: string, init: RequestInit & {accept?: string} = {}) {
  const token = process.env.EXPORT_TOKEN
  assert.ok(token, 'EXPORT_TOKEN is not set')
  const res = await fetch('https://api.github.com/' + path, {
    ...init,
    headers: {authorization: 'Bearer ' + token, accept: init.accept ?? 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28', 'content-type': 'application/json'},
  })
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`)
  return init.accept?.includes('diff') ? res.text() : res.status === 204 ? null : res.json()
}

const git = (...args: string[]) => execFileSync('git', args, {encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']}).trim()
const comment = (repo: string, n: number | string, body: string) =>
  api(`repos/${repo}/issues/${n}/comments`, {method: 'POST', body: JSON.stringify({body})})

function verifyStaged(source: Source): {ok: boolean, files?: string[], reason?: string} {
  const changed = execFileSync('git', ['diff', '--cached', '--name-only', '-z'], {encoding: 'utf8'}).split('\0').filter(Boolean)
  if (!changed.length) return {ok: false, reason: 'No staged changes after applying patch.'}
  for (const f of changed) {
    if (!validTargetPath(source, f)) return {ok: false, reason: `Refused staged path: \`${f}\`.`}
  }
  const staged = execFileSync('git', ['ls-files', '--stage', '-z', '--', ...changed], {encoding: 'utf8'}).split('\0').filter(Boolean)
  for (const entry of staged) {
    const mode = entry.split(' ')[0]
    if (mode !== '100644' && mode !== '100755') return {ok: false, reason: `Refused special file mode \`${mode}\`.`}
  }
  const pluginFiles = changed.filter(f => f.startsWith('plugins/'))
  if (pluginFiles.length) {
    const check = checkChanged('.', pluginFiles, {maintainer: false})
    if (check.errors.length) return {ok: false, reason: 'Plugin checks failed:\n\n' + check.errors.map(e => '- ' + e).join('\n')}
  }
  return {ok: true, files: changed}
}

async function importOne(source: Source, n: number) {
  const repo = sources[source]
  const pr = await api(`repos/${repo}/pulls/${n}`)
  if (pr.state !== 'open' || pr.labels.some((l: {name: string}) => l.name === LABEL)) return console.log(`${repo}#${n}: skipped`)
  const diff = await api(`repos/${repo}/pulls/${n}`, {accept: 'application/vnd.github.diff'}) as string
  if (/^Binary files /m.test(diff) || /^GIT binary patch/m.test(diff)) {
    await comment(repo, n, 'Thanks! This pull request changes binary files, which we import by hand. A maintainer will pick it up.')
    return console.log(`${repo}#${n}: binary, left for a maintainer`)
  }
  const {patch, refused, targets} = remapPatch(source, diff)
  if (refused.length) {
    await comment(repo, n, 'Thanks! These paths are managed elsewhere, so this pull request can’t be imported as is:\n\n' + refused.map(p => '- `' + p + '`').join('\n'))
    return console.log(`${repo}#${n}: refused ${refused.join(', ')}`)
  }
  if (!canAutoImport(source, pr, targets)) {
    return console.log(`${repo}#${n}: waiting for maintainer label ${APPROVE_LABEL}`)
  }
  const branch = `import/${source}-${n}`
  git('fetch', 'origin', 'main')
  git('checkout', '-B', branch, 'origin/main')
  try {
    execFileSync('git', ['apply', '--index', '--whitespace=nowarn', '-'], {input: patch.endsWith('\n') ? patch : patch + '\n'})
  } catch {
    await comment(repo, n, 'Thanks! This doesn’t apply cleanly to the latest code. Rebasing on `main` usually fixes it; a maintainer will also take a look.')
    return console.log(`${repo}#${n}: does not apply`)
  }
  const checked = verifyStaged(source)
  if (!checked.ok) {
    git('reset', '--hard', 'origin/main')
    await comment(repo, n, 'Thanks! Automatic checks stopped this import:\n\n' + checked.reason)
    return console.log(`${repo}#${n}: ${checked.reason}`)
  }
  const listed = withPlugins(readFileSync('catalog.json', 'utf8'), addedPlugins(patch))
  if (listed) { writeFileSync('catalog.json', listed); git('add', 'catalog.json') }
  const login = pr.user.login as string
  const author = `${login} <${pr.user.id}+${login}@users.noreply.github.com>`
  const title = String(pr.title).slice(0, 200)
  git('-c', 'user.name=128 Computer', '-c', 'user.email=bot@128.computer', 'commit', '--author', author,
    '-m', `${title}\n\nImported from ${repo}#${n} by @${login}.\n\nImports: ${repo}#${n}`)
  git('push', '--force', 'origin', `HEAD:refs/heads/${branch}`)
  const existing = await api(`repos/${home}/pulls?state=open&head=${home.split('/')[0]}:${branch}`)
  const body = `Imported from ${pr.html_url} by @${login}.\n\n${String(pr.body ?? '').slice(0, 20000)}\n\nImports: ${repo}#${n}`
  const mine = existing[0] ?? await api(`repos/${home}/pulls`, {method: 'POST', body: JSON.stringify({title, head: branch, base: 'main', body})})
  await api(`repos/${repo}/issues/${n}/labels`, {method: 'POST', body: JSON.stringify({labels: [LABEL]})})
  await comment(repo, n, 'Thanks! This is now in review. When it’s merged it ships with the next release, and this pull request closes with a link to the commit.')
  console.log(`${repo}#${n}: imported as ${home}#${mine.number}`)
}

async function scan() {
  for (const source of Object.keys(sources) as Source[]) {
    let open: {number: number, labels: {name: string}[], draft: boolean}[]
    try { open = await api(`repos/${sources[source]}/pulls?state=open&per_page=50`) } catch (e) { console.log(String(e)); continue }
    for (const pr of open) {
      if (pr.draft || pr.labels.some(l => l.name === LABEL)) continue
      try { await importOne(source, pr.number) } catch (e) { console.log(`${sources[source]}#${pr.number}: ${e}`) }
    }
  }
}

async function close(number: number) {
  const pr = await api(`repos/${home}/pulls/${number}`)
  const ref = parseImportedRef(String(pr.body ?? ''))
  if (!pr.merged || !ref) return console.log('nothing to close')
  const {repo, number: n} = ref
  await comment(repo, n, 'Merged, thank you! It ships with the next release, which updates this repository within a few minutes.')
  await api(`repos/${repo}/pulls/${n}`, {method: 'PATCH', body: JSON.stringify({state: 'closed'})})
  console.log(`closed ${repo}#${n}`)
}

if (import.meta.filename === process.argv[1]) {
  const [cmd, a, b] = process.argv.slice(2)
  if (cmd === 'scan') await scan()
  else if (cmd === 'import') { assert.ok(a in sources && Number(b) > 0, 'import <studio|skills|library> <n>'); await importOne(a as Source, Number(b)) }
  else if (cmd === 'close') await close(Number(a))
  else throw new Error('Usage: scan | import <studio|skills|library> <n> | close <n>')
}
