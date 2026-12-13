import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {readAnalysis, writeAnalysis, whenIdle} from '../../lib/arrangeCache'
import {parseMeta, splitTracks} from '../../lib/song/parse'
import {analyze, analyzeSteps} from './analyzeTrack'

// Keep object identity for unchanged tracks so their rows don't re-render.
function keepSame(prev, out) {
  let same = Object.keys(prev).length === Object.keys(out).length
  for (const k in out) if (prev[k] !== out[k]) same = false
  return same ? prev : out
}

// Share one idle analysis across arrangement and mixer. Always use the last
// evaluated source for track offsets, even if a newer draft has syntax errors.
type Input = {
  slug: string, code: string, evaluated: string | null, enabled: boolean
  meta: ReturnType<typeof parseMeta>, tracks: ReturnType<typeof splitTracks>
}
export function useTrackAnalysis(draft: Input) {
  const {slug, evaluated, enabled} = draft
  const code = evaluated ?? draft.code
  const dirty = evaluated != null && evaluated !== draft.code
  const previous = useMemo(() => dirty && enabled
    ? {meta: parseMeta(code, slug), tracks: splitTracks(code)} : null, [dirty, enabled, code, slug])
  const {meta, tracks} = previous ?? draft
  const byId = useMemo(() => Object.fromEntries(tracks.map(t => [t.id, t])), [tracks])
  const ids = useMemo(() => evaluated != null && enabled ? engine.trackIds() : [], [evaluated, enabled, slug])
  const [analysis, setAnalysis] = useState<Record<string, ReturnType<typeof analyze>>>({})
  const cache = useRef(new Map())
  useLayoutEffect(() => {
    cache.current.clear()
    setAnalysis({})
  }, [slug])
  // Code above the first track (tempo, shared helpers) can change any track.
  const evaluatedPreamble = (evaluated ?? '').slice(0, tracks[0]?.start ?? 0)
  // Regions from an earlier load of this exact code paint before Strudel is ready.
  useLayoutEffect(() => {
    if (!enabled || evaluated != null) return
    const hit = readAnalysis(slug, code, meta.bars)
    if (hit) setAnalysis(prev => keepSame(prev, hit))
  }, [enabled, slug, code, evaluated == null]) // eslint-disable-line react-hooks/exhaustive-deps
  // Analyse tracks in idle time so the window stays responsive, and show
  // them all at once when done instead of row by row.
  useEffect(() => {
    if (!enabled || evaluated == null) return
    const sectionKey = meta.sections.map(x => x.bar).join(',')
    const keyOf = id => {
      const t = byId[id]
      const text = t?.start != null ? code.slice(t.start, t.end) : ''
      // Reuse the last result when the track's code and the song shape are unchanged.
      return [text, t?.start + '|' + text + '|' + meta.bars + '|' + sectionKey + '|' + evaluatedPreamble]
    }
    const active = new Set(ids)
    for (const id of cache.current.keys()) if (!active.has(id)) cache.current.delete(id)
    const stored = readAnalysis(slug, evaluated, meta.bars)
    if (stored && ids.every(id => stored[id])) {
      for (const id of ids) cache.current.set(id, {key: keyOf(id)[1], value: stored[id]})
      setAnalysis(prev => keepSame(prev, stored))
      return
    }
    let i = 0, cancel = null
    let work: ReturnType<typeof analyzeSteps> | null = null
    let key: string
    const next = Object.create(null)
    const step = deadline => {
      const t0 = performance.now()
      do {
        const id = ids[i]
        try {
          if (!work) {
            const [text, cacheKey] = keyOf(id)
            key = cacheKey
            const hit = cache.current.get(id)
            if (hit?.key === key) next[id] = hit.value
            else work = analyzeSteps(engine.getTrackPattern(id, true), meta, text)
          }
          if (work) {
            const result = work.next()
            if (!result.done) continue
            next[id] = result.value
            cache.current.set(id, {key, value: result.value})
          }
        } catch { next[id] = {regions: []} }
        work = null
        i++
      } while (i < ids.length && performance.now() - t0 < 5 && (deadline.didTimeout || deadline.timeRemaining() > 1))
      if (i < ids.length) { cancel = whenIdle(step); return }
      cancel = null
      if (!performance.getEntriesByName('128:arrange-ready').length) performance.mark('128:arrange-ready')
      setAnalysis(prev => keepSame(prev, next))
      writeAnalysis(slug, evaluated, meta.bars, next)
    }
    if (!performance.getEntriesByName('128:arrange-start').length) performance.mark('128:arrange-start')
    if (ids.length) cancel = whenIdle(step)
    else setAnalysis(prev => keepSame(prev, next))
    return () => cancel?.()
  }, [enabled, slug, evaluated, ids, meta.bars, meta.sections]) // eslint-disable-line react-hooks/exhaustive-deps

  return analysis
}
