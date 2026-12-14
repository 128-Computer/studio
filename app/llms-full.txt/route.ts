// SPDX-License-Identifier: AGPL-3.0-or-later
import {llmsFullTxt, textResponse} from '../../lib/server/agentDocs'

export const dynamic = 'force-static'

export async function GET() {
  return textResponse(await llmsFullTxt())
}
