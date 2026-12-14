// SPDX-License-Identifier: AGPL-3.0-or-later
import {Slider, SliderThumb, SliderTrack} from 'react-aria-components'
import type {Song} from '../../lib/contracts'
import {formatTime, sectionAt} from '../../lib/song/parse'
import {enclosingBars, timeClip, type Selection} from '../../lib/video/range'
import {SegmentedControl} from '../ui'
import styles from './VideoSheet.module.css'

const units = [{id: 'bars', label: 'Bars'}, {id: 'seconds', label: 'Seconds'}]

export function clock(seconds: number) {
  const tenths = Math.round(seconds * 10)
  return formatTime(tenths / 10) + (tenths % 10 ? '.' + tenths % 10 : '')
}

type TrimProps = {
  song: Song, selection: Selection, setSelection: (next: Selection) => void,
  initial: Selection, loop: boolean, duration: number, limit: number, valid: boolean
}

export function ClipRange({song, selection, setSelection, initial, loop, duration, limit, valid}: TrimProps) {
  const {unit, from, to} = selection
  const bars = unit === 'bars'
  const per = 240 / song.bpm
  const step = bars ? 1 : .1
  const start = valid ? from : 0, end = valid ? to : limit
  const startTime = bars ? start * per : start
  const endTime = Math.min(duration, bars ? end * per : end)
  const name = (bar: number) => sectionAt(song, bar)?.name
  const first = name(bars ? start : startTime / per)
  const last = name((bars ? end : endTime / per) - 1e-7)
  const sections = song.sections.filter(s => s.bar >= 0 && s.bar * per < duration)

  function preset(key: string) {
    if (key === 'initial') return setSelection(initial)
    if (key.startsWith('section-')) {
      const i = Number(key.slice(8))
      return setSelection({unit: 'bars', from: sections[i].bar, to: sections[i + 1]?.bar ?? Math.min(song.bars, Math.ceil(duration / per))})
    }
    setSelection(timeClip(startTime, Number(key), duration))
  }

  return <div className={styles.trim}>
    <div className={styles.trimHead}>
      <SegmentedControl label="Range units" items={units} value={unit} onChange={id => {
        setSelection(id === 'bars'
          ? enclosingBars(startTime, endTime, per, Math.min(song.bars, Math.ceil(duration / per)))
          : timeClip(startTime, endTime - startTime, duration))
      }}/>
      <select aria-label="Select clip range" value="" onChange={e => preset(e.target.value)}>
        <option value="" disabled>Choose range…</option>
        <option value="initial">{loop ? 'Current loop' : 'From playhead'}</option>
        {[15, 30, 60].filter(n => n <= duration).map(n => <option key={n} value={n}>{n} seconds</option>)}
        {sections.length > 1 && <optgroup label="Sections">
          {sections.map((s, i) => <option key={i} value={'section-' + i}>{s.name} · Bar {s.bar + 1}</option>)}
        </optgroup>}
      </select>
    </div>
    <Slider aria-label="Clip range" className={styles.slider} minValue={0} maxValue={limit} step={step}
      value={[start, end]} onChange={([a, z]) => { if (a < z) setSelection({unit, from: a, to: z}) }}>
      <SliderTrack className={styles.track}>
        <div className={styles.ruler} aria-hidden>
          <div className={styles.selected} style={{left: start / limit * 100 + '%', width: (end - start) / limit * 100 + '%'}}/>
          {sections.map((s, i) => <span key={i} style={{left: s.bar * per / duration * 100 + '%',
            width: ((sections[i + 1]?.bar * per || duration) - s.bar * per) / duration * 100 + '%'}}><i>{s.name}</i><b>{bars ? s.bar + 1 : formatTime(s.bar * per)}</b></span>)}
        </div>
        <SliderThumb index={0} aria-label="Clip start" className={styles.handle}/>
        <SliderThumb index={1} aria-label="Clip end" className={styles.handle}/>
      </SliderTrack>
    </Slider>
    <div className={styles.fields}>
      <label>{bars ? 'First bar' : 'Start (s)'}<input type="number" min={bars ? 1 : 0} max={bars ? limit : limit - step} step={step}
        value={Number.isFinite(from) ? from + (bars ? 1 : 0) : ''}
        onChange={e => setSelection({...selection, from: e.target.valueAsNumber - (bars ? 1 : 0)})}/></label>
      <span>{valid ? clock(startTime) + ' – ' + clock(endTime) : 'Invalid range'}
        {valid && song.sections.length > 1 && <small>{first === last ? first : first + ' → ' + last}</small>}
      </span>
      <label>{bars ? 'Last bar' : 'End (s)'}<input type="number" min={step} max={limit} step={step}
        value={Number.isFinite(to) ? to : ''}
        onChange={e => setSelection({...selection, to: e.target.valueAsNumber})}/></label>
    </div>
  </div>
}
