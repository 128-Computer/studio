'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Embedded 128.computer Studio for MCP Apps (ChatGPT, Claude, Antigravity, VS Code),
// running isolated on play.128.computer/mcp-studio and sharing the real Studio views:
// Toolbar, PluginRackProvider + PluginWindows, VisualView, MixView, CodeView,
// PluginsPanel and SoundsPanel.
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import dynamic from 'next/dynamic'
import {Toaster, toast} from 'sonner'
import * as engine from '../../lib/audio/engine'
import {isGuest} from '../../lib/guest'
import {shareUrl} from '../../lib/share'
import {lineOf, parseMeta, splitTracks} from '../../lib/song/parse'
import {validateSong} from '../../lib/song/validateSong'
import {setMetaField, renameSection, renameTrack, duplicateTrack, deleteTrack, parses} from '../../lib/song/edits'
import {addSoundTrack, swapTrackSound} from '../../lib/song/soundEdits'
import {addFreesound} from '../../lib/song/freesoundEdits'
import {bundledPlugins} from '../../lib/extensions/pluginCatalog'
import {appendDemo} from '../../lib/extensions/pluginDemo'
import {addPluginToTrack, instrumentTrack, isInstrument} from '../../lib/extensions/pluginEdits'
import {useWindows} from '../../lib/extensions/pluginUi'
import {setReferenceSource} from '../../lib/reference'
import {downloadCode} from '../../lib/exportSong'
import {useTrackAnalysis} from '../arrange/useTrackAnalysis'
import VisualView from '../arrange/VisualView'
import MixView from '../mixer/MixView'
import CodeView from '../code/CodeView'
import {PluginRackProvider, PluginWindows} from '../plugins/Rack'
import {SongTransfers} from '../studio/SongDrag'
import Toolbar from '../studio/Toolbar'
import {VIEWS} from '../studio/views'
import {ComposerCredit} from '../brand/ProviderMark'
import {Button, ContextMenuHost} from '../ui'
import styles from './MiniStudio.module.css'

const MasterSheet = dynamic(() => import('../mixer/MasterSheet'))
const SoundsSheet = dynamic(() => import('../studio/SoundsSheet'))
const SoundsPanel = dynamic(() => import('../sounds/SoundsPanel'))
const PluginsPanel = dynamic(() => import('../plugins/PluginsPanel'))
const DemoSheet = dynamic(() => import('../plugins/DemoSheet'))

const MCP_VIEWS = [['split', 'rows', 'Split'], ...VIEWS]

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

function canRunUntrusted() {
  if (typeof location === 'undefined') return false
  if (isGuest() || location.origin === 'null' || location.hostname === 'play.128.computer') return true
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1'
}

