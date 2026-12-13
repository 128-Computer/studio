'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// Share → Submit to the community. Signed in, it forks 128-Computer/community,
// adds songs/<slug>/ on a branch and opens a pull request, then shows the
// checks. Anyone can suggest the song through the issue form instead.
import {useEffect, useMemo, useState} from 'react'
import {Sheet, Button} from '../ui'
import {ONE_CLICK, installUrl} from '../../lib/github/config'
import {connect, useGitHub} from '../../lib/github/client'
import {githubLink} from '../../lib/github/links'
import {localSamplesIn} from '../../lib/github/save'
import {useLink} from '../../lib/github/linked'
import {parseMeta} from '../../lib/song/parse'
import {checkStatus, communityFiles, communitySlug, samplesBase, submitToCommunity, suggestUrl, type CheckState, type Submitted} from '../../lib/github/community'
import {track} from '../../lib/account'
import GitHubIdentity from './GitHubIdentity'
import styles from './GitHub.module.css'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const errorText = (e: unknown) => String((e as Error)?.message ?? e)

export default function CommunitySheet({code, slug, onClose}: {code: string, slug: string, onClose: () => void}) {
  const {identity} = useGitHub()
  const signedIn = ONE_CLICK && !!identity
  const meta = useMemo(() => parseMeta(code, slug), [code, slug])
  const link = useLink(slug)
  const [name, setName] = useState(() => communitySlug(meta.title, slug))
  const [notes, setNotes] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<{text: string, install?: boolean} | null>(null)
  const [done, setDone] = useState<Submitted | null>(null)
  const [checks, setChecks] = useState<CheckState | null>(null)
  const samples = useMemo(() => { try { return localSamplesIn(code) } catch { return [] } }, [code])
  const usesOwnBase = samples.length > 0 && code.includes(samplesBase(name))

  useEffect(() => {
    if (!done) return
    let live = true, n = 0, timer = null
    const poll = () => checkStatus(done.sha).then(c => {
      if (!live) return
      setChecks(c)
      if ((c.state === 'pending' || c.state === 'none') && ++n < 40) timer = setTimeout(poll, 10_000)
    }, () => { if (live && ++n < 40) timer = setTimeout(poll, 15_000) })
    poll()
    return () => { live = false; clearTimeout(timer) }
  }, [done])

  const linkedUrl = link ? githubLink(link.owner, link.repo, link.commit, link.path) : ''
  const suggest = () => window.open(suggestUrl({title: meta.title, link: linkedUrl, by: meta.by}), '_blank', 'noopener,noreferrer')

  async function submit() {
    if (!SLUG.test(name)) return setError({text: 'Use lowercase words joined by hyphens for the folder name.'})
    setWorking(true); setError(null)
    try {
      const files = communityFiles(name, code, {notes, sounds: samples})
      const r = await submitToCommunity({login: identity.login, title: meta.title, by: meta.by || identity.login, slug: name, files, samples: files.length - 1 - (notes.trim() ? 1 : 0)})
      track('community_submit')
      setDone(r)
    } catch (e) {
      setError({text: errorText(e), install: e?.code === 'not-installed'})
    } finally { setWorking(false) }
  }

  return <Sheet label="Submit to the community" className={styles.sheet} onClose={onClose} dismissable={!working}>
    <h2>Submit to the community</h2>
    {done ? <>
      <p>Pull request <a href={done.pr.url} target="_blank" rel="noopener noreferrer">#{done.pr.number}</a> is open on 128-Computer/community. Nothing is listed until a maintainer reviews and merges it.</p>
      <div className={styles.checks} role="status">
        {!checks || checks.state === 'none' ? <span>Waiting for the checks to start…</span>
          : checks.runs.map(r => <span key={r.name} className={r.status !== 'completed' ? undefined : r.conclusion === 'success' ? styles.passed : styles.failed}>
            {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.name}</a> : r.name}: {r.status !== 'completed' ? 'running…' : r.conclusion}
          </span>)}
        {checks?.state === 'failed' && <span>The check found a problem. Its page says what; fix the song and submit again.</span>}
      </div>
      <p className={styles.note}>Try it from your branch: <a href={done.studioLink} target="_blank" rel="noopener noreferrer">{done.studioLink}</a></p>
      <footer className={styles.footer}><span className={styles.spacer}/><Button variant="primary" onPress={onClose}>Done</Button></footer>
    </> : !signedIn ? <>
      <p>Suggest this song for the community page. Maintainers pick songs from where they already live and credit the maker.{ONE_CLICK && ' Signed in with GitHub, you can also send it as a pull request.'}</p>
      {!linkedUrl && <p className={styles.note}>Suggestions need a link to the song on GitHub. Save it to a public repository first.</p>}
      {error && <p role="alert">{error.text}</p>}
      <footer className={styles.footer}>
        {ONE_CLICK && <Button variant="quiet" onPress={() => connect().catch(e => setError({text: errorText(e)}))}>Sign in with GitHub</Button>}
        <span className={styles.spacer}/>
        <Button onPress={onClose}>Cancel</Button>
        <Button variant="primary" autoFocus onPress={suggest}>Suggest it</Button>
      </footer>
    </> : <>
      <GitHubIdentity target={null}/>
      <p>Sends <code>songs/{name || '…'}/song.js</code> to 128-Computer/community as a pull request from your fork. The checks run on it, and a maintainer reviews and listens before anything is listed.</p>
      <form className={styles.form} onSubmit={e => { e.preventDefault(); submit() }}>
        <label>Folder name<input value={name} onChange={e => setName(e.target.value.toLowerCase())} spellCheck={false} autoCapitalize="off" autoComplete="off" data-1p-ignore data-lpignore="true"/>
          <small>The song&apos;s address on the community page.</small></label>
        <label>Liner notes <small>(optional, plain Markdown)</small><textarea className={styles.notes} value={notes} onChange={e => setNotes(e.target.value)}/></label>
        {!meta.by && <p className={styles.note}>The song needs a <code>{'// @by'}</code> line at the top, or the check will refuse it.</p>}
        {samples.length > 0 && <p className={styles.note}>Its {samples.length === 1 ? 'sample goes' : samples.length + ' samples go'} in <code>samples/</code>.{!usesOwnBase && <> Load them in the song from <code>{samplesBase(name)}</code>, or the check will refuse it.</>}</p>}
        {error && <p role="alert">{error.text}{error.install && <> <a href={installUrl()} target="_blank" rel="noopener noreferrer">Install 128.computer on your fork</a>, then submit again.</>}</p>}
        <footer className={styles.footer}>
          <Button variant="quiet" isDisabled={working} onPress={suggest}>Suggest instead</Button>
          <span className={styles.spacer}/>
          <Button isDisabled={working} onPress={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" isDisabled={working || !name}>{working ? 'Opening the pull request…' : 'Open a pull request'}</Button>
        </footer>
      </form>
    </>}
  </Sheet>
}
