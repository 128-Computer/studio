// SPDX-License-Identifier: AGPL-3.0-or-later
// One community song. Rendered at build time for songs in the index, and by
// the fallback shell for songs merged since.
import Markdown from '../docs/Markdown'
import CommunityCover from './CommunityCover'
import {facts, studioPath, type CommunityCollection, type CommunitySong} from '../../lib/community'

const STEPS = '1000100010001000'
// Notes are untrusted: no bar buttons, and their headings get no ids.
const NO_BARS = {bars: 0, jump() {}}

export function CommunityFrame({label, children}: {label: string, children: React.ReactNode}) {
  return <main className="about">
    <header className="aboutBand">
      <nav className="aboutNav"><a href="/community" className="aboutBack">← Community</a><a href="/" className="aboutBack">128 Computer</a></nav>
      <h1 className="communityTitle">{label}</h1>
      <div className="aboutBandRow">
        <span>COMMUNITY</span>
        <span className="coverSteps">{[...STEPS].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
        <span>128.COMPUTER</span>
      </div>
    </header>
    <article className="aboutBody">{children}</article>
  </main>
}

export default function CommunitySongView({song, notes, collection}: {song: CommunitySong, notes: string | null, collection?: CommunityCollection | null}) {
  const {owner, repo, commit, path} = song.source
  const github = `https://github.com/${owner}/${repo}/blob/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`
  const line = facts(song)
  return <CommunityFrame label={song.title}>
    <div className="communityHero">
      <CommunityCover song={song} eager/>
      <div className="communityHeroText">
        {song.by && <p className="communityBy">by {song.by}</p>}
        {line && <p className="note">{line}{song.bars ? ` · ${song.bars} bars` : ''}</p>}
        {song.description && <p className="lede">{song.description}</p>}
        {song.remix && <p className="note">Remix of {song.remix}</p>}
        <p className="communityActions">
          <a className="button primary" href={'/p' + studioPath(song)}>Listen</a>
          <a className="button quiet" href={'/r' + studioPath(song)}>Open in 128 Computer</a>
          <a className="button quiet" href={github} target="_blank" rel="noopener noreferrer">Code on GitHub</a>
        </p>
      </div>
    </div>
    {collection && <p className="note">Part of <b>{collection.title}</b>{collection.by ? ` by ${collection.by}` : ''}.</p>}
    {notes?.trim() && <>
      <h2 id="notes">Liner notes</h2>
      <div className="communityNotes"><Markdown text={notes} song={NO_BARS}/></div>
    </>}
    <p className="note communityPinned">Picked for the community by its maintainers. 128 Computer opens the code from {owner}/{repo} at commit <code>{commit.slice(0, 7)}</code>, and shows it with the checks before anything plays.</p>
  </CommunityFrame>
}
