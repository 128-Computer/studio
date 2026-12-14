// SPDX-License-Identifier: AGPL-3.0-or-later
// Strudel supplies offsets for literal mini-notation. Sample-based arrangements
// often construct an event array, then play s('instrument') with a slot into
// that array. Record the calls that actually appended each event, once at
// evaluation time. Keep the song text, event values and scheduler unchanged.
type Mark = {start: number, end: number, origin: 'call' | 'mini'}
type Trace = {sites: Mark[], key?: string}
const installed = new WeakSet<object>()

function install(mod) {
  if (installed.has(mod)) return
  installed.add(mod)
  mod.registerTranspilerPlugin({
    walk({options}) {
      const trace: Trace = options.studioTrace
      if (!trace) return
      const owners: string[] = []
      const calls = []
      const writers = new Map<string, string>()
      const reordered = new Set<string>()
      const scores = new Map<string, string>()
      const declaration = n => n.type === 'FunctionDeclaration' ||
        n.type === 'VariableDeclarator' && ['ArrowFunctionExpression', 'FunctionExpression'].includes(n.init?.type)
      return {
        enter(n) {
          if (declaration(n)) owners.push(n.id?.name)
          if (n.type !== 'CallExpression' || n.optional) return
          const owner = owners.at(-1), callee = n.callee
          if (callee.type === 'Identifier') calls.push({n, owner})
          if (callee.type !== 'MemberExpression' || callee.computed || callee.object.type !== 'Identifier') return
          const list = callee.object.name
          if (['sort', 'reverse', 'shift', 'unshift', 'splice'].includes(callee.property.name)) reordered.add(list)
          if (callee.property.name === 'push' && owner && n.arguments[0]?.type === 'ObjectExpression') writers.set(list, owner)
          if (callee.property.name === 'forEach') {
            const key = n.arguments[0]?.params?.[1]?.name
            if (key === 'slot' || key === 'ticket') scores.set(list, key)
          }
        },
        leave(node) {
          if (declaration(node)) owners.pop()
          if (node.type !== 'Program' || scores.size !== 1) return
          const [[list, key]] = scores
          const writer = writers.get(list)
          const last = node.body.at(-1)
          // Only instrument an append-only array in the outer song scope.
          // A sorted list, for example, has no reliable insertion index.
          const local = node.body.some(s => s.type === 'VariableDeclaration' &&
            s.declarations.some(d => d.id.name === list && d.init?.type === 'ArrayExpression'))
          if (!writer || !local || reordered.has(list) || last?.type !== 'ExpressionStatement') return
          // Keep the immediate generator and the phrase that called it.
          const helpers = new Set(calls.filter(c => c.owner && c.n.callee.name === writer).map(c => c.owner))
          const length = () => ({type: 'MemberExpression', computed: false,
            object: {type: 'Identifier', name: list}, property: {type: 'Identifier', name: 'length'}})
          for (const {n} of calls) {
            if (n.callee.name !== writer && !helpers.has(n.callee.name)) continue
            const index = trace.sites.length
            trace.sites.push({start: n.start, end: n.end, origin: 'call'})
            const original = {...n}
            n.callee = {type: 'Identifier', name: '__studioMark'}
            n.arguments = [{type: 'Literal', value: index}, length(), original, length()]
          }
          if (!trace.sites.length) return
          trace.key = key
          last.expression = {type: 'ArrayExpression', elements: [last.expression, {type: 'Identifier', name: '__studioSites'}]}
        },
      }
    },
  })
}

// Local to this evaluation. Argument evaluation order captures the length
// either side of the original call, including branches that append nothing.
const prefix = [
  'const __studioSites = [];',
  'function __studioMark(id, before, result, after) {',
  '  for (let i = before; i < after; i++) (__studioSites[i] ??= []).push(id);',
  '  return result;',
  '}',
].join('\n')

export async function evaluateWithSource(code: string, core, mod) {
  const trace: Trace = {sites: []}
  const generated = /\b(?:slot|ticket)\b/.test(code) && !code.includes('__studio')
  if (generated) install(mod)
  const result = generated ? await core.evaluate(code, input => {
    const out = mod.transpiler(input, {studioTrace: trace})
    if (trace.key) out.output = prefix + '\n' + out.output
    return out
  }) : await mod.evaluate(code)
  const slots: Mark[][] = []
  if (trace.key) {
    const [pattern, indices] = result.pattern
    result.pattern = await pattern
    indices.forEach((ids: number[], i: number) => { slots[i] = ids.reverse().map(id => trace.sites[id]) })
  }
  // Strings parsed at runtime report string-relative positions. Only accept
  // pairs the transpiler located in this exact source, including multiline mini.
  const mini = new Map<number, Mark>()
  for (const [start, end] of result.meta.miniLocations ?? []) mini.set(start, {start, end, origin: 'mini'})
  function locations(value, raw = []) {
    const index = trace.key && value?.[trace.key]
    if (Number.isInteger(index) && slots[index]) return slots[index]
    const marks: Mark[] = []
    for (const loc of raw) {
      const mark = mini.get(loc.start)
      if (mark && mark.end === loc.end) marks.push(mark)
    }
    return marks
  }
  return {...result, locations}
}
