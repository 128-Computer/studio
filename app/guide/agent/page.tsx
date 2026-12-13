import {GuidePage, OnThisPage, Shot, guideMeta} from '../parts'
import AgentSetup from '../../../components/studio/AgentSetup'
import '../guide.css'

export const metadata = guideMeta('agent')

export default async function Page() {
  return <GuidePage slug="agent">
    <article className="aboutBody">
      <OnThisPage slug="agent"/>

      <h2 id="agent">Set up your agent</h2>
      <p>An AI agent like Codex or Claude Code can write and edit your song. Open the same music folder in 128 Computer and your agent to hear each change. You can start without a 128.computer account.</p>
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
      <p>Use this when your AI can only reply in chat. <a href="/guide/songs#bring">Paste its code into 128 Computer</a>. For the next pass, send back the current code and a bar number.</p>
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
    </article>
  </GuidePage>
}
