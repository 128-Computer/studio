'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Studio preferences kept in this browser.
import {useSyncExternalStore} from 'react'

const KEY = '128.settings'
const DEFAULTS = {volume: 1, agentCursor: true, agentToasts: true, reduceMotion: false, theme: 'auto' as 'auto' | 'light' | 'dark'}
const subs = new Set<() => void>()
let cache = null

export function getSettings() {
  if (cache) return cache
  try { cache = {...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY))} } catch { cache = {...DEFAULTS} }
  return cache
}
export function setSetting(name, value) {
  cache = {...getSettings(), [name]: value}
  try { localStorage.setItem(KEY, JSON.stringify(cache)) } catch {}
  if (name === 'theme') (window as any).__theme128?.()
  for (const fn of subs) fn()
}
const server = () => DEFAULTS
export const useSettings = () => useSyncExternalStore(fn => { subs.add(fn); return () => { subs.delete(fn) } }, getSettings, server)
