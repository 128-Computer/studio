'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'
import * as engine from '../../lib/audio/engine'
import {isGuest} from '../../lib/guest'
import {setReferenceSource} from '../../lib/reference'
import {shareUrl} from '../../lib/share'
import {lineOf, parseMeta, splitTracks} from '../../lib/song/parse'
import {validateSong} from '../../lib/song/validateSong'
import {renameSection, renameTrack, duplicateTrack, deleteTrack, parses} from '../../lib/song/edits'
import {addSoundTrack, swapTrackSound} from '../../lib/song/soundEdits'
import {addFreesound} from '../../lib/song/freesoundEdits'
import {bundledPlugins} from '../../lib/extensions/pluginCatalog'
import {addPluginToTrack, instrumentTrack, isInstrument} from '../../lib/extensions/pluginEdits'

export const STARTER_FALLBACK = `// @title First Light
// @genre House
// @bpm 122
// @key A minor
// @bars 16
// @by 128 Computer
// @section 1 Intro
// @section 5 Groove
// @uses lofi tape

setcpm(122/4)

const cutoff = slider(1800, 400, 4800, 50)

// Kick & Percussion
drums: stack(
  s("bd*4").gain(.82),
  s("~ cp ~ cp").gain(.62),
  s("hh*8").gain(".32 .52 .38 .58")
).tape(.22)

// Warm Chords
chords: note("<[a3,c4,e4,g4] [f3,a3,c4,e4] [d3,f3,a3,e4] [e3,g3,b3,d4]>")
  .s("triangle").lpf(cutoff).lofi(.25).room(.3).gain(.46)

// Sub Bass
bass: note("<a1 f1 d1 e1>").s("sine").lpf(190).gain(.64)
`

function canRunUntrusted() {
  if (typeof location === 'undefined') return false
  if (isGuest() || location.origin === 'null' || location.hostname === 'play.128.computer') return true
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1'
}

