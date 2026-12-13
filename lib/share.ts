// Share a song as a link. The whole song rides in the URL's hash
// (/#t=<title>&s=<deflate-raw, base64url>), so it works for library songs and
// songs kept in this browser alike, and browsers never send it to a server.
// Opening such a link brings the song in through Studio's bring(), the same
// check as paste and drop.

import {encodeShare, decodeShare} from './shareCodec.ts'

export const shareUrl = (code, title, origin = location.origin) => encodeShare(code, title, origin)
export const readShareHash = (hash = location.hash) => decodeShare(hash)

// Clipboard writes from a promise, so Safari still counts the click.
export async function copyLater(text) {
  if (typeof ClipboardItem === 'function' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({'text/plain': Promise.resolve(text).then(t => new Blob([t], {type: 'text/plain'}))})])
      return
    } catch {}
  }
  await navigator.clipboard.writeText(await text)
}

export const canNativeShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'
