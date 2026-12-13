import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guestOrigin, mainOrigin, isGuest} from '../lib/guest.ts'

const at = (url: string) => { const u = new URL(url); return {protocol: u.protocol, hostname: u.hostname, port: u.port} }

test('production and local guest origins are separate from the main studio', () => {
  assert.equal(guestOrigin(at('https://128.computer/')), 'https://play.128.computer')
  assert.equal(guestOrigin(at('https://www.128.computer/s/x')), 'https://play.128.computer')
  assert.equal(guestOrigin(at('http://localhost:3128/')), 'http://127.0.0.1:3128')
  assert.equal(mainOrigin(at('https://play.128.computer/')), 'https://128.computer')
  assert.equal(mainOrigin(at('https://play.128.computer/'), 'https://www.128.computer/s/demo'), 'https://www.128.computer')
  assert.equal(mainOrigin(at('https://play.128.computer/'), 'https://evil.example/'), 'https://128.computer')
  assert.equal(mainOrigin(at('http://127.0.0.1:3128/')), 'http://localhost:3128')
})

test('unknown hosts have no guest studio, and the main origin is never the guest', () => {
  assert.equal(guestOrigin(at('https://example.com/')), '')
  assert.equal(isGuest(''), false)
})
