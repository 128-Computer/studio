'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// Asked once, after the first sign-in that brings an email from GitHub.
// Closing the sheet counts as "no". The account menu changes it later.
import {useState} from 'react'
import {toast} from 'sonner'
import {Button, Sheet} from '../ui'
import {setConsent, useAccount} from '../../lib/account'
import styles from './Account.module.css'

let shown = false

export default function ConsentPrompt() {
  const {profile} = useAccount()
  const [optIn, setOptIn] = useState(false)
  const [closed, setClosed] = useState(false)
  const [mine] = useState(() => !shown)
  if (!mine || closed || !profile || profile.consent_asked || !profile.has_email) return null
  shown = true
  const done = () => {
    setClosed(true)
    setConsent(optIn).catch(e => toast.error("Couldn't save your email choice", {description: String(e?.message ?? e)}))
  }
  return <Sheet label="Email updates" className={styles.sheet} onClose={done}>
    <h2>Welcome, @{profile.login}</h2>
    <p>You&apos;re signed in with GitHub. Your songs stay in this browser, your folder or your GitHub repositories.</p>
    <label className={styles.check}>
      <input type="checkbox" checked={optIn} onChange={e => setOptIn(e.target.checked)}/>
      <span>Email me about new features and community songs</span>
    </label>
    <p className={styles.note}>We&apos;d write to {profile.email ?? 'the email GitHub shares'}. Change this any time in the account menu. <a href="/privacy" target="_blank" rel="noopener">Privacy</a></p>
    <footer className={styles.footer}><Button variant="primary" autoFocus onPress={done}>Done</Button></footer>
  </Sheet>
}
