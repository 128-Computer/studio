// SPDX-License-Identifier: AGPL-3.0-or-later
import StickerSheet from '../../components/stickers/StickerSheet'
import {pageMeta} from '../../lib/site'

export const metadata = pageMeta({
  title: 'Stickers',
  description: 'The 128.computer sticker pack: the drummer, the computer and the rest, as standalone SVGs with die-cut borders. Free to download.',
  path: '/stickers',
})

export default function Stickers() {
  return <main className="about">
    <header className="aboutBand">
      <a href="/about" className="aboutBack">← About</a>
      <h1>STICKERS</h1>
      <div className="aboutBandRow"><span>128.COMPUTER SPARE PARTS</span><span>{'24 SVG'}</span></div>
    </header>
    <article className="aboutBody">
      <p className="lede">Press Play along to see the stickers move to the beat. Download any sticker as an SVG with a die-cut border for your set list, cover art, or laptop.</p>
      <StickerSheet/>
    </article>
  </main>
}
