'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Sign in with GitHub, or the signed-in person's menu: email updates,
// privacy, delete, sign out. Renders nothing until the GitHub App is set up.
import {useEffect, useId, useRef, useState} from 'react'
import {toast} from 'sonner'
import {Button, Img, MenuButton, Sheet} from '../ui'
import {connect} from '../../lib/github/client'
import {deleteAccount, setConsent, signOut, useAccount} from '../../lib/account'
import ConsentPrompt from './ConsentPrompt'
import Icon from '../Icon'
import styles from './Account.module.css'

const fail = (title: string) => (e: unknown) => toast.error(title, {description: String((e as Error)?.message ?? e)})

export function Avatar({src}: {src: string | null}) {
  const empty = <span className={styles.avatar} aria-hidden/>
  if (!src) return empty
  return <Img key={src} className={styles.avatar} src={src} width={20} height={20} referrerPolicy="no-referrer" fallback={empty}/>
}

export function useGitHubSignIn(onError: (e: Error) => void, returnTo?: string) {
  const [signingIn, setSigningIn] = useState(false)
  useEffect(() => {
    if (!signingIn) return
    // connect resolves when navigation starts. Allow retry after Back or a stopped redirect.
    const reset = () => setSigningIn(false)
    window.addEventListener('pageshow', reset)
    const timeout = window.setTimeout(reset, 30_000)
    return () => {
      window.removeEventListener('pageshow', reset)
      window.clearTimeout(timeout)
    }
  }, [signingIn])
  const signIn = () => {
    setSigningIn(true)
    connect(returnTo).catch(e => {
      setSigningIn(false)
      onError(e)
    })
  }
  return {signingIn, signIn}
}

export default function AccountButton({prompt = true, className = ''}: {prompt?: boolean, className?: string}) {
  const {identity, profile, enabled} = useAccount()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const {signingIn, signIn} = useGitHubSignIn(fail("Couldn't start GitHub sign-in"))
  if (!enabled) return null
  if (!identity) return <div className={styles.signIn} aria-busy={signingIn}>
    <Button small className={styles.signInButton + ' ' + className} onPress={signIn} isDisabled={signingIn}>
      {signingIn ? <span className="spinner" aria-hidden/> : <Icon name="github" size={15}/>}
      Sign in with GitHub
    </Button>
    <Help/>
  </div>

  const items = [
    {id: 'who', label: `Signed in as @${identity.login}`, isDisabled: true},
    profile?.has_email || profile?.email_opt_in
      ? {id: 'email', label: profile.email_opt_in ? 'Email updates: on' : 'Email updates: off'}
      : {id: 'email', label: 'Email updates: no email from GitHub', isDisabled: true},
    ...(profile?.admin ? [{id: 'admin', label: 'Admin'}] : []),
    {id: 'privacy', label: 'Privacy'},
    {id: 'delete', label: 'Delete my account…', isDisabled: !profile},
    {id: 'signout', label: 'Sign out'},
  ]
  const act = (id: string | number) => {
    if (id === 'email') setConsent(!profile?.email_opt_in)
      .then(p => p && toast.success(p.email_opt_in ? "You'll get email updates" : 'Email updates are off'), fail("Couldn't change email updates"))
    else if (id === 'admin') window.open('/admin', '_blank', 'noopener')
    else if (id === 'privacy') window.open('/privacy', '_blank', 'noopener')
    else if (id === 'delete') setConfirm(true)
    else if (id === 'signout') signOut().catch(() => {})
  }
  const remove = async () => {
    setBusy(true)
    try { await deleteAccount(); setConfirm(false); toast.success('Your account is deleted') }
    catch (e) { fail("Couldn't delete your account")(e) }
    finally { setBusy(false) }
  }

  return <>
    <MenuButton label="Account" className={(styles.trigger + ' ' + className).trim()} items={items} onAction={act} placement="top start">
      <Avatar src={profile?.avatar_url ?? identity.avatar}/>
      <span>{profile?.name || identity.login}</span>
    </MenuButton>
    {confirm && <Sheet label="Delete my account" className={styles.sheet} onClose={() => setConfirm(false)} dismissable={!busy}>
      <h2>Delete your account?</h2>
      <p>This removes your profile, email and sign-in history from 128.computer and signs you out. Your songs are in this browser, your folder or GitHub, so they stay where they are.</p>
      <p className={styles.note}>To remove the app&apos;s access on GitHub too, revoke it in <a href="https://github.com/settings/apps/authorizations" target="_blank" rel="noopener noreferrer">GitHub settings</a>.</p>
      <footer className={styles.footer}>
        <Button isDisabled={busy} onPress={() => setConfirm(false)}>Cancel</Button>
        <Button variant="primary" isDisabled={busy} onPress={remove}>{busy ? 'Deleting…' : 'Delete my account'}</Button>
      </footer>
    </Sheet>}
    {prompt && profile?.login === identity.login && <ConsentPrompt key={profile.github_id} profile={profile}/>}
  </>
}

// A hover card that stays open while the pointer moves onto it, so its link
// can be clicked. Click or focus opens it too; Escape closes it.
function Help() {
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const id = useId()
  const show = () => { clearTimeout(timer.current); setOpen(true) }
  const hide = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 180) }
  return <span className={styles.help} onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) hide() }}
    onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
    <button type="button" className={styles.helpButton} aria-label="Why sign in?" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>?</button>
    {open && <span id={id} role="tooltip" className={styles.helpCard}>
      Save songs and their samples to your own GitHub repositories, open them from any browser and submit them to the community.{' '}
      <a href="/guide/songs#share" target="_blank" rel="noopener">How it works</a>
    </span>}
  </span>
}
