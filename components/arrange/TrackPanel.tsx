'use client'
import {useEffect, useMemo, useRef} from 'react'
import {onFrame} from '../../lib/audio/frame'
import * as engine from '../../lib/audio/engine'
import {HUE} from '../../lib/colors'
import {lineOf} from '../../lib/song/parse'
import Icon from '../Icon'
import Editor from '../code/Editor'
import {appendChainToTrack} from '../../lib/extensions/pluginEdits'
import {showSource} from '../../lib/editor/highlight'
import StepRow from './StepRow'
import {IconButton, ToggleButton, MenuButton} from '../ui'
import {RackUnits} from '../plugins/Rack'
import {playTrack, usePlayBlock} from '../../lib/audio/playBlock'
import {useShowWidgets, setShowWidgets, hasWidgets} from '../../lib/storage/widgetPref'

const CONTROLS = [
  ['lpf', 'Low-pass filter', '.lpf(2000)'], ['hpf', 'High-pass filter', '.hpf(200)'], ['gain', 'Gain', '.gain(0.8)'],
  ['pan', 'Pan', '.pan(0.5)'], ['room', 'Reverb', '.room(0.3)'], ['delay', 'Delay', '.delay(0.25)'],
  ['attack', 'Attack', '.attack(slider(.01,0,1,.01))'], ['release', 'Release', '.release(slider(.2,0,3,.01))'],
  ['lpq', 'Resonance', '.lpq(slider(2,0,16,.1))'], ['djf', 'DJ filter', '.djf(slider(.5,0,1,.01))'],
  ['vib', 'Vibrato', '.vib(5)'], ['fm', 'FM depth', '.fm(slider(1,0,10,.1))'],
  ['phaser', 'Phaser', '.phaser(2)'], ['tremolosync', 'Tremolo', '.tremolosync(4).tremolodepth(.5)'],
  ['shape', 'Drive', '.shape(0.3)'], ['crush', 'Bitcrush', '.crush(8)'], ['lpenv', 'Filter envelope', '.lpenv(4)'],
]

