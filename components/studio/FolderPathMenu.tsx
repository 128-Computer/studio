'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useRef, useState} from 'react'
import {toast} from 'sonner'
import * as folder from '../../lib/storage/folder'
import {Button, Sheet, contextMenu} from '../ui'

type Editor = {name: string, value: string, copy: boolean, manual?: boolean}

// Finder copies plain paths. Windows Explorer may wrap them in quotes.
function prepare(value: string) {
  return value.trim().replace(/^"(.+)"$/, '$1')
}

function fullPath(value: string) {
  return /^(?:~?\/|[a-z]:[\\/]|\\\\).+/i.test(value) && !/[\r\n\0]/.test(value)
}

export function useFolderPathMenu() {
  const [editor, setEditor] = useState<Editor | null>(null)

  async function copyPath(name: string, path: string) {
    try {
      await navigator.clipboard.writeText(path)
      toast.success('Copied folder path')
      setEditor(null)
    } catch {
      setEditor({name, value: path, copy: true, manual: true})
    }
  }

  async function show(name: string, copy: boolean) {
    const dir = folder.getState()
    const value = name === dir.name ? dir.path : await folder.rememberedPath(name)
    if (value == null) return toast.error('This folder is no longer connected.')
    const path = prepare(value)
    if (copy && fullPath(path)) return copyPath(name, path)
    setEditor({name, value: path, copy})
  }

  const folderMenu = (name: string) => contextMenu(() => [
    {label: 'Copy path', onAction: () => show(name, true)},
    {label: 'Edit path…', onAction: () => show(name, false)},
  ], {label: name})

  return {folderMenu, folderPathSheet: editor && <PathSheet key={editor.name + String(editor.manual)}
    editor={editor} close={() => setEditor(null)} copyPath={copyPath}/>}
}

function PathSheet({editor, close, copyPath}: {
  editor: Editor, close: () => void, copyPath: (name: string, path: string) => Promise<void>
}) {
  const {name, copy, manual} = editor
  const [input, setInput] = useState(editor.value)
  const [error, setError] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const path = prepare(input)
  async function save() {
    if (!fullPath(path)) {
      setError('Paste the full folder path, including the folder name.')
      field.current?.focus()
      return
    }
    try {
      await folder.saveFolderPath(name, path)
      if (copy) await copyPath(name, path)
      else close()
    } catch {
      setError('Couldn’t save this path. Check that the folder is still connected.')
    }
  }
  return <Sheet label="Folder path" className="folderPathSheet" onClose={close}>
    <h2>Path to {name}</h2>
    <p id="folderPathHint">{manual ? 'Clipboard access is blocked. Copy the selected path manually.'
      : <>The browser hides the full path. In Finder, select the folder and press <kbd>⌥⌘C</kbd> to copy it. Paste it here once for this browser.</>}</p>
    <form className="connectPath" onSubmit={e => { e.preventDefault(); void save() }}>
      <input ref={field} aria-label="Folder path" aria-describedby="folderPathHint" autoFocus spellCheck={false}
        autoComplete="off" readOnly={manual} value={input} placeholder={'~/Music/' + name}
        onFocus={e => e.target.select()} onChange={e => { setInput(e.target.value); setError('') }}/>
      {error && <p role="alert">{error}</p>}
      <footer>
        <Button onPress={close}>{manual ? 'Done' : 'Cancel'}</Button>
        {!manual && <Button variant="primary" type="submit" isDisabled={!path}>{copy ? 'Save and copy' : 'Save'}</Button>}
      </footer>
    </form>
  </Sheet>
}
