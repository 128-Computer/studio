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
import {firstSongPrompt} from '../../lib/productionPrompt'
import {Sheet, Button} from '../ui'
import {useFolder, pick, reconnect} from '../../lib/storage/folder'

export function NewSongTile({onClick}) {
  return <div className="songCard newSongCard">
    <Button variant="plain" className="newSongTile" onPress={onClick}>
      <span className="newSongPlus"><Icon name="plus" size={22}/></span>
      <b>New song</b>
      <span>Beat, local folder, or drop a .js file</span>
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
    {!bringing && <p>Start with a playable 128 BPM beat, write Strudel directly, or connect your AI.</p>}
    {!bringing && <form className="newSongBlank" onSubmit={e => { e.preventDefault(); onBeat(name) }}>
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Title (optional)" aria-label="Title"/>
      <Button variant="primary" type="submit"><Icon name="wave2" size={14}/>Start with a beat</Button>
      <Button onPress={() => (onWriteCode ? onWriteCode(name) : onCreate(null, name))}>Write Strudel</Button>
    </form>}
    {bringing
      ? <>
        <textarea autoFocus value={text} onChange={e => setText(e.target.value)} spellCheck={false} placeholder={'// Paste Strudel code, a strudel.cc link or a GitHub URL\n// @uses room-takes\n\nkick: s("step*4").bank("room_takes")'} aria-label="Song code"/>
        {text && !songLink(text) && !looksLikeSong(text) && <small className="newSongWarn">This doesn’t look like song code, but you can still try it.</small>}
        <div className="newSongFoot">
          <Button variant="quiet" onPress={() => setBringing(false)}>Back</Button>
          <span style={{flex: 1}}/>
          <Button variant="primary" isDisabled={!text.trim()} onPress={() => onCreate(text, name)}>{songLink(text) ? 'Open' : 'Bring it in'}</Button>
        </div>
      </>
      : <div className="newSongWays">
        <div className="newSongWay">
          <div>
            <b>Local folder <span className="wayBadge">Best</span></b>
            <span>{f.status === 'open' ? <>Saves to <b>{f.name}</b> — edits from Claude Code or Codex reload live.</> : f.supported ? 'Best with an app or terminal (Claude Code, Codex, Cursor) — saves reload live.' : 'Open in desktop Chrome or Edge to connect a folder.'}</span>
          </div>
          {f.supported && f.status !== 'open' && <Button small onPress={() => (f.status === 'prompt' ? reconnect() : pick()).catch(() => {})}>{f.status === 'prompt' ? `Reconnect ${f.name}` : 'Open a folder…'}</Button>}
        </div>
        <div className="newSongWay">
          <div>
            <b>Web chat · Paste (⌘V) or drop a .js file</b>
            <span>On Claude or ChatGPT web? Copy its code block and press ⌘V anywhere, or drop a .js file.</span>
          </div>
          <div className="newSongWayBtns">
            <Button small onPress={() => setBringing(true)}><Icon name="copy" size={13}/>Paste code</Button>
            <Button small onPress={async () => { const picked = await pickSongFile(onProject); if (picked) onCreate(picked.text, name || picked.name) }}>Choose file…</Button>
          </div>
        </div>
        <div className="newSongWay">
          <div>
            <b>Web chat · Prompt or live MCP</b>
            <span>Copy a starter prompt, or add 128.computer/mcp in Claude or ChatGPT settings.</span>
          </div>
          <div className="newSongWayBtns">
            <Button small onPress={() => copyText('prompt', firstSongPrompt(name ?? '', f.status === 'open' ? f.name : undefined))}>{copied === 'prompt' ? 'Copied' : 'Copy prompt'}</Button>
            <Button small onPress={() => copyText('mcp', 'https://128.computer/mcp')}>{copied === 'mcp' ? 'Copied URL' : 'Copy MCP URL'}</Button>
          </div>
        </div>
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
      <p>{folder ? <>Edits to this file in <b>{folder.name}</b> reload here.</> : 'Start from a beat, connect your AI or drop a .js file anywhere.'}</p>
      <div className="emptySongActions">
        <Button variant="primary" onPress={onStarter}>Start with a beat</Button>
        <Button onPress={onAgent}>Ask your AI</Button>
        <Button onPress={onShowCode}>Write Strudel</Button>
      </div>
      <form className="emptySongInput" onSubmit={e => { e.preventDefault(); bring() }}>
        <textarea rows={1} value={text} spellCheck={false} aria-label="Song code or link"
          placeholder="Paste code, or a strudel.cc, GitHub or gist link"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (link && !e.shiftKey))) { e.preventDefault(); bring() } }}/>
        <Button variant="primary" type="submit" isDisabled={!text.trim()}>{link ? 'Open' : 'Bring it in'}</Button>
      </form>
      <Button variant="quiet" onPress={async () => { const f = await pickSongFile(onProject); if (f) onCode(f.text) }}>Choose file…</Button>
    </div>
  </div>
}
