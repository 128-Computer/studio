// CLI clients have no Origin or Fetch Metadata. Restrict them to the local dev host too.
const loopback = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]{1,5})?$/

export function foreign(request: Request): boolean {
  const host = request.headers.get('host')?.toLowerCase()
  const site = request.headers.get('sec-fetch-site')
  if (!host || !loopback.test(host) || (site && site !== 'same-origin' && site !== 'none')) return true
  const origin = request.headers.get('origin')
  if (origin === null) return false
  return origin !== new URL(request.url).protocol + '//' + host
}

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
