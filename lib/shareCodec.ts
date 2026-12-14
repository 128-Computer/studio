// SPDX-License-Identifier: AGPL-3.0-or-later
// The share-link encoding, with no browser globals beyond what Node 22 also
// has (TextEncoder, CompressionStream, btoa), so the studio (lib/share.ts)
// and window.oneTwentyEight build the same links.
//   <origin>/#t=<title>&s=<deflate-raw, base64url>   (r= is plain UTF-8)

const b64url = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const unb64url = (text: string) => {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, c => c.charCodeAt(0))
}
const LIMIT = 500_000
async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const {value, done} = await reader.read()
    if (done) break
    size += value.length
    if (size > LIMIT) { await reader.cancel(); throw new Error('Song exceeds 500 KB') }
    chunks.push(value)
  }
  const result = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length }
  return result
}
const canDeflate = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'

// A short, readable title for the hash (the song's own @title wins on open).
const shortTitle = (title: string) => String(title || 'Song').replace(/\s+/g, ' ').trim().slice(0, 40)

export async function encodeShare(code: string, title: string, origin: string) {
  const raw = new TextEncoder().encode(code)
  if (raw.length > LIMIT) throw new Error('Song exceeds 500 KB')
  // Some worker runtimes expose CompressionStream without raw DEFLATE.
  let compressor: CompressionStream | undefined
  if (canDeflate()) {
    try { compressor = new CompressionStream('deflate-raw') } catch { /* use the portable encoding */ }
  }
  const body = compressor ? 's=' + b64url(await pipe(raw, compressor)) : 'r=' + b64url(raw)
  return `${origin}/#t=${encodeURIComponent(shortTitle(title))}&${body}`
}

// {code, title}, null when the hash isn't a shared song, or throws when it
// is one but can't be read.
export async function decodeShare(hash: string) {
  const p = new URLSearchParams(String(hash).replace(/^[^#]*#/, '').replace(/^#/, ''))
  const s = p.get('s'), r = p.get('r')
  if (s == null && r == null) return null
  if ((s ?? r ?? '').length > 700000) throw new Error('Song exceeds 500 KB')
  let bytes
  try { bytes = s != null ? await pipe(unb64url(s), new DecompressionStream('deflate-raw')) : unb64url(r ?? '') }
  catch { throw new Error('The link is cut off or damaged. Ask for it again.') }
  if (bytes.length > LIMIT) throw new Error('Song exceeds 500 KB')
  return {code: new TextDecoder().decode(bytes), title: p.get('t') || ''}
}
