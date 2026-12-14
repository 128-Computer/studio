'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useState} from 'react'
import type {Plugin} from '../../lib/server/directories'
import type {PluginManifest} from '../../lib/contracts'
import {matchesPlugin, PLUGIN_ROLES, pluginMethods} from '../../lib/extensions/manifest'
import PluginReview from '../plugins/PluginReview'
import {SegmentedControl} from '../ui'
import SearchField from '../ui/SearchField'
import Img from '../ui/Img'
import css from './catalog.module.css'

const GRID_SIZES = '(max-width: 700px) calc(100vw - 32px), 454px'

type Folder = {name: string, plugins: (PluginManifest & {state: string})[], onReview: (id: string) => void}

export default function PluginList({plugins, folder}: {plugins: Plugin[], folder?: Folder}) {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('all')
  const show = (p: PluginManifest) => matchesPlugin(p, query) && (role === 'all' || pluginMethods(p, role).length > 0)
  const shown = plugins.filter(show)
  const local = folder?.plugins.filter(show) ?? []
  return <>
    <div className={css.tools}>
      <SegmentedControl className="segmented" label="Plugin type" value={role} onChange={setRole}
        items={PLUGIN_ROLES}/>
      <SearchField className={css.search} label="Search plugins" value={query} onChange={setQuery}/>
    </div>
    {local.length > 0 && <section className={css.folder} aria-label="Folder plugins">
      <h3>{folder.name}</h3>
      <div className={css.grid}>
        {local.map(p => <div key={p.id}>
          <h2>{p.name}</h2>
          {p.description && <p>{p.description}</p>}
          <code>// @uses {p.id}</code>
          {p.state !== 'allowed' && <PluginReview plugin={p} onReview={folder.onReview}/>}
        </div>)}
      </div>
    </section>}
    <div className={css.grid + ' ' + css.cards}>
      {shown.map((p, i) => <a key={p.id} href={'/plugins/' + p.id}>
        {p.preview && <Img className={css.thumb} src={p.preview.src} srcSet={p.preview.srcSet} sizes={GRID_SIZES}
          width={p.preview.width} height={p.preview.height} style={{aspectRatio: '3 / 1'}} priority={i < 2}/>}
        <h2>{p.name}</h2>
        <p>{p.description}</p>
      </a>)}
    </div>
    {!local.length && !shown.length && <p className={css.note} role="status">No plugins match. <button className={css.textButton} onClick={() => setQuery('')}>Clear search</button></p>}
  </>
}
