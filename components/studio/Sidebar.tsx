'use client'
import {useSongDrag} from './SongDrag'
import {useEffect, useMemo, useState} from 'react'
import Icon from '../Icon'
import LiveCover from '../brand/LiveCover'
import {CONTRIBUTE_URL, DONATE_URL} from '../../lib/site'
import {Button, IconButton, InlineEdit, NavLink, contextMenu, SearchField} from '../ui'
import {type browseProjects, searchSongs} from '../../lib/song/search'
import {SongPages, useSongPage} from './SongPages'
import {songUrl} from '../../lib/songUrl'
import * as folder from '../../lib/storage/folder'
import {useNarrow} from '../../lib/useNarrow'
import {useCommunity} from '../community/useCommunity'
import GitHubSongs from '../github/GitHubSongs'
import {useAllLinks} from '../../lib/github/linked'
import AccountButton from '../account/AccountButton'

const GENRE_COLORS = ['#0a84ff', '#bf5af2', '#ff9f0a', '#30d158', '#ff375f', '#64d2ff', '#ffd60a', '#5e5ce6']

export default function Sidebar({folderMenu, projects, homeQuery, mine = [], onNew, slug, cued, playing, onOpen, onSounds, onStickers, onSettings, filter = 'all', onFilter, menuFor, renaming, onRename, onRenameEnd, onOpenGitHub = null, guest = false}) {
  const drag = useSongDrag()
  const menu = s => menuFor ? contextMenu(() => menuFor(s, 'sidebar'), {label: s.title}) : {}
  const [query, setQuery] = useState('')
  useEffect(() => { if (!slug) setQuery('') }, [slug])
  const dir = folder.useFolder()
  const narrow = useNarrow()
  const community = useCommunity()
  const links = useAllLinks()
  // Previewing a song changes playback without changing the current page.
  const activeSlug = slug || cued
  const playingSlug = playing ? activeSlug : null
  const syncBadge = (id: string) => {
    const l = links[id]
    if (!l) return null
    return <span className="syncMark" title={`Linked to GitHub · ${l.owner}/${l.repo}`} aria-label={`Linked to GitHub ${l.owner}/${l.repo}`}><Icon name="github" size={12}/></span>
  }
  const folderRow = s => <NavLink key={s.slug} className="sideRow songRow" href={songUrl(s.slug)} current={s.slug === slug} onOpen={() => onOpen(s.slug)} title={s.file} {...menu(s)} {...drag.source(s)}>
    <LiveCover song={s} playing={s.slug === playingSlug}/>
    <span className="songText"><b>{s.title}</b><span className="sub">{[s.genre, s.file].filter(Boolean).join(' · ')}</span></span>
    {syncBadge(s.slug)}
    {s.slug === playingSlug && <span className="playingDot"><Icon name="wave2" size={14}/></span>}
  </NavLink>
  const {genres, recent, total, mine: personalSongs, folder: files, library: originals}: ReturnType<typeof browseProjects> = projects
  const q = slug ? query.trim().toLowerCase() : ''
  const shownMine = useMemo(() => searchSongs(personalSongs, q), [personalSongs, q])
  const shownFolder = useMemo(() => searchSongs(files, q), [files, q])
  const shown = useMemo(() => searchSongs(originals, q), [originals, q])
  const options = {scope: JSON.stringify([filter, homeQuery, q]), active: activeSlug, sidebar: true}
  const personal = useSongPage(shownMine, options)
  const connected = useSongPage(shownFolder, {...options, scope: JSON.stringify([dir.name, options.scope])})
  const library = useSongPage(shown, options)

  return <aside className="sidebar" aria-label="Library">
    <div className="sideTop">
      <NavLink className="brandRow" href="/" onOpen={() => onFilter('all')} title="All songs">
        <div className="brandMark">128</div>
        <div className="brandName">128<span>.computer</span></div>
      </NavLink>
      <IconButton className="sideTopIcon" label="Stickers" placement="bottom" onPress={onStickers}><Icon name="sticker" size={16}/></IconButton>
    </div>
    {!guest && <div className="sideCreateWrap">
      <Button className="sideCreate" onPress={onNew}><Icon name="plus" size={14}/>New song</Button>
    </div>}
    {slug && <SearchField label="Search songs" value={query} onChange={setQuery}/>}
    <div className="sideScroll">
      <div className="sideHeading">Browse</div>
      <Button variant="plain" className="sideRow" current={filter === 'all'} onPress={() => onFilter('all')}><span className="sideIcon"><Icon name="library" size={16}/></span>All Songs<span className="count">{total}</span></Button>
      <Button variant="plain" className="sideRow" current={filter === 'recent'} onPress={() => onFilter('recent')}><span className="sideIcon"><Icon name="clock" size={16}/></span>Recently Added<span className="count">{recent}</span></Button>
      <Button variant="plain" className="sideRow" current={filter === 'community'} onPress={() => onFilter('community')}><span className="sideIcon"><Icon name="disc" size={16}/></span>Community{community.index && <span className="count">{community.index.songs.length}</span>}</Button>
      {(['plugins', 'sounds'] as const).map(f => <NavLink key={f} className="sideRow" href={'/' + f} current={filter === f} onOpen={() => onFilter(f)}>
        <span className="sideIcon"><Icon name={f === 'plugins' ? 'plug' : 'wave2'} size={16}/></span>{f === 'plugins' ? 'Plugins' : 'Sounds'}</NavLink>)}
      {genres.length > 0 && <>
        <div className="sideHeading">Genres</div>
        {genres.map(([g, n], i) => <Button key={g} variant="plain" className="sideRow" current={filter === 'genre:' + g} onPress={() => onFilter(filter === 'genre:' + g ? 'all' : 'genre:' + g)}>
          <span className="genreDot" style={{'--c': GENRE_COLORS[i % GENRE_COLORS.length]}}/>{g}<span className="count">{n}</span>
        </Button>)}
      </>}
      {!guest && <>
      {dir.status === 'open' && <div {...drag.target(dir.name)}>
        <div className="sideHeading sideHeadingRow sideFolderHeading"><span ref={connected.heading} tabIndex={0} title={dir.path || dir.name} {...folderMenu(dir.name)}>{dir.name}</span><span className="sideHeadingTools">
          <IconButton plain className="sideHeadingAdd" label={`New song in ${dir.name}`} placement="right" onPress={onNew}><Icon name="plus" size={13}/></IconButton>
          <IconButton plain className="sideHeadingAdd" label={`Close ${dir.name}`} tooltip="Close this folder (the files stay)" placement="right" onPress={() => folder.disconnect()}><Icon name="close" size={12}/></IconButton>
        </span></div>
        {connected.items.map(folderRow)}
        <SongPages page={connected} label="folder"/>
        {!dir.songs.length && <div className="empty">No songs in this folder yet.</div>}
      </div>}
      <div {...drag.target(null)}>
        {(dir.status !== 'open' || shownMine.length > 0) && <div className="sideHeading sideHeadingRow"><span ref={personal.heading} tabIndex={-1}>Your songs</span><IconButton plain className="sideHeadingAdd" label="New song" placement="right" onPress={onNew}><Icon name="plus" size={13}/></IconButton></div>}
        {dir.status === 'open' && !shownMine.length && drag.active && <div className="sideHeading">Your songs</div>}
        {personal.items.map(s => renaming?.id === s.slug && renaming.where === 'sidebar' ? <div key={s.slug} className="sideRow songRow renaming">
          <LiveCover song={s} playing={s.slug === playingSlug}/>
          <span className="songText"><InlineEdit value={s.title} label={'Rename ' + s.title} onCommit={v => { onRenameEnd?.(); onRename?.(s.slug, v) }} onCancel={onRenameEnd}/></span>
        </div> : <NavLink key={s.slug} className="sideRow songRow" href={songUrl(s.slug)} current={s.slug === slug} onOpen={() => onOpen(s.slug)} {...menu(s)} {...drag.source(s)}>
          <LiveCover song={s} playing={s.slug === playingSlug}/>
          <span className="songText"><b>{s.title}</b><span className="sub">{[s.genre, 'In this browser'].filter(Boolean).join(' · ')}</span></span>
          {syncBadge(s.slug)}
          {s.slug === playingSlug && <span className="playingDot"><Icon name="wave2" size={14}/></span>}
        </NavLink>)}
        <SongPages page={personal} label="your songs in sidebar"/>
      </div>
      {dir.supported && !narrow && dir.others?.map(name => <div key={name} {...drag.target(name)}>
        <Button variant="plain" className="sideRow sideNew" {...folderMenu(name)} tooltip={`Switch to ${name}`} placement="right"
          onPress={() => folder.switchTo(name).catch(() => {})}>
          <span className="sideIcon"><Icon name="folder" size={15}/></span>{name}
        </Button>
      </div>)}
      {dir.supported && !narrow && <Button variant="plain" className="sideRow sideNew" tooltip="Save songs as files you and your AI can edit" placement="right"
        onPress={() => (dir.status === 'prompt' ? folder.reconnect() : folder.pick()).catch(() => {})}>
        <span className="sideIcon"><Icon name="folder" size={15}/></span>{dir.status === 'prompt' ? `Reconnect ${dir.name}` : dir.status === 'open' ? 'Add a folder…' : 'Open a folder…'}
      </Button>}
      {onOpenGitHub && <GitHubSongs slug={slug} onOpen={onOpenGitHub}/>}
      </>}
      {shown.length > 0 && <>
        <div className="sideHeading"><span ref={library.heading} tabIndex={-1}>Library</span></div>
        {library.items.map(s => <NavLink key={s.slug} className="sideRow songRow" href={songUrl(s.slug)} current={s.slug === slug} onOpen={() => onOpen(s.slug)} title={s.by ? `Composed by ${s.by}` : undefined} {...menu(s)} {...drag.source(s)}>
          <LiveCover song={s} playing={s.slug === playingSlug}/>
          <span className="songText"><b>{s.title}</b><span className="sub">{[s.genre, s.key].filter(Boolean).join(' · ')}</span></span>
          {s.slug === playingSlug && <span className="playingDot"><Icon name="wave2" size={14}/></span>}
        </NavLink>)}
        <SongPages page={library} label="library in sidebar"/>
      </>}
      {!shown.length && !shownMine.length && !shownFolder.length && <div className="empty">No songs match.</div>}
    </div>
    {!guest && <div className="sideAccount"><AccountButton/></div>}
    <div className="sideFooter">
      <a href="/guide">Guide</a>
      <a href="/about">About</a>
      <a href={DONATE_URL || '/about#support'} target={DONATE_URL ? '_blank' : undefined} rel="noopener noreferrer" title={DONATE_URL ? 'Leave a one-time tip on Stripe' : undefined}><Icon name="heart" size={12}/>Tip jar</a>
      <span className="grow" style={{flex: 1}}/>
      <IconButton className="sideFooterIcon" label="Settings" tooltip="Settings" shortcut="⌘ ," placement="top" onPress={onSettings}><Icon name="gear" size={16}/></IconButton>
      <IconButton className="sideFooterIcon" label="Contribute on GitHub" placement="top" href={CONTRIBUTE_URL} target="_blank" rel="noopener noreferrer"><Icon name="github" size={15}/></IconButton>
    </div>
  </aside>
}