// The panel under an open track: mixer, code, a piano roll of the bars around
// the playhead and the track's live waveform.
export default function TrackPanel({t, id, gain, code, setCode, live, onRun, onLive, onSelect, analysis, width, edit, song, actions}) {
  const {block} = usePlayBlock()
  const showWidgets = useShowWidgets()
  const roll = useRef(null), scope = useRef(null)
  // The roll: hover a note to light up its source; drag anywhere to move the playhead.
  const hover = useRef(null), drag = useRef(null), geo = useRef({start: 0, span: 4, lo: 0, hi: 1})
  const text = code.slice(t.start, t.end)
  const allEvents = useMemo(() => analysis?.regions.flatMap(r => r.events) ?? [], [analysis])
  const drawRef = useRef<(() => void) | null>(null)
  useEffect(() => () => showSource([]), [])
  const noteAt = (x, y, w, h) => {
    const {start, span, lo, hi} = geo.current, at = start + x / w * span, range = Math.max(1, hi - lo)
    let best = null
    for (const e of allEvents) {
      if (at < e.at - .02 || at > e.at + Math.max(e.len, .05)) continue
      const ey = hi === lo ? h / 2 - 2 : 5 + (hi - e.p) / range * (h - 14)
      const d = Math.abs(y - (ey + 2))
      if (d < 7 && (!best || d < best.d)) best = {e, d}
    }
    return best?.e ?? null
  }
  const local = ev => { const r = roll.current.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top, r.width, r.height] }
  const rollMove = ev => {
    const [x, y, w, h] = local(ev)
    if (drag.current) { drag.current.pos = Math.max(0, geo.current.start + Math.max(0, Math.min(w, x)) / w * geo.current.span); drawRef.current?.(); return }
    const e = noteAt(x, y, w, h)
    if (e !== hover.current) { hover.current = e; showSource(e?.loc ?? []); roll.current.style.cursor = e ? 'pointer' : 'ew-resize'; drawRef.current?.() }
  }
  const rollDown = ev => {
    if (ev.button !== 0) return
    roll.current.setPointerCapture(ev.pointerId)
    const [x, , w] = local(ev)
    drag.current = {start: geo.current.start, pos: geo.current.start + x / w * geo.current.span}
    drawRef.current?.()
  }
  const rollUp = () => {
    if (!drag.current) return
    const to = drag.current.pos
    drag.current = null
    engine.seek(to)
    drawRef.current?.()
  }
  const rollLeave = () => { if (!drag.current) { hover.current = null; showSource([]); drawRef.current?.() } }
  const present = new Set([...text.matchAll(/\.(\w+)\(/g)].map(m => m[1]))

  useEffect(() => {
    const data = new Float32Array(1024)
    const events = allEvents
    const {lo = 0, hi = 1} = analysis ?? {}
    const color = HUE[t.hue] ?? '#0a84ff'
    const labelColor = getComputedStyle(document.body).getPropertyValue('--label').trim() || '#fff'
    const draw = () => {
      const pos = engine.position()
      for (const [el, fn] of [[roll.current, drawRoll], [scope.current, drawScope]]) {
        if (!el) continue
        const w = el.clientWidth, h = el.clientHeight, d = devicePixelRatio
        if (!w) continue
        if (el.width !== w * d) { el.width = w * d; el.height = h * d }
        const g = el.getContext('2d')
        g.setTransform(d, 0, 0, d, 0, 0)
        g.clearRect(0, 0, w, h)
        fn(g, w, h, color.trim())
      }
      function drawRoll(g, w, h, color) {
        const at = drag.current?.pos ?? pos
        const start = drag.current?.start ?? Math.floor(at / 4) * 4, span = 4
        geo.current = {start, span, lo, hi}
        g.fillStyle = 'rgba(128,128,128,.14)'
        for (let b = 0; b <= span * 4; b++) g.fillRect(Math.round(b / (span * 4) * w), 0, 1, h)
        const range = Math.max(1, hi - lo)
        for (const e of events) {
          if (e.at + e.len < start || e.at > start + span) continue
          const x = (e.at - start) / span * w, ew = Math.max(2, e.len / span * w - 1)
          const y = hi === lo ? h / 2 - 2 : 5 + (hi - e.p) / range * (h - 14)
          const on = pos >= e.at && pos < e.at + e.len && engine.getState().playing
          const hot = e === hover.current
          g.fillStyle = color
          g.globalAlpha = on || hot ? 1 : .55
          g.beginPath(); g.roundRect(x, hot ? y - 1.5 : y, ew, hot ? 7 : 4, 2); g.fill()
          if (hot) { g.globalAlpha = 1; g.strokeStyle = labelColor; g.lineWidth = 1.2; g.stroke() }
        }
        g.globalAlpha = 1
        g.fillStyle = color
        const px = (at - start) / span * w
        g.fillRect(px - (drag.current ? 1 : 0), 0, drag.current ? 3 : 1.5, h)
        g.beginPath(); g.moveTo(px - 5, 0); g.lineTo(px + 6.5, 0); g.lineTo(px + .75, 7); g.closePath(); g.fill()
      }
      function drawScope(g, w, h, color) {
        const i = engine.trackIds().indexOf(id)
        const a = engine.getState().playing ? engine.trackAnalyser(i) : null
        if (a) a.getFloatTimeDomainData(data); else data.fill(0)
        g.strokeStyle = color; g.lineWidth = 1.4; g.beginPath()
        for (let x = 0; x < w; x++) g.lineTo(x, h / 2 - Math.tanh(data[Math.floor(x / w * data.length)] * 3) * h * .42)
        g.stroke()
      }
    }
    drawRef.current = draw
    let offFrame: (() => void) | null = null
    const sync = () => {
      draw()
      const playing = engine.getState().playing
      if (playing && !offFrame) offFrame = onFrame(draw)
      else if (!playing && offFrame) { offFrame(); offFrame = null }
    }
    sync()
    const offSub = engine.subscribe(sync)
    return () => { offSub(); offFrame?.(); drawRef.current = null }
  }, [allEvents, analysis, id, t.hue])

  function addControl(chain) {
    const next = appendChainToTrack(code, t, '\n  ' + chain) ?? (code.slice(0, t.end) + '\n  ' + chain + code.slice(t.end))
    setCode(next)
    onLive?.()
  }

  return <div className="inlineCode" data-drop-track={id} style={{'--c': HUE[t.hue], width}}>
    <div className="inlineSide">
      <div className="row">
        <b>{t.name}</b>
        <button className={'playBlock' + (block === id ? ' on' : '')} aria-pressed={block === id} onClick={() => playTrack(id, song)}
          aria-label={(block === id ? 'Stop playing ' : 'Play just ') + t.name} title={block === id ? 'Back to the full mix (Esc)' : 'Play just this track, looping (⌘⇧↵)'}>
          <Icon name={block === id ? 'stop' : 'play'} size={13}/></button>
        <MenuButton label={'Add a control to ' + t.name} placement="bottom end"
          items={CONTROLS.map(([k, label]) => ({id: k, label, isDisabled: present.has(k)}))}
          onAction={k => { const c = CONTROLS.find(x => x[0] === k); if (c) addControl(c[2]) }}>
          <Icon name="plus" size={11}/>Control<Icon name="chevronDown" size={9}/>
        </MenuButton>
        {actions && <IconButton className="trackDelete" label={'Delete ' + t.name} tooltip="Delete track" shortcut="⌫" onPress={() => actions.deleteTrack(t)}><Icon name="trash" size={13}/></IconButton>}
      </div>
      <label>Level<input className="small" type="range" min={0} max={150} value={Math.round(gain * 100)}
        style={{'--fill-to': (gain / 1.5 * 100) + '%', '--tint': 'var(--c)'}}
        onChange={e => engine.setMix(id, {gain: e.target.valueAsNumber / 100})} onDoubleClick={() => engine.setMix(id, {gain: 1})}/><output>{Math.round(gain * 100)}%</output></label>
      <small style={{color: 'var(--label-3)', fontSize: 11}}>Drag numbers and notes in the code to change them.</small>
      {hasWidgets(text) && <ToggleButton className="widgetToggle" isSelected={showWidgets} onChange={setShowWidgets} label="Show sliders and scopes in the code"
        tooltip="Draw this track's slider() calls as faders and its scopes and piano rolls as live pictures, right in the code" shortcut="W"><Icon name="knobs" size={12}/>{showWidgets ? 'Hide' : 'Show'} sliders and scopes</ToggleButton>}
      <StepRow text={code.slice(t.start, t.end)} onChange={next => { setCode(code.slice(0, t.start) + next + code.slice(t.end)); onLive?.() }}/>
    </div>
    <div className="inlineMain">
      <Editor value={text} flash={edit} base={t.start} live={live} onRun={onRun} onLive={onLive} firstLine={lineOf(code, t.start)}
        label={t.name + ' code'} onFocus={() => onSelect(id)} track={id} song={song}
        onChange={next => setCode(code.slice(0, t.start) + next + code.slice(t.end))}/>
      <div className="plots" style={{'--c': HUE[t.hue]}}>
        <canvas ref={roll} className="roll" style={{'--c': HUE[t.hue], touchAction: 'none', cursor: 'ew-resize'}} aria-label={t.name + ' piano roll: drag to move the playhead, hover a note to find it in the code'}
          onPointerMove={rollMove} onPointerDown={rollDown} onPointerUp={rollUp} onPointerCancel={rollUp} onPointerLeave={rollLeave}/>
        <canvas ref={scope} style={{'--c': HUE[t.hue]}} aria-label={t.name + ' waveform'}/>
      </div>
    </div>
    <RackUnits t={t} theme={HUE[t.hue]}/>
  </div>
}
