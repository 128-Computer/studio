// SPDX-License-Identifier: AGPL-3.0-or-later
// Spacefast Functions route for /api/github/token, /refresh and /logout.
import {handle, type Env} from './_auth.ts'

export async function POST(request: Request, context: {env: Env}) {
  return handle(request, context.env)
}
