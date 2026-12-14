// SPDX-License-Identifier: AGPL-3.0-or-later
import Catalog from '../../../components/catalog/Catalog'
import Markdown from '../../../components/docs/Markdown'
import CopyCode from '../../../components/catalog/CopyCode'
import Img from '../../../components/ui/Img'
import css from '../../../components/catalog/catalog.module.css'
import {pluginById, publishedPlugins} from '../../../lib/server/directories'
import {listSongs} from '../../../lib/server/library'
import {encodeShare} from '../../../lib/shareCodec'
import {pageMeta} from '../../../lib/site'
import catalog from '../../../catalog.json'

export const dynamicParams = false
export async function generateStaticParams() {
  return (await publishedPlugins()).map(({id}) => ({id}))
}

type Props = {params: Promise<{id: string}>}
export async function generateMetadata({params}: Props) {
  const p = await pluginById((await params).id)
  return pageMeta({title: p.name + ' plugin', description: p.description, path: '/plugins/' + p.id})
}

export default async function PluginPage({params}: Props) {
  const p = await pluginById((await params).id)
  const songs = (await listSongs()).filter(s => catalog.songs.includes(s.slug) && s.facts.uses.includes(p.id))
  const examples = await Promise.all((p.examples ?? []).map(async example => ({
    ...example, href: await encodeShare(example.code, p.name + ' · ' + example.title, ''),
  })))
  return <Catalog section="plugins" title={p.name} count={'Plugin · v' + p.version}>
    {p.preview && <Img className={css.face} src={p.preview.src} srcSet={p.preview.srcSet} sizes="(max-width: 784px) calc(100vw - 32px), 720px"
      width={p.preview.width} height={p.preview.height} alt={p.name + ' control panel'} priority/>}
    <p>{p.description}</p>
    {p.demo && <a className="button" href={'/s/demo?demo=' + p.id}>Try demo</a>}
    {(p.docs || p.homepage) && <div className={css.actions}>
      {p.docs && <a href={p.manual ? '#manual' : p.docsUrl}>Manual →</a>}
      {p.homepage && p.homepage !== p.docsUrl && <a href={p.homepage}>Homepage →</a>}
    </div>}
    {examples.map(({title, description, code, href}, i) => <section key={i}>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      <pre>{code}</pre>
      <div className={css.actions}>
        <a href={href} aria-label={`Try ${title} in 128 Computer`}>Try in 128 Computer →</a>
        <CopyCode code={code}/>
      </div>
    </section>)}
    {!examples.length && <><pre>{p.uses}</pre><CopyCode code={p.uses}/></>}
    {p.manual && <section id="manual" className={css.manual} aria-label="Manual">
      <Markdown text={p.manual}/>
    </section>}
    {Object.entries(p.params ?? {}).map(([fn, params]) => <section key={fn}>
      <h2>.{fn}()</h2>
      <table>
        <thead><tr><th>Control</th><th>Range</th><th>Default</th></tr></thead>
        <tbody>{params.map(param => <tr key={param.name}>
          <td>{param.label || param.name}
            {param.description && <span className={css.parameterHelp}>{param.description}</span>}
          </td>
          <td>{param.min ?? '…'} – {param.max ?? '…'}</td>
          <td>{param.default ?? '—'} {param.unit}</td>
        </tr>)}</tbody>
      </table>
    </section>)}
    {!!songs.length && <section><h2>Hear it in</h2>
      <div className={css.actions}>{songs.map(s => <a key={s.slug} href={'/s/' + s.slug}>{s.title} →</a>)}</div>
    </section>}
    <p className={css.credit}>{[p.author, p.license].filter(Boolean).join(' · ')}</p>
  </Catalog>
}
