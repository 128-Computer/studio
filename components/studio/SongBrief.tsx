'use client'
import {useId, useState} from 'react'
import {Button} from '../ui'
import Icon from '../Icon'
import {firstSongPrompt} from '../../lib/productionPrompt'
import styles from './SongBrief.module.css'

export default function SongBrief({folder, guide = false, home = false}: {folder?: string, guide?: boolean, home?: boolean}) {
  const [idea, setIdea] = useState('')
  const [result, setResult] = useState<'idle' | 'copied' | 'manual'>('idle')
  const id = useId()
  const prompt = firstSongPrompt(idea, folder)
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setResult('copied')
    } catch { setResult('manual') }
  }
  return <form className={styles.brief} onSubmit={e => {e.preventDefault(); void copy()}}>
    <label className={home ? styles.visuallyHidden : undefined} htmlFor={id}>What should your AI make?</label>
    <div className={styles.row}>
      <input id={id} value={idea} placeholder={home ? 'Describe a beat, mood or artist…' : 'House beat, soft piano at bar 3'} onChange={e => {setIdea(e.target.value); setResult('idle')}}/>
      <Button variant="primary" type="submit"><Icon name="copy" size={14}/>{result === 'copied' ? 'Copied' : 'Copy prompt'}</Button>
    </div>
    <div className={styles.caption}>
      <span role="status">{result === 'manual' ? 'Select and copy the prompt below.' : result === 'copied'
        ? 'Paste into your AI. Follow its instructions to open the song, then press Play.'
        : <>Includes <a href="/SKILL.md" type="text/markdown" target="_blank" rel="noopener">128.computer/SKILL.md</a> for your agent.</>}</span>
      {guide ? <a href="#remote-mcp">Connect a chat</a> : <a href="/guide/agent" target="_blank" rel="noopener">Setup help ↗</a>}
    </div>
    {result === 'manual' && <textarea readOnly aria-label="Prompt to copy" autoFocus onFocus={e => e.target.select()} value={prompt}/>}
  </form>
}
