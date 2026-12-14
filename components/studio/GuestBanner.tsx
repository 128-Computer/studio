'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import Icon from '../Icon'

export default function GuestBanner({onKeep, onLeave}: {onKeep: (() => void) | null, onLeave: () => void}) {
  return <div className="guestBanner" role="note">
    <Icon name="lock" size={13}/>
    <span><b>Sandbox.</b> This song is someone else’s code. It runs in a separate frame, apart from your songs, folder and GitHub.</span>
    {onKeep && <button type="button" className="guestKeep" onClick={onKeep}>Trust and keep</button>}
    <button type="button" onClick={onLeave}>Leave</button>
  </div>
}
