// SPDX-License-Identifier: AGPL-3.0-or-later
import type {Voice} from '../contracts.ts'
import {COARSE, hitOf, silentHap} from './hits.ts'

const drumName = (x: unknown): x is string => typeof x === 'string' && Object.hasOwn(COARSE, x)
const kit = /drums?|breaks?(?:beat)?|ratchets?|snareRoll|drumFill|kit\d*$/i
type Finding = {track: string, sound: string, bar: number, count: number, message: string}

// Consume ordered note onsets from score analysis or the offline pass. No second
// query of a random pattern, no audio analysis, no work on the playback clock.
export function drumReport(from: number) {
  function row(track: string) {
    return {track, notes: 0, tagged: 0, inferred: 0, extraSteps: 0, rollHits: 0, longestRoll: 0, rollBar: 0,
      previous: -Infinity, rapid: 0, lastIndex: -1, run: 0, start: 0}
  }
  const rows = new Map<string, ReturnType<typeof row>>()
  const flags = new Map<string, Finding>()

  function add(track: string, v: Voice, position: number, seconds: number) {
    if (silentHap(v) || v.velocity === 0) return
    let r = rows.get(track)
    if (!r) rows.set(track, r = row(track))
    r.notes++
    const bar = Math.floor(position) + 1
    const sound = String(v.s ?? v.sound ?? '')
    function warn(message: string) {
      const key = JSON.stringify([track, sound, message])
      const old = flags.get(key)
      if (old) old.count++
      else flags.set(key, {track, sound, bar, count: 1, message})
    }

    const {drum} = hitOf(track, v)
    const tagged = drumName(v.drum)
    if (tagged) r.tagged++
    else if (drum) r.inferred++
    if (v.drum !== undefined && !tagged) warn('Invalid drum tag. Use ' + Object.keys(COARSE).join(', ') + '.')
    else if (!drum && (kit.test(track) || kit.test(sound) || v.drumRoll !== undefined || v.drumSteps !== undefined))
      warn('Possible unrecognized drum. Tag each cut with drum and map any extra strokes with drumSteps.')

    const steps = v.drumSteps
    if (steps !== undefined) {
      if (!Array.isArray(steps) || !steps.length || steps.length > 32)
        warn('Use 1–32 equal subdivisions in drumSteps.')
      else {
        if (!tagged || steps[0] !== v.drum) warn('Set drum to the first stroke of drumSteps.')
        for (let i = 1; i < steps.length; i++) {
          if (drumName(steps[i])) r.extraSteps++
          else if (steps[i] !== null) warn('Use a drum tag or null for each drumSteps entry.')
        }
      }
    }

    const index = v.drumRoll
    const gap = seconds - r.previous
    r.previous = seconds
    if (index === undefined) {
      r.lastIndex = -1
      r.rapid = drum && gap > 0 && gap < .06 ? r.rapid + 1 : drum ? 1 : 0
      if (r.rapid === 4) warn('Fast hits may lose stick movements. For a roll set drumRoll to 0, 1, 2…')
      return
    }
    r.rapid = 0
    if (!Number.isSafeInteger(index) || index < 0) {
      warn('Use a nonnegative integer for drumRoll.')
      return
    }
    if (index !== 0 && index !== r.lastIndex + 1 && !(from > 0 && r.notes === 1))
      warn('Start drumRoll at 0 and increment once per stroke.')
    if (index === 0 && r.lastIndex === 0 && gap > 0 && gap < .06)
      warn('Consecutive roll strokes both use index 0. Increment drumRoll to alternate hands.')
    if (index === 0 || r.lastIndex + 1 !== index) r.run = 0
    r.lastIndex = index
    if (!r.run) r.start = bar
    r.rollHits++
    if (++r.run > r.longestRoll) {
      r.longestRoll = r.run
      r.rollBar = r.start
    }
  }

  function result() {
    const tracks = Array.from(rows.values(), ({track, notes, tagged, inferred, extraSteps, rollHits, longestRoll, rollBar}) =>
      ({track, notes, tagged, inferred, extraSteps, rollHits, longestRoll, rollBar: rollBar || null}))
    return {tracks, flags: [...flags.values()]}
  }
  return {add, result}
}
