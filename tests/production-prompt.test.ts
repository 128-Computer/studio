import test from 'node:test'
import assert from 'node:assert/strict'
import {chatLaunchUrls, firstSongPrompt, productionPrompt, setupPrompt} from '../lib/productionPrompt.ts'
import {looksLikeSong, unwrapSongFence} from '../lib/songImport.ts'

test('the musical brief travels with the setup and native audio guidance', () => {
  const text = productionPrompt('Edit track.js', '  Keep my piano  ')
  assert.ok(text.startsWith('My brief\nKeep my piano\n\nEdit track.js\n\n'))
  assert.match(text, /native audio input/)
  assert.match(text, /matched levels/)
  assert.ok(text.includes('https://128.computer/SKILL.md'))
  assert.ok(productionPrompt('Chat only').startsWith('Chat only\n\n'))
})

test('hosted setup needs neither a checkout nor a locally installed skill', () => {
  for (const mode of ['folder','browser','chat'] as const) {
    const prompt = setupPrompt(mode, 'Keep the hook')
    assert.match(prompt, /Keep the hook/)
    assert.ok(prompt.includes('https://128.computer/producer.txt'))
    assert.doesNotMatch(prompt, /127\.0\.0\.1|localhost|\/Users\/|pnpm render/)
  }
  assert.match(setupPrompt('folder', ''), /Open a folder/)
  assert.match(setupPrompt('browser', ''), /oneTwentyEight\.create/)
  assert.match(setupPrompt('chat', ''), /Paste AI reply/)
  assert.match(setupPrompt('chat', ''), /create_song.*studio_status.*WAV.*propose_edit/s)
})

test('a first song starts fast in one pass via MCP, /api/v1, local folder or instant code paste', () => {
  const first = firstSongPrompt('   ')
  assert.match(first, /SKILL\.md/)
  assert.match(first, /call get_started right away/)
  assert.match(first, /api\/v1/)
  assert.match(first, /eight-bar/)
  assert.match(first, /#setup/)
  assert.match(first, /```js song block/)
  assert.match(first, /never boot a Python/)
  assert.match(first, /paste it back into 128 Computer/)
  assert.match(first, /Claude Code, Codex or Cursor/)
  assert.match(first, /get_started, then create_song/)
  assert.doesNotMatch(first, /preview_song|connect_studio/)
  const connected = firstSongPrompt('  Keep the shuffle  ', 'Night sessions')
  assert.match(connected, /Keep the shuffle/)
  assert.match(connected, /Night sessions/)
  assert.doesNotMatch(connected, /create_song/)
})

test('pasting a fenced Markdown block or an entire AI chat reply extracts the song cleanly', () => {
  const fenced = '```js\n// @title Window Seat\nsetcpm(78/4)\nkick: s("bd")\n```\n'
  assert.ok(looksLikeSong(fenced))
  assert.equal(unwrapSongFence(fenced), '// @title Window Seat\nsetcpm(78/4)\nkick: s("bd")')

  const fullReply = [
    'Made "Window Seat" — a warm 78 BPM lo-fi groove.',
    '',
    '```js',
    '// @title Window Seat',
    '// @bpm 78',
    'setcpm(78/4)',
    'kick: s("bd*2")',
    'keys: note("c4 e4 g4 b4").s("piano")',
    '```',
    '',
    'Try one edit:',
    '```js',
    'kick: s("bd")',
    '```',
    'Copy this reply back into 128 Computer to listen.',
  ].join('\n')
  assert.ok(looksLikeSong(fullReply))
  assert.equal(
    unwrapSongFence(fullReply),
    '// @title Window Seat\n// @bpm 78\nsetcpm(78/4)\nkick: s("bd*2")\nkeys: note("c4 e4 g4 b4").s("piano")',
  )
})

test('Claude and ChatGPT deep links encode the full prompt within browser URL budgets', () => {
  const prompt = firstSongPrompt('uk garage 2-step with warm electric piano')
  const {claude, chatgpt} = chatLaunchUrls(prompt)
  assert.equal(new URL(claude).origin + new URL(claude).pathname, 'https://claude.ai/new')
  assert.equal(new URL(claude).searchParams.get('q'), prompt)
  assert.equal(new URL(chatgpt).origin + new URL(chatgpt).pathname, 'https://chatgpt.com/')
  assert.equal(new URL(chatgpt).searchParams.get('q'), prompt)
  assert.ok(claude.length < 2000 && chatgpt.length < 2000)
})
