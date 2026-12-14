'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import type {Song} from '../../lib/contracts'
import {memo} from 'react'
import {motionFor} from '../scenes/covers'
import {useReducedMotion} from '../motion/useMotion'
import MotionLayer from '../scenes/MotionLayer'
import Cover from './Cover'

function ActiveLayer({song,scene}) {
  return useReducedMotion() ? null : <MotionLayer scene={scene} song={song}/>
}

export default memo(function LiveCover({song, playing, size = 'small', res}: {song: Song, playing: boolean, size?: 'small' | 'large', res?: 'thumb' | 'card' | 'full'}) {
  const scene = playing && motionFor(song)
  return <Cover song={song} size={size} res={res} overlay={scene ? <ActiveLayer key={song.slug+song.bpm+song.cover} scene={scene} song={song}/> : null}/>
})
