import {GuidePage, OnThisPage, Shot, guideMeta} from '../parts'
import '../guide.css'

export const metadata = guideMeta('songs')

export default async function Page() {
  return <GuidePage slug="songs">
    <article className="aboutBody">
      <OnThisPage slug="songs"/>

      <h2 id="bring">Bring your song</h2>
      <p>In the <a href="/">library</a>, choose <b>New song → Paste code</b>. Paste just the JavaScript, without the surrounding chat text or backticks. Review the code and choose <b>Bring it in</b>. You can also drop a trusted <code>.js</code> file onto the page.</p>
      <Shot name="bring">Here’s the eight-bar <a href="/skills/first-light.js" download>First light ↓</a> example pasted into <b>New song</b>. To open the downloaded file directly, use <b>Choose file…</b>.</Shot>
      <p>Play First light. The kick rests for bar 4. When it returns at 0:07.5, mute the hat to hear how much lift it adds.</p>
      <p>To restore a project, drop the original <code>.zip</code> onto 128 Computer or choose <b>New song → Choose file…</b>. Review the code and recordings first. <b>Import project</b> runs the song, creates a new browser copy and adds the recordings to <b>Your sounds</b>. Only import projects you trust. Identical sounds are reused. If a name conflicts, the import stops and leaves your recordings alone.</p>
      <p>Browser drafts disappear if you clear site data. Use <b>Download song</b> to keep a copy.</p>

      <h2 id="strudel">Open a song link</h2>
      <p>Paste a song link anywhere on the page, or choose <b>New song → Paste code</b>.</p>
      <ul>
        <li><b>strudel.cc</b>: copy the address from your browser’s address bar. It ends in a long <code>#</code> code that carries the whole song, so 128 Computer doesn’t need to fetch anything. A short link like <code>strudel.cc/?abc123</code> keeps the song on strudel.cc. Open it there, copy the code and paste that instead.</li>
        <li><b>GitHub</b>: paste a link to a <code>.js</code> or <code>.strudel</code> file in a public repository, or to a gist. You can also drop a <code>.strudel</code> file onto the page.</li>
      </ul>
      <p>Someone else’s song opens in a sandbox, a separate frame kept apart from your songs, folder and GitHub. Listen first, then choose <b>Trust and keep</b> to copy it into <b>Your songs</b>, or <b>Leave</b>.</p>
      <p>Songs from strudel.cc use the same built-in sounds they use there. Each <code>$:</code> pattern becomes its own track. A song written as one <code>stack(…)</code> shows as a single track. To mix the parts separately, ask your AI to give each one its own label.</p>

      <h2 id="share">Share and export</h2>
      <Shot name="share">Open <b>Share</b> in the toolbar. Choose <b>Download song (.js)</b> for the code, <b>Export project (.zip)</b> to include recordings or <b>Download WAV</b> for the finished audio.</Shot>
      <ul>
        <li><b>Copy listening link</b> opens the song in a player. Try <a href="/p/tension-wire">128.computer/p/tension-wire</a>. Choose <b>Copy remix link</b> to open the same song in the studio at <a href="/r/tension-wire">/r/tension-wire</a>.</li>
        <li><b>Copy embed code</b> gives you a player with each stem on its own row. <b>Copy poster link</b> opens the song’s printable poster. These use the same song address with <code>/embed/</code> or <code>/poster/</code> in front.</li>
        <li>For edits and songs in your browser or folder, the link carries a snapshot of your code. Anyone with the link can read it. The link leaves local recordings on your device. Use a project ZIP to send those too.</li>
        <li>Choose <b>Share → Export video</b> and select <b>Full song</b> or <b>Clip</b>. A clip starts with the current loop or eight bars from the playhead. Drag the two handles, enter bars or seconds, or pick a section or duration from <b>Choose range…</b>. Both bar numbers are included. Pick the cover or a Visuals scene, then choose a square, vertical or wide frame. The song mix includes mixer changes. <b>Use file…</b> takes a finished mix from your device, starting at bar 1. Preview the result before downloading. The browser creates an MP4 or, where needed, a WebM. Nothing gets posted.</li>
        <li>Click <b>Download .js</b> beside Visuals or press <kbd>Ctrl+D</kbd> to download your song’s code, including unsaved edits. On a phone, choose <b>Share → Download song (.js)</b>.</li>
        <li>To move a song with private recordings, choose <b>Share → Export project (.zip)…</b>. Select sounds from this browser or a connected folder. Check for names your code builds dynamically. The ZIP contains the current code and every take of each selected sound. Anyone with the file can extract the recordings. Custom packs and plugins need to be installed separately. <a href="/guide/songs#bring">Import the ZIP on another device</a>.</li>
        <li><b>Download MP3</b> or <b>WAV</b> renders the song, faster than real time.</li>
        <li><a href="/guide/github#github-mcp">Save and share with GitHub MCP</a>. For a GitHub file, send <code>128.computer/p/gh/&lt;owner&gt;/&lt;repo&gt;/&lt;branch&gt;/&lt;file&gt;.js</code>. For a Gist, send <code>128.computer/p/&lt;id&gt;</code>. The file and any samples it loads must be accessible to the listener.</li>
        <li>To be listed on the <a href="/community">community page</a>, open a pull request to the community repository. A maintainer reviews and listens before it's merged.</li>
      </ul>
    </article>
  </GuidePage>
}
