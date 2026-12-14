'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import Cover from '../brand/Cover'
import Img from '../ui/Img'
import {coverUrl, type CommunitySong} from '../../lib/community'

// The song's own cover at its pinned commit, or the generated one.
export default function CommunityCover({song, eager = false}: {song: CommunitySong, eager?: boolean}) {
  const url = coverUrl(song)
  const generated = <Cover song={{slug: song.slug, title: song.title, bpm: song.bpm ? Math.round(song.bpm) : '', key: song.key, bars: song.bars ?? '', cover: 'classic'}} size="large"/>
  if (!url) return generated
  return <Img key={url} className="coverLarge coverDrawn communityArt" src={url} priority={eager} referrerPolicy="no-referrer" fallback={generated}/>
}
