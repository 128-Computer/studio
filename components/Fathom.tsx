'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import Script from 'next/script'
import {usePathname} from 'next/navigation'
import {useEffect, useRef, useState} from 'react'
import {analyticsPath} from '../lib/analytics'

type Tracker = {trackPageview: (options: {url: string, referrer?: string}) => void}

export default function Fathom() {
  const pathname = usePathname()
  const [enabled, setEnabled] = useState(false)
  const [ready, setReady] = useState(false)
  const last = useRef<string | null>(null)

  useEffect(() => {
    // Count the outer page once. Never load analytics in the guest studio or local builds.
    const production = location.hostname === '128.computer' || location.hostname === 'www.128.computer'
    setEnabled(production && analyticsPath(location.pathname) !== null)
  }, [pathname])

  useEffect(() => {
    if (!ready || !enabled) return
    const track = () => {
      // Use the browser path after static rewrites, not the shared shell's canonical URL.
      const path = analyticsPath(location.pathname)
      if (!path || last.current === location.pathname) return
      const tracker = (window as Window & {fathom?: Tracker}).fathom
      if (!tracker) return
      try {
        const referrer = document.referrer ? new URL(document.referrer).origin : ''
        tracker.trackPageview({url: location.origin + path, referrer: referrer === location.origin ? undefined : referrer})
        last.current = location.pathname
      } catch { /* Analytics must never interrupt the studio. */ }
    }
    if (!('prerendering' in document && document.prerendering)) return track()
    document.addEventListener('prerenderingchange', track, {once: true})
    return () => document.removeEventListener('prerenderingchange', track)
  }, [enabled, ready, pathname])

  return enabled ? <Script src="https://cdn.usefathom.com/script.js" data-site="SEAFXDMN"
    data-auto="false" defer onReady={() => setReady(true)}/> : null
}
