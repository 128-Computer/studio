// SPDX-License-Identifier: AGPL-3.0-or-later
import Button from '../ui/Button'

export default function PluginReview({plugin, onReview}: {plugin: {state: string, id: string}, onReview: (id: string) => void}) {
  return <div className="pluginReview">
    {plugin.state === 'blocked' ? 'Blocked' : 'Needs approval'}
    <Button onPress={() => onReview(plugin.id)}>Review</Button>
  </div>
}
