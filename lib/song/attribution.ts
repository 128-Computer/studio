// SPDX-License-Identifier: AGPL-3.0-or-later
// Code that leaves the site says where it's from: // @from <song page or site>.
export function withFrom(code: string, url: string) {
  if (/^\/\/\s*@from\s/m.test(code)) return code
  const eol = code.includes('\r\n') ? '\r\n' : '\n'
  const lines = code.split(eol)
  let at = 0
  while (at < lines.length && /^\/\/\s*@\w+/.test(lines[at])) at++
  lines.splice(at, 0, `// @from ${url}`)
  return lines.join(eol)
}
