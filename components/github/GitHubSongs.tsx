'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// Sidebar: "From your GitHub", the .js songs in the folders of repositories
// the person connected. Opening one makes a linked browser copy.
import {useEffect, useMemo, useState} from 'react'
import Icon from '../Icon'
import {Button, IconButton} from '../ui'
import {listSongs, songSources, type SongFile, type Source} from '../../lib/github/repos'
import {allLinks, onLinksChange, sameFile, type Link} from '../../lib/github/linked'
import type {FileRef} from '../../lib/github/sync'
import {useSavedRepo} from './GitHubIdentity'
import {useRepos} from './useRepos'
import styles from './GitHub.module.css'

const OPEN_KEY = '128.github.sidebar'
const SHOWN = 20

function useLinks() {
  const [links, setLinks] = useState<Record<string, Link>>({})
  useEffect(() => { setLinks(allLinks()); return onLinksChange(() => setLinks(allLinks())) }, [])
  return links
}

export default function GitHubSongs({slug, onOpen}: {slug: string | null, onOpen: (f: FileRef) => void}) {
  const {signedIn, repos, refresh: refreshRepos} = useRepos()
  const saved = useSavedRepo()
  const links = useLinks()
  const [open, setOpen] = useState(true)
  const [lists, setLists] = useState<{source: Source, files: SongFile[]}[]>([])
  const [all, setAll] = useState<Record<string, boolean>>({})
  const [tick, setTick] = useState(0)
  useEffect(() => { try { setOpen(localStorage.getItem(OPEN_KEY) !== 'closed') } catch {} }, [])
  const sources = useMemo(() => repos ? songSources(repos, {saved, links: Object.values(links)}) : [], [repos, saved, links])
  useEffect(() => {
    if (!signedIn || !open || !repos || !sources.length) { setLists([]); return }
    let live = true
    Promise.all(sources.map(s => listSongs(repos, s, {fresh: tick > 0}).then(files => ({source: s, files}), () => ({source: s, files: []}))))
      .then(r => { if (live) setLists(r.filter(x => x.files.length)) })
    return () => { live = false }
  }, [signedIn, open, repos, sources, tick])
  if (!signedIn || !repos?.length) return null
  const toggle = () => { const next = !open; setOpen(next); try { localStorage.setItem(OPEN_KEY, next ? 'open' : 'closed') } catch {} }
  const current = slug ? links[slug] : null

  return <>
    <div className={`sideHeading sideHeadingRow ${open ? '' : styles.ghClosed}`}>
      <Button variant="plain" className={styles.ghHeading} onPress={toggle} aria-expanded={open}><Icon name="chevronDown" size={11} className={styles.ghIcon}/>From your GitHub</Button>
      {open && <IconButton plain className="sideHeadingAdd" label="Refresh" tooltip="Check GitHub again" placement="right" onPress={() => { refreshRepos(); setTick(t => t + 1) }}><Icon name="undo" size={12}/></IconButton>}
    </div>
    {open && lists.map(({source, files}) => {
      const key = `${source.owner}/${source.repo}/${source.branch}/${source.folder}`
      const shown = all[key] ? files : files.slice(0, SHOWN)
      return <div key={key}>
        <div className={styles.ghRepo} title={`${source.owner}/${source.repo} · ${source.branch}`}>{source.repo}{source.folder ? '/' + source.folder : ''}</div>
        {shown.map(f => <Button key={f.path} variant="plain" className="sideRow" current={!!current && sameFile(current, f)} onPress={() => onOpen({owner: f.owner, repo: f.repo, branch: f.branch, path: f.path})}
          tooltip={`${f.owner}/${f.repo}/${f.path}`} placement="right">
          <span className="sideIcon"><Icon name="disc" size={15}/></span><span className="songText"><b>{f.name.replace(/\.js$/, '')}</b></span>
        </Button>)}
        {files.length > SHOWN && !all[key] && <Button variant="plain" className={`sideRow ${styles.ghMore}`} onPress={() => setAll(a => ({...a, [key]: true}))}>Show all {files.length}</Button>}
      </div>
    })}
  </>
}
