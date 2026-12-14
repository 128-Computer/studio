// SPDX-License-Identifier: AGPL-3.0-or-later
// Freesound search for the studio, through our /api/freesound function (the
// key stays on the server).
export type FreesoundSound = {
  id: number, name: string, username: string, duration: number,
  license: string | null, licenseName: string, preview: string, previewLq: string | null,
  waveform: string | null, tags: string[], url: string, avgRating: number | null, numDownloads: number | null,
}
export type FreesoundPage = {count: number, page: number, pageSize: number, more: boolean, results: FreesoundSound[]}
export type FreesoundOptions = {duration?: string, license?: string, tag?: string, sort?: string, page?: number, pageSize?: number}

export const DURATIONS: [string, string][] = [['any', 'Any length'], ['lt1', 'Under 1 s'], ['1-5', '1–5 s'], ['5-30', '5–30 s'], ['gt30', 'Longer']]
export const LICENSES: [string, string][] = [['any', 'Any licence'], ['cc0', 'CC0'], ['by', 'Attribution'], ['by-nc', 'Attribution NonCommercial']]

export class FreesoundError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export function freesoundMessage(status: number) {
  if (status === 503 || status === 404) return "Freesound search isn't set up on this site."
  if (status === 429) return 'Freesound is busy, try again in a minute.'
  if (status === 403) return 'Freesound search only works on 128.computer.'
  if (status === 400) return 'Freesound didn’t accept that search. Try fewer or simpler words.'
  return 'Couldn’t reach Freesound. Try again shortly.'
}

async function call<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response
  try { res = await fetch(path, {signal, headers: {accept: 'application/json'}}) } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e
    throw new FreesoundError(0, freesoundMessage(0))
  }
  const type = res.headers.get('content-type') ?? ''
  if (!res.ok || !type.includes('application/json')) {
    const status = res.ok ? 404 : res.status
    throw new FreesoundError(status, freesoundMessage(status))
  }
  return res.json()
}

export function searchFreesound(query: string, o: FreesoundOptions = {}, signal?: AbortSignal) {
  const p = new URLSearchParams({query: String(query ?? '').trim().slice(0, 100)})
  if (o.duration && o.duration !== 'any') p.set('duration', o.duration)
  if (o.license && o.license !== 'any') p.set('license', o.license)
  if (o.tag) p.set('tag', o.tag)
  if (o.sort) p.set('sort', o.sort)
  if (o.page) p.set('page', String(o.page))
  if (o.pageSize) p.set('page_size', String(o.pageSize))
  return call<FreesoundPage>('/api/freesound/search?' + p, signal)
}

export function getFreesound(id: number | string, signal?: AbortSignal) {
  if (!/^\d{1,10}$/.test(String(id))) return Promise.reject(new Error('A Freesound id is a number, like 12345'))
  return call<FreesoundSound>('/api/freesound/sounds/' + id, signal)
}

export const licenseBadge = (name: string) => name.startsWith('CC0') ? 'CC0' : name.replace(/\s+\d\.\d$/, '')

export const durationLabel = (s: number) => s < 10 ? s.toFixed(1) + 's' : s < 59.5 ? Math.round(s) + 's' : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
