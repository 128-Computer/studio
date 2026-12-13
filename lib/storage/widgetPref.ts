'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// Whether the editor draws Strudel's inline widgets (slider faders, piano
// rolls, scopes). Off by default: the code editor shows code.
import {useSyncExternalStore} from 'react'

const KEY = '128.widgets'
const subs = new Set<() => void>()
let on = null
const read = () => { if (on == null) { try { on = localStorage.getItem(KEY) === '1' } catch { on = false } } return on }

export function setShowWidgets(v) {
  on = !!v
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch {}
  for (const fn of subs) fn()
}
// Code that has something for the toggle to draw.
export const hasWidgets = code => /\bslider\(|\._(pianoroll|punchcard|scope|tscope|fscope|spiral|pitchwheel|spectrum)\(/.test(code)

export const toggleShowWidgets = () => setShowWidgets(!read())
export const useShowWidgets = () => useSyncExternalStore(fn => { subs.add(fn); return () => { subs.delete(fn) } }, read, () => false)
