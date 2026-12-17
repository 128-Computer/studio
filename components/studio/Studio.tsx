'use client'
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {parseMeta, splitTracks} from '../../lib/song/parse'
import {openStage, startStageFeed} from '../../lib/stage/feed'
import StudioSession from './StudioSession'
import StudioMetadata from './StudioMetadata'
import Sidebar from './Sidebar'
import {copyActions, SongTransfers} from './SongDrag'
import FolderConnection from './FolderConnection'
import {useFolderPathMenu} from './FolderPathMenu'
import {browseProjects} from '../../lib/song/search'
import {ComposerCredit} from '../brand/ProviderMark'
import Toolbar from './Toolbar'
import {recordVersion, takeBrowserHistory, versions} from '../../lib/storage/versionHistory'
import StudioTour from './StudioTour'
import {useTrackAnalysis} from '../arrange/useTrackAnalysis'
import VisualView from '../arrange/VisualView'
import CodeView from '../code/CodeView'
import {installStudio, type StudioBridge} from '../../lib/studioApi'
import {copyListeningLink, useExport} from './useExport'
import {useStudioShortcuts} from './useStudioShortcuts'
import {DOWNLOAD_SHORTCUT} from './shortcutList'
import dynamic from 'next/dynamic'
import {VIEWS} from './views'
import MixView from '../mixer/MixView'
import {addSoundTrack, swapTrackSound} from '../../lib/song/soundEdits'
import {addAudioDropTrack, classifyAudioClip, rewriteAudioDropTrack, type DroppedAudio} from '../../lib/song/audioDropEdits'
import {addFreesound} from '../../lib/song/freesoundEdits'
import {bundledPlugins} from '../../lib/extensions/pluginCatalog'
import {appendDemo} from '../../lib/extensions/pluginDemo'
import {addPluginToTrack, instrumentTrack, isInstrument} from '../../lib/extensions/pluginEdits'
import {installAudioDrop} from '../../lib/storage/userSamples'
import {useSettings} from '../../lib/storage/settings'
import Welcome from './Welcome'
import StickerBoard from '../stickers/StickerBoard'
import Icon from '../Icon'
import {NARROW} from '../../lib/useNarrow'
import {useCollaboration, announceEdit, type Change} from './useCollaboration'
import {useDiskWatch} from './useDiskWatch'
import {Toaster, toast} from 'sonner'
import {NewSongSheet, EmptySong} from './BringSong'
import {SharedSongSheet} from './SharedSongSheet'
import {isStaleChunkError} from '../brand/ErrorPoster'
import {setReferenceSource, copySongReference, clearPicks} from '../../lib/reference'
import {SITE_URL} from '../../lib/site'
import {editorSource as parseGitHubPath} from '../../lib/songLinks'
import {fetchGitHubSong, describe as describeGitHub, isCommunity, studioPath, type GitHubSource} from '../../lib/githubSource'
import type {CommunitySong} from '../../lib/community'
import {readShareHash, shareUrl} from '../../lib/share'
import {LOCAL_SONGS_KEY, isLocal, getLocal, putLocal, removeLocal, listLocal, createLocal, unwrapSongFence, BLANK, STARTER} from '../../lib/storage/localSongs'
import {installSongDrop} from '../../lib/songDrop'
import {copiedTemplate, remixCode} from '../../lib/song/remix'
import {validateSong} from '../../lib/song/validateSong'
import {downloadCode} from '../../lib/exportSong'
import {Button, SegmentedControl, ContextMenuHost} from '../ui'
import {setMetaField, renameSection, renameTrack, duplicateTrack, deleteTrack, parses} from '../../lib/song/edits'
import * as folder from '../../lib/storage/folder'
import {songUrl, songFromLocation, folderFromLocation} from '../../lib/songUrl'
import {PluginRackProvider, PluginWindows} from '../plugins/Rack'
import {openOwnSong} from '../github/openOwn'
import {isConnected} from '../../lib/github/client'
import {track} from '../../lib/account'
import {guestOrigin, guestUrlFor, isFramed, isGuest, mainOrigin, tellParent} from '../../lib/guest'
import SandboxFrame from './SandboxFrame'
import {songLink} from '../../lib/songImport'
import {isOpening} from '../../lib/prepaint'

const HistorySheet = dynamic(() => import('./HistorySheet'))
const MasterSheet = dynamic(() => import('../mixer/MasterSheet'))
const ProjectSheet = dynamic(() => import('./ProjectSheet'))
const VideoSheet = dynamic(() => import('./VideoSheet'))
const GitHubSheet = dynamic(() => import('../github/GitHubSheet'))
const CommunitySheet = dynamic(() => import('../github/CommunitySheet'))
import LinerNotes from './LinerNotes'
const SoundsSheet = dynamic(() => import('./SoundsSheet'))
const ShortcutsSheet = dynamic(() => import('./ShortcutsSheet'))
const SoundsPanel = dynamic(() => import('../sounds/SoundsPanel'))
const Settings = dynamic(() => import('./Settings'))
const DemoSheet = dynamic(() => import('../plugins/DemoSheet'))
const PluginsPanel = dynamic(() => import('../plugins/PluginsPanel'))

const draftKey = slug => '128.draft.' + slug
const mixKey = slug => '128.mix.' + slug
const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback } }
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} }

// Library songs live at /s/<slug>; songs kept in this browser at /my/<name>.
const browsePath = (filter: string) => filter === 'plugins' || filter === 'sounds' ? '/' + filter : '/'
const posKey = id => '128.pos.' + id
// The agent addresses an active file as fs:<slug>. Browser state must also
// identify the folder, or Archive/song.js can inherit Projects/song.js.
function projectId(id: string, text?: string, name = folder.getState().name) {
  if (!folder.isFolderId(id)) return id
  const scoped = id + '/' + encodeURIComponent(name)
  // Older builds used just the filename. Keep those keys in place and
  // associate them once, only when the saved base matches this file.
  const ownerKey = '128.owner.' + id
  const owner = read(ownerKey, null)
  if (owner != null) return owner === name ? id : scoped
  if (text != null) {
    const draft = read(draftKey(id), null)
    if (draft?.base === text || (!draft && (read(mixKey(id), null) || read(posKey(id), null) != null))) {
      write(ownerKey, name)
      if (read(ownerKey, null) === name) return id
    }
  }
  return scoped
}

async function songText(id) {
  if (isLocal(id)) { const t = getLocal(id); if (t == null) throw new Error('This song is no longer in this browser'); return t }
  if (folder.isFolderId(id)) return folder.readSong(id)
  const r = await fetch('/songs/' + id + '.js', {cache: 'no-store'})
  if (!r.ok) throw new Error('Song not found')
  return r.text()
}