export function useMcpSong(defaultCode = STARTER_FALLBACK, defaultPluginId = 'tape') {
  const [slug, setSlug] = useState('mcp-1')
  const [pluginId, setPluginId] = useState(defaultPluginId)
  const [initialCode, setInitialCode] = useState(defaultCode)
  const [code, setCodeState] = useState(defaultCode)
  const [evaluated, setEvaluated] = useState<string | null>(null)
  const [error, setError] = useState<any>(null)
  const [selected, setSelectedState] = useState<string | null>(null)
  const [approvalUrl, setApprovalUrl] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [canMessage, setCanMessage] = useState(false)
  const [eng, setEng] = useState(engine.getState())

  const codeRef = useRef(code)
  codeRef.current = code
  const seqRef = useRef(1)
  const liveTimer = useRef(0)

  const setCode = useCallback((next: string | ((prev: string) => string)) => {
    setCodeState(prev => {
      const resolved = typeof next === 'function' ? next(prev) : next
      codeRef.current = resolved
      return resolved
    })
  }, [])

  const postParent = useCallback((payload: Record<string, unknown>) => {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage(payload, '*')
    }
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.sidebar = '0'
  }, [theme])

  useEffect(() => engine.subscribe((_, s) => setEng(s)), [])
  useEffect(() => () => clearTimeout(liveTimer.current), [])

  const meta = useMemo(() => parseMeta(code || '', slug), [code, slug])
  const tracks = useMemo(() => splitTracks(code || ''), [code])
  const dirty = evaluated != null && code !== evaluated
  const edited = code !== initialCode
  const live = !dirty && !error

  useEffect(() => {
    return setReferenceSource(() => ({
      title: meta.title || 'Song',
      slug,
      bpm: meta.bpm,
      key: meta.key,
      genre: meta.genre,
      bars: meta.bars,
      by: meta.by,
      code,
      tracks,
    }))
  }, [meta, slug, code, tracks])

  const run = useCallback(async (source = codeRef.current) => {
    if (!canRunUntrusted()) {
      setError('Audio preview runs on play.128.computer.')
      return false
    }
    const check = await validateSong(source, slug)
    if (!check.ok) {
      setError(check.errors.join('\n'))
      return false
    }
    try {
      const m = parseMeta(source, slug)
      const r = await engine.load(source, {bars: Math.max(1, m.bars || 4)})
      if (r?.stale) return true
      setEvaluated(source)
      setError(null)
      return true
    } catch (e) {
      setError(e)
      return false
    }
  }, [slug])

  useEffect(() => {
    void run(codeRef.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    async function onMessage(e: MessageEvent) {
      if (e.source !== window.parent || !e.data || typeof e.data !== 'object') return
      const msg = e.data as Record<string, any>
      if (msg.type === '128:mcp-theme') {
        if (msg.theme === 'light' || msg.theme === 'dark') setTheme(msg.theme)
        return
      }
      if (msg.type === '128:mcp-init') {
        if (msg.theme === 'light' || msg.theme === 'dark') setTheme(msg.theme)
        if (typeof msg.canMessage === 'boolean') setCanMessage(msg.canMessage)
        if (typeof msg.approvalUrl === 'string') setApprovalUrl(msg.approvalUrl)
        if (typeof msg.previewUrl === 'string') setPreviewUrl(msg.previewUrl)
        if (typeof msg.plugin === 'string' && msg.plugin.trim()) setPluginId(msg.plugin.trim())
        const nextCode = typeof msg.code === 'string' && msg.code.trim() ? msg.code : null
        if (nextCode && nextCode !== initialCode) {
          const nextSlug = 'mcp-' + (++seqRef.current)
          if (engine.getState().playing) engine.stop()
          setSlug(nextSlug)
          setInitialCode(nextCode)
          codeRef.current = nextCode
          setCodeState(nextCode)
          setEvaluated(null)
          setSelectedState(null)
          const check = await validateSong(nextCode, nextSlug)
          if (!check.ok) {
            setError(check.errors.join('\n'))
            return
          }
          await run(nextCode)
        }
      }
    }
    window.addEventListener('message', onMessage)
    postParent({type: '128:mcp-ready'})
    return () => window.removeEventListener('message', onMessage)
  }, [initialCode, postParent, run])

  const onLive = useCallback(() => {
    clearTimeout(liveTimer.current)
    liveTimer.current = window.setTimeout(() => { void run(codeRef.current) }, 90)
  }, [run])

  const applyCode = useCallback(async (next: string, {done, undo}: {done?: string, undo?: boolean} = {}) => {
    const prev = codeRef.current
    if (next === prev) return true
    if (!(await parses(next))) {
      toast.error("That edit would break the code, so it wasn't made")
      return false
    }
    codeRef.current = next
    setCodeState(next)
    if (!(await run(next))) {
      codeRef.current = prev
      setCodeState(prev)
      void run(prev)
      toast.error('That edit stopped the song from running, so it was undone')
      return false
    }
    if (done) {
      toast(done, undo ? {action: {label: 'Undo', onClick: () => {
        codeRef.current = prev
        setCodeState(prev)
        void run(prev)
      }}} : undefined)
    }
    return true
  }, [run])

  const revert = useCallback(() => {
    codeRef.current = initialCode
    setCodeState(initialCode)
    void run(initialCode)
  }, [initialCode, run])

  const onSelect = useCallback((id: string | null) => {
    setSelectedState(id)
    if (!id) return
    const t = splitTracks(codeRef.current).find(x => x.id === id)
    if (!t) return
    const curMeta = parseMeta(codeRef.current, slug)
    const startLine = lineOf(codeRef.current, t.start)
    const endLine = lineOf(codeRef.current, t.end)
    postParent({
      type: '128:mcp-context',
      track: t.name,
      trackId: t.id,
      title: curMeta.title,
      bpm: curMeta.bpm,
      lines: `${startLine}–${endLine}`,
      snippet: codeRef.current.slice(t.start, t.end).trim().slice(0, 600),
    })
  }, [postParent, slug])

  const openInStudio = useCallback(async () => {
    const activeCode = codeRef.current
    let targetUrl = !edited && approvalUrl ? approvalUrl : !edited && previewUrl ? previewUrl : ''
    if (!targetUrl) targetUrl = await shareUrl(activeCode, meta.title || 'Song', 'https://128.computer')
    postParent({type: '128:mcp-open', url: targetUrl})
  }, [edited, approvalUrl, previewUrl, meta.title, postParent])

  const askAi = useCallback((prompt: string) => {
    postParent({type: '128:mcp-ask', prompt})
  }, [postParent])

  const reportHeight = useCallback((height: number) => {
    postParent({type: '128:mcp-resize', height})
  }, [postParent])

  const actions = useMemo(() => ({
    renameTrack: (t: any, name: string) => applyCode(renameTrack(codeRef.current, t, name)),
    addSound: async (sound: any) => {
      const r = addSoundTrack(codeRef.current, sound)
      if (await applyCode(r.code, {done: `Added ${sound.name}`, undo: true})) onSelect(r.id)
    },
    addFreesound: async (sound: any) => {
      const r = addFreesound(codeRef.current, sound)
      if (!r.added) return r.name
      if (!await applyCode(r.code, {done: `Added ${sound.name}`, undo: true})) return null
      return r.name
    },
    swapSound: async (id: string, sound: any) => {
      const t = splitTracks(codeRef.current).find(x => x.id === id)
      const next = t && swapTrackSound(codeRef.current, t, sound)
      if (next) await applyCode(next, {done: `${t.name} now plays ${sound.name}`, undo: true})
    },
    duplicateTrack: async (t: any) => {
      const d = duplicateTrack(codeRef.current, t)
      if (await applyCode(d.code, {done: `Duplicated ${t.name}`, undo: true})) onSelect(d.id)
    },
    deleteTrack: async (t: any) => {
      if (await applyCode(deleteTrack(codeRef.current, t), {done: `Deleted ${t.name}`, undo: true})) {
        setSelectedState(s => s === t.id ? null : s)
      }
    },
    addPlugin: async (id: string | null, manifest: any, fn?: string) => {
      const curTracks = splitTracks(codeRef.current)
      if (!id && isInstrument(manifest, fn)) {
        const part = instrumentTrack(codeRef.current, manifest, fn, curTracks.map(t => t.id))
        if (await applyCode(part.code, {done: 'Created ' + manifest.name + ' track', undo: true})) onSelect(part.id)
        return
      }
      const targetId = id || selected || curTracks[0]?.id
      const t = curTracks.find(x => x.id === targetId)
      const next = t && addPluginToTrack(
        codeRef.current,
        t,
        manifest,
        fn,
        parseMeta(codeRef.current),
        [...bundledPlugins(), ...engine.loadedPlugins().map(p => p.manifest).filter(Boolean)],
      )
      if (next && next !== codeRef.current) {
        if (await applyCode(next, {done: `Added ${manifest.name} to ${t.name}`, undo: true})) onSelect(t.id)
      }
    },
    renameSection: (bar: number, name: string) => applyCode(renameSection(codeRef.current, bar, name)),
    playFrom: (bar: number) => { engine.seek(bar); void engine.play() },
    loop: (from: number, to: number) => { engine.setLoop([from, to]) },
  }), [applyCode, onSelect, selected])

  return {
    slug,
    pluginId,
    setPluginId,
    code,
    codeRef,
    setCode,
    evaluated,
    meta,
    tracks,
    eng,
    dirty,
    edited,
    live,
    error,
    theme,
    canMessage,
    selected,
    onSelect,
    run,
    onLive,
    applyCode,
    revert,
    openInStudio,
    askAi,
    reportHeight,
    postParent,
    actions,
  }
}
