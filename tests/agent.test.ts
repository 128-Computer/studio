// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {withFrom} from '../lib/song/attribution.ts'
import {songLlms} from '../lib/song/songDocs.ts'
import {embedHtml, embedHeight} from '../lib/embed.ts'
import {parseMeta, splitTracks} from '../lib/song/parse.ts'
import {NATIVE_EFFECTS} from '../lib/extensions/nativeEffects.ts'
import {addPluginToTrack} from '../lib/extensions/pluginEdits.ts'

test('song credits preserve author order, recognize model providers and leave people unmarked', () => {
  const {credits} = parseMeta('// @by Ada (mix), Claude Opus 4 (arrangement) & GPT-6.3 with Gemini 2.5 Pro')
  assert.deepEqual(credits.map(c => c.maker), [null, 'Anthropic', 'OpenAI', 'Google'])
  assert.equal(credits[1].note, 'arrangement')
  assert.deepEqual(parseMeta('// @by Llama, Mixtral, Grok, DeepSeek, Qwen, Kimi').credits.map(c => c.maker),
    ['Meta', 'Mistral', 'xAI', 'DeepSeek', 'Alibaba', 'Moonshot'])
  assert.deepEqual(parseMeta('// @by Anthropic, GPT, google, xAI').credits.map(c => c.maker),
    ['Anthropic', 'OpenAI', 'Google', 'xAI'])
  assert.deepEqual(parseMeta('// @title Untitled').credits, [])
})

test('Antigravity uses the Google mark unless a model is credited', () => {
  const {credits} = parseMeta('// @by Antigravity, Google Antigravity, Ada (antigravity), Gemini 3 Pro (Antigravity), Grok (Antigravity)')
  assert.deepEqual(credits.map(c => c.maker), ['Google', 'Google', 'Google', 'Google', 'xAI'])
  assert.equal(credits[0].name, 'Antigravity')
  assert.equal(credits[2].note, 'antigravity')
})

test('each native effect appends plain code without a plugin dependency', () => {
  const code = '// @bars 96\n\nbass: note("c2") // keep'
  const meta = parseMeta(code)
  const [track] = splitTracks(code)
  assert.equal(new Set(NATIVE_EFFECTS.map(e => e.id)).size, NATIVE_EFFECTS.length)
  for (const effect of NATIVE_EFFECTS) {
    const call = effect.call(meta)
    if (effect.id === 'fade-out') assert.match(call, /96 - t/)
    const next = addPluginToTrack(code, track, {...effect, native: true}, undefined, meta)
    assert.equal(next, code.replace(' // keep', call + ' // keep'))
  }
})

test('embedded song titles cannot escape the iframe title and long songs scroll', () => {
  const html = embedHtml({origin: 'https://example.org', slug: 'test', title: 'A & B"><script>', tracks: 24})
  assert.ok(html.includes('src="https://example.org/embed/test"'))
  assert.ok(html.includes('A &amp; B&quot;>&lt;script>'))
  assert.equal(embedHeight(24), embedHeight(14))
  assert.equal(embedHeight(2), 182)
})

test('export attribution stays in the header, preserves line endings and never replaces a prior credit', () => {
  const js = '// @title Song\r\n\r\nbeat: s("bd")'
  const copied = withFrom(js, 'https://example.org/s/song')
  assert.equal(copied, '// @title Song\r\n// @from https://example.org/s/song\r\n\r\nbeat: s("bd")')
  assert.equal(withFrom(copied, 'https://other.example.org'), copied)
})

test('per-song agent guide reports one-based sections, credits, effects and editable source', () => {
  const code = '// @title One\n// @description A test song.\n// @by GPT-6 (bass)\n// @bars 8\n// @section 5 Drop\n// @uses lofi@1\n\nbass: note("c2").s("sine").lpf(220)'
  const guide = songLlms('one', code)
  for (const text of ['# One', 'A test song.', 'GPT-6 (bass)', 'Bars 1–4: Start', 'Bars 5–8: Drop', 'sounds sine', 'effects lpf', '/songs/one.js', '/embed/one', 'lofi', code]) assert.ok(guide.includes(text), text)
})
