'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import Icon from '../../components/Icon'
import {createShow, INITIAL_CONTROLS, PALETTES, SCENES} from '../../lib/stage/show'
import {bindPlaybackSpace} from '../../lib/audio/playbackSpace'
import {LiveCode} from '../../lib/stage/liveCode'
import './stage.css'

const SHORTCUTS = '1234567890-='
const KEYS = [
  ['1–9 0 - =', 'Scenes'], ['← →', 'Previous / next'], ['A', 'Auto VJ'], ['Space', 'Play / pause'],
  ['L', 'Live code'], ['C', 'Next colours'], ['M', 'Mix controls'], ['T', 'Text on / off'], ['I', 'Invert'],
  ['B', 'Blackout (hold)'], ['S', 'Strobe (hold)'], ['X', 'Flash'], ['F', 'Full screen'],
  ['H', 'Hide controls'], ['?', 'Shortcuts'],
]
const COLOURS = ['Indigo', 'Crimson', 'Glacier', 'Acid', 'Ember', 'Candy', 'Steel', 'Mint']
type Panel = 'mix' | 'help' | null
type Show = ReturnType<typeof createShow>
type Transport = ReturnType<Show['state']>

function Swatches({palette}: {palette: number[][]}) {
  return <span className="swatches">{palette.map((rgb, i) =>
    <i key={i} style={{background: 'rgb(' + rgb.map(v => Math.round(255 * v)).join(' ') + ')'}}/>)}</span>
}

async function fullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}

