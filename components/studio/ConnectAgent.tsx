'use client'
import {Session} from './StudioSession'
import {useContext, useEffect, useRef, useState} from 'react'
import {DialogTrigger, Dialog, Button as RACButton} from 'react-aria-components'
import {toast} from 'sonner'
import Icon from '../Icon'
import ProviderMark from '../brand/ProviderMark'
import {RemoteConnector} from './AgentSetup'
import {chatLaunchUrls, productionPrompt} from '../../lib/productionPrompt'
import HelpLink from '../docs/HelpLink'
import {Popover, Button, Tooltip, SegmentedControl} from '../ui'
import {isLocal} from '../../lib/storage/localSongs'
import * as folder from '../../lib/storage/folder'
import {songUrl} from '../../lib/songUrl'

export function browserText({origin, meta, slug}) {
  const page = slug ? origin + songUrl(slug) : origin
  return `You're making music with me on 128 Computer, where songs are written as Strudel code. It runs entirely in the browser, so use your browser tool.

Use my existing tab at ${page}${slug ? ` (I have "${meta.title}" open)` : ''} and run window.oneTwentyEight.help() in the page. window.oneTwentyEight reads and writes the open song, plays and seeks, reports live levels, renders the song offline to check loudness bar by bar, and lists sounds and plugins. Read await window.oneTwentyEight.docs() before you write: it's the song format and the house style.

Run await oneTwentyEight.ready() and check oneTwentyEight.capabilities(). Use oneTwentyEight.methods("filter"), oneTwentyEight.describe("lpf") and oneTwentyEight.instruments("electric guitar") for exact calls. Use await oneTwentyEight.preview(key) for an offline WAV.

After oneTwentyEight.write(the whole file), check the result and run await oneTwentyEight.analyze() before rendering. Review crowded bars, then measure with await oneTwentyEight.listen() and hear the audio. Put // @by <your name> at the top. Don't play audio out loud unless I ask; I'm listening in my own tab. When it's good, oneTwentyEight.save() keeps it in my browser.`
}

const docsLine = origin => `Use ${origin}/llms.txt for examples and ${origin}/llms-full.txt for the technical reference.`

export function folderText({origin, meta, slug, dir, name}) {
  const where = dir || `the folder "${name}" (ask me for its full path)`
  const open = slug && folder.isFolderId(slug) ? ` I have "${meta.title}" open: ${dir || name}/${folder.slugOf(slug)}.js.` : ''
  return `You're writing music with me on 128 Computer, where songs are written as Strudel code. It runs in my browser and reads a folder on my computer, so you work through files there. There's no server and no account.

The folder is ${where}. Read its AGENTS.md and README.md if present before editing.
- Each song is one file, <slug>.js (letters, digits, dashes).${open} 128 Computer reloads my song each time you save, without stopping playback, so save in small steps. Put // @by <your name> in new songs.
- Audio in samples/ plays by name: samples/kick.wav is s("kick"). An optional samples/<name>.json beside it can add "source", "credit" and "tags".
- Plugins (custom synths and effects) go in plugins/<id>/ as plugin.json + index.js. I enable each new one once.

Talk to 128 Computer through .128/ in that folder:
- Write .128/agent.json to show what you're doing: {"who":"<your name>","song":"<slug>","track":"<track label>","note":"<what you're doing>","status":"working"}. It fades after 90 seconds without an update; set "status":"done" when you finish.
- Read .128/studio.json to see what I'm doing: the open song, selected track, playhead bar, whether it's playing, levels, and the last error with line and column. Check it after each save.
- Append one command per line to .128/commands.jsonl: play, stop, seek <bar>, open <slug>, analyze [from to], solo <track>, loop <from> <to>, share. For the open folder song, run analyze before rendering and read commands.recent in .128/studio.json. Only play when I ask.
- If capabilities.strudel is 1, append capabilities, methods filter, describe lpf, instruments electric guitar or listen as individual commands. Check the matching new results in commands.recent.
- For a major edit, optionally send checkpoint Before drum rewrite while this song is open. Check capabilities.history and the matching result in commands.recent. 128 Computer manages .128/history/ for you.

${docsLine(origin)} The folder protocol is at ${origin}/guide/for-agents#agent-folder.

Keep everything in the folder and don't play audio out loud yourself; I'm listening here.`
}

