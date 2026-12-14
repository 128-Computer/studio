'use client'
// Bringing a song in: the "New song" tile on the start screen, the sheet
// behind it, and the empty state of a song with nothing in it yet.
import {useState} from 'react'
import Icon from '../Icon'
import SongBrief from './SongBrief'
import {Sticker} from '../stickers/Stickers'
import {pickSongFile} from '../../lib/songDrop'
import {looksLikeSong} from '../../lib/storage/localSongs'
import {songLink} from '../../lib/songImport'
import {Sheet, Button} from '../ui'
import {useFolder, pick, reconnect} from '../../lib/storage/folder'

export function NewSongTile({onClick}) {
  return <div className="songCard newSongCard">
    <Button variant="plain" className="newSongTile" onPress={onClick}>
      <span className="newSongPlus"><Icon name="plus" size={22}/></span>
      <b>New song</b>
      <span>Start with AI or bring your own code</span>
    </Button>
  </div>
}

export function NewSongSheet({onClose, onCreate, onProject, onBeat}) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [bringing, setBringing] = useState(false)
  const folder = useFolder()
  const name = title.trim() || undefined
  return <Sheet label="New song" className="newSongSheet" onClose={onClose}>
    <h2>New song</h2>
    {!bringing && <p>Start with kick, hats and bass at 128 BPM, or write your own Strudel.</p>}
    {!bringing && <form className="newSongBlank" onSubmit={e => { e.preventDefault(); onBeat(name) }}>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Title (optional)" aria-label="Title"/>
        <Button variant="primary" type="submit"><Icon name="wave2" size={14}/>Start with a beat</Button>
        <Button onPress={() => onCreate(null, name)}>Create empty song</Button>
    </form>}
    {bringing
      ? <>
        <textarea autoFocus value={text} onChange={e => setText(e.target.value)} spellCheck={false} placeholder={'// Paste Strudel code, a strudel.cc link or a GitHub URL\n// @uses room-takes\n\nkick: s("step*4").bank("room_takes")'} aria-label="Song code"/>
        {text && !songLink(text) && !looksLikeSong(text) && <small className="newSongWarn">This doesn’t look like song code, but you can still try it.</small>}
        <div className="newSongFoot">
          <Button variant="quiet" onPress={() => setBringing(false)}>Back</Button>
          <span style={{flex: 1}}/>
          <Button variant="primary" isDisabled={!text.trim()} onPress={() => onCreate(text, title.trim() || undefined)}>{songLink(text) ? 'Open' : 'Bring it in'}</Button>
        </div>
      </>
      : <div className="newSongImports">
          <Button onPress={() => setBringing(true)}><Icon name="copy" size={14}/>Paste code</Button>
          <Button onPress={async () => { const f = await pickSongFile(onProject); if (f) onCreate(f.text, name || f.name) }}>Choose file…</Button>
          <span>or drop a .js or ZIP file</span>
        </div>}
    <FolderChoice/>
    {!bringing && <details className="newSongAI">
      <summary>Start with your own AI</summary>
      <SongBrief folder={folder.status === 'open' ? folder.name : undefined}/>
    </details>}
  </Sheet>
}

// Where new songs go: a folder on this computer (folder mode) or this browser.
function FolderChoice() {
  const f = useFolder()
  if (f.status === 'open') return <p className="newSongFolder"><Icon name="folder" size={15}/><span>New songs are saved to <b>{f.name}</b> as files you and your AI can edit.</span></p>
  if (!f.supported) return <p>New songs stay in this browser.</p>
  return <div className="newSongFolder">
    <Icon name="folder" size={15}/>
    <span>Saved in this browser unless you choose a folder.</span>
    <Button small onPress={() => (f.status === 'prompt' ? reconnect() : pick()).catch(() => {})}>{f.status === 'prompt' ? `Reconnect ${f.name}` : 'Open a folder…'}</Button>
  </div>
}

export function EmptySong({onAgent, folder, onCode, onStarter, onShowCode, onProject}) {
  const [text, setText] = useState('')
  const link = songLink(text)?.kind
  const bring = () => { if (text.trim()) onCode(text) }
  return <div className="emptySong">
    <div className="emptySongDrop">
      <Sticker name="drop" size={80} tilt={-8} live/>
      <h2>Start your song</h2>
      <p>{folder ? <>Edits to this file in <b>{folder.name}</b> reload here.</> : 'Build on a beat, use your own AI or write Strudel.'}</p>
      <div className="emptySongActions">
        <Button variant="primary" onPress={onStarter}>Start with a beat</Button>
        <Button onPress={onAgent}>Ask your AI</Button>
        <Button onPress={onShowCode}>Write it myself</Button>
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
