import {existsSync} from 'node:fs'
import {listSongs} from '../../lib/server/library'
import {SITE_URL, pageMeta} from '../../lib/site'
import Img from '../../components/ui/Img'
import './guide.css'

const STEPS = '1000100010001000'

const shots = {
  create: [1216, 1272, 'New browser song approval with the draft code, optional audio sharing and Create and connect'],
  connector: [2560, 1600, 'Chat with MCP selected in the studio with Copy URL and Copy prompt'],
  approval: [2560, 1600, 'Iron Bend approval sheet with four optional permissions checked'],
  paired: [2560, 1600, 'Remote agent connected to Iron Bend with the Disconnect control'],
  visual: [2560, 1344, 'Iron Bend in Visual with the playhead at bar 7 and a yellow loop over Underneath'],
  code: [1364, 354, 'Double skin expanded to show the kick level of 1.103 and high-pass filter at 26'],
  mix: [1120, 940, 'The yellow S button and active green meter on the Double skin channel in Mix'],
  mastering: [1488, 1172, 'Master FX measuring bars 7–10 with the draft trimmed by 0.4 dB for playback'],
  plugins: [576, 798, 'Big Room in Plugins with the Add to Double skin button'],
  sounds: [576, 1188, 'The step sample from Room Takes selected in Sounds with Preview and Add track controls'],
  setup: [824, 612, 'Folder setup for writing a song in a shared local music folder'],
  folder: [824, 472, 'Connect Music Projects dialog with Create AGENTS.md unchecked'],
  agent: [736, 376, 'Ask your AI in Chat app mode with a request to drop the kick for two bars'],
  bring: [1240, 1000, 'New song with the First light code pasted above Bring it in'],
  share: [552, 656, 'Share menu with link, song, project, video and audio export options'],
  stage: [980, 550, 'Iron Bend playing in Visuals with Dunes selected and Code enabled'],
  phone: [780, 1440, 'Mix on a phone with the blue M button active on Double skin'],
} as const

const shotWidths: Partial<Record<keyof typeof shots, number>> = {
  sounds: 288, plugins: 288, agent: 368, setup: 412, folder: 412, share: 276, phone: 300, mix: 520,
}

// The PNG stays the enlarge link and fallback; browsers load the WebP copies from `pnpm images`.
function shotSources(name: keyof typeof shots, width: number) {
  const set = [[name + '.800w.webp', 800], [name + '.webp', width]].filter(([file]) => existsSync('public/guide/' + file))
  if (!set.length) return undefined
  return [{type: 'image/webp', srcSet: set.map(([file, w]) => `/guide/${file} ${w}w`).join(', '),
    sizes: 'min(calc(100vw - 48px), ' + (shotWidths[name] ?? 632) + 'px)'}]
}

export function Shot({name, children}: {name: keyof typeof shots, children: React.ReactNode}) {
  const [width, height, alt] = shots[name]
  const src = '/guide/' + name + '.png'
  return <figure className={'guideShot shot-' + name} style={{maxWidth: shotWidths[name]}}>
    <a href={src} target="_blank" rel="noopener" aria-label={'Enlarge screenshot of ' + alt}>
      <Img src={src} sources={shotSources(name, width)} width={width} height={height} alt={alt} priority={name === 'visual'}/>
    </a>
    <figcaption>{children}</figcaption>
  </figure>
}

export const PAGES = [
  {slug: 'studio', title: 'Around the studio', blurb: 'Play, loop and mix a song. Edit its code, add effects and plugins, and find sounds.',
    sections: [['studio', 'Around 128 Computer'], ['edit', 'Edit the kick'], ['effects', 'Effects and plugins'], ['sounds', 'Find a sound']]},
  {slug: 'agent', title: 'Set up your agent', blurb: 'Ask your AI for a beat or a new bass line. Work on the song file directly or connect Claude or ChatGPT with MCP.',
    sections: [['agent', 'Start in your agent'], ['agent-folder-mode', 'Folder'], ['agent-browser', 'Chrome'], ['remote-mcp', 'Claude and ChatGPT with MCP'], ['agent-chat', 'Chat without a connector'], ['custom-prompt', 'Customize a prompt'], ['skills', 'Optional skills']]},
  {slug: 'songs', title: 'Bring and share songs', blurb: 'Open a song from a file or link, share a playable remix, or download a copy.',
    sections: [['bring', 'Bring your song'], ['strudel', 'Open a song link'], ['share', 'Share and export']]},
  {slug: 'github', title: 'GitHub and contributing', blurb: 'Save and share songs with GitHub or GitHub MCP. Contribute plugins, packs and songs.',
    sections: [['github', 'Choose songs from GitHub'], ['github-mcp', 'Save and share with GitHub MCP'], ['contribute', 'Contribute']]},
  {slug: 'more', title: 'Visuals, shortcuts and phones', blurb: 'Visuals and posters, stickers, every keyboard shortcut, and 128 Computer on a phone.',
    sections: [['visuals', 'Visuals and posters'], ['stickers', 'Stickers'], ['keys', 'Keyboard shortcuts'], ['phones', 'Phones']]},
  {slug: 'for-agents', title: 'Agent reference', blurb: 'Look up song syntax, folder commands, browser calls and remote MCP tools.', sections: []},
] as const

export type GuideSlug = typeof PAGES[number]['slug']

export function guideMeta(slug: GuideSlug, description?: string) {
  const page = PAGES.find(p => p.slug === slug)!
  return pageMeta({title: page.title + ' · Guide', description: description ?? page.blurb, path: '/guide/' + slug})
}

export async function GuidePage({slug, children}: {slug: GuideSlug, children: React.ReactNode}) {
  const songs = await listSongs()
  const at = PAGES.findIndex(p => p.slug === slug), page = PAGES[at]
  const prev = PAGES[at - 1], next = PAGES[at + 1]
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'TechArticle', headline: page.title,
    url: SITE_URL + '/guide/' + slug, description: page.blurb,
    about: {'@type': 'WebApplication', name: '128.computer', url: SITE_URL},
  }
  return <main className="about guide">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(jsonLd).replace(/</g, '\\u003c')}}/>
    <header className="aboutBand">
      <nav className="aboutNav"><a href="/" className="aboutBack">← Songs</a><a href="/guide" className="aboutBack">Guide</a><a href="/about" className="aboutBack">About</a></nav>
      <h1 className="guidePageTitle">{page.title.toUpperCase()}</h1>
      <div className="aboutBandRow">
        <span>THE GUIDE · {String(at + 1).padStart(2, '0')}/{String(PAGES.length).padStart(2, '0')}</span>
        <span className="coverSteps">{[...STEPS].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
        <span>{songs.length} SONGS</span>
      </div>
    </header>
    {children}
    <nav className="guidePager aboutBody" aria-label="Guide pages">
      {prev ? <a href={'/guide/' + prev.slug}><span>Previous</span>{prev.title}</a> : <a href="/guide"><span>Previous</span>The guide</a>}
      {next ? <a href={'/guide/' + next.slug} className="next"><span>Next</span>{next.title}</a> : <a href="/guide" className="next"><span>Back to</span>The guide</a>}
    </nav>
  </main>
}

export function OnThisPage({slug}: {slug: GuideSlug}) {
  const page = PAGES.find(p => p.slug === slug)!
  if (page.sections.length < 2) return null
  return <nav className="guideToc" aria-label="On this page">
    <ol>{(page.sections as readonly (readonly [string, string])[]).map(([id, label]) => <li key={id}><a href={'#' + id}>{label}</a></li>)}</ol>
  </nav>
}
