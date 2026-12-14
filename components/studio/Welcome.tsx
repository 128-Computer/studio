'use client'
import {onFrame} from '../../lib/audio/frame'
// The project chooser shares one search and preview player across both layouts.
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {DialogTrigger, Dialog, Button as RACButton} from 'react-aria-components'
import LiveCover from '../brand/LiveCover'
import {motionFor} from '../scenes/covers'
import ProviderMark from '../brand/ProviderMark'
import type {parseMeta} from '../../lib/song/parse'
import Icon from '../Icon'
import {formatTime, formatBar, sectionAt} from '../../lib/song/parse'
import {Sticker, Drummer} from '../stickers/Stickers'
import {CONTRIBUTE_URL, DONATE_URL} from '../../lib/site'
import {pickSongFile} from '../../lib/songDrop'
import SongBrief from './SongBrief'
import {NewSongTile} from './BringSong'
import {Button, IconButton, InlineEdit, NavLink, Popover, Tooltip, contextMenu, SearchField, SegmentedControl, MenuButton} from '../ui'
import {toast} from 'sonner'
import {setSetting, useSettings} from '../../lib/storage/settings'
import * as folder from '../../lib/storage/folder'
import type {LibrarySong} from '../../lib/contracts'
import {newest, sortSongs, type SongColumn} from '../../lib/song/sort'
import {useSongDrag} from './SongDrag'
import SongTable from './SongTable'
import PreviewButton from './PreviewButton'
import {SongPages, useSongPage, type CollectionPosition} from './SongPages'
import {songUrl} from '../../lib/songUrl'
import CommunityBrowser, {CommunityRow} from '../community/CommunityBrowser'
import CatalogView from '../catalog/CatalogView'

// The grid and table share one cursor per collection. Switching layouts
// keeps the same results. A new query, folder or sort starts on page one.
function useCollection(songs: LibrarySong[], q: string, source: string, saved?: CollectionPosition) {
  const [sort, setSort] = useState(saved?.source === source ? saved.sort : newest)
  const matches = useMemo(() => {
    // All three sources are already newest first.
    return sort.column === 'modified' && sort.descending ? songs : sortSongs(songs, sort)
  }, [songs, sort])
  const page = useSongPage(matches, {scope: JSON.stringify([source, q, sort]), initial: saved?.source === source ? saved.index : 0})
  const position = useMemo(() => ({source, sort, index: page.index}), [source, sort, page.index])
  function onSort(column: SongColumn) {
    setSort({column, descending: sort.column === column ? !sort.descending : column === 'modified'})
    const h = page.heading.current
    if (h && h.getBoundingClientRect().top < h.closest('.welcome').getBoundingClientRect().top) {
      h.scrollIntoView({block: 'start'})
    }
  }
  return {page, position, onSort}
}

