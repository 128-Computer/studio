// SPDX-License-Identifier: AGPL-3.0-or-later
import catalog from '../../catalog.json'
import type {PluginManifest} from '../../lib/contracts'
import {pluginDocsUrl} from '../../lib/extensions/manifest'

export default function PluginHelp({plugin}: {plugin: PluginManifest}) {
  const href = pluginDocsUrl(plugin, catalog.plugins.includes(plugin.id))
  if (!href) return null
  return <a className="helpLink" href={href} target="_blank" rel="noopener noreferrer" draggable={false}
    aria-label={`Help: ${plugin.name}`} title={`Open the ${plugin.name} manual`}>?</a>
}
