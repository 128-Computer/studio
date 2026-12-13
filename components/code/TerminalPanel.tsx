'use client'
import {useEffect, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {lookup, lookupCommands} from '../../lib/strudelReference'
import Icon from '../Icon'
import {Button, IconButton} from '../ui'

const HELP = `Commands
  play · pause · stop          transport
  seek <bar>                   jump to a bar, e.g. seek 65
  section <name>               jump to a section
  loop [off]                   loop the current section
  bpm <n>                      change the tempo in code
  solo|mute|unmute <track>     mixer, e.g. solo kick
  reset                        clear solo and mute
  tracks                       list tracks
  capabilities · docs strudel  runtime and reference links
  methods <query>              search Strudel and plugin functions
  describe <name>              read parameters and an example
  instruments <query>          search sounds and see exact calls
  analyze [from to] [tracks]   check the score, e.g. analyze 1 8 kick bass
  conflicts [from to]          likely masking and drum smears, ranked
  check <id>                   render that finding's stems and measure them
  songs · open <song>          browse the library
  run · revert · save · copy   work with the source
  clear                        clear this log`

// A small command line for driving the studio by keyboard, shown as a panel
// at the bottom of the Code view (⌘4). Discovery is shared with folder agents.
export default function TerminalPanel({code, api, onClose, focusKey}) {
  const [log, setLog] = useState([{kind: 'out', text: `${api.meta.title} · ${api.tracks.length} tracks · ${api.meta.bars} bars. Type help for commands.`}])
  const [input, setInput] = useState('')
  const [history, setHistory] = useState([])
  const [cursor, setCursor] = useState(-1)
  const logRef = useRef(null), inputRef = useRef(null)
  useEffect(() => { logRef.current?.scrollTo(0, 1e9) }, [log])
  useEffect(() => { if (focusKey) inputRef.current?.focus() }, [focusKey])

  const print = (text, kind = 'out') => setLog(l => [...l.slice(-300), {kind, text}])
  const findTrack = q => api.tracks.find(t => t.id === q || t.name.toLowerCase() === q.toLowerCase()) ?? api.tracks.find(t => t.id.startsWith(q.toLowerCase()))

  async function exec(line) {
    const [cmd, ...rest] = line.trim().split(/\s+/)
    const arg = rest.join(' ')
    if (lookupCommands.includes(cmd.toLowerCase())) {
      const r = await lookup(window.oneTwentyEight, cmd.toLowerCase(), arg)
      if (r.items) return print([r.items.length + ' of ' + r.total, ...r.items.map(item =>
        [item.uses, item.call ?? item.name, item.description ?? item.source].filter(Boolean).join(' · '))].join('\n'))
      return print(r.name ? [r.uses, r.name + '(' + r.params.join(', ') + ')', r.description, r.example].filter(Boolean).join('\n') : JSON.stringify(r, null, 2))
    }
    switch ((cmd ?? '').toLowerCase()) {
      case '': return
      case 'help': case '?': return print(HELP)
      case 'analyze': {
        const r = await window.oneTwentyEight.analyze({from: rest.length ? Number(rest[0]) : 1, to: rest[1] ? Number(rest[1]) : undefined,
          tracks: rest.length > 2 ? rest.slice(2) : undefined, limit: 3})
        const {harmony: h, momentum: m, collisions: c} = r
        return print([
          `Bars ${r.from}–${r.to} · ${r.bpm} BPM · ${r.attacks} scheduled attacks · ${r.events} events`,
          `${c.count} cross-track pairs within ${c.withinMs} ms. Positive offsets mean the second track is later.`,
          ...c.pairs.slice(0, 2).map(p => `  ${p.tracks.join(' / ')} ×${p.count} · first at bar ${p.examples[0].bar}, beat ${p.examples[0].beat} (${p.examples[0].offsetMs} ms)`),
          h.available ? `${h.pitchedNotes} pitched notes · ${h.carriedNotes} held from earlier bars · ${h.closeIntervals} close intervals · ${h.unisons} unisons · ${h.heldAcrossChanges} held across chord changes`
            : 'Harmony unavailable. This range exposes no pitches.',
          ...h.overlaps.slice(0, 1).map(o => `  Bar ${o.bar}, beat ${o.beat} · ${o.tracks.join(' / ')} · MIDI ${o.notes.join(' / ')} for ${o.ms} ms`),
          ...(r.groove.tracks.length <= 3 ? ['Grid offset · ' + r.groove.tracks.map(t => t.track + ' ' + (t.medianMs == null ? '–' : t.medianMs + ' ms')).join(' · ')] : []),
          ...m.phrases.map(p => `Bars ${p.from}–${p.to} · ${p.attacksPerBar} attacks/bar · ${p.layers} layers` +
            (p.similarityPct == null ? '' : ` · ${p.similarityPct}% rhythm shared with previous phrase`)),
          ...m.transitions.map(t => `Bar ${t.bar} · ${t.section ?? 'Layer change'} · in ${t.entering.join(', ') || '–'} · out ${t.leaving.join(', ') || '–'}`),
          ...r.samples.unresolved.map(s => 'Unregistered sound · ' + s),
          'Summary only. Narrow the range to inspect a phrase, then check it by ear.',
        ].join('\n'))
      }
      case 'conflicts': {
        const r = await window.oneTwentyEight.conflicts({from: rest.length ? Number(rest[0]) : 1, to: rest[1] ? Number(rest[1]) : undefined, inspect: rest.includes('inspect')})
        if (!r.findings.length) return print(`Bars ${r.from}–${r.to} · nothing flagged from the score or measured samples. Still listen to the busiest bars.`)
        return print([
          `Bars ${r.from}–${r.to} · ${r.findings.length} to check, strongest first`,
          ...r.findings.flatMap(f => [
            `${f.id} · ${f.strength} · ${f.kind} · ${f.tracks.join(' / ')} · bar ${f.first.bar}, beat ${f.first.beat}${f.count > 1 ? ` (+${f.count - 1} more, bars ${f.bars.slice(0, 6).join(', ')})` : ''}`,
            `   ${f.reason}`,
            `   Try ${f.tryThis}`,
          ]),
          ...(r.unknown ? ['Pitch unknown · ' + r.unknown.tracks.join(', ')] : []),
          ...(r.sources.hint ? [r.sources.hint] : []),
          'Estimates. check <id> measures stems; then listen.',
        ].join('\n'))
      }
      case 'check': {
        const r = await window.oneTwentyEight.checkConflict(rest.length >= 4 ? {from: Number(rest[0]), to: Number(rest[1]), tracks: rest.slice(2, 4)} : rest[0])
        return print([
          `Bars ${r.from}–${r.to} · ${r.tracks.join(' / ')} · rendered before the master`,
          'Levels · ' + Object.entries(r.levelsDb).map(([k, v]) => k + ' ' + v + ' dB').join(' · '),
          'Shared bands · ' + (r.sharedBands.map(b => b.hz + ' Hz').join(', ') || 'none within 6 dB'),
          ...r.maskedBands.slice(0, 3).map(b => `${b.under} is ${b.byDb} dB under at ${b.hz} Hz`),
          `Transients within 25 ms · ${r.transientOverlaps.length}`,
          `Summed vs separate · ${r.sumVsSeparateDb.full} dB full · ${r.sumVsSeparateDb.under250Hz} dB under 250 Hz (negative cancels)`,
          'Now hear the passage.',
        ].join('\n'))
      }
      case 'play': await engine.play(); return print('playing', 'ok')
      case 'pause': engine.pause(); return print('paused')
      case 'stop': engine.stop(); return print('stopped')
      case 'seek': case 'goto': {
        const bar = Number(arg)
        if (!bar) return print('usage: seek <bar>', 'bad')
        engine.seek(bar - 1); return print('bar ' + bar, 'ok')
      }
      case 'section': {
        const s = api.meta.sections.find(x => x.name.toLowerCase().startsWith(arg.toLowerCase()))
        if (!s) return print('sections: ' + api.meta.sections.map(x => x.name).join(', '), 'bad')
        engine.seek(s.bar); return print(`${s.name} · bar ${s.bar + 1}`, 'ok')
      }
      case 'loop':
        if (arg === 'off') { engine.setLoop(null); return print('loop off') }
        api.toggleLoop(); return print(engine.getState().loop ? 'looping' : 'loop off', 'ok')
      case 'bpm': {
        const n = Number(arg)
        if (!n) return print('tempo is ' + api.meta.bpm + ' bpm')
        api.setBpm(n); return print('tempo ' + n + ' bpm', 'ok')
      }
      case 'solo': case 'mute': case 'unmute': {
        const t = findTrack(arg)
        if (!t) return print('no track named "' + arg + '"', 'bad')
        const m = engine.getState().mix[t.id] ?? {}
        if (cmd === 'solo') engine.setMix(t.id, {solo: !m.solo})
        else engine.setMix(t.id, {mute: cmd === 'mute'})
        return print(`${cmd} ${t.name}`, 'ok')
      }
      case 'reset': engine.clearSolo(); return print('mixer reset', 'ok')
      case 'tracks': {
        const mix = engine.getState().mix
        return print(api.tracks.map(t => {
          const m = mix[t.id] ?? {}
          const flags = [t.muted || m.mute ? 'muted' : '', m.solo ? 'solo' : '', m.gain != null && m.gain !== 1 ? Math.round(m.gain * 100) + '%' : ''].filter(Boolean).join(' ')
          return `  ${t.id.padEnd(16)}${flags}`
        }).join('\n'))
      }
      case 'songs': case 'ls':
        return print(api.songs.map(s => `  ${s.slug.padEnd(20)}${s.title} · ${s.genre} · ${s.bpm}`).join('\n'))
      case 'open': {
        const s = api.songs.find(x => x.slug === arg || x.title.toLowerCase() === arg.toLowerCase()) ?? api.songs.find(x => x.slug.startsWith(arg))
        if (!s) return print('no song "' + arg + '"', 'bad')
        api.open(s.slug); return print('opened ' + s.title, 'ok')
      }
      case 'run': case 'eval': { const ok = await api.run(); return print(ok ? 'evaluated' : 'error, see banner', ok ? 'ok' : 'bad') }
      case 'revert': api.revert(); return print('reverted', 'ok')
      case 'save': await api.save(); return print('saved', 'ok')
      case 'copy': await api.copy(); return print('copied ' + code.length + ' characters', 'ok')
      case 'clear': return setLog([])
      default: return print(`unknown command "${cmd}". Type help.`, 'bad')
    }
  }

  function key(e) {
    if (e.key === 'Enter') {
      const line = input
      setInput(''); setCursor(-1)
      if (line.trim()) setHistory(h => [line, ...h.filter(x => x !== line)].slice(0, 50))
      print(line, 'in')
      exec(line).catch(err => print(String(err.message ?? err), 'bad'))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const n = Math.min(history.length - 1, cursor + 1)
      if (n >= 0) { setCursor(n); setInput(history[n]) }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      const n = cursor - 1
      setCursor(n); setInput(n >= 0 ? history[n] : '')
    }
  }

  return <section className="console" aria-label="Terminal">
    <div className="consoleHead">
      <Icon name="terminal" size={14}/>Terminal<span className="grow"/>
      <Button variant="quiet" small onPress={() => setLog([])}>Clear</Button>
      <IconButton label="Hide terminal" shortcut="⌘ 4" placement="top end" onPress={onClose}><Icon name="close" size={14}/></IconButton>
    </div>
    <div className="consoleLog" ref={logRef}>{log.map((l, i) => <div key={i} className={l.kind}>{l.text}</div>)}</div>
    <label className="prompt"><span>128</span><input ref={inputRef} value={input} onChange={e => setInput(e.target.value)} onKeyDown={key} placeholder="help" spellCheck={false} aria-label="Command"/></label>
  </section>
}
