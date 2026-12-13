'use client'
import {useRef, useState, type ReactNode} from 'react'
import {Button, SegmentedControl} from '../ui'
import {setupPrompt, type SetupMode} from '../../lib/productionPrompt'
import AgentBrief from './AgentBrief'

export function RemoteConnector() {
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  async function copyUrl() {
    try { await navigator.clipboard.writeText(field.current.value); setCopied(true) }
    catch { field.current?.select() }
  }
  return <div className="remoteConnector">
    <input ref={field} value="https://128.computer/mcp" aria-label="Remote MCP URL" readOnly onFocus={e => e.target.select()}/>
    <Button onPress={copyUrl}>{copied ? 'Copied' : 'Copy URL'}</Button>
    <a href="/guide/agent#remote-mcp" target="_blank" rel="noopener noreferrer">MCP guide</a>
  </div>
}

export default function AgentSetup({folderAction, buttonClass}: {folderAction?: ReactNode, buttonClass?: string}) {
  const [choice, choose] = useState<SetupMode | null>(null)
  const [brief, setBrief] = useState('')
  const [notice, notify] = useState('')
  const mode = choice ?? 'folder'
  const text = setupPrompt(mode, brief)
  const preview = useRef<HTMLDetailsElement>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      notify('Copied. Paste it into your AI to get started.')
    } catch {
      if (preview.current) preview.current.open = true
      notify('Select the prompt below to copy it manually.')
    }
  }
  return <>
    <SegmentedControl className="segmented connectModes" label="Where your agent runs" value={mode}
      onChange={v => { choose(v as SetupMode); notify('') }}
      items={[{id: 'folder', label: 'Folder'}, {id: 'browser', label: 'Chrome'}, {id: 'chat', label: 'Chat app'}]}/>
    {mode === 'folder' && folderAction ? folderAction : <>
    <p>{mode === 'folder' ? 'Give this prompt to an agent that can edit files on your computer. When it opens the song link, choose the folder it created.'
      : mode === 'browser' ? 'Use this if your agent can run JavaScript in your 128 Computer tab. Grant access when you’re ready.'
      : 'Add the 128 Computer connector once. Open the link from your chat to review its song and choose whether to share audio. Without a connector you can bring in code manually.'}</p>
    {mode === 'chat' && <RemoteConnector/>}
    <AgentBrief newSong value={brief} onChange={v => { setBrief(v); notify('') }}/>
    <Button variant="primary" className={buttonClass} onPress={copy}>Copy setup prompt</Button>
    {notice && <p role="status">{notice}</p>}
    <details ref={preview}><summary>See the prompt</summary><pre className="connectBlock" tabIndex={0}>{text}</pre></details>
    </>}
  </>
}
