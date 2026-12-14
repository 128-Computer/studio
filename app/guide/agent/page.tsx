import {GuidePage, Shot, guideMeta} from '../parts'
import GuidePrompt from '../GuidePrompt'
import SongBrief from '../../../components/studio/SongBrief'
import AgentSetup from '../../../components/studio/AgentSetup'
import '../guide.css'

export const metadata = guideMeta('agent')

export default async function Page() {
  return <GuidePage slug="agent">
    <article className="aboutBody">
      <p className="lede" id="agent">The smoothest way to make music is connecting a <b>local folder</b> with a desktop app or terminal (Claude Code, Codex, Cursor) so every save reloads live. Only using a <b>web chat</b> like Claude or ChatGPT? Copy a prompt, then <b>copy its code block and press <kbd>⌘V</kbd> anywhere on 128 Computer</b> (or drop a <code>.js</code> file), or add <b>MCP</b> once for live edits from the web.</p>
      <SongBrief guide/>
      <p>Paste the prompt above (or <a href="/SKILL.md">128.computer/SKILL.md</a>) into your AI. Already have a song open? Click <b>Agent</b> beside Share and choose <b>Folder</b>, <b>MCP</b> or <b>File / Paste</b>.</p>
      <h2>Pick how your AI runs</h2>
      <nav aria-label="Connection help" className="guideRoutes">
        <a href="#agent-folder-mode">Best · App or terminal + folder</a>
        <a href="#agent-chat">Web chat · Paste (⌘V) or drop .js</a>
        <a href="#remote-mcp">Web chat · Live MCP</a>
        <a href="#agent-browser">Browser tab API</a>
      </nav>
      <h3 id="agent-folder-mode">Local folder</h3>
      <p><b>If your agent made the song,</b> open its link in desktop Chrome or Edge. Click <b>Choose the folder…</b>, select the folder your agent named and confirm <b>Connect folder</b>. When the song opens, press Play. Ask for one change and listen again after the file reloads.</p>
      <details className="guideExtra">
        <summary>Start a local file yourself</summary>
      <Shot name="setup">Choose <b>New song → Open a folder…</b> in Chrome or Edge. Select a music folder, allow access and click <b>Connect folder</b>.</Shot>
      <Shot name="folder"><b>Create AGENTS.md</b> starts unchecked. Select it to add <a href="/AGENTS.md">song instructions</a> and links to optional skills. You can preview the file before connecting. 128 Computer preserves existing files, even empty ones.</Shot>
      <p>Choose <b>Start with a beat</b> for three playable tracks. For a blank file, enter <b>Night Bus</b> and choose <b>Create empty song</b>. Open that same folder in Codex or Claude Code. Try “Read AGENTS.md if present. In night-bus.js, write a house beat at 120 BPM in Strudel. Bring in the bass at bar 3.” 128 Computer reloads the file on save. Press Play when the tracks appear.</p>
      </details>
      <details className="guideExtra"><summary>Move songs, switch folders or restore a version</summary>
      <p>On the home screen, choose <b>Table view</b> beside the filter. Click a column heading to sort, or use the arrow keys on a song name and press Enter to open it. Search covers the library, browser songs and the active folder.</p>
      <p>Drag a song between <b>Your songs</b> and a folder to copy it. You can drag from the sidebar, grid, table or open song title. Dropping a Library song creates a remix with its credits. You can also right-click a song to choose where to copy it.</p>
      <p>The original stays in place. The copy includes your current edits and mix. Mixer settings stay in this browser. Private recordings and folder plugins still need their original sources.</p>
      <p>Right-click a folder name in the sidebar and choose <b>Copy path</b> to send its location to your agent. If prompted, paste the path once. On a Mac, select the folder in Finder and press <kbd>⌥⌘C</kbd>. Use <b>Edit path</b> if you move the folder.</p>
      <p>Choose the current folder name to add another folder or switch back. Give each folder a distinct name. One folder is active at a time, and 128 Computer follows its songs, sounds, plugins and agent edits. Switching folders leaves your files in place.</p>
      <p>For a browser or folder song, open <b>More → Version history</b>. Name a take before a big change, preview earlier versions from any bar and restore one or save a copy. 128 Computer groups rapid edits and keeps the last 30 automatic versions plus named checkpoints. They contain song code only and stay out of shared links and project ZIPs.</p>
      </details>
      <h3 id="agent-browser">Chrome · Work in this tab</h3>
      <p>Use this only if the agent can run JavaScript in your 128 Computer tab. Opening Chrome on its own does not grant access. For a new song, ask the agent to make a separate draft. Check <b>Your songs</b> for the result.</p>
      <h2 id="remote-mcp">Connect Claude or ChatGPT with MCP</h2>
      <p>MCP lets your chat ask 128 Computer to create a song, check a mix or work on one song you approve. Keep the song tab open for live requests. Your browser renders the music. No 128 Computer account or local server is required.</p>
      <GuidePrompt label="Copy server URL">https://128.computer/mcp</GuidePrompt>
      <details className="guideExtra"><summary>Add the connector to your chat</summary>
      <ul>
        <li><b>Claude</b> — In <a href="https://claude.ai/settings/connectors" target="_blank" rel="noopener noreferrer">Connectors</a>, choose <b>Add → Custom → Web</b>. Name it 128 Computer, paste the URL and choose <b>No sign in</b>. See <a href="https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities">Claude’s connector guide</a>.</li>
        <li><b>ChatGPT</b> — On the web, open <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener noreferrer">Plugins</a> and choose <b>Add → Add custom MCP server</b>. Enter the URL, select <b>No authentication</b>, review the notice and create the plugin. Availability depends on your plan and workspace. See <a href="https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt">ChatGPT’s setup and permissions</a>.</li>
        <li><b>Other clients</b> — Choose a remote server with Streamable HTTP and no sign-in. Name it <b>128 Computer</b>. If your workspace manages connectors, ask the owner to enable it.</li>
      </ul>
      <p>On a shared workspace, check who will have access before adding a connector. If it’s already installed, select <b>128 Computer</b> in your chat’s tools.</p>
      </details>
      <details className="guideExtra"><summary>My chat can’t find a tool</summary>
      <p><b>Missing <code>create_song</code> or <code>connect_studio</code>?</b> Refresh the connector’s tools and make sure write actions (or Developer Mode in ChatGPT custom connectors) are enabled, or ask your workspace admin to allow them, then start a new chat. Until then, your chat can still send a code block you <a href="#agent-chat">paste with <kbd>⌘V</kbd></a>.</p>
      </details>
      <details className="guideExtra"><summary>Find the connector in the studio</summary>
      <Shot name="connector">For an open song, choose <b>Agent → Chat with MCP → Connect ChatGPT or Claude</b> to copy the URL.</Shot>
      </details>
      <details className="guideExtra"><summary>Make a first song and check the audio</summary>
      <p>Start in chat. You don’t need an open song, a folder or a GitHub account.</p>
      <GuidePrompt>Use 128 Computer to write eight bars of house at 120 BPM. Bring a soft piano in at bar 3. Start with get_started. Call create_song with the complete song and send me the approval link. Keep the session key private.</GuidePrompt>
      <ol>
        <li>Open the link within five minutes. Review the code and permissions. Only trust code you understand. Choose <b>Create and connect</b> to save a new song in this browser.</li>
        <li>Press Play to hear it. Leave the tab open and return to chat. With audio enabled, the studio sends up to five seconds of the opening to the chat. Uncheck audio for levels alone.</li>
      </ol>
      <Shot name="create">Check the draft and choose what your chat can do. The song stays in <b>Your songs</b> after you disconnect.</Shot>
      <GuidePrompt>Approved. Check studio_status. Request audio starting at bar 3 and listen to the piano entrance if you can. Tell me what you heard or measured. Propose one change for review, then check the same passage after I approve it.</GuidePrompt>
      <p>Some chats only receive text. Ask for <code>studio_status</code> with <code>format</code> set to <code>summary</code> for levels. To attach the WAV yourself, open the computer beside Share and choose <b>Download last clip</b> after sending a clip.</p>
      <p>For a guest link instead, ask for <code>preview_song</code>. Anyone with that link can read the source. Keep private material out of previews.</p>
      </details>
      <details className="guideExtra"><summary>Check a song you already have open</summary>
      <p>Keep your song open, or try <a href="/s/iron-bend" target="_blank" rel="noopener">Iron Bend</a> as an example. Send this in the chat.</p>
      <GuidePrompt>Use 128 Computer to check my open song for clipping. Start with get_started. Call connect_studio with initial set to measure. Give me just the approval link and wait. Keep the session key private.</GuidePrompt>
      <ol>
        <li>Open the link within five minutes in the same browser profile. Choose the song if prompted. Only approve a link you requested.</li>
        <li>Mix and score measurements are included. The four extra permissions start checked. For a meter check alone, uncheck all four and click <b>Allow for this song</b>.</li>
        <li>Leave the song tab open. Return to the chat and say “Approved. Check studio_status and tell me the peak, RMS and whether the mix clipped.”</li>
      </ol>
      <Shot name="approval">The song name and permissions appear before you connect. Reading code includes comments. Audio clips may include private sounds.</Shot>
      <p>If the chat says <b>queued</b>, keep the song open and ask it to check again in a few seconds. If the link expired or was used, request a fresh one. Review every proposed code change before running it.</p>
      <Shot name="paired">Click the computer beside Share to see access or <b>Disconnect</b>. Switching songs, closing the song tab or reaching one hour also stops new work.</Shot>
      </details>
      <details className="guideExtra"><summary>Follow an edit or disconnect</summary>
      <p>Select a track and ask your agent to check it. Agents can show their name, a cursor and a short note. The name comes from the agent. Approving a code change highlights the affected tracks. Settings lets you turn off the cursor or edit notifications.</p>
      <p>Other tabs on the same project in this browser can follow activity and saved changes. Keep the connected tab open for approvals. Use the song code permission to share your selection, or approve that request once.</p>
      <p>Keep the chat private. Anyone with the session key can use your grant. Your chat may retain results. See <a href="/privacy#remote">how sharing works</a>.</p>
      <p>Ready to keep a version? <a href="/guide/github#github-mcp">Save with GitHub MCP</a> or <a href="/guide/songs#share">export your project</a>. For integrations, <a href="/api/v1">browse the JSON API</a> and <a href="/guide/for-agents#agent-mcp">read the remote tool reference</a>.</p>
      </details>
      <h3 id="agent-chat">Chat without a connector</h3>
      <p>Ask your AI for a Strudel song, click <b>Copy</b> on its code block, and press <kbd>⌘V</kbd> (<kbd>Ctrl+V</kbd>) anywhere on 128 Computer—or drop a <code>.js</code> file onto the library. For the next pass, click <b>Agent → File / Paste → Copy prompt + code</b>.</p>
      <Shot name="agent">Open the computer button beside Share and describe your change. With <b>Chat without MCP</b> selected, <b>Copy prompt + code</b> includes your current draft. You decide where to paste it.</Shot>

      <h2>More options</h2>
      <details className="guideExtra" id="custom-prompt"><summary>Get instructions for a specific setup</summary>
      <p>Pick Folder for local files, Chrome for an authorized tab, or Chat app for the connector or manual transfer. Copy this prompt if you want to start with your own idea.</p>
      <div className="guideSetup"><AgentSetup/></div>
      </details>
      <h2 id="skills">Optional skills</h2>
      <p>Give your agent <a href="/SKILL.md">SKILL.md</a> once. Producer handles a whole song. Choose one specialist for a specific task. Your agent can read each skill online. To install them for an agent like Claude Code, Codex or Cursor, run <code>npx skills add 128-Computer/skills</code>.</p>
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
