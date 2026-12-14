'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// GitHub sends the person back here after they authorize the app.
import {useEffect, useState} from 'react'
import {handleCallback} from '../../lib/github/client'

let once: Promise<string> | null = null

export default function GitHubCallback() {
  const [error, setError] = useState('')
  useEffect(() => {
    let done = false
    once ??= handleCallback()
    once.then(next => { if (!done) location.replace(next) }, e => { if (!done) setError(String(e?.message ?? e)) })
    return () => { done = true }
  }, [])
  return error
    ? <><h1>GitHub isn&apos;t connected</h1><p role="alert">{error}</p><p><a href="/">Back to 128 Computer</a></p></>
    : <p role="status">Connecting GitHub…</p>
}
