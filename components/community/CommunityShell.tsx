'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Served for /community/<slug> pages that weren't built (public/_redirects).
// Reads the slug from the address and the song from the live index.
import {useEffect, useState} from 'react'
import CommunitySongView, {CommunityFrame} from './CommunitySongView'
import {loadLiveIndex} from './useCommunity'
import {fetchNotes, type CommunityCollection, type CommunitySong} from '../../lib/community'

type State = {status: 'loading' | 'missing'} | {status: 'found', song: CommunitySong, notes: string | null, collection: CommunityCollection | null}

export default function CommunityShell() {
  const [state, setState] = useState<State>({status: 'loading'})
  useEffect(() => {
    let on = true
    let slug = ''
    try { slug = decodeURIComponent(location.pathname.replace(/^\/community\/?/, '').replace(/\/+$/, '')) } catch {}
    if (!slug) { location.replace('/community'); return }
    loadLiveIndex().then(async index => {
      const song = index?.songs.find(s => s.slug === slug)
      if (!song) return on && setState({status: 'missing'})
      const notes = await fetchNotes(song)
      if (!on) return
      document.title = song.title + ' · 128.computer'
      setState({status: 'found', song, notes, collection: index.collections.find(c => c.id === song.collection) ?? null})
    })
    return () => { on = false }
  }, [])
  if (state.status === 'found') return <CommunitySongView song={state.song} notes={state.notes} collection={state.collection}/>
  if (state.status === 'loading') return <CommunityFrame label="Community"><p className="note" aria-live="polite">Loading the song from GitHub…</p></CommunityFrame>
  return <CommunityFrame label="Not found">
    <p className="lede">This song isn't in the community list, or the list can't be reached right now.</p>
    <p><a href="/community">See all community songs</a></p>
  </CommunityFrame>
}
