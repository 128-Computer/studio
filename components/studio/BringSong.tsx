'use client'
// Bringing a song in: the "New song" tile on the start screen, the sheet
// behind it, and the empty state of a song with nothing in it yet.
import {useState} from 'react'
import {toast} from 'sonner'
import Icon from '../Icon'
import {Sticker} from '../stickers/Stickers'
import {pickSongFile} from '../../lib/songDrop'
import {looksLikeSong} from '../../lib/storage/localSongs'
import {songLink} from '../../lib/songImport'
import {chatLaunchUrls, firstSongPrompt} from '../../lib/productionPrompt'
import {Sheet, Button} from '../ui'
import {useFolder, pick, reconnect} from '../../lib/storage/folder'

export function NewSongTile({onClick}) {
  return <div className="songCard newSongCard">
    <Button variant="plain" className="newSongTile" onPress={onClick}>
      <span className="newSongPlus"><Icon name="plus" size={22}/></span>
      <b>New song</b>
      <span>Start from a beat, or make one with AI</span>
    </Button>
  </div>
}

export function NewSongSheet({onClose, onCreate, onProject, onBeat, onWriteCode, initialPaste = false}: {
  onClose: () => void
  onCreate: (text: string | null, title?: string) => unknown
  onProject: (file: File) => unknown
  onBeat: (title?: string) => unknown
  onWriteCode?: (title?: string) => unknown
  initialPaste?: boolean
}) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [bringing, setBringing] = useState(initialPaste)
  const [copied, setCopied] = useState<'prompt' | 'mcp' | null>(null)
  const f = useFolder()
  const name = title.trim() || undefined

  async function copyText(kind: 'prompt' | 'mcp', value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
      toast.success(kind === 'mcp' ? 'Copied https://128.computer/mcp' : 'Copied prompt. Paste it into your AI.')
    } catch {
      toast.error('Clipboard unavailable.')
    }
  }

  return <Sheet label="New song" className="newSongSheet" onClose={onClose}>
    <h2>New song</h2>
    <p>{bringing
      ? 'Paste what your AI wrote (or a strudel.cc or GitHub song link) to open and play it.'
      : 'Start from a playable 128 BPM beat, write in the editor, or make one with your AI.'}</p>
    {!bringing && <form className="newSongBlank" onSubmit={e => { e.preventDefault(); onBeat(name) }}>
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Title (optional)" aria-label="Title"/>
      <Button variant="primary" type="submit"><Icon name="wave2" size={14}/>Start with a beat</Button>
      <Button onPress={() => (onWriteCode ? onWriteCode(name) : onCreate(null, name))}>Write code</Button>
    </form>}
    {bringing
      ? <>
        <textarea autoFocus value={text} onChange={e => setText(e.target.value)} spellCheck={false} placeholder="Paste your AI’s reply or a song link here…" aria-label="AI reply or song"/>
        {text && !songLink(text) && !looksLikeSong(text) && <small className="newSongWarn">This doesn’t look like a song yet, but you can still try opening it.</small>}
        <div className="newSongFoot">
          <Button variant="quiet" onPress={() => setBringing(false)}>Back</Button>
          <span style={{flex: 1}}/>
          <Button variant="primary" isDisabled={!text.trim()} onPress={() => onCreate(text, name)}>{songLink(text) ? 'Open link' : 'Open song'}</Button>
        </div>
      </>
      : <div className="newSongWays">
        <div className="newSongWay">
          <div>
            <b>Local folder <span className="wayBadge">Best</span></b>
            <span>{f.status === 'open' ? <>Saves to <b>{f.name}</b> — edits from Claude Code, Codex or Cursor play here live.</> : f.supported ? 'Have Claude Code, Codex or Cursor on your computer? Every save plays live.' : 'Open in desktop Chrome or Edge to connect a folder.'}</span>
          </div>
          {f.supported && f.status !== 'open' && <Button small onPress={() => (f.status === 'prompt' ? reconnect() : pick()).catch(() => {})}>{f.status === 'prompt' ? `Reconnect ${f.name}` : 'Open a folder…'}</Button>}
        </div>
        {(() => {
          const prompt = firstSongPrompt(name ?? '', f.status === 'open' ? f.name : undefined)
          const urls = chatLaunchUrls(prompt)
          return <div className="newSongWay">
            <div>
              <b>Claude, ChatGPT or a file</b>
              <span>Ask <a href={urls.claude} target="_blank" rel="noopener noreferrer">Claude ↗</a> or <a href={urls.chatgpt} target="_blank" rel="noopener noreferrer">ChatGPT ↗</a> (<button type="button" className="newSongLinkBtn" onClick={() => copyText('prompt', prompt)}>{copied === 'prompt' ? 'copied' : 'copy prompt'}</button>), then bring back what your AI writes.</span>
            </div>
            <div className="newSongWayBtns">
              <Button small onPress={() => setBringing(true)}><Icon name="copy" size={13}/>Paste AI reply</Button>
              <Button small onPress={async () => { const picked = await pickSongFile(onProject); if (picked) onCreate(picked.text, name || picked.name) }}>Choose file…</Button>
            </div>
          </div>
        })()}
      </div>}
  </Sheet>
}

export function EmptySong({onAgent, folder, onCode, onStarter, onShowCode, onProject}) {
  const [text, setText] = useState('')
  const link = songLink(text)?.kind
  const bring = () => { if (text.trim()) onCode(text) }
  return <div className="emptySong">
    <div className="emptySongDrop">
      <Sticker name="drop" size={80} tilt={-8} live/>
      <h2>Start your song</h2>
      <p>{folder ? <>Edits to this file in <b>{folder.name}</b> play here live.</> : 'Start from a beat, ask your AI, or drop a song file anywhere.'}</p>
      <div className="emptySongActions">
        <Button variant="primary" onPress={onStarter}>Start with a beat</Button>
        <Button onPress={onAgent}>Ask your AI</Button>
        <Button onPress={onShowCode}>Write code</Button>
      </div>
      <form className="emptySongInput" onSubmit={e => { e.preventDefault(); bring() }}>
        <textarea rows={1} value={text} spellCheck={false} aria-label="AI reply or song link"
          placeholder="Paste your AI’s reply, or a strudel.cc or GitHub link"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (link && !e.shiftKey))) { e.preventDefault(); bring() } }}/>
        <Button variant="primary" type="submit" isDisabled={!text.trim()}>{link ? 'Open link' : 'Open song'}</Button>
      </form>
      <Button variant="quiet" onPress={async () => { const f = await pickSongFile(onProject); if (f) onCode(f.text) }}>Choose file…</Button>
    </div>
  </div>
}
