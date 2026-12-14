'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useState} from 'react'
import {Button, Sheet} from '../ui'
import {setConsent, type Profile} from '../../lib/account'
import styles from './Account.module.css'

export default function ConsentPrompt({profile}: {profile: Profile}) {
  const [optIn, setOptIn] = useState(true)
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  if (closed || profile.consent_asked) return null

  async function finish(subscribe: boolean) {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      if (!await setConsent(subscribe && profile.has_email)) throw new Error()
      setClosed(true)
    } catch {
      setError(true)
      setBusy(false)
    }
  }

  return <Sheet label="GitHub connected" className={styles.sheet} dismissable={!busy}
    onClose={() => error ? setClosed(true) : finish(false)}>
    <h2>GitHub connected</h2>
    <p>Signed in as @{profile.login}. Your songs stay where they are until you choose to save them.</p>
    <ol className={styles.steps}>
      <li>Open a song and choose <b>Share → Save to GitHub</b>. Pick a repository and grant access if prompted.</li>
      <li>In the sidebar, click <b>Choose repositories</b> to list songs from selected repositories. Opening one creates a linked copy. Save again to update the same file.</li>
      <li>When you’re ready to share, choose <b>Share → Submit to the community</b> for review.</li>
    </ol>
    {profile.has_email && <label className={styles.check}>
      <input type="checkbox" checked={optIn} disabled={busy} onChange={e => setOptIn(e.target.checked)}/>
      <span>Email me about new features and community songs</span>
    </label>}
    <p className={styles.note}>{profile.has_email && <>Updates go to {profile.email || 'your verified GitHub email'}. Change this in <b>Account → Email updates</b>. </>}
      <a href="/guide/github" target="_blank" rel="noopener">GitHub guide</a> · <a href="/privacy#email" target="_blank" rel="noopener">Privacy</a></p>
    {error && <p role="alert">Couldn’t save your choice. Try again or change it in Account later.</p>}
    <footer className={styles.footer}>
      {profile.has_email && optIn && <Button isDisabled={busy} onPress={() => finish(false)}>No thanks</Button>}
      <Button variant="primary" isDisabled={busy} onPress={() => finish(optIn)}>{busy ? 'Saving…' : profile.has_email && optIn ? 'Subscribe and continue' : 'Continue'}</Button>
    </footer>
  </Sheet>
}
