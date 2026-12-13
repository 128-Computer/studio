import {existsSync} from 'node:fs'
import AgentSetup from '../../components/studio/AgentSetup'
import Markdown from '../../components/docs/Markdown'
import GuideShortcuts from '../../components/docs/GuideShortcuts'
import {agentGuide} from '../../lib/server/agentDocs'
import {listSongs} from '../../lib/server/library'
import {SITE_URL, pageMeta} from '../../lib/site'
import Img from '../../components/ui/Img'
import './guide.css'

export const metadata = pageMeta({
  title: 'How to make Strudel music with an AI agent',
  description: 'How to use 128.computer: play songs written in Strudel code, mix and edit them, bring your own, add your own sounds, and write with an agent. With a technical section for agents.',
  path: '/guide',
})

const STEPS = '1000100010001000'

const TOC = [
  ['start', 'Start in a minute'], ['studio', 'Around 128 Computer'], ['edit', 'Edit'], ['effects', 'Effects and plugins'],
  ['sounds', 'Find a sound'], ['agent', 'Set up your agent'], ['skills', 'Agent skills'], ['bring', 'Bring your song'], ['share', 'Share and export'], ['github', 'GitHub'], ['contribute', 'Contribute'],
  ['visuals', 'Visuals and posters'], ['stickers', 'Stickers'], ['keys', 'Keyboard shortcuts'], ['phones', 'Phones'], ['agents', 'For agents'],
]

