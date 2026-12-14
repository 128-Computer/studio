// SPDX-License-Identifier: AGPL-3.0-or-later
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve, extname, sep} from 'node:path'

export const root = resolve('out')
const types = {'.txt': 'text/plain', '.png': 'image/png', '.md': 'text/markdown', '.zip': 'application/zip', '.vtt': 'text/vtt', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wav': 'audio/wav', '.flac': 'audio/flac'}
export const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    let file = resolve(root, '.' + (path === '/' || /^\/local\/[\w-]+\/[^/]+\/?$/.test(path) || /^\/(my|folder)\/[^/]+$/.test(path) ? '/index.html' : path))
    if (/^\/(gh|gist|r|github\.com|gist\.github\.com|raw\.githubusercontent\.com|gist\.githubusercontent\.com|strudel\.cc)(\/|$)/.test(path)) file = resolve(root, 'open.html')
    if (/^\/p\//.test(path) || /^\/(embed|poster)\/(gh\/|gist\/|snapshot$|[a-f0-9]{20,40}$)/i.test(path)) file = resolve(root, 'share.html')
    if (!file.startsWith(root + sep)) throw new Error()
    if (!extname(file)) file += '.html'
    const body = await readFile(file)
    const headers = {'content-type': types[extname(file)] ?? 'application/octet-stream', 'accept-ranges': 'bytes'}
    // Chrome uses byte ranges to seek the studio tour to its replay point.
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    if (range) {
      const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1)
      if (start > end) return res.writeHead(416, {'content-range': 'bytes */' + body.length}).end()
      res.writeHead(206, {...headers, 'content-length': end - start + 1,
        'content-range': 'bytes ' + start + '-' + end + '/' + body.length})
      res.end(body.subarray(start, end + 1))
      return
    }
    res.writeHead(200, {...headers, 'content-length': body.length})
    res.end(body)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
// localhost is the main studio. The numeric loopback origin is reserved for guest songs.
export const url = 'http://localhost:' + server.address().port
