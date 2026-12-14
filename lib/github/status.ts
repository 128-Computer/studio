// SPDX-License-Identifier: AGPL-3.0-or-later
import {hasLiveToken, isConnected} from './client.ts'
import {ONE_CLICK} from './config.ts'
import {linkFor} from './linked.ts'
import {savedRepo} from './prefs.ts'
import {isGuest} from '../guest.ts'

// Public, synchronous and read-only. No OAuth refresh or repository lookup.
// Keep the exact same redacted shape in the tab and the local agent snapshot.
export function githubStatus(song: string | null) {
  const guest = isGuest()
  const connected = !guest && isConnected()
  const linked = connected && !!linkFor(song)
  return {
    enabled: !guest && ONE_CLICK,
    connected,
    session: guest ? 'guest' : !connected ? 'signed-out' : hasLiveToken() ? 'active' : 'remembered',
    linked,
    hasTarget: !guest && (linked || !!savedRepo()),
    saveMode: guest ? 'unavailable' : connected ? 'commit' : 'page',
  }
}
