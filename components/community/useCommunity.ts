'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// The live index, read once per page so the sidebar, start screen and
// community views share it. A merged song shows up without a rebuild.
import {useEffect, useState} from 'react'
import {fetchIndex, INDEX_URL, type CommunityIndex} from '../../lib/community'

export type CommunityState = {status: 'loading' | 'ready' | 'closed', index: CommunityIndex | null}

// On localhost, ?index=<url> reads another index (a fork or a local file server).
function liveUrl() {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  return (local && new URLSearchParams(location.search).get('index')) || INDEX_URL
}

let live: Promise<CommunityIndex | null> | null = null
export const loadLiveIndex = () => live ??= fetchIndex(liveUrl())

// With a build-time index the page starts ready, and a live one replaces it.
export function useCommunity(initial: CommunityIndex | null = null): CommunityState {
  const [state, setState] = useState<CommunityState>({status: initial ? 'ready' : 'loading', index: initial})
  useEffect(() => {
    let on = true
    loadLiveIndex().then(index => {
      if (on) setState(index ? {status: 'ready', index} : initial ? {status: 'ready', index: initial} : {status: 'closed', index: null})
    })
    return () => { on = false }
  }, [initial])
  return state
}
