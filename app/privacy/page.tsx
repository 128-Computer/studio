// SPDX-License-Identifier: AGPL-3.0-or-later
import {pageMeta} from '../../lib/site'

export const metadata = pageMeta({
  title: 'Privacy',
  description: 'What 128.computer keeps when you sign in with GitHub, what it never keeps, and how to delete your account.',
  path: '/privacy',
})

export default function Privacy() {
  return <main className="about">
    <header className="aboutBand">
      <nav className="aboutNav"><a href="/" className="aboutBack">← Songs</a><a href="/about" className="aboutBack">About</a></nav>
      <h1>PRIVACY</h1>
      <div className="aboutBandRow"><span>WHAT WE KEEP</span><span>AND WHAT WE DON&apos;T</span></div>
    </header>
    <article className="aboutBody">
      <p className="lede">You don&apos;t need an account to use 128.computer. If you sign in with GitHub, we keep a small profile. Your songs stay with you.</p>

      <h2 id="sign-in">When you sign in with GitHub</h2>
      <ul>
        <li>Your GitHub profile: account number, username, name and avatar link.</li>
        <li>Your email address, if GitHub shares it with us. It is your primary, verified address.</li>
        <li>When you joined, when you were last here and how many times you have signed in.</li>
        <li>Counts of what you did while signed in: saves to GitHub, share links and community submissions. Only the counts, not what you saved or shared.</li>
      </ul>
      <p>Your browser keeps your GitHub access and refresh tokens together in an encrypted cookie that only our sign-in service can read. This lets you stay signed in across tabs. The studio uses a short-lived copy of the access token in memory. We don&apos;t store tokens on our servers.</p>

      <h2 id="remote">When you connect an agent</h2>
      <p>Only approve a link you requested in your own chat. The link expires in five minutes and works once. For up to one hour, the chat can ask this tab for measurements of the selected song. Sharing code and selection (track, view, playback state and bar), sending short audio clips, adjusting the mixer and controlling playback are checked by default. Uncheck any of these before approving. Review each proposed code change before it runs.</p>
      <p>For a new song, the relay holds an encrypted draft while you review it. Anyone with the unused approval link can see this draft. Approving saves a new browser song and returns the opening levels and, if enabled, up to five seconds of audio. The studio keeps the last shared clip available to download while connected.</p>
      <p>Tabs open on the same project in this browser can show agent activity and follow saved changes. Only the connected tab handles the chat’s requests. Agent names are self-reported.</p>
      <p>If your chat asks for GitHub details, you can share the studio’s sign-in status and one linked song’s repository, branch, file path and saved revision. You review this separately each time. The studio sends no GitHub token. A GitHub connector in your chat has its own permissions.</p>
      <p>The relay processes requests and results, including source or audio you choose to send. It encrypts the latest request or result in temporary storage. The next request replaces the result. Disconnecting clears it. If the browser closes without notifying the relay, your chat can still retrieve the last result until the session expires. Expired sessions are inaccessible and are removed when new connections are requested. Your chat provider may keep what you share.</p>
      <p>Click the computer beside Share to disconnect. Switching songs or closing the studio tab also stops processing. A guest preview link is separate. Anyone with that link can read the song.</p>
      <h2 id="never">What stays on your device unless you share it</h2>
      <ul>
        <li>Your songs. They live in this browser, in a folder on your computer or in your own GitHub repositories.</li>
        <li>Your samples and recordings.</li>

      </ul>

      <h2 id="usage">Anonymous usage counts</h2>
      <p>128 Computer counts a few things per day, such as plays, new songs and share links, so we can see what gets used. Each count is a day, an event name and a number. It carries no name, account, address or device.</p>

      <p>We use <a href="https://usefathom.com/privacy" rel="noopener noreferrer">Fathom Analytics</a> to count page visits and see which sites send visitors here. We group local projects and GitHub links by type so the page paths we report exclude filenames, repository names and unlisted Gist IDs. Song code in a link’s fragment stays out of those counts.</p>

      <h2 id="email">Email</h2>
      <p>We store your verified GitHub email in our account database. The updates box starts checked. Choose <b>Subscribe and continue</b> to join the list. Uncheck it, choose <b>No thanks</b> or dismiss the prompt to skip updates. Only subscribed addresses appear in the admin mailing list export. Change it any time with <b>Email updates</b> in the account menu.</p>

      <h2 id="delete">Deleting your account</h2>
      <p>Open the account menu in 128 Computer and choose <b>Delete my account</b>. That removes your profile, email and sign-in history and signs you out. The anonymous daily counts aren&apos;t linked to you, so they stay. To remove the app&apos;s access on GitHub too, revoke it in <a href="https://github.com/settings/apps/authorizations" target="_blank" rel="noopener noreferrer">GitHub settings</a>.</p>

      <h2 id="contact">Contact</h2>
      <p>Questions or requests about your data: email <a href="mailto:hello@128.computer">hello@128.computer</a>.</p>
    </article>
  </main>
}
