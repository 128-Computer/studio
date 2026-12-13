'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useState} from 'react'
import {toast} from 'sonner'
import {cancelPick, connectPicked} from '../../lib/storage/folder'
import guideText from '../../public/AGENTS.md'
import {Button, Sheet} from '../ui'

export default function FolderConnection({handle, hasGuide}: {
  handle: FileSystemDirectoryHandle, hasGuide: boolean | null
}) {
  const [addGuide, setAddGuide] = useState(false)
  const connect = () => connectPicked(handle, addGuide).catch(error =>
    toast.error('Couldn’t connect the folder', {description: String(error?.message ?? error)}))

  return <Sheet label="Connect folder" className="folderConnection" onClose={cancelPick}>
    <h2>Connect {handle.name}?</h2>
    <p>128 Computer will watch this folder for song changes and save history in <code>.128/</code>.</p>
    <label>
      <input type="checkbox" checked={addGuide} disabled={hasGuide !== false}
        aria-describedby="guideHint" onChange={e => setAddGuide(e.target.checked)}/>
      Create AGENTS.md
    </label>
    <p id="guideHint">{hasGuide === true ? 'This folder already has an AGENTS.md file. 128 Computer will leave it untouched.'
      : hasGuide === null ? '128 Computer couldn’t check for AGENTS.md and will skip this step.'
      : 'Give coding agents the song format, 128 Computer commands and a link to optional skills.'}</p>
    {hasGuide === false && <details>
      <summary>Preview instructions</summary>
      <pre tabIndex={0}>{guideText}</pre>
    </details>}
    <footer>
      <Button onPress={cancelPick}>Cancel</Button>
      <Button variant="primary" onPress={connect}>Connect folder</Button>
    </footer>
  </Sheet>
}
