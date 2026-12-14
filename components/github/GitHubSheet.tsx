'use client'
import {playerLink} from '../../lib/songLinks'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Share → Save to GitHub. Without a server it opens GitHub's own "new file"
// page with the song filled in, and the person presses Commit. With the
// GitHub App switched on and connected, it commits directly.
import {useEffect, useMemo, useState} from 'react'
import {toast} from 'sonner'
import {Sheet, Button} from '../ui'
import {copyLater} from '../../lib/share'
import {ONE_CLICK, installUrl} from '../../lib/github/config'
import {accessToken, connect, useGitHub} from '../../lib/github/client'
import {parseRepo, planSave, songPath, songSlug, type RepoTarget} from '../../lib/github/links'
import {rememberRepo} from '../../lib/github/prefs'
import {localSamplesIn, saveSong} from '../../lib/github/save'
import GitHubIdentity, {useSavedRepo} from './GitHubIdentity'
import GitHubSyncSheet from './GitHubSyncSheet'
import type {FileRef} from '../../lib/github/sync'
import styles from './GitHub.module.css'
import {track} from '../../lib/account'

type Done = {link: string, pinned: boolean, prefilled: boolean, uploadUrl: string | null, commitUrl?: string, sampleBase?: string | null}

export default function GitHubSheet({code, slug, title, onClose, onOpenFile, onSavedCode}: {code: string, slug: string, title: string, onClose: () => void, onOpenFile?: (f: FileRef) => void, onSavedCode?: (next: string) => void}) {
  const stored = useSavedRepo()
  const {identity, busy} = useGitHub()
  const connected = ONE_CLICK && !!identity
  const [editing, setEditing] = useState(false)
  const [repo, setRepo] = useState(''), [folder, setFolder] = useState('songs'), [branch, setBranch] = useState('main')
  const [error, setError] = useState('')
  const [manual, setManual] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const samples = useMemo(() => { try { return localSamplesIn(code) } catch { return [] } }, [code])
  const target = editing ? null : stored
  const path = target ? songPath(target, songSlug(title, slug)) : ''

  useEffect(() => { if (ONE_CLICK && identity) accessToken().catch(() => {}) }, [identity])
  function edit() {
    setRepo(stored ? `${stored.owner}/${stored.repo}` : '')
    setFolder(stored ? stored.folder : 'songs')
    setBranch(stored?.branch ?? 'main')
    setError('')
    setEditing(true)
  }

  function choose() {
    const t = parseRepo(repo, folder, branch)
    if (!t) return setError('Use owner/name, like octocat/songs. Folder and branch can hold letters, numbers, dots, dashes and slashes.')
    rememberRepo(t)
    setEditing(false)
    setError('')
  }

  async function commit(t: RepoTarget) {
    setError('')
    try {
      const r = await saveSong(t, {code, title, fallbackSlug: slug, samples})
      if (r.mode !== 'commit') return
      if (r.code !== code) onSavedCode?.(r.code)
      track('save_github')
      setDone({link: playerLink(r.link), pinned: true, prefilled: true, uploadUrl: null, commitUrl: r.commitUrl, sampleBase: r.sampleBase})
    } catch (e) {
      setError(String(e?.message ?? e))
    }
  }

  // Runs inside the click so the browser allows the new tab and the clipboard.
  function openPage(t: RepoTarget) {
    const plan = planSave(t, code, title, {fallbackSlug: slug, hasSamples: samples.length > 0})
    if (!plan.prefilled) copyLater(code).catch(() => toast.error("Couldn't copy the code", {description: 'Copy it from the editor, then paste it on GitHub.'}))
    window.open(plan.url, '_blank', 'noopener,noreferrer')
    track('save_github')
    setDone({link: playerLink(plan.link), pinned: false, prefilled: plan.prefilled, uploadUrl: plan.uploadUrl})
  }

  const copyLink = () => copyLater(done.link).then(() => toast.success('Copied the 128 link'), () => toast.error("Couldn't copy the link"))

  if (connected && !manual) return <GitHubSyncSheet code={code} slug={slug} title={title} onClose={onClose} onOpenFile={onOpenFile} onSavedCode={onSavedCode}/>

  return <Sheet label="Save to GitHub" className={styles.sheet} onClose={onClose} dismissable={!busy}>
    <h2>Save to GitHub</h2>
    {done ? <>
      {done.pinned
        ? <p>Saved to GitHub{done.commitUrl && <> in <a href={done.commitUrl} target="_blank" rel="noopener noreferrer">this commit</a></>}.</p>
        : <p>{done.prefilled ? 'GitHub opened in a new tab with the song filled in. Press Commit changes there.' : 'The song is too long to put in the address, so it\'s on your clipboard. Paste the song, then commit.'}</p>}
      {done.uploadUrl && <p className={styles.note}>This song uses samples from this browser or your folder. Samples have to be uploaded on <a href={done.uploadUrl} target="_blank" rel="noopener noreferrer">GitHub&apos;s upload page</a>, then loaded with <code>samples(…)</code> from GitHub.</p>}
      {done.sampleBase && <p className={styles.note}>Its samples were saved too. Load them from <code>{done.sampleBase}</code>.</p>}
      <div className={styles.link}><code title={done.link}>{done.link}</code><Button onPress={copyLink}>Copy listening link</Button></div>
      <p className={styles.note}>{done.pinned
        ? 'This link is pinned to the commit, so it always opens exactly this version.'
        : 'This link follows the branch, so it opens whatever is committed there later. A link with a commit SHA in place of the branch never changes.'}</p>
      <footer className={styles.footer}><span className={styles.spacer}/><Button variant="primary" onPress={onClose}>Done</Button></footer>
    </> : ONE_CLICK && !connected && !manual ? <>
      <p>Save songs and their samples to a GitHub repository you choose, and share links that always play. 128.computer stores nothing.</p>
      {error && <p role="alert">{error}</p>}
      <footer className={styles.footer}>
        <Button variant="quiet" onPress={() => setManual(true)}>Save without signing in</Button>
        <span className={styles.spacer}/>
        <Button onPress={onClose}>Cancel</Button>
        <Button variant="primary" autoFocus isDisabled={busy} onPress={() => connect().catch(e => setError(String(e?.message ?? e)))}>Sign in with GitHub</Button>
      </footer>
    </> : editing || !target ? <>
      <p>{connected ? 'Choose the repository for your songs. Install the 128.computer app on it if you haven\'t yet.' : 'Keep your songs in your own GitHub repository. 128.computer stores nothing: GitHub opens with the song filled in and you press Commit.'}</p>
      {connected && <GitHubIdentity target={null}/>}
      <form className={styles.form} onSubmit={e => { e.preventDefault(); choose() }}>
        <label>Repository<input autoFocus value={repo} onChange={e => setRepo(e.target.value)} placeholder="owner/name" aria-describedby="gh-repo-hint" spellCheck={false} autoCapitalize="off" autoComplete="off" data-1p-ignore data-lpignore="true" autoCorrect="off"/>
          <small id="gh-repo-hint">Create one on GitHub first if you don&apos;t have one. Public repositories open from a link.</small></label>
        <div className={styles.row}>
          <label>Folder<input value={folder} onChange={e => setFolder(e.target.value)} placeholder="songs" spellCheck={false} autoCapitalize="off" autoComplete="off" data-1p-ignore data-lpignore="true"/></label>
          <label>Branch<input value={branch} onChange={e => setBranch(e.target.value)} placeholder="main" spellCheck={false} autoCapitalize="off" autoComplete="off" data-1p-ignore data-lpignore="true"/></label>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer className={styles.footer}>
          {ONE_CLICK && !connected && <Button variant="quiet" onPress={() => connect().catch(e => setError(String(e?.message ?? e)))}>Sign in with GitHub instead</Button>}
          <span className={styles.spacer}/>
          <Button onPress={stored ? () => setEditing(false) : onClose}>Cancel</Button>
          <Button variant="primary" type="submit" isDisabled={!repo.trim()}>Continue</Button>
        </footer>
      </form>
    </> : <>
      {connected && <GitHubIdentity target={null}/>}
      <GitHubIdentity target={target} onChange={edit}/>
      <p>Saves <code>{path}</code> on <b>{target.branch}</b>{connected ? ' in one commit.' : '. GitHub opens in a new tab with the song filled in, ready to commit.'}</p>
      {samples.length > 0 && <p className={styles.note}>{connected
        ? `Its ${samples.length === 1 ? 'sample' : samples.length + ' samples'} from this browser or your folder go in the same commit.`
        : `It uses ${samples.length === 1 ? 'a sample' : samples.length + ' samples'} from this browser or your folder. After saving you'll get a link to upload ${samples.length === 1 ? 'it' : 'them'} on GitHub.`}</p>}
      {error && <p role="alert">{error}{ONE_CLICK && connected && /installed/.test(error) && <> <a href={installUrl()} target="_blank" rel="noopener noreferrer">Install the app on the repository</a>.</>}</p>}
      <footer className={styles.footer}>
        {ONE_CLICK && !connected && <Button variant="quiet" onPress={() => connect().catch(e => setError(String(e?.message ?? e)))}>Sign in with GitHub</Button>}
        {connected && <Button variant="quiet" isDisabled={busy} onPress={() => openPage(target)}>Open on GitHub instead</Button>}
        <span className={styles.spacer}/>
        <Button isDisabled={busy} onPress={onClose}>Cancel</Button>
        <Button variant="primary" isDisabled={busy} onPress={() => connected ? commit(target) : openPage(target)}>{busy ? 'Saving…' : 'Save to GitHub'}</Button>
      </footer>
    </>}
  </Sheet>
}
