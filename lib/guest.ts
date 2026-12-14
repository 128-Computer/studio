// SPDX-License-Identifier: AGPL-3.0-or-later
// Songs from other people run on a separate origin, the guest studio. It is the
// same app, but the browser keeps it apart from 128.computer: it can't read the
// GitHub sign-in, accounts, browser songs or a connected folder. The main
// studio never evaluates a shared link, a GitHub link or a community pick; it
// sends them to the guest studio instead.

const configured = process.env.NEXT_PUBLIC_GUEST_ORIGIN || ''

export function guestOrigin(loc: {protocol: string, hostname: string, port: string} | null = typeof location === 'undefined' ? null : location): string {
  if (configured) return configured.replace(/\/+$/, '')
  if (!loc) return ''
  const port = loc.port ? ':' + loc.port : ''
  if (loc.hostname === 'localhost') return `${loc.protocol}//127.0.0.1${port}`
  if (loc.hostname === '127.0.0.1') return `${loc.protocol}//127.0.0.1${port}`
  if (loc.hostname === '128.computer' || loc.hostname === 'www.128.computer' || loc.hostname === 'play.128.computer') return 'https://play.128.computer'
  return ''
}

export const isGuest = (origin = typeof location === 'undefined' ? '' : location.origin) => !!origin && origin === guestOrigin()

function parentMainOrigin(referrer = typeof document === 'undefined' ? '' : document.referrer): string | null {
  if (!referrer) return null
  try {
    const o = new URL(referrer).origin
    return o === 'https://128.computer' || o === 'https://www.128.computer' ? o : null
  } catch { return null }
}

// The main studio for a guest page, for links back home.
export function mainOrigin(
  loc: {protocol: string, hostname: string, port: string} | null = typeof location === 'undefined' ? null : location,
  referrer = typeof document === 'undefined' ? '' : document.referrer,
): string {
  if (!loc) return ''
  const port = loc.port ? ':' + loc.port : ''
  if (loc.hostname === '127.0.0.1') return `${loc.protocol}//localhost${port}`
  if (loc.hostname === 'play.128.computer') return parentMainOrigin(referrer) ?? 'https://128.computer'
  return `${loc.protocol}//${loc.hostname}${port}`
}

// Where a shared song should open. Null means open it here.
export function guestUrlFor(pathAndHash: string): string | null {
  const g = guestOrigin()
  if (!g || isGuest()) return null
  return g + (pathAndHash.startsWith('/') ? pathAndHash : '/' + pathAndHash)
}

// A guest page inside 128.computer's sandbox frame. It talks to the page around
// it only by these messages, and only to the main origin.
export const isFramed = () => typeof window !== 'undefined' && window.parent !== window

// Put native keyboard events (including the gesture that starts audio) in
// the player. Preserve any focus change during loading or on an embedding site.
export function focusGuest(frame: HTMLIFrameElement | null, previousLink?: Element | null) {
  if (isFramed()) return
  const active = document.activeElement
  if (active === document.body || active === previousLink) frame?.focus({preventScroll: true})
}

export type FrameMessage = {type: '128:song', code: string, title: string} | {type: '128:sidebar'}
export function tellParent(m: FrameMessage) { if (isFramed()) parent.postMessage(m, mainOrigin()) }
