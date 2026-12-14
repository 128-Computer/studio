// SPDX-License-Identifier: AGPL-3.0-or-later
import Catalog from '../../../components/catalog/Catalog'
import SoundList from '../../../components/catalog/SoundList'
import {packById, previewBank, publishedPacks} from '../../../lib/server/directories'
import {pageMeta} from '../../../lib/site'

export const dynamicParams = false
export async function generateStaticParams() {
  return (await publishedPacks()).map(({id}) => ({id}))
}

type Props = {params: Promise<{id: string}>}
export async function generateMetadata({params}: Props) {
  const p = await packById((await params).id)
  return pageMeta({title: p.name + ' sound pack', description: p.description, path: '/sounds/' + p.id})
}

export default async function SoundPack({params}: Props) {
  const p = await packById((await params).id)
  return <Catalog section="sounds" title={p.name} count={p.sounds.length + ' sounds'}>
    <p>{p.description}</p>
    <details>
      <summary>Credits and license</summary>
      <p>{p.credit}</p>
      <p>{p.license}</p>
      <a href={'/packs/' + p.id + '/manifest.json'}>Pack manifest</a>
    </details>
    <SoundList banks={[await previewBank(p)]} single/>
  </Catalog>
}
