import {GuidePage, OnThisPage, Shot, guideMeta} from '../parts'
import GuidePrompt from '../GuidePrompt'
import '../guide.css'

export const metadata = guideMeta('github')

export default async function Page() {
  return <GuidePage slug="github">
    <article className="aboutBody">
      <OnThisPage slug="github"/>

      <h2 id="github">Choose songs from GitHub</h2>
      <p>Sign in from the sidebar. Under <b>From your GitHub</b>, choose <b>Choose repositories</b>. Select the repositories you want in this browser and click <b>Apply</b>. Use the settings button beside the heading to change your list.</p>
      <p>Missing a repository? Choose <b>Install app</b> for a new account or <b>Manage GitHub access</b> for an existing installation. Configure the app and choose <b>Only select repositories</b>. Return here and refresh the list. GitHub controls access. Your sidebar choices only control browsing.</p>
      <p>The sidebar lists JavaScript files in <code>songs/</code> and folders you’ve used for linked songs. Opening a file creates a linked browser copy. To commit a change, choose <b>Share → Save to GitHub</b> and check the repository, branch and files. If the remote file changed, compare versions before replacing it.</p>
      <p>For agent access, see <a href="/guide/for-agents#agent-share">GitHub tools</a>. For account storage and email preferences, see <a href="/privacy">Privacy</a>.</p>

      <h2 id="github-mcp">Use GitHub MCP with 128 Computer</h2>
      <p>Use 128 Computer for the music and your chat’s GitHub connector for version history. Signing into GitHub in the studio and connecting GitHub to a chat are separate choices. You can use either or both.</p>
      <ol>
        <li><a href="/guide/agent#remote-mcp">Connect your chat to a song</a>. Enable the <a href="https://github.com/github/github-mcp-server">GitHub connector</a> in the same chat. Check that it can write to the intended repository. For read-only access, save from <b>Share → Save to GitHub</b> instead.</li>
        <li>Ask the agent to check the destination. If you already linked this song in the studio, <b>Share GitHub details?</b> lets you review the file, branch and repository before sharing them. This works once per request and grants no GitHub access. Otherwise, tell the agent where you want the file.</li>
        <li>Confirm the repository, visibility, branch and path. Review the changes before committing. A pull request lets you listen and review before merging. Keep private samples, credentials and session keys out of the repository.</li>
      </ol>
      <GuidePrompt>Use 128 Computer and GitHub to save my current song. Use studio_request with action github_status to check for a linked file, then read_code for the current draft. Show me the destination, visibility and changes. If this is new, suggest a file under songs/. Wait for my approval before writing. Stop if someone else changed the file.</GuidePrompt>
      <p>A GitHub connector commit does not update the studio’s linked copy automatically. Compare the new version before saving over it. A song file contains code. For browser mix settings and private recordings, keep a <a href="/guide/songs#share">project ZIP</a> too.</p>
      <h3>Share a song or a remix</h3>
      <p>For a private repository, send the GitHub file link only to collaborators who have access. For a public song, check that its samples are public and licensed for sharing. Pin a commit for a particular take or use a branch to follow future changes.</p>
      <GuidePrompt>Verify this song is public in GitHub. Use github_song_links with the saved commit SHA and file path. Give me a listening link and a remix link. If the file is private, stop and keep it private.</GuidePrompt>
      <p>Try the public example. <a href="/p/gh/128-Computer/library/main/songs/iron-bend.js">Listen to Iron Bend</a> or <a href="/r/gh/128-Computer/library/main/songs/iron-bend.js">open it for remixing</a>.</p>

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
    </article>
  </GuidePage>
}
