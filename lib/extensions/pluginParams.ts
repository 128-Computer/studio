// SPDX-License-Identifier: AGPL-3.0-or-later
// A plugin's parameters live in the song as one call: `.tape({drive: .4, wow: .2})`
// or `.tape(.4, .2)` (positional, in the manifest's order). These functions
// find those calls, read their values and rewrite one value in place, keeping
// the rest of the code exactly as it was. Pure, so tests and agents can use them.

import type {Parameter} from '../contracts'
type Span = {start: number, end: number}
type Argument = Span & {raw: string, value: number | null, name?: string, index?: number}
type Call = {at: number, open: number, close: number, args: Argument[]} & (
  {form: 'object', objectOpen: number, objectClose: number} | {form: 'empty' | 'positional'}
)

const OPEN: Record<string, string> = {'(': ')', '[': ']', '{': '}'}

function skipString(text: string, i: number) {
  const q = text[i]
  let k = i + 1
  while (k < text.length && text[k] !== q) { if (text[k] === '\\') k++; k++ }
  return k + 1
}

function skipRegex(text: string, i: number) {
  let k = i + 1, inClass = false
  while (k < text.length && text[k] !== '\n') {
    if (text[k] === '\\') { k += 2; continue }
    if (text[k] === '[') inClass = true
    else if (text[k] === ']') inClass = false
    else if (text[k] === '/' && !inClass) {
      k++
      while (k < text.length && /[a-z]/i.test(text[k])) k++
      return k
    }
    k++
  }
  return i + 1
}