export default function Welcome({folderMenu, archive, projects, query, setQuery, waiting = null, onTour, onWatch, onNotes, onProject, onCreate, onPaste, songs: all, mine = [], filter = 'all', detail = null, catalog: catalogData = undefined, onFilter, onNew, onRemove, onOpen, onCommunity, onSidebar, cued, loadingCue, eng, onCue, onStop, menuFor, renaming, onRename, onRenameEnd}) {
  const drag = useSongDrag()
  const dir = folder.useFolder()
  const table = useSettings().libraryView === 'table'
  const {latest, count, total} = projects
  const originals = useMemo(() => new Map<string, string>(all.map(s => [s.slug, s.title])), [all])
  const community = filter === 'community'
  const catalog = filter === 'plugins' || filter === 'sounds' ? filter : null
  const starting = filter === 'all' && !waiting && !mine.length && !dir.songs.length && dir.status !== 'open'
  const heading = filter === 'all' ? starting ? 'Make a song' : 'Open a song' : community ? 'Community' : catalog === 'plugins' ? 'Plugins' : catalog === 'sounds' ? 'Sounds' : filter === 'recent' ? 'Recently added' : filter.slice(6)
  const saved = archive.current?.filter === filter ? archive.current : null
  const scope = JSON.stringify([filter, query.trim().toLowerCase()])
  const library = useCollection(projects.library, scope, filter, saved?.library)
  const personal = useCollection(projects.mine, scope, 'mine', saved?.mine)
  const connected = useCollection(projects.folder, scope, dir.name, saved?.folder)
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = scroller.current
    const previous = archive.current
    el.scrollTop = previous?.filter === filter ? previous.scrollTop : 0
    return () => {
      if (archive.current) archive.current.scrollTop = el.scrollTop
    }
  }, [archive, filter])
  useLayoutEffect(() => {
    archive.current = {filter, library: library.position, mine: personal.position, folder: connected.position, scrollTop: 0}
  }, [archive, filter, library.position, personal.position, connected.position])
  const playingSong = cued && (mine.find(s => s.slug === cued) ?? all.find(s => s.slug === cued) ?? dir.songs.find(s => s.slug === cued))
  // Folder song IDs are local to the active directory. A preview must not
  // follow an identically named file when switching from the sidebar either.
  const previousFolder = useRef(dir.name)
  useEffect(() => {
    if (folder.isFolderId(cued) && (previousFolder.current !== dir.name || !playingSong)) onStop()
    previousFolder.current = dir.name
  }, [dir.name, cued, playingSong, onStop])

  const [mcpCopied, setMcpCopied] = useState(false)
  const showTools = !starting || table || !!query.trim() || total > 8
  async function copyMcpUrl() {
    try {
      await navigator.clipboard.writeText('https://128.computer/mcp')
      setMcpCopied(true)
      toast.success('Copied https://128.computer/mcp')
    } catch {
      toast.error('Copy https://128.computer/mcp from Setup guide')
    }
  }
  async function openStartFolder() {
    try {
      if (dir.status === 'prompt') await folder.reconnect()
      else await folder.pick()
      const err = folder.getState().error
      if (err) toast.error(err)
    } catch (e) { toast.error(String(e?.message ?? e)) }
  }
  const list = {menuFor, renaming, onRename, onRenameEnd, cued, loadingCue, onOpen, onCue}
  function collection(group: ReturnType<typeof useCollection>, label: string, name: string, local = false) {
    const {page, position, onSort} = group
    const contents = <>
      <div className="welcomeSection">
        <h2 ref={page.heading} tabIndex={-1} title={name} {...(group === connected ? folderMenu(name) : {})}>{name}</h2>
        <SongPages page={page} label={label}/>
      </div>
      {table && page.total > 0
        ? <SongTable {...list} songs={page.items} label={name} sort={position.sort} onSort={onSort} playing={eng.playing}
            originals={originals} details={s => <SongDetails s={s} onNotes={onNotes}/>}/>
        : <div className="welcomeGrid">
          {local && !query.trim() && filter === 'all' && <NewSongTile onClick={onNew}/>}
          {page.items.map(s => <Card key={s.slug} s={s} original={originals.get(s.remix)} eng={eng} onNotes={onNotes} onRemove={local ? onRemove : undefined} {...list}/>)}
          {!page.total && <div className="empty welcomeEmpty"><Sticker name="headphones" size={88} tilt={-8}/><p>{query.trim() ? 'No songs match “' + query + '”.' : 'No songs in this view.'}</p></div>}
        </div>}
    </>
    return group === library ? contents : <div className="songCollection" {...drag.target(local ? null : dir.name, 'collection')}>{contents}</div>
  }

  if (waiting?.setup) return <div className="welcome setupSong" ref={scroller}>
    <section aria-labelledby="setupSongHeading">
      <Sticker name="computer" size={88} tilt={-6}/>
      <h1 id="setupSongHeading">Open {waiting.song}.js</h1>
      {waiting.supported ? <>
        <p>Choose the music folder your AI used for this song (<b>{waiting.folder}</b>). Only connect a folder you trust.</p>
        <p>Once it opens, press Play. Ask your AI for a change and you’ll hear each save here.</p>
      </> : <p>Open this link in desktop Chrome or Edge on the computer where your AI saved the song.</p>}
      <div>
        {waiting.supported && <Button variant="primary" onPress={waiting.connect}><Icon name="folder" size={15}/>{waiting.known ? 'Open ' + waiting.folder : 'Choose the folder…'}</Button>}
        <Button variant="quiet" href="/">Go to library</Button>
      </div>
    </section>
  </div>

  return <div className="welcome" ref={scroller}>
    <header className="welcomeHead" data-starting={starting || undefined}>
      <div className="welcomeBar">
        <div className="welcomeTitle">
          <IconButton className="welcomeMenu" label="Library" tooltip="Show or hide the library" shortcut="⌘0" onPress={onSidebar}><Icon name="sidebar"/></IconButton>
          {detail ? <div className="catalogHeading">{heading}</div> : <h1>{heading}</h1>}
          <Button variant="quiet" className="tourStart" onPress={onTour}>Tour</Button>
          {starting && <Button variant="quiet" href="/guide">Guide</Button>}
        </div>
        <div className="welcomeActions">
          <div className="welcomeStickers"/>
          {!starting && <Button variant="quiet" href="/guide">Guide</Button>}
          {!starting && <>
          <Button variant="quiet" href="/about">About</Button>
          <Button variant="quiet" href={CONTRIBUTE_URL} target="_blank" rel="noopener noreferrer" tooltip="How to contribute, on GitHub"><Icon name="github" size={14}/>Contribute</Button>
          <Button variant="quiet" href={DONATE_URL || '/about#support'} target={DONATE_URL ? '_blank' : undefined} rel="noopener noreferrer" tooltip={DONATE_URL ? 'Leave a one-time tip on Stripe' : undefined}><Icon name="heart" size={14}/>Tip jar</Button></>}
          {(table || !personal.page.total || !!query.trim() || filter !== 'all') && <Button className="welcomeNew" onPress={onNew}><Icon name="plus" size={13}/>New song</Button>}
          {latest && !community && !catalog && <PreviewButton variant="newest" loading={latest.slug === cued && loadingCue}
            playing={latest.slug === cued && eng.playing} onPress={() => onCue(latest.slug)}/>}
        </div>
      </div>
      {!starting && <p>{catalog === 'plugins' ? <>Try an instrument or effect. Open a plugin, press play, and adjust the controls to hear what changes. Made one? <a href="/guide/github#contribute">Add it to the library</a>.</> : catalog === 'sounds' ? <>Press play to preview a sound. Copy its code into your song to use it. Have recordings to share? <a href="/guide/github#contribute">Contribute a pack</a>.</> : community ? <>Hear what people are making with code and AI. You can read each song’s code before you play it. <a href="/community#how">How we pick songs</a>.</> : filter === 'all' ? <>Open a project or start a new song with your AI.</> : <>{count} of {total} songs. <button className="linkButton" onClick={() => onFilter?.('all')}>Show all</button></>}</p>}
      {starting && <div className="agentStart">
        <SongBrief home/>
        <div className="startWays" aria-label="Three ways to work with an agent">
          <div className="startWay">
            <h3>Local folder <span className="wayBadge">Best</span></h3>
            <p>Using an app or terminal (Claude Code, Codex, Cursor)? Connect a folder so every save reloads live.</p>
            <div className="startWayActions">
              {dir.supported
                ? <Button small onPress={openStartFolder}><Icon name="folder" size={13}/>{dir.status === 'prompt' ? 'Reconnect ' + dir.name : 'Open a folder…'}</Button>
                : <span className="startWayNote">Use desktop Chrome or Edge</span>}
              <button type="button" className="watchIntro" onClick={onWatch} aria-label="Watch the 44-second local folder walkthrough">0:44 demo</button>
            </div>
          </div>
          <div className="startWay">
            <h3>Web chat · Paste or drop</h3>
            <p>On Claude or ChatGPT web? Copy its code block and press <kbd>⌘V</kbd> anywhere here, or drop a .js file.</p>
            <div className="startWayActions">
              <Button small onPress={onPaste}><Icon name="copy" size={12}/>Paste code</Button>
              <Button small variant="quiet" onPress={async () => { const f = await pickSongFile(onProject); if (f) onCreate?.(f.text, f.name) }}>Choose .js…</Button>
            </div>
          </div>
          <div className="startWay">
            <h3>Web chat · Live MCP</h3>
            <p>Want live edits from web chat? Add 128.computer/mcp once in Claude or ChatGPT settings (no sign-in).</p>
            <div className="startWayActions">
              <Button small onPress={copyMcpUrl}><Icon name="copy" size={12}/>{mcpCopied ? 'Copied URL' : 'Copy MCP URL'}</Button>
              <a href="/guide/agent#remote-mcp">How to add</a>
            </div>
          </div>
        </div>
      </div>}
    </header>
    {waiting && <div className="welcomeWaiting" role="status">
      <Icon name="folder" size={18}/>
      <span><b>{waiting.song}</b> is a song in {waiting.known ? waiting.folder : <>a folder on your computer ({waiting.folder})</>}.{' '}
        {waiting.supported ? 'Connect it to open the song.' : 'Folders need Chrome, Edge or Arc.'}</span>
      {waiting.supported && <Button variant="primary" onPress={waiting.connect}>{waiting.known ? `Open ${waiting.folder}` : 'Choose the folder…'}</Button>}
    </div>}
    {catalog ? detail ?? <CatalogView kind={catalog} initial={catalogData}/> : community ? <CommunityBrowser onOpen={onCommunity}/> : <>
    {showTools && <div className="welcomeTools">
      <SearchField className="welcomeSearch" label="Filter songs" value={query} onChange={setQuery}/>
      <SegmentedControl className="segmented libraryView" label="Library view" value={table ? 'table' : 'grid'}
        onChange={id => setSetting('libraryView', id)} items={[
          {id: 'grid', label: 'Grid view', tooltip: 'Grid view', hideLabel: true, icon: <Icon name="grid" size={16}/>},
          {id: 'table', label: 'Table view', tooltip: 'Table view', hideLabel: true, icon: <Icon name="rows" size={17}/>},
        ]}/>
      {dir.supported && <div className="folderDestination" {...(dir.status === 'open' ? drag.target(dir.name, 'picker') : {})}><FolderPicker dir={dir} folderMenu={folderMenu}/></div>}
    </div>}
    {dir.status === 'open' && connected.page.total > 0 && collection(connected, 'folder', dir.name)}
    {personal.page.total > 0 && collection(personal, 'your songs', 'Your songs', true)}
    {filter === 'all' && !query.trim() && <CommunityRow onOpen={onCommunity} onSeeAll={() => onFilter?.('community')}/>}
    {(library.page.total > 0 || !(personal.page.total || connected.page.total)) &&
      collection(library, 'library', filter === 'all' ? `Library · ${library.page.total} ${library.page.total === 1 ? 'song' : 'songs'}` : 'Library')}
    {library.page.last > 0 && <div className="welcomeSection welcomePagesEnd"><span/><SongPages page={library.page} label="library"/></div>}
    </>}
    {playingSong && <NowPlaying key={playingSong.slug} song={playingSong} eng={eng} loading={loadingCue} onOpen={() => onOpen(playingSong.slug)} onToggle={() => onCue(playingSong.slug)} onStop={onStop}/>}
  </div>
}

