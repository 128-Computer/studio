'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// What the caret is inside (a sound string, a method name), completions for
// it, and where a dropped sound goes.
import {getSoundIndex} from '../extensions/sounds'
import {internals} from '../audio/engine'
import {availablePlugins, pluginEntry} from '../studioDiscovery'
import {pluginCall} from '../extensions/pluginEdits'

import {runtime as G} from '../audio/hot'
import {extraGlobals, getReference, motionNames, xenCalls, type Reference} from '../strudelReference'

let docs: Reference = {}
let loading: Promise<void>
export function loadReference() {
  return loading ??= getReference().then(({methods}) => { docs = methods }).catch(() => { loading = undefined })
}

export function methodHelp(name: string) {
  if (!name) return
  if (Object.hasOwn(docs, name)) return docs[name]
  const plugin = availablePlugins().find(m => m.provides?.functions?.includes(name))
  if (plugin) return pluginEntry(plugin, name)
}

const hint = (name: string) => {
  const text = methodHelp(name)?.description
  return text?.length > 170 ? text.slice(0, 167) + '…' : text
}

const METHODS = ['s', 'sound', 'note', 'n', 'bank', 'gain', 'velocity', 'pan', 'lpf', 'hpf', 'bpf', 'lpq', 'hpq', 'lpenv', 'vowel', 'room', 'size', 'delay', 'delaytime', 'delayfeedback',
  'orbit', 'shape', 'distort', 'crush', 'coarse', 'attack', 'decay', 'sustain', 'release', 'adsr', 'legato', 'clip', 'speed', 'begin', 'end', 'cut', 'loopAt', 'chop', 'slice', 'splice', 'striate',
  'fast', 'slow', 'early', 'late', 'rev', 'palindrome', 'iter', 'ply', 'euclid', 'euclidRot', 'every', 'firstOf', 'lastOf', 'sometimes', 'often', 'rarely', 'degradeBy', 'someCyclesBy',
  'jux', 'juxBy', 'off', 'superimpose', 'layer', 'stack', 'add', 'sub', 'mul', 'range', 'segment', 'struct', 'mask', 'when', 'scale', 'transpose', 'voicing', 'chord', 'arp', 'mode',
  'swingBy', 'hush', 'postgain', 'duck', 'phaser', 'tremolo', 'fm', 'detune', 'unison', 'color', 'p', 'midi', 'osc', 'scope', 'tscope', 'fscope', 'spectrum', 'pianoroll', 'pitchwheel', 'wordfall', 'spiral', '_wordfall', '_spiral', '_pitchwheel', '_fscope', '_tscope', '_pianoroll', '_punchcard', '_scope', '_spectrum']