// Index of the bracket that closes the one at `i`, skipping strings, regexes and comments.
function closing(text: string, i: number) {
  const stack = [OPEN[text[i]]]
  let k = i + 1, prev = text[i]
  while (k < text.length) {
    const c = text[k]
    if (c === '"' || c === "'" || c === '`') { k = skipString(text, k); prev = c; continue }
    if (c === '/' && text[k + 1] === '/') { while (k < text.length && text[k] !== '\n') k++; continue }
    if (c === '/' && text[k + 1] === '*') { const e = text.indexOf('*/', k + 2); k = e < 0 ? text.length : e + 2; continue }
    if (c === '/' && /[=({[,;:!&|?+\-~*%^<>]/.test(prev)) { k = skipRegex(text, k); prev = '/'; continue }
    if (OPEN[c]) { stack.push(OPEN[c]); prev = c }
    else if (c === stack[stack.length - 1]) { stack.pop(); prev = c; if (!stack.length) return k }
    else if (!/\s/.test(c)) prev = c
    k++
  }
  return -1
}

// Split [from, to) at top-level commas: [{start, end}] trimmed.
export function splitTop(text: string, from: number, to: number) {
  const out: Span[] = []
  let k = from, seg = from, prev = '('
  const push = (end: number) => {
    let a = seg, b = end
    while (a < b && /\s/.test(text[a])) a++
    while (b > a && /\s/.test(text[b - 1])) b--
    if (b > a) out.push({start: a, end: b})
  }
  while (k < to) {
    const c = text[k]
    if (c === '"' || c === "'" || c === '`') { k = skipString(text, k); prev = c; continue }
    if (c === '/' && text[k + 1] === '/') { while (k < to && text[k] !== '\n') k++; continue }
    if (c === '/' && text[k + 1] === '*') { const e = text.indexOf('*/', k + 2); k = e < 0 || e + 2 > to ? to : e + 2; continue }
    if (c === '/' && /[=({[,;:!&|?+\-~*%^<>]/.test(prev)) { k = Math.min(to, skipRegex(text, k)); prev = '/'; continue }
    if (OPEN[c]) { const e = closing(text, k); k = e < 0 ? to : e + 1; prev = ')'; continue }
    if (c === ',') { push(k); seg = k + 1; prev = ','; k++; continue }
    if (!/\s/.test(c)) prev = c
    k++
  }
  push(to)
  return out
}

export const NUM = /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i
const numberOf = (raw: string) => NUM.test(raw.trim()) ? Number(raw) : null

// Every `.name(...)` in `text` outside strings and comments.
export function findCalls(text: string, name: string, standalone = false) {
  const calls: Call[] = []
  if (!text.includes(name)) return calls
  const prefix = standalone ? '(?<![\\w$.])' : '\\.\\s*'
  const re = new RegExp(prefix + name.replace(/[$]/g, '\\$') + '\\s*\\(', 'g')
  const skip: [number, number][] = []
  for (let k = 0; k < text.length;) {
    const c = text[k]
    if (c === '"' || c === "'" || c === '`') { const e = skipString(text, k); skip.push([k, e]); k = e; continue }
    if (c === '/' && text[k + 1] === '*') {
      const end = text.indexOf('*/', k + 2)
      const next = end < 0 ? text.length : end + 2
      skip.push([k, next]); k = next; continue
    }
    if (c === '/' && text[k + 1] === '/') { const s = k; while (k < text.length && text[k] !== '\n') k++; skip.push([s, k]); continue }
    k++
  }
  for (const m of text.matchAll(re)) {
    if (skip.some(([a, b]) => m.index >= a && m.index < b)) continue
    const open = m.index + m[0].length - 1
    const close = closing(text, open)
    if (close < 0) continue
    calls.push(parseArgs(text, m.index, open, close))
  }
  return calls
}

function parseArgs(text: string, at: number, open: number, close: number): Call {
  const parts = splitTop(text, open + 1, close)
  const args: Argument[] = []
  if (parts.length === 1 && text[parts[0].start] === '{' && closing(text, parts[0].start) === parts[0].end - 1) {
    const ob = parts[0].start, cb = parts[0].end - 1
    for (const p of splitTop(text, ob + 1, cb)) {
      const seg = text.slice(p.start, p.end)
      const m = seg.match(/^(['"]?)([A-Za-z_$][\w$]*)\1\s*:\s*/)
      if (!m) continue
      const vs = p.start + m[0].length
      args.push({name: m[2], start: vs, end: p.end, raw: text.slice(vs, p.end), value: numberOf(text.slice(vs, p.end))})
    }
    return {at, open, close, args, form: 'object', objectOpen: ob, objectClose: cb}
  }
  if (parts.length) {
    const args = parts.map((p, i) => ({index: i, start: p.start, end: p.end, raw: text.slice(p.start, p.end), value: numberOf(text.slice(p.start, p.end))}))
    return {at, open, close, args, form: 'positional'}
  }
  return {at, open, close, args, form: 'empty'}
}

// {values, patterned}: numbers for every param (defaults filled in), and the
// raw code of params the song sets with a pattern or expression instead.
export function readParams(call: Call | undefined, specs: Parameter[]) {
  const values: Record<string, number | undefined> = {}, patterned: Record<string, string> = {}
  specs.forEach((s, i) => {
    const arg = call?.form === 'object' ? call.args.find(a => a.name === s.name) : call?.form === 'positional' ? call.args[i] : null
    if (!arg) values[s.name] = s.default
    else if (arg.value == null) { values[s.name] = s.default; patterned[s.name] = arg.raw }
    else values[s.name] = arg.value
  })
  return {values, patterned}
}

// Keep labels compact on plugin faces, but write the full step to the score.
export function formatValue(v: number, spec: Partial<Parameter> = {}, mode: 'code' | 'label' = 'code') {
  const step = spec.step ?? .01
  // A step such as .0625 requires four decimal places.
  const [mantissa, exponent = '0'] = String(step).split('e')
  const d = mode === 'label'
    ? Math.max(0, Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)))
    : Math.min(12, Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent)))
  let n = Math.round(v / step) * step
  if (spec.min != null) n = Math.max(spec.min, n)
  if (spec.max != null) n = Math.min(spec.max, n)
  let s = String(Number(n.toFixed(d)))
  if (s.startsWith('0.')) s = s.slice(1)
  else if (s.startsWith('-0.')) s = '-' + s.slice(2)
  return s
}

// Rewrite one param of the call at `call.at` (re-found in `text`, so stale
// offsets never corrupt code). Returns the new text.
export function writeParam(text: string, name: string, specs: Parameter[], callName: string, value: number | number[], which = 0) {
  const call = findCalls(text, callName)[which]
  const i = specs.findIndex(s => s.name === name)
  if (!call || i < 0) return text
  if (Array.isArray(value) && (!specs[i].list || !value.every(Number.isFinite))) return text
  const v = Array.isArray(value)
    ? '[' + value.map(x => Number(formatValue(x, specs[i]))).join(', ') + ']'
    : formatValue(value, specs[i])
  const splice = (a: number, b: number, s: string) => text.slice(0, a) + s + text.slice(b)
  if (call.form === 'object') {
    const arg = call.args.find(a => a.name === name)
    if (arg) return splice(arg.start, arg.end, v)
    let k = call.objectOpen + 1, lastCode = -1
    while (k < call.objectClose) {
      const c = text[k], next = text[k + 1]
      if (/\s/.test(c)) { k++; continue }
      if (c === '/' && next === '/') { while (k < call.objectClose && text[k] !== '\n') k++; continue }
      if (c === '/' && next === '*') { const e = text.indexOf('*/', k + 2); k = e < 0 || e + 2 > call.objectClose ? call.objectClose : e + 2; continue }
      if (c === '"' || c === "'" || c === '`') { k = Math.min(call.objectClose, skipString(text, k)); lastCode = k; continue }
      k++
      lastCode = k
    }
    if (lastCode < 0) return splice(call.objectOpen + 1, call.objectClose, `${name}: ${v}`)
    const comma = text[lastCode - 1] === ',' ? ' ' : ', '
    return splice(lastCode, lastCode, `${comma}${name}: ${v}`)
  }
  if (call.form === 'positional') {
    if (call.args[i]) return splice(call.args[i].start, call.args[i].end, v)
    const fill = specs.slice(call.args.length, i).map(s => formatValue(s.default ?? 0, s))
    const last = call.args[call.args.length - 1]
    return splice(last.end, last.end, ', ' + [...fill, v].join(', '))
  }
  return splice(call.open + 1, call.close, i === 0 ? v : `{${name}: ${v}}`)
}