function FolderPicker({dir, folderMenu}) {
  const active = dir.status === 'open'
  const current = active ? dir.name : dir.status === 'prompt' ? 'Reconnect ' + dir.name : 'Open a folder…'
  const [busy, setBusy] = useState(false)
  async function choose(id: string) {
    if (busy) return
    setBusy(true)
    try {
      if (id === 'pick') await folder.pick()
      else if (id === 'reconnect') await folder.reconnect()
      else await folder.switchTo(id.slice(7))
      const error = folder.getState().error
      if (error) toast.error(error)
    } catch (e) { toast.error(String(e?.message ?? e)) }
    finally { setBusy(false) }
  }
  const items = [
    ...(dir.status === 'prompt' ? [{id: 'reconnect', label: current}] : []),
    ...dir.others.map(name => ({id: 'folder:' + name, label: name})),
    {id: 'pick', label: active ? 'Add a folder…' : 'Open a folder…'},
  ]
  return !active && items.length === 1
    ? <IconButton label="Open a folder…" onPress={() => choose('pick')} isDisabled={busy}><Icon name="folder" size={17}/></IconButton>
    : <MenuButton context={active ? folderMenu(dir.name) : undefined} className="folderPicker" label={'Switch folder · ' + current} tooltip={'Switch folder · ' + current}
        items={items} onAction={id => choose(String(id))}>
        <Icon name="folder" size={16}/><span>{current}</span><Icon name="chevronDown" size={12}/>
      </MenuButton>
}

