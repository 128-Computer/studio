// SPDX-License-Identifier: AGPL-3.0-or-later
// Spacefast Functions route for /api/freesound/search and /sounds/<id>.
import {handle, type Env} from './_freesound.ts'

export async function GET(request: Request, context: {env: Env}) {
  return handle(request, context.env)
}
