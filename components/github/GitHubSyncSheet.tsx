'use client'
import {playerLink} from '../../lib/songLinks'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Save to GitHub when signed in: pick a connected repository and save. The
// song remembers its file, so later saves update it. A file that changed on
// GitHub since the last save is never overwritten without asking.
import {useEffect, useMemo, useState} from 'react'
import {toast} from 'sonner'
import {Sheet, Button} from '../ui'
import {copyLater} from '../../lib/share'
import {installUrl} from '../../lib/github/config'
import {useGitHub} from '../../lib/github/client'
import {cleanFolder, planSave, songPath, songSlug, validRef} from '../../lib/github/links'
import {rememberRepo} from '../../lib/github/prefs'
import {localSamplesIn, saveSong} from '../../lib/github/save'
import {findRepo, type Repo} from '../../lib/github/repos'
import {sameFile, unlink, useLink} from '../../lib/github/linked'
import type {Conflict, FileRef} from '../../lib/github/sync'
import {track} from '../../lib/account'
import GitHubIdentity, {useSavedRepo} from './GitHubIdentity'
import {useRepos} from './useRepos'
import styles from './GitHub.module.css'

type Done = {repo: string, link: string, commitUrl: string, sampleBase: string | null}
const errorText = (e: unknown) => String((e as Error)?.message ?? e)

export default function GitHubSyncSheet({code, slug, title, onClose, onOpenFile, onSavedCode}: {code: string, slug: string, title: string, onClose: () => void, onOpenFile?: (f: FileRef) => void, onSavedCode?: (next: string) => void}) {
  const {busy} = useGitHub()
  const {repos, error: listError, loading, refresh, connectRepo} = useRepos()
  const stored = useSavedRepo()
  const link = useLink(slug)
  const [choosing, setChoosing] = useState(false)
  const [relink, setRelink] = useState(false)
  const [conflict, setConflict] = useState<{reason: Conflict['reason'], remote: string | null, target: FileRef} | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const samples = useMemo(() => { try { return localSamplesIn(code) } catch { return [] } }, [code])

  const storedOk = stored && repos ? findRepo(repos, stored.owner, stored.repo) : null
  const linked = link && !relink
  const target: FileRef | null = choosing ? null : linked ? link
    : storedOk ? {owner: storedOk.owner, repo: storedOk.repo, branch: stored.branch, path: songPath(stored, songSlug(title, slug))} : null

  async function save(mode: 'save' | 'overwrite' | 'copy' = 'save') {
    if (!target) return
    setWorking(true); setError('')
    try {
      const file = conflict?.target ?? target
      const r = await saveSong(null, {code, title, fallbackSlug: slug, id: slug, samples, file, copy: mode === 'copy',
        ...(mode === 'overwrite' ? {expect: conflict?.remote ?? null} : {})})
      if (r.mode === 'conflict') { setConflict({reason: r.reason, remote: r.remote, target: r.file}); return }
      if (r.mode !== 'commit') return
      if (r.code !== code) onSavedCode?.(r.code)
      setConflict(null); setRelink(false)
      track('save_github')
      setDone({repo: `${r.file.owner}/${r.file.repo}`, link: playerLink(r.link), commitUrl: r.commitUrl, sampleBase: r.sampleBase})
    } catch (e) {
      setError(errorText(e))
    } finally { setWorking(false) }
  }

  function openRemote() {
    const t = conflict.target
    if (link && sameFile(link, t)) unlink(slug)
    onOpenFile?.(t)
    onClose()
  }

  function openPage() {
    if (!stored) return
    const plan = planSave(stored, code, title, {fallbackSlug: slug, hasSamples: samples.length > 0})
    if (!plan.prefilled) copyLater(code).catch(() => {})
    window.open(plan.url, '_blank', 'noopener,noreferrer')
    onClose()
  }

  const copyLink = () => copyLater(done.link).then(() => toast.success('Copied the 128 link'), () => toast.error("Couldn't copy the link"))
  const installHint = /installed/.test(error) && <> <a href={installUrl()} target="_blank" rel="noopener noreferrer">Install the app on the repository</a>.</>
  const busyNow = busy || working

  return <Sheet label="Save to GitHub" className={styles.sheet} onClose={onClose} dismissable={!busyNow}>
    <h2>Save to GitHub</h2>
    {done ? <>
      <p>Saved to {done.repo} in <a href={done.commitUrl} target="_blank" rel="noopener noreferrer">this commit</a>. Later saves update the same file.</p>
      {done.sampleBase && <p className={styles.note}>Its samples were saved too. Load them from <code>{done.sampleBase}</code>.</p>}
      <div className={styles.link}><code title={done.link}>{done.link}</code><Button onPress={copyLink}>Copy listening link</Button></div>
      <p className={styles.note}>This link is pinned to the commit, so it always opens exactly this version.</p>
      <footer className={styles.footer}><span className={styles.spacer}/><Button variant="primary" onPress={onClose}>Done</Button></footer>
    </> : conflict ? <>
      <p role="alert" className={styles.conflict}>{conflict.reason === 'changed' ? 'This song changed on GitHub since you last saved.'
        : conflict.reason === 'exists' ? `There's already a file at ${conflict.target.path} in ${conflict.target.owner}/${conflict.target.repo}.`
        : `${conflict.target.path} was deleted on GitHub since you last saved.`}</p>
      <p className={styles.note}>{conflict.reason === 'deleted' ? 'Save it again to put your version back.'
        : 'Open the GitHub version as its own song, keep both by saving yours as a copy with a new name, or replace the GitHub version with yours.'}</p>
      {error && <p role="alert">{error}{installHint}</p>}
      <footer className={styles.footer}>
        <Button isDisabled={busyNow} onPress={() => { setConflict(null); setError('') }}>Cancel</Button>
        <span className={styles.spacer}/>
        {conflict.reason !== 'deleted' && onOpenFile && <Button isDisabled={busyNow} onPress={openRemote}>Open the GitHub version</Button>}
        {conflict.reason !== 'deleted' && <Button isDisabled={busyNow} onPress={() => save('copy')}>Keep both</Button>}
        <Button variant="primary" isDisabled={busyNow} onPress={() => save('overwrite')}>{conflict.reason === 'deleted' ? 'Save again' : 'Overwrite'}</Button>
      </footer>
    </> : choosing || !target ? <RepoPicker repos={repos} loading={loading} error={listError} refresh={refresh} connectRepo={connectRepo}
      initial={stored} onCancel={(stored && storedOk) || link ? () => setChoosing(false) : onClose}
      onPick={t => { rememberRepo(t); setRelink(!!link); setChoosing(false); setError('') }}/>
    : <>
      <GitHubIdentity target={null}/>
      {linked
        ? <p>Updates <code>{target.path}</code> in <b>{target.owner}/{target.repo}</b> on <b>{target.branch}</b>, where this song was saved before.</p>
        : <p>Saves <code>{target.path}</code> in <b>{target.owner}/{target.repo}</b> on <b>{target.branch}</b> in one commit. Later saves update the same file.</p>}
      {samples.length > 0 && <p className={styles.note}>Its {samples.length === 1 ? 'sample' : samples.length + ' samples'} from this browser or your folder go in the same commit.</p>}
      {error && <p role="alert">{error}{installHint}</p>}
      <footer className={styles.footer}>
        <Button variant="quiet" isDisabled={busyNow} onPress={() => setChoosing(true)}>{linked ? 'Save somewhere else' : 'Change repository'}</Button>
        {!linked && stored && <Button variant="quiet" isDisabled={busyNow} onPress={openPage}>Open on GitHub instead</Button>}
        <span className={styles.spacer}/>
        <Button isDisabled={busyNow} onPress={onClose}>Cancel</Button>
        <Button variant="primary" autoFocus isDisabled={busyNow} onPress={() => save()}>{busyNow ? 'Saving…' : 'Save to GitHub'}</Button>
      </footer>
    </>}
  </Sheet>
}

