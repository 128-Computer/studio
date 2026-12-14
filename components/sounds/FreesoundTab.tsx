// SPDX-License-Identifier: AGPL-3.0-or-later
'use client'
import {useEffect, useRef, useState} from 'react'
import {DURATIONS, LICENSES, FreesoundError, searchFreesound, licenseBadge, durationLabel, type FreesoundSound} from '../../lib/freesound'
import {freesoundSlug} from '../../lib/song/freesoundEdits'
import {toast} from 'sonner'
import Icon from '../Icon'
import {IconButton, Img, SearchField} from '../ui'

const PAGE = 20
const NO_REFERRER = {referrerPolicy: 'no-referrer'} as const

type State = {status: 'idle' | 'loading' | 'done' | 'error', results: FreesoundSound[], count: number, page: number, more: boolean, error?: string, unset?: boolean}
const IDLE: State = {status: 'idle', results: [], count: 0, page: 0, more: false}

export default function FreesoundTab({actions, onClose}) {
  const [query, setQuery] = useState('')
  const [duration, setDuration] = useState('any')
  const [license, setLicense] = useState('any')
  const [state, setState] = useState<State>(IDLE)
  const [playing, setPlaying] = useState<number | null>(null)
  const [names, setNames] = useState<Record<number, string>>({})
  const audio = useRef<HTMLAudioElement>(null)
  const request = useRef<AbortController | null>(null)

  function load(page: number) {
    const q = query.trim()
    request.current?.abort()
    if (!q) { setState(IDLE); return }
    const controller = new AbortController()
    request.current = controller
    setState(s => ({...(page === 1 ? IDLE : s), status: 'loading'}))
    searchFreesound(q, {duration, license, page, pageSize: PAGE}, controller.signal).then(r => {
      if (controller.signal.aborted) return
      setState(s => ({status: 'done', results: page === 1 ? r.results : [...s.results, ...r.results.filter(x => !s.results.some(y => y.id === x.id))], count: r.count, page, more: r.more}))
    }, e => {
      if (controller.signal.aborted || e?.name === 'AbortError') return
      const status = e instanceof FreesoundError ? e.status : 0
      setState(s => ({...s, status: 'error', error: e?.message ?? String(e), unset: status === 503 || status === 404}))
    })
  }

  useEffect(() => {
    const t = setTimeout(() => load(1), query.trim() ? 400 : 0)
    return () => clearTimeout(t)
  }, [query, duration, license]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { request.current?.abort(); audio.current?.pause() }, [])

  function toggle(s: FreesoundSound) {
    const el = audio.current
    if (!el) return
    if (playing === s.id) { el.pause(); setPlaying(null); return }
    el.pause()
    el.src = s.preview
    setPlaying(s.id)
    el.play().catch(() => setPlaying(p => p === s.id ? null : p))
  }

  async function add(s: FreesoundSound) {
    const name = await actions?.addFreesound?.(s)
    if (name) setNames(n => ({...n, [s.id]: name}))
  }

  function copy(s: FreesoundSound) {
    const text = `s("${names[s.id] ?? freesoundSlug(s.name, s.id)}")`
    navigator.clipboard?.writeText(text).then(() => toast.success(`Copied ${text}`), () => toast.error("Couldn't copy"))
  }

  const {status, results} = state
  return <>
    <div className="soundsPanelHead">
      <SearchField label="Search Freesound" value={query} onChange={setQuery}/>
      <a href="https://freesound.org" className="catalogLink" target="_blank" rel="noopener noreferrer" aria-label="Open Freesound in a new tab">Freesound ↗</a>
      <IconButton label="Close sounds" tooltip="Close" onPress={onClose}><Icon name="close" size={14}/></IconButton>
    </div>
    <div className="soundsPanelChips fsFilters">
      <select value={duration} onChange={e => setDuration(e.target.value)} aria-label="Length">
        {DURATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <select value={license} onChange={e => setLicense(e.target.value)} aria-label="Licence">
        {LICENSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </div>
    <div className="soundsPanelList">
      {status === 'error' && !results.length ? <p className="soundsPanelEmpty">{state.unset ? "Freesound search isn't set up on this site yet." : state.error}</p>
        : status === 'idle' ? <p className="soundsPanelEmpty">Search Freesound’s Creative Commons recordings, then add one to your song.</p>
        : status === 'loading' && !results.length ? <p className="soundsPanelEmpty">Searching Freesound…</p>
        : !results.length ? <p className="soundsPanelEmpty">Nothing on Freesound matches. Try another word or a wider length.</p>
        : <ul className="fsRows">
          {results.map(s => <li key={s.id} className={'fsRow' + (playing === s.id ? ' playing' : '')}>
            <button type="button" className="soundsPanelPlay" aria-label={`${playing === s.id ? 'Stop' : 'Play'} ${s.name}`} aria-pressed={playing === s.id} onClick={() => toggle(s)}>
              <Icon name={playing === s.id ? 'stop' : 'play'} size={12}/>
            </button>
            <div className="fsMain">
              <a className="fsName" href={s.url} target="_blank" rel="noopener noreferrer" title={s.name}>{s.name}</a>
              <small className="fsMeta">
                <span>{s.username}</span>
                <span className="soundLength">{durationLabel(s.duration)}</span>
                {s.license ? <a className="soundsPanelFlag" href={s.license} target="_blank" rel="noopener noreferrer" title={s.licenseName}>{licenseBadge(s.licenseName)}</a>
                  : <em className="soundsPanelFlag">{licenseBadge(s.licenseName)}</em>}
              </small>
              {s.waveform && <Img key={s.waveform} className="fsWave" src={s.waveform} {...NO_REFERRER}/>}
            </div>
            <div className="fsActions">
              <button type="button" className="soundsPanelAdd" aria-label={`Add ${s.name} to the song`} title="Add to song" onClick={() => add(s)}><Icon name="plus" size={12}/></button>
              <button type="button" className="soundsPanelAdd" aria-label={`Copy the call for ${s.name}`} title='Copy s("…")' onClick={() => copy(s)}><Icon name="copy" size={12}/></button>
            </div>
          </li>)}
        </ul>}
      {status === 'error' && results.length > 0 && <p className="soundsPanelEmpty">{state.error}</p>}
    </div>
    <div className="soundsPanelFoot">
      {state.more && results.length > 0 && <button type="button" disabled={status === 'loading'} onClick={() => load(state.page + 1)}>{status === 'loading' ? 'Loading…' : 'More'}</button>}
      <small>{results.length ? `${results.length} of ${state.count.toLocaleString()}` : ''}</small>
    </div>
    <audio ref={audio} preload="none" hidden {...NO_REFERRER} onEnded={() => setPlaying(null)} onError={() => setPlaying(null)}/>
  </>
}
