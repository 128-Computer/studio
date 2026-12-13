'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import type {Song} from '../../lib/contracts'
import {memo} from 'react'
import {parseCover} from '../../lib/covers'
import {useMotion} from '../motion/useMotion'
import Cover from './Cover'

// Playback-only code stays out of the static SVG / social preview path.
const scenes = import.meta.webpackContext('../../covers', {
  recursive: true, regExp: /^\.\/[a-z0-9-]+\/motion\/[a-z0-9-]+\.jsx$/,
})
const keys = new Set(scenes.keys())

export function sceneFor(song) {
  const {style, params} = parseCover(song.cover ?? '')
  const key = './' + style + '/motion/' + (params.art || song.slug) + '.jsx'
  return keys.has(key) ? scenes(key) : null
}

function Scene({scene, song}) {
  const {active, reg} = useMotion(scene.react, true)
  const Art = scene.default
  return active ? <Art reg={reg} song={song}/> : null
}

export default memo(function LiveCover({song, playing, size = 'small', res}: {song: Song, playing: boolean, size?: 'small' | 'large', res?: 'thumb' | 'card' | 'full'}) {
  const scene = playing && sceneFor(song)
  return <Cover song={song} size={size} res={res} overlay={scene ? <Scene key={song.slug} scene={scene} song={song}/> : null}/>
})
