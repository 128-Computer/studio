'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useState} from 'react'
import {copyLater} from '../../lib/share'
import Icon from '../Icon'
import css from './catalog.module.css'

export default function CopyCode({code, name}: {code: string, name?: string}) {
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 1800)
    return () => clearTimeout(timer)
  }, [status])
  async function copy() {
    try {
      await copyLater(code)
      setStatus('Copied')
    } catch {
      window.prompt('Copy this Strudel code', code)
    }
  }
  return <button className={css.copy} onClick={copy} aria-label={name ? 'Copy code for ' + name : undefined}>
    {status ? <b aria-hidden="true">✓</b> : <Icon name="copy" size={16}/>}<span aria-live="polite">{status || 'Copy code'}</span>
  </button>
}
