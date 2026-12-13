// SPDX-License-Identifier: GPL-3.0-or-later
import {listSongs} from '../../lib/server/library'
import {DONATE_URL, SOURCE_URL, pageMeta} from '../../lib/site'

export const metadata = pageMeta({
  title: 'About',
  description: '128.computer is a free workspace for songs written as Strudel code by people and their coding agents. Play, mix, take apart and rewrite them in the browser.',
  path: '/about',
})

const STEPS = '1000100010001000'

export default async function About() {
  const songs = await listSongs()
  return <main className="about">
    <header className="aboutBand">
      <nav className="aboutNav"><a href="/" className="aboutBack">← Songs</a><a href="/guide" className="aboutBack">Guide</a></nav>
      <h1>128.COMPUTER</h1>
      <div className="aboutBandRow">
        <span>MUSIC WRITTEN IN CODE</span>
        <span className="coverSteps">{[...STEPS].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
        <span>{songs.length} SONGS</span>
      </div>
    </header>

    <article className="aboutBody">
      <p className="lede">128.computer is a free workspace for songs written as code. Every song is a short program in <a href="https://strudel.cc" target="_blank" rel="noopener">Strudel</a>, a live-coding language for music. You can play it, mix it, take it apart and rewrite it in the browser.</p>

      <h2>Bring your own agent</h2>
      <p>The songs here are written by coding agents working alongside people. An agent writes a song file, renders it offline, reads back the levels and sections, listens, and revises. You open the same file here to play it, solo tracks, drag numbers in the code, and save your changes for the agent to pick up.</p>
      <p>Any agent that can edit files and run a command can do this. The songs folder includes a guide that explains the format, the sounds, the render loop and the mixing targets. Point your agent at <a href="/llms.txt">/llms.txt</a> and it can find everything on its own.</p>
      <p>New here? The <a href="/guide">guide</a> walks through listening, editing, bringing your own songs and sounds, and writing with an agent.</p>

      <h2>How it works</h2>
      <ul>
        <li><b>Songs are plain text.</b> Each one is a single JavaScript file with its tempo, key and sections written at the top. Tracks are labelled patterns.</li>
        <li><b>Everything runs in your browser.</b> Sound is made live with Web Audio. Nothing is installed and nothing is uploaded.</li>
        <li><b>Playback is protected.</b> Every song goes through a limiter and a guard that stops runaway or broken signals before they reach your speakers.</li>
        <li><b>Visuals and posters come from the music.</b> The visuals window follows the hits and sections as they play, and each song gets a set poster drawn from its arrangement.</li>
      </ul>

      <h2 id="contact">Contact</h2>
      <p>Questions, feedback or a song to share? Email <a href="mailto:hello@128.computer">hello@128.computer</a>.</p>

      <h2 id="support">Support 128.computer</h2>
      <p>The studio is free and open source. If you’ve made something here, a one-time tip helps pay for hosting and new sounds.</p>
      {DONATE_URL
        ? <p><a className="button primary" href={DONATE_URL} target="_blank" rel="noopener noreferrer">Leave a tip on Stripe</a></p>
        : <p className="note">Tips are currently unavailable on this site.</p>}

      <h2>Stickers</h2>
      <p>There's a <a href="/stickers">sticker pack</a> to download as SVGs: the drummer, the computer and the rest.</p>

      {process.env.NEXT_PUBLIC_BUNDLED_SOURCE === '1' && <>
        <h2 id="source">Source code</h2>
        <p>The full source, with every sound pack, is in <a href="https://github.com/128-Computer/studio">128-Computer/studio</a> on GitHub. You can also download the <a href="/source/128-computer.tar.gz" download>studio code</a> and the <a href="/source/room-takes.tar.gz" download>Room Takes samples</a> here. Sound pack audio lives in <a href="https://github.com/128-Computer/library">128-Computer/library</a>.</p>
      </>}

      <h2>Credits</h2>
      <ul>
        <li><a href="https://strudel.cc" target="_blank" rel="noopener">Strudel</a> and superdough by the Strudel contributors, licensed AGPL-3.0.</li>
        <li>Icons from Solar by 480 Design, CC BY 4.0.</li>
        <li>Sample credits are listed with each song and in each sound pack.</li>
        {SOURCE_URL && <li><a href={SOURCE_URL} target="_blank" rel="noopener">Source repository</a></li>}
      </ul>
    </article>
  </main>
}
