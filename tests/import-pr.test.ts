import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addedPlugins, mapPath, remapPatch, withPlugins} from '../scripts/import-pr.ts'

test('studio paths map one to one, but never .github or escapes', () => {
  assert.equal(mapPath('studio', 'components/studio/Studio.tsx'), 'components/studio/Studio.tsx')
  assert.equal(mapPath('studio', '.github/workflows/x.yml'), null)
  assert.equal(mapPath('studio', '../etc/passwd'), null)
})

test('skills paths map back under public/ and the overlay', () => {
  assert.equal(mapPath('skills', 'skills/strudel-samples/SKILL.md'), 'public/skills/strudel-samples/SKILL.md')
  assert.equal(mapPath('skills', 'AGENTS.md'), 'public/AGENTS.md')
  assert.equal(mapPath('skills', 'README.md'), 'export/skills/README.md')
  assert.equal(mapPath('skills', 'scripts/evil.sh'), null)
})

test('patch headers are rewritten and unknown paths refused', () => {
  const diff = 'diff --git a/skills/strudel-x/SKILL.md b/skills/strudel-x/SKILL.md\n--- a/skills/strudel-x/SKILL.md\n+++ b/skills/strudel-x/SKILL.md\n@@ -1 +1 @@\n-a\n+b\n'
  const r = remapPatch('skills', diff)
  assert.deepEqual(r.refused, [])
  assert.match(r.patch, /^diff --git a\/public\/skills\/strudel-x\/SKILL.md b\/public\/skills\/strudel-x\/SKILL.md$/m)
  assert.match(r.patch, /^\+\+\+ b\/public\/skills\/strudel-x\/SKILL.md$/m)
  assert.deepEqual(remapPatch('skills', diff.replaceAll('skills/strudel-x/SKILL.md', 'x.sh')).refused, ['x.sh'])
})

test('library pull requests map songs, plugins and pack manifests back', () => {
  assert.equal(mapPath('library', 'plugins/tape/plugin.js'), 'plugins/tape/plugin.js')
  assert.equal(mapPath('library', 'packs/rain/pack.json'), 'packs/rain/pack.json')
  assert.equal(mapPath('library', 'songs/night-bus.js'), 'songs/night-bus.js')
  assert.equal(mapPath('library', 'README.md'), 'export/library/README.md')
  assert.equal(mapPath('library', 'songs/_draft.js'), null)
  assert.equal(mapPath('library', 'lib/scene.ts'), 'lib/scene.ts')
  assert.equal(mapPath('library', 'lib/engine.ts'), null)
})

test('a new library plugin is added to the catalog, once and in order', () => {
  const diff = '--- /dev/null\n+++ b/plugins/wobble/plugin.json\n@@ -0,0 +1 @@\n+{}\n--- a/plugins/tape/index.js\n+++ b/plugins/tape/index.js\n'
  assert.deepEqual(addedPlugins(diff), ['wobble'])
  const catalog = '{\n  "songs": ["a"],\n  "plugins": ["lofi", "tape"]\n}\n'
  const out = withPlugins(catalog, ['wobble'])!
  assert.deepEqual(JSON.parse(out).plugins, ['lofi', 'tape', 'wobble'])
  assert.match(out, /"songs": \["a"\]/)
  assert.equal(withPlugins(out, ['wobble']), null)
})