export default function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const native = useRef<HTMLCanvasElement>(null)
  const [strudel, setStrudel] = useState(false)
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    if (!window.opener || !/^128-stage-[a-z0-9]+$/.test(window.name)) return
    let frame = 0, timer = 0
    const draw = () => {
      let view
      try { view = window.opener?.[Symbol.for('128.studio.runtime')]?.visuals } catch {}
      setAvailable(!!view)
      if (view && strudel && native.current) {
        view.paint(native.current)
        frame = requestAnimationFrame(draw)
      } else timer = window.setTimeout(draw, 350)
    }
    draw()
    return () => { cancelAnimationFrame(frame); clearTimeout(timer) }
  }, [strudel])
  const [code, setCode] = useState(false)
  const toggleCode = useRef<() => void>(() => {})
  const show = useRef<Show>(null)
  const command = useRef<(type: 'play' | 'seek', bar?: number) => void>(() => {})
  const [state, setState] = useState(INITIAL_CONTROLS)
  const [awake, setAwake] = useState(true)
  const [hidden, setHidden] = useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [cue, setCue] = useState<number | null>(null)
  const [full, setFull] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [transport, setTransport] = useState<Transport>({bar: 1, bars: 0, bpm: 0, section: '', song: '', connected: false, playing: false})
  const toggle = (name: Panel) => { setHidden(false); setPanel(p => p === name ? null : name) }
  const expand = () => fullscreen().catch(() => setError('Use the browser’s full-screen command on this display.'))

  useEffect(() => {
    document.title = 'Visuals · 128.computer'
    const el = canvas.current
    const liveCode = new LiveCode()
    let s: Show
    try { s = show.current = createShow(el, {onState: setState, liveCode}) }
    catch (e) { setError(e.message); return }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { s.speed(.5); s.response(.5); s.auto(false) }

    const c = new BroadcastChannel('128-stage')
    // A pop-out follows its opener. A standalone display discovers active
    // studios without asking every idle tab to stream its analyser.
    const popup = !!window.opener && /^128-stage-[a-z0-9]+$/.test(window.name)
    let studioId: string | undefined
    let latestStart = 0
    let playTimer: ReturnType<typeof setTimeout> | undefined
    let previous: Transport

    const update = () => {
      const t = s.state()
      if (previous?.bar === t.bar && previous.bars === t.bars && previous.bpm === t.bpm &&
          previous.section === t.section && previous.song === t.song && previous.connected === t.connected && previous.playing === t.playing) return
      if (t.playing) { clearTimeout(playTimer); playTimer = undefined; setNotice('') }
      previous = t
      setTransport(t)
    }
    const send = (type: string, bar?: number) => c.postMessage({type, studioId, bar})
    const requestCode = (refresh = false) => {
      if (popup && studioId) window.opener?.postMessage({type: 'stage-code', studioId, enabled: liveCode.enabled, refresh}, location.origin)
    }
    const detach = () => {
      clearTimeout(playTimer)
      playTimer = undefined
      studioId = undefined
      latestStart = 0
      s.disconnect()
      liveCode.score.load('', [])
      liveCode.clear()
      setCue(null)
      setNotice('')
      update()
    }
    const follow = (id: string) => {
      if (studioId !== id) {
        detach()
        studioId = id
        send('hello')
        if (liveCode.enabled) requestCode(true)
      }
    }
    toggleCode.current = () => {
      liveCode.toggle(!liveCode.enabled)
      setCode(liveCode.enabled)
      requestCode(true)
    }
    const score = (e: MessageEvent) => {
      if (!popup || e.origin !== location.origin || e.source !== window.opener) return
      if (e.data?.type === 'stage-linked') {
        follow(e.data.studioId)
        return
      }
      if (!liveCode.enabled || e.data?.type !== 'stage-score' || e.data.studioId !== studioId) return
      const {source, tracks, reset, strikes} = e.data
      if (reset || source !== undefined) liveCode.clear()
      if (source !== undefined) liveCode.score.load(source, tracks)
      liveCode.score.receive(strikes)
    }
    window.addEventListener('message', score)
    const blocked = () => { playTimer = undefined; setNotice('Press Play in 128 Computer to enable audio') }
    command.current = (type, bar) => {
      const t = s.state()
      if (!studioId || !t.connected) return
      if (type === 'seek') { send(type, bar); return }
      // The owner knows about pending starts and scrub restarts before the
      // display receives its next audio frame. Toggle there exactly once.
      send('toggle')
      setNotice('')
      if (playTimer) { clearTimeout(playTimer); playTimer = undefined }
      else if (!t.playing) playTimer = setTimeout(blocked, 4500)
    }
    c.onmessage = ({data}) => {
      if (!data?.studioId) return
      if (data.type === 'offer' && !popup) {
        if (!studioId || data.playing && (data.started > latestStart || !s.state().playing && data.started === latestStart)) {
          follow(data.studioId)
          latestStart = data.playing ? data.started : 0
        }
        return
      }
      if (data.studioId !== studioId) return
      if (data.type === 'idle') { detach(); return }
      if (data.type === 'blocked') { clearTimeout(playTimer); blocked(); return }
      if (data.type !== 'audio') return
      s.feed(data)
      update()
    }
    function link() {
      if (studioId && !s.state().connected) detach()
      if (popup) window.opener?.postMessage({type: 'stage-link'}, location.origin)
      else if (!studioId || !s.state().playing) send('discover')
      if (studioId) {
        send('ping')
        if (liveCode.enabled) requestCode()
      }
    }
    link()
    const ping = setInterval(link, 1000)

    let timer: ReturnType<typeof setTimeout>
    const wake = () => { setAwake(true); clearTimeout(timer); timer = setTimeout(() => setAwake(false), 3200) }
    const unbindSpace = bindPlaybackSpace(() => { command.current('play'); wake() })
    function down(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLInputElement && ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
      const k = e.key.toLowerCase()
      if (e.key === 'Tab') { setHidden(false); wake(); return }
      if (e.key === 'ArrowRight') s.next(1)
      else if (e.key === 'ArrowLeft') s.next(-1)
      else if (e.repeat) return
      else if (SHORTCUTS.includes(k)) s.scene(SHORTCUTS.indexOf(k))
      else if (k === 'a') s.auto()
      else if (k === 'l') toggleCode.current()
      else if (k === 's') s.strobe(true)
      else if (k === 'b') s.blackout(true)
      else if (k === 'x') s.flash()
      else if (k === 'i') s.invert()
      else if (k === 'c') s.palette()
      else if (k === 't') s.text()
      else if (k === 'm') toggle('mix')
      else if (k === 'f') expand()
      else if (k === 'h') {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        setPanel(null); setHidden(h => !h)
      }
      else if (k === '?' || k === '/') toggle('help')
      else if (k === 'escape') { setHidden(false); setPanel(null) }
      else return
      e.preventDefault()
      wake()
    }
    function up(e: KeyboardEvent) {
      const k = e.key.toLowerCase()
      if (k === 's') s.strobe(false)
      if (k === 'b') s.blackout(false)
    }
    const release = () => { s.strobe(false); s.blackout(false) }
    const onFull = () => setFull(!!document.fullscreenElement)
    const lost = () => { s.stop(); setError('Graphics interrupted. Reload the visuals window to reconnect.') }
    el.addEventListener('webglcontextlost', lost)
    addEventListener('blur', release)
    document.addEventListener('fullscreenchange', onFull)
    addEventListener('pointermove', wake); addEventListener('pointerdown', wake)
    addEventListener('focusin', wake)
    addEventListener('keydown', down); addEventListener('keyup', up)
    wake()
    return () => {
      unbindSpace()
      window.removeEventListener('message', score)
      if (liveCode.enabled) { liveCode.toggle(false); requestCode() }
      s.stop(); clearTimeout(playTimer); clearTimeout(timer); clearInterval(ping); c.close()
      el.removeEventListener('webglcontextlost', lost)
      removeEventListener('blur', release)
      removeEventListener('pointermove', wake); removeEventListener('pointerdown', wake)
      removeEventListener('focusin', wake)
      removeEventListener('keydown', down); removeEventListener('keyup', up)
      document.removeEventListener('fullscreenchange', onFull)
    }
  }, [])

  const {playing, connected, bar, bars, bpm, song, section} = transport
  const position = cue ?? Math.min(bar, bars)
  const active = !hidden && (awake || panel || !!notice || !connected)
  return <div className={'stage' + (active ? ' awake' : '') + (hidden ? ' clean' : '')}>
    <canvas ref={canvas} aria-label={code ? "Audio-reactive visuals with live song code" : "Audio-reactive visuals"} onDoubleClick={expand}
      onPointerDown={() => { setHidden(false); setPanel(null) }}/>
    {available && strudel && <canvas ref={native} aria-label="Song visuals" width={1280} height={720}
      style={{position: 'absolute', inset: 0, background: 'black', pointerEvents: 'none'}}/>}
    {error && <div className="stageError" role="alert">{error}
      <button onClick={() => location.reload()}>Reload</button></div>}
    <div className="showBar" hidden={!!error && !show.current} role="group" aria-label="Visuals controls"
      onPointerUp={e => (e.target as Element).closest<HTMLElement>('button, input')?.blur()}>
      {panel && <section className="stagePanel" aria-label={panel === 'mix' ? 'Visual mix' : 'Keyboard shortcuts'}>
        <header><b>{panel === 'mix' ? 'Visual mix' : 'Keyboard shortcuts'}</b>
          <button aria-label="Close" onClick={() => setPanel(null)}><Icon name="close" size={14}/></button></header>
        {panel === 'help' ? <div className="stageKeys">{KEYS.map(([k, label]) =>
          <div key={k}><kbd>{k}</kbd>{label}</div>)}</div> : <>
          <div className="palettes">{PALETTES.map((p, i) =>
            <button key={i} aria-pressed={state.palette === p} onClick={() => show.current.palette(i)}
              aria-label={COLOURS[i]} title={COLOURS[i]}><Swatches palette={p}/></button>)}</div>
          <label>Motion<input aria-label="Motion" type="range" min=".25" max="2" step=".05" value={state.speed} style={{'--fill-to': (state.speed - .25) / 1.75 * 100 + '%'}}
            onChange={e => show.current.speed(e.target.valueAsNumber)}/><output>{state.speed.toFixed(2)}×</output></label>
          <label>Response<input aria-label="Response" type="range" min="0" max="2" step=".05" value={state.response} style={{'--fill-to': state.response * 50 + '%'}}
            onChange={e => show.current.response(e.target.valueAsNumber)}/><output>{Math.round(state.response * 100)}%</output></label>
          <div className="stageEffects">
            <button aria-pressed={state.text} onClick={() => show.current.text()}>Text</button>
            <button aria-pressed={state.invert} onClick={() => show.current.invert()}>Invert</button>
            <button aria-pressed={state.flashes} onClick={() => show.current.flashes()} title="Allow automatic flashes and strobe bursts">Auto flash</button>
            <button onClick={() => show.current.resetMix()}>Reset</button>
          </div>
        </>}
      </section>}
      <div className="stageDeck">
        <div className="showTransport">
          {connected ? <button className="play" onClick={() => command.current('play')} aria-label={playing ? 'Pause' : 'Play'} title="Play / pause (Space)">
            <Icon name={playing ? 'pause' : 'play'} size={15}/>
          </button> : <span className="stageLogo">128</span>}
          <div className="now">
            <b>{connected ? song || 'Untitled' : 'Visuals'}</b>
            <span title={notice || 'Controls the song in 128 Computer'}>{notice || (connected ? [playing ? 'Playing' : 'Paused', bpm + ' BPM', section].filter(Boolean).join(' · ') : 'Waiting for a song in 128 Computer')}</span>
          </div>
          {connected && bars > 0 && <div className="stageTimeline">
            <input aria-label="Song bar" type="range" min={1} max={bars} step={1} value={position}
              style={{'--fill-to': (position - 1) / Math.max(1, bars - 1) * 100 + '%'}}
              onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setCue(position) }}
              onLostPointerCapture={() => setCue(null)}
              onChange={e => {
                const next = e.target.valueAsNumber
                if (cue !== null) setCue(next)
                command.current('seek', next - 1)
              }}/>
            <span>Bar {position} <em>/ {bars}</em></span>
          </div>}
          {available && <button className="liveCode" aria-pressed={strudel} onClick={() => setStrudel(v => !v)}>Song visuals</button>}
          <button className="liveCode" aria-pressed={code} aria-label="Live code" aria-keyshortcuts="L"
            title="Project the playing song’s code (L)" onClick={() => toggleCode.current()}>
            <Icon name="code" size={17}/><span>Code</span>
          </button>
          <button className="auto" aria-pressed={state.auto} onClick={() => show.current.auto()} title="Change scenes automatically (A)">
            <span/>Auto
          </button>
          <button className="palette" onClick={() => show.current.palette()} aria-label="Next colours" title="Next colours (C)">
            <Swatches palette={state.palette}/>
          </button>
          <button aria-label="Mix" aria-expanded={panel === 'mix'} onClick={() => toggle('mix')} title="Visual mix (M)">
            <Icon name="knobs" size={16}/><span className="mixName">Mix</span>
          </button>
          <button aria-expanded={panel === 'help'} onClick={() => toggle('help')} aria-label="Keyboard shortcuts" title="Shortcuts (?)">
            <Icon name="keys" size={17}/>
          </button>
          <button onClick={expand} aria-label={full ? 'Exit full screen' : 'Full screen'} title="Full screen (F)">
            <Icon name={full ? 'contract' : 'expand'} size={16}/>
          </button>
        </div>
        <div className="scenes" role="group" aria-label="Scenes">
          {SCENES.map(({id, name}, i) => <button key={id} aria-label={name} aria-pressed={state.scene === i}
            aria-keyshortcuts={SHORTCUTS[i]} onClick={() => show.current.scene(i)}>
            <span className="scenePreview" style={{backgroundPosition: (i * 100 / (SCENES.length - 1)) + '% center'}}/>
            <span className="sceneName"><kbd>{SHORTCUTS[i]}</kbd>{name}</span>
          </button>)}
        </div>
      </div>
    </div>
  </div>
}
