// SPDX-License-Identifier: GPL-3.0-or-later
import {soundIndex} from '../../lib/extensions/soundIndex'

export const dynamic = 'force-static'

export async function GET() {
  return Response.json(await soundIndex())
}
