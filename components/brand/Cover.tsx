// A song's cover. Large covers are drawn by a cover style from covers/
// (see lib/covers.ts), from the song's own facts; small ones show the tempo
// in the song's colour pair.
import {memo} from 'react'
import {pairFor} from '../../lib/brand'
import {coverComponent, coverStyles, parseCover, withDefaults} from '../../lib/covers'
import {kit, W, H, rng} from '../covers/kit'

const STEPS = '1000100010001000'

function Classic({song}) {
  return <>
    <span className="coverTop"><span>128.COMPUTER</span><span>{song.bpm} BPM</span></span>
    <span className="coverTitle">{song.title}</span>
    <span className="coverMeta"><span>{(song.key || '').toUpperCase()}</span><span>{song.bars} BARS</span></span>
    <span className="coverSteps">{[...STEPS].map((s, i) => <i key={i} className={s === '1' ? 'on' : ''}/>)}</span>
  </>
}

export function coverProps(song) {
  const {style, palette, params} = parseCover(song.cover ?? '')
  const pair = pairFor(palette ? {...song, cover: palette} : song)
  const manifest = coverStyles().find(s => s.id === style)
  return {style, ground: pair.ground, ink: pair.ink, params: withDefaults(manifest, params)}
}

// res picks the raster size for styles that draw images: thumb, card or full.
function Cover({song, size = 'small', res = undefined, className = '', overlay = null}) {
  const {style, ground, ink, params} = coverProps(song)
  const css = {'--ground': ground, '--ink': ink}
  const Style = style !== 'classic' && coverComponent(style)
  if (size === 'small' && !(Style && String(song.cover ?? '').trim())) return <span className={'cover ' + className} style={css} aria-hidden="true">{song.bpm}</span>
  if (!Style) return <span className={'coverLarge ' + className} style={css} aria-hidden="true"><Classic song={song}/></span>
  return <span className={(size === 'small' ? 'cover coverThumb ' : 'coverLarge coverDrawn ') + className} style={css} aria-hidden="true">
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      <CoverArtwork song={song} Style={Style} params={params} ground={ground} ink={ink} res={res ?? (size === 'small' ? 'thumb' : 'full')}/>
      {overlay}
    </svg>
  </span>
}

// Generated artwork only depends on the song and display props.
export default memo(Cover)

// Shared by the interactive covers and the static social preview renderer.
export function CoverArtwork({song, Style, params, ground, ink, res = 'full'}) {
  const seed = `${song.slug}:${song.title}:${params.seed ?? ''}`
  return <>
    <rect width={W} height={H} fill={ground}/>
    <Style song={song} facts={song.facts ?? {tracks: [], uses: []}} credits={song.credits ?? []} params={params} ground={ground} ink={ink} rand={key => rng(seed + ':' + key)} seed={seed} kit={kit} res={res}/>
  </>
}
