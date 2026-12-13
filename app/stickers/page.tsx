// SPDX-License-Identifier: GPL-3.0-or-later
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
      <p className="lede">Stick them on anything: your agent's pull requests, your set times, your laptop. Every sticker is a standalone SVG with its die-cut border built in. On the workspace they play along with whatever's on; press Play along to see how each one moves.</p>
      <StickerSheet/>
    </article>
  </main>
}
