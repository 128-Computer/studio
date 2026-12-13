'use client'
import {useRef, useState} from 'react'
import {Button, SegmentedControl} from '../ui'
import {setupPrompt, type SetupMode} from '../../lib/productionPrompt'
import AgentBrief from './AgentBrief'

export default function AgentSetup({initialMode, buttonClass}: {initialMode: SetupMode, buttonClass?: string}) {
  const [choice, choose] = useState<SetupMode | null>(null)
  const [brief, setBrief] = useState('')
  const [notice, notify] = useState('')
  const mode = choice ?? initialMode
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
    <p>{mode === 'folder' ? 'Paste this into Codex or Claude Code on your computer. It can prepare a music folder. You open that folder in Chrome or Edge to hear each save.'
      : mode === 'browser' ? 'Paste this into an agent that can use your Chrome tab. Give it access to the studio when you’re ready.'
      : 'Paste this into your chat app. Bring its code back here with New song → Paste code → Bring it in.'}</p>
    <AgentBrief newSong value={brief} onChange={v => { setBrief(v); notify('') }}/>
    <Button variant="primary" className={buttonClass} onPress={copy}>Copy setup prompt</Button>
    {notice && <p role="status">{notice}</p>}
    <details ref={preview}><summary>See the prompt</summary><pre className="connectBlock" tabIndex={0}>{text}</pre></details>
  </>
}
