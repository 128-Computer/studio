// SPDX-License-Identifier: AGPL-3.0-or-later
import Catalog from '../../components/catalog/Catalog'
import {publishedPacks, previewBank} from '../../lib/server/directories'
import {soundsMeta} from '../../lib/site'

export const metadata = soundsMeta

export default async function Sounds() {
  const banks = await Promise.all((await publishedPacks()).map(previewBank))
  return <Catalog section="sounds" count={banks.length + ' packs · ' + banks.reduce((n, b) => n + b.sounds.length, 0) + ' sounds'} data={banks}/>
}