function Card({s, original = undefined, onNotes, cued, loadingCue, eng, onOpen, onCue, onRemove = undefined, menuFor, renaming, onRename, onRenameEnd}) {
  const drag = useSongDrag()
  const on = s.slug === cued, playing = on && eng.playing
  const length = s.bars && s.bpm ? formatTime(s.bars * 240 / s.bpm) : ''
  const detail = original ? 'Remix of ' + original : s.genre || (length ? '' : s.file || 'In this browser')
  return <div {...(renaming?.id === s.slug ? {} : drag.source(s))} className={'songCard' + (on ? ' cued' : '')} {...(menuFor ? contextMenu(() => menuFor(s, 'welcome'), {label: s.title}) : {})}>
    <div className="songCardArt">
      <NavLink className="songCardOpen" href={songUrl(s.slug)} onOpen={() => onOpen(s.slug)} aria-label={`Open ${s.title}`}><LiveCover song={s} playing={playing} size="large" res="card"/></NavLink>
      <PreviewButton variant="card" title={s.title} loading={on && loadingCue} playing={playing}
        shortcut={on ? 'Space' : undefined} onPress={() => onCue(s.slug)}/>
      {onRemove && <IconButton plain className="songCardRemove" label={`Remove ${s.title} from this browser`} tooltip="Remove from this browser" placement="top" onPress={() => onRemove(s.slug)}>×</IconButton>}
      {playing && !motionFor(s) && <Drummer size={58} className="songCardDrummer"/>}
    </div>
    {renaming?.id === s.slug && renaming.where === 'welcome' ? <div className="songCardText renaming">
      <InlineEdit value={s.title} label={'Rename ' + s.title} onCommit={v => { onRenameEnd?.(); onRename?.(s.slug, v) }} onCancel={onRenameEnd}/>
    </div> : <div className="songCardCaption">
      <NavLink className="songCardText" href={songUrl(s.slug)} onOpen={() => onOpen(s.slug)} tabIndex={-1}>
        <b title={s.title}>{s.title}</b>
        <span className="songCardMeta">
          {detail && <span className="songCardDetail" title={detail}>{detail}</span>}
          {length && <span className="songDuration">{detail && ' · '}{length}</span>}
        </span>
      </NavLink>
      <SongDetails s={s} onNotes={onNotes}/>
    </div>}
  </div>
}

