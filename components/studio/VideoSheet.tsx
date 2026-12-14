'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import type {Song} from '../../lib/contracts'
import Cover from '../brand/Cover'
import {Sheet, Button, SegmentedControl} from '../ui'
import {downloadBlob} from '../../lib/exportSong'
import {position} from '../../lib/audio/engine'
import {ClipRange, clock} from './ClipRange'
import {barRange, initialClip, validClip} from '../../lib/video/range'
import {SCENES} from '../../lib/stage/show'
import {artwork, createFilm, sizes, type Shape} from '../../lib/video/art'
import {decodeMix} from '../../lib/video/audio'
import {encode, formatFor, type Format} from '../../lib/video/encode'
import styles from './VideoSheet.module.css'

const modes = [{id: 'full', label: 'Full song'}, {id: 'clip', label: 'Clip'}]
const shapes = [{id: 'square', label: 'Square'}, {id: 'portrait', label: 'Vertical'}, {id: 'landscape', label: 'Wide'}]
const scenes = SCENES.filter(s => !['messages', 'grid', 'flood'].includes(s.id))

export default function VideoSheet({song, code, loop, onClose}: {song: Song, code: string, loop: number[] | null, onClose: () => void}) {
  const [shape, setShape] = useState<Shape>('square')
  const [scene, setScene] = useState('cover')
  const [mode, setMode] = useState('clip')
  const [origin] = useState(() => position())
  const [selection, setSelection] = useState(() => initialClip(song.bars, loop, origin))
  const [mix, setMix] = useState<{name: string, buffer: AudioBuffer} | null>(null)
  const [proof, setProof] = useState<{art: HTMLImageElement | null} | null>(null)
  const [format, setFormat] = useState<Format | null>(null)
  const [job, setJob] = useState<{status: string, fraction: number} | null>(null)
  const [formatError, setFormatError] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{blob: Blob, url: string, name: string} | null>(null)
  const sleeve = useRef<HTMLDivElement>(null), preview = useRef<HTMLCanvasElement>(null)
  const picker = useRef<HTMLInputElement>(null), abort = useRef<AbortController | null>(null)
  const [width, height] = sizes[shape]
  const per = 240 / song.bpm
  const duration = Math.min(song.bars * per, mix?.buffer.duration ?? Infinity)
  const barCount = Math.min(song.bars, Math.ceil(duration / per))
  const limit = selection.unit === 'bars' ? barCount : Math.max(1, Math.round(duration * 10)) / 10
  const full = mode === 'full'
  const valid = full || validClip(selection, limit)
  const previewBar = useRef(0)
  const range = full || !valid ? {from: 0, to: barCount} : barRange(selection, song.bpm)
  previewBar.current = range.from
  const seconds = Math.min(duration, range.to * per) - range.from * per
  const film = useRef<ReturnType<typeof createFilm> | null>(null)
  const busy = !!job
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url) }, [result])
  useEffect(() => {
    let active = true
    setFormat(null)
    setFormatError('')
    formatFor(shape).then(f => { if (active) setFormat(f) }, e => { if (active) setFormatError(e.message) })
    return () => { active = false }
  }, [shape])
  useEffect(() => {
    let active = true
    setProof(null)
    setError('')
    artwork(scene === 'cover' ? sleeve.current.querySelector('svg') : null).then(art => {
      if (!active) return
      setProof({art})
    }).catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [scene, song])
  useEffect(() => {
    if (!proof) return
    try {
      const current = createFilm(preview.current, {song, shape, scene, art: proof.art, from: 0})
      film.current = current
      current.ready?.then(() => {
        if (film.current === current) current.draw(0, previewBar.current)
      })
    } catch (e) { setError(e.message) }
    return () => { film.current?.close(); film.current = null }
  }, [proof, shape, scene, song])
  useEffect(() => {
    if (!proof) return
    const frame = requestAnimationFrame(() => {
      try { film.current?.draw(0, range.from) } catch (e) { setError(e.message) }
    })
    return () => cancelAnimationFrame(frame)
  }, [proof, shape, scene, song, range.from])

  async function load(file: File) {
    if (!file) return
    setJob({status: 'Reading file', fraction: 0})
    setError('')
    try {
      const buffer = await decodeMix(file)
      setMix({name: file.name, buffer})
      const count = Math.min(song.bars, Math.ceil(buffer.duration / per))
      const max = selection.unit === 'bars' ? count : Math.max(1, Math.round(buffer.duration * 10)) / 10
      if (!(selection.from < max)) setSelection(initialClip(count, null, 0))
      else if (selection.to > max) setSelection({...selection, to: max})
    } catch { setError('Could not read that audio file. Try a WAV or MP3.') }
    finally { setJob(null) }
  }
  async function make() {
    const controller = new AbortController()
    abort.current = controller
    setError('')
    try {
      const {from} = range
      const blob = await encode(code, {song, shape, scene, art: proof.art, from}, range, mix?.buffer, format,
        controller.signal, (status, fraction) => { if (!controller.signal.aborted) setJob({status, fraction}) })
      if (!controller.signal.aborted) {
        const suffix = full ? '' : selection.unit === 'bars' ? '-' + (from + 1) + '-' + range.to : '-' + selection.from + 's-' + selection.to + 's'
        const name = song.slug.replace(/^(my-|fs:)/, '') + suffix + '.' + format
        setResult({blob, url: URL.createObjectURL(blob), name})
      }
    } catch (e) { if (!controller.signal.aborted) setError(e.message || 'Video export failed.') }
    finally { if (abort.current === controller) { abort.current = null; setJob(null) } }
  }

  return <Sheet label="Export video" onClose={onClose} className={styles.sheet} dismissable={!busy}>
    <h2>Export video</h2>
    <p>Made on this device. Nothing gets uploaded.</p>
    <div ref={sleeve} hidden><Cover song={song} size="large"/></div>
    <div className={styles.body}>
      <div className={styles.monitor}>
        <canvas aria-label="Video layout preview" hidden={!!result} ref={preview} width={width / 2} height={height / 2}/>
        {result && <video controls playsInline src={result.url} aria-label="Finished video"/>}
      </div>
      {result ? <div className={styles.options}>
        <strong>{song.title}</strong>
        <span>{format.toUpperCase()} · {width} × {height} · {(result.blob.size / 1e6).toFixed(1)} MB</span>
        <span>Play the video to check your mix before saving.</span>
      </div> : <div className={styles.options} inert={busy}>
        <label>Visual
          <select value={scene} onChange={e => setScene(e.target.value)}>
            <option value="cover">Cover + vinyl</option>
            <optgroup label="Visuals">{scenes.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</optgroup>
          </select>
        </label>
        <div>Frame
          <SegmentedControl label="Frame shape" value={shape} onChange={s => setShape(s as Shape)} items={shapes}/>
        </div>
        <div>Export
          <SegmentedControl label="Export range" items={modes} value={mode} onChange={setMode}/>
        </div>
        <div>Audio
          <div className={styles.audio}><span title={mix?.name}>{mix?.name ?? 'Song mix'}</span>
            <Button small onPress={() => mix ? setMix(null) : picker.current.click()}>{mix ? 'Use song mix' : 'Use file…'}</Button>
          </div>
          <input hidden type="file" accept="audio/*" ref={picker} onChange={e => { load(e.target.files[0]); e.target.value = '' }}/>
          {mix && <small>Bar 1 starts at the beginning of the file.{duration < song.bars * per && ' Audio ends at ' + clock(duration) + '.'}</small>}
        </div>
      </div>}
    </div>
    {!result && !full && <div inert={busy}>
      <ClipRange song={song} selection={selection} setSelection={setSelection} valid={valid} duration={duration}
        limit={limit} loop={!!loop} initial={initialClip(barCount, loop, origin)}/>
    </div>}
    {(error || formatError) && <p role="alert">{error || formatError}</p>}
    {busy && <progress className={styles.progress} aria-label={job.status} value={job.fraction} max={1}/>}
    <footer className={styles.footer}>
      <span role="status">{busy ? job.status + ' ' + Math.round(job.fraction * 100) + '%' : !valid ? 'Select a valid range.' :
        (result ? result.name : [format?.toUpperCase(), width + ' × ' + height, clock(seconds)].filter(Boolean).join(' · '))}</span>
      {result ? <>
        <Button onPress={() => setResult(null)}>Edit</Button>
        <Button onPress={onClose}>Done</Button>
        <Button variant="primary" onPress={() => downloadBlob(result.blob, result.name)}>Download {format.toUpperCase()}</Button>
      </> : <>
        <Button onPress={() => { if (abort.current) abort.current.abort(); else onClose() }}>Cancel</Button>
        {!busy && <Button variant="primary" isDisabled={!proof || !format || !valid} onPress={make}>Create video</Button>}
      </>}
    </footer>
  </Sheet>
}
