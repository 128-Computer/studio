// SPDX-License-Identifier: AGPL-3.0-or-later
export async function readJson(request: Request, maxBody: number) {
  if (!request.body) throw new SyntaxError()
  if (Number(request.headers.get('content-length')) > maxBody) throw new RangeError()
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', {fatal: true})
  let size = 0, text = ''
  try {
    while (true) {
      const {value, done} = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBody) { void reader.cancel().catch(() => {}); throw new RangeError() }
      text += decoder.decode(value, {stream: true})
    }
  } finally { reader.releaseLock() }
  return JSON.parse(text + decoder.decode()) as unknown
}
