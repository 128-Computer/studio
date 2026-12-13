'use client'
import {useLayoutEffect, useState} from 'react'

// True on phone-sized screens. Matches the CSS breakpoint in globals.css.
export const NARROW = '(max-width: 760px)'
export function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    const m = matchMedia(NARROW)
    const on = () => setNarrow(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return narrow
}
