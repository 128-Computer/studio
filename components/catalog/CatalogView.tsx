'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useState} from 'react'
import type {Bank, Plugin} from '../../lib/server/directories'
import {useFolder, reviewFolderPlugin} from '../../lib/storage/folder'
import PluginList from './PluginList'
import SoundList from './SoundList'
import css from './catalog.module.css'

const cache: {plugins?: Promise<Plugin[]>, sounds?: Promise<Bank[]>} = {}
const load = <T,>(url: string): Promise<T> => fetch(url).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() })

export default function CatalogView({kind, initial}: {kind: 'plugins' | 'sounds', initial?: unknown[]}) {
  const folder = useFolder()
  const [data, setData] = useState<{plugins?: Plugin[], sounds?: Bank[], error?: boolean}>(initial ? {[kind]: initial} : {})
  useEffect(() => {
    if (initial) return
    let on = true
    const p = kind === 'plugins' ? (cache.plugins ??= load<Plugin[]>('/plugins.json')) : (cache.sounds ??= load<Bank[]>('/sound-banks.json'))
    p.then(v => on && setData({[kind]: v}), () => { delete cache[kind]; if (on) setData({error: true}) })
    return () => { on = false }
  }, [kind, initial])
  if (data.error) return <p className="empty">Couldn’t load {kind}. <a href={'/' + kind}>Open the {kind} page</a>.</p>
  return <div className={css.inShell}>
    {kind === 'plugins'
      ? data.plugins ? <PluginList plugins={data.plugins} folder={{name: folder.name, plugins: folder.plugins, onReview: reviewFolderPlugin}}/> : <div className={css.grid} aria-busy="true">{Array.from({length: 6}, (_, i) => <div key={i} className={css.skeletonCard} data-skeleton=""/>)}</div>
      : data.sounds ? <SoundList banks={data.sounds}/> : <div aria-busy="true">{Array.from({length: 10}, (_, i) => <div key={i} className={css.skeletonRow} data-skeleton=""/>)}</div>}
  </div>
}
