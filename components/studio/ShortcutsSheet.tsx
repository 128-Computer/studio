'use client'
import {useEffect} from 'react'
import {Sheet, Button} from '../ui'

import {SHORTCUTS} from './shortcutList'

export default function ShortcutsSheet({onClose}) {
  // Escape, a click outside and Done close it (components/ui/Sheet); ? toggles it.
  useEffect(() => {
    const k = e => { if (e.key === '?' || (e.key === '/' && e.shiftKey)) { e.preventDefault(); e.stopPropagation(); onClose() } }
    addEventListener('keydown', k, true)
    return () => removeEventListener('keydown', k, true)
  }, [onClose])
  return <Sheet label="Keyboard shortcuts" className="shortcuts" onClose={onClose}>
    <h2>Keyboard shortcuts</h2>
    <div className="shortcutGroups">
      {SHORTCUTS.map(([group, keys]) => <section key={group}>
        <h3>{group}</h3>
        <dl>{keys.map(([k, v]) => <div key={k}><dd>{v}</dd><dt>{k.split(' ').map(x => <kbd key={x}>{x}</kbd>)}</dt></div>)}</dl>
      </section>)}
    </div>
    <footer><Button variant="primary" onPress={onClose}>Done</Button></footer>
  </Sheet>
}