export default function Studio({songs: initialSongs, initialOpening = false, initialSlug, initialCode, initialNotes, initialFilter = 'all', page, catalog}: {songs: import('../../lib/contracts').LibrarySong[], initialOpening?: boolean, initialSlug?: string, initialCode?: string, initialNotes?: string | null, initialFilter?: string, page?: import('react').ReactNode, catalog?: unknown[]}) {
  const [songs, setSongs] = useState(initialSongs)
  // The connection sheet clears the fragment before the first-run tour effect.
  const connecting = useRef(typeof window !== 'undefined' && /^#connect=[a-f0-9]{64}$/.test(location.hash))
  const [slug, setSlug] = useState(initialSlug ?? null)
  const [storageId, setStorageId] = useState(initialSlug ?? null)
  const openedFolder = useRef<string | null>(null)
  const [code, setCode] = useState(initialCode ?? '')
  const codeRef = useRef(code)
  codeRef.current = code
  const [disk, setDisk] = useState(initialCode ?? null)
  const [evaluated, setEvaluated] = useState(null)
  const [error, setError] = useState(null)
  const [diskChanged, setDiskChanged] = useState(false)
  const [preferredView, setView] = useState('visual')
  const [automation, setAutomation] = useState(false)
  const [sidebar, setSidebar] = useState(true)
  const [booted, setBooted] = useState(false) // saved view and sidebar applied (see lib/prepaint.ts)
  const [selected, setSelected] = useState(null)
  const [eng, setEng] = useState(engine.getState())
  const [status, setStatus] = useState('')
  const [tour, setTour] = useState(-1)
  const [watchIntro, setWatchIntro] = useState(false)
  useEffect(() => { if (tour !== 0) setWatchIntro(false) }, [tour])
  const [demoId, setDemoId] = useState('')
  // Only preview panels and tracks. Never rewrite the user's layout for a tour.
  const exploring = tour >= 1 && tour <= 5
  const view = exploring ? 'visual' : preferredView
  const [agentOpen, setAgentOpen] = useState(false)
  useEffect(() => { setAgentOpen(false) }, [slug])
  const [sheet, setSheet] = useState(null)
  const [project, setProject] = useState<File | 'export' | null>(null)
  const importProject = useCallback((file: File) => { setSheet(null); setProject(current => current ?? file) }, [])
  const [noteSong, setNoteSong] = useState<import('../../lib/contracts').LibrarySong | null>(null)
  const closeNotes = () => {
    setNoteSong(null)
    if (location.hash === '#notes') history.replaceState(history.state, '', location.pathname + location.search)
  }
  useEffect(() => {
    const show = () => {
      if (location.hash !== '#notes') return
      const song = initialSongs.find(s => s.slug === songFromLocation() && s.hasLinerNotes)
      if (song) setNoteSong(song)
    }
    show()
    addEventListener('hashchange', show)
    return () => removeEventListener('hashchange', show)
  }, [initialSongs])
  const settings = useSettings()
  useEffect(() => { document.documentElement.toggleAttribute('data-reduce-motion', !!settings.reduceMotion) }, [settings.reduceMotion])
  const [preferredDock, setDock] = useState(null)
  const requestedDock = exploring ? tour === 3 ? 'sounds' : tour === 4 ? 'plugins' : null : preferredDock
  // Keep the preference on the home screen, but reserve space only for a visible editor panel.
  const dock = slug && (requestedDock === 'sounds' || requestedDock === 'plugins') ? requestedDock : null
  useEffect(() => { setDock(read('128.dock', read('128.sounds', false) ? 'sounds' : null)) }, [])
  const toggleDock = useCallback((which, open) => setDock(v => { const next = (typeof open === 'boolean' ? open : v !== which) ? which : null; write('128.dock', next); return next }), [])
  const toggleSounds = useCallback(open => toggleDock('sounds', open), [toggleDock])
  const [canSave, setCanSave] = useState(false)
  const canSaveRef = useRef(canSave)
  canSaveRef.current = canSave
  const [previewSource, setPreviewSource] = useState<string | null>(null)
  const [cued, setCued] = useState(null) // playing from the start screen, not open
  const [edits, setEdits] = useState<Change[]>([])
  const [diskAgent, setAgent] = useState(null) // what an agent says it's working on
  const [mine, setMine] = useState([]) // songs kept in this browser
  const [renaming, setRenaming] = useState(null) // a song being renamed in the library list
  const [titleEdit, setTitleEdit] = useState(0) // bumped to start editing the title in the toolbar
  const [agentLive, setAgentLive] = useState(null) // any agent posting presence, for Connect your agent
  const [terminal, setTerminal] = useState(false) // the terminal panel in the Code view
  const [termFocus, setTermFocus] = useState(0)
  const [shared, setShared] = useState(null) // a shared link waiting to be checked
  const [guest, setGuest] = useState(false)
  const [framed, setFramed] = useState(false) // this guest page is inside 128.computer's sandbox frame
  const sharedSource = useRef<{code: string, source: GitHubSource} | null>(null)
  const [sandbox, setSandbox] = useState<string | null>(null) // the guest page framed here
  // The guest origin only runs inside the main origin's frame and keeps no songs.
  const guestChecked = useRef(false)
  useEffect(() => {
    if (!isGuest() || guestChecked.current) return
    guestChecked.current = true
    for (const s of listLocal()) removeLocal(s.slug)
    const p = location.pathname
    const song = /[#&](s|r)=/.test(location.hash) || !!parseGitHubPath(p)
    if (!isFramed() || !song) return location.replace(mainOrigin() + (song ? p + location.search + location.hash : /^\/my\//.test(p) ? '/' : p + location.search))
    setGuest(true)
    setFramed(true)
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.append(m)
  }, [])
  const loadId = useRef(0)
  const notesSeek = useRef<{id: number, bar: number} | null>(null)
  const posReady = useRef(null) // the song whose saved position has been restored
  const folderState = folder.useFolder()

  const meta = useMemo(() => parseMeta(code || '', slug), [code, slug])
  useEffect(() => { if (framed && code) tellParent({type: '128:song', code, title: meta.title || ''}) }, [framed, code, meta.title])
  const tracks = useMemo(() => splitTracks(code || ''), [code])
  const tourTrack = exploring ? tracks.find(t => t.id === selected) ?? tracks[0] : null
  useEffect(() => { setEdits([]) }, [slug])
  const analysis = useTrackAnalysis({slug, code, meta, tracks, evaluated, enabled: !!slug && view !== 'code'})
  const dirty = evaluated != null && code !== evaluated
  const edited = disk != null && code !== disk
  const live = !dirty && !error
  const collaboration = useCollaboration(guest || framed || sandbox ? null : storageId, diskAgent)
  const agent = collaboration.active
  const feedback = (before:string, after:string, who:string, gain?:{track:string,percent:number}) =>
    announceEdit(before, after, who, songRef.current.names, entry => setEdits(list => [entry, ...list].slice(0,30)), setSelected, gain)
  const edit = edits[0] && Date.now() - edits[0].at < 6000 ? edits[0] : null
  // Where the agent's cursor sits: what it says it's on, else its last edit.
  const cursor = !settings.agentCursor ? null : agent?.track ? {who: agent.who, track: agent.track, label: agent.note, working: true, at: agent.at}
    : edits[0] && (edits[0].added[0] ?? edits[0].changed[0]) ? {who: edits[0].who, track: edits[0].added[0] ?? edits[0].changed[0], tracks: [...edits[0].changed, ...edits[0].added], label: edits[0].text, at: edits[0].at} : null
  // Locations from the scheduler refer to the last evaluated source, never a pending edit.
  const songRef = useRef<Partial<import('../../lib/contracts').Song> & {names?: Record<string, string>, source?: string}>({})
  const playingSource = slug ? evaluated : cued ? previewSource : null
  const playingMeta = useMemo(() => playingSource ? parseMeta(playingSource, slug || cued) : null, [playingSource, slug, cued])
  songRef.current = {...playingMeta, source: playingSource,
    names: Object.fromEntries(tracks.map(t => [t.id, t.name]))}

  useEffect(() => engine.subscribe((_, s) => setEng(s)), [])
  useEffect(() => {
    const warn = (e: Event) => toast.warning((e as CustomEvent).detail, {id: 'sound-warning'})
    const onUnhandled = (e: PromiseRejectionEvent) => {
      if (!isStaleChunkError(e.reason)) return
      e.preventDefault()
      toast('128 Computer was updated in the background', {
        id: 'stale-chunk',
        description: 'Your drafts are safe. Reload to load the latest tools.',
        duration: Infinity,
        action: {label: 'Reload', onClick: () => location.reload()},
      })
    }
    window.addEventListener('128-sound-warning', warn)
    window.addEventListener('unhandledrejection', onUnhandled)
    return () => {
      window.removeEventListener('128-sound-warning', warn)
      window.removeEventListener('unhandledrejection', onUnhandled)
    }
  }, [])
  useEffect(() => { if (eng.playing) track('play') }, [eng.playing])
  // Remember the playhead per song, so a reload lands in the same spot.
  useEffect(() => {
    if (!slug) return
    const save = () => { if (posReady.current !== slug) return; const p = engine.position(); if (Number.isFinite(p)) write(posKey(storageId), Math.round(p * 1000) / 1000) }
    const t = eng.playing ? setInterval(save, 1000) : null
    const off = engine.subscribe(type => { if (type === 'transport') save() })
    addEventListener('pagehide', save)
    return () => { save(); off(); if (t) clearInterval(t); removeEventListener('pagehide', save) }
  }, [slug, storageId, eng.playing])
  useEffect(() => installSongDrop((text, err, name) => err ? say(err) : bring(text, name, {pasted: true}), importProject), [importProject]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sync = (event?: Event) => {
      if (event instanceof StorageEvent && event.key != null && event.key !== LOCAL_SONGS_KEY) return
      setMine(listLocal())
    }
    sync()
    addEventListener('128-mysongs', sync)
    addEventListener('storage', sync)
    return () => { removeEventListener('128-mysongs', sync); removeEventListener('storage', sync) }
  }, [])
  useEffect(() => {
    if (!canSave) return
    const t = setTimeout(() => fetch('/api/presence', {method: 'POST', body: JSON.stringify({role: 'person', who: 'You', song: slug, track: selected, view, playing: eng.playing,
      bar: eng.playing ? Math.floor(engine.position()) + 1 : null})}).catch(() => {}), 250)
    return () => clearTimeout(t)
  }, [canSave, slug, selected, view, eng.playing])
  useEffect(() => { folder.report({song: slug, title: meta.title, track: selected, view, error}) }, [slug, meta.title, selected, view, error])
  // Saved choices apply before the first paint after hydration; until then
  // globals.css draws them from the attributes lib/prepaint.ts put on <html>.
  useLayoutEffect(() => {
    const v = read('128.view', 'visual') // 'terminal' was a view before it moved into Code
    setView(v === 'terminal' ? 'code' : v)
    setTerminal(read('128.terminal', v === 'terminal'))
    const phone = matchMedia(NARROW)
    const syncSidebar = () => setSidebar(phone.matches ? false : read('128.sidebar', true))
    syncSidebar()
    phone.addEventListener('change', syncSidebar)
    setBooted(true)
    const params = new URLSearchParams(location.search)
    const preview = params.get('tour') === '1'
    const demo = params.get('lesson') === '1' ? 'lesson' : params.get('demo')
    if (window.top === window && !location.hash && demo && (demo === 'lesson' || bundledPlugins().some(p => p.id === demo))) setDemoId(demo)
    else if (preview && !connecting.current && !location.hash && window.top === window) setTour(0)
    return () => phone.removeEventListener('change', syncSidebar)
  }, [])
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') fetch('/api/songs', {method: 'HEAD'}).then(r => setCanSave(r.ok)).catch(() => {})
    folder.start()
    return startStageFeed(() => songRef.current)
  }, [])
  // Not before booting, or the defaults would overwrite what's saved.
  useEffect(() => { if (booted) write('128.view', preferredView) }, [preferredView, booted])
  useEffect(() => { if (booted) write('128.terminal', terminal) }, [terminal, booted])
  useEffect(() => { if (booted && !matchMedia(NARROW).matches) write('128.sidebar', sidebar) }, [sidebar, booted])

  const statusTimer = useRef(0)
  useEffect(() => () => clearTimeout(statusTimer.current), [])
  const say = useCallback((msg: string) => {
    setStatus(msg)
    clearTimeout(statusTimer.current)
    statusTimer.current = window.setTimeout(() => setStatus(''), 4000)
  }, [])

  const lastError = useRef<Error | null>(null)
  const run = useCallback(async (source = code, quiet = false) => {
    try {
      const m = parseMeta(source, slug)
      const r = await engine.load(source, {bars: m.bars})
      if (r?.stale) return true // a newer evaluation is on its way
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
  }, [code, slug, say])

  const cueId = useRef(0)
  // Load a song: disk version first, then any local draft on top.
  const open = useCallback(async (next: string, {push = true, text: given, atBar}: {push?: boolean, text?: string, atBar?: number} = {}) => {
    const id = ++loadId.current
    setSandbox(null)
    const directory = folder.isFolderId(next) ? folder.getState().name : null
    ++cueId.current
    const carryOn = next === cuedRef.current && engine.getState().playing
    if (!carryOn) engine.stop()
    setCued(null)
    let text = given
    if (text == null) try { text = await songText(next) } catch (e) {
      if (id === loadId.current) setError(e)
      return
    }
    if (id !== loadId.current || (directory && directory !== folder.getState().name)) return
    const key = projectId(next, text)
    if (directory && key !== next && !read('128.owner.' + next, null)) {
      const legacy = read(draftKey(next), null)
      if (legacy?.code) toast('An older draft has this filename but a different original.', {
        description: 'The draft is still in this browser. Download it to review it separately.',
        action: {label: 'Download', onClick: () => downloadCode(legacy.code, folder.slugOf(next) + '-draft')},
      })
    }
    openedFolder.current = directory
    setStorageId(key)
    // Change file identity and contents together, including when a read fails.
    setSlug(next)
    setError(null)
    setDiskChanged(false)
    setEvaluated(null)
    // The outer page owns a shared link's history. Pushing the temporary
    // guest draft here would erase Forward when Back reopens the frame.
    if (push && !isGuest()) history.pushState(null, '', songUrl(next))
    const draft = read(draftKey(key), null)
    const source = draft?.code ?? text
    const conflict = folder.isFolderId(next) && draft?.base != null && draft.base !== text && source !== text
    setDiskChanged(conflict)
    setDisk(conflict ? draft.base : text)
    codeRef.current = source
    setCode(source)
    engine.replaceMix(read(mixKey(key), {}))
    setSelected(null)
    document.title = parseMeta(text, next).title + ' · 128.computer'
    await run(source, true)
    // Pick up where you left off (without playing).
    const at = read(posKey(key), 0)
    // A deep link can open the reader before the samples finish loading.
    const target = notesSeek.current?.id === id ? notesSeek.current.bar : atBar
    if (id === loadId.current && target != null) engine.seek(target - 1)
    else if (!carryOn && at > 0 && id === loadId.current) engine.seek(at)
    if (id === loadId.current) posReady.current = next
  }, [run])

  // Back to the start screen. Leaving a song stops it.
  const [browse, setBrowse] = useState(initialFilter)
  const [detail, setDetail] = useState(page ?? null)
  const [homeQuery, setHomeQuery] = useState('')
  const query = slug ? '' : homeQuery
  const projects = useMemo(() => browseProjects(songs, mine, folderState.songs, browse, query),
    [songs, mine, folderState.songs, browse, query])
  function filterProjects(filter: string) {
    setBrowse(filter)
    setDetail(null)
    setHomeQuery('')
  }
  useEffect(() => {
    if (slug || sandbox || detail) return
    const want = browsePath(browse)
    const here = location.pathname.replace(/\/+$/, '') || '/'
    if (here !== want && (here === '/' || /^\/(plugins|sounds)(\/|$)/.test(here))) history.replaceState(history.state, '', want)
  }, [browse, slug, sandbox, detail])
  const archive = useRef<import('./SongPages').ArchivePosition | null>(null)
  const home = useCallback((push = true, filter = 'all') => {
    ++loadId.current
    ++cueId.current
    engine.stop()
    setCued(null)
    setSlug(null)
    setStorageId(null)
    openedFolder.current = null
    setCode('')
    setDisk(null)
    setEvaluated(null)
    setError(null)
    setSelected(null)
    setSandbox(null)
    if (push) history.pushState(null, '', browsePath(filter))
    document.title = '128.computer'
  }, [])
  function browseFromSidebar(filter: string) {
    if (matchMedia(NARROW).matches) setSidebar(false)
    filterProjects(filter)
    // A shared song has no local slug. Close it and push the destination once.
    if (waiting?.setup) setWaiting(null)
    if (slug || sandbox || waiting?.setup) home(true, filter)
  }
  const openSandbox = useCallback((src: string) => { home(false); setSandbox(src) }, [home])

  // A sidebar folder switch must never leave the previous file editable
  // against the newly connected directory, even if both have the same slug.
  useLayoutEffect(() => {
    if (openedFolder.current && openedFolder.current !== folderState.name) home()
  }, [folderState.name, home])

  // Bring a song in: pasted, dropped, or blank. A song with no tracks that's
  // open takes the code; otherwise it becomes a new song in this browser.
  const place = useCallback((text: string, title?: string, fresh = false) => {
    const cur = slugRef.current
    if (!fresh && text != null && cur && (isLocal(cur) || folder.isFolderId(cur) || canSaveRef.current) && splitTracks(codeRef.current).length === 0) {
      const next = /@title/.test(text) ? text : codeRef.current.trimEnd() + '\n\n' + text.trim() + '\n'
      setCode(next)
      runRef.current(next)
      return
    }
    const name = title?.trim() || 'Untitled'
    if (text == null && (folder.getState().status === 'open' || canSaveRef.current)) return createOnDisk(name)
    const code = text == null ? BLANK(name) : /@title/.test(text) || !title ? text : `// @title ${name}\n` + text
    if (folder.getState().status === 'open') return createOnDisk(title?.trim() || parseMeta(code, 'untitled').title, code)
    const id = createLocal(code, text == null || title?.trim() ? name : undefined)
    setSheet(null)
    openRef.current(id)
  }, [])
  // In dev an empty song is a file in songs/, so an agent can write it and every save plays here.
  const createOnDisk = useCallback(async (name, body = BLANK(name)) => {
    if (folder.getState().status === 'open') {
      try { const id = await folder.createSong(name, body); setSheet(null); return openRef.current(id, {text: body}) }
      catch (e) { return say("Couldn't create the song file: " + (e.message ?? e)) }
    }
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'
    for (let n = 1; n < 50; n++) {
      const slug = n === 1 ? base : `${base}-${n}`
      const r = await fetch(`/api/songs?create&slug=${slug}`, {method: 'POST', body}).catch(() => null)
      if (r?.status === 409) continue
      if (!r?.ok) break
      setSheet(null)
      return openRef.current(slug, {text: body})
    }
    say("Couldn't create the song file")
  }, [say])
  // Everything brought in is checked first: errors stop it, risky code asks.
  // A shared link is someone else's code, so it always stops at a check first.
  const openGitHubRef = useRef<(src: GitHubSource) => void>(null)
  const bring = useCallback(async (text: string, title?: string, {shared = false, from = '', community = false, keep = false, pasted = false, fresh = false} = {}) => {
    if (text == null) return place(null, title)
    text = unwrapSongFence(text)
    // A pasted strudel.cc or GitHub link is someone else's song, so it opens in the sandbox.
    const link = !shared ? songLink(text) : null
    if (link?.kind === 'github') return openGitHubRef.current?.(link.source)
    if (link?.kind === 'unsupported') return toast.error("Can't open that link", {description: link.message})
    if (link?.kind === 'strudel') { text = link.code; title = link.title; shared = true; from = 'strudel.cc' }
    if (shared && !keep) {
      if (guestUrlFor('/')) return openSandbox(await shareUrl(text, title || '', guestOrigin()))
      if (!isGuest()) return toast.error("Can't open that shared song", {description: 'Open this link on 128.computer to use the sandbox.'})
    }
    const v = await validateSong(text, title)
    if (!v.ok) return toast.error(shared ? "Can't open that shared song" : "Can't bring that in", {description: v.errors.join(' ')})
    const source = !shared && copiedTemplate(text, songs, location.origin)
    if (source) text = remixCode(text, source, location.origin)
    const name = (shared ? v.summary.title : title?.trim()) || title?.trim() || v.summary.title
    const go = () => { place(text, title, shared || fresh); toast.success(`Brought in ${name}`, {description: `${v.summary.tracks} tracks · ${v.summary.bpm} BPM`}) }
    if (shared && isGuest()) return go()
    if (shared) return setShared({title: name, summary: v.summary, warnings: v.warnings, code: text, go, from, community})
    if (pasted && !source && (v.warnings.length > 0 || folder.getState().status === 'open' || canSaveRef.current || isConnected())) {
      return setShared({title: name, summary: v.summary, warnings: v.warnings, code: text, go, from: '', community: false, pasted: true})
    }
    if (!v.warnings.length) return go()
    toast.warning('Check this song before it plays', {description: v.warnings.join(' ') + ' Only bring it in if you trust where it came from.',
      duration: Infinity, action: {label: 'Bring it in', onClick: go}, cancel: {label: 'Cancel', onClick: () => {}}})
  }, [place, songs, openSandbox])
  const removeMine = useCallback(id => {
    const code = getLocal(id)
    removeLocal(id)
    const undo = takeBrowserHistory(id).catch(folder.historyWarning)
    if (slugRef.current === id) homeRef.current()
    toast('Removed from this browser', {action: {label: 'Undo', onClick: () => { putLocal(id, code); undo.then(restore => restore && restore()).catch(folder.historyWarning); toast('Restored') }}})
  }, [say])
  const trashFolderSong = useCallback(id => {
    folder.trashSong(id).then(restore => {
      if (slugRef.current === id) homeRef.current()
      toast(`Moved ${folder.slugOf(id)}.js to the trash`, {description: 'It is in the folder\'s .128/trash/.',
        action: {label: 'Undo', onClick: () => restore().then(() => toast('Restored'), e => toast.error(String(e?.message ?? e)))}})
    }, e => toast.error("Couldn't move it to the trash", {description: String(e?.message ?? e)}))
  }, [])

  const stopCue = useCallback(() => {
    ++cueId.current
    engine.stop()
    setCued(null)
  }, [])
  // Play a song from the start screen without opening it.
  const cue = useCallback(async next => {
    if (next === cuedRef.current) {
      // While the source is in flight the engine may still hold the last song.
      if (previewSource === null || engine.getState().starting) stopCue()
      else engine.toggle()
      return
    }
    const id = ++cueId.current
    engine.stop()
    setCued(next)
    setPreviewSource(null)
    try {
      const text = await songText(next)
      if (id !== cueId.current) return
      const key = projectId(next, text)
      const source = read(draftKey(key), null)?.code ?? text
      const result = await engine.load(source, {bars: parseMeta(source, next).bars})
      if (id !== cueId.current) return
      if (result?.stale) { setCued(null); return }
      setPreviewSource(source)
      engine.replaceMix(read(mixKey(key), {}))
      engine.seek(0)
      await engine.play()
    } catch (e) { if (id === cueId.current) { setCued(null); say(String(e.message ?? e)) } }
  }, [say, previewSource, stopCue])
  const cuedRef = useRef(null), slugRef = useRef(null), runRef = useRef(null), openRef = useRef(null), homeRef = useRef(null)
  runRef.current = run; openRef.current = open; homeRef.current = home
  cuedRef.current = cued
  slugRef.current = slug

  // The first song's code arrives with the page, so there's no round trip.
  useEffect(() => {
    const own = songFromLocation()
    if (slug) open(slug, {push: false, text: initialCode ?? undefined})
    else if (own && initialSongs.some(song => song.slug === own)) open(own, {push: false})
    else if (location.pathname.startsWith('/r/') && !parseGitHubPath(location.pathname) && !location.hash) { setOpening(false); say('This song link is incomplete or unavailable.') }
    else if (isLocal(own) && getLocal(own) != null) { history.replaceState(null, '', songUrl(own) + location.hash); open(own, {push: false}) }
    else if (isLocal(own)) history.replaceState(null, '', '/')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // A folder song in the address bar opens once the folder is connected.
  // A /local/<folder>/ path for another remembered folder switches to it when
  // the browser still allows access; otherwise the start screen offers a button.
  useEffect(() => {
    const own = songFromLocation(), want = folderFromLocation()
    if (slugRef.current || !folder.isFolderId(own)) return
    const here = folderState.status === 'open' && (!want || folder.folderSlug(folderState.name) === want)
    if (here) { history.replaceState(null, '', songUrl(own)); openRef.current(own, {push: false}) }
    else if (want && folderState.others.some(n => folder.folderSlug(n) === want)) folder.switchTo(want, {ask: false})
  }, [folderState.status, folderState.name, folderState.others])
  const [waiting, setWaiting] = useState(null)
  useEffect(() => setWaiting((() => {
    const own = slug ? null : songFromLocation()
    if (!folder.isFolderId(own)) return null
    const want = folderFromLocation()
    if (folderState.status === 'open' && (!want || folder.folderSlug(folderState.name) === want)) return null
    const name = folderState.others.find(n => folder.folderSlug(n) === want) ?? (folderState.name && (!want || folder.folderSlug(folderState.name) === want) ? folderState.name : null)
    return {setup: !!want && location.hash === '#setup', song: folder.slugOf(own), folder: name ?? want ?? 'its folder', known: !!name, supported: folderState.supported,
      connect: () => (name && name !== folderState.name ? folder.switchTo(name) : name ? folder.reconnect() : folder.pick()).catch(e => toast.error(String(e?.message ?? e)))}
  })()), [slug, folderState.status, folderState.name, folderState.others, folderState.supported])
  // A shared link (/#t=…&s=…, lib/share.ts) carries a whole song. Read it once,
  // clear the hash, and run it in the guest sandbox before bringing it in.
  useEffect(() => {
    const take = () => {
      if (/[#&](s|r)=/.test(location.hash)) {
        const away = guestUrlFor('/' + location.hash)
        if (away) return openSandbox(away)
        if (!isGuest()) {
          history.replaceState(null, '', location.pathname + location.search)
          toast.error("Can't open that shared song", {description: 'Open this link on 128.computer to use the sandbox.'})
          return
        }
      }
      return readShareHash().then(s => {
        if (!s) return
        history.replaceState(null, '', location.pathname + location.search)
        bring(s.code, s.title, {shared: true})
      }).catch(e => toast.error("Can't open that shared song", {description: e.message}))
    }
    take()
    addEventListener('hashchange', take)
    return () => removeEventListener('hashchange', take)
  }, [bring, openSandbox])
  // A song on GitHub (/gh/owner/repo/ref/path.js or /gist/id) is someone
  // else's code too, so it always opens in the guest sandbox first.
  const openGitHub = useCallback((src: GitHubSource, community = isCommunity(src)) => {
    const away = guestUrlFor(studioPath(src))
    if (away) { history.pushState(null, '', studioPath(src)); openSandbox(away); return }
    if (!isGuest()) {
      setOpening(false)
      toast.error("Can't open that song from GitHub", {description: 'Open this link on 128.computer to use the sandbox.'})
      return
    }
    const id = toast.loading('Opening from GitHub…', {description: describeGitHub(src)})
    fetchGitHubSong(src).then(s => { toast.dismiss(id); sharedSource.current = {code: s.code, source: src}; bring(s.code, s.title, {shared: true, from: s.from, community}) })
      .catch(e => { setOpening(false); toast.error("Can't open that song from GitHub", {id, description: e.message}) })
  }, [bring, openSandbox])
  openGitHubRef.current = openGitHub
  const [opening, setOpening] = useState(initialOpening)
  useEffect(() => {
    if (!sandbox && !opening) engine.init().catch(() => {})
  }, [sandbox, opening])
  useLayoutEffect(() => {
    if (!isOpening()) { setOpening(false); return }
    setOpening(true)
    const t = setTimeout(() => setOpening(false), 20000)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => { if (sandbox || slug || error) { setOpening(false); document.documentElement.removeAttribute('data-opening') } }, [sandbox, slug, error])
  const startOpened = useRef(false)
  useEffect(() => {
    if (startOpened.current) return
    startOpened.current = true
    if (/^\/strudel\.cc(\/|$)/.test(location.pathname)) {
      const link = songLink('https://strudel.cc/' + location.search + location.hash)
      if (link?.kind === 'strudel') return void bring(link.code, link.title, {shared: true, from: 'strudel.cc'})
      setOpening(false)
      toast.error("Can't open that link", {description: link?.kind === 'unsupported' ? link.message : 'Put 128.computer/ in front of a strudel.cc address.'})
      return
    }
    const src = parseGitHubPath(location.pathname)
    if (!src) return
    const away = guestUrlFor(location.pathname + location.search)
    if (away) return openSandbox(away)
    history.replaceState(null, '', '/')
    openGitHub(src)
  }, [openGitHub]) // eslint-disable-line react-hooks/exhaustive-deps
  // Picked songs come from the index, so the check can say so.
  const openCommunity = useCallback((s: CommunitySong) => {
    track('community_open')
    if (matchMedia(NARROW).matches) setSidebar(false)
    openGitHub({kind: 'repo', owner: s.source.owner, repo: s.source.repo, ref: s.source.commit, path: s.source.path}, true)
  }, [openGitHub])
  useEffect(() => {
    const pop = () => {
      const gh = parseGitHubPath(location.pathname)
      if (gh) {
        const away = guestUrlFor(location.pathname + location.search)
        if (away) return openSandbox(away)
        if (!isGuest()) {
          history.replaceState(null, '', '/')
          toast.error("Can't open that song from GitHub", {description: 'Open this link on 128.computer to use the sandbox.'})
          return
        }
      }
      setSandbox(null)
      const s = songFromLocation()
      if (s && s !== slug) open(s, {push: false})
      else if (!s && slug) home(false)
      const cat = location.pathname.match(/^\/(plugins|sounds)\/?$/)
      if (cat) { setDetail(null); setBrowse(cat[1]) }
    }
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [slug, open, home, openSandbox])

  // Keep drafts and mixer settings per song.
  const pendingLocal = useRef<{slug: string, code: string, base:string} | null>(null)
  const flushLocal = useCallback(() => {
    const p = pendingLocal.current
    pendingLocal.current = null
    if (!p) return true
    const saved = getLocal(p.slug)
    if (saved === p.code) return true
    if (saved !== p.base) {
      // Never overwrite a newer save, even on navigation or pagehide.
      createLocal(setMetaField(p.code, 'title', parseMeta(p.code,p.slug).title + ' (conflict copy)'))
      toast.warning('Another tab saved first. Your edits are safe in a separate copy.')
      if (p.slug === slugRef.current) setDiskChanged(true)
      return false
    }
    putLocal(p.slug, p.code, 'auto')
    return true
  }, [])
  useEffect(() => {
    if (disk == null || !slug) return
    if (isLocal(slug)) {
      if (code === disk) { pendingLocal.current = null; return }
      if (diskChanged) return
      pendingLocal.current = {slug, code, base:disk}
      const t = setTimeout(() => { if (flushLocal()) setDisk(code) }, 500)
      return () => clearTimeout(t)
    }
    if (!diskChanged) write(draftKey(storageId), code !== disk ? {code, base: disk, applied:code === evaluated} : null)
  }, [code, disk, slug, storageId, flushLocal, diskChanged, evaluated])
  useEffect(() => {
    addEventListener('pagehide', flushLocal)
    return () => { removeEventListener('pagehide', flushLocal); flushLocal() }
  }, [slug, flushLocal])
  useEffect(() => { if (storageId && evaluated != null) write(mixKey(storageId), eng.mix) }, [eng.mix, storageId, evaluated])

  // Follow saved browser projects and evaluated drafts in other tabs. Always
  // re-read our own storage. A presence message can never supply song code.
  useEffect(() => {
    if (!slug || disk == null || guest || framed || sandbox) return
    const sync = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || slugRef.current !== slug) return
      if (event.key === mixKey(storageId)) {
        const next = read(event.key, {})
        if (JSON.stringify(next) !== JSON.stringify(engine.getState().mix)) engine.replaceMix(next)
        return
      }
      const local = isLocal(slug)
      if (event.key !== (local ? LOCAL_SONGS_KEY : draftKey(storageId))) return
      const draft = local ? null : read(event.key, null)
      if (draft && (!draft.applied || draft.base !== disk)) return
      const text = local ? getLocal(slug) : draft?.code ?? disk
      const before = codeRef.current
      if (typeof text !== 'string' || text === before || (local && text === disk)) return
      if (diskChanged || (local ? before !== disk : before !== evaluated)) {
        if (local) flushLocal()
        setDiskChanged(true)
        return
      }
      clearTimeout(liveTimer.current)
      feedback(before,text,collaboration.peer?.who || 'Another tab')
      if (local) setDisk(text)
      codeRef.current = text
      setCode(text)
      runRef.current(text, true)
    }
    addEventListener('storage',sync)
    return () => removeEventListener('storage',sync)
  }, [slug, disk, storageId, evaluated, diskChanged, guest, framed, sandbox, collaboration.peer, flushLocal])

  useDiskWatch({slug, disk, edited, run, canSave, names: songRef.current.names, agentWho: diskAgent?.who},
    folderState.status === 'open', {openRef, codeRef, runRef, setDiskChanged, setSelected, setDisk, setCode, setEdits, setAgent, setAgentLive, setSongs})

  // Both choices preserve the other writer's work. Keep mine adopts the
  // latest file as the base, so a subsequent save still checks for new edits.
  const resolveDisk = useCallback(async (keep: boolean) => {
    const request = loadId.current, draft = codeRef.current
    try {
      const target = folder.historyTarget(slug)
      const text = await songText(slug)
      const peerDraft = !folder.isFolderId(slug) && !isLocal(slug) ? read(draftKey(slug),null)?.code : null
      if (!keep && target.root && text !== draft) await recordVersion(target, draft, {kind:'discard'})
      if (request !== loadId.current || draft !== codeRef.current || target.root !== folder.historyTarget(slug).root) return
      setDisk(text)
      setDiskChanged(false)
      if (keep) return
      setCode(peerDraft ?? text)
      run(peerDraft ?? text, true)
    } catch (e) { toast.error('Could not reconcile edits', {description:e.message}) }
  }, [slug, run])

  const revert = useCallback(() => {
    if (disk == null) return
    if (folder.isFolderId(slug)) return resolveDisk(false)
    if (isLocal(slug) && codeRef.current !== disk) {
      recordVersion({slug},codeRef.current,{kind:'discard'}).catch(folder.historyWarning)
    }
    setCode(disk)
    setDiskChanged(false)
    run(disk, true)
    say('Reverted to the file on disk')
  }, [disk, slug, resolveDisk, run, say])

  const save = useCallback(async () => {
    const code = codeRef.current
    if (isLocal(slug)) {
      if (diskChanged || (getLocal(slug) !== disk && getLocal(slug) !== code)) { setDiskChanged(true); return false }
      pendingLocal.current = null
      putLocal(slug, code); setDisk(code); say('Saved in this browser'); return
    }
    if (folder.isFolderId(slug)) {
      const request = loadId.current
      try {
        if (diskChanged) throw new Error('Resolve the changes on disk first.')
        await folder.writeSong(slug, code, {expected: disk})
        if (request !== loadId.current) return false
        setDisk(code)
        setDiskChanged(false)
        say('Saved ' + folder.getState().name + '/' + folder.slugOf(slug) + '.js')
      } catch (e) {
        if (e.conflict && request === loadId.current) setDiskChanged(true)
        say('Could not save: ' + (e.message ?? e))
        return false
      }
      return
    }
    if (!canSave) {
      downloadCode(code, slug, location.origin + '/s/' + slug)
      say('Downloaded ' + slug + '.js')
      return
    }
    const r = await fetch('/api/songs?slug=' + slug, {method: 'POST', body: code})
    if (r.ok) { setDisk(code); setDiskChanged(false); say('Saved songs/' + slug + '.js') }
    else { say('Could not save: ' + (await r.text())); return false }
  }, [canSave, slug, disk, diskChanged, say])

  const setBpm = useCallback(bpm => {
    const value = Math.max(40, Math.min(220, Math.round(bpm)))
    let next = code.replace(/setcpm\(\s*[\d.]+\s*\/\s*4\s*\)/, `setcpm(${value}/4)`)
    next = next.replace(/^(\/\/\s*@bpm\s+)[\d.]+/m, `$1${value}`)
    if (next === code) next = `setcpm(${value}/4)\n` + code
    setCode(next)
    run(next, true)
  }, [code, run])

  const toggleLoop = useCallback(() => {
    const s = engine.getState()
    if (s.loop) { engine.setLoop(null); return }
    const pos = engine.position()
    const secs = meta.sections
    let i = 0
    secs.forEach((x, k) => { if (x.bar <= pos) i = k })
    const end = secs[i + 1]?.bar ?? meta.bars
    engine.setLoop([secs[i].bar, end])
    say('Looping ' + secs[i].name)
  }, [meta, say])

  // Dragging values in the editor re-evaluates shortly after each change.
  const liveTimer = useRef(0)
  useEffect(() => () => clearTimeout(liveTimer.current), [slug])
  const onLive = useCallback(() => {
    clearTimeout(liveTimer.current)
    liveTimer.current = window.setTimeout(() => run(codeRef.current, true), 90)
  }, [run])

  // Edits made in the UI (names, header fields, whole tracks) land in the code
  // like typing would: set it, re-evaluate live, then the usual autosave
  // (songs in this browser) or Save (files on disk) takes it from there.
  // An edit that would leave the code broken is not made.
  const applyCode = useCallback(async (next: string, {done, undo}: {done?: string, undo?: boolean} = {}) => {
    const prev = codeRef.current
    if (next === prev) return true
    if (!(await parses(next))) { toast.error("That edit would break the code, so it wasn't made"); return false }
    codeRef.current = next
    setCode(next)
    if (!(await run(next, true))) {
      codeRef.current = prev
      setCode(prev)
      run(prev, true)
      toast.error('That edit stopped the song from running, so it was undone')
      return false
    }
    if (done) toast(done, undo ? {action: {label: 'Undo', onClick: () => { codeRef.current = prev; setCode(prev); run(prev, true) }}} : undefined)
    return true
  }, [run])
  const editMeta = useCallback((key, value) => applyCode(setMetaField(codeRef.current, key, value)), [applyCode])
  useEffect(() => installAudioDrop(async info => {
    const clips: DroppedAudio[] = info?.result?.imported ?? []
    if (!slugRef.current || !info?.inWorkspace || !clips.length) {
      toggleSounds(true)
      return
    }
    const bar = info.bar || 1
    const placeClip = async (clip: DroppedAudio) => {
      const prev = codeRef.current
      const r = addAudioDropTrack(prev, clip, {bar})
      if (!await applyCode(r.code)) return
      setSelected(r.id)
      const modeText = r.mode === 'loop' ? `${r.bars}-bar loop` : r.mode === 'stem' ? `${r.bars}-bar stem` : 'one-shot'
      const altMode = r.mode === 'oneshot' ? 'loop' : 'slice'
      const altLabel = altMode === 'slice' ? 'Slice' : 'Loop'
      toast(`Added ${r.title} (${modeText}${bar > 1 ? ` at bar ${bar}` : ''})`, {
        description: 'Converted to Strudel code. Switch how it plays or undo.',
        action: {
          label: altLabel,
          onClick: () => {
            const next = rewriteAudioDropTrack(codeRef.current, r.id, clip, {bar, mode: altMode})
            if (next) void applyCode(next.code, {done: `${r.title} switched to ${altLabel.toLowerCase()}`, undo: true})
          },
        },
        cancel: {
          label: 'Undo',
          onClick: () => { void applyCode(prev) },
        },
      })
    }
    if (clips.length === 1 && info.trackId) {
      const clip = clips[0]
      const metaNow = parseMeta(codeRef.current, slugRef.current)
      const cls = classifyAudioClip(clip.duration, metaNow.bpm)
      const targetTrack = splitTracks(codeRef.current).find(t => t.id === info.trackId)
      const swapped = cls.mode === 'oneshot' && targetTrack ? swapTrackSound(codeRef.current, targetTrack, {name: clip.key}) : null
      if (swapped && targetTrack) {
        toast(`Use ${clip.name} on ${targetTrack.name}?`, {
          description: 'Swap this track’s sound, or add it as a new Strudel track.',
          action: {label: 'Swap track', onClick: () => { void applyCode(swapped, {done: `${targetTrack.name} now plays ${clip.name}`, undo: true}) }},
          cancel: {label: 'New track', onClick: () => { void placeClip(clip) }},
        })
        return
      }
    }
    for (const clip of clips) await placeClip(clip)
  }), [toggleSounds, applyCode])
  useEffect(() => { if (slug && meta.title) document.title = meta.title + ' · 128.computer' }, [slug, meta.title])
  const actions = useMemo(() => ({
    renameTrack: (t, name) => applyCode(renameTrack(codeRef.current, t, name)),
    addSound: async sound => {
      if (!codeRef.current) { toast('Open or start a song first, then add sounds to it.'); return }
      const r = addSoundTrack(codeRef.current, sound)
      if (await applyCode(r.code, {done: `Added ${sound.name} as a track`, undo: true})) setSelected(r.id)
    },
    addFreesound: async sound => {
      if (!codeRef.current) { toast('Open or start a song first, then add sounds to it.'); return null }
      const r = addFreesound(codeRef.current, sound)
      if (!r.added) { toast(`${sound.name} is already in this song as ${r.call}`); return r.name }
      if (!await applyCode(r.code, {done: `Added ${sound.name}. Play it with ${r.call}`, undo: true})) return null
      track('freesound_add')
      return r.name
    },
    swapSound: async (id, sound) => {
      const t = splitTracks(codeRef.current).find(x => x.id === id)
      const next = t && swapTrackSound(codeRef.current, t, sound)
      if (!next) { toast(`${t?.name ?? id} plays more than one sound, so swap it in the code.`); return }
      await applyCode(next, {done: `${t.name} now plays ${sound.name}`, undo: true})
    },
    duplicateTrack: async t => { const d = duplicateTrack(codeRef.current, t); if (await applyCode(d.code, {done: `Duplicated ${t.name}`, undo: true})) setSelected(d.id) },
    deleteTrack: async t => { if (await applyCode(deleteTrack(codeRef.current, t), {done: `Deleted ${t.name}`, undo: true})) setSelected(s => s === t.id ? null : s) },
    addPlugin: async (id, manifest, fn) => {
      const tracks = splitTracks(codeRef.current)
      if (!id && isInstrument(manifest, fn)) {
        const part = instrumentTrack(codeRef.current, manifest, fn, tracks.map(t => t.id))
        if (await applyCode(part.code, {done: 'Created ' + manifest.name + ' track', undo: true})) setSelected(part.id)
        return
      }
      const t = tracks.find(x => x.id === id)
      const next = t && addPluginToTrack(codeRef.current, t, manifest, fn, parseMeta(codeRef.current), [...bundledPlugins(), ...engine.loadedPlugins().map(p => p.manifest).filter(Boolean)])
      if (!next) return say('Choose a layer in the rack or edit this source in code.')
      if (next === codeRef.current) return say(manifest.name + ' is already on this track.')
      if (await applyCode(next, {done: `Added ${manifest.name} to ${t.name}`, undo: true})) setSelected(id)
    },
    renameSection: (bar, name) => applyCode(renameSection(codeRef.current, bar, name)),
    playFrom: bar => { engine.seek(bar); engine.play() },
    loop: (from, to, name) => { engine.setLoop([from, to]); say('Looping ' + name) },
  }), [applyCode, say])

  // Rename a song from the library list or the toolbar.
  const renameSong = useCallback((id, title) => {
    if (id === slugRef.current) return editMeta('title', title)
    if (isLocal(id) && getLocal(id) != null) putLocal(id, setMetaField(getLocal(id), 'title', title))
  }, [editMeta])
  const openFromList = useCallback(id => { if (matchMedia(NARROW).matches) setSidebar(false); if (id !== slugRef.current) return openRef.current(id) }, [])
  // Snapshot the working version, including edits that haven't hit disk.
  const workingSong = useCallback(async (id: string) => {
    if (id === slugRef.current) return {text: codeRef.current, mix: engine.getState().mix}
    if (!folder.isFolderId(id)) {
      const text = read(draftKey(id), null)?.code ?? await songText(id)
      return {text, mix: read(mixKey(id), {})}
    }
    const name = folder.getState().name
    const saved = await songText(id)
    if (folder.getState().name !== name) throw new Error('The connected folder changed')
    const key = projectId(id, saved)
    return {text: read(draftKey(key), null)?.code ?? saved, mix: read(mixKey(key), {})}
  }, [])
  const saveCopy = useCallback(async (source: {slug: string, title: string}, to: string | null) => {
    const {text, mix} = await workingSong(source.slug)
    const copy = isLocal(source.slug) || folder.isFolderId(source.slug) ? text : remixCode(text, source, location.origin)
    const title = parseMeta(copy).title || source.title
    const next = to === null ? createLocal(copy, title) : await folder.createSong(title, copy, to)
    write(mixKey(projectId(next, undefined, to)), mix)
    return next
  }, [workingSong])
  const createRemix = useCallback(source => {
    const dir = folder.getState()
    return saveCopy(source, dir.status === 'open' ? dir.name : null)
  }, [saveCopy])
  const copySong = useCallback(async (song, to: string | null) => {
    try {
      const template = songs.find(s => s.slug === song.slug)
      const id = await saveCopy(template ?? song, to)
      const here = to === null || folder.getState().name === to
      const title = template ? 'Remix saved in ' : 'Copied ' + song.title + ' to '
      toast.success(title + (to ?? 'Your songs'), {
        description: to === null ? 'Saved in this browser.' : folder.slugOf(id) + '.js',
        action: here ? {label: 'Open', onClick: () => {
          if (to !== null && folder.getState().name !== to) return toast.error('Open ' + to + ' to see this copy.')
          openFromList(id)
        }} : undefined,
      })
    } catch (e) { toast.error("Couldn't copy that song", {description: String(e.message ?? e)}) }
  }, [openFromList, saveCopy, songs])
  const duplicateSong = useCallback(async s => {
    try {
      const source = songs.find(song => song.slug === s.slug)
      if (source) {
        const id = await createRemix(source)
        await openFromList(id)
        toast.success('Remix saved in ' + (folder.isFolderId(id) ? folder.getState().name : 'Your songs'))
        return
      }
      const {text} = await workingSong(s.slug)
      const title = s.title + ' copy'
      const copy = setMetaField(text, 'title', title)
      const id = folder.isFolderId(s.slug) ? await folder.createSong(title, copy) : createLocal(copy)
      toast.success(`Duplicated ${s.title}`, {action: {label: 'Open', onClick: () => openFromList(id)}})
    } catch (e) { toast.error("Couldn't duplicate that song", {description: String(e.message ?? e)}) }
  }, [openFromList, songs, createRemix, workingSong])
  const whereOf = (id: string) => folder.isFolderId(id) ? {where: `File: ${folder.slugOf(id)}.js in the connected folder “${folder.getState().name ?? 'folder'}”`}
    : isLocal(id) ? {where: 'Saved in this browser only, not published.'} : {url: SITE_URL + '/s/' + id}
  setReferenceSource(() => slug ? {title: meta.title, slug: folder.isFolderId(slug) ? folder.slugOf(slug) : slug, bpm: meta.bpm, key: meta.key, genre: meta.genre, bars: meta.bars,
    code: code || '', tracks, ...whereOf(slug)} : null)
  useEffect(() => clearPicks, [slug])
  // The right-click menu for a song in the library or on the start screen.
  const songMenu = useCallback((s, where) => {
    const id = s.slug, isOpen = id === slugRef.current, own = isLocal(id), playing = engine.getState().playing
    const playingThis = playing && (isOpen || (!slugRef.current && cuedRef.current === id))
    return [
      !isOpen && {label: 'Open', onAction: () => openFromList(id)},
      {label: 'Copy reference', onAction: () => copySongReference({...s, slug: folder.isFolderId(id) ? folder.slugOf(id) : id}, whereOf(id))},
      (s.hasLinerNotes || (canSave && !own && !folder.isFolderId(id))) &&
        {label: s.hasLinerNotes ? 'Liner notes' : 'Add liner notes…', onAction: () => setNoteSong(s)},
      {label: playingThis ? 'Pause' : 'Play', onAction: () => {
        if (playingThis || isOpen) engine.toggle()
        else if (!slugRef.current) cue(id)
        else Promise.resolve(openFromList(id)).then(() => engine.play())
      }},
      '-',
      (own || canSave || folder.isFolderId(id)) && {label: 'Rename', onAction: () => {
        if (own && !isOpen) setRenaming({id, where})
        else Promise.resolve(isOpen ? null : openFromList(id)).then(() => setTitleEdit(n => n + 1))
      }},
      {label: own || folder.isFolderId(id) ? 'Duplicate' : 'Remix', onAction: () => duplicateSong(s)},
      ...(!guest ? copyActions(s, folderState.status === 'open' ? folderState.name : null, copySong) : []),
      {label: 'Download .js', onAction: async () => { try { downloadCode(isOpen ? codeRef.current : await songText(id), folder.slugOf(id), own || folder.isFolderId(id) ? undefined : location.origin + '/s/' + id); toast(`Downloaded ${folder.slugOf(id)}.js`) } catch (e) { toast.error(String(e.message ?? e)) } }},
      {label: 'Copy listening link', onAction: () => copyListeningLink(workingSong(id).then(async ({text}) => ({
        code: text, title: s.title,
        published: !own && !folder.isFolderId(id) && text === await songText(id) ? id : null,
      })))},
      own && '-',
      own && {label: 'Delete', danger: true, onAction: () => removeMine(id)},
      folder.isFolderId(id) && '-',
      folder.isFolderId(id) && {label: 'Move to trash', danger: true, onAction: () => trashFolderSong(id)},
    ]
  }, [canSave, cue, duplicateSong, openFromList, removeMine, trashFolderSong, folderState.status, folderState.name, guest, copySong, workingSong])
  const {folderMenu, folderPathSheet} = useFolderPathMenu()
  const listProps = {folderMenu, menuFor: songMenu, renaming, onRename: renameSong, onRenameEnd: () => setRenaming(null)}

  const api = useMemo(() => ({
    meta, tracks, songs, code, slug, open, run: () => run(), revert, save, setBpm, toggleLoop, say,
    copy: () => navigator.clipboard.writeText(code),
  }), [meta, tracks, songs, code, slug, open, run, revert, save, setBpm, toggleLoop, say])

  const current = songs.find(s => s.slug === slug)
  const booklet = noteSong ?? (current?.hasLinerNotes ? current : null)
  const original = meta.remix && meta.remix !== slug ? songs.find(s => s.slug === meta.remix) : null
  const notesLabel = current?.hasLinerNotes ? 'Liner notes' : current && canSave ? 'Add liner notes' : null
  const tryDemo = (id: string) => {
    if (cued) stopCue()
    else if (eng.playing || eng.starting) engine.pause()
    setTour(-1)
    setDemoId(id)
  }
  const closeDemo = () => {
    setDemoId('')
    const url = new URL(location.href)
    url.searchParams.delete('demo')
    url.searchParams.delete('lesson')
    if (url.href !== location.href)
      history.replaceState(history.state, '', url)
  }
  const addDemo = demoId !== 'lesson' && !!slug && (slug !== 'demo' || !!tracks.length)
  const keepDemo = async (text: string) => {
    if (addDemo) {
      const part = appendDemo(codeRef.current, text)
      if (!await applyCode(part.code, {done: 'Added demo track', undo: true})) return
      setSelected(part.id)
    } else {
      const id = createLocal(text)
      closeDemo()
      await open(id, {text})
      return
    }
    closeDemo()
  }
  const closeSheet = useCallback(() => setSheet(null), [])
  const showTerminal = useCallback(on => { setTerminal(on); if (on) setTermFocus(n => n + 1) }, [])
  const {share, exportAs} = useExport(code, slug, meta, !!current, tracks.length, disk, sharedSource.current)
  const downloadSong = () => exportAs('js')
  // The surrounding studio owns the visible sidebar for a shared song.
  const toggleSidebar = () => framed ? tellParent({type: '128:sidebar'}) : setSidebar(v => !v)
  useStudioShortcuts({slug, cued, cue, downloadSong, setAutomation, selected, view, terminal, meta, tracks, songs, setSheet, toggleSidebar, setView, setSelected, showTerminal, open, run, save, toggleLoop, say, codeRef, actions})

  // A resolved evaluation can precede React's commit. Acknowledge each agent
  // edit only after the new file, error and save callback are visible together.
  const agentSongs = useMemo(() => [...mine, ...folderState.songs, ...songs], [mine, folderState.songs, songs])
  const bridge = useRef<StudioBridge>(null)
  const [revision, setRevision] = useState(0)
  const pending = useRef<{resolve(): void, reject(error: Error): void} | null>(null)
  const committed = () => new Promise<void>((resolve, reject) => {
    if (!bridge.current) return reject(new Error('128 Computer closed'))
    pending.current = {resolve, reject}
    setRevision(n => n + 1)
  })
  const openForAgent = async (id: string) => {
    const loading = open(id)
    const request = loadId.current
    await loading
    await committed()
    if (request !== loadId.current || bridge.current.slug !== id) throw new Error('Could not open ' + id)
  }
  useLayoutEffect(() => {
    bridge.current = {
      songs: agentSongs, slug, error, open: openForAgent, save, codeNow: () => codeRef.current,
      presence: focus => {
        if (focus) {
          if (focus.track && !tracks.some(t => t.id === focus.track)) throw Error('Unknown track label')
          collaboration.report(focus)
        }
        return {track: tracks.some(t => t.id === selected) ? selected : null, view, playing:engine.getState().playing, bar:Math.floor(engine.position())+1}
      },
      write: async (text, author) => {
        if (diskChanged) return {ok:false,error:'Resolve the conflicting change before editing.'}
        const before = codeRef.current
        clearTimeout(liveTimer.current)
        codeRef.current = text
        setCode(text)
        const request = loadId.current
        const ok = await run(text, true)
        await committed()
        if (request !== loadId.current || codeRef.current !== text) return {ok: false, error: 'Song changed during evaluation'}
        if (ok) feedback(before, text, author || collaboration.browser?.who || 'Browser agent')
        return ok ? {ok} : {ok, error: String(lastError.current?.message ?? lastError.current ?? 'Evaluation failed')}
      },
      restore: async id => {
        const target = folder.historyTarget(slug)
        const draft = codeRef.current, request = loadId.current
        const check = () => {
          if (request !== loadId.current || slugRef.current !== slug || draft !== codeRef.current ||
              folder.historyTarget(slug).root !== target.root) throw new Error('Song changed. Reopen version history.')
        }
        const row = (await versions(target)).find(v => v.id === id)
        if (!row) throw new Error('Unknown version. Check the open song and version ID.')
        check()
        if (diskChanged) throw new Error('Resolve the changes on disk first.')
        if (draft !== disk) await recordVersion(target, disk, {kind:'restore'})
        await recordVersion(target, draft, {kind:'restore'})
        check()
        if (target.root) {
          await folder.writeSong(slug, row.code, {expected: disk, restoring:true})
          check()
        } else {
          if (getLocal(slug) !== disk) throw new Error('The saved song changed. Reopen the song.')
          putLocal(slug, row.code, 'restore')
          pendingLocal.current = null
        }
        setDisk(row.code)
        setDiskChanged(false)
        return bridge.current.write(row.code)
      },
      remix: async () => {
        if (!current) throw new Error('Open a library song to remix it.')
        const id = await createRemix(current)
        await openForAgent(id)
        return id
      },
      create: async text => {
        const id = createLocal(text)
        await openForAgent(id)
        return id
      },
    }
  })
  useLayoutEffect(() => {
    pending.current?.resolve()
    pending.current = null
  }, [revision])
  useLayoutEffect(() => {
    const uninstall = installStudio(() => bridge.current)
    return () => {
      uninstall()
      bridge.current = null
      pending.current?.reject(new Error('128 Computer closed'))
      pending.current = null
    }
  }, [])

  // Commands an agent appends to .128/commands.jsonl (lib/storage/folder.ts).
  const commandCtx = useRef({})
  commandCtx.current = {open, tracks, songs, share}
  useEffect(() => folder.onCommand(c => folder.runCommand(c, commandCtx.current)), [])

  if (initialOpening && opening && !slug && !sandbox && !error) return <div className="openingCover">Opening song…</div>

  return <StudioSession report={collaboration.setRemote} onGain={(who,track,percent) => feedback(code,code,who,{track,percent})} song={sandbox || guest || framed ? null : slug} project={storageId} title={meta.title || slug}>
    <SongTransfers copy={copySong} guest={guest}><div className={'window' + (!booted ? ' prePaint' : sidebar ? '' : ' noSidebar') + (dock ? ' soundsOpen' : '') + (framed ? ' framed' : '')}>
    <StudioMetadata song={current} browse={browse} detail={!!detail} privateSong={!!slug && !current}/>
    {framed ? <div className="sidebar" aria-hidden="true"/> : <Sidebar projects={projects} homeQuery={query} mine={mine} onNew={() => setSheet('new')} slug={slug} cued={cued} playing={eng.playing} onOpen={s => { if (matchMedia(NARROW).matches) setSidebar(false); if (s !== slug) open(s) }} onSounds={toggleSounds} {...listProps} onStickers={() => setSheet(s => s === 'stickers' ? null : 'stickers')} onSettings={() => setSheet('settings')} filter={browse} onFilter={browseFromSidebar} onOpenGitHub={f => openOwnSong(f, open, {onReview: s => bring(s.code, s.title, {shared: true, keep: true, from: s.from})})} guest={guest}/>}
    {sidebar && <div className="drawerScrim" onClick={() => setSidebar(false)} aria-hidden="true"/>}
    {opening && !sandbox && !slug && !error && <div className="openingCover">Opening song…</div>}
    {sandbox ? <SandboxFrame src={sandbox} onKeep={s => bring(s.code, s.title, {shared: true, keep: true})} onLeave={() => home()} onSidebar={toggleSidebar}/>
    : framed && !slug ? <div className="main"><div className="surface welcomeSurface"><div className="loading"><div><div className="spinner"/>Loading song…</div></div></div></div>
    : !slug ? <div className="main"><div className="surface welcomeSurface"><Welcome archive={archive} projects={projects} query={homeQuery} setQuery={setHomeQuery} waiting={waiting} onTour={() => setTour(0)} onWatch={() => { setWatchIntro(true); setTour(0) }} onNotes={setNoteSong} onProject={importProject} onCreate={(t, n) => { track('song_create'); return bring(t, n, {pasted: true, fresh: true}) }} onPaste={() => setSheet('paste')} songs={songs} mine={mine} filter={browse} detail={detail} catalog={catalog} onFilter={filterProjects} onNew={() => setSheet('new')} onRemove={removeMine} onOpen={open} onCommunity={openCommunity} onSidebar={() => setSidebar(v => !v)} cued={cued} loadingCue={!!cued && (previewSource === null || eng.starting)} eng={eng} onCue={cue} onStop={stopCue} {...listProps}/></div></div> :
    <PluginRackProvider code={code} setCode={setCode} onLive={onLive} tracks={tracks} evaluated={evaluated != null}>
    <div className="main">
      <Toolbar onFolderCopy={async name => {
        const id = await saveCopy(current ?? {slug, title: meta.title}, name)
        if (folder.getState().name === name && slug === slugRef.current) await openFromList(id)
      }} code={code} librarySong={!!current} original={original} onOriginal={() => openFromList(original.slug)}
        onTour={() => setTour(0)} agentOpen={agentOpen} setAgentOpen={setAgentOpen} notesLabel={notesLabel} onNotes={() => setNoteSong(current)} meta={meta} edited={edited} dirty={dirty} eng={eng} view={view} setView={setView}
        onSidebar={toggleSidebar} onRun={() => run()} onRevert={revert} onSave={save}
        onHistory={isLocal(slug) || folder.isFolderId(slug) ? () => setSheet('history') : null} canSave={canSave} saveTo={folder.isFolderId(slug) ? folderState.name : null}
        onLoop={toggleLoop} onBpm={setBpm} onExport={id => id === 'zip' ? setProject('export') : id === 'video' ? setSheet('video') : id === 'github' ? setSheet('github') : id === 'community' ? setSheet('community') : exportAs(id)} onMeta={editMeta} titleEdit={titleEdit} onDuplicate={() => duplicateSong({slug, title: meta.title})} onShare={() => { share(); track('share_link') }} agent={(agent?.via === 'remote' ? diskAgent : agent) ?? (agentLive?.song ? null : agentLive)} slug={slug} dock={dock} onDock={toggleDock}/>
      <div className="surface">
        {error && <div className="banner error"><pre>{String(error.message ?? error)}</pre><span className="grow"/>{edited && <Button variant="quiet" onPress={revert}>Revert</Button>}</div>}
        {diskChanged && <div className="banner"><span>{isLocal(slug) || !folder.isFolderId(slug) && !canSave ? 'This song changed in another tab.' : 'This song changed on disk while you had unsaved edits.'}</span><span className="grow"/><Button variant="quiet" onPress={() => resolveDisk(true)}>Keep mine</Button><Button onPress={() => resolveDisk(false)}>{isLocal(slug) || !folder.isFolderId(slug) && !canSave ? 'Load other version' : 'Load disk version'}</Button></div>}
        {!code && !error ? <div className="loading"><div><div className="spinner"/>Loading {current?.title ?? 'song'}…</div></div>
          : tracks.length === 0 && !error && (view === 'visual' || view === 'mix') ? <EmptySong key={slug} onAgent={() => setAgentOpen(true)} onProject={importProject} folder={folder.isFolderId(slug) ? folderState : null} onCode={t => bring(t, undefined, {pasted: true})} onStarter={() => { const next = code.trimEnd() + '\n\n' + STARTER; setCode(next); run(next) }} onShowCode={() => setView('code')}/>
          // Before booting, every view is rendered and CSS shows the saved one.
          : (booted ? [view] : ['visual', 'mix', 'code']).map(v => <div key={v} className="viewPane" data-pane={v}>{v === 'visual' ? <VisualView tourTrack={tour === 2 ? tourTrack?.id : null} meta={meta} analysis={analysis} automation={automation} setAutomation={setAutomation} tracks={tracks} eng={eng} evaluated={evaluated} selected={tourTrack?.id ?? selected} onSelect={setSelected}
              code={code} setCode={setCode} live={live} onRun={() => run()} onLive={onLive} slug={slug} edit={edit} cursor={cursor} actions={actions}/>
          : v === 'mix' ? <MixView onMaster={async () => {
              if ((live && evaluated === code) || await run(code)) setSheet('master')
            }} analysis={analysis} tracks={tracks} eng={eng} code={code} evaluated={evaluated} selected={selected} onSelect={setSelected} actions={actions}/>
          : <CodeView flash={edit} code={code} setCode={setCode} tracks={tracks} actions={actions} live={live} eng={eng} selected={selected} onSelect={setSelected} onRun={() => run()} onLive={onLive}
              terminal={terminal} onTerminal={showTerminal} terminalFocus={termFocus} api={api}/>}</div>)}
      </div>
      <footer className="statusbar">
        <span><i className={'dot ' + (error ? 'err' : eng.playing ? 'live' : '')}/>{eng.loading ? 'Loading sounds…' : error ? <span className="err">Error</span> : eng.playing ? 'Playing' : eng.starting ? 'Starting…' : 'Stopped'}</span>
        {dirty && <span><kbd>⌘↵</kbd>to hear your changes</span>}
        {status && <span>{status}</span>}
        <span className="grow"/>
        <span className="songStats">{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · {meta.bars} {meta.bars === 1 ? 'bar' : 'bars'}</span>
        {notesLabel && <Button variant="plain" className="keysButton linerButton" onPress={() => setNoteSong(current)}><Icon name="booklet" size={15}/>{notesLabel}</Button>}
        {meta.by && <ComposerCredit by={meta.by}/>}
        <Button variant="plain" className="keysButton" onPress={() => setSheet('keys')} tooltip="Keyboard shortcuts" shortcut="?" placement="top end"><kbd>?</kbd>Shortcuts</Button>
        <Button variant="plain" className="keysButton" onPress={openStage} tooltip="Open visuals window" shortcut="V" placement="top end"><kbd>V</kbd>Visuals</Button>
        <Button variant="plain" className="keysButton downloadSong" onPress={downloadSong} isDisabled={!code}
          aria-label="Download .js" aria-describedby="downloadKey" tooltip="Download song code (.js)" shortcut={DOWNLOAD_SHORTCUT} placement="top end">
          <kbd id="downloadKey">{DOWNLOAD_SHORTCUT}</kbd><Icon name="download" size={14}/><span>Download .js</span>
        </Button>
      </footer>
      <nav className="tabBarNav" aria-label="Views">
        <SegmentedControl className="tabBar" label="View" value={view} onChange={setView}
          items={VIEWS.map(([id, icon, label]) => ({id, label, icon: <Icon name={icon} size={20}/>}))}/>
        {notesLabel && <Button variant="plain" className="mobileNotes" aria-label={notesLabel} onPress={() => setNoteSong(current)}>
          <Icon name="booklet" size={20}/>{current.hasLinerNotes ? 'Notes' : 'Add notes'}
        </Button>}
      </nav>
    </div>
    <PluginWindows song={slug}/>
    </PluginRackProvider>}
    {dock === 'sounds' && <SoundsPanel actions={actions} onClose={() => toggleSounds(false)} onManage={() => setSheet('sounds')}/>}
    {dock === 'plugins' && <PluginsPanel onDemo={tryDemo} onClose={() => toggleDock('plugins', false)} code={code} selected={tourTrack?.id ?? selected} onAdd={actions.addPlugin}/>}
    {booklet && <LinerNotes key={booklet.slug} song={booklet} open={!!noteSong}
      initialNotes={booklet.slug === initialSlug ? initialNotes : null} playing={eng.playing && booklet.slug === (slug || cued)} canEdit={canSave} onClose={closeNotes}
      onSaved={() => setSongs(list => list.map(s => s.slug === booklet.slug ? {...s, hasLinerNotes: true} : s))}
      onBar={bar => {
        closeNotes()
        if (matchMedia(NARROW).matches) setSidebar(false)
        if (booklet.slug !== slug) open(booklet.slug, {atBar: bar})
        else if (posReady.current === slug) engine.seek(bar - 1)
        else notesSeek.current = {id: loadId.current, bar}
      }}/>}
    {demoId && <DemoSheet id={demoId} add={addDemo} onClose={closeDemo} onKeep={keepDemo}/>}
    {tour >= 0 && !sheet && !shared && !noteSong && <StudioTour watchIntro={watchIntro} onAgent={() => { setTour(-1); setAgentOpen(true) }} onLesson={() => tryDemo('lesson')} song={!!slug} hasTracks={!!tracks.length} step={tour} setStep={setTour}
      pauseStudio={() => cued ? stopCue() : engine.pause()}
      newSong={() => { setTour(-1); setSheet('new') }}
      start={() => {
        if (!tracks.length) {
          const demo = songs.find(s => s.slug === 'iron-bend') ?? songs[0]
          if (!demo) { setTour(6); return }
          open(demo.slug)
        }
        setTour(1)
      }}/>}
    {sheet === 'history' && slug && <HistorySheet key={slug} slug={slug} code={code} onClose={closeSheet}
      onCopy={async text => {
        const title = parseMeta(text, slug).title + ' copy'
        const copy = setMetaField(text, 'title', title)
        const id = isLocal(slug) ? createLocal(copy) : await folder.createSong(title, copy)
        closeSheet()
        await open(id)
      }}/>}
    {sheet === 'master' && slug && <MasterSheet key={slug} code={code} song={meta} eng={eng} onClose={closeSheet}
      onApply={next => applyCode(next, {done: 'Master updated', undo: true})}/>}
    {project && <ProjectSheet key={project === 'export' ? slug : project.name + project.lastModified} file={project} code={code} slug={slug}
      inLibrary={!!current} onClose={() => setProject(null)} onImport={text => openRef.current(createLocal(text), {text})}/>}
    {sheet === 'video' && <VideoSheet key={slug} song={meta} code={code} loop={eng.loop} onClose={closeSheet}/>}
    {sheet === 'github' && slug && <GitHubSheet key={slug} code={code} slug={slug} title={meta.title} onClose={closeSheet} onSavedCode={next => { codeRef.current = next; setCode(next) }} onOpenFile={f => openOwnSong(f, open, {conflict: true, onReview: s => bring(s.code, s.title, {shared: true, keep: true, from: s.from})})}/>}
    {sheet === 'community' && slug && <CommunitySheet key={slug} code={code} slug={slug} onClose={closeSheet}/>}
    {sheet === 'sounds' && <SoundsSheet onClose={() => setSheet(null)}/>}
    {sheet === 'keys' && <ShortcutsSheet onClose={closeSheet}/>}
    {sheet === 'settings' && <Settings onClose={closeSheet} mine={mine}/>}
    {status && !slug && <div className="toast" role="status">{status}</div>}
    {folderPathSheet}
    {folderState.pendingFolder && <FolderConnection {...folderState.pendingFolder} expectedFolder={waiting?.setup ? folderFromLocation() : null}/>}
    <ContextMenuHost/>
    <Toaster position="bottom-right" visibleToasts={3} gap={6}
      offset={{bottom: 'var(--notice-bottom)', right: 'var(--notice-right)'}}
      mobileOffset={{bottom: 'var(--notice-bottom)', left: 8, right: 8}}
      toastOptions={{unstyled: true, classNames: {toast: 'sToast', title: 'sTitle', description: 'sDesc', actionButton: 'sAction', cancelButton: 'sAction sCancel', error: 'sError', warning: 'sWarning', success: 'sSuccess'}}}/>
    {(sheet === 'new' || sheet === 'paste') && <NewSongSheet initialPaste={sheet === 'paste'} onBeat={(title = 'First beat') => {
      track('song_create')
      setView('visual')
      const beat = BLANK(title) + STARTER
      if (canSaveRef.current || folder.getState().status === 'open') return createOnDisk(title, beat)
      return place(beat, title, true)
    }} onWriteCode={title => {
      track('song_create')
      setView('code')
      return bring(null, title, {pasted: true, fresh: true})
    }} onProject={importProject} onClose={closeSheet} onCreate={(t, n) => { track('song_create'); return bring(t, n, {pasted: true, fresh: true}) }}/>}
    {shared && <SharedSongSheet shared={shared} folder={folderState.status === 'open' ? folderState.name : null} onCancel={() => setShared(null)}
      onBring={async ({disconnect = false} = {}) => { const s = shared; setShared(null); if (disconnect) await folder.close().catch(() => {}); s.go() }}/>}
    <StickerBoard home={!slug} tray={sheet === 'stickers'} onCloseTray={closeSheet} onOpenTray={() => setSheet('stickers')}/>
  </div></SongTransfers></StudioSession>
}