function SongDetails({s, onNotes}) {
  return <>
    {s.hasLinerNotes && <IconButton label={'Liner notes for ' + s.title} tooltip="Liner notes" className="songCardNotes" onPress={() => onNotes(s)}><Icon name="booklet" size={16}/></IconButton>}
    <CardCredit song={s}/>
  </>
}

// One mark for the first credited model. Keep collaborators and roles in the full byline.
function CardCredit({song}: {song: ReturnType<typeof parseMeta>}) {
  const credit = song.credits?.find(c => c.maker)
  if (!credit) return null
  const {maker, name, note} = credit
  const model = name + (note ? ' (' + note + ')' : '')
  const label = name.toLowerCase() === maker.toLowerCase() ? model : maker + ' · ' + model
  return <DialogTrigger>
    <Tooltip content={<span className="songCreditTip">{label}</span>} placement="top">
      <RACButton className="iconButton songCardCredit" aria-label={'Credits for ' + song.title + ' — ' + label}>
        <ProviderMark maker={maker}/>
      </RACButton>
    </Tooltip>
    <Popover placement="top end" isNonModal>
      <Dialog className="songCreditDetails" aria-label={'Credits for ' + song.title}>
        {song.by.toLowerCase() !== maker.toLowerCase() && <b>{maker}</b>}
        {song.by}
      </Dialog>
    </Popover>
  </DialogTrigger>
}

