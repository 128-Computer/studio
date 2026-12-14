// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import catalog from '../catalog.json' with {type: 'json'}
import {pluginDocumentation, pluginDocsUrl, validatePlugin} from '../lib/extensions/manifest.ts'
import {readPluginManual} from '../lib/server/pluginManual.ts'
import {decodeShare, encodeShare} from '../lib/shareCodec.ts'

const base = {id: 'test', name: 'Test', version: '1.0.0', license: 'MIT'}
const example = {title: 'Pulse', code: 'beat: s("bd")'}

test('legacy examples remain usable and titled examples take precedence for matching code', () => {
  assert.deepEqual(pluginDocumentation(base, true).examples, [])
  const manifest = {...base, examples: [example]}
  assert.equal(pluginDocumentation(manifest, true).example, example.code)
  assert.deepEqual(pluginDocumentation({...manifest, example: example.code + ' '}, true).examples, [example])
  assert.deepEqual(pluginDocumentation({...manifest, example: 's("hh")'}, true).examples,
    [{title: 'Quick start', code: 's("hh")'}, example])
  assert.deepEqual(manifest.examples, [example])
})

test('manual links resolve for published and folder plugins', async () => {
  assert.equal(pluginDocsUrl(base, true), '/plugins/test')
  assert.equal(pluginDocsUrl(base, false), undefined)
  assert.equal(pluginDocsUrl({...base, docs: './README.md'}, true), '/plugins/test#manual')
  for (const docs of ['https://example.com/manual#intro', '/guide#effects']) {
    const manifest = {...base, docs, homepage: docs}
    validatePlugin(base.id, manifest)
    assert.equal(pluginDocsUrl(manifest, false), docs)
    assert.equal(await readPluginManual(manifest), undefined)
  }
})

test('reject malformed help, unsafe links and paths outside the plugin', () => {
  for (const docs of [null, 1, '', 'javascript:alert(1)', 'http://example.com', '//example.com',
    '/\\example.com', 'https://user@example.com', '../other.md', './docs/guide.md', 'index.js']) {
    assert.throws(() => validatePlugin(base.id, {...base, docs}), /invalid docs/)
  }
  for (const fields of [{homepage: 'README.md'}, {tags: [1]}, {tags: [' ']}, {examples: {}},
    {examples: [{...example, title: ''}]}, {examples: [{...example, code: ' '}]},
    {examples: [{...example, description: 1}]}, {params: {test: [{name: 'mix', description: false}]}}]) {
    assert.throws(() => validatePlugin(base.id, {...base, ...fields}), /invalid/)
  }
})

test('only an existing, nonempty, regular Markdown file can be bundled', async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'plugin-docs-')))
  t.after(() => rm(root, {recursive: true, force: true}))
  const m = {...base, docs: './README.md'}
  const dir = join(root, m.id)
  await mkdir(dir)
  await assert.rejects(readPluginManual(m, root), /ENOENT/)
  await writeFile(join(dir, 'README.md'), ' ')
  await assert.rejects(readPluginManual(m, root), /Empty manual/)
  await writeFile(join(dir, 'README.md'), '# Test')
  assert.deepEqual(await readPluginManual(m, root), {file: 'README.md', manual: '# Test'})
  await symlink('README.md', join(dir, 'link.md'))
  await assert.rejects(readPluginManual({...m, docs: 'link.md'}, root), /regular file/)
})

test('published manuals load and each studio link preserves its example', async () => {
  for (const id of catalog.plugins) {
    const m = JSON.parse(await readFile('plugins/' + id + '/plugin.json', 'utf8'))
    validatePlugin(id, m, true)
    const {docsUrl, examples} = pluginDocumentation(m, true)
    assert.ok(docsUrl)
    if (await readPluginManual(m)) assert.equal(docsUrl, '/plugins/' + id + '#manual')
    for (const {title, code} of examples) {
      assert.equal((await decodeShare(await encodeShare(code, title, '')))?.code, code)
    }
  }
})
