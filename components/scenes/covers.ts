// SPDX-License-Identifier: AGPL-3.0-or-later
import {parseCover} from '../../lib/covers'
import type {Motion} from '../../lib/scene'

// Playback-only code stays out of the static SVG / social preview path.
const scenes = import.meta.webpackContext('../../covers', {
  recursive: true, regExp: /^\.\/[a-z0-9-]+\/motion\/[a-z0-9-]+\.jsx$/,
})
const keys = new Set(scenes.keys())

export function motionFor(song): Motion | null {
  const {style, params} = parseCover(song.cover ?? '')
  const key = './' + style + '/motion/' + (params.art || song.slug) + '.jsx'
  if (!keys.has(key)) return null
  const layer = scenes(key).default
  if (layer?.kind !== 'motion') throw Error('Expected a motion scene in '+key)
  return layer
}
