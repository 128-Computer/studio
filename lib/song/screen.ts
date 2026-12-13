// SPDX-License-Identifier: GPL-3.0-or-later
// Static hints only. Never execute a song or trust it based on these checks.
const MAX = 500000
const STRUDEL = /\b(s|sound|note|n|stack|cat|seq|arrange|samples|setcpm|setcps|chord|voicing)\s*\(|\$:|^\s*_?[a-zA-Z]\w*\s*:\s*\S/m
const RISKY: [RegExp, string][] = [
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/, 'talks to the network'],
  [/\bimport\s*\(/, 'loads other code'],
  [/\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(/, 'builds code from text (eval)'],
  [/localStorage|sessionStorage|indexedDB|document\.cookie/, 'reads or writes this browser\'s storage'],
  [/\b(window\.)?location\s*(=|\.href\s*=|\.assign|\.replace)|window\.open\s*\(/, 'can navigate the page'],
  [/document\.(body|head|createElement|querySelector|getElementById)|innerHTML/, 'changes the page outside the music'],
  [/postMessage\s*\(|navigator\.(clipboard|credentials|geolocation)/, 'uses browser features beyond audio'],
]

export function screen(text: string, name = '') {
  const errors: string[] = [], warnings: string[] = []
  if (text.length > MAX) return {errors: ['That is too big to be a song (500 KB max).'], warnings}
  if (/\u0000/.test(text) || (text.match(/[\u0001-\u0008\u000e-\u001f]/g)?.length ?? 0) > 8)
    return {errors: [`${name || 'That'} isn't a text file.`], warnings}
  if (!STRUDEL.test(text)) errors.push('No Strudel patterns found. A song needs things like s("bd*4") or note("c e g").')

  const code = text.replace(/(^|[\s;])\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [re, what] of RISKY) if (re.test(code)) warnings.push(`It ${what}.`)
  return {errors, warnings}
}
