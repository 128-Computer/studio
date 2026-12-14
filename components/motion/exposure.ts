// SPDX-License-Identifier: AGPL-3.0-or-later
// Smooth ramps between arrangement cues without a change in velocity at a key.
export function exposure(curve: [number, number][], bar: number) {
  if (!curve.length) return 0
  if (bar <= curve[0][0]) return curve[0][1]
  for (let i=1; i<curve.length; i++) {
    const [end,b] = curve[i]
    if (bar > end) continue
    const [start,a] = curve[i-1]
    const u = (bar-start)/(end-start)
    return a + (b-a)*u*u*(3-2*u)
  }
  return curve[curve.length-1][1]
}
