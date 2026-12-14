// SPDX-License-Identifier: AGPL-3.0-or-later
import {publishedPacks, previewBank} from '../../lib/server/directories'

export const dynamic = 'force-static'

export async function GET() {
  return Response.json(await Promise.all((await publishedPacks()).map(previewBank)))
}
