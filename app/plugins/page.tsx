// SPDX-License-Identifier: GPL-3.0-or-later
import Catalog from '../../components/catalog/Catalog'
import PluginList from '../../components/catalog/PluginList'
import {publishedPlugins} from '../../lib/server/directories'
import {pageMeta} from '../../lib/site'

export const metadata = pageMeta({
  title: 'Plugins', path: '/plugins',
  description: 'Browse Strudel instruments and effects for 128.computer. See each plugin’s controls and try a working example in the studio.',
})

export default async function Plugins() {
  const plugins = await publishedPlugins()
  return <Catalog section="plugins" count={plugins.length + ' plugins'}>
    <PluginList plugins={plugins}/>
  </Catalog>
}