function NowPlaying({song, eng, loading, onOpen, onToggle, onStop}) {
  const drag = useSongDrag()
  const bar = useRef<HTMLSpanElement>(null), sect = useRef<HTMLSpanElement>(null)
  const slider = useRef<HTMLInputElement>(null), elapsed = useRef<HTMLSpanElement>(null)
  const bars = loading ? song.bars : eng.bars
  const cps = loading ? song.bpm / 240 : eng.cps
  const duration = formatTime(bars / cps)
  useEffect(() => {
    const input = slider.current
    if (!input || loading) return
    let scrubbing = false, lastTime = ''
    const draw = (pos: number) => {
      const time = formatTime(pos / cps)
      const beat = formatBar(Math.min(pos, bars - .001))
      const section = sectionAt(song, pos)?.name ?? ''
      if (bar.current && bar.current.textContent !== beat) bar.current.textContent = beat
      if (sect.current && sect.current.textContent !== section) sect.current.textContent = section
      if (elapsed.current && time !== lastTime) {
        lastTime = time
        elapsed.current.textContent = time
        input.setAttribute('aria-valuetext', time + ' of ' + duration)
      }
      input.style.setProperty('--fill-to', pos / bars * 100 + '%')
    }
    const tick = () => {
      if (scrubbing) return
      const pos = Math.max(0, Math.min(engine.position(), bars))
      input.valueAsNumber = pos
      draw(pos)
    }
    // Native input previews the drag. Change seeks once on release or per key press.
    const preview = () => { scrubbing = true; draw(input.valueAsNumber) }
    const commit = () => { scrubbing = false; engine.seek(input.valueAsNumber) }
    const cancel = () => { scrubbing = false; tick() }
    input.addEventListener('input', preview)
    input.addEventListener('change', commit)
    input.addEventListener('pointercancel', cancel)
    tick()
    const stop = onFrame(tick)
    return () => {
      stop()
      input.removeEventListener('input', preview)
      input.removeEventListener('change', commit)
      input.removeEventListener('pointercancel', cancel)
    }
  }, [song, loading, bars, cps, duration])
  return <div className="nowPlaying" role="region" aria-label="Now playing">
    <Drummer size={46}/>
    <div className="nowText" {...drag.source(song)}>
      <b>{song.title}</b>
      {loading && <span role="status">Loading…</span>}
      <span hidden={loading}><span ref={sect}/> · Bar <span ref={bar}>001.1</span></span>
    </div>
    <div className="nowTrack">
      <span ref={elapsed}>0:00</span>
      <input ref={slider} type="range" aria-label="Seek" min={0} max={bars} step="any" defaultValue={0} disabled={loading}/>
      <span>{duration}</span>
    </div>
    <PreviewButton variant="player" loading={loading} playing={eng.playing} shortcut="Space" onPress={onToggle}/>
    <IconButton label="Stop" placement="top" onPress={onStop}><Icon name="stop" size={16}/></IconButton>
    <Button onPress={onOpen}>Open</Button>
  </div>
}
