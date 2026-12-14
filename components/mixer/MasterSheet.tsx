'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import type {Song, EngineState} from '../../lib/contracts'
import * as engine from '../../lib/audio/engine'
import {songMaster} from '../../lib/audio/master'
import {modules, normalizeFX, type Kind, type Master} from '../../lib/audio/masterFx'
import {editorState, presets, writeMaster} from '../../lib/audio/masterEdit'
import {compareMaster, playComparison, type Comparison} from '../../lib/audio/compareMaster'
import {Button, Sheet, SegmentedControl} from '../ui'
import styles from './MasterSheet.module.css'

const limits = [
  ['gain', 'Input', 0, 8, .01, 1, '×'],
  ['drive', 'Soft clip', 0, 1, .01, 0, ''],
  ['ceiling', 'Ceiling', -24, 0, .1, -1, ' dBTP'],
  ['release', 'Release', .01, 1, .001, .1, ' s'],
] as const
const meter = (value: number) => Number.isFinite(value) ? Number(value.toFixed(1)).toFixed(1) : '−∞'

type Props = {code: string, song: Song, eng: EngineState, onClose: () => void, onApply: (next: string) => Promise<boolean>}

export default function MasterSheet({code, song, eng, onClose, onApply}: Props) {
  const [original] = useState<Master | null>(() => songMaster())
  const [source] = useState(code)
  const [draft, setDraft] = useState(() => editorState(original))
  const [selected, select] = useState<Kind | 'limiter'>('glue')
  const [side, setSide] = useState(1)
  const [first, setFirst] = useState(() => Math.min(song.bars, Math.floor(eng.loop?.[0] ?? engine.position()) + 1))
  const [takes, setTakes] = useState<Comparison | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [reduction, setReduction] = useState({limit: 0, glue: 0})
  const controller = useRef<AbortController | null>(null)
  const player = useRef<ReturnType<typeof playComparison> | null>(null)
  const changed = JSON.stringify(draft) !== JSON.stringify(editorState(original))
  const end = Math.min(song.bars, first + 3)
  const valid = first > 0 && first <= song.bars && Number.isInteger(first)
  const effects = draft.fx
  const block = effects.find(f => f.type === selected)
  const limiter = selected === 'limiter'
  const controls: ReadonlyArray<readonly [string, string, number, number, number, number, string]> = limiter ? limits : modules[selected].controls
  const bypass = limiter ? draft.limiter === false : !!block.bypass

  useEffect(() => {
    if (source !== code && !saving) onClose()
  }, [source, code, saving, onClose])
  useEffect(() => {
    if (!saving && eng.playing) engine.auditionMaster(side ? draft : original, source)
  }, [draft, side, source, original, eng.playing, saving])
  useEffect(() => () => {
    controller.current?.abort()
    player.current?.stop()
    engine.auditionMaster(original, source)
  }, [source, original])
  useEffect(() => {
    if (!eng.playing) return
    const timer = window.setInterval(() => setReduction(engine.masterReduction()), 150)
    return () => clearInterval(timer)
  }, [eng.playing])

  function stopLoop() {
    player.current?.stop()
    player.current = null
    setRunning(false)
  }
  function invalidate() {
    controller.current?.abort()
    controller.current = null
    setLoading(false)
    setError('')
    setTakes(null)
    stopLoop()
  }
  function edit(next: Master) {
    invalidate()
    setSide(1)
    setDraft(next)
  }
  function patch(key: string, value: number | boolean) {
    if (limiter) edit({...draft, [key]: value})
    else edit({...draft, fx: effects.map(f => f === block ? {...f, bypass: false, [key]: value} : f)})
  }
  function toggle(i: number) {
    if (i === effects.length) edit({...draft, limiter: draft.limiter === false})
    else edit({...draft, fx: effects.map((f,k) => i === k ? {...f, bypass: !f.bypass} : f)})
  }
  function move(i: number, delta: number) {
    const fx = effects.slice()
    fx.splice(i + delta, 0, ...fx.splice(i, 1))
    edit({...draft, fx})
  }
  async function measure() {
    invalidate()
    if (eng.playing) engine.pause()
    const next = controller.current = new AbortController()
    setLoading(true)
    try {
      const pair = await compareMaster(source, draft, first - 1, end, next.signal)
      if (!next.signal.aborted) setTakes(pair)
    } catch (e) { if (!next.signal.aborted) setError(e.message) }
    finally { if (controller.current === next) setLoading(false) }
  }
  async function apply() {
    invalidate()
    try {
      const next = writeMaster(source, draft, original)
      setSaving(true)
      if (await onApply(next)) onClose()
      else setSaving(false)
    } catch (e) { setSaving(false); setError(e.message) }
  }

  return <Sheet label="Master FX" className={styles.sheet} onClose={onClose} dismissable={!saving}>
    <div className={styles.heading}>
      <h2>Master FX</h2>
      <select aria-label="Master preset" value="" onChange={e => {
        const fx = normalizeFX(presets[e.target.value])
        edit(editorState({...draft, fx}))
        select(fx[0].type)
      }}>
        <option value="" disabled>Presets</option>
        {Object.keys(presets).map(name => <option key={name}>{name}</option>)}
      </select>
      <Button onPress={() => {
        stopLoop()
        if (eng.playing) engine.pause()
        else engine.play().catch(e => setError(e.message))
      }} isDisabled={loading}>{eng.playing ? 'Pause song' : 'Play song'}</Button>
    </div>
    <div className={styles.rack}>
      <div className={styles.list} aria-label="Signal chain">
        {[...effects.map(f => ({id: f.type, title: modules[f.type].name, enabled: !f.bypass})),
          {id: 'limiter' as const, title: 'Output limiter', enabled: draft.limiter !== false}].map(({id,title,enabled}, i) =>
          <div key={id} data-current={id === selected}>
            <button className={styles.power} aria-label={title + ' enabled'} aria-pressed={enabled} onClick={() => toggle(i)} title={enabled ? 'Bypass' : 'Enable'}>⏻</button>
            <button className={styles.title} aria-pressed={id === selected} onClick={() => select(id)}>{title}</button>
            {id !== 'limiter' && <>
              <button disabled={!i} aria-label={'Move ' + title + ' up'} onClick={() => move(i, -1)}>↑</button>
              <button disabled={i === effects.length - 1} aria-label={'Move ' + title + ' down'} onClick={() => move(i, 1)}>↓</button>
            </>}
          </div>)}
      </div>
      <div className={styles.face}>
        <div className={styles.row}>
          <strong>{limiter ? 'Output limiter' : modules[selected].name}</strong>
          <span>{bypass ? 'Bypassed' : 'Active'}</span>
        </div>
        {controls.map(([key, name, min, max, step, initial, unit]) => {
          const value = Number((limiter ? draft : block)[key])
          return <label key={key} className={styles.control}>
            <span>{name}</span>
            <input aria-label={name} type="range" min={min} max={max} step={step} value={value}
              disabled={limiter && bypass && key !== 'gain'} onDoubleClick={() => patch(key, initial)}
              onChange={e => patch(key, Number(e.target.value))}/>
            <output>{value}{unit}</output>
          </label>
        })}
        <small>{limiter ? 'Input stays active. The safety limiter always follows this rack.' :
          selected === 'stereo' ? 'Width 0 folds to mono. The low cut filters only the side signal.' :
          selected === 'glue' ? 'Linked stereo compression. Attack and release are in milliseconds.' :
          selected === 'eq' ? 'Low shelf, broad midrange bell and high shelf.' : 'Oversampled saturation with a parallel dry blend.'}</small>
      </div>
    </div>
    <div className={styles.row}>
      <span>Live gain reduction</span>
      <span>Glue {meter(eng.playing ? reduction.glue : 0)} dB　 Limit {meter(eng.playing ? reduction.limit : 0)} dB</span>
    </div>
    <div className={styles.compare}>
      <div className={styles.row}>
        <strong>Match loudness</strong>
        <label>Bar <input aria-label="Comparison start bar" type="number" value={first || ''} min={1} max={song.bars}
          onChange={e => { invalidate(); setFirst(Number(e.target.value)) }}/>{valid && ' – ' + end}</label>
        <Button onPress={loading ? invalidate : measure} isDisabled={!valid}>{loading ? 'Stop render' : 'Measure A/B'}</Button>
      </div>
      {takes ? <table><thead><tr><th>Mix</th><th>LUFS-I</th><th>dBTP</th><th>Crest</th><th>Trim</th></tr></thead>
        <tbody>{takes.map((s,i) => <tr key={i} data-active={i === side}><th>{i ? 'B' : 'A'}</th>
          <td>{meter(s.lufs)}</td><td>{meter(s.tp)}</td><td>{meter(s.crest)} dB</td><td>{meter(s.trim)} dB</td></tr>)}</tbody></table> :
        <small role="status">{loading ? 'Rendering both chains from one take…' : 'Measure this passage to compare at equal loudness. Live playback uses actual levels.'}</small>}
      <div className={styles.row}>
        <SegmentedControl label="Audition" value={String(side)} onChange={v => { setSide(+v); player.current?.switchTo(+v) }}
          items={[{id: '0',label: 'A · Original'}, {id: '1',label: 'B · Draft'}]}/>
        {takes && <Button onPress={() => {
          if (running) return stopLoop()
          if (eng.playing) engine.pause()
          player.current = playComparison(takes, side)
          setRunning(true)
        }}>{running ? 'Stop loop' : 'Play matched'}</Button>}
      </div>
      {takes && <small>Trim affects only the matched loop. Apply writes B to the song.</small>}
    </div>
    {error && <p role="alert">{error}</p>}
    <footer>
      <Button isDisabled={saving || !changed} onPress={() => edit(editorState(original))}>Reset</Button>
      <Button isDisabled={saving} onPress={onClose}>Cancel</Button>
      <Button variant="primary" isDisabled={saving || !changed || loading || code !== source} onPress={apply}>Apply to song</Button>
    </footer>
  </Sheet>
}
