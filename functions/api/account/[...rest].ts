// SPDX-License-Identifier: AGPL-3.0-or-later
// Spacefast Functions route for /api/account/hello, /consent, /delete, /event
// and /admin/summary, /admin/users, /admin/emails.csv.
import {handle, type Env} from './_account.ts'

export async function POST(request: Request, context: {env: Env}) {
  return handle(request, context.env)
}

export async function GET(request: Request, context: {env: Env}) {
  return handle(request, context.env)
}
