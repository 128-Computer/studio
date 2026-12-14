'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {Sheet, IconButton} from '../ui'
import Icon from '../Icon'
import styles from './Demo.module.css'

// A same-origin frame gives the loop its own transport, mixer and undo stack.
// Only the explicit Keep action hands the score back to the open studio.
export type DemoFrame = HTMLIFrameElement & {finishDemo?: (code?: string) => void}

export default function DemoSheet({id, add, onClose, onKeep}) {
  const title = id === 'lesson' ? 'Guided song' : 'Plugin demo'
  return <Sheet label={title} className={styles.sheet} onClose={onClose}>
    <div className={styles.header}>
      <h2>{title}</h2>
      <IconButton label="Close demo" onPress={onClose}><Icon name="close" size={15}/></IconButton>
    </div>
    <iframe aria-label={title} className={styles.frame} src={'/render#demo=' + id}
      data-add={add || undefined}
      ref={(frame: DemoFrame) => { if (frame) frame.finishDemo = code => code ? onKeep(code) : onClose() }}/>
  </Sheet>
}
