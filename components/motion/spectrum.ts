// SPDX-License-Identifier: AGPL-3.0-or-later
export type {Spectrum} from '../../lib/scene'

// The analyser's byte magnitudes are logarithmic. Reject the noise floor,
// then soften fast attacks and let details settle over a few film frames.
export function followBand(previous: number, energy: number, floor: number, ms: number) {
  const target = Math.min(1, Math.max(0, (energy - floor) / .52))
  const time = target > previous ? 85 : 290
  return target + (previous - target) * Math.exp(-ms / time)
}
