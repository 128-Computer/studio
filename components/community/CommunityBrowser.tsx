'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useMemo, useState} from 'react'
import {SegmentedControl} from '../ui'
import CommunityCard from './CommunityCard'
import {useCommunity} from './useCommunity'
import {SUGGEST_URL, songTime, type CommunityIndex, type CommunitySong} from '../../lib/community'

type Sort = 'newest' | 'title' | 'bpm'
const SORTS: {id: Sort, label: string}[] = [{id: 'newest', label: 'Newest'}, {id: 'title', label: 'Title'}, {id: 'bpm', label: 'BPM'}]
const order: Record<Sort, (a: CommunitySong, b: CommunitySong) => number> = {
  newest: (a, b) => songTime(b) - songTime(a) || a.title.localeCompare(b.title),
  title: (a, b) => a.title.localeCompare(b.title, undefined, {sensitivity: 'base'}),
  bpm: (a, b) => (a.bpm ?? Infinity) - (b.bpm ?? Infinity) || a.title.localeCompare(b.title),
}

export default function CommunityBrowser({initial = null, onOpen}: {initial?: CommunityIndex | null, onOpen?: (s: CommunitySong) => void}) {
  const {status, index} = useCommunity(initial)
  const [genre, setGenre] = useState('')
  const [sort, setSort] = useState<Sort>('newest')
  const songs = index?.songs ?? []
  const genres = useMemo(() => [...new Set(songs.map(s => s.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [songs])
  const shown = useMemo(() => songs.filter(s => !genre || s.genre === genre).sort(order[sort]), [songs, genre, sort])
  const bySlug = useMemo(() => new Map(songs.map(s => [s.slug, s])), [songs])
  const featured = songs.filter(s => s.featured)
  const collections = (index?.collections ?? []).filter(c => c.songs.length).sort((a, b) => Number(b.featured) - Number(a.featured))

  if (status === 'loading') return <p className="note communityNote" aria-live="polite">Loading songs from GitHub…</p>
  if (status === 'closed') return <p className="note communityNote">The community list isn't open yet. You can still <a href={SUGGEST_URL}>suggest a song</a>.</p>
  if (!songs.length) return <p className="note communityNote">No songs yet. <a href={SUGGEST_URL}>Suggest the first one</a>.</p>

  return <div className="communityBrowser">
    {featured.length > 0 && <section aria-labelledby="community-featured">
      <div className="welcomeSection"><h2 id="community-featured">Featured</h2></div>
      <div className="welcomeGrid communityFeaturedGrid">
        {featured.map(s => <CommunityCard key={s.slug} song={s} onOpen={onOpen} large/>)}
      </div>
    </section>}
    <section aria-labelledby="community-all">
      <div className="welcomeSection communityTools">
        <h2 id="community-all">All songs · {shown.length}</h2>
        <span className="communityFilters">
          {genres.length > 1 && <select aria-label="Filter by genre" value={genre} onChange={e => setGenre(e.target.value)}>
            <option value="">All genres</option>
            {genres.map(g => <option key={g} value={g}>{g}</option>)}
          </select>}
          <SegmentedControl className="segmented communitySort" label="Sort songs" value={sort} onChange={id => setSort(id as Sort)} items={SORTS}/>
        </span>
      </div>
      <div className="welcomeGrid">{shown.map(s => <CommunityCard key={s.slug} song={s} onOpen={onOpen}/>)}</div>
    </section>
    {collections.length > 0 && <section aria-labelledby="community-collections">
      <div className="welcomeSection"><h2 id="community-collections">Collections</h2></div>
      {collections.map(c => <div key={c.id} className="communityCollection">
        <p className="communityCollectionHead"><b>{c.title}</b>{c.by && <span> · by {c.by}</span>}</p>
        {c.description && <p className="note">{c.description}</p>}
        <div className="communityRow">{c.songs.map(slug => bySlug.get(slug)).filter(Boolean).map(s => <CommunityCard key={s.slug} song={s} onOpen={onOpen}/>)}</div>
      </div>)}
    </section>}
  </div>
}

// The start screen's short row. Hidden until there are featured songs.
export function CommunityRow({onOpen, onSeeAll}: {onOpen: (s: CommunitySong) => void, onSeeAll: () => void}) {
  const {index} = useCommunity()
  const featured = (index?.songs ?? []).filter(s => s.featured).slice(0, 6)
  if (!featured.length) return null
  return <section className="communityHome" aria-labelledby="community-home">
    <div className="welcomeSection">
      <h2 id="community-home">From the community</h2>
      <button type="button" className="linkButton" onClick={onSeeAll}>See all</button>
    </div>
    <div className="welcomeGrid">{featured.map(s => <CommunityCard key={s.slug} song={s} onOpen={onOpen}/>)}</div>
  </section>
}
