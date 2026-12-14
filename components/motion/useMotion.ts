'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useMemo, useSyncExternalStore} from 'react'
import type {Hit} from '../../lib/contracts'
import type {Spectrum} from './spectrum'
import {listen} from './bus'

const query = '(prefers-reduced-motion: reduce)'
function watch(change: () => void) {
  const media = matchMedia(query)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const reduced = () => matchMedia(query).matches
const still = () => true
export const useReducedMotion = () => useSyncExternalStore(watch, reduced, still)

export type Parts = Record<string, SVGElement[]>
export type Reaction = (parts: Parts, kind: string, count: number, detail?: string | boolean, hit?: Hit, spectrum?: Readonly<Spectrum>) => void

// A sticker's white cut line and its ink mount the same named parts twice.
// Register every instance, including when React reuses a scene after a seek.
function registry() {
  const map: Parts = Object.create(null)
  const parts = new Proxy(map, {get: (obj, key: string) => obj[key] ?? []})
  const reg = (name: string) => (el: SVGElement | null) => {
    if (!el) return
    const group = map[name] ??= []
    group.push(el)
    return () => {
      const index = group.indexOf(el)
      if (index >= 0) group.splice(index, 1)
    }
  }
  return {reg, parts}
}

export function useMotion(react: Reaction, live: boolean) {
  const {reg, parts} = useMemo(registry, [])
  const quiet = useReducedMotion()
  const active = live && !quiet && !!react
  useEffect(() => {
    if (!active) return
    const off = listen((kind, count, detail, hit, spectrum) => react(parts, kind, count, detail, hit, spectrum))
    return () => {
      off()
      for (const group of Object.values(parts)) for (const el of group) {
        for (const a of el.getAnimations()) a.cancel()
        el.style.rotate = el.style.scale = el.style.translate = ''
      }
    }
  }, [active, parts, react])
  return {reg, active}
}
