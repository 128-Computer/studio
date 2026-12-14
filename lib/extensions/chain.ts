// SPDX-License-Identifier: AGPL-3.0-or-later
import {NUM} from './pluginParams.ts'

// For the DSP side: the call's arguments as {name: value}. Values may be
// numbers, strings or patterns; missing ones are the manifest defaults.
export function argsToParams(args, specs) {
  const out = {}
  const obj = args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && typeof args[0].queryArc !== 'function' ? args[0] : null
  specs.forEach((s, i) => { out[s.name] = (obj ? obj[s.name] : args[i]) ?? s.default })
  return out
}

// A Pattern method from a parameter list: build(value, params, cycle) returns
// the hap's new value. Params may be patterned; the structure comes from the
// pattern the method is called on. `live(p)` gets each call's constant
// params (or null), in call order, so a face can move them without a re-run.
export function chainMethod(strudel, specs, build, live) {
  return function (pat, ...args) {
    const raw = argsToParams(args, specs)
    // Opted-in numeric lists (e.g. sample markers) are one value shared
    // by all hits, including when other parameters follow patterns.
    const num = (s, v) => { const n = Number(v); return Number.isFinite(n) ? Math.min(s.max ?? Infinity, Math.max(s.min ?? -Infinity, n)) : s.default }
    const apply = (v, p, t) => v && typeof v === 'object' ? build(v, p, t) : v
    // Sample each pattern on the source rhythm, even when the first
    // argument is constant or slower than the remaining patterns.
    const base = {}, patterns = []
    for (const s of specs) {
      const arg = raw[s.name]
      if (s.list && Array.isArray(arg)) base[s.name] = arg.map(v => num(s, v))
      else if (typeof arg === 'number' || (typeof arg === 'string' && NUM.test(arg))) base[s.name] = num(s, arg)
      else patterns.push(s)
    }
    if (!patterns.length) {
      live?.(base)
      return pat.withHap(h => h.withValue(v => apply(v, base, Number(h.whole?.begin ?? h.part.begin))))
    }
    live?.(null)
    let paired = pat.fmap(v => [v, base])
    for (const s of patterns) {
      paired = paired.fmap(([v, p]) => x => [v, {...p, [s.name]: num(s, x)}]).appLeft(strudel.reify(raw[s.name]))
    }
    return paired.withHap(h => h.withValue(([v, p]) => apply(v, p, Number(h.whole?.begin ?? h.part.begin))))
  }
}
