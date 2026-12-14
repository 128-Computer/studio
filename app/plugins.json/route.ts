// SPDX-License-Identifier: AGPL-3.0-or-later
import {pluginManifests} from '../../lib/extensions/soundIndex'
import {pluginPreview} from '../../lib/server/pluginPreview'

export const dynamic = 'force-static'

export async function GET() {
  const plugins = await pluginManifests()
  return Response.json(await Promise.all(plugins.map(async p => ({...p, preview: await pluginPreview(p.id)}))))
}
