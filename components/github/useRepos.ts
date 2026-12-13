'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
// The repositories the signed-in person connected. After "Connect a
// repository" opens GitHub's install page, the list refreshes when this tab
// regains focus.
import {useCallback, useEffect, useRef, useState} from 'react'
import {ONE_CLICK, installUrl} from '../../lib/github/config'
import {useGitHub} from '../../lib/github/client'
import {listRepos, type Repo} from '../../lib/github/repos'

export function useRepos() {
  const {identity} = useGitHub()
  const signedIn = ONE_CLICK && !!identity
  const [repos, setRepos] = useState<Repo[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const waiting = useRef(false)
  const load = useCallback((fresh = false) => {
    setLoading(true)
    return listRepos({fresh}).then(r => { setRepos(r); setError('') }, e => setError(String(e?.message ?? e))).finally(() => setLoading(false))
  }, [])
  useEffect(() => { if (signedIn) load(); else setRepos(null) }, [signedIn, load])
  useEffect(() => {
    if (!signedIn) return
    const back = () => { if (waiting.current && document.visibilityState === 'visible') { waiting.current = false; load(true) } }
    addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => { removeEventListener('focus', back); document.removeEventListener('visibilitychange', back) }
  }, [signedIn, load])
  const connectRepo = useCallback(() => { waiting.current = true; window.open(installUrl(), '_blank', 'noopener,noreferrer') }, [])
  return {signedIn, repos, error, loading, refresh: () => load(true), connectRepo}
}