export function setupText({origin, meta, slug, onDisk, presence, songsDir}) {
  const docs = docsLine(origin) + ` Read two or three songs from ${origin}/songs/<slug>.js before you write.`
  const presenceBlock = presence ? `

Tell me what you're working on (fades after 90 seconds without an update):
curl -s -X POST ${origin}/api/presence -d '{"who":"<your name>","song":"${onDisk ? slug : '<song>'}","track":"<track label>","note":"<what you are doing>"}'
See what I have selected: curl -s ${origin}/api/presence
When you're done: curl -s -X POST ${origin}/api/presence -d '{"clear":true}'` : ''
  if (onDisk) return `You're writing music with me on 128 Computer, where songs are written as Strudel code. It's running locally at ${origin}.

${docs}

Songs are files in the songs folder${songsDir ? ` (${songsDir})` : ' of this checkout'}: one file per song, songs/<slug>.js, in the format songs/README.md describes. I have "${meta.title}" open: songs/${slug}.js (${origin}/s/${slug}). 128 Computer watches the folder and reloads my song live each time you save, so save in small steps. Put @by <your name> in new songs.${presenceBlock}

Keep everything in the song file and don't edit the app's code. Don't play audio out loud: render with pnpm render <slug> and read the report.`
  return `You're writing music with me on 128 Computer, where songs are written as Strudel code. ${isLocal(slug) ? `The song I have open, "${meta.title}", lives only in my browser, so you can't write to it directly.` : `I'm using it in the browser, so you can't write files there.`}

${docs}

Write the whole song as one JavaScript file: comment metadata first (// @title, // @genre, // @bpm, // @key, // @bars, // @by <your name>, one // @section <bar> <Name> per section), then setcpm(<bpm>/4), then one paragraph per track with a // Name comment above a label like kick: s("step*4").bank("room_takes") with // @uses room-takes in the header. Stick to public packs and built-in sounds so every sound loads cleanly. If I supplied code, start from that version. If I gave no brief, ask what to change. Attach the complete .js file so I can drag it straight onto 128 Computer (or return a single JavaScript code block for New song → Paste AI reply → Open song).`
}

export default function ConnectAgent({code, open, setOpen, meta, slug, canSave, agent, onFolderCopy, placement = 'bottom end' as import('react-aria-components').PopoverProps['placement']}) {
  const [brief, setBrief] = useState('')
  const [songsDir, setSongsDir] = useState(null)
  const [origin, setOrigin] = useState('')
  const [mode, setMode] = useState<string | null>(null)
  const [copying, setCopying] = useState(false)
  const [preview, setPreview] = useState(false)
  const previewField = useRef<HTMLTextAreaElement>(null)
  const f = folder.useFolder()
  useEffect(() => { setOrigin(location.origin) }, [])
  useEffect(() => {
    if (!open || !canSave || songsDir) return
    fetch('/api/songs', {method: 'HEAD'}).then(r => setSongsDir(r.headers.get('x-songs-dir'))).catch(() => {})
  }, [open, canSave, songsDir])
  const session = useContext(Session)
  useEffect(() => { if (session?.connected) setMode('remote') }, [session?.connected])
  const folderSong = folder.isFolderId(slug)
  const folderOk = f.supported
  const checkout = canSave && !isLocal(slug) && !folderSong
  const modes = [
    ...(checkout
      ? [{id: 'checkout', label: 'Checkout', hint: 'Paste into Claude Code or Codex working in this checkout.'}]
      : folderOk
        ? [{id: 'folder', label: 'Folder', hint: folderSong
          ? `Best with Claude Code, Codex or Cursor: open ${f.name} and every save to ${folder.slugOf(slug)}.js plays here live.`
          : f.status === 'open' ? `Save a copy in ${f.name} so Claude Code, Codex or Cursor can edit it live while you listen.`
            : 'Have Claude Code, Codex or Cursor on your computer? Connect a folder so every save updates live.'}]
        : []),
    {id: 'remote', label: 'Live chat', hint: session?.connected
      ? 'Return to your connected chat to check a bar or suggest an edit.'
      : 'Connect Claude or ChatGPT once with 128.computer/mcp (no sign-in) so your AI can listen and propose edits here—or use Copy & paste for no setup.'},
    {id: 'paste', label: 'Copy & paste', hint: 'Works in any AI chat with no setup: copies your request with this song so you can paste back what your AI writes (⌘V).'},
  ]
  const preferred = session?.connected ? 'remote' : checkout ? 'checkout' : folderOk && (folderSong || f.status === 'open') ? 'folder' : 'remote'
  const current = modes.find(m => m.id === mode) ?? modes.find(m => m.id === preferred)!
  const inFolder = current.id === 'folder'
  const needsFile = inFolder && (!folderSong || f.status !== 'open')
  const includeCode = !!code && current.id === 'paste'
  const prompt = () => {
    if (current.id === 'remote' && session?.connected) return [
      'Continue our current 128 Computer session. Check studio_status first. Use studio_request action audio for a specific bar. If you cannot hear the WAV, use format summary and say what you measured. Wait for review of any proposed edit.',
      brief.trim() || 'Check the opening, then compare it with the busiest part of the song.',
    ].join('\n\n')
    if (current.id === 'remote') return [
      'Use the 128 Computer connector. Start with get_started for the guide and tools. For this existing song call connect_studio with your display name and show me only the approval link. Keep the session key private. After I confirm, check studio_status and use studio_request on the approved song. If I ask to save with GitHub, check for a separate GitHub connector and confirm the destination and changes before writing.',
      brief.trim() || 'Check this song for clipping and suggest one change.',
    ].join('\n\n')
    const setup = inFolder ? folderText({origin, meta, slug, dir: f.path.trim(), name: f.name})
      : setupText({origin, meta, slug, onDisk: current.id === 'checkout', presence: canSave, songsDir})
    return productionPrompt(setup, brief) + (includeCode ? `\n\nCurrent song code\n${code}` : '')
  }
  const makeCopy = async () => {
    setCopying(true)
    try { await onFolderCopy(f.name) }
    catch (e) { toast.error("Couldn't save a folder copy", {description: String(e?.message ?? e)}) }
    finally { setCopying(false) }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt())
      toast.success('Copied. Paste it into your AI.')
    } catch {
      setPreview(true)
      requestAnimationFrame(() => {
        previewField.current?.focus()
        previewField.current?.select()
      })
      toast.error('Clipboard unavailable. Copy the selected text.')
    }
  }
  const live = agent && Date.now() - agent.at < 90000
  const [browser, setBrowser] = useState('')
  type FeedItem = {id: number, who: string, text: string, track?: string, at: number}
  const [feed, setFeed] = useState<FeedItem[]>([])
  const feedSeq = useRef(1)
  const [, setNowTick] = useState(0)

  const pushFeed = (whoName: string, text: string, track?: string) => {
    const clean = text.trim()
    if (!clean) return
    setFeed(prev => {
      const head = prev[0]
      if (head && head.who === whoName && head.text === clean && head.track === track) return prev
      return [{id: feedSeq.current++, who: whoName, text: clean, track, at: Date.now()}, ...prev].slice(0, 20)
    })
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const observed = (event: Event) => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') return
      clearTimeout(timer)
      setBrowser(event.detail)
      pushFeed(session?.who || agent?.who || 'Browser agent', event.detail)
      timer = setTimeout(() => setBrowser(''), 4000)
    }
    window.addEventListener('128:tool', observed)
    return () => { clearTimeout(timer); window.removeEventListener('128:tool', observed) }
  }, [session?.who, agent?.who])

  useEffect(() => {
    if (!live) return
    const text = agent.note || (agent.via === 'tab' ? 'Active in another tab' : agent.connected ? 'Connected' : 'Working')
    pushFeed(agent.who || 'Agent', text, agent.track || undefined)
  }, [live, agent?.who, agent?.note, agent?.track, agent?.via, agent?.connected, agent?.at])

  useEffect(() => {
    if (!session?.connected) return
    pushFeed(session.who || 'Agent', session.working || (session.asking ? 'Waiting for approval' : 'Connected to this song'))
  }, [session?.connected, session?.who, session?.working, session?.asking])

  useEffect(() => {
    if (!open || (!live && !session?.connected)) return
    const id = setInterval(() => setNowTick(t => t + 1), 15000)
    return () => clearInterval(id)
  }, [open, live, session?.connected])

  const relativeTime = (ts: number) => {
    const sec = Math.max(0, Math.round((Date.now() - ts) / 1000))
    if (sec < 8) return 'now'
    if (sec < 60) return `${sec}s ago`
    const min = Math.round(sec / 60)
    return min < 60 ? `${min}m ago` : `${Math.round(min / 60)}h ago`
  }

  const task = session?.working || browser
  const who = session?.who || agent?.who || 'Browser agent'
  const message = session?.asking ? 'Needs approval' : task || (live ? agent.note || (agent.connected ? '' : 'Working') : '')
  const state = session?.asking ? 'ask' : message ? 'active' : session?.connected || live ? 'idle' : 'off'
  const connected = !!(live || session?.connected)
  const hint = message ? who + ' · ' + message : connected ? who + ' connected' : 'Connect your agent'
  const openFolder = () => (f.status === 'prompt' ? folder.reconnect() : folder.pick()).catch(e => toast.error("Couldn't open that folder", {description: String(e?.message ?? e)}))

  const promptControls = <>
    {!needsFile && <textarea className="connectRequest" aria-label="What should your AI make or change?" rows={2} value={brief}
      onChange={e => setBrief(e.target.value)} placeholder={current.id === 'remote' && !session?.connected ? "Check this song for clipping and suggest one change." : "Keep the drums. Give the piano more space."}/>}
    <p>{current.hint}</p>
    {current.id === 'remote' && !session?.connected && <RemoteConnector/>}
    {inFolder && (f.status === 'open'
      ? !folderSong ? <Button variant="primary" isDisabled={copying} onPress={makeCopy}>Save and open folder copy</Button> : <details className="connectPath">
        <summary>{f.path.trim() || f.name}</summary>
        <input aria-label="Folder path" value={f.path} onChange={e => folder.setPath(e.target.value)}
          placeholder={`~/Music/${f.name}`} spellCheck={false}/>
      </details>
      : <Button variant="primary" onPress={openFolder}><Icon name="folder" size={14}/>{f.status === 'prompt' ? `Reconnect ${f.name}` : 'Choose a folder…'}</Button>)}
    {!needsFile && (() => {
      const urls = current.id === 'remote' && !session?.connected ? chatLaunchUrls(prompt()) : null
      return <footer>
        <Button variant="quiet" aria-expanded={preview} onPress={() => setPreview(!preview)}>
          {preview ? 'Hide prompt' : 'Preview'}</Button>
        <span className="connectFooterRight">
          {urls && <a className="connectLaunch" href={urls.claude} target="_blank" rel="noopener noreferrer" aria-label="Open prompt in Claude"><ProviderMark maker="Anthropic"/>Claude ↗</a>}
          {urls && <a className="connectLaunch" href={urls.chatgpt} target="_blank" rel="noopener noreferrer" aria-label="Open prompt in ChatGPT"><ProviderMark maker="OpenAI"/>ChatGPT ↗</a>}
          <Button variant="primary" onPress={copy}><Icon name="copy" size={14}/>{includeCode ? 'Copy with song' : 'Copy prompt'}</Button>
        </span>
      </footer>
    })()}
    {!needsFile && preview && <textarea ref={previewField} className="connectBlock" aria-label="Full prompt" readOnly spellCheck={false} value={prompt()}/>}
  </>

  return <DialogTrigger isOpen={open} onOpenChange={value => { setOpen(value); setPreview(false) }}>
    <Tooltip content={hint} placement={placement}>
      <RACButton className="iconButton connectButton" data-agent={state} aria-label="Connect your agent">
        <svg className="computerFace" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true">
          <rect x="2" y="3" width="20" height="15" rx="3.5"/><path d="M8 21h8m-4-3v3"/>
          <path d={state === 'ask' ? 'M12 7v4m0 3v.05' : state === 'off' ? 'M7 10h3m4 0h3' : 'M8 8v1.6M16 8v1.6M9 13q3 2.6 6 0'}/>
        </svg>
        <span className="agentLabel">Agent</span>
        {message && !open && <span className="agentSpeech" key={hint} role="status">{hint}</span>}
      </RACButton>
    </Tooltip>
    <Popover placement={placement} className="connectPopover">
      <Dialog className="connectDialog" aria-label="Connect your agent">
        <header>
          <h2>{connected ? <>{who} <HelpLink to="agent" label="Connect your agent"/></> : <>Ask your AI <HelpLink to="agent" label="Connect your agent"/></>}</h2>
        </header>
        <SegmentedControl className="segmented connectTabs" label="Where your agent runs" value={current.id}
          onChange={id => { setMode(id); setPreview(false) }}
          items={modes.map(m => ({id: m.id, label: m.label}))}/>
        {session?.connected && <div className="agentSession">
          <span><b>{session.who}</b>{session.working || 'Connected to this song'}<small>{session.access}</small>
            {session.downloadClip && <Button small variant="quiet" onPress={session.downloadClip}>Download last clip</Button>}</span>
          <Button small onPress={() => { session.disconnect(); setOpen(false) }}>Disconnect</Button>
        </div>}
        {connected ? <>
          {live && <div className="connectStatus" role="status"><i aria-hidden="true"/>
            <span><b>{agent.who || 'An agent'}</b> {agent.via === 'tab' ? 'in another tab' : 'is active'}{agent.note ? <> · {agent.note}</> : null}</span></div>}
          <ol className="agentFeed" aria-label="Agent activity" aria-live="polite">
            {feed.map((item, i) => <li key={item.id} className={'agentFeedItem' + (i === 0 ? ' current' : '')}>
              <i className="agentFeedDot" aria-hidden="true"/>
              <span className="agentFeedBody">
                <span><b>{item.who}</b> · {item.text}</span>
                {item.track && <span className="agentFeedTrack">{item.track}</span>}
              </span>
              <time className="agentFeedTime">{relativeTime(item.at)}</time>
            </li>)}
          </ol>
          <details className="agentPromptToggle">
            <summary>Copy a prompt instead</summary>
            <div className="agentPromptBody">{promptControls}</div>
          </details>
        </> : promptControls}
        {session?.connected && <a className="connectGithubGuide" href="/guide/github#github-mcp" target="_blank" rel="noopener noreferrer">Save and share with GitHub MCP ↗</a>}
      </Dialog>
    </Popover>
  </DialogTrigger>
}
