import test from 'node:test'
import assert from 'node:assert/strict'
import {firstSongPrompt, productionPrompt, setupPrompt} from '../lib/productionPrompt.ts'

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
  assert.match(setupPrompt('chat', ''), /Paste code/)
  assert.match(setupPrompt('chat', ''), /create_song.*studio_status.*WAV.*propose_edit/s)
})

test('a first song starts from a brief without requiring a connector choice', () => {
  const first = firstSongPrompt('   ')
  assert.match(first, /SKILL\.md/)
  assert.match(first, /eight-bar/)
  assert.match(first, /#setup/)
  assert.match(first, /attach one complete \.js song/)
  assert.match(first, /get_started, then create_song/)
  assert.doesNotMatch(first, /preview_song|connect_studio/)
  const connected = firstSongPrompt('  Keep the shuffle  ', 'Night sessions')
  assert.match(connected, /Keep the shuffle/)
  assert.match(connected, /Night sessions/)
  assert.doesNotMatch(connected, /create_song/)
})
