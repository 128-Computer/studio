'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {toast} from 'sonner'
import {mainOrigin} from '../../lib/guest'
import {shareUrl} from '../../lib/share'
import {isLocal, removeLocal} from '../../lib/storage/localSongs'
import Icon from '../Icon'

// The guest origin keeps nothing: the song moves to 128.computer or is dropped.
export default function GuestBanner({code, title, slug}: {code: string, title: string, slug?: string | null}) {
  const forget = () => { if (slug && isLocal(slug)) removeLocal(slug) }
  const keep = () => shareUrl(code, title, mainOrigin()).then(u => { forget(); location.assign(u + '&keep=1') },
    e => toast.error("Couldn't keep this song", {description: String(e?.message ?? e)}))
  const leave = () => { forget(); location.assign(mainOrigin() + '/') }
  return <div className="guestBanner" role="note">
    <Icon name="lock" size={13}/>
    <span><b>Sandbox.</b> This song is someone else’s code. It plays here, apart from your songs, folder and GitHub.</span>
    {code && <button type="button" className="guestKeep" onClick={keep}>Trust and keep</button>}
    <button type="button" onClick={leave}>Leave</button>
  </div>
}
