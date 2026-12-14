// SPDX-License-Identifier: AGPL-3.0-or-later
import {findCalls, splitTop, NUM} from '../extensions/pluginParams.ts'
import {MASTER_DEFAULTS} from './master.ts'
import {modules, normalizeFX, type Master} from './masterFx.ts'

export function editorState(settings: Master | null): Master {
  const fx = settings?.fx ?? []
  const rest = Object.keys(modules).filter(type => !fx.some(f => f.type === type))
  return {...(settings ?? {...MASTER_DEFAULTS, limiter: false}), fx: [...fx, ...normalizeFX(rest.map(type => ({type, bypass: true})))]}
}

export const presets = {
  'Gentle glue': [{type: 'glue', threshold: -15, ratio: 1.5, attack: 30, release: 150}],
  'Warm print': [{type: 'eq', high: -.6, low: .4}, {type: 'tape', drive: .36, mix: .48}],
  'Wide chorus': [{type: 'eq', mid: -.8, high: .6}, {type: 'stereo', width: 1.18, monoBelow: 115}],
  'Mono check': [{type: 'stereo', width: 0, monoBelow: 0}],
}

// Accept only simple object literals in the effect list. Leave formulas,
// shorthand properties and computed keys untouched for the code editor.
function literalEffects(raw: string) {
  if (!raw.startsWith('[') || !raw.endsWith(']')) return false
  return splitTop(raw, 1, raw.length - 1).every(({start, end}) => {
    if (raw[start] !== '{' || raw[end - 1] !== '}') return false
    const seen = new Set<string>()
    return splitTop(raw, start + 1, end - 1).every(span => {
      const pair = raw.slice(span.start, span.end).match(/^(['"]?)(\w+)\1\s*:\s*(.+)$/)
      if (!pair || seen.has(pair[2])) return false
      seen.add(pair[2])
      return pair[2] === 'type' ? /^(['"])\w+\1$/.test(pair[3]) :
        pair[2] === 'bypass' ? /^(true|false)$/.test(pair[3]) : NUM.test(pair[3])
    })
  })
}

// Read values from the evaluated song. Rewrite just the standalone call, never
// evaluate editor input or silently replace a computed parameter.
export function writeMaster(code: string, next: Master, original: Master | null) {
  const calls = findCalls(code, 'master', true)
  const call = calls[0]
  const unsupported = () => { throw new Error('This master uses custom code. Edit its master() call in Code.') }
  if (calls.length > 1 || (original && !call)) return unsupported()
  const parts: string[] = []
  if (call) {
    const prefix = code.slice(0, call.at).split('\n').pop()!.trim()
    const body = code.slice(call.open + 1, call.close).trim()
    if (prefix || (call.form !== 'object' && !['false', 'null', ''].includes(body)) ||
        /\/\/|\/\*|\.\.\./.test(body)) return unsupported()
    if (call.form === 'object') {
      const keys = new Set(call.args.map(p => p.name))
      if (keys.size !== splitTop(code, call.objectOpen + 1, call.objectClose).length) return unsupported()
      const fx = call.args.find(p => p.name === 'fx')
      if (fx && !literalEffects(fx.raw)) return unsupported()
    }
  }
  for (const name of ['gain', 'drive', 'ceiling', 'release', 'limiter'] as const) {
    const arg = call?.args.find(p => p.name === name)
    let value = String(next[name] ?? true)
    if (arg && arg.value === null && !['true','false'].includes(arg.raw)) {
      if (next[name] !== original?.[name]) throw new Error('Edit the computed ' + name + ' in Code.')
      value = arg.raw
    }
    if (name !== 'limiter' || value !== 'true') parts.push(name + ': ' + value)
  }
  const effects = next.fx?.map(f => '    {' + Object.entries(f).map(([k,v]) =>
    k + ': ' + (typeof v === 'string' ? "'" + v + "'" : String(v))).join(', ') + '}')
  if (effects?.length) parts.push('fx: [\n' + effects.join(',\n') + '\n  ]')
  const text = 'master({\n  ' + parts.join(',\n  ') + '\n})'
  if (call) return code.slice(0, call.at) + text + code.slice(call.close + 1)
  const before = code.match(/^(?:(?:[ \t]*\/\/[^\n]*)?[ \t]*\n)*/)?.[0] ?? ''
  return before + text + '\n\n' + code.slice(before.length)
}
