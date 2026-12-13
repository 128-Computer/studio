'use client'
// Bringing a song in: the "New song" tile on the start screen, the sheet
// behind it, and the empty state of a song with nothing in it yet.
import {useEffect, useState} from 'react'
import Icon from '../Icon'
import {productionPrompt} from '../../lib/productionPrompt'
import AgentBrief from './AgentBrief'
import {Sticker} from '../stickers/Stickers'
import {pickSongFile} from '../../lib/songDrop'
import {looksLikeSong} from '../../lib/storage/localSongs'
import {Sheet, Button} from '../ui'
import {useFolder, pick, reconnect} from '../../lib/storage/folder'
import {useNarrow} from '../../lib/useNarrow'

const chatPrompt = (brief: string) => productionPrompt(`Write a song for 128.computer in Strudel (strudel.cc). Start with comment metadata: // @title, // @genre, // @bpm, // @key, // @bars, and // @section <bar> <name> lines. Then setcpm(<bpm>/4). Put each instrument in its own labelled track separated by a blank line, with a // Name comment above it, e.g.

// Kick
kick: s("step*4").bank("room_takes")

Include // @uses room-takes in the header for that example. Use arrange() for sections.`, brief) + `\n\nReply with only the code. If you could not hear the result, say so in a // comment.`

export function NewSongTile({onClick}) {
  return <div className="songCard newSongCard">
    <Button variant="plain" className="newSongTile" onPress={onClick}>
      <span className="newSongPlus"><Icon name="plus" size={22}/></span>
      <b>New song</b>
      <span>Start empty for your agent, or bring code you have</span>
    </Button>
  </div>
}

export function NewSongSheet({onClose, onCreate, onProject}) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [bringing, setBringing] = useState(false)
  const blank = () => onCreate(null, title.trim() || undefined)
  return <Sheet label="New song" className="newSongSheet" onClose={onClose}>
    <h2>New song</h2>
    <p>Start empty and hand it to your agent. You'll get a prompt to give it, and you hear every save as it lands.</p>
    <form className="newSongBlank" onSubmit={e => { e.preventDefault(); blank() }}>
      <input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="Title (optional)" aria-label="Title"/>
      <Button variant="primary" type="submit"><Icon name="plus" size={14}/>Create empty song</Button>
    </form>
    <FolderChoice/>
    <div className="newSongOr"><span>or bring a song you have</span></div>
    {bringing
      ? <>
        <textarea autoFocus value={text} onChange={e => setText(e.target.value)} spellCheck={false} placeholder={'// Paste your song here\n// @uses room-takes\n\nkick: s("step*4").bank("room_takes")'} aria-label="Song code"/>
        {text && !looksLikeSong(text) && <small className="newSongWarn">This doesn't look like Strudel code, but you can still try it.</small>}
        <div className="newSongFoot">
          <Button variant="quiet" onPress={() => setBringing(false)}>Back</Button>
          <span style={{flex: 1}}/>
          <Button variant="primary" isDisabled={!text.trim()} onPress={() => onCreate(text, title.trim() || undefined)}>Bring it in</Button>
        </div>
      </>
      : <div className="newSongDrop">
        <span className="newSongDropText"><Icon name="download" size={16}/>Drop a <code>.js</code> file or project ZIP here</span>
        <span className="newSongDropActions">
        <Button small onPress={() => setBringing(true)}><Icon name="copy" size={13}/>Paste code</Button>
        <Button small onPress={async () => { const f = await pickSongFile(onProject); if (f) onCreate(f.text, title.trim() || f.name) }}>Choose file…</Button>
        </span>
      </div>}
  </Sheet>
}

// Where new songs go: a folder on this computer (folder mode) or this browser.
function FolderChoice() {
  const f = useFolder()
  const narrow = useNarrow()
  if (f.status === 'open') return <p className="newSongFolder"><Icon name="folder" size={15}/><span>New songs are saved to <b>{f.name}</b> as files your agent can edit.</span></p>
  if (!f.supported || narrow) return null
  return <div className="newSongFolder">
    <Icon name="folder" size={15}/>
    <span><b>Working with a coding agent?</b> Keep songs as files in a folder so it can write them directly.</span>
    <Button small onPress={() => (f.status === 'prompt' ? reconnect() : pick()).catch(() => {})}>{f.status === 'prompt' ? `Reconnect ${f.name}` : 'Open a folder…'}</Button>
  </div>
}

