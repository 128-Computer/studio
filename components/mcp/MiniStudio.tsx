'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {onFrame} from '../../lib/audio/frame'
import {HUE} from '../../lib/colors'
import {isGuest} from '../../lib/guest'
import {shareUrl} from '../../lib/share'
import {formatBar, formatTime, lineOf, parseMeta, sectionAt, songFacts, splitTracks} from '../../lib/song/parse'
import {validateSong} from '../../lib/song/validateSong'
import {allUses, bundledPlugins} from '../../lib/extensions/pluginCatalog'
import {addPluginToTrack} from '../../lib/extensions/pluginEdits'
import LiveCover from '../brand/LiveCover'
import Icon from '../Icon'
import styles from './MiniStudio.module.css'

const STARTER_FALLBACK = `// @title First Light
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
chords: note("<[a3,c4,e4,g4] [f3,a3,c4,e4] [d3,f3,a3,c4] [e3,g3,b3,d4]>")
  .s("triangle").lpf(cutoff).lofi(.25).room(.3).gain(.46)

// Sub Bass
bass: note("<a1 f1 d1 e1>").s("sine").lpf(190).gain(.64)
`

type SliderDef = {
  index: number
  label: string
  value: number
  min: number
  max: number
  step: number
  start: number
  end: number
}

function parseSliders(code: string): SliderDef[] {
  const out: SliderDef[] = []
  const re = /(?:(?:const|let|var)\s+([A-Za-z_]\w*)\s*=\s*)?\bslider\(\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*(-?\d+(?:\.\d+)?)\s*)?)?)?\)/g
  let idx = 0
  for (const m of code.matchAll(re)) {
    const full = m[0]
    const callOffset = full.indexOf('slider(')
    const start = (m.index ?? 0) + callOffset
    const end = (m.index ?? 0) + full.length
    const value = Number(m[2])
    const min = m[3] != null ? Number(m[3]) : 0
    const max = m[4] != null ? Number(m[4]) : Math.max(1, value * 2)
    const step = m[5] != null ? Number(m[5]) : (max - min <= 2 ? 0.01 : 1)
    if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) continue
    out.push({
      index: idx,
      label: m[1] ? m[1].replace(/_/g, ' ') : `Macro ${idx + 1}`,
      value,
      min,
      max,
      step,
      start,
      end,
    })
    idx++
  }
  return out
}

function canRunUntrusted() {
  if (typeof location === 'undefined') return false
  if (isGuest() || location.origin === 'null' || location.hostname === 'play.128.computer') return true
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1'
}

