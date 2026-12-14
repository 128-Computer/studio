// SPDX-License-Identifier: AGPL-3.0-or-later
// Both units use a zero-based start and an exclusive end. Only the bar
// input displays the start as one-based, so bars 4–4 mean [3, 4).
export type Range = {from: number, to: number}
export type Selection = Range & {unit: 'bars' | 'seconds'}

export function initialClip(bars: number, loop: number[] | null, position: number): Selection {
  const from = Math.max(0, Math.min(bars - 1, Math.floor(loop?.[0] ?? position)))
  const to = Math.min(bars, Math.max(from + 1, Math.ceil(loop?.[1] ?? from + 8)))
  return {unit: 'bars', from, to}
}

export function barRange(selection: Selection, bpm: number): Range {
  if (selection.unit === 'bars') return {from: selection.from, to: selection.to}
  return {from: selection.from * bpm / 240, to: selection.to * bpm / 240}
}

export function timeClip(start: number, length: number, duration: number): Selection {
  const last = Math.max(1, Math.round(duration * 10))
  const ticks = Math.min(last, Math.max(1, Math.round(length * 10)))
  const first = Math.max(0, Math.min(Math.round(start * 10), last - ticks))
  return {unit: 'seconds', from: first / 10, to: (first + ticks) / 10}
}

// Recover bar boundaries rounded to the nearest tenth when switching units.
// For other timestamps, include every bar the clip touches.
export function enclosingBars(start: number, end: number, per: number, count: number): Selection {
  const from = Math.min(count - 1, Math.floor((start + .050001) / per))
  const to = Math.min(count, Math.ceil((end - .050001) / per))
  return {unit: 'bars', from, to: Math.max(from + 1, to)}
}

export function validClip({from, to, unit}: Selection, limit: number) {
  return from >= 0 && from < to && to <= limit &&
    (unit === 'seconds' || (Number.isInteger(from) && Number.isInteger(to)))
}

// Offline scheduling uses whole bars. Render the enclosing bars plus
// release pre-roll, then trim the PCM to the exact requested edit.
export function renderWindow({from, to}: Range) {
  return {from: Math.max(0, Math.floor(from) - 2), to: Math.ceil(to)}
}
