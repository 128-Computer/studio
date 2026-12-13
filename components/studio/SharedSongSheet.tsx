'use client'
// The step between opening someone else's song and it running. Clean songs get
// one question and one button. Only when the checks find something does it say
// what, and offer to close an open folder first.
import {useState} from 'react'
import {Sheet, Button} from '../ui'
import Icon from '../Icon'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function SharedSongSheet({shared, folder, onCancel, onBring}) {
  const {title, summary, warnings, code, from, community} = shared
  const [showCode, setShowCode] = useState(false)
  const notes = warnings.filter(w => /labelled tracks/.test(w))
  const flagged = warnings.filter(w => !notes.includes(w))
  const risky = flagged.length > 0
  const source = community ? 'From the community, reviewed before it was listed.' : from ? `From GitHub: ${from}.` : 'Someone shared this with you.'
  const facts = summary ? [summary.tracks ? plural(summary.tracks, 'track') : '', summary.bpm ? summary.bpm + ' BPM' : ''].filter(Boolean).join(' · ') : ''
  return <Sheet label="Open shared song" className="sharedSheet" onClose={onCancel} dismissable={false}>
    <h2>Open “{title}”?</h2>
    <p className="sharedLead">{source}{facts ? ` ${facts}.` : ''}</p>
    {risky
      ? <div className="sharedWarnings">
        <p><Icon name="info" size={14}/><b>This song does more than make sound.</b></p>
        <ul>{flagged.map(w => <li key={w}>{w}</li>)}</ul>
        {folder && <p className="sharedFolderNote">Your folder “{folder}” is open, and this code could reach it.</p>}
      </div>
      : <p className="sharedOk">The checks found nothing beyond sound. Songs are code, so open them only from people you trust.</p>}
    {notes.map(n => <p key={n} className="sharedOk">{n}</p>)}
    <button type="button" className="sharedCodeToggle" aria-expanded={showCode} onClick={() => setShowCode(v => !v)}>
      <Icon name="right" size={11}/>{showCode ? 'Hide the code' : 'Show the code'}
    </button>
    {showCode && <pre className="sharedCode" tabIndex={0} aria-label="The shared code">{code}</pre>}
    <footer className="newSongFoot">
      <span style={{flex: 1}}/>
      <Button onPress={onCancel}>Cancel</Button>
      {risky && folder
        ? <>
          <Button onPress={() => onBring({disconnect: false})}>Open anyway</Button>
          <Button variant="primary" onPress={() => onBring({disconnect: true})} autoFocus>Close folder and open</Button>
        </>
        : <Button variant="primary" onPress={() => onBring()} autoFocus>{risky ? 'Open anyway' : 'Open'}</Button>}
    </footer>
  </Sheet>
}
