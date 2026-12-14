// SPDX-License-Identifier: AGPL-3.0-or-later
import type {ReactNode} from 'react'
import Studio from '../studio/Studio'
import {listSongs} from '../../lib/server/library'
import css from './catalog.module.css'

type Props = {section: 'plugins' | 'sounds', title?: string, count: string, children?: ReactNode, data?: unknown[]}

// Plugins and sounds open inside the studio. The list comes from the studio's
// own view; a plugin or pack page shows its details there.
export default async function Catalog({section, title, count, children, data}: Props) {
  const name = section === 'plugins' ? 'Plugins' : 'Sounds'
  const page = title ? <div key={section + title} className={css.body + ' ' + css.shellBody}>
    <a href={'/' + section} className={css.shellBack}>← {name}</a>
    <h1 className={css.shellTitle}>{title}</h1>
    <p className={css.shellCount}>{count}</p>
    {children}
  </div> : undefined
  return <Studio songs={await listSongs()} initialFilter={section} page={page} catalog={data}/>
}
