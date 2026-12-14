'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import type {MouseEvent} from 'react'
import Icon from '../Icon'
import CommunityCover from './CommunityCover'
import {songPagePath, studioPath, type CommunitySong} from '../../lib/community'

// On the site a card leads to the song's page. In the studio (onOpen) it
// opens the song through the GitHub check instead.
export default function CommunityCard({song, onOpen, large = false}: {song: CommunitySong, onOpen?: (s: CommunitySong) => void, large?: boolean}) {
  const studio = studioPath(song)
  const href = onOpen ? studio : songPagePath(song.slug)
  const open = (e: MouseEvent) => {
    if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    onOpen(song)
  }
  const detail = [song.by, song.genre].filter(Boolean).join(' · ')
  return <div className={'songCard communityCard' + (large ? ' communityFeatured' : '')}>
    <div className="songCardArt">
      <a className="songCardOpen" href={href} onClick={open} aria-label={'Open ' + song.title}><CommunityCover song={song} eager={large}/></a>
      <a className="songCardPlay" href={studio} onClick={open} aria-label={`Open ${song.title} in 128 Computer`} title="Open in 128 Computer">
        <Icon name="play" size={16}/>
      </a>
    </div>
    <div className="songCardCaption">
      <a className="songCardText" href={href} onClick={open} tabIndex={-1}>
        <b title={song.title}>{song.title}</b>
        <span className="songCardMeta">{detail && <span className="songCardDetail" title={detail}>{detail}</span>}</span>
      </a>
    </div>
  </div>
}
