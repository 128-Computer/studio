// SPDX-License-Identifier: AGPL-3.0-or-later
import Catalog from '../../components/catalog/Catalog'
import {publishedPlugins} from '../../lib/server/directories'
import {pluginsMeta} from '../../lib/site'

export const metadata = pluginsMeta

export default async function Plugins() {
  const plugins = await publishedPlugins()
  return <Catalog section="plugins" count={plugins.length + ' plugins'} data={plugins}/>
}
