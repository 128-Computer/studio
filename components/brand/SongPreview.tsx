// SPDX-License-Identifier: AGPL-3.0-or-later
import type {LibrarySong} from '../../lib/contracts'
import {DISPLAY, MONO} from '../../lib/brand'
import {coverComponent} from '../../lib/covers'
import {formatTime} from '../../lib/song/parse'
import {PREVIEW_SIZE} from '../../lib/site'
import {kit} from '../covers/kit'
import {CoverArtwork, coverProps} from './Cover'
import ProviderMark from './ProviderMark'

function RecordDisc({color}: {color: string}) {
  return <g transform="translate(994 300)">
    <defs>
      <linearGradient id="vinyl" x1="0" y1="0" x2="1" y2=".36">
        <stop stopColor="#080809"/>
        <stop offset=".3" stopColor="#323235"/>
        <stop offset=".59" stopColor="#09090a"/>
        <stop offset=".88" stopColor="#28282a"/>
        <stop offset="1" stopColor="#101011"/>
      </linearGradient>
    </defs>
    <circle r="247" fill="url(#vinyl)" stroke="#080808" strokeWidth="5"/>
    {Array.from({length: 49}, (_, i) => <circle key={i} r={244 - i * 3} fill="none"
      stroke="#ffffff" strokeOpacity={i % 10 === 0 ? .23 : .09} strokeWidth={i % 10 === 0 ? 1.8 : 1}/>)}
    <circle r="83" fill={color}/>
    <circle r="75" fill="none" stroke="#000" strokeOpacity=".35"/>
  </g>
}

// Keep the jacket's original 4:5 canvas, including its seed and style-specific parameters.
export function SongPreview({song}: {song: LibrarySong}) {
  const {style, ground, ink, params} = coverProps(song)
  const Style = coverComponent(style)
  const maker = song.credits.find(c => c.maker)?.maker
  const byline = song.by.length > 30 ? song.by.slice(0, 29) + '…' : song.by
  const genre = song.genre?.toUpperCase() || 'WRITTEN IN CODE'
  const steps = song.facts.tracks.find(t => t.kind === 'kick' && t.steps.includes('1'))?.steps || '1000100010001000'
  return <svg xmlns="http://www.w3.org/2000/svg" {...PREVIEW_SIZE} viewBox="0 0 1200 630" fill={ground}>
    <rect width="1200" height="630" fill={ink}/>
    <RecordDisc color={ground === '#0c0c0d' ? ink : ground}/>
    <g transform="translate(620 65) rotate(-6 200 250)">
      <rect x="8" y="12" width="400" height="500" fill="#000" opacity=".22"/>
      <svg width="400" height="500" viewBox="0 0 400 500" overflow="hidden">
        {Style ? <CoverArtwork song={song} Style={Style} params={params} ground={ground} ink={ink}/> :
          <g fill={ink}>
            <rect width="400" height="500" fill={ground}/>
            <kit.Mono x={20} y={32} fill={ink}>128.COMPUTER</kit.Mono>
            <kit.Mono x={380} y={32} fill={ink} anchor="end">{song.bpm} BPM</kit.Mono>
            <kit.Title title={song.title} fill={ink} y={423} maxSize={85} lines={3}/>
            <kit.Mono x={20} y={470} fill={ink}>{song.bars} BARS</kit.Mono>
          </g>}
      </svg>
    </g>
    <g fontFamily={MONO} fontSize={22} fontWeight={700}>
      <text x="58" y="79" fontSize={26} letterSpacing="1">128.COMPUTER</text>
      {[...steps.slice(0, 16)].map((hit, i) => <rect key={i} x={318 + i * 15} y={63} width={10} height={14}
        stroke={ground} strokeWidth={2} fill={hit === '1' ? ground : 'none'}/>)}
      <path d="M58 105H554M58 510H554" stroke={ground} strokeWidth="3"/>
      {byline && <g transform="translate(58 436)">
        {maker && <g color={ground} transform="scale(1.9)"><ProviderMark maker={maker}/></g>}
        <text x={maker ? 42 : 0} y={23}>{byline.toUpperCase()}</text>
      </g>}
      <path d="M58 539v26l22-13Z"/>
      <text x="99" y="560" fontSize={Math.min(22, 360 / genre.length)}>{genre}</text>
      <text x="432" y="560" textAnchor="end">{song.bpm} BPM</text>
      <text x="554" y="560" textAnchor="end">{formatTime(song.bars * 240 / song.bpm)}</text>
    </g>
  </svg>
}

// A separate transparent title lets the rasterizer fit the actual glyphs, including
// when the build host uses a different fallback font than the listener's browser.
export function PreviewTitle({song}: {song: LibrarySong}) {
  const {ground} = coverProps(song)
  const title = song.title || song.slug
  const subtitle = title.match(/^(.+) (\([^()]+\))$/)
  const rows = subtitle ? subtitle.slice(1).map(line => line.toUpperCase()) :
    kit.fitTitle(title, {width: 500, maxSize: 185, lines: 3}).rows
  const longest = Math.max(...rows.map(row => row.length), 1)
  const size = Math.min(220, 3600 / longest)
  return <svg xmlns="http://www.w3.org/2000/svg" width={Math.ceil((longest + 1) * size)} height={Math.ceil((rows.length + .5) * size)}>
    {rows.map((row, i) => <text key={i} x={size * .1} y={size * (1 + .88 * i)}
      fontFamily={DISPLAY} fontWeight={800} fontSize={size} letterSpacing="-.025em" fill={ground}>{row}</text>)}
  </svg>
}
