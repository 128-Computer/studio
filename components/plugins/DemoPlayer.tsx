'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState, useSyncExternalStore} from 'react'
import * as engine from '../../lib/audio/engine'
import {bundledPlugins} from '../../lib/extensions/pluginCatalog'
import {pluginDemo} from '../../lib/extensions/pluginDemo'
import Editor from '../code/Editor'
import {Sticker} from '../stickers/Stickers'
import {lesson, padRow, voices} from './guidedSong'
import {unitsIn} from '../../lib/extensions/pluginUi'
import {togglePluginCall} from '../../lib/extensions/pluginEdits'
import {splitTracks} from '../../lib/song/parse'
import {Button, SegmentedControl} from '../ui'
import PluginFace from './Face'
import type {DemoFrame} from './DemoSheet'
import styles from './Demo.module.css'

const lessons = [
  ['drummer', 'Make a beat', 'Press Play and tap a square to add or remove a drum hit. Watch the code change below. Drag a gain number to adjust the volume.', 'Add a melody'],
  ['headphones', 'Play a chord', 'The notes in brackets play together as a chord. Drag the chord or a single note up or down. Switch instruments to hear the same part on a bell.', 'Add an effect'],
  ['duck', 'Give the melody an echo', 'An effect plugin changes a track’s audio. Turn up Echo on Big Room, then choose Dry to hear the original melody. To add one yourself, open the Plugins sidebar and drag an effect onto a track.', 'Try an AI prompt'],
  ['computer', 'Ask your AI for a bass line', 'Here’s the whole song. Copy it with this request and paste it into Codex or Claude Code. You can also open the song in 128 Computer and keep editing.', 'Keep as new song'],
]
const prompt = 'Keep the melody, add a warm bass line and give the drums a fill every fourth bar.'

function Pads({label, row, change}) {
  if (!row) return null
  return <div className={styles.pads}><span>{label}</span>
    {row.hits.map((hit, i) => <button key={i} aria-label={label + ' step ' + (i + 1)} aria-pressed={hit !== '~'}
      onClick={() => change(row.toggle(i))}/>)}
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
  const [start, setStart] = useState(() => guided ? lesson(0, '', '') : {prefix: '', text: demo.code})
  const pending = useRef(start.text)
  const [draft, setDraft] = useState(start.text)
  const [applied, setApplied] = useState(start.text)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState('')
  const [copy, setCopy] = useState('')
  const transport = useSyncExternalStore(engine.subscribe, engine.getState)
  const [sticker, title, hint, action] = guided ? lessons[step] : ['', plugin.name + ' · ' + demo.title, demo.hint, frame.dataset.add ? 'Use in song' : 'Keep as new song']
  const code = start.prefix + applied
  const dirty = draft !== applied
  const track = splitTracks(code).at(-1)
  const text = track ? code.slice(track.start, track.end) : ''
  const unit = unitsIn(text, [plugin]).find(u => track.start + u.call.at >= start.prefix.length)
  const face = unit && (!guided || step === 2)
  const voice = Object.keys(voices).find(key => applied.includes(voices[key]))
  function apply(next: string) {
    setCopy('')
    pending.current = next
    setDraft(next)
    setApplied(next)
  }
  const update = (next: string) => apply(next.slice(start.prefix.length))
  const toggle = () => update(togglePluginCall(code, track, unit.call))
  function advance() {
    if (!guided || step === 3) return frame.finishDemo?.(code)
    const next = lesson(step + 1, code, demo.call)
    setStart(next)
    apply(next.text)
    setStep(step + 1)
  }
  const request = 'Edit this 128.computer Strudel song. Read https://128.computer/SKILL.md and work from this supplied draft. Return the complete edited song as one .js file. ' + prompt + '\n\n' + code
  async function copyRequest() {
    try { await navigator.clipboard.writeText(request); setCopy('Copied') }
    catch { setCopy('manual') }
  }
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
    let current = true
    setError('')
    setChecked('')
    engine.load(code, {bars: 2}).then(result => {
      if (current && !result.stale) setChecked(code)
    }).catch(e => { if (current) setError(e.message) })
    return () => { current = false }
  }, [code])
  return <main className={styles.player} ref={root}>
    {guided && <div className={styles.art} data-step={step}>
      <Sticker key={sticker} name={sticker} live size={116} tilt={-6}/>
      <span>{step + 1} of {lessons.length}</span>
    </div>}
    <h3>{title}</h3>
    <p>{hint}{guided && step === 0 && <> <a href="https://strudel.cc/workshop/first-sounds/" target="_blank" rel="noopener noreferrer">Learn to code a beat ↗</a></>}</p>
    <div className={styles.controls}>
      <Button variant="primary" onPress={() => {
        if (transport.playing || transport.starting) engine.stop()
        else engine.play().catch(e => setError(e.message))
      }}>{transport.starting ? 'Starting…' : transport.playing ? 'Stop' : 'Play'}</Button>
      {!dirty && face && demo.effect && <SegmentedControl label="Compare" value={unit.off ? 'dry' : 'wet'} onChange={toggle}
        items={[{id: 'dry', label: 'Dry'}, {id: 'wet', label: 'Wet'}]}/>}
      {!dirty && guided && step === 1 && voice && <SegmentedControl label="Instrument" value={voice}
        onChange={v => apply(applied.replace(voices[voice], voices[v]))}
        items={[{id: 'bell', label: 'Bell'}, {id: 'anima', label: 'Anima'}]}/>}
      {dirty && <Button onPress={() => apply(draft)}>Run edits</Button>}
      <Button variant="quiet" onPress={() => apply(start.text)}>{guided ? 'Reset step' : 'Reset'}</Button>
    </div>
    {!dirty && guided && step === 0 && <>
      <Pads label="Kick" row={padRow(applied, 'ahFloor')} change={apply}/>
      <Pads label="Snare" row={padRow(applied, 'ahSnap')} change={apply}/>
    </>}
    {!dirty && face && <PluginFace immediateKeys unit={unit} track={track} code={code} setCode={update} onToggle={demo.effect ? toggle : undefined}/>}
    {guided ? <div className={styles.edit}>
      <Editor key={step} label="Song code" value={draft} base={start.prefix.length} gutter={false} live={!dirty && checked === code}
        onChange={next => { pending.current = next; setDraft(next); setCopy('') }}
        onRun={() => apply(draft)} onLive={dirty ? undefined : () => apply(pending.current)}/>
    </div> : unit && <pre className={styles.example}>{text.slice(0, unit.call.at) + '\n  ' + text.slice(unit.call.at)}</pre>}
    {error && <p role="alert">{error}</p>}
    {guided && step === 3 && <>
      <blockquote>“{prompt}”</blockquote>
      {copy === 'manual' && <textarea aria-label="Copy prompt and song manually" readOnly value={request} onFocus={e => e.target.select()}/>}
    </>}
    <footer>
      {guided && step === 3 && <Button isDisabled={dirty || !!error || checked !== code} onPress={copyRequest}>{copy === 'Copied' ? copy : 'Copy prompt + song'}</Button>}
      <Button variant="primary" isDisabled={dirty || !code.trim() || checked !== code || !!error} onPress={advance}>{action}{guided && step < 3 && ' →'}</Button>
    </footer>
  </main>
}
