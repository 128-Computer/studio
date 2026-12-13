// SPDX-License-Identifier: GPL-3.0-or-later
import {listSongs} from '../../lib/server/library'

export const dynamic = 'force-static'

export async function GET() {
  return Response.json(await listSongs())
}