const STRING_CALL = /(?:^|[^\w$])(s|sound|bank)\(\s*(["`])([^"`]*)$/

// The sound string around `offset`: {kind: 's'|'bank', open, close, tokStart, tokEnd}.
export function soundStringAt(text, offset) {
  const lineStart = text.lastIndexOf('\n', offset - 1) + 1
  const before = text.slice(lineStart, offset)
  const m = before.match(STRING_CALL)
  if (!m) return null
  const open = lineStart + before.length - m[3].length
  const q = m[2]
  let close = text.indexOf(q, offset)
  const nl = text.indexOf('\n', offset)
  if (close < 0 || (nl >= 0 && nl < close && q === '"')) close = nl < 0 ? text.length : nl
  const tok = /[\w#.-]/
  let a = offset, b = offset
  while (a > open && tok.test(text[a - 1])) a--
  while (b < close && tok.test(text[b])) b++
  return {kind: m[1] === 'bank' ? 'bank' : 's', open, close, tokStart: a, tokEnd: b}
}

function inCommentOrString(text, offset) {
  const lineStart = text.lastIndexOf('\n', offset - 1) + 1
  const before = text.slice(lineStart, offset)
  if (/\/\//.test(before.replace(/"[^"]*"|'[^']*'|`[^`]*`/g, ''))) return true
  return (before.match(/"/g)?.length ?? 0) % 2 === 1 || (before.match(/'/g)?.length ?? 0) % 2 === 1
}

function soundRows() {
  let rows = []
  try { rows = getSoundIndex() } catch {}
  if (!rows.length) rows = Object.keys(internals().webaudio?.soundMap?.get() ?? {}).map(k => ({name: k, key: k, source: ''}))
  const have = new Set(rows.map(r => r.name))
  for (const m of availablePlugins()) for (const name of m.provides?.sounds ?? []) if (!have.has(name)) rows = [...rows, {name, key: name, source: m.name ?? m.id}]
  return rows
}

// {from, to, items: [{label, insert, detail, row}]} for the caret, or null.
export function completionsAt(text, offset) {
  const str = soundStringAt(text, offset)
  if (str) {
    const q = text.slice(str.tokStart, offset).toLowerCase()
    if (str.tokEnd !== offset && !q) return null
    const rows = soundRows()
    let items
    if (str.kind === 'bank') {
      const banks = new Map()
      for (const r of rows) if (r.bank && !banks.has(r.bank)) banks.set(r.bank, r)
      items = [...banks.keys()].filter(b => b.toLowerCase().includes(q)).sort((a, b) => rank(a, q) - rank(b, q) || a.length - b.length)
        .map(b => ({label: b, insert: b, detail: banks.get(b).source ?? ''}))
    } else {
      const seen = new Set()
      items = []
      for (const r of rows) {
        const insert = r.bank && r.group !== 'dirt' && r.group !== 'synth' ? r.key : r.name
        if (seen.has(insert) || !(insert.toLowerCase().includes(q) || r.name.toLowerCase().startsWith(q))) continue
        seen.add(insert)
        items.push({label: insert, insert, detail: r.source ?? '', row: r, score: rank(r.name, q) * 2 + (r.bank ? 1 : 0)})
      }
      items.sort((a, b) => a.score - b.score || a.label.length - b.label.length)
    }
    if (!items.length || (items.length === 1 && items[0].insert === q)) return null
    return {from: str.tokStart, to: str.tokEnd, kind: str.kind, items: items.slice(0, 8)}
  }
  const m = text.slice(Math.max(0, offset - 40), offset).match(/\.([A-Za-z_]\w*)$/)
  if (!m) {
    const q = text.slice(0, offset).match(/(?:^|[\s(,:=])([a-zA-Z]\w{2,})$/)?.[1]
    if (!q || inCommentOrString(text, offset - q.length)) return null
    const items = [...extraGlobals, 'initHydra', 'midin', 'midikeys'].filter(k => k !== q && k.toLowerCase().startsWith(q.toLowerCase()))
      .map(name => {
        const signal = Object.hasOwn(motionNames, name)
        const suffix = signal ? '' : ['mondo','mondolang','loadCsound','loadCSound','loadcsound'].includes(name) ? '``' : '()'
        return {label: name, insert: name + suffix, detail: signal ? 'Signal' : 'Global', help: hint(name), caret: name.length + (signal ? 0 : 1)}
      }).slice(0, 8)
    return items.length ? {from: offset - q.length, to: offset, kind: 'fn', items} : null
  }
  if (inCommentOrString(text, offset - m[0].length)) return null
  const q = m[1]
  const lq = q.toLowerCase(), plug = []
  for (const m of availablePlugins()) for (const fn of m.provides?.functions ?? []) {
    if (!fn.toLowerCase().startsWith(lq) || fn === q) continue
    const call = pluginCall(m, fn).slice(1)
    plug.push({label: fn, insert: call, detail: m.name ?? m.id, help: hint(fn), caret: call.length})
  }
  const names = new Set(plug.map(p => p.label))
  const core = internals().strudel
  const proto = core?.Pattern.prototype
  const methods = new Set([...METHODS, ...xenCalls.filter(n => n !== 'edo')])
  for (const name of G.nativeNames ?? []) {
    if (/^[A-Za-z]/.test(name) && (core.isControlName(name) || Object.hasOwn(docs, name))) methods.add(name)
  }
  const matches = [...methods].filter(f => f.toLowerCase().startsWith(lq) && f !== q && !names.has(f)
    && (!proto || xenCalls.includes(f) || typeof Object.getOwnPropertyDescriptor(proto, f)?.value === 'function'))
  const items = [...plug, ...matches.map(f => ({
    label: f, insert: f + '()', detail: core?.isControlName(f) ? 'Control' : 'Pattern',
    help: hint(f), caret: f.length + 1,
  }))].slice(0, 8)
  return items.length ? {from: offset - q.length, to: offset, kind: 'fn', items} : null
}

const rank = (name, q) => name.toLowerCase().startsWith(q) ? 0 : 1

// Where a dropped sound lands: {text, caret} for the new editor text, or null.
export function dropSound(text, offset, sound) {
  const name = sound.bank ? (sound.key ?? `${sound.bank}_${sound.name}`) : sound.name
  const str = soundStringAt(text, offset)
  if (str?.kind === 'bank' && sound.bank) {
    return {text: text.slice(0, str.open) + sound.bank + text.slice(str.close), caret: str.open + sound.bank.length}
  }
  if (str) {
    const {tokStart: a, tokEnd: b} = str
    let ins = name
    if (a === b) {
      if (a > str.open && !/[\s[<{,(]/.test(text[a - 1])) ins = ' ' + ins
      if (b < str.close && !/[\s\]>},)]/.test(text[b])) ins += ' '
    }
    return {text: text.slice(0, a) + ins + text.slice(b), caret: a + ins.length}
  }
  const lineStart = text.lastIndexOf('\n', offset - 1) + 1
  let lineEnd = text.indexOf('\n', offset)
  if (lineEnd < 0) lineEnd = text.length
  if (!text.slice(lineStart, lineEnd).trim()) {
    const call = sound.call && /^(?:s|note)\(/.test(sound.call) ? sound.call : `s("${name}")`
    return {text: text.slice(0, lineStart) + call + text.slice(lineEnd), caret: lineStart + call.length}
  }
  return null
}
