'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, type ReactNode} from 'react'
import * as engine from '../../lib/audio/engine'
import {onFrame} from '../../lib/audio/frame'
import {formatBar, formatTime} from '../../lib/song/parse'
import LiveCover from '../brand/LiveCover'
import Icon from '../Icon'
import {Button, IconButton} from '../ui'
import styles from './McpCards.module.css'

type Props = {
  meta: any
  title?: string
  subtitle?: string
  eng: ReturnType<typeof engine.getState>
  dirty: boolean
  edited: boolean
  onRun: () => void
  onRevert: () => void
  onOpen: () => void
  extra?: ReactNode
}

export default function McpHeader({meta, title, subtitle, eng, dirty, edited, onRun, onRevert, onOpen, extra}: Props) {
  const clockRef = useRef<HTMLSpanElement>(null)
  const bars = Math.max(1, meta.bars || 4)
  const bpm = meta.bpm || 120

  useEffect(() => {
    const draw = () => {
      const pos = engine.position() % bars
      if (clockRef.current) {
        clockRef.current.textContent = `${formatBar(pos)} · ${formatTime(pos * 240 / bpm)}`
      }
    }
    draw()
    if (eng.playing) return onFrame(draw)
    return engine.subscribe(() => draw())
  }, [eng.playing, bars, bpm])

  const defaultSubtitle = [meta.genre, `${bpm} BPM`, meta.key, `${bars} ${bars === 1 ? 'bar' : 'bars'}`].filter(Boolean).join(' · ')

  return (
    <header className={styles.header}>
      <div className={styles.coverBox}>
        <LiveCover song={meta} playing={eng.playing}/>
      </div>
      <div className={styles.titleBox}>
        <div className={styles.titleLine}>
          <strong>{title || meta.title || 'Untitled'}</strong>
          {edited && <span className={styles.editedDot} title="Edited"/>}
        </div>
        <span className={styles.subtitleLine}>{subtitle || defaultSubtitle}</span>
      </div>

      <div className="glass" role="group" aria-label="Transport">
        <IconButton
          className="play"
          label={eng.playing ? 'Pause' : 'Play'}
          tooltip="Play or pause"
          isDisabled={eng.loading}
          onPress={() => engine.toggle()}
        >
          <Icon name={eng.playing ? 'pause' : 'play'} size={17}/>
        </IconButton>
        {eng.playing && (
          <IconButton label="Stop" tooltip="Stop" onPress={() => engine.stop()}>
            <Icon name="stop" size={16}/>
          </IconButton>
        )}
      </div>

      <span ref={clockRef} className={styles.clock}>001.1 · 0:00</span>

      {extra}

      <div className={styles.actions}>
        {dirty && (
          <Button variant="primary" onPress={onRun} tooltip="Evaluate edits (⌘↵)">
            <Icon name="run" size={14}/><span>Update</span>
          </Button>
        )}
        {!dirty && edited && (
          <Button variant="quiet" onPress={onRevert} tooltip="Reset edits">
            <span>Reset</span>
          </Button>
        )}
        <Button className={styles.openBtn} aria-label="Open in 128.computer" onPress={onOpen} tooltip="Open in 128.computer">
          <span>Open ↗</span>
        </Button>
      </div>
    </header>
  )
}
