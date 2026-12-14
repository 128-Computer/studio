'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// The step between opening someone else's song and it running. Songs are code,
// so any open folder can be closed first and opening requires explicit confirmation.
import {useState} from 'react'
import {Sheet, Button} from '../ui'
import Icon from '../Icon'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function SharedSongSheet({shared, folder, onCancel, onBring}) {
  const {title, summary, warnings, code, from, community, pasted} = shared
  const [showCode, setShowCode] = useState(false)
  const [trusted, setTrusted] = useState(!!community && !folder)
  const notes = warnings.filter(w => /labelled tracks/.test(w))
  const flagged = warnings.filter(w => !notes.includes(w))
  const risky = flagged.length > 0
  const source = community ? 'From the community, reviewed before it was listed.'
    : from ? `From GitHub: ${from}.`
    : pasted ? 'Pasted or dropped into the studio.'
    : 'Someone shared this with you.'
  const facts = summary ? [summary.tracks ? plural(summary.tracks, 'track') : '', summary.bpm ? summary.bpm + ' BPM' : ''].filter(Boolean).join(' · ') : ''
  const needsCheck = !community || risky || !!folder
  const ok = !needsCheck || trusted
  return <Sheet label="Open shared song" className="sharedSheet" onClose={onCancel} dismissable={false}>
    <h2>Open “{title}”?</h2>
    <p className="sharedLead">{source}{facts ? ` ${facts}.` : ''}</p>
    {risky
      ? <div className="sharedWarnings">
        <p><Icon name="info" size={14}/><b>This song does more than make sound.</b></p>
        <ul>{flagged.map(w => <li key={w}>{w}</li>)}</ul>
        {folder && <p className="sharedFolderNote">Your folder “{folder}” is open, and this code could reach it.</p>}
      </div>
      : <>
        <p className="sharedOk">The checks found nothing obvious beyond sound. Songs are JavaScript code, so open them only from people you trust.</p>
        {folder && <p className="sharedFolderNote">Your folder “{folder}” is open. Close it first unless you want this song created inside it.</p>}
      </>}
    {notes.map(n => <p key={n} className="sharedOk">{n}</p>)}
    <button type="button" className="sharedCodeToggle" aria-expanded={showCode} onClick={() => setShowCode(v => !v)}>
      <Icon name="right" size={11}/>{showCode ? 'Hide the code' : 'Show the code'}
    </button>
    {showCode && <pre className="sharedCode" tabIndex={0} aria-label="The shared code">{code}</pre>}
    {needsCheck && <label className="sharedTrust" style={{display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13, cursor: 'pointer'}}>
      <input type="checkbox" checked={trusted} onChange={e => setTrusted(e.target.checked)}/>
      <span>I trust this code to run in 128 Computer</span>
    </label>}
    <footer className="newSongFoot">
      <span style={{flex: 1}}/>
      <Button onPress={onCancel} autoFocus>Cancel</Button>
      {folder
        ? <>
          <Button isDisabled={!ok} onPress={() => onBring({disconnect: false})}>{risky ? 'Open anyway' : 'Open in folder'}</Button>
          <Button variant="primary" isDisabled={!ok} onPress={() => onBring({disconnect: true})}>Close folder and open</Button>
        </>
        : <Button variant="primary" isDisabled={!ok} onPress={() => onBring()}>{risky ? 'Open anyway' : 'Open'}</Button>}
    </footer>
  </Sheet>
}
