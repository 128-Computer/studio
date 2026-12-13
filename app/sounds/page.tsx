// SPDX-License-Identifier: GPL-3.0-or-later
import Catalog from '../../components/catalog/Catalog'
import SoundList from '../../components/catalog/SoundList'
import {publishedPacks, previewBank} from '../../lib/server/directories'
import {pageMeta} from '../../lib/site'

export const metadata = pageMeta({
  title: 'Sounds', path: '/sounds',
  description: 'Audition public sound packs for Strudel, explore recordings and credits, and copy sounds into your songs on 128.computer.',
})

export default async function Sounds() {
  const banks = await Promise.all((await publishedPacks()).map(previewBank))
  return <Catalog section="sounds" count={banks.length + ' packs · ' + banks.reduce((n, b) => n + b.sounds.length, 0) + ' sounds'}>
    <SoundList banks={banks}/>
  </Catalog>
}
