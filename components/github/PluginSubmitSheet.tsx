'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// A folder plugin → Submit to the library. Signed in, it forks
// 128-Computer/library, adds plugins/<id>/ on a branch and opens a pull
// request, then shows the library's checks.
import {useEffect, useState} from 'react'
import {Sheet, Button} from '../ui'
import {ONE_CLICK, installUrl} from '../../lib/github/config'
import {connect, useGitHub} from '../../lib/github/client'
import {checkStatus, type CheckState, type Submitted} from '../../lib/github/community'
import {LIBRARY, LIBRARY_GUIDE, PLUGIN_FILE, submitPlugin} from '../../lib/github/library'
import {pluginFiles} from '../../lib/storage/folder'
import GitHubIdentity from './GitHubIdentity'
import styles from './GitHub.module.css'

const errorText = (e: unknown) => String((e as Error)?.message ?? e)

export default function PluginSubmitSheet({plugin, onClose}: {plugin: {id: string, name: string, author?: string, description?: string, license?: string, examples?: {code: string}[]}, onClose: () => void}) {
  const {identity} = useGitHub()
  const signedIn = ONE_CLICK && !!identity
  const [files, setFiles] = useState<string[] | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<{text: string, install?: boolean} | null>(null)
  const [done, setDone] = useState<Submitted | null>(null)
  const [checks, setChecks] = useState<CheckState | null>(null)
  const missing = [!plugin.author && 'an author', plugin.license !== 'GPL-3.0-or-later' && 'the licence GPL-3.0-or-later', !plugin.description && 'a description', !plugin.examples?.length && 'an example'].filter(Boolean)

  useEffect(() => { pluginFiles(plugin.id, PLUGIN_FILE).then(f => setFiles(f.map(x => x.path)), e => setError({text: errorText(e)})) }, [plugin.id])
  useEffect(() => {
    if (!done) return
    let live = true, n = 0, timer = null
    const poll = () => checkStatus(done.sha, LIBRARY).then(c => {
      if (!live) return
      setChecks(c)
      if ((c.state === 'pending' || c.state === 'none') && ++n < 40) timer = setTimeout(poll, 10_000)
    }, () => { if (live && ++n < 40) timer = setTimeout(poll, 15_000) })
    poll()
    return () => { live = false; clearTimeout(timer) }
  }, [done])

  async function submit() {
    setWorking(true); setError(null)
    try {
      setDone(await submitPlugin({login: identity.login, manifest: plugin, files: await pluginFiles(plugin.id, PLUGIN_FILE)}))
    } catch (e) {
      setError({text: errorText(e), install: e?.code === 'not-installed'})
    } finally { setWorking(false) }
  }

  return <Sheet label="Submit to the library" className={styles.sheet} onClose={onClose} dismissable={!working}>
    <h2>Submit {plugin.name} to the library</h2>
    {done ? <>
      <p>Pull request <a href={done.pr.url} target="_blank" rel="noopener noreferrer">#{done.pr.number}</a> is open on {LIBRARY.owner}/{LIBRARY.repo}. Nothing ships until a maintainer reviews and merges it.</p>
      <div className={styles.checks} role="status">
        {!checks || checks.state === 'none' ? <span>Waiting for the checks to start…</span>
          : checks.runs.map(r => <span key={r.name} className={r.status !== 'completed' ? undefined : r.conclusion === 'success' ? styles.passed : styles.failed}>
            {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.name}</a> : r.name}: {r.status !== 'completed' ? 'running…' : r.conclusion}
          </span>)}
        {checks?.state === 'failed' && <span>The check found a problem. Its page says what; fix the plugin and submit again.</span>}
      </div>
      <footer className={styles.footer}><span className={styles.spacer}/><Button variant="primary" onPress={onClose}>Done</Button></footer>
    </> : !signedIn ? <>
      <p>Plugins join the library as a pull request from your GitHub account, and a maintainer reviews each one. <a href={LIBRARY_GUIDE} target="_blank" rel="noopener noreferrer">The guide</a> explains the rules.</p>
      {error && <p role="alert">{error.text}</p>}
      <footer className={styles.footer}>
        <span className={styles.spacer}/>
        <Button onPress={onClose}>Cancel</Button>
        {ONE_CLICK && <Button variant="primary" autoFocus onPress={() => connect().catch(e => setError({text: errorText(e)}))}>Sign in with GitHub</Button>}
      </footer>
    </> : <>
      <GitHubIdentity target={null}/>
      <p>Sends <code>plugins/{plugin.id}/</code> to {LIBRARY.owner}/{LIBRARY.repo} as a pull request from your fork. The library&apos;s check reads it, and a maintainer reviews it before it ships. <a href={LIBRARY_GUIDE} target="_blank" rel="noopener noreferrer">What the check looks for</a>.</p>
      {files && <p className={styles.note}>{files.length} file{files.length === 1 ? '' : 's'}: {files.join(', ')}</p>}
      {missing.length > 0 && <p className={styles.note}>plugin.json needs {missing.join(', ')}, or the check will refuse it.</p>}
      {error && <p role="alert">{error.text}{error.install && <> <a href={installUrl()} target="_blank" rel="noopener noreferrer">Install 128.computer on your fork</a>, then submit again.</>}</p>}
      <footer className={styles.footer}>
        <span className={styles.spacer}/>
        <Button isDisabled={working} onPress={onClose}>Cancel</Button>
        <Button variant="primary" isDisabled={working || !files?.length} onPress={submit}>{working ? 'Opening the pull request…' : 'Open a pull request'}</Button>
      </footer>
    </>}
  </Sheet>
}