function RepoPicker({repos, loading, error, refresh, connectRepo, initial, onPick, onCancel}: {repos: Repo[] | null, loading: boolean, error: string, refresh: () => void, connectRepo: () => void,
  initial: {owner: string, repo: string, folder: string, branch: string} | null, onPick: (t: {owner: string, repo: string, branch: string, folder: string}) => void, onCancel: () => void}) {
  const [chosen, setChosen] = useState<Repo | null>(null)
  const [folder, setFolder] = useState(initial?.folder ?? 'songs')
  const [branch, setBranch] = useState('')
  const [problem, setProblem] = useState('')
  useEffect(() => {
    if (chosen || !repos || !initial) return
    const r = findRepo(repos, initial.owner, initial.repo)
    if (r) { setChosen(r); setBranch(initial.branch) }
  }, [repos, initial, chosen])
  function choose(r: Repo) { setChosen(r); setBranch(r.defaultBranch); setProblem('') }
  function submit() {
    const dir = cleanFolder(folder), b = branch.trim() || chosen?.defaultBranch
    if (!chosen) return setProblem('Choose a repository.')
    if (dir == null || !validRef(b)) return setProblem('Folder and branch can hold letters, numbers, dots, dashes and slashes.')
    onPick({owner: chosen.owner, repo: chosen.repo, branch: b, folder: dir})
  }
  return <>
    <p>Choose where your songs go. Only repositories you connect to 128.computer show here.</p>
    <GitHubIdentity target={null}/>
    <div className={styles.repoList} role="group" aria-label="Repositories">
      {repos?.map(r => <Button key={`${r.owner}/${r.repo}`} variant="plain" className={styles.repoRow} current={!!chosen && chosen.owner === r.owner && chosen.repo === r.repo} onPress={() => choose(r)}>
        <span className={styles.repoName}>{r.owner}/<b>{r.repo}</b></span><span className={styles.repoMeta}>{r.private ? 'Private' : 'Public'}{r.canWrite ? '' : ' · read-only'}</span>
      </Button>)}
      {repos && !repos.length && <div className={styles.repoEmpty}>No repositories connected yet.</div>}
      {!repos && loading && <div className={styles.repoEmpty}>Loading your repositories…</div>}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={styles.footer}>
      <Button small onPress={connectRepo} tooltip="Opens GitHub, where you pick or create repositories for 128.computer">Connect a repository…</Button>
      <Button small variant="quiet" isDisabled={loading} onPress={refresh}>{loading ? 'Refreshing…' : 'Refresh'}</Button>
    </div>
    <form className={styles.form} onSubmit={e => { e.preventDefault(); submit() }}>
      <div className={styles.row}>
        <label>Folder<input value={folder} onChange={e => setFolder(e.target.value)} placeholder="songs" spellCheck={false} autoCapitalize="off" autoComplete="off" data-1p-ignore data-lpignore="true"/></label>
        <label>Branch<input value={branch} onChange={e => setBranch(e.target.value)} placeholder={chosen?.defaultBranch ?? 'main'} spellCheck={false} autoCapitalize="off" autoComplete="off" data-1p-ignore data-lpignore="true"/></label>
      </div>
      {problem && <p role="alert">{problem}</p>}
      <footer className={styles.footer}>
        <span className={styles.spacer}/>
        <Button onPress={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit" isDisabled={!chosen}>Continue</Button>
      </footer>
    </form>
  </>
}
