// SPDX-License-Identifier: AGPL-3.0-or-later
// One-click GitHub needs a GitHub App and the token function. Until both
// public values are set at build time, only the no-server save is offered.
import {isGuest} from '../guest.ts'

export const GITHUB_APP_SLUG = process.env.NEXT_PUBLIC_GITHUB_APP_SLUG || ''
export const GITHUB_CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID || ''
export const ONE_CLICK = !!(GITHUB_APP_SLUG && GITHUB_CLIENT_ID) && !isGuest()

export const AUTH_PATH = '/api/github'
export const CALLBACK_PATH = '/github/callback'
export const installUrl = () => `https://github.com/apps/${encodeURIComponent(GITHUB_APP_SLUG)}/installations/new`

export const LIMITS = {song: 500_000, file: 8 * 1024 * 1024, files: 64, total: 30 * 1024 * 1024}