export default function MiniStudio() {
  const [slug, setSlug] = useState('mcp-song-1')
  const [initialCode, setInitialCode] = useState(STARTER_FALLBACK)
  const [code, setCodeState] = useState(STARTER_FALLBACK)
  const [evaluated, setEvaluated] = useState<string | null>(null)
  const [error, setError] = useState<any>(null)
  const [status, setStatus] = useState('')
  const [view, setView] = useState<'split' | 'visual' | 'mix' | 'code'>('split')
  const [splitHeight, setSplitHeight] = useState(232)
  const [draggingSplit, setDraggingSplit] = useState(false)
  const [automation, setAutomation] = useState(false)
  const [terminal, setTerminal] = useState(false)
  const [selected, setSelectedState] = useState<string | null>(null)
  const [dock, setDock] = useState<'sounds' | 'plugins' | null>(null)
  const [sheet, setSheet] = useState<'master' | 'sounds' | null>(null)
  const [demoId, setDemoId] = useState('')
  const [approvalUrl, setApprovalUrl] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [canMessage, setCanMessage] = useState(false)
  const [eng, setEng] = useState(engine.getState())

  const codeRef = useRef(code)
  codeRef.current = code
  const seqRef = useRef(1)
  const liveTimer = useRef(0)
  const statusTimer = useRef(0)
  const lastError = useRef<any>(null)
  const pluginWindows = useWindows()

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

  // Sync host theme onto <html> so all 128.computer CSS tokens (--window, --content, --code-bg, etc.) match
  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.sidebar = '0'
  }, [theme])

  // Report ideal inline frame height based on active view and open panels/plugin windows
  useEffect(() => {
    const hasOverlay = Boolean(dock || sheet || demoId || pluginWindows.length > 0)
    const base = view === 'split' ? 620 : view === 'mix' ? 580 : 520
    const height = hasOverlay ? Math.max(base, 650) : base
    postParent({type: '128:mcp-resize', height})
  }, [view, dock, sheet, demoId, pluginWindows.length, postParent])

  useEffect(() => engine.subscribe((_, s) => setEng(s)), [])
  useEffect(() => () => {
    clearTimeout(liveTimer.current)
    clearTimeout(statusTimer.current)
  }, [])

  const say = useCallback((msg: string) => {
    setStatus(msg)
    clearTimeout(statusTimer.current)
    statusTimer.current = window.setTimeout(() => setStatus(''), 4000)
  }, [])

  const meta = useMemo(() => parseMeta(code || '', slug), [code, slug])
  const tracks = useMemo(() => splitTracks(code || ''), [code])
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
  const analysis = useTrackAnalysis({
    slug,
    code,
    meta,
    tracks,
    evaluated,
    enabled: view !== 'code',
  })

  const dirty = evaluated != null && code !== evaluated
  const edited = code !== initialCode
  const live = !dirty && !error

  const run = useCallback(async (source = codeRef.current, quiet = false) => {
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
      const r = await engine.load(source, {bars: m.bars})
      if (r?.stale) return true
      lastError.current = null
      setEvaluated(source)
      setError(null)
      if (!quiet) say('Updated · ' + engine.trackIds().length + ' tracks')
      return true
    } catch (e) {
      lastError.current = e
      setError(e)
      return false
    }
  }, [slug, say])

  // Evaluate initial fallback song on mount so VisualView clips & PluginRack are ready immediately
  useEffect(() => {
    void run(codeRef.current, true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Receive song + host context from the outer ui://128-computer/studio-v2.html MCP App bridge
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
        const nextCode = typeof msg.code === 'string' && msg.code.trim() ? msg.code : null
        if (nextCode && nextCode !== initialCode) {
          const nextSlug = 'mcp-song-' + (++seqRef.current)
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
          await run(nextCode, true)
        }
      }
    }
    window.addEventListener('message', onMessage)
    postParent({type: '128:mcp-ready'})
    return () => window.removeEventListener('message', onMessage)
  }, [initialCode, postParent, run])

  const onLive = useCallback(() => {
    clearTimeout(liveTimer.current)
    liveTimer.current = window.setTimeout(() => { void run(codeRef.current, true) }, 90)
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
    if (!(await run(next, true))) {
      codeRef.current = prev
      setCodeState(prev)
      void run(prev, true)
      toast.error('That edit stopped the song from running, so it was undone')
      return false
    }
    if (done) {
      toast(done, undo ? {action: {label: 'Undo', onClick: () => {
        codeRef.current = prev
        setCodeState(prev)
        void run(prev, true)
      }}} : undefined)
    }
    return true
  }, [run])

  const editMeta = useCallback((key: string, value: string) => applyCode(setMetaField(codeRef.current, key, value)), [applyCode])

  const setBpm = useCallback((bpm: number) => {
    const value = Math.max(40, Math.min(220, Math.round(bpm)))
    let next = codeRef.current.replace(/setcpm\(\s*[\d.]+\s*\/\s*4\s*\)/, `setcpm(${value}/4)`)
    next = next.replace(/^(\/\/\s*@bpm\s+)[\d.]+/m, `$1${value}`)
    if (next === codeRef.current) next = `setcpm(${value}/4)\n` + codeRef.current
    setCode(next)
    void run(next, true)
  }, [setCode, run])

  const toggleLoop = useCallback(() => {
    const s = engine.getState()
    if (s.loop) { engine.setLoop(null); return }
    const pos = engine.position()
    const secs = meta.sections
    if (!secs.length) {
      engine.setLoop([0, meta.bars || 4])
      return
    }
    let i = 0
    secs.forEach((x, k) => { if (x.bar <= pos) i = k })
    const end = secs[i + 1]?.bar ?? meta.bars
    engine.setLoop([secs[i].bar, end])
    say('Looping ' + secs[i].name)
  }, [meta, say])

  const revert = useCallback(() => {
    codeRef.current = initialCode
    setCodeState(initialCode)
    void run(initialCode, false)
  }, [initialCode, run])

  const onSelect = useCallback((id: string | null) => {
    setSelectedState(id)
    if (!id) return
    const t = splitTracks(codeRef.current).find(x => x.id === id)
    if (!t) return
    const currentMeta = parseMeta(codeRef.current, slug)
    const startLine = lineOf(codeRef.current, t.start)
    const endLine = lineOf(codeRef.current, t.end)
    postParent({
      type: '128:mcp-context',
      track: t.name,
      trackId: t.id,
      title: currentMeta.title,
      bpm: currentMeta.bpm,
      lines: `${startLine}–${endLine}`,
      snippet: codeRef.current.slice(t.start, t.end).trim().slice(0, 600),
    })
  }, [postParent, slug])

  const actions = useMemo(() => ({
    renameTrack: (t: any, name: string) => applyCode(renameTrack(codeRef.current, t, name)),
    addSound: async (sound: any) => {
      const r = addSoundTrack(codeRef.current, sound)
      if (await applyCode(r.code, {done: `Added ${sound.name} as a track`, undo: true})) onSelect(r.id)
    },
    addFreesound: async (sound: any) => {
      const r = addFreesound(codeRef.current, sound)
      if (!r.added) { toast(`${sound.name} is already in this song as ${r.call}`); return r.name }
      if (!await applyCode(r.code, {done: `Added ${sound.name}. Play it with ${r.call}`, undo: true})) return null
      return r.name
    },
    swapSound: async (id: string, sound: any) => {
      const t = splitTracks(codeRef.current).find(x => x.id === id)
      const next = t && swapTrackSound(codeRef.current, t, sound)
      if (!next) { toast(`${t?.name ?? id} plays more than one sound, so swap it in the code.`); return }
      await applyCode(next, {done: `${t.name} now plays ${sound.name}`, undo: true})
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
      if (!next) return say('Choose a layer in the rack or edit this source in code.')
      if (next === codeRef.current) return say(manifest.name + ' is already on this track.')
      if (await applyCode(next, {done: `Added ${manifest.name} to ${t.name}`, undo: true})) onSelect(t.id)
    },
    renameSection: (bar: number, name: string) => applyCode(renameSection(codeRef.current, bar, name)),
    playFrom: (bar: number) => { engine.seek(bar); void engine.play() },
    loop: (from: number, to: number, name: string) => { engine.setLoop([from, to]); say('Looping ' + name) },
  }), [applyCode, onSelect, say, selected])

  const openInFullStudio = useCallback(async () => {
    const activeCode = codeRef.current
    let targetUrl = !edited && approvalUrl ? approvalUrl : !edited && previewUrl ? previewUrl : ''
    if (!targetUrl) targetUrl = await shareUrl(activeCode, meta.title || 'Song', 'https://128.computer')
    postParent({type: '128:mcp-open', url: targetUrl})
  }, [edited, approvalUrl, previewUrl, meta.title, postParent])

  const toggleDock = useCallback((panel: 'sounds' | 'plugins', force?: boolean) => {
    setDock(cur => force === false ? (cur === panel ? null : cur) : force === true ? panel : cur === panel ? null : panel)
  }, [])

  const onExport = useCallback((kind: string) => {
    if (kind === 'copy') {
      navigator.clipboard?.writeText(codeRef.current).then(() => say('Copied code')).catch(() => {})
      return
    }
    if (kind === 'js') {
      downloadCode(codeRef.current, meta.title || 'song')
      return
    }
    void openInFullStudio()
  }, [meta.title, openInFullStudio, say])

  const api = useMemo(() => ({
    meta,
    tracks,
    songs: [],
    code,
    slug,
    open: async () => {},
    run: () => run(),
    revert,
    save: openInFullStudio,
    setBpm,
    toggleLoop,
    say,
    copy: () => navigator.clipboard.writeText(codeRef.current),
  }), [meta, tracks, code, slug, run, revert, openInFullStudio, setBpm, toggleLoop, say])

  function startSplitDrag(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    const y0 = e.clientY
    const h0 = splitHeight
    setDraggingSplit(true)
    const move = (ev: PointerEvent) => {
      setSplitHeight(Math.max(136, Math.min(390, Math.round(h0 + (ev.clientY - y0)))))
    }
    const up = () => {
      setDraggingSplit(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const selectedTrack = tracks.find(t => t.id === selected) ?? null

  return (
    <div className={styles.mcpRoot} data-theme={theme} data-mcp-studio="ready">
      <SongTransfers copy={() => {}} guest={true}>
      <div className={'window noSidebar framed' + (dock ? ' soundsOpen' : '')}>
        <div className="sidebar" aria-hidden="true"/>
        <PluginRackProvider code={code} setCode={setCode} onLive={onLive} tracks={tracks} evaluated={evaluated != null}>
          <div className="main">
            <Toolbar
              code={code}
              librarySong={false}
              original={null}
              onOriginal={() => {}}
              onTour={() => {}}
              agentOpen={false}
              setAgentOpen={() => {}}
              notesLabel={null}
              onNotes={() => {}}
              meta={meta}
              edited={edited}
              dirty={dirty}
              eng={eng}
              view={view}
              setView={setView}
              onSidebar={() => {}}
              onRun={() => void run()}
              onRevert={revert}
              onSave={openInFullStudio}
              onHistory={null}
              canSave={false}
              saveTo={null}
              onLoop={toggleLoop}
              onBpm={setBpm}
              onExport={onExport}
              onMeta={editMeta}
              titleEdit={true}
              onDuplicate={openInFullStudio}
              onShare={openInFullStudio}
              agent={null}
              slug={slug}
              dock={dock}
              onDock={toggleDock}
              views={MCP_VIEWS}
              mcpOpenStudio={openInFullStudio}
            />
            <div className="surface">
              {error && (
                <div className="banner error">
                  <pre>{String(error.message ?? error)}</pre>
                  <span className="grow"/>
                  {edited && <Button variant="quiet" onPress={revert}>Revert</Button>}
                </div>
              )}
              {view === 'split' ? (
                <div className={styles.splitWrap}>
                  <div className={styles.splitTop} style={{height: splitHeight}}>
                    <VisualView
                      tourTrack={null}
                      meta={meta}
                      analysis={analysis}
                      automation={automation}
                      setAutomation={setAutomation}
                      tracks={tracks}
                      eng={eng}
                      evaluated={evaluated}
                      selected={selected}
                      onSelect={onSelect}
                      code={code}
                      setCode={setCode}
                      live={live}
                      onRun={() => void run()}
                      onLive={onLive}
                      slug={slug}
                      edit={null}
                      cursor={null}
                      actions={actions}
                    />
                  </div>
                  <div
                    role="separator"
                    aria-orientation="horizontal"
                    aria-label="Resize arrangement and code panes"
                    data-dragging={draggingSplit}
                    className={styles.splitHandle}
                    onPointerDown={startSplitDrag}
                  />
                  <div className={styles.splitBottom}>
                    <CodeView
                      flash={null}
                      code={code}
                      setCode={setCode}
                      tracks={tracks}
                      actions={actions}
                      live={live}
                      eng={eng}
                      selected={selected}
                      onSelect={onSelect}
                      onRun={() => void run()}
                      onLive={onLive}
                      terminal={terminal}
                      onTerminal={setTerminal}
                      terminalFocus={0}
                      api={api}
                    />
                  </div>
                </div>
              ) : view === 'visual' ? (
                <div className="viewPane" data-pane="visual">
                  <VisualView
                    tourTrack={null}
                    meta={meta}
                    analysis={analysis}
                    automation={automation}
                    setAutomation={setAutomation}
                    tracks={tracks}
                    eng={eng}
                    evaluated={evaluated}
                    selected={selected}
                    onSelect={onSelect}
                    code={code}
                    setCode={setCode}
                    live={live}
                    onRun={() => void run()}
                    onLive={onLive}
                    slug={slug}
                    edit={null}
                    cursor={null}
                    actions={actions}
                  />
                </div>
              ) : view === 'mix' ? (
                <div className="viewPane" data-pane="mix">
                  <MixView
                    onMaster={async () => {
                      if ((live && evaluated === code) || await run(code)) setSheet('master')
                    }}
                    analysis={analysis}
                    tracks={tracks}
                    eng={eng}
                    code={code}
                    evaluated={evaluated}
                    selected={selected}
                    onSelect={onSelect}
                    actions={actions}
                  />
                </div>
              ) : (
                <div className="viewPane" data-pane="code">
                  <CodeView
                    flash={null}
                    code={code}
                    setCode={setCode}
                    tracks={tracks}
                    actions={actions}
                    live={live}
                    eng={eng}
                    selected={selected}
                    onSelect={onSelect}
                    onRun={() => void run()}
                    onLive={onLive}
                    terminal={terminal}
                    onTerminal={setTerminal}
                    terminalFocus={0}
                    api={api}
                  />
                </div>
              )}
            </div>
            <footer className="statusbar">
              <span>
                <i className={'dot ' + (error ? 'err' : eng.playing ? 'live' : '')}/>
                {eng.loading ? 'Loading sounds…' : error ? <span className="err">Error</span> : eng.playing ? 'Playing' : eng.starting ? 'Starting…' : 'Stopped'}
              </span>
              {dirty && <span><kbd>⌘↵</kbd>to hear your changes</span>}
              {status && <span>{status}</span>}
              <span className="grow"/>
              {canMessage && selectedTrack && (
                <Button
                  variant="plain"
                  className="keysButton"
                  onPress={() => postParent({type: '128:mcp-ask', prompt: `Refine the ${selectedTrack.name} track (${selectedTrack.id}) in "${meta.title}".`})}
                >
                  Ask AI about {selectedTrack.name}
                </Button>
              )}
              <span className="songStats">
                {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · {meta.bars} {meta.bars === 1 ? 'bar' : 'bars'}
              </span>
              {meta.by && <ComposerCredit by={meta.by}/>}
              <Button
                variant="plain"
                className="keysButton downloadSong"
                onPress={() => downloadCode(code, meta.title || 'song')}
                isDisabled={!code}
                aria-label="Download .js"
              >
                <span>Download .js</span>
              </Button>
            </footer>
          </div>
          <PluginWindows song={slug}/>
        </PluginRackProvider>

        {dock === 'sounds' && (
          <SoundsPanel
            actions={actions}
            onClose={() => toggleDock('sounds', false)}
            onManage={() => setSheet('sounds')}
          />
        )}
        {dock === 'plugins' && (
          <PluginsPanel
            onDemo={(id: string) => { if (eng.playing || eng.starting) engine.pause(); setDemoId(id) }}
            onClose={() => toggleDock('plugins', false)}
            code={code}
            selected={selected}
            onAdd={actions.addPlugin}
          />
        )}
        {demoId && (
          <DemoSheet
            id={demoId}
            add={demoId !== 'lesson' && !!tracks.length}
            onClose={() => setDemoId('')}
            onKeep={async (text: string) => {
              if (demoId !== 'lesson' && tracks.length) {
                const part = appendDemo(codeRef.current, text)
                if (!await applyCode(part.code, {done: 'Added demo track', undo: true})) return
                onSelect(part.id)
              } else {
                await applyCode(text, {done: 'Loaded demo', undo: true})
              }
              setDemoId('')
            }}
          />
        )}
        {sheet === 'master' && (
          <MasterSheet
            key={slug}
            code={code}
            song={meta}
            eng={eng}
            onClose={() => setSheet(null)}
            onApply={(next: string) => applyCode(next, {done: 'Master updated', undo: true})}
          />
        )}
        {sheet === 'sounds' && <SoundsSheet onClose={() => setSheet(null)}/>}
        <ContextMenuHost/>
        <Toaster
          position="bottom-right"
          visibleToasts={3}
          gap={6}
          offset={{bottom: 34, right: 12}}
          mobileOffset={{bottom: 34, left: 8, right: 8}}
          toastOptions={{
            unstyled: true,
            classNames: {
              toast: 'sToast',
              title: 'sTitle',
              description: 'sDesc',
              actionButton: 'sAction',
              cancelButton: 'sAction sCancel',
              error: 'sError',
              warning: 'sWarning',
              success: 'sSuccess',
            },
          }}
        />
      </div>
      </SongTransfers>
    </div>
  )
}
