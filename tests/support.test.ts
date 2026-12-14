// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import test from 'node:test'
import {validateSupportUrl} from '../lib/support.ts'

test('support can be off, live, or a development-only Stripe test link', () => {
  const live = 'https://buy.stripe.com/abc123XYZ'
  const sandbox = 'https://buy.stripe.com/test_abc123XYZ'
  for (const production of [false, true]) {
    for (const url of [undefined, '', live]) validateSupportUrl(url, {production})
  }
  validateSupportUrl(sandbox, {production: false})
  assert.throws(() => validateSupportUrl(sandbox, {production: true}), /live Stripe/)
})

test('invalid checkout destinations fail without disclosing the input', () => {
  for (const url of [
    'not-a-public-url', 'javascript:alert(1)', 'http://buy.stripe.com/abc',
    'https://buy.stripe.com.example.org/abc', 'https://buy.stripe.com@other.example/abc',
    'https://checkout.stripe.com/c/pay/session', 'https://buy.stripe.com/abc?email=private',
  ]) {
    assert.throws(() => validateSupportUrl(url, {production: false}), (error: Error) =>
      error.message.includes('NEXT_PUBLIC_DONATE_URL') && !error.message.includes(url))
  }
})
