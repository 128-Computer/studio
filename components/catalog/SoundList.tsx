'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import type {Bank} from '../../lib/server/directories'
import Icon from '../Icon'
import SearchField from '../ui/SearchField'
import CopyCode from './CopyCode'
import css from './catalog.module.css'

type Sound = Bank['sounds'][number]

function SoundRow({bank, sound, active, play, stop}: {
  bank: Bank, sound: Sound, active: string, play: (src: string) => void, stop: () => void
}) {
  const [index, setIndex] = useState(0)
  const {short, files, notes, seconds, role} = sound
  const playing = active === files[index]
  const call = notes ? 'note("' + notes[index].toLowerCase() + '").' + sound.call
    : index ? sound.call.replace('s("' + short + '"', 's("' + short + ':' + index + '"') : sound.call
  const name = bank.name + ' ' + short
  return <li className={css.row}>
    <button className={css.play} aria-label={(playing ? 'Stop ' : 'Play ') + name}
      aria-pressed={playing} onClick={() => playing ? stop() : play(files[index])}>
      <Icon name={playing ? 'stop' : 'play'} size={13}/>
    </button>
    <div className={css.instrument}>
      <strong>{short}</strong>
      <small>{role}{seconds != null && ' · ' + seconds + 's'}</small>
    </div>
    <div className={css.variant}>
      {files.length > 1 && <select className={css.select} aria-label={name + (notes ? ' note' : ' variant')} value={index}
        onChange={e => { if (playing) stop(); setIndex(Number(e.target.value)) }}>
        {files.map((_, i) => <option key={i} value={i}>{notes?.[i] ?? 'Take ' + (i + 1)}</option>)}
      </select>}
    </div>
    <code className={css.call}>{call}</code>
    <CopyCode key={call} name={name} code={bank.uses + '\n' + call}/>
  </li>
}

export default function SoundList({banks, single = false}: {banks: Bank[], single?: boolean}) {
  const [query, setQuery] = useState('')
  const [pack, setPack] = useState('')
  const [role, setRole] = useState('')
  const [active, setActive] = useState('')
  const [error, setError] = useState('')
  const player = useRef<HTMLAudioElement>(null)

  function stop() {
    const audio = player.current
    if (audio) {
      player.current = null
      audio.onended = audio.onerror = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    setActive('')
    setError('')
  }
  useEffect(() => {
    window.addEventListener('pagehide', stop)
    return () => { window.removeEventListener('pagehide', stop); stop() }
  }, [])

  function play(src: string) {
    stop()
    const audio = new Audio()
    player.current = audio
    setActive(src)
    const failed = () => {
      if (player.current !== audio) return
      stop()
      setError('Couldn’t play this sample. Try another recording.')
    }
    audio.onended = stop
    audio.onerror = failed
    audio.src = src
    audio.play().catch(failed)
  }

  const roles = [...new Set(banks.flatMap(b => b.sounds.map(s => s.role)))].sort()
  const words = query.toLowerCase().trim().split(/\s+/)
  const groups = banks.filter(b => !pack || b.id === pack).map(bank => {
    const matches = bank.sounds.filter(s => {
      if (role && s.role !== role) return false
      const text = [bank.name, bank.id, s.name, s.call, s.source, ...s.tags].join(' ').toLowerCase()
      return words.every(word => text.includes(word))
    })
    return {bank, matches}
  }).filter(g => g.matches.length)
  return <>
    <div className={css.tools}>
      <SearchField className={css.search} label="Search sounds" value={query} onChange={value => { stop(); setQuery(value) }}/>
      {!single && <select className={css.select} aria-label="Sound pack" value={pack} onChange={e => { stop(); setPack(e.target.value) }}>
        <option value="">All packs</option>
        {banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>}
      <select className={css.select} aria-label="Sound role" value={role} onChange={e => { stop(); setRole(e.target.value) }}>
        <option value="">All roles</option>
        {roles.map(r => <option key={r} value={r}>{r}</option>)}
      </select>
      {error && <p className={css.note} role="alert">{error}</p>}
    </div>
    {!groups.length && <p className={css.note} role="status">No sounds match. <button className={css.textButton} onClick={() => { setPack(''); setQuery(''); setRole('') }}>Clear filters</button></p>}
    {groups.map(({bank, matches}) => <section key={bank.id} className={css.pack}>
      <h2 className={css.packHead}>{single ? 'Samples' : <a href={'/sounds/' + bank.id}>{bank.name}<Icon name="chevronDown" size={13}/></a>}<small>{matches.length} {matches.length === 1 ? 'sound' : 'sounds'}</small></h2>
      <ul className={css.list}>{matches.map(s => <SoundRow key={s.name} bank={bank} sound={s} active={active} play={play} stop={stop}/>)}</ul>
    </section>)}
  </>
}
