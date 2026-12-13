// CLI clients have no Origin or Fetch Metadata. Restrict them to localhost too;
// 127.0.0.1 is the local guest sandbox origin (lib/guest.ts) and must never reach
// privileged studio disk endpoints.
const trustedHost = /^(?:localhost|\[::1\])(?::[0-9]{1,5})?$/
const guestHost = /^127\.0\.0\.1(?::[0-9]{1,5})?$/

export function isGuestHost(request: Request): boolean {
  const host = request.headers.get('host')?.toLowerCase() ?? ''
  return guestHost.test(host)
}

function checkOrigin(request: Request, allowGuest: boolean): boolean {
  const host = request.headers.get('host')?.toLowerCase()
  const site = request.headers.get('sec-fetch-site')
  const allowed = host && (trustedHost.test(host) || (allowGuest && guestHost.test(host)))
  if (!allowed || (site && site !== 'same-origin' && site !== 'none')) return true
  const origin = request.headers.get('origin')
  if (origin === null) return false
  return origin !== new URL(request.url).protocol + '//' + host
}

export const foreign = (request: Request): boolean => checkOrigin(request, false)
export const foreignPack = (request: Request): boolean => checkOrigin(request, true)

export async function readBody(request: Request, limit: number): Promise<string | Response> {
  const tooLarge = () => new Response('Request too large', {status: 413})
  if (Number(request.headers.get('content-length')) > limit) return tooLarge()
  if (!request.body) return ''
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0, body = ''
  while (true) {
    const {value, done} = await reader.read()
    if (done) return body + decoder.decode()
    size += value.byteLength
    if (size > limit) { await reader.cancel(); return tooLarge() }
    body += decoder.decode(value, {stream: true})
  }
}
