// SPDX-License-Identifier: AGPL-3.0-or-later
import {browserSession, type StudioDB} from '../_studio.ts'

export async function POST(request: Request, context: {env: {DB: StudioDB} & Record<string, string | undefined>}) {
  return browserSession(request, context.env.DB, context.env)
}
