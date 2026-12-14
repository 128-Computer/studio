// SPDX-License-Identifier: AGPL-3.0-or-later
import {listSongs} from '../../lib/server/library'
import {DONATE_URL, SITE_URL, SOURCE_URL, pageMeta} from '../../lib/site'
import ListeningRoom from './ListeningRoom'
import styles from './about.module.css'

const title = 'About the open-source music studio'
const description = 'Hear how a train in Queens became the beat in Iron Bend. See how to make songs with code and AI in 128.computer.'
export const metadata = pageMeta({title, description, path: '/about'})

const about = {
  '@context': 'https://schema.org', '@type': 'AboutPage',
  name: title, description, url: SITE_URL + '/about',
  mainEntity: {
    '@type': 'WebApplication', name: '128.computer', url: SITE_URL,
    applicationCategory: 'MultimediaApplication', operatingSystem: 'Web browser',
    creator: {'@type': 'Person', name: 'James LePage'},
  },
}

export default async function About() {
  const songs = await listSongs()
  const ironBend = songs.find(song => song.slug === 'iron-bend')
  return <main className={'about ' + styles.page}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(about).replace(/</g, '\\u003c')}}/>
    <header className={'aboutBand ' + styles.band}>
      <nav className="aboutNav"><a href="/" className="aboutBack">← Songs</a><a href="/guide" className="aboutBack">Guide</a><a className="aboutBack" href="/privacy">Privacy</a></nav>
      <h1>128.COMPUTER</h1>
      <div className="aboutBandRow">
        <span>MUSIC WRITTEN IN CODE</span>
        <span className="coverSteps" aria-hidden="true">{[...'1000100010001000'].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
        <a href="/">{songs.length} SONGS ↗</a>
      </div>
    </header>

    <article className={styles.body}>
      <p className={styles.intro}>128.computer is a free, open-source music studio built by James LePage. Tell your AI what you want to hear. It writes your song as code in a single text file you can play, edit, and remix in your browser.</p>

      {ironBend && <ListeningRoom song={ironBend}>
        <p>On a bend in Queens, the wheels of the N and W trains sing. Slow down <a href="https://freesound.org/people/beneleven/sounds/114290/">beneleven’s recording</a> and you can pick out two notes, B♭ and F. A few seconds of clatter from the same recording keep time underneath.</p>
        <p>Tap along with the kick. In the last two bars the drummer stops. The train keeps going.</p>
      </ListeningRoom>}

      <section className={styles.row}>
        <h2>Inside a song</h2>
        <div>
          <p>When you press play, your browser runs a little program written in <a href="https://strudel.cc">Strudel</a>, a live-coding language for music. Change one number and you can hear the difference on the next beat.</p>
          {ironBend && <p>Open <a href="/s/iron-bend">Iron Bend</a> and switch to Code. Find the kick drum line <code>kick: lane('kick',1.103).hpf(26)</code> and drag <code>1.103</code> to the left. Listen for the point where the wheels start to sound louder than the drum.</p>}
          <p>Explore the <a href="/sounds">sounds</a> and <a href="/plugins">plugins</a>, or follow the <a href="/guide">guide</a> to make your first remix.</p>
        </div>
      </section>

      <section className={styles.row}>
        <h2>Writing together</h2>
        <div>
          <p>Try giving your AI a bar number. “Drop the kick for bars 7 and 8. Bring it back on bar 9.” Connect a folder to hear the result as soon as your AI saves the file.</p>
          <p>You can edit that same file. Keep the new drum break, undo it or move it to the bridge. Start with the <a href="/guide/agent">setup guide</a> and give your agent <a href="/SKILL.md">128.computer/SKILL.md</a> with your musical idea.</p>
          <p>You can start without an account. Save in your browser, work in a local folder or connect GitHub to save to a repository you choose. See <a href="/privacy">what we store</a>.</p>
        </div>
      </section>

      <section className={styles.row} id="source">
        <h2>Open source</h2>
        <div>
          <p>Browse the <a href={SOURCE_URL || 'https://github.com/128-Computer/studio'}>128 Computer code</a> and <a href="https://github.com/128-Computer/library">sound library</a> on GitHub. You can <a href="/guide/github#contribute">contribute a plugin or sound pack</a> or share a song with the <a href="/community">community</a>.</p>
          {process.env.NEXT_PUBLIC_BUNDLED_SOURCE === '1' && <p>Download the <a href="/source/128-computer.tar.gz" download>source archive</a> and <a href="/source/room-takes.tar.gz" download>Room Takes samples</a>.</p>}
        </div>
      </section>

      <section className={styles.row} id="contact">
        <h2>Get in touch</h2>
        <div>
          <p>Made something here? Send a track, a question or a bug report to <a href="mailto:hello@128.computer">hello@128.computer</a>.</p>
          <p id="support">{DONATE_URL
            ? <>A <a href={DONATE_URL} target="_blank" rel="noopener noreferrer">one-time tip on Stripe</a> helps pay for hosting and new sounds. </>
            : <>Tips are currently unavailable. </>}The <a href="/stickers">sticker pack</a> is free to download.</p>
        </div>
      </section>

      <footer className={styles.row}>
        <h2>Credits</h2>
        <p>128 Computer is free software under the <a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU AGPL v3</a>. Strudel and superdough by the Strudel contributors (AGPL-3.0). Hydra visuals by Olivia Jack and contributors (AGPL-3.0). Solar icons by 480 Design (CC BY 4.0). You’ll find sample credits in the liner notes and sound packs.</p>
      </footer>
    </article>
  </main>
}
