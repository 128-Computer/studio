'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useRef, useState, useSyncExternalStore} from 'react'
import * as engine from '../../lib/audio/engine'
import {bundledPlugins} from '../../lib/extensions/pluginCatalog'
import {pluginDemo} from '../../lib/extensions/pluginDemo'
import {guidedSong, melody, validMelody} from './guidedSong'
import {unitsIn} from '../../lib/extensions/pluginUi'
import {togglePluginCall} from '../../lib/extensions/pluginEdits'
import {splitTracks} from '../../lib/song/parse'
import {Button, SegmentedControl} from '../ui'
import PluginFace from './Face'
import type {DemoFrame} from './DemoSheet'
import styles from './Demo.module.css'

const lessons = [
  ['Make a beat', 'Press Play, then tap a square to add or remove a hit. Try a second kick just before the snare.'],
  ['Add a melody', 'Switch between a clear bell and Anima’s plucked sound. Listen to how the notes fade.'],
  ['Shape the sound', 'Turn Echo up on Big Room. Switch to Dry to hear the original melody.'],
  ['Make it yours', 'Change a note or replace it with ~ for a rest. Keep the song to continue in the studio.'],
]

function Pads({label, value, change}) {
  return <div className={styles.pads}><span>{label}</span>
    {[...value].map((hit, i) => <button key={i} aria-label={label + ' step ' + (i + 1)} aria-pressed={hit === '1'}
      onClick={() => change(value.slice(0, i) + (hit === '1' ? '0' : '1') + value.slice(i + 1))}/>)}
  </div>
}

export default function DemoPlayer({id}: {id: string}) {
  const guided = id === 'lesson'
  const plugin = bundledPlugins().find(p => p.id === (guided ? 'bigroom' : id))
  const demo = plugin && pluginDemo(plugin)
  if (!demo) return <p>Demo unavailable.</p>
  return <Player plugin={plugin} demo={demo} guided={guided}/>
}

function Player({plugin, demo, guided}) {
  const frame = window.frameElement as DemoFrame
  const root = useRef<HTMLElement>(null)
  const [step, setStep] = useState(0)
  const [kick, setKick] = useState('10001000')
  const [snare, setSnare] = useState('00100010')
  const [voice, setVoice] = useState('anima')
  const [notes, setNotes] = useState(melody)
  const [draft, setDraft] = useState(melody)
  const [score, setScore] = useState(guided ? demo.call : demo.code)
  const [error, setError] = useState('')
  const transport = useSyncExternalStore(engine.subscribe, engine.getState)
  const [title, hint] = guided ? lessons[step] : [plugin.name + ' · ' + demo.title, demo.hint]
  const face = !guided || step === 2
  const code = guided ? guidedSong(step, kick, snare, voice, notes, score) : score
  const tracks = splitTracks(code)
  const track = tracks.at(-1)
  const text = code.slice(track.start, track.end)
  const unit = unitsIn(text, [plugin])[0]
  const shown = face ? text.slice(0, unit.call.at) + '\n  ' + text.slice(unit.call.at) : text
  const update = (next: string) => {
    if (!guided) return setScore(next)
    const part = next.slice(splitTracks(next).at(-1).start)
    const {call} = unitsIn(part, [plugin])[0]
    setScore(part.slice(call.at, call.close + 1))
  }
  const toggle = () => update(togglePluginCall(code, track, unit.call))
  useEffect(() => {
    const el = root.current
    const resize = new ResizeObserver(() => { frame.height = String(el.offsetHeight) })
    resize.observe(el)
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') frame.finishDemo?.() }
    addEventListener('keydown', escape)
    engine.setLoop([0, 2])
    return () => { removeEventListener('keydown', escape); resize.disconnect(); engine.stop() }
  }, [frame])
  useEffect(() => {
    setError('')
    engine.load(code, {bars: 2}).catch(e => setError(e.message))
  }, [code])
  const reset = () => {
    if (!guided) return setScore(demo.code)
    if (step === 2) setScore(demo.call)
    if (step === 0) { setKick('10001000'); setSnare('00100010') }
    if (step === 1) setVoice('anima')
    if (step === 3) { setNotes(melody); setDraft(melody) }
  }
  const invalid = guided && step === 3 && !validMelody(draft)
  return <main className={styles.player} ref={root}>
    <h3>{guided && <span>{step + 1} / 4</span>}{title}</h3>
    <p>{hint}</p>
    <div className={styles.controls}>
      <Button variant="primary" onPress={() => {
        if (transport.playing || transport.starting) engine.stop()
        else engine.play().catch(e => setError(e.message))
      }}>{transport.starting ? 'Starting…' : transport.playing ? 'Stop' : 'Play'}</Button>
      {face && demo.effect && <SegmentedControl label="Compare" value={unit.off ? 'dry' : 'wet'} onChange={toggle}
        items={[{id: 'dry', label: 'Dry'}, {id: 'wet', label: 'Wet'}]}/>}
      {guided && step === 1 && <SegmentedControl label="Instrument" value={voice} onChange={setVoice}
        items={[{id: 'bell', label: 'Bell'}, {id: 'anima', label: 'Anima'}]}/>}
      <Button variant="quiet" onPress={reset}>Reset</Button>
    </div>
    {guided && step === 0 && <>
      <Pads label="Kick" value={kick} change={setKick}/>
      <Pads label="Snare" value={snare} change={setSnare}/>
    </>}
    {face && <PluginFace unit={unit} track={track} code={code} setCode={update} onToggle={demo.effect ? toggle : undefined}/>}
    {guided && step === 3 ? <>
      <label className={styles.edit}>note("<input aria-label="Melody" value={draft} maxLength={80} spellCheck={false} aria-invalid={invalid}
        onChange={e => { setDraft(e.target.value); if (validMelody(e.target.value)) setNotes(e.target.value.trim().toLowerCase()) }}/>")</label>
      {invalid && <p role="alert">Use up to 16 notes like c4 or eb5, separated by spaces. Keep at least one note.</p>}
    </> : <pre>{guided && step === 0 ? code.slice(tracks[0].start).trim().replace('\n\n', '\n') : shown}</pre>}
    {error && <p role="alert">{error}</p>}
    <footer>
      {guided && step > 0 && <Button onPress={() => setStep(step - 1)}>Back</Button>}
      <Button variant="quiet" onPress={() => frame.finishDemo?.()}>Discard</Button>
      {guided && step < 3 ? <Button onPress={() => setStep(step + 1)}>Next →</Button>
        : <Button isDisabled={!!error || invalid} onPress={() => frame.finishDemo?.(code)}>{frame.dataset.add ? 'Use in song' : 'Keep as new song'}</Button>}
    </footer>
  </main>
}
