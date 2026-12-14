'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Who saves go to: the connected GitHub account (one-click), or the owner of
// the repository the person chose (no-server). Usable in the Share sheet and
// in the sidebar footer (compact).
import {useEffect, useState} from 'react'
import {Button, Img} from '../ui'
import {ONE_CLICK} from '../../lib/github/config'
import {disconnect, useGitHub} from '../../lib/github/client'
import {avatarFor, type RepoTarget} from '../../lib/github/links'
import {onPrefsChange, savedRepo} from '../../lib/github/prefs'
import styles from './GitHub.module.css'

export function useSavedRepo() {
  const [repo, setRepo] = useState<RepoTarget | null>(null)
  useEffect(() => { setRepo(savedRepo()); return onPrefsChange(() => setRepo(savedRepo())) }, [])
  return repo
}

function Avatar({src}: {src: string | null}) {
  const empty = <span className={styles.avatar} aria-hidden/>
  if (!src) return empty
  return <Img key={src} className={styles.avatar} src={src} width={28} height={28} referrerPolicy="no-referrer" fallback={empty}/>
}

export default function GitHubIdentity({target, onChange, compact = false}: {target?: RepoTarget | null, onChange?: () => void, compact?: boolean}) {
  const {identity} = useGitHub()
  const stored = useSavedRepo()
  const repo = target === undefined ? stored : target
  const cls = compact ? `${styles.identity} ${styles.compact}` : styles.identity
  if (ONE_CLICK && identity) return <div className={cls}>
    <Avatar src={identity.avatar}/>
    <span className={styles.who}>Connected as <a href={identity.profile} target="_blank" rel="noopener noreferrer">@{identity.login}</a></span>
    <Button small variant="quiet" onPress={() => disconnect()}>Disconnect</Button>
  </div>
  if (!repo) return null
  return <div className={cls}>
    <Avatar src={avatarFor(repo.owner)}/>
    <span className={styles.who} title={`${repo.owner}/${repo.repo} · ${repo.branch}${repo.folder ? ' · ' + repo.folder + '/' : ''}`}>
      Saving to <b>{repo.owner}/{repo.repo}</b>
    </span>
    {onChange && <Button small variant="quiet" onPress={onChange}>Change</Button>}
  </div>
}