const shots = {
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

function Shot({name, children}: {name: keyof typeof shots, children: React.ReactNode}) {
  const [width, height, alt] = shots[name]
  const src = '/guide/' + name + '.png'
  return <figure className={'guideShot shot-' + name} style={{maxWidth: shotWidths[name]}}>
    <a href={src} target="_blank" rel="noopener" aria-label={'Enlarge screenshot of ' + alt}>
      <Img src={src} sources={shotSources(name, width)} width={width} height={height} alt={alt} priority={name === 'visual'}/>
    </a>
    <figcaption>{children}</figcaption>
  </figure>
}

export default async function Guide() {
  const [songs, forAgents] = await Promise.all([listSongs(), agentGuide()])
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'TechArticle', headline: 'How to make Strudel music with an AI agent',
    url: SITE_URL + '/guide', description: metadata.description, image: SITE_URL + '/guide/visual.png',
    about: {'@type': 'WebApplication', name: '128.computer', url: SITE_URL},
  }
  return <main className="about guide">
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
      <p className="lede">Your whole song is code. The beat, notes, instruments and effects live in one Strudel file. Tell your agent what you want to hear, then play its edits here and fine-tune them yourself.</p>
      <div className="guideActions">
        <a className="button primary" href="#agent">Set up my agent</a>
        <a className="button" href="/?tour=1">Take the tour</a>
        <a className="button" href="/s/demo?lesson=1">Try a guided song</a>
        <a href="/studio-tour.mp4">Watch a song take shape · 0:44</a>
      </div>
      <Shot name="visual">Iron Bend at bar 7. The yellow band marks the section on loop, <b>Underneath</b>. Select any screenshot to enlarge it.</Shot>

      <nav className="guideToc" aria-label="On this page">
        <ol>{TOC.map(([id, label]) => <li key={id}><a href={'#' + id}>{label}</a></li>)}</ol>
      </nav>

      <h2 id="start">Start in a minute</h2>
      <ol>
        <li><a href="/s/iron-bend" target="_blank" rel="noopener"><b>Open Iron Bend</b></a> in a new tab. Start at a comfortable volume and press Play.</li>
        <li>In <b>Visual</b>, click <b>Underneath</b> at bar 7. Press <kbd>L</kbd> to loop the section.</li>
        <li>On <b>Double skin</b>, press <b>M</b> at bar 7. Listen to the bass, then press <b>M</b> again at bar 9. On a phone, use <b>Mix</b> to find the mute button.</li>
      </ol>
      <p>For the story behind a song, open <b>Liner notes</b> from the book icon or tap <b>Notes</b> on a phone. Section links jump straight to the music.</p>

      <h2 id="studio">Around 128 Computer</h2>
      <p>The toolbar has play, stop and loop, then the position: bar, time, section and tempo. Drag any of those up or down to move through the song or change the tempo, and double-click to reset. A thin line under the code shows how far through the song you are, and you can drag it too.</p>
      <ul>
        <li><b>Visual</b> (<kbd>⌘1</kbd>) is the arrangement. Each track is a row with its waveform. Section names run along the top: click one to jump there. Open a row to edit that track's code in place.</li>
        <li><b>Volume automation</b> (<kbd>A</kbd> in Visual) shows programmed gain. A yellow line follows the song’s volume points. Dots show sampled event gains when there’s no explicit curve. Hover for bar and dB, or click a track’s yellow icon to expand its lane. Focus the expanded graph and use the arrow keys to inspect points. The graph is read-only. Mixer faders apply a separate adjustment.</li>
        <li><b>Mix</b> (<kbd>⌘2</kbd>) is a mixer: a fader, pan, reverb and delay for every track, plus mute and solo.</li>
        <li><b>Code</b> (<kbd>⌘3</kbd>) is the whole song. <kbd>⌘4</kbd> opens a terminal under it: type <code>help</code> for commands like <code>seek 65</code> or <code>solo kick</code>.</li>
      </ul>
      <p><kbd>←</kbd> <kbd>→</kbd> move one bar, <kbd>⇧←</kbd> <kbd>⇧→</kbd> jump between sections, and <kbd>L</kbd> loops the section you're in.</p>

      <p>To check the score before playback, open the terminal with <kbd>⌘4</kbd> and type <code>analyze</code>. For a closer look, try <code>analyze 1 8</code> or add two track IDs, as in <code>analyze 1 8 kick bass</code>. The report highlights nearby attacks, overlapping notes and repeated rhythms. Listen before deciding which ones to change.</p>

      <h2 id="edit">Edit the kick</h2>
      <p>For a quick balance change, move the first fader in <b>Mix</b>. To change the part itself, go back to <b>Visual</b> and click the arrow beside <b>Double skin</b>. Its code opens right under the waveform.</p>
      <Shot name="code">Drag <code>1.103</code> down to <code>.9</code> in the kick code. Leave the filter at <code>26</code> to hear just the level change.</Shot>
      <p>In the editor, drag a number up or down to change it. Drag a note like <code>g4</code> to change its pitch, or drag a chord like <code>[c4,eb4,g4]</code> to move all three notes together. <a href="/s/demo?lesson=1">Try it in a guided song</a>.</p>
      <p>Listen again with the bass playing. Can you still follow the kick? Put the number back to compare. For an edit across several tracks, <a href="#agent">ask your agent</a> to work from this version.</p>
      <Shot name="mix">In <b>Mix</b>, tap <b>S</b> on Double skin to hear the kick alone. Tap the yellow <b>S</b> again to hear it with the bass.</Shot>
      <p>To change the whole song, open <b>Mix → Master → FX</b>. Try Gentle glue, choose a busy bar, then press <b>Measure A/B</b> and <b>Play matched</b>. Switch between the original and the draft. Listen for the kick losing its punch. <b>Apply to song</b> writes the draft to the code. The volume adjustment used for comparison stays out of exports.</p>
      <Shot name="mastering">The draft measured 0.4 dB louder over bars 7–10. <b>Play matched</b> turns it down by that much for the comparison.</Shot>
      <h3>Keep or undo a change</h3>
      <ul>
        <li><b>Drag numbers, notes and chords</b> in the code. You hear the change as you drag.</li>
        <li><b>Type anything</b>, then press <kbd>⌘↵</kbd> (Ctrl+Enter). The song picks up your change without stopping.</li>
        <li><b>Mute and solo</b>: select a track and press <kbd>M</kbd> or <kbd>S</kbd>. <kbd>⇧M</kbd> clears them.</li>
        <li>Choose <b>Remix</b> on a library song to open your own copy with the current mix and credits. If you’ve already edited it, use <b>More → Remix</b>. The copy goes into your connected folder or <b>Your songs</b> in this browser. Double-click its title to rename it. The link below opens the original.</li>
        <li><b>Revert</b> goes back to the saved version. <kbd>⌘S</kbd> saves your own songs in this browser, and downloads the <code>.js</code> file for library songs.</li>
      </ul>

      <h2 id="effects">Effects and plugins</h2>
      <p>A plugin can play your notes as an instrument or change a track’s audio with an effect. Choose <b>Plugins</b> in the toolbar to open the sidebar. Drag a plugin onto a track, or select the track and press <b>+</b>. 128 Computer adds the plugin to the track’s code. Your agent can make the same edit. <a href="/plugins">Browse plugins and try examples →</a></p>
      <ul>
        <li><b>Built into Strudel</b>: fades, filters, reverb, echo, sidechain, distortion, swing and more. Each one adds a line of plain Strudel code, so the song still plays anywhere Strudel runs. Start here.</li>
        <li><b>Plugins</b> include effects like time stretch and wavefolding. In <b>Visual</b> and <b>Mix</b>, click the plug beside a track name to open its rack. Hover to see the plugins in order. A number means several plugins are attached. The plug dims when all are switched off.</li>
      </ul>

      <Shot name="plugins">Select Double skin, search for <b>Big Room</b> and choose <b>Add to Double skin</b>. Bypass it in the rack and listen for the reverb tail between hits.</Shot>

      <h2 id="sounds">Find a sound</h2>
      <p>Open <b>Sounds</b> in the toolbar and search for <b>kick</b>. Use the play triangle to compare two recordings. Listen for the length of the low note after the click. <a href="/sounds">Listen to the public sound packs →</a></p>
      <Shot name="sounds">Narrow the search to <b>kick room</b>. Select <b>step</b> from Room Takes, then try <b>Preview</b>. Choose <b>Add track</b> to hear it in the song.</Shot>
      <h3>Use your own recordings</h3>
      <p>Drop audio files (WAV, MP3, OGG, FLAC, AIFF or M4A) anywhere on the page. <code>clap.wav</code> then plays with <code>s("clap")</code>. Files that differ only by a number become variants (<code>kick1.wav</code>, <code>kick2.wav</code> are <code>s("kick:0")</code>, <code>s("kick:1")</code>), and a dropped folder becomes a pack. Drag any sound from <b>Sounds</b> in the toolbar onto your code to use it.</p>
      <p className="note">Your sounds stay in this browser (up to 50 MB a file and 500 MB in all). Anyone else playing your song hears silence where they'd be.</p>

      <h2 id="agent">Set up your agent</h2>
      <p>Start with a local folder. 128 Computer plays the song and your agent edits the same file. You can work without an account or an MCP server.</p>
      <div className="guideSetup"><AgentSetup/></div>
      <h3 id="agent-folder-mode">Folder · Best for ongoing work</h3>
      <Shot name="setup">In the <a href="/?tour=1">tour</a>, choose <b>Set up my agent → Folder</b>. Use desktop Chrome or Edge for direct folder access.</Shot>
      <p>Choose <b>New song → Open a folder</b>. Select a dedicated music folder, allow access and click <b>Connect folder</b>.</p>
      <Shot name="folder"><b>Create AGENTS.md</b> starts unchecked. Select it to add <a href="/AGENTS.md">song instructions</a> and links to optional skills. You can preview the file before connecting. 128 Computer preserves existing files, even empty ones.</Shot>
      <p>Name the song <b>Night Bus</b> and choose <b>Create empty song</b>. Open that same folder in Codex or Claude Code. Try “Read AGENTS.md if present. In night-bus.js, write a house beat at 120 BPM in Strudel. Bring in the bass at bar 3.” 128 Computer reloads the file on save. Press Play when the tracks appear.</p>
      <p>On the home screen, choose <b>Table view</b> beside the filter. Click a column heading to sort, or use the arrow keys on a song name and press Enter to open it. Search covers the library, browser songs and the active folder.</p>
      <p>Drag a song between <b>Your songs</b> and a folder to copy it. You can drag from the sidebar, grid, table or open song title. Dropping a Library song creates a remix with its credits. You can also right-click a song to choose where to copy it.</p>
      <p>The original stays in place. The copy includes your current edits and mix. Mixer settings stay in this browser. Private recordings and folder plugins still need their original sources.</p>
      <p>Right-click a folder name in the sidebar and choose <b>Copy path</b> to send its location to your agent. If prompted, paste the path once. On a Mac, select the folder in Finder and press <kbd>⌥⌘C</kbd>. Use <b>Edit path</b> if you move the folder.</p>
      <p>Choose the current folder name to add another folder or switch back. Give each folder a distinct name. One folder is active at a time, and 128 Computer follows its songs, sounds, plugins and agent edits. Switching folders leaves your files in place.</p>
      <p>For a browser or folder song, open <b>More → Version history</b>. Name a take before a big change, preview earlier versions from any bar and restore one or save a copy. 128 Computer groups rapid edits and keeps the last 30 automatic versions plus named checkpoints. They contain song code only and stay out of shared links and project ZIPs.</p>
      <h3 id="agent-browser">Chrome · Work in this tab</h3>
      <p>Give a browser agent access to your 128 Computer tab. Ask it to make a separate draft. Check <b>Your songs</b> for the result.</p>
      <h3 id="remote-mcp">Connect Claude or another web chat</h3>
      <p>In Claude, open <b>Customize → Connectors → Add → Custom → Web</b>. Name it <b>128 Computer</b>, enter <code>https://128.computer/mcp</code> and choose <b>No sign in</b>. Other MCP clients can use the same URL with Streamable HTTP.</p>
      <p>Try “Use 128 Computer to make an eight-bar house track with a soft piano. Find a sound, check the draft and give me a preview link.” Open the link, review the code and press Play. Ask for a revised link to hear another take.</p>
      <p>For a song you already have open, try “Connect to 128 Computer and check my mix for clipping.” Open the one-time link within five minutes in the same browser. Choose the song, uncheck any permissions you don’t want to grant and click <b>Allow for this song</b>. Return to the chat and tell your agent you’re ready.</p>
      <p>Mix and score measurements are included. Reading the source, adjusting track volume, controlling playback and sending short audio clips are all checked by default. Review proposed JavaScript before running it. Click the computer beside Share to disconnect. Closing the studio tab, changing songs or reaching one hour ends access. No GitHub sign-in is required.</p>
      <p>Only approve links you requested. Keep the chat and session key private. Anyone with the key can use your grant. Shared content may stay in your chat. A guest preview link is separate and anyone with that link can read its song.</p>
      <p>Building an integration? <a href="https://128.computer/api/v1">Get the tool list and argument schemas</a>. POST JSON to the same URL with <code>{'{"name":"search_sounds","arguments":{"query":"piano"}}'}</code>. No key required.</p>
      <h3 id="agent-chat">Chat without a connector</h3>
      <p>Use this when your AI can only reply in chat. <a href="#bring">Paste its code into 128 Computer</a>. For the next pass, send back the current code and a bar number.</p>
      <Shot name="agent">Open the computer button beside Share and describe your change. With <b>Chat without MCP</b> selected, <b>Copy prompt + code</b> includes your current draft. You decide where to paste it.</Shot>

      <h2 id="skills">Agent skills</h2>
      <p>The prompt points your agent to <a href="/SKILL.md">the skill library</a>. It can read one part at a time. No installation is required. To install them for an agent like Claude Code, Codex or Cursor, run <code>npx skills add 128-Computer/skills</code>.</p>
      <dl className="guideSkills">{[
        ['Producer', 'Turn a brief into a playable song.'],
        ['Reference', 'Count the bars between two moments you love.'],
        ['Samples', 'Compare takes against the same backing.'],
        ['Arrangement', 'Keep the groove moving through a transition.'],
        ['Mix', 'Find what’s covering the piano.'],
        ['Mastering', 'Compare two versions of the same mix at equal loudness.'],
        ['Listen', 'Hear the actual render and mark what changed.'],
      ].map(([name, task]) => <div key={name}><dt><a href={'/skills/strudel-' + name.toLowerCase() + '/SKILL.md'}>{name}</a></dt><dd>{task}</dd></div>)}</dl>
      <p>Your agent needs the audio itself to listen. If your agent only has meter readings, give it a WAV in a chat that accepts audio. Ask which bars it heard and where it would make the next edit.</p>
      <p><a href="/128-skills.zip" download className="button primary">Download all seven skills ↓</a></p>
      <p>For offline use, unzip the library and point your agent to <code>SKILL.md</code>. For automatic discovery in Codex, see the <a href="/skills/README.md">installation notes</a>. If you want your agent to remember your taste, ask it to keep <a href="/skills/strudel-producer/references/memory.md">private notes</a> in your music folder.</p>

      <h2 id="bring">Bring your song</h2>
      <p>In the <a href="/">library</a>, choose <b>New song → Paste code</b>. Paste just the JavaScript, without the surrounding chat text or backticks. Review the code and choose <b>Bring it in</b>. You can also drop a trusted <code>.js</code> file onto the page.</p>
      <Shot name="bring">Here’s the eight-bar <a href="/skills/first-light.js" download>First light ↓</a> example pasted into <b>New song</b>. To open the downloaded file directly, use <b>Choose file…</b>.</Shot>
      <p>Play First light. The kick rests for bar 4. When it returns at 0:07.5, mute the hat to hear how much lift it adds.</p>
      <p>To restore a project, drop the original <code>.zip</code> onto 128 Computer or choose <b>New song → Choose file…</b>. Review the code and recordings first. <b>Import project</b> runs the song, creates a new browser copy and adds the recordings to <b>Your sounds</b>. Only import projects you trust. Identical sounds are reused. If a name conflicts, the import stops and leaves your recordings alone.</p>
      <p>Browser drafts disappear if you clear site data. Use <b>Download song</b> to keep a copy.</p>

      <h2 id="share">Share and export</h2>
      <Shot name="share">Open <b>Share</b> in the toolbar. Choose <b>Download song (.js)</b> for the code, <b>Export project (.zip)</b> to include recordings or <b>Download WAV</b> for the finished audio.</Shot>
      <ul>
        <li><b>Copy listening link</b> opens the song in a player. Try <a href="/p/tension-wire">128.computer/p/tension-wire</a>. Choose <b>Copy remix link</b> to open the same song in the studio at <a href="/r/tension-wire">/r/tension-wire</a>.</li>
        <li><b>Copy embed code</b> gives you a player with each stem on its own row. <b>Copy poster link</b> opens the song’s printable poster. These use the same song address with <code>/embed/</code> or <code>/poster/</code> in front.</li>
        <li>For edits and songs in your browser or folder, the link carries a snapshot of your code. Anyone with the link can read it. The link leaves local recordings on your device. Use a project ZIP to send those too.</li>
        <li>Choose <b>Share → Export video</b> and select <b>Full song</b> or <b>Clip</b>. A clip starts with the current loop or eight bars from the playhead. Drag the two handles, enter bars or seconds, or pick a section or duration from <b>Choose range…</b>. Both bar numbers are included. Pick the cover or a Visuals scene, then choose a square, vertical or wide frame. The song mix includes mixer changes. <b>Use file…</b> takes a finished mix from your device, starting at bar 1. Preview the result before downloading. The browser creates an MP4 or, where needed, a WebM. Nothing gets posted.</li>
        <li>Click <b>Download .js</b> beside Visuals or press <kbd>Ctrl+D</kbd> to download the current Strudel code, including unsaved edits. On a phone, choose <b>Share → Download song (.js)</b>.</li>
        <li>To move a song with private recordings, choose <b>Share → Export project (.zip)…</b>. Select sounds from this browser or a connected folder. Check for names your code builds dynamically. The ZIP contains the current code and every take of each selected sound. Anyone with the file can extract the recordings. Custom packs and plugins need to be installed separately. <a href="#bring">Import the ZIP on another device</a>.</li>
        <li><b>Download MP3</b> or <b>WAV</b> renders the song, faster than real time.</li>
        <li>For a GitHub file, send <code>128.computer/p/gh/&lt;owner&gt;/&lt;repo&gt;/&lt;branch&gt;/&lt;file&gt;.js</code>. For a Gist, send <code>128.computer/p/&lt;id&gt;</code>. The file and any samples it loads must be accessible to the listener.</li>
        <li>To be listed on the <a href="/community">community page</a>, open a pull request to the community repository. A maintainer reviews and listens before it's merged.</li>
      </ul>

      <h2 id="github">Choose songs from GitHub</h2>
      <p>Sign in from the sidebar. Under <b>From your GitHub</b>, choose <b>Choose repositories</b>. Select the repositories you want in this browser and click <b>Apply</b>. Use the settings button beside the heading to change your list.</p>
      <p>Missing a repository? Choose <b>Install app</b> for a new account or <b>Manage GitHub access</b> for an existing installation. Configure the app and choose <b>Only select repositories</b>. Return here and refresh the list. GitHub controls access. Your sidebar choices only control browsing.</p>
      <p>The sidebar lists JavaScript files in <code>songs/</code> and folders you’ve used for linked songs. Opening a file creates a linked browser copy. To commit a change, choose <b>Share → Save to GitHub</b> and check the repository, branch and files. If the remote file changed, compare versions before replacing it.</p>
      <p>For agent access, see <a href="#agent-share">GitHub tools</a>. For account storage and email preferences, see <a href="/privacy">Privacy</a>.</p>

      <h3>Check GitHub from your agent</h3>
      <p>In the 128 Computer tab, call <code>oneTwentyEight.githubStatus()</code>. A folder agent can read <code>capabilities.github</code> in <code>.128/studio.json</code>. A remembered login may need to reconnect. Always confirm where to save before committing.</p>
      <p>The <a href="/128-skills.zip" download>skills download</a> includes an optional read-only Chrome extension. See <a href="/skills/README.md">setup instructions</a>. The extension cannot publish songs.</p>

      <h2 id="contribute">Contribute</h2>
      <p>The plugins, sound packs and songs in 128 Computer are open source, and so is 128 Computer. Open a pull request on GitHub and a maintainer reviews it before it ships.</p>
      <ul>
        <li><b>A plugin</b>: make it in your songs folder, then right-click it in 128 Computer and choose <b>Submit to the library…</b>. Or add a folder under <code>plugins/</code> in <a href="https://github.com/128-Computer/library">128-Computer/library</a> by hand, following <a href="https://github.com/128-Computer/library/blob/main/CONTRIBUTING.md">its guide</a>. <a href="https://github.com/128-Computer/studio/blob/main/docs/EXTENSIONS.md">Extension authoring</a> walks through a complete plugin with its controls, face and examples.</li>
        <li><b>A sound pack</b>: add a folder under <code>packs/</code> in the library with its <code>pack.json</code>, giving its credit, licence and sources. Say in the pull request where the audio can be downloaded.</li>
        <li><b>A song</b>: open a pull request to <a href="https://github.com/128-Computer/community">128-Computer/community</a> to be listed on the <a href="/community">community page</a>.</li>
        <li><b>Skills and 128 Computer</b>: improve the agent skills in <a href="https://github.com/128-Computer/skills">128-Computer/skills</a>, or fix and build 128 Computer in <a href="https://github.com/128-Computer/studio">128-Computer/studio</a>.</li>
      </ul>
      <p className="note">Your agent can do this too. Ask it to make a plugin or pack and open the pull request.</p>

      <h2 id="visuals">Visuals and posters</h2>
      <p>Click <b>Visuals</b> beside Shortcuts or press <kbd>V</kbd> to open a window that follows the music. 128 Computer and its pop-out share one player. Play, pause or seek in either window. Pausing holds the scene. A separately opened Visuals page follows the most recently started song in this browser. Pick a preview or press <kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd>, <kbd>-</kbd> or <kbd>=</kbd>. <b>Auto</b> changes scenes with the song sections.</p>
      <Shot name="stage">Select <b>Dunes</b> and turn on <b>Code</b>. Watch the letters follow the ridge just above the controls.</Shot>
      <p>In the pop-out, press <kbd>L</kbd> or click <b>Code</b> to weave one line of live code into the scene. In Tide, the line reflects in the water. The line rotates between sounding voices. Notes light up as you hear them. For songs such as Iron Bend, you see the call that generated the sound. When no exact position is available, the track label lights instead. Press <kbd>L</kbd> again to hide the code. Drag the bar slider to cue the song. Open <b>Mix</b> to change the palette, motion speed and response to sound. Auto flash enables flashes and strobe bursts. Press <kbd>H</kbd> to hide the controls. Put it on a second screen or a projector, and press <kbd>?</kbd> in it for its controls. The poster button makes a set poster from the song itself, ready to download as a PNG.</p>

      <h2 id="stickers">Stickers</h2>
      <p>Open <b>Stickers</b> and drag them onto 128 Computer. They dance to whatever's playing. Scroll over one to turn it, and drop it on the bin to take it off. The whole set is on the <a href="/stickers">sticker page</a>.</p>

      <h2 id="keys">Keyboard shortcuts</h2>
      <p>Press <kbd>?</kbd> in 128 Computer to see these any time. Single keys work when you're not typing in the code. On Windows and Linux, use Ctrl for ⌘.</p>
      <GuideShortcuts/>

      <h2 id="phones">Phones</h2>
      <p>Playing, mixing, muting and soloing all work by touch. The views move to a tab bar at the bottom. On an iPhone, if you hear nothing, check the silent switch.</p>
      <Shot name="phone">Tap <b>Mix</b> at the bottom. The blue <b>M</b> means Double skin is muted. Tap it again to bring the kick back.</Shot>
    </article>

    <section className="guideAgents" aria-labelledby="agents">
      <div className="aboutBand guideAgentsBand">
        <h2 id="agents">FOR AGENTS</h2>
        <div className="aboutBandRow"><span>THE SONG FILE CONTRACT</span><span><a href="/llms.txt">LLMS.TXT</a> · <a href="/llms-full.txt">LLMS-FULL.TXT</a></span></div>
      </div>
      <article className="aboutBody guideAgentsBody">
        <Markdown text={forAgents}/>
      </article>
    </section>
  </main>
}
