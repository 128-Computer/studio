'use client'
import {useId, useState} from 'react'
import {Button} from '../ui'
import Icon from '../Icon'
import ProviderMark from '../brand/ProviderMark'
import {chatLaunchUrls, firstSongPrompt} from '../../lib/productionPrompt'
import {pickSongFile} from '../../lib/songDrop'
import {looksLikeSong, songLink} from '../../lib/songImport'
import styles from './SongBrief.module.css'

export type ReplyTarget = 'Claude' | 'ChatGPT' | 'copied' | 'any'

export default function SongBrief({
  folder,
  guide = false,
  home = false,
  replyTarget = null,
  onAsked,
  onCloseReply,
  onCreate,
  onProject,
}: {
  folder?: string
  guide?: boolean
  home?: boolean
  replyTarget?: ReplyTarget | null
  onAsked?: (who: ReplyTarget) => void
  onCloseReply?: () => void
  onCreate?: (text: string, title?: string) => unknown
  onProject?: (file: File) => void
}) {
  const [idea, setIdea] = useState('')
  const [reply, setReply] = useState('')
  const [result, setResult] = useState<'idle' | 'copied' | 'manual'>('idle')
  const id = useId()
  const prompt = firstSongPrompt(idea, folder)
  const urls = chatLaunchUrls(prompt)

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setResult('copied')
      onAsked?.('copied')
    } catch {
      setResult('manual')
    }
  }

  function submitReply() {
    if (!reply.trim() || !onCreate) return
    onCreate(reply)
    setReply('')
  }

  const stepHeading = replyTarget === 'Claude'
    ? 'When Claude finishes, paste its reply below'
    : replyTarget === 'ChatGPT'
      ? 'When ChatGPT finishes, paste its reply below'
      : replyTarget === 'copied'
        ? 'Paste the prompt into your AI, then paste its reply below'
        : 'Paste your AI’s reply below'

  return <div className={styles.wrap}>
    <form className={styles.brief} onSubmit={e => { e.preventDefault(); void copy() }}>
      <label className={home ? styles.visuallyHidden : undefined} htmlFor={id}>What should your AI make?</label>
      <div className={styles.row}>
        <input
          id={id}
          value={idea}
          placeholder={home ? 'Describe a song — e.g. warm 90s house…' : 'House beat with soft piano'}
          onChange={e => { setIdea(e.target.value); setResult('idle') }}
        />
        {!folder && <>
          <a className={styles.askBtn} href={urls.claude} target="_blank" rel="noopener noreferrer" onClick={() => onAsked?.('Claude')}>
            <ProviderMark maker="Anthropic"/>Ask Claude ↗
          </a>
          <a className={styles.askBtn} href={urls.chatgpt} target="_blank" rel="noopener noreferrer" onClick={() => onAsked?.('ChatGPT')}>
            <ProviderMark maker="OpenAI"/>Ask ChatGPT ↗
          </a>
        </>}
        <Button variant={home && !folder ? undefined : 'primary'} type="submit">
          <Icon name="copy" size={14}/>{result === 'copied' ? 'Copied' : 'Copy prompt'}
        </Button>
      </div>
      {!home && <div className={styles.caption}>
        <span className={styles.links} role="status">{result === 'manual'
          ? 'Select and copy the prompt below.'
          : result === 'copied'
            ? 'Copied! Paste into your AI, then paste what it writes back on 128 Computer.'
            : <>Includes <a href="/SKILL.md" type="text/markdown" target="_blank" rel="noopener">128.computer/SKILL.md</a>{guide && <> · <a href="#remote-mcp">Connect live chat</a></>}</>}</span>
      </div>}
      {result === 'manual' && <textarea readOnly aria-label="Prompt to copy" autoFocus onFocus={e => e.target.select()} value={prompt}/>}
    </form>

    {home && replyTarget && <div className={styles.replyStep} role="region" aria-label="Bring back your AI’s song">
      <div className={styles.replyHead}>
        <span className={styles.stepNum} aria-hidden="true">2</span>
        <b>{stepHeading}</b>
        <button type="button" className={styles.replyClose} onClick={onCloseReply}>Hide</button>
      </div>
      <p className={styles.replySub}>Copy what your AI writes and paste it here—or drop a song file anywhere on this page.</p>
      <textarea
        className={styles.replyInput}
        rows={3}
        aria-label="Paste your AI’s reply"
        value={reply}
        placeholder="Paste what your AI wrote here…"
        onChange={e => setReply(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && reply.trim()) { e.preventDefault(); submitReply() } }}
      />
      {reply.trim() && !songLink(reply) && !looksLikeSong(reply) && (
        <small className={styles.replyWarn}>Make sure to copy the part of the reply containing the song.</small>
      )}
      <div className={styles.replyFoot}>
        {onProject && <Button small variant="quiet" onPress={async () => {
          const picked = await pickSongFile(onProject)
          if (picked) onCreate?.(picked.text, picked.name)
        }}>Or choose a file…</Button>}
        <span className={styles.replySpacer}/>
        <Button small variant="primary" isDisabled={!reply.trim()} onPress={submitReply}>
          {songLink(reply) ? 'Open link' : 'Open song'}
        </Button>
      </div>
    </div>}
  </div>
}
