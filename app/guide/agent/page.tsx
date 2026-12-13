import {GuidePage, OnThisPage, Shot, guideMeta} from '../parts'
import GuidePrompt from '../GuidePrompt'
import AgentSetup from '../../../components/studio/AgentSetup'
import '../guide.css'

export const metadata = guideMeta('agent')

export default async function Page() {
  return <GuidePage slug="agent">
    <article className="aboutBody">
      <OnThisPage slug="agent"/>

      <h2 id="agent">Set up your agent</h2>
      <p>An AI agent like Codex or Claude Code can write and edit your song. Open the same music folder in 128 Computer and your agent to hear each change. You can start without a 128.computer account.</p>
      <p>Using a web chat? <a href="#remote-mcp">Connect Claude or ChatGPT with MCP</a>.</p>
      <h3>Start in your agent</h3>
      <p>Give your agent <a href="/SKILL.md">128.computer/SKILL.md</a> and a musical idea. An agent with access to your files can prepare a local song and open the folder prompt. A remote chat with the <a href="#remote-mcp">128 connector</a> can send you a one-time link to create a browser song.</p>
      <GuidePrompt>Read https://128.computer/SKILL.md and make a new eight-bar house track with soft piano at bar 3. If you can work with local files, prepare the project and open its setup link. Otherwise use the 128 Computer connector. Walk me through the first listen and one edit.</GuidePrompt>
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
      <h2 id="remote-mcp">Connect Claude or ChatGPT with MCP</h2>
      <p>MCP lets your chat ask 128 Computer to create a song, check a mix or work on one song you approve. Keep the song tab open for live requests. Your browser renders the music. No 128 Computer account or local server is required.</p>
      <GuidePrompt label="Copy server URL">https://128.computer/mcp</GuidePrompt>
      <ul>
        <li><b>Claude</b> — Open <a href="https://claude.ai/settings/connectors" target="_blank" rel="noopener noreferrer">Connectors</a> and choose <b>Add → Add custom connector</b>. Paste the URL and continue. On a team account, check who can use the connector before adding it.</li>
        <li><b>ChatGPT</b> — Open <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener noreferrer">Plugins</a> and choose <b>Add → Add custom MCP server</b>. Enter the URL, select <b>No authentication</b>, review the notice and choose <b>Create as a plugin → Connect 128 Computer</b>.</li>
        <li><b>Other clients</b> — Choose a remote server with Streamable HTTP and no sign-in. Name it <b>128 Computer</b>. If your workspace manages connectors, ask the owner to enable it.</li>
      </ul>
      <p>Start a new chat and select <b>128 Computer</b> in its tools. If you already added it, skip setup. Refresh the tool list if the chat can’t find <code>connect_studio</code>.</p>
      <Shot name="connector">In a song, open the computer beside Share and choose <b>Chat with MCP</b> to copy the URL or a prompt.</Shot>
      <h3>Make a first song</h3>
      <p>Start in chat. You don’t need an open song, a folder or a GitHub account.</p>
      <GuidePrompt>Use 128 Computer to write eight bars of house at 120 BPM. Bring a soft piano in at bar 3. Call create_song with the complete song and send me the approval link. Keep the session key private.</GuidePrompt>
      <ol>
        <li>Open the link within five minutes. Review the code and permissions. Only trust code you understand. Choose <b>Create and connect</b> to save a new song in this browser.</li>
        <li>Press Play to hear it. Leave the tab open and return to chat. With audio enabled, the studio sends up to five seconds of the opening to the chat. Uncheck audio for levels alone.</li>
      </ol>
      <Shot name="create">Check the draft and choose what your chat can do. The song stays in <b>Your songs</b> after you disconnect.</Shot>
      <GuidePrompt>Approved. Check studio_status. Request audio starting at bar 3 and listen to the piano entrance if you can. Tell me what you heard or measured. Propose one change for review, then check the same passage after I approve it.</GuidePrompt>
      <p>Some chats only receive text. Ask for <code>studio_status</code> with <code>format</code> set to <code>summary</code> for levels. To attach the WAV yourself, open the computer beside Share and choose <b>Download last clip</b> after sending a clip.</p>
      <p>For a guest link instead, ask for <code>preview_song</code>. Anyone with that link can read the source. Keep private material out of previews.</p>
      <h3>Check a song you already have open</h3>
      <p>Open <a href="/s/iron-bend" target="_blank" rel="noopener">Iron Bend</a> in another tab. Send this in the chat.</p>
      <GuidePrompt>Use 128 Computer to check my open song for clipping. Call connect_studio with initial set to measure. Give me just the approval link and wait. Keep the session key private.</GuidePrompt>
      <ol>
        <li>Open the link within five minutes in the same browser profile. Choose the song if prompted. Only approve a link you requested.</li>
        <li>Mix and score measurements are included. The four extra permissions start checked. For a meter check alone, uncheck all four and click <b>Allow for this song</b>.</li>
        <li>Leave the song tab open. Return to the chat and say “Approved. Check studio_status and tell me the peak, RMS and whether the mix clipped.”</li>
      </ol>
      <Shot name="approval">The song name and permissions appear before you connect. Reading code includes comments. Audio clips may include private sounds.</Shot>
      <p>If the chat says <b>queued</b>, keep the song open and ask it to check again in a few seconds. If the link expired or was used, request a fresh one. Review every proposed code change before running it.</p>
      <Shot name="paired">Click the computer beside Share to see access or <b>Disconnect</b>. Switching songs, closing the song tab or reaching one hour also stops new work.</Shot>
      <h3>Follow an edit</h3>
      <p>Select a track and ask your agent to check it. Agents can show their name, a cursor and a short note. The name comes from the agent. Approving a code change highlights the affected tracks. Settings lets you turn off the cursor or edit notifications.</p>
      <p>Other tabs on the same project in this browser can follow activity and saved changes. Keep the connected tab open for approvals. Use the song code permission to share your selection, or approve that request once.</p>
      <p>Keep the chat private. Anyone with the session key can use your grant. Your chat may retain results. See <a href="/privacy#remote">how sharing works</a>.</p>
      <p>Ready to keep a version? <a href="/guide/github#github-mcp">Save with GitHub MCP</a> or <a href="/guide/songs#share">export your project</a>. For integrations, <a href="/api/v1">browse the JSON API</a> and <a href="/guide/for-agents#agent-share">read the agent instructions</a>.</p>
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
