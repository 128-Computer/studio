// SPDX-License-Identifier: GPL-3.0-or-later
import {browserSession, type StudioDB} from '../_studio.ts'

export async function POST(request: Request, context: {env: {DB: StudioDB}}) {
  return browserSession(request, context.env.DB)
}
