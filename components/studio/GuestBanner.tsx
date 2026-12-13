'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {toast} from 'sonner'
import {mainOrigin} from '../../lib/guest'
import {shareUrl} from '../../lib/share'
import Icon from '../Icon'

export default function GuestBanner({code, title}: {code: string, title: string}) {
  const keep = () => shareUrl(code, title, mainOrigin()).then(u => location.assign(u + '&keep=1'), e => toast.error("Couldn't keep this song", {description: String(e?.message ?? e)}))
  return <div className="guestBanner" role="note">
    <Icon name="lock" size={13}/>
    <span><b>Guest studio.</b> Songs from other people play here, apart from your songs, folder and GitHub.</span>
    {code && <button type="button" onClick={keep}>Keep in my songs</button>}
    <a href={mainOrigin() + '/'}>Go to 128 Computer →</a>
  </div>
}
