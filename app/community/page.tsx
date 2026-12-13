// SPDX-License-Identifier: GPL-3.0-or-later
import CommunityBrowser from '../../components/community/CommunityBrowser'
import {loadBuildIndex, REPO_URL, SUGGEST_URL} from '../../lib/community'
import {pageMeta} from '../../lib/site'

export const metadata = pageMeta({
  title: 'Community',
  description: 'Songs made in 128.computer by people and their agents, picked by the maintainers. Open one in 128 Computer, or suggest a song.',
  path: '/community',
})

const STEPS = '1000100010001000'

export default async function Community() {
  const index = await loadBuildIndex()
  return <main className="about">
    <header className="aboutBand">
      <nav className="aboutNav"><a href="/" className="aboutBack">← Songs</a><a href="/guide" className="aboutBack">Guide</a></nav>
      <h1>COMMUNITY</h1>
      <div className="aboutBandRow">
        <span>SONGS FROM EVERYONE</span>
        <span className="coverSteps">{[...STEPS].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
        <span>PICKED</span>
      </div>
    </header>
    <article className="aboutBody communityBody">
      <p className="lede">Songs made in 128.computer by people and their agents. Each one is pinned to the exact commit a maintainer read and listened to, so what you open is what was picked.</p>
      <CommunityBrowser initial={index}/>
      <h2 id="suggest">Suggest a song</h2>
      <p>Made something, or heard a song in a public GitHub repository that belongs here? Tell us about it.</p>
      <p><a className="button primary" href={SUGGEST_URL}>Suggest a song</a></p>
      <h2 id="how">How songs get here</h2>
      <ul>
        <li>Maintainers pick every song. Nothing is listed automatically.</li>
        <li>Anyone, or their agent, can suggest a song with the <a href={SUGGEST_URL}>suggestion form</a> or open a pull request on <a href={REPO_URL}>128-Computer/community</a>.</li>
        <li>A picked song is pinned to a commit. Later changes in its repository don't reach this page until a maintainer picks them again.</li>
        <li>Songs are code. 128 Computer shows the code and the checks before anything plays.</li>
      </ul>
      <h2 id="link">Share without a pick</h2>
      <p>Any song in a public GitHub repository or gist opens in 128 Computer from a link: <code>128.computer/gh/&lt;owner&gt;/&lt;repo&gt;/&lt;branch&gt;/&lt;path&gt;.js</code> or <code>128.computer/gist/&lt;id&gt;</code>.</p>
    </article>
  </main>
}
