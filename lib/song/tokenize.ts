// SPDX-License-Identifier: AGPL-3.0-or-later
// Highlighting that keeps the text identical, so offsets match hap locations.
const KEYWORDS = new Set(['const', 'let', 'var', 'return', 'function', 'if', 'else', 'new', 'true', 'false', 'null', 'undefined', 'await', 'async'])
const CODE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(-?(?:\d+(?:\.\d+)?|\.\d+))|([A-Za-z_$][\w$]*)|(\s+)|([\s\S])/g
const MINI = /(\[[a-gA-G](?:#|b|s)?-?\d(?:\s*,\s*[a-gA-G](?:#|b|s)?-?\d)+\])|([a-gA-G](?:#|b|s)?-?\d)(?![\w#])|(~)|([\[\]<>{}(),*\/@!?:|_.^%])|(-?(?:\d+(?:\.\d+)?|\.\d+))|([A-Za-z][\w#]*)|(\s+)|([\s\S])/g

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const span = (cls: string, s: string) => `<span class="t-${cls}">${esc(s)}</span>`
const scrub = (cls: string, s: string, at: number) => `<span class="t-${cls} scrub" data-o="${at}">${esc(s)}</span>`

// The innermost call under the caret, including unfinished expressions.
// Use the highlighter's tokens so mini-notation and comments can't open calls.
export function callAt(code: string, caret: number) {
  const stack: string[] = []
  let pending = ''
  for (const token of code.matchAll(CODE)) {
    const [s, comment, , , ident, ws] = token
    if (token.index > caret) break
    const end = token.index + s.length
    if (comment && caret < end) return ''
    if (ident && caret <= end && /^\s*\(/.test(code.slice(end))) return ident
    if (caret < end) break
    if (comment || ws) continue
    if (s === '(') stack.push(pending)
    if (s === ')') {
      const closed = stack.pop()
      // Plugin completions leave the caret just after the generated call.
      if (closed && end === caret && !stack.length) return closed
    }
    pending = ident ?? ''
  }
  return stack.at(-1) ?? ''
}

function mini(body: string, base: number) {
  let out = '', prev = ''
  for (const m of body.matchAll(MINI)) {
    const [s, chord, note, rest, op, num, word, ws] = m
    const at = base + m.index
    if (num && s.startsWith('-') && /[\w)\]]/.test(prev)) {
      out += span('op', '-') + scrub('number', s.slice(1), at + 1)
    } else {
      out += chord || note ? scrub('note', s, at) : rest ? span('rest', s) : op ? span('op', s) : num ? scrub('number', s, at) : word ? span('string', s) : esc(s)
    }
    if (!ws) prev = s.at(-1) ?? ''
  }
  return out
}

export function tokenize(code: string) {
  let out = '', prev = '', lineStart = true
  for (const m of code.matchAll(CODE)) {
    const [s, comment, str, num, ident, ws] = m
    if (comment) {
      out += /^\/\/\s*@\w+/.test(s) ? s.replace(/^(\/\/\s*)(@\w+)(.*)$/, (_, a, b, c) => span('comment', a) + span('meta', b) + span('comment', c)) : span('comment', s)
    } else if (str) {
      const q = s[0], closed = s.length > 1 && s.at(-1) === q
      const body = s.slice(1, closed ? -1 : undefined)
      out += span('string', q) + (q === '"' || q === '`' ? mini(body, m.index + 1) : span('string', body)) + (closed ? span('string', q) : '')
    } else if (num) {
      if (s.startsWith('-') && !lineStart && /[\w$)\]"'`]/.test(prev)) {
        out += span('op', '-') + scrub('number', s.slice(1), m.index + 1)
      } else out += scrub('number', s, m.index)
    } else if (ident) {
      const after = code.slice(m.index + s.length, m.index + s.length + 3)
      if (KEYWORDS.has(s)) out += span('keyword', s)
      else if (lineStart && /^\s*:/.test(after) && !/^\s*::/.test(after)) out += span('label', s)
      else if (prev === '.') out += span('method', s)
      else if (/^\s*\(/.test(after)) out += span('fn', s)
      else out += esc(s)
    } else if (ws) out += s
    else out += span('op', s)
    if (ws) { if (s.includes('\n')) lineStart = true }
    else { lineStart = false; prev = s.at(-1) ?? '' }
  }
  return out
}

const NAMES_SHARP = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b']
const NAMES_FLAT = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b']
const STEP: Record<string, number> = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11}

export function nudgeNumber(text: string, steps: number) {
  const signed = text.startsWith('-')
  const decimals = (text.split('.')[1] ?? '').length
  const lead = text.startsWith('.') || text.startsWith('-.')
  const value = parseFloat(text)
  const unit = decimals ? 10 ** -decimals : Math.abs(value) >= 1000 ? 10 : 1
  const raw = value + steps * unit
  const next = signed ? raw : Math.max(0, raw)
  let out = (Object.is(next, -0) ? 0 : next).toFixed(decimals)
  if (lead) {
    if (out.startsWith('0.')) out = out.slice(1)
    else if (out.startsWith('-0.')) out = '-' + out.slice(2)
  }
  return out
}

export function transposeNote(text: string, semis: number): string {
  if (!semis) return text
  if (text.startsWith('[')) {
    // Keep the voicing intact when one pitch reaches the editor limit.
    let limited = false
    const chord = text.replace(/[a-gA-G](?:#|b|s)?-?\d/g, note => {
      const next = transposeNote(note, semis)
      if (next === note) limited = true
      return next
    })
    return limited ? text : chord
  }
  const m = text.match(/^([a-gA-G])(#|b|s)?(-?\d)$/)
  if (!m) return text
  const pc = STEP[m[1].toLowerCase()] + (m[2] === 'b' ? -1 : m[2] ? 1 : 0)
  const midi = pc + 12 * (Number(m[3]) + 1) + semis
  if (midi < 12 || midi > 120) return text
  const names = m[2] === 'b' ? NAMES_FLAT : NAMES_SHARP
  const name = names[((midi % 12) + 12) % 12]
  const out = name + (Math.floor(midi / 12) - 1)
  return m[1] === m[1].toUpperCase() ? out[0].toUpperCase() + out.slice(1) : out
}
