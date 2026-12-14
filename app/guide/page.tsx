import {SITE_URL, pageMeta} from '../../lib/site'
import {listSongs} from '../../lib/server/library'
import {PAGES, Shot} from './parts'
import './guide.css'

export const metadata = pageMeta({
  title: 'How to make songs with code and AI',
  description: 'Learn to make songs with code and AI. Start with a beat, add your own sounds, mix the tracks, and share a link anyone can play.',
  path: '/guide',
})

const STEPS = '1000100010001000'

// The guide used to be one page. Old links name a section, so send them to its page.
const MOVED = {"studio": "studio", "edit": "studio", "effects": "studio", "sounds": "studio", "agent": "agent", "agent-folder-mode": "agent", "agent-browser": "agent", "remote-mcp": "agent", "agent-chat": "agent", "skills": "agent", "bring": "songs", "strudel": "songs", "share": "songs", "github": "github", "github-mcp": "github", "contribute": "github", "visuals": "more", "stickers": "more", "keys": "more", "phones": "more", "agents": "for-agents"}
const follow = `(()=>{const m=${JSON.stringify(MOVED)},id=decodeURIComponent(location.hash.slice(1));if(!id||document.getElementById(id))return;const p=m[id]||(id.startsWith('agent-')?'for-agents':'');if(p)location.replace('/guide/'+p+location.hash)})()`

export default async function Guide() {
  const songs = await listSongs()
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'TechArticle', headline: 'How to make songs with code and AI',
    url: SITE_URL + '/guide', description: metadata.description, image: SITE_URL + '/guide/visual.png',
    about: {'@type': 'WebApplication', name: '128.computer', url: SITE_URL},
    hasPart: PAGES.map(p => ({'@type': 'TechArticle', headline: p.title, url: SITE_URL + '/guide/' + p.slug})),
  }
  return <main className="about guide">
    <script dangerouslySetInnerHTML={{__html: follow}}/>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(jsonLd).replace(/</g, '\\u003c')}}/>
    <header className="aboutBand">
      <nav className="aboutNav"><a href="/" className="aboutBack">← Songs</a><a href="/about" className="aboutBack">About</a></nav>
      <h1>HOW TO USE<br/>128.COMPUTER</h1>
      <div className="aboutBandRow">
        <span>THE GUIDE</span>
        <span className="coverSteps">{[...STEPS].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
        <span>{songs.length} SONGS</span>
      </div>
    </header>

    <article className="aboutBody">
      <p className="lede">Bring your own AI or play a song and change it yourself. Each song is one editable Strudel file.</p>
      <div className="guideActions">
        <a className="button primary" href="/guide/agent">Make a song with AI</a>
        <a className="button" href="/s/demo?lesson=1">Try a guided song</a>
      </div>
      <p>Already have code? <a href="/guide/songs#bring">Open a Strudel file or link</a>.</p>
      <Shot name="visual">Iron Bend at bar 7. The yellow band marks the section on loop, <b>Underneath</b>. Select any screenshot to enlarge it.</Shot>

      <h2 id="start">Start in a minute</h2>
      <ol>
        <li><a href="/s/iron-bend" target="_blank" rel="noopener"><b>Open Iron Bend</b></a> in a new tab. Start at a comfortable volume and press Play.</li>
        <li>In <b>Visual</b>, click <b>Underneath</b> at bar 7. Press <kbd>L</kbd> to loop the section.</li>
        <li>On <b>Double skin</b>, press <b>M</b> at bar 7. Listen to the bass, then press <b>M</b> again at bar 9. On a phone, use <b>Mix</b> to find the mute button.</li>
      </ol>
      <p>For the story behind a song, open <b>Liner notes</b> from the book icon or tap <b>Notes</b> on a phone. Section links jump straight to the music.</p>

      <p><a href="/?tour=1">Take the studio tour</a> · <a href="/studio-tour.mp4">Watch the video (44 seconds)</a></p>
      <p>You can also start in your AI chat. Send it https://128.computer and a song idea. If it can’t read the page, give it <a href="/SKILL.md">SKILL.md</a>. For help, see <a href="/guide/agent#remote-mcp">connect a chat</a> or <a href="/guide/github#github-mcp">save to GitHub</a>.</p>
      <nav className="guidePages" aria-label="Guide pages">
        {PAGES.map((p, i) => <a key={p.slug} href={'/guide/' + p.slug}>
          <span className="guidePageNumber">{String(i + 1).padStart(2, '0')}</span>
          <b>{p.title}</b>
          <span>{p.blurb}</span>
        </a>)}
      </nav>
    </article>
  </main>
}
