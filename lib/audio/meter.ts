// SPDX-License-Identifier: AGPL-3.0-or-later
// Peak meter ballistics on a dBFS scale: instant attack, a 13.3 dB/s fall
// (IEC 60268-10 type I), a 1.5 s peak hold, and a clip latch at 0 dBFS.
export const FLOOR = -60, CEIL = 6
const FALL = 13.3, HOLD = 1.5

export const toDb = v => v > 1e-6 ? 20 * Math.log10(v) : -Infinity
export const dbPos = db => Math.max(0, Math.min(1, (db - FLOOR) / (CEIL - FLOOR)))
export const formatDb = db => !Number.isFinite(db) || db < FLOOR ? '−∞' : (db > 0 ? '+' : db < 0 ? '−' : '') + Math.abs(db).toFixed(1)

export function createMeter(channels = 2) {
  return {level: Array(channels).fill(-Infinity), hold: Array(channels).fill(-Infinity), holdAt: Array(channels).fill(0), max: -Infinity, clip: false, at: 0}
}

export function stepMeter(m, peaks, now = performance.now() / 1000) {
  const dt = m.at ? Math.min(.25, now - m.at) : 0
  m.at = now
  peaks.forEach((p, c) => {
    const db = toDb(p)
    m.level[c] = db >= m.level[c] ? db : Math.max(db, m.level[c] - FALL * dt)
    if (db >= m.hold[c]) { m.hold[c] = db; m.holdAt[c] = now }
    else if (now - m.holdAt[c] > HOLD) m.hold[c] = Math.max(m.level[c], m.hold[c] - FALL * 2 * dt)
    if (db > m.max) m.max = db
    if (p >= 1) m.clip = true
  })
  return m
}

export function resetMeter(m) { m.max = -Infinity; m.clip = false }

export function paintMeter(el, m) {
  if (!el) return
  m.level.forEach((db, c) => {
    el.style.setProperty(`--m${c}`, (dbPos(db) * 100).toFixed(1) + '%')
    el.style.setProperty(`--h${c}`, m.hold[c] > FLOOR ? (dbPos(m.hold[c]) * 100).toFixed(1) + '%' : '-9999px')
  })
  const clip = m.clip ? '1' : ''
  if (el.dataset.clip !== clip) el.dataset.clip = clip
}
