'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {toast} from 'sonner'
import {mainOrigin} from '../../lib/guest'
import Icon from '../Icon'

export default function GuestBanner({code}: {code: string}) {
  const copy = () => navigator.clipboard.writeText(code).then(
    () => toast.success('Code copied', {description: 'In your studio, choose New song → Paste code to keep it.'}),
    () => toast.error("Couldn't copy the code"))
  return <div className="guestBanner" role="note">
    <Icon name="lock" size={13}/>
    <span><b>Guest studio.</b> Songs from other people play here, apart from your songs, folder and GitHub.</span>
    {code && <button type="button" onClick={copy}>Copy code</button>}
    <a href={mainOrigin() + '/'}>Your studio →</a>
  </div>
}
