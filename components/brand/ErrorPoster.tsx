'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect} from 'react'
import {usePathname} from 'next/navigation'
import {Sticker} from '../stickers/Stickers'
import s from './NotFound.module.css'

export default function ErrorPoster({error, retry}) {
  const path = usePathname() || '/'
  useEffect(() => { document.title = '500 · Something broke · 128.computer'; console.error(error) }, [error])
  const msg = String(error?.message || 'Unknown error').slice(0, 160)
  return <main className={s.page}>
    <div className={s.sheet}><div className={s.poster}>
      <nav className={s.bar}>
        <a className={s.cell} href="/">128.COMPUTER</a>
        <span className={`${s.cell} ${s.grow}`}>NOW PLAYING: A CRASH</span>
        <span className={`${s.cell} ${s.wide}`}>ERR 500</span>
      </nav>
      <header className={s.hero}>
        <h1 className={s.big} aria-label="500 BPM, something broke">
          <span className={s.num}>500</span>
          <span className={s.side}>
            <span className={s.bpm}>BPM</span>
            <span className={s.sub}>SOMETHING<br/>BROKE</span>
          </span>
        </h1>
        <span className={s.sticker}><Sticker name="drummer" size={112} tilt={-10}/></span>
      </header>
      <dl className={s.meta}>
        <div><dt>KEY</dt><dd>OFF</dd></div>
        <div><dt>BARS</dt><dd>?</dd></div>
        <div><dt>SECTION</dt><dd>BREAKDOWN</dd></div>
        <div className={s.path}><dt>PATH</dt><dd>{path}</dd></div>
      </dl>
      <pre className={s.code} aria-label="The error"><code>
        <span className={s.dim}>{'// the page hit a wrong note'}</span>{'\n'}
        {msg}{error?.digest ? `\n// id ${error.digest}` : ''}
      </code></pre>
      <footer className={s.links}>
        {retry && <button type="button" className={s.primary} onClick={() => retry()}>↻ TRY AGAIN</button>}
        <a className={retry ? s.ghostLink : s.primary} href="/">← BACK TO THE LIBRARY</a>
      </footer>
      <p className={s.print}><span>YOUR SONGS ARE SAFE</span><span>THEY LIVE IN YOUR BROWSER AND FOLDERS</span><span>SIDE B: TRY AGAIN</span></p>
    </div></div>
  </main>
}
