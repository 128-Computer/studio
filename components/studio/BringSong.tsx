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
import {songLink} from '../../lib/songImport'
import {Sheet, Button} from '../ui'
import {useFolder, pick, reconnect} from '../../lib/storage/folder'

const chatPrompt = (brief: string) => productionPrompt(`Write a song for 128.computer in Strudel (strudel.cc). Start with comment metadata: // @title, // @genre, // @bpm, // @key, // @bars, and // @section <bar> <name> lines. Then setcpm(<bpm>/4). Put each instrument in its own labelled track separated by a blank line, with a // Name comment above it, e.g.

// Kick
kick: s("step*4").bank("room_takes")

Include // @uses room-takes in the header for that example. Use arrange() for sections.`, brief) + `\n\nReply with only the code. If you could not hear the result, say so in a // comment.`

export function NewSongTile({onClick}) {
  return <div className="songCard newSongCard">
    <Button variant="plain" className="newSongTile" onPress={onClick}>
      <span className="newSongPlus"><Icon name="plus" size={22}/></span>
      <b>New song</b>
      <span>Start with AI or bring your own code</span>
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
    <FolderChoice/>
    <form className="newSongBlank" onSubmit={e => { e.preventDefault(); blank() }}>
      <input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="Title (optional)" aria-label="Title"/>
      <Button variant="primary" type="submit"><Icon name="plus" size={14}/>Create empty song</Button>
    </form>
    <div className="newSongOr"><span>or bring a song you have</span></div>
    {bringing
      ? <>
        <textarea autoFocus value={text} onChange={e => setText(e.target.value)} spellCheck={false} placeholder={'// Paste your song here\n// @uses room-takes\n\nkick: s("step*4").bank("room_takes")'} aria-label="Song code"/>
        {text && !looksLikeSong(text) && <small className="newSongWarn">This doesn’t look like song code, but you can still try it.</small>}
        <div className="newSongFoot">
          <Button variant="quiet" onPress={() => setBringing(false)}>Back</Button>
          <span style={{flex: 1}}/>
          <Button variant="primary" isDisabled={!text.trim()} onPress={() => onCreate(text, title.trim() || undefined)}>Bring it in</Button>
        </div>
      </>
      : <div className="newSongDrop">
        <span className="newSongDropText"><Icon name="download" size={16}/><span>Drop a <code>.js</code> file or project ZIP here</span></span>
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
  if (f.status === 'open') return <p className="newSongFolder"><Icon name="folder" size={15}/><span>New songs are saved to <b>{f.name}</b> as files you and your AI can edit.</span></p>
  if (!f.supported) return <p>For live edits, <a href="/guide/agent#remote-mcp" target="_blank" rel="noopener">connect your chat</a> or use a folder in desktop Chrome or Edge.</p>
  return <div className="newSongFolder">
    <Icon name="folder" size={15}/>
    <span><b>Making music with AI?</b> Open a music folder first. Your AI can edit the song there and you’ll hear each save.</span>
    <Button small onPress={() => (f.status === 'prompt' ? reconnect() : pick()).catch(() => {})}>{f.status === 'prompt' ? `Reconnect ${f.name}` : 'Open a folder…'}</Button>
  </div>
}

const folderNote = f => `

The folder ${f.path ? `is ${f.path}` : `is called "${f.name}" (ask me for its full path)`}. Read AGENTS.md and README.md there if present. Its .128/ directory is how we talk: write .128/agent.json ({"who":"<your name>","song":"<slug>","track":"<track label>","note":"<what you're doing>","status":"working"}) to show what you're doing, and read .128/studio.json after each save to see whether the song ran (error has line and column).`

const filePrompt = (file, origin) => `Write a song for 128 Computer, where songs are written as Strudel code. The song is the file ${file}. It's open in 128 Computer now, and every time you save it I hear the change.

Keep this file as the project. Refer to ${origin}/llms-full.txt for song syntax as needed. Then write the song into that file: comment metadata (// @title, // @genre, // @bpm, // @key, // @bars, // @section <bar> <Name>), setcpm(<bpm>/4), then one labelled track per instrument with a // Name comment above it. Build it up in steps and save after each one so I can listen along.`

export function EmptySong({slug, onDisk, folder, onCode, onStarter, onShowCode, onProject, onLesson, onTour = null}) {
  const [copied, setCopied] = useState(false)
  const [brief, setBrief] = useState('')
  const [text, setText] = useState('')
  const [agent, setAgent] = useState(false)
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
        <h2>Write a song with AI</h2>
        <p>Your song is one code file. Open <b>{folder?.name ?? 'this checkout'}</b> in Codex or Claude Code. Ask it to edit <code>{folder ? file.slice(file.lastIndexOf('/') + 1) : `songs/${slug}.js`}</code>. 128 Computer reloads each save.</p>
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
  const link = songLink(text)?.kind
  const bring = () => { if (text.trim()) onCode(text) }
  const copy = () => navigator.clipboard.writeText(prompt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })
  return <div className="emptySong">
    <div className="emptySongDrop">
      <Sticker name="drop" size={96} tilt={-8} live/>
      <h2>Bring your song</h2>
      <p>Paste code or a link, drop a file, or start from a beat.</p>
      <form className="emptySongInput" onSubmit={e => { e.preventDefault(); bring() }}>
        <textarea rows={1} value={text} spellCheck={false} aria-label="Song code or link"
          placeholder="Paste code, or a strudel.cc, GitHub or gist link"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (link && !e.shiftKey))) { e.preventDefault(); bring() } }}/>
        <Button variant="primary" type="submit" isDisabled={!text.trim()}>{link ? 'Open' : 'Bring it in'}</Button>
      </form>
      <div className="emptySongMore">
        <button type="button" onClick={async () => { const f = await pickSongFile(onProject); if (f) onCode(f.text) }}>Choose file…</button>
        <span aria-hidden>·</span>
        <button type="button" onClick={onStarter}>Start with a beat</button>
        <span aria-hidden>·</span>
        <button type="button" onClick={onShowCode}>Write it myself</button>
      </div>
      {onTour && <p className="emptySongTour"><button type="button" onClick={onLesson}>Try a guided song</button> or <button type="button" onClick={onTour}>Take the tour</button></p>}
    </div>
    <div className={'emptySongAgent' + (agent ? ' open' : '')}>
      <button type="button" className="emptySongAgentToggle" aria-expanded={agent} onClick={() => setAgent(v => !v)}>
        <b>Writing with AI? <Icon name="chevronDown" size={11}/></b>
        <span>Copy a prompt into your chat, then paste the code it writes above.</span>
      </button>
      <Button className="emptySongCopy" onPress={copy}>{copied ? 'Copied' : 'Copy prompt'}</Button>
      {agent && <>
        <AgentBrief newSong value={brief} onChange={changeBrief}/>
        <pre>{prompt}</pre>
        <small className="emptySongRefs">For live edits, <a href="/guide/agent" target="_blank" rel="noopener">set up your agent</a> and give it <a href="/SKILL.md" target="_blank" rel="noopener">SKILL.md</a>.</small>
      </>}
    </div>
  </div>
}
