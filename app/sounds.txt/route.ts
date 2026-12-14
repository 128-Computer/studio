// SPDX-License-Identifier: AGPL-3.0-or-later
import {soundsTxt} from '../../lib/extensions/soundIndex'
import {textResponse} from '../../lib/server/agentDocs'

export const dynamic = 'force-static'

export async function GET() {
  return textResponse(await soundsTxt())
}
