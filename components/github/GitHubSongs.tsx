'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Sidebar: "From your GitHub", the .js songs in the folders of repositories
// the person connected. Opening one makes a linked browser copy.
import {useEffect, useMemo, useState} from 'react'
import Icon from '../Icon'
import {Button, IconButton, Sheet, SearchField} from '../ui'
import {useGitHub} from '../../lib/github/client'
import {listSongs, selectedRepos, repoName, songSources, type SongFile, type Source} from '../../lib/github/repos'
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

type Props = {slug: string | null, onOpen: (f: FileRef) => void}

export default function GitHubSongs(props: Props) {
  const {identity} = useGitHub()
  return identity ? <Browser key={identity.login} login={identity.login} {...props}/> : null
}

function Browser({slug, onOpen, login}: Props & {login: string}) {
  const key = '128.github.sidebar.repos.' + login.toLowerCase()
  const [names, setNames] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(v) ? v.filter(n => typeof n === 'string') : []
    } catch { return [] }
  })
  const [draft, setDraft] = useState<string[] | null>(null)
  const [query, setQuery] = useState('')
  const choose = () => { setQuery(''); setDraft(names) }
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(OPEN_KEY) !== 'closed' } catch { return true }
  })
  const {signedIn, repos, refresh, connectRepo, loading, error} = useRepos(!!draft || (open && !!names.length))
  const selected = useMemo(() => selectedRepos(repos ?? [], names), [repos, names])
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const saved = useSavedRepo()
  const links = useLinks()
  const [lists, setLists] = useState<{source: Source, files: SongFile[]}[]>([])
  const [all, setAll] = useState<Record<string, boolean>>({})
  const [tick, setTick] = useState(0)
  const sources = useMemo(() => songSources(selected, {saved, links: Object.values(links)}, selected.length + 6), [selected, saved, links])
  useEffect(() => {
    setLists([])
    setFailed(false)
    setPending(false)
    if (!signedIn || !open || !sources.length) return
    let live = true
    setPending(true)
    // Limit concurrent lookups, including when many repositories are selected.
    async function load() {
      const results: typeof lists = []
      for (let i = 0; live && i < sources.length; i += 3) {
        await Promise.all(sources.slice(i, i + 3).map(async source => {
          try {
            const files = await listSongs(selected, source, {fresh: tick > 0})
            if (files.length) results.push({source, files})
          } catch { if (live) setFailed(true) }
        }))
      }
      if (live) {
        setLists(results.sort((a, b) => sources.indexOf(a.source) - sources.indexOf(b.source)))
        setPending(false)
      }
    }
    void load()
    return () => { live = false }
  }, [signedIn, open, selected, sources, tick])
  if (!signedIn) return null
  const available = (repos ?? []).filter(r => repoName(r).toLowerCase().includes(query.trim().toLowerCase()))
  const apply = () => {
    const next = selectedRepos(repos ?? [], draft ?? []).map(repoName)
    try { localStorage.setItem(key, JSON.stringify(next)); localStorage.setItem(OPEN_KEY, 'open') } catch {}
    setOpen(true)
    setNames(next)
    setDraft(null)
  }
  const toggle = () => { const next = !open; setOpen(next); try { localStorage.setItem(OPEN_KEY, next ? 'open' : 'closed') } catch {} }
  const current = slug ? links[slug] : null

  return <>
    <div className={`sideHeading sideHeadingRow ${open ? '' : styles.ghClosed}`}>
      <Button variant="plain" className={styles.ghHeading} onPress={toggle} aria-expanded={open}><Icon name="chevronDown" size={11} className={styles.ghIcon}/><span>From your GitHub</span></Button>
      <div className={styles.ghActions}>
        <IconButton plain label="Choose repositories" tooltip="Choose repositories" onPress={choose}><Icon name="gear" size={14}/></IconButton>
        {open && !!names.length && <IconButton plain className="sideHeadingAdd" label="Refresh" tooltip="Check GitHub again" placement="right" onPress={() => { refresh().then(() => setTick(t => t + 1)) }}><Icon name="undo" size={12}/></IconButton>}
      </div>
    </div>
    {open && !names.length && <Button variant="plain" className="sideRow sideNew" onPress={choose}><span className="sideIcon"><Icon name="plus" size={14}/></span>Choose repositories…</Button>}
    {open && !!names.length && (error || failed || (!lists.length && !pending)) && <div className={styles.ghRepo} role="status">
      {error || failed ? 'Couldn’t load songs. Try Refresh.' : loading || !repos ? 'Checking GitHub…' : !selected.length ? 'Check repository access.' : 'No songs found in songs/.'}
    </div>}
    {draft && <Sheet label="Choose repositories" onClose={() => setDraft(null)}>
      <h2>Choose repositories</h2>
      <p>Show songs from these repositories in this browser. Opening a file makes a linked copy. Removing a checkmark hides it here and keeps your files intact.</p>
      {repos && repos.length > 6 && <SearchField label="Filter repositories" value={query} onChange={setQuery}/>}
      <div className={styles.repoList}>
        {loading ? <p role="status">Checking GitHub…</p> : error ? <p role="alert">{error}</p> : !available.length ?
          <p>{repos?.length ? 'No repositories match.' : 'Grant the GitHub App access to a repository to see it here.'}</p> :
          available.map(r => {
            const name = repoName(r)
            return <label key={name}><input type="checkbox" checked={draft.includes(name)}
              onChange={e => setDraft(e.target.checked ? [...draft, name] : draft.filter(n => n !== name))}/>
              <span>{name}</span>{r.private && <small>Private</small>}
            </label>
          })}
      </div>
      <p>To change which repositories the app can access, choose <b>Only select repositories</b> in GitHub’s app settings.</p>
      <Button small onPress={() => connectRepo(true)}>Manage GitHub access ↗</Button>
      <Button small variant="quiet" onPress={() => connectRepo()}>Install app ↗</Button>
      <Button small variant="quiet" isDisabled={loading} onPress={() => { void refresh() }}>Refresh</Button>
      <footer><Button onPress={() => setDraft(null)}>Cancel</Button>
        <Button variant="primary" isDisabled={loading || !!error || !repos} onPress={apply}>Apply</Button></footer>
    </Sheet>}
    {open && lists.map(({source, files}) => {
      const key = `${source.owner}/${source.repo}/${source.branch}/${source.folder}`
      const shown = all[key] ? files : files.slice(0, SHOWN)
      return <div key={key}>
        <div className={styles.ghRepo} title={`${source.owner}/${source.repo} · ${source.branch}`}>{repoName(source)}{source.folder ? '/' + source.folder : ''}</div>
        {shown.map(f => <Button key={f.path} variant="plain" className="sideRow" current={!!current && sameFile(current, f)} onPress={() => onOpen({owner: f.owner, repo: f.repo, branch: f.branch, path: f.path})}
          tooltip={`${f.owner}/${f.repo}/${f.path}`} placement="right">
          <span className="sideIcon"><Icon name="disc" size={15}/></span><span className="songText"><b>{f.name.replace(/\.js$/, '')}</b></span>
        </Button>)}
        {files.length > SHOWN && !all[key] && <Button variant="plain" className={`sideRow ${styles.ghMore}`} onPress={() => setAll(a => ({...a, [key]: true}))}>Show all {files.length}</Button>}
      </div>
    })}
  </>
}
