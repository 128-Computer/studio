// SPDX-License-Identifier: GPL-3.0-or-later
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

      <h2 id="never">What we never keep</h2>
      <ul>
        <li>Your songs. They live in this browser, in a folder on your computer or in your own GitHub repositories.</li>
        <li>Your samples and recordings.</li>
        <li>Passwords. GitHub handles sign-in.</li>
      </ul>

      <h2 id="usage">Anonymous usage counts</h2>
      <p>128 Computer counts a few things per day, such as plays, new songs and share links, so we can see what gets used. Each count is a day, an event name and a number. It carries no name, account, address or device.</p>

      <h2 id="email">Email</h2>
      <p>We store your verified GitHub email in our account database. The updates box starts checked. Choose <b>Subscribe and continue</b> to join the list. Uncheck it, choose <b>No thanks</b> or dismiss the prompt to skip updates. Only subscribed addresses appear in the admin mailing list export. Change it any time with <b>Email updates</b> in the account menu.</p>

      <h2 id="delete">Deleting your account</h2>
      <p>Open the account menu in 128 Computer and choose <b>Delete my account</b>. That removes your profile, email and sign-in history and signs you out. The anonymous daily counts aren&apos;t linked to you, so they stay. To remove the app&apos;s access on GitHub too, revoke it in <a href="https://github.com/settings/apps/authorizations" target="_blank" rel="noopener noreferrer">GitHub settings</a>.</p>

      <h2 id="contact">Contact</h2>
      <p>Questions or requests about your data: email <a href="mailto:hello@128.computer">hello@128.computer</a>.</p>
    </article>
  </main>
}