const folderNote = f => `

The folder ${f.path ? `is ${f.path}` : `is called "${f.name}" (ask me for its full path)`}. Read AGENTS.md and README.md there if present. Its .128/ directory is how we talk: write .128/agent.json ({"who":"<your name>","song":"<slug>","track":"<track label>","note":"<what you're doing>","status":"working"}) to show what you're doing, and read .128/studio.json after each save to see whether the song ran (error has line and column).`

const filePrompt = (file, origin) => `Write a song for 128.computer, a studio for songs written as Strudel code. The song is the file ${file}. It's open in the studio now, and every time you save it I hear the change.

First read ${origin}/llms.txt and the song format it links to, and look at one or two songs in the same folder. Then write the song into that file: comment metadata (// @title, // @genre, // @bpm, // @key, // @bars, // @section <bar> <Name>), setcpm(<bpm>/4), then one labelled track per instrument with a // Name comment above it. Build it up in steps and save after each one so I can listen along.`

export function EmptySong({slug, onDisk, folder, onCode, onStarter, onShowCode, onProject, onLesson, onTour = null}) {
  const [copied, setCopied] = useState(false)
  const [brief, setBrief] = useState('')
  const changeBrief = (value: string) => { setBrief(value); setCopied(false) }
  const [dir, setDir] = useState(null)
  useEffect(() => {
    if (onDisk && !folder) fetch('/api/songs', {method: 'HEAD'}).then(r => setDir(r.headers.get('x-songs-dir'))).catch(() => {})
  }, [onDisk, folder])
  if (onDisk) {
    const file = folder ? `${folder.path || folder.name}/${slug.replace(/^fs:/, '')}.js` : `${dir ?? 'songs'}/${slug}.js`
    const prompt = productionPrompt(filePrompt(file, location.origin) + (folder ? folderNote(folder) : ''), brief)
    return <div className="emptySong">
      <div className="emptySongDrop">
        <Sticker name="drop" size={96} tilt={-8} live/>
        <h2>Hand it to your agent</h2>
        <p>This song is <code>{folder ? `${folder.name}/${slug.replace(/^fs:/, '')}.js` : `songs/${slug}.js`}</code>. Give your agent the prompt below; each save it makes plays here as it lands.</p>
        <AgentBrief newSong value={brief} onChange={changeBrief}/>
        <div className="emptySongActions">
          <Button variant="primary" onPress={() => navigator.clipboard.writeText(prompt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })}><Icon name="code" size={14}/>{copied ? 'Copied' : 'Copy prompt'}</Button>
          <Button onPress={onStarter}>Start with a beat</Button>
          <Button variant="quiet" onPress={onShowCode}>Write it myself</Button>
        </div>
        {onTour && <p className="emptySongTour"><button type="button" onClick={onLesson}>Try a guided song</button> or <button type="button" onClick={onTour}>Take the tour</button></p>}
      </div>
      <div className="emptySongAgent">
        <div><b>The prompt</b><span>Works with Claude Code, Codex or any agent that can edit files.</span></div>
        <pre>{prompt}</pre>
      </div>
    </div>
  }
  const prompt = chatPrompt(brief)
  async function paste() {
    try { const t = await navigator.clipboard.readText(); if (t.trim()) onCode(t) } catch {}
  }
  return <div className="emptySong">
    <div className="emptySongDrop">
      <Sticker name="drop" size={96} tilt={-8} live/>
      <h2>Bring your song</h2>
      <p>Drop a <code>.js</code> file or project ZIP anywhere, paste code with <kbd>⌘V</kbd>, or start from a beat.</p>
      <div className="emptySongActions">
        <Button variant="primary" onPress={paste}><Icon name="code" size={14}/>Paste code</Button>
        <Button onPress={async () => { const f = await pickSongFile(onProject); if (f) onCode(f.text) }}>Choose file…</Button>
        <Button onPress={onStarter}>Start with a beat</Button>
        <Button variant="quiet" onPress={onShowCode}>Write it myself</Button>
      </div>
      {onTour && <p className="emptySongTour"><button type="button" onClick={onLesson}>Try a guided song</button> or <button type="button" onClick={onTour}>Take the tour</button></p>}
    </div>
    <div className="emptySongAgent">
      <div><b>Writing with an agent?</b><span>Give it this, then paste what it writes back. Or point it at <a href="/llms.txt" target="_blank">/llms.txt</a>, and see <a href="/guide#agents">the guide for agents</a>.</span></div>
      <AgentBrief newSong value={brief} onChange={changeBrief}/>
      <pre>{prompt}</pre>
      <Button onPress={() => navigator.clipboard.writeText(prompt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })}>{copied ? 'Copied' : 'Copy prompt'}</Button>
    </div>
  </div>
}