export default function MiniStudio() {
  const [initialCode, setInitialCode] = useState(STARTER_FALLBACK)
  const [code, setCode] = useState(STARTER_FALLBACK)
  const [draft, setDraft] = useState(STARTER_FALLBACK)
  const [approvalUrl, setApprovalUrl] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [canMessage, setCanMessage] = useState(false)
  const [viewMode, setViewMode] = useState<'split' | 'tracks' | 'code'>('split')
  const [selected, setSelected] = useState<string | null>(null)
  const [eng, setEng] = useState(engine.getState())
  const [phase, setPhase] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const clockRef = useRef<HTMLSpanElement>(null)
  const meterRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const laneRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const loadedCodeRef = useRef<string>('')
  const sliderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const meta = useMemo(() => parseMeta(code, 'untitled'), [code])
  const tracks = useMemo(() => splitTracks(code), [code])
  const facts = useMemo(() => songFacts(code), [code])
  const sliders = useMemo(() => parseSliders(code), [code])
  const plugins = useMemo(() => bundledPlugins(), [])
  const pluginById = useMemo(() => new Map(plugins.map(p => [p.id, p])), [plugins])
  const uses = useMemo(() => allUses(code), [code])
  const activePlugins = useMemo(() => uses.map(u => pluginById.get(u.id)).filter(Boolean), [uses, pluginById])
  const activePacks = useMemo(() => uses.filter(u => !pluginById.has(u.id)).map(u => u.id), [uses, pluginById])
  const effectChoices = useMemo(
    () => plugins.filter(p => (p.provides?.functions?.length ?? 0) > 0 && !(p.instruments?.length)),
    [plugins],
  )

  const edited = code !== initialCode || draft !== initialCode
  const dirty = draft !== code

  const postParent = useCallback((payload: Record<string, unknown>) => {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage(payload, '*')
    }
  }, [])

  // Override studio full-window body styles so Mini Studio sizes & themes cleanly inside MCP iframes
  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.theme = theme
    document.documentElement.style.height = 'auto'
    document.body.style.height = 'auto'
    document.body.style.overflow = 'visible'
    document.body.style.background = 'transparent'
  }, [theme])

  // Auto-resize observer for seamless inline MCP App height
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let frame = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const h = Math.ceil(el.getBoundingClientRect().height)
        if (h > 0) postParent({type: '128:mcp-resize', height: h})
      })
    })
    ro.observe(el)
    return () => { cancelAnimationFrame(frame); ro.disconnect() }
  }, [postParent])

  useEffect(() => engine.subscribe(() => setEng(engine.getState())), [])

  const loadIntoEngine = useCallback(async (source: string, autoStart = false) => {
    if (!canRunUntrusted()) {
      setError('Audio preview runs on play.128.computer.')
      setPhase('error')
      return false
    }
    const check = await validateSong(source, 'mini-studio')
    if (!check.ok) {
      setError(check.errors.join('\n'))
      setPhase('error')
      return false
    }
    setError(null)
    setPhase('loading')
    try {
      const parsed = parseMeta(source, 'untitled')
      await engine.load(source, {bars: parsed.bars || 16})
      loadedCodeRef.current = source
      setPhase('ready')
      if (autoStart && !engine.getState().playing) await engine.play()
      return true
    } catch (e) {
      setError(String((e as Error)?.message ?? e))
      setPhase('error')
      return false
    }
  }, [])

  // Receive song + host context from the outer ui://128-computer/mini-studio-v1.html MCP App bridge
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
        const nextCode = typeof msg.code === 'string' && msg.code.trim() ? msg.code : null
        if (typeof msg.approvalUrl === 'string') setApprovalUrl(msg.approvalUrl)
        if (typeof msg.previewUrl === 'string') setPreviewUrl(msg.previewUrl)
        if (nextCode) {
          const check = await validateSong(nextCode, 'mcp-song')
          if (!check.ok) {
            setError(check.errors.join('\n'))
            setInitialCode(nextCode)
            setCode(nextCode)
            setDraft(nextCode)
            setPhase('error')
            return
          }
          setError(null)
          setInitialCode(nextCode)
          setCode(nextCode)
          setDraft(nextCode)
          loadedCodeRef.current = ''
          if (engine.getState().playing) engine.stop()
          setPhase('idle')
        }
      }
    }
    window.addEventListener('message', onMessage)
    postParent({type: '128:mcp-ready'})
    return () => window.removeEventListener('message', onMessage)
  }, [postParent])

  // Live 60fps meter + playhead animation while playing
  useEffect(() => {
    if (!eng.playing) return
    const bars = meta.bars || 16
    const bpm = meta.bpm || 120
    return onFrame(() => {
      const pos = engine.position()
      if (clockRef.current) {
        clockRef.current.textContent = `Bar ${formatBar(pos % bars)} · ${formatTime((pos % bars) * 240 / bpm)}`
      }
      const p = String(Math.max(0, Math.min(1, (pos % bars) / bars)))
      for (const [id, lane] of Object.entries(laneRefs.current)) {
        if (lane) {
          lane.style.setProperty('--playhead', p)
          lane.style.setProperty('--playing-alpha', '1')
        }
        const meter = meterRefs.current[id]
        if (meter) {
          const [l, r] = engine.trackPeaks(id)
          const pct = Math.round(18 + Math.min(1, Math.sqrt(Math.max(l, r)) * 1.55) * 82)
          meter.style.setProperty('--level', pct + '%')
        }
      }
    })
  }, [eng.playing, meta.bars, meta.bpm])

  async function togglePlay() {
    if (phase === 'loading') return
    const target = dirty ? draft : code
    if (dirty) setCode(draft)
    if (loadedCodeRef.current !== target || phase === 'idle' || phase === 'error') {
      await loadIntoEngine(target, true)
      return
    }
    engine.toggle()
  }

  async function runDraft() {
    const check = await validateSong(draft, 'edit')
    if (!check.ok) {
      setError(check.errors.join('\n'))
      return
    }
    setError(null)
    setCode(draft)
    if (eng.playing || loadedCodeRef.current) {
      await loadIntoEngine(draft, eng.playing)
    }
  }

  function onSliderChange(s: SliderDef, rawVal: number) {
    const decimals = (String(s.step).split('.')[1] ?? '').length
    const formatted = decimals > 0 ? rawVal.toFixed(decimals) : String(Math.round(rawVal))
    const call = code.slice(s.start, s.end)
    const updatedCall = call.replace(/^slider\(\s*-?\d+(?:\.\d+)?/, `slider(${formatted}`)
    const next = code.slice(0, s.start) + updatedCall + code.slice(s.end)
    setCode(next)
    setDraft(next)
    if (eng.playing || loadedCodeRef.current) {
      if (sliderTimerRef.current) clearTimeout(sliderTimerRef.current)
      sliderTimerRef.current = setTimeout(() => { void loadIntoEngine(next, eng.playing) }, 70)
    }
  }

  function selectTrack(id: string) {
    setSelected(id)
    const t = tracks.find(x => x.id === id)
    if (!t) return
    const startLine = lineOf(code, t.start)
    const endLine = lineOf(code, t.end)
    postParent({
      type: '128:mcp-context',
      track: t.name,
      trackId: t.id,
      title: meta.title,
      bpm: meta.bpm,
      lines: `${startLine}–${endLine}`,
      snippet: code.slice(t.start, t.end).trim().slice(0, 600),
    })
    if (editorRef.current && viewMode !== 'tracks') {
      editorRef.current.focus({preventScroll: true})
      editorRef.current.setSelectionRange(t.start, Math.min(t.end, draft.length))
      editorRef.current.scrollTop = Math.max(0, (startLine - 2) * 18)
    }
  }

  async function addEffect(pluginId: string) {
    if (!pluginId) return
    const manifest = pluginById.get(pluginId)
    const targetTrack = tracks.find(t => t.id === selected) ?? tracks[0]
    if (!manifest || !targetTrack) return
    const fn = manifest.provides?.functions?.[0]
    const next = addPluginToTrack(code, targetTrack, manifest, fn, meta, plugins)
    if (!next || next === code) return
    setCode(next)
    setDraft(next)
    if (eng.playing || loadedCodeRef.current) await loadIntoEngine(next, eng.playing)
  }

  async function openInFullStudio() {
    const activeCode = dirty ? draft : code
    let url = !edited && approvalUrl ? approvalUrl : !edited && previewUrl ? previewUrl : ''
    if (!url) url = await shareUrl(activeCode, meta.title || 'Song', 'https://128.computer')
    postParent({type: '128:mcp-open', url})
  }

  const anySolo = Object.values(eng.mix ?? {}).some(m => m?.solo)
  const activeSection = sectionAt(meta, eng.playing ? engine.position() % (meta.bars || 16) : 0)
  const selectedTrack = tracks.find(t => t.id === selected) ?? tracks[0]
  const totalClock = formatTime((meta.bars || 16) * 240 / (meta.bpm || 120))

  function trackPlugins(start: number, end: number) {
    const slice = code.slice(start, end)
    const hits: string[] = []
    for (const p of plugins) {
      const fns = p.provides?.functions ?? []
      const snds = p.provides?.sounds ?? []
      if (fns.some(fn => new RegExp(`\\.${fn}\\s*\\(`).test(slice)) || snds.some(sn => slice.includes(sn))) {
        hits.push(p.name || p.id)
      }
    }
    return hits.slice(0, 3)
  }

  return <div ref={rootRef} className={styles.shell} data-theme={theme} data-mcp-studio="ready">
    <header className={styles.head}>
      <div className={styles.coverWrap}>
        <LiveCover song={meta} playing={eng.playing}/>
      </div>
      <div className={styles.titleCol}>
        <div className={styles.titleRow}>
          <strong title={meta.title}>{meta.title || 'Untitled'}</strong>
          {edited && <span className={styles.editedBadge}>Edited</span>}
        </div>
        <div className={styles.metaLine}>
          {[meta.genre, `${meta.bpm} BPM`, meta.key, `${meta.bars} bars`, meta.by && `by ${meta.by}`].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div className={styles.transport}>
        <button type="button" className={styles.playBtn} onClick={() => void togglePlay()} disabled={phase === 'loading'}>
          {phase === 'loading'
            ? <><i className={styles.spin} aria-hidden="true"/>Loading</>
            : <><Icon name={eng.playing ? 'pause' : 'play'} size={13}/>{eng.playing ? 'Pause' : 'Play'}</>}
        </button>
        {eng.playing && <button type="button" className={styles.iconBtn} title="Stop" aria-label="Stop" onClick={() => engine.stop()}>
          <Icon name="stop" size={13}/>
        </button>}
        <span ref={clockRef} className={styles.clock}>
          Bar 001.1 · 0:00 / {totalClock}
        </span>
        <button type="button" className={styles.openStudioBtn} onClick={() => void openInFullStudio()}>
          Open in 128.computer ↗
        </button>
      </div>
    </header>

    <div className={styles.subbar}>
      <div className={styles.sections} role="group" aria-label="Song sections">
        {meta.sections.map(s => (
          <button
            key={`${s.bar}-${s.name}`}
            type="button"
            className={styles.sectionPill}
            data-active={activeSection?.bar === s.bar}
            onClick={() => { if (loadedCodeRef.current) engine.seek(s.bar) }}
            title={`Jump to bar ${s.bar + 1}`}
          >
            {s.name} · {s.bar + 1}
          </button>
        ))}
      </div>
      <div className={styles.viewModes} role="group" aria-label="Mini studio view">
        {([['split', 'Tracks + Code'], ['tracks', 'Tracks'], ['code', 'Code']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={styles.viewMode}
            aria-pressed={viewMode === id}
            onClick={() => setViewMode(id)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>

    {(activePlugins.length > 0 || activePacks.length > 0 || sliders.length > 0 || tracks.length > 0) && (
      <div className={styles.rack} aria-label="Plugins and macro controls">
        <div className={styles.rackRow}>
          <span className={styles.rackLabel}>Plugins &amp; Sounds</span>
          {activePlugins.map(p => (
            <span key={p.id} className={`${styles.chip} ${styles.chipPlugin}`} title={p.description}>
              <Icon name="plug" size={11}/>{p.name}
            </span>
          ))}
          {activePacks.map(id => (
            <span key={id} className={styles.chip}>
              <Icon name="wave2" size={11}/>{id}
            </span>
          ))}
          {activePlugins.length === 0 && activePacks.length === 0 && (
            <span className={styles.chip}>Built-in synths &amp; drums</span>
          )}
          {selectedTrack && effectChoices.length > 0 && (
            <select
              aria-label={`Add effect plugin to ${selectedTrack.name}`}
              className={styles.addFxSelect}
              value=""
              onChange={e => { void addEffect(e.target.value); e.target.value = '' }}
            >
              <option value="">+ Effect on {selectedTrack.name}…</option>
              {effectChoices.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
        </div>
        {sliders.length > 0 && (
          <div className={styles.sliders}>
            {sliders.map(s => (
              <label key={s.index} className={styles.sliderItem}>
                <span>{s.label}</span>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.value}
                  onChange={e => onSliderChange(s, Number(e.target.value))}
                />
                <code>{s.value}</code>
              </label>
            ))}
          </div>
        )}
      </div>
    )}

    {viewMode !== 'code' && (
      <div className={styles.tracks} role="list" aria-label="Tracks">
        {tracks.map((t, idx) => {
          const fact = facts.tracks[idx]
          const color = HUE[t.hue as keyof typeof HUE] || '#0a84ff'
          const mix = eng.mix?.[t.id]
          const isSolo = !!mix?.solo
          const isMuted = !!mix?.mute || t.muted
          const dim = isMuted || (anySolo && !isSolo)
          const fx = trackPlugins(t.start, t.end)
          const gainPct = Math.round((mix?.gain ?? 1) * 100)
          return (
            <div
              key={t.id}
              role="listitem"
              data-track-id={t.id}
              data-selected={selected === t.id}
              data-dim={dim}
              className={styles.trackRow}
              style={{'--track-color': color} as React.CSSProperties}
              onClick={() => selectTrack(t.id)}
            >
              <div className={styles.trackIdentity}>
                <div className={styles.meterBar} aria-hidden="true">
                  <div ref={el => { meterRefs.current[t.id] = el }} className={styles.meterFill}/>
                </div>
                <div className={styles.trackText}>
                  <span className={styles.trackName}>{t.name}</span>
                  <div className={styles.trackTags}>
                    {fx.map(name => <span key={name} className={`${styles.trackTag} ${styles.trackTagFx}`}>{name}</span>)}
                    {(fact?.sounds ?? []).slice(0, 3).map(s => <span key={s} className={styles.trackTag}>{s}</span>)}
                  </div>
                </div>
              </div>

              <div ref={el => { laneRefs.current[t.id] = el }} className={styles.patternLane} aria-hidden="true">
                {[...(fact?.steps ?? '1000100010001000')].map((on, stepIdx) => (
                  <i key={stepIdx} className={styles.stepTick} data-on={on === '1'}/>
                ))}
                <span className={styles.lanePlayhead}/>
              </div>

              <div className={styles.trackControls} onClick={e => e.stopPropagation()}>
                <button
                  type="button"
                  className={styles.smBtn}
                  data-solo={isSolo}
                  aria-pressed={isSolo}
                  title={isSolo ? `Unsolo ${t.name}` : `Solo ${t.name}`}
                  onClick={() => engine.setMix(t.id, {solo: !isSolo})}
                >
                  S
                </button>
                <button
                  type="button"
                  className={styles.smBtn}
                  data-mute={!!mix?.mute}
                  aria-pressed={!!mix?.mute}
                  title={mix?.mute ? `Unmute ${t.name}` : `Mute ${t.name}`}
                  onClick={() => engine.setMix(t.id, {mute: !mix?.mute})}
                >
                  M
                </button>
                <input
                  type="range"
                  aria-label={`${t.name} volume`}
                  className={styles.gainInput}
                  min={0}
                  max={130}
                  value={gainPct}
                  onChange={e => engine.setMix(t.id, {gain: Number(e.target.value) / 100})}
                />
              </div>
            </div>
          )
        })}
      </div>
    )}

    {viewMode !== 'tracks' && (
      <section className={styles.editorSection} aria-label="Underlying Strudel code">
        <div className={styles.editorBar}>
          <span>
            {selectedTrack
              ? <>Selected: <span className={styles.editorFocus}>{selectedTrack.name}</span> · lines {lineOf(code, selectedTrack.start)}–{lineOf(code, selectedTrack.end)}</>
              : 'Strudel code'}
          </span>
          {canMessage && selectedTrack && (
            <button
              type="button"
              className={styles.smallBtn}
              onClick={() => postParent({type: '128:mcp-ask', prompt: `Refine the ${selectedTrack.name} track (${selectedTrack.id}) in "${meta.title}".`})}
            >
              Ask AI about {selectedTrack.name}
            </button>
          )}
          <span className={styles.editorSpacer}/>
          {edited && (
            <button
              type="button"
              className={styles.smallBtn}
              onClick={() => {
                setDraft(initialCode)
                setCode(initialCode)
                setError(null)
                if (eng.playing) void loadIntoEngine(initialCode, true)
              }}
            >
              Reset
            </button>
          )}
          <button
            type="button"
            className={styles.smallBtn}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft)
                setCopied(true)
                setTimeout(() => setCopied(false), 1400)
              } catch {}
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            className={`${styles.smallBtn} ${styles.runBtn}`}
            disabled={!dirty && !error}
            onClick={() => void runDraft()}
          >
            Run ⌘↵
          </button>
        </div>
        <textarea
          ref={editorRef}
          className={styles.codeArea}
          aria-label="Strudel song code"
          spellCheck={false}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              void runDraft()
            }
          }}
        />
        {error && <div role="alert" className={styles.errorBanner}>{error}</div>}
      </section>
    )}
  </div>
}
