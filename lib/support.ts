// SPDX-License-Identifier: AGPL-3.0-or-later
// Use the bare, reusable Stripe link. Checkout Session URLs expire and can contain customer data.
export function validateSupportUrl(value: string | undefined, {production}: {production: boolean}) {
  if (!value) return
  const link = /^https:\/\/buy\.stripe\.com\/(test_)?[a-zA-Z0-9]+$/.exec(value)
  if (!link || (production && link[1])) {
    // Avoid including the supplied value in build logs if someone pasted an API key.
    throw new Error('NEXT_PUBLIC_DONATE_URL must be a ' + (production ? 'live ' : '') + 'Stripe Payment Link on buy.stripe.com')
  }
}
