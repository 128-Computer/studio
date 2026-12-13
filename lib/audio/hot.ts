import type {Hit, PluginOffer} from '../contracts'

// The scheduler, registrations and decoded buffers must survive a development reload.
type Runtime = {
  hapListeners: Set<(hit: Hit) => void>
  offered: Record<string, PluginOffer>
  nativeNames?: Set<string>
  nativeGlobals?: Set<string>
  tick?: ReturnType<typeof setInterval>
  worklets?: Map<string, string>
  masterTap?: {pre: {l: AnalyserNode, r: AnalyserNode, dispose?: () => void} | null, post: {l: AnalyserNode, r: AnalyserNode, dispose?: () => void}}
  [key: string]: any
}
const key = Symbol.for('128.studio.runtime')
const host = (typeof window === 'undefined' ? {} : window) as {[key]?: Runtime}
export const runtime: Runtime = host[key] ??= {hapListeners: new Set(), offered: Object.create(null)}
