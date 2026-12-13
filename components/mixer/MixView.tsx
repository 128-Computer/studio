'use client'
import {referenceItems} from '../../lib/reference'
import {onFrame} from '../../lib/audio/frame'
import {forwardRef, useEffect, useRef, useState} from 'react'
import {createMeter, stepMeter, resetMeter, paintMeter, formatDb} from '../../lib/audio/meter'
import * as engine from '../../lib/audio/engine'
import {AutomationIcon} from '../arrange/VolumePlot'
import Icon, {trackGlyph} from '../Icon'
import {HUE} from '../../lib/colors'
import {Button, InlineEdit, contextMenu} from '../ui'
import {RackButton} from '../plugins/Rack'
import {trackMenu} from '../studio/trackMenu'

const db = g => g <= 0.0001 ? '−∞' : (20 * Math.log10(g) >= 0 ? '+' : '') + (20 * Math.log10(g)).toFixed(1)

// A small rotary control. Drag up or down; double-click resets to the code's
// value (null means "use whatever the track's code says").
function Knob({label, value, fallback, min = 0, max = 1, onChange, format}) {
  const shown = value ?? fallback
  const t = (shown - min) / (max - min)
  const start = -135, sweep = 270, a = (start + t * sweep) * Math.PI / 180
  // Rounded: the server and the browser can differ in the last digit of sin/cos.
  const r2 = v => Math.round(v * 100) / 100
  const arc = deg => [r2(12 + 9 * Math.sin(deg * Math.PI / 180)), r2(12 - 9 * Math.cos(deg * Math.PI / 180))]
  const [x0, y0] = arc(start), [x1, y1] = arc(start + t * sweep)
  function down(e) {
    if (e.button !== 0) return // right-click is for the menu
    e.preventDefault()
    const y = e.clientY, v0 = shown
    const move = ev => onChange(Math.max(min, Math.min(max, v0 + (y - ev.clientY) / 120 * (max - min))))
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  return <div className={'knob' + (value == null ? ' fromCode' : '')} title={`${label}: ${format(shown)}${value == null ? ' (from code)' : ''} · double-click to reset`}>
    <svg width="28" height="28" viewBox="0 0 24 24" onPointerDown={down} onDoubleClick={() => onChange(null)} role="slider"
      aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={shown}>
      <path d={`M${x0} ${y0} A9 9 0 1 1 ${arc(start + sweep).join(' ')}`} className="track"/>
      {t > 0.001 && <path d={`M${x0} ${y0} A9 9 0 ${t * sweep > 180 ? 1 : 0} 1 ${x1} ${y1}`} className="value"/>}
      <line x1="12" y1="12" x2={r2(12 + 6 * Math.sin(a))} y2={r2(12 - 6 * Math.cos(a))} className="needle"/>
    </svg>
    <small>{label}</small>
  </div>
}

// A vertical fader: 0–1.5 gain, unity marked. Drag, arrow keys, double-click resets.
function Fader({value, onChange, label}) {
  const t = value / 1.5
  function down(e) {
    if (e.button !== 0) return // right-click is for the menu
    e.preventDefault()
    const rect = e.currentTarget.getBoundingClientRect()
    const set = ev => onChange(Math.round(Math.max(0, Math.min(1, 1 - (ev.clientY - rect.top) / rect.height)) * 150) / 100)
    set(e)
    const up = () => { removeEventListener('pointermove', set); removeEventListener('pointerup', up) }
    addEventListener('pointermove', set); addEventListener('pointerup', up)
  }
  return <div className="fader" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={150} aria-valuenow={Math.round(value * 100)}
    onPointerDown={down} onDoubleClick={() => onChange(1)}
    onKeyDown={e => { const d = e.key === 'ArrowUp' ? .01 : e.key === 'ArrowDown' ? -.01 : 0; if (d) { e.preventDefault(); onChange(Math.max(0, Math.min(1.5, Math.round((value + d * (e.shiftKey ? 10 : 1)) * 100) / 100))) } }}>
    <span className="faderTrack"><i style={{height: t * 100 + '%'}}/></span>
    <span className="faderUnity" style={{bottom: (1 / 1.5) * 100 + '%'}}/>
    <span className="faderCap" style={{bottom: `calc(${t * 100}% - 7px)`}}/>
  </div>
}

// Read a parameter's literal value from the track's code, if it has one.
function fromCode(text, name, fallback) {
  const m = text.match(new RegExp('\\.' + name + '\\(\\s*([\\d.]+)\\s*\\)'))
  return m ? Number(m[1]) : fallback
}

const Meter = forwardRef<HTMLSpanElement, {master?: boolean}>(function Meter({master}, ref) {
  return <span ref={ref} className={'stripMeter' + (master ? ' masterMeter' : '')} aria-hidden="true">
    <i className="m0"/><i className="m1"/><b className="h0"/><b className="h1"/>
  </span>
})

export default function MixView({onMaster, analysis, tracks, eng, code, evaluated, selected, onSelect, actions}) {
  const [renaming, setRenaming] = useState(null)
  const meters = useRef(new Map())
  const masterMeter = useRef(null)
  // Before Strudel has evaluated the song, list strips straight from the code.
  const ids = evaluated != null ? engine.trackIds() : [...new Set<string>(tracks.map(t => t.id))]
  const byId = Object.fromEntries(tracks.map(t => [t.id, t]))
  const anySolo = ids.some(id => eng.mix[id]?.solo)

  const ballistics = useRef(new Map())
  const meterOf = id => { let m = ballistics.current.get(id); if (!m) ballistics.current.set(id, m = createMeter()); return m }
  const paintAllRef = useRef<(() => void) | null>(null)
  const resetAll = () => { for (const m of ballistics.current.values()) resetMeter(m); paintAllRef.current?.() }
  useEffect(() => {
    let limitAt = -1e9
    let offFrame: (() => void) | null = null
    const paint = (el, m) => {
      paintMeter(el, m)
      const box = el?.closest('.strip')?.querySelector('.peakBox')
      const text = formatDb(m.max)
      if (box && box.textContent !== text) box.textContent = text
      if (box) box.dataset.clip = m.clip ? '1' : ''
    }
    const loop = () => {
      let active = engine.getState().playing
      for (const [id, el] of meters.current) {
        if (!el) continue
        const m = stepMeter(meterOf(id), engine.trackPeaks(id))
        paint(el, m)
        if ((m.level?.[0] ?? 0) > 1e-4 || (m.level?.[1] ?? 0) > 1e-4) active = true
      }
      if (masterMeter.current) {
        const {post, pre} = engine.masterPeaks()
        const m = stepMeter(meterOf('__master'), post)
        paint(masterMeter.current, m)
        if ((m.level?.[0] ?? 0) > 1e-4 || (m.level?.[1] ?? 0) > 1e-4) active = true
        if (Math.max(...pre) > 1) limitAt = performance.now()
        const limiting = performance.now() - limitAt < 600 ? '1' : ''
        if (limiting) active = true
        const strip = masterMeter.current.closest('.strip')
        if (strip && strip.dataset.limit !== limiting) strip.dataset.limit = limiting
      }
      if (!active && offFrame) { offFrame(); offFrame = null }
    }
    paintAllRef.current = loop
    loop()
    if (eng.playing) offFrame = onFrame(loop)
    return () => { offFrame?.(); paintAllRef.current = null }
  }, [eng.playing])

  const master = engine.getMasterVolume()

  return <div className="mixer">
    <div className="strips">
      {ids.map(id => {
        const t = byId[id] ?? {name: id, hue: 'blue'}
        const m = eng.mix[id] ?? {}
        const text = t.start != null ? (evaluated ?? code).slice(t.start, t.end) : ''
        const muted = t.muted || m.mute || (anySolo && !m.solo)
        const gain = m.gain ?? 1
        return <div key={id} data-drop-track={id} className={'strip' + (selected === id ? ' selected' : '') + (muted ? ' muted' : '')} style={{'--c': HUE[t.hue]}} onClick={() => onSelect(id)}
          {...contextMenu(() => { onSelect(id); return [...referenceItems({kind: 'track', track: id}), '-', ...trackMenu({t, id, mix: m, actions, resetKnobs: true, onRename: actions && (() => setRenaming(id))})] }, {label: t.name})}>
          <div className="stripTop">
            <span className="trackSwatch"><Icon name={trackGlyph(t.name)}/></span>
          </div>
          <Knob label="Pan" value={m.pan} fallback={fromCode(text, 'pan', .5)} onChange={v => engine.setMix(id, {pan: v})}
            format={v => Math.abs(v - .5) < .01 ? 'C' : Math.round(Math.abs(v - .5) * 200) + (v < .5 ? 'L' : 'R')}/>
          <Knob label="Verb" value={m.room} fallback={fromCode(text, 'room', 0)} onChange={v => engine.setMix(id, {room: v})} format={v => Math.round(v * 100) + '%'}/>
          <Knob label="Delay" value={m.delay} fallback={fromCode(text, 'delay', 0)} onChange={v => engine.setMix(id, {delay: v})} format={v => Math.round(v * 100) + '%'}/>
          <div className="stripButtons">
            <button className="toggle mute" aria-pressed={!!(m.mute || t.muted)} onClick={e => { e.stopPropagation(); engine.setMix(id, {mute: !m.mute}) }} aria-label={'Mute ' + t.name}>M</button>
            <button className="toggle solo" aria-pressed={!!m.solo} onClick={e => { e.stopPropagation(); engine.setMix(id, {solo: !m.solo}) }} aria-label={'Solo ' + t.name}>S</button>
          </div>
          <button className="peakBox" title="Highest peak since reset (dBFS). Red means it reached 0 dBFS. Click to reset all." onClick={e => { e.stopPropagation(); resetAll() }}>−∞</button>
          <div className="faderWell">
            <Fader value={gain} label={t.name + ' level'} onChange={v => engine.setMix(id, {gain: v})}/>
            <Meter ref={n => { meters.current.set(id, n) }}/>
          </div>
          <output className="dbValue">
            {analysis[id]?.volume && <span className="mixAutomation" role="img" aria-label={t.name + ' programmed gain'}
              title={(analysis[id].volume.kind === 'curve' ? 'Volume automation' : 'Varying event gain') + ' · This fader adds a separate trim'}><AutomationIcon/></span>}
            {db(gain)}
          </output>
          {renaming === id
            ? <div className="stripName"><InlineEdit value={t.name} label={'Rename ' + t.name} maxLength={40} onCommit={v => { setRenaming(null); actions?.renameTrack(t, v) }} onCancel={() => setRenaming(null)}/></div>
            : <div className="stripLabel">
              <div className="stripName" title={t.start != null && actions ? t.name + ' · double-click to rename' : t.name} onDoubleClick={() => t.start != null && actions && setRenaming(id)}>{t.name}</div>
              <RackButton t={t} onSelect={onSelect} placement="top"/>
            </div>}
        </div>
      })}
      <div className="strip master">
        <div className="stripTop"><span className="trackSwatch" style={{'--c': 'var(--label-2)'}}><Icon name="level"/></span></div>
        <div className="masterSpacer"><Button small onPress={onMaster} tooltip="Edit the master effects">FX</Button></div>
        <div className="limitLed" title="Lights while the limiter is holding the song below 0 dBFS"><i/>Limit</div>
        <button className="peakBox" title="Highest peak reaching the speakers (dBFS). Click to reset all." onClick={resetAll}>−∞</button>
        <div className="faderWell">
          <Fader value={master} label="Master level" onChange={engine.setMasterVolume}/>
          <Meter ref={masterMeter} master/>
        </div>
        <output className="dbValue">{db(master)}</output>
        <Button variant="plain" className="stripName masterName" onPress={onMaster} tooltip="Master effects and loudness">Master</Button>
      </div>
    </div>
    <p className="mixNote">Mixer moves play on top of the code and are saved for this song. Knobs show the code's value until you move them; double-click to go back.</p>
  </div>
}
