'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useState} from 'react'
import type {Plugin} from '../../lib/server/directories'
import SearchField from '../ui/SearchField'
import Img from '../ui/Img'
import css from './catalog.module.css'

const GRID_SIZES = '(max-width: 700px) calc(100vw - 32px), 454px'

export default function PluginList({plugins}: {plugins: Plugin[]}) {
  const [query, setQuery] = useState('')
  const shown = plugins.filter(p => [p.id, p.name, p.description, p.author, ...(p.tags ?? []), ...Object.values(p.provides ?? {}).flat()]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <div className={css.tools}>
      <SearchField label="Search plugins" value={query} onChange={setQuery}/>
    </div>
    <div className={css.grid}>
      {shown.map((p, i) => <a key={p.id} href={'/plugins/' + p.id}>
        {p.preview && <Img className={css.thumb} src={p.preview.src} srcSet={p.preview.srcSet} sizes={GRID_SIZES}
          width={p.preview.width} height={p.preview.height} style={{aspectRatio: '3 / 1'}} priority={i < 2}/>}
        <h2>{p.name} <span aria-hidden="true">→</span></h2>
        <p>{p.description}</p>
      </a>)}
    </div>
    {!shown.length && <p role="status">No plugins match. <button onClick={() => setQuery('')}>Clear search</button></p>}
  </>
}
