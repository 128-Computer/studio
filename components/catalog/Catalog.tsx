// SPDX-License-Identifier: GPL-3.0-or-later
import type {ReactNode} from 'react'
import css from './catalog.module.css'

type Props = {section: 'plugins' | 'sounds', title?: string, count: string, children: ReactNode}

export default function Catalog({section, title, count, children}: Props) {
  const plugins = section === 'plugins'
  const name = plugins ? 'Plugins' : 'Sounds'
  return <main className={'about ' + css.catalog}>
    <header className={'aboutBand ' + css.band}>
      <nav className="aboutNav">
        <a href={title ? '/' + section : '/'} className="aboutBack">← {title ? name : 'Songs'}</a>
        <a href={plugins ? '/sounds' : '/plugins'} className="aboutBack">{plugins ? 'Sounds' : 'Plugins'}</a>
        <a href={plugins ? '/guide#effects' : '/guide#sounds'} className="aboutBack">Guide</a>
      </nav>
      <h1>{title || name}</h1>
      <div className="aboutBandRow">
        <span>128.COMPUTER</span>
        <span className="coverSteps" aria-hidden="true">{[...'1000100010001000'].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
        <span>{count}</span>
      </div>
    </header>
    <div className={css.body}>
      {children}
      <footer><a href="/">Open studio</a><a href={'/' + section + '.json'}>{section}.json</a></footer>
    </div>
  </main>
}
