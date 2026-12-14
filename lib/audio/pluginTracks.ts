// SPDX-License-Identifier: AGPL-3.0-or-later
// Voices end with the note. A track insert must keep its memory across rests.
// Give each processed track a private Superdough orbit and return its output
// to the requested mix orbit. The render and live schedulers use the same graph.
type Insert = {processor: string, params: Record<string, number>, receive?: number}
type Route = {
  track: string, processors: string[], orbit: any, nodes: AudioWorkletNode[], thru?: GainNode,
  meters: Map<string, unknown>, taps: [GainNode, AudioWorkletNode][], last: number
}
type Graph = {routes: Map<string, Route>, buses: Map<number, GainNode>}
import {runtime} from './hot.ts'
const graphs: WeakMap<object, Graph> = runtime.pluginGraphs ??= new WeakMap()

// A numeric face drag can happen between notes, including during a hold.
// Keep the insert running and replace any lookahead values for the same call.
export function adjustInsert(webaudio, track: string, processor: string, which: number, params) {
  const graph = graphs.get(webaudio?.getSuperdoughAudioController?.())
  if (!graph) return
  for (const route of graph.routes.values()) {
    if (route.track !== track) continue
    let index = 0
    route.processors.forEach((name,i) => {
      if (name === processor && index++ === which) route.nodes[i].port.postMessage({edit: params})
    })
  }
}

export function adjustSend(webaudio, track: string, thru: number) {
  const ctx = webaudio?.getAudioContext?.()
  const graph = graphs.get(webaudio?.getSuperdoughAudioController?.())
  if (!graph || !ctx || !Number.isFinite(thru)) return
  for (const route of graph.routes.values()) {
    if (route.track === track && route.thru) route.thru.gain.setTargetAtTime(thru, ctx.currentTime, .01)
  }
}

export function insertMeter(webaudio, track: string, processor: string, which = 0) {
  const graph = graphs.get(webaudio?.getSuperdoughAudioController?.())
  const slotKey = processor + ':' + which
  if (graph) for (const route of graph.routes.values()) {
    if (route.track !== track) continue
    if (route.meters.has(slotKey)) return route.meters.get(slotKey)
    if (which === 0 && route.meters.has(processor)) return route.meters.get(processor)
  }
}

export function clearPluginTracks(webaudio, keep?: Set<string>) {
  const controller = webaudio?.getSuperdoughAudioController?.()
  const graph = graphs.get(controller)
  if (!graph) return
  for (const [key, route] of graph.routes) {
    if (keep?.has(route.track)) continue
    for (const [bus, node] of route.taps) bus.disconnect(node)
    for (const node of route.nodes) {
      node.port.onmessage = null
      node.port.postMessage({stop: true})
      node.disconnect()
    }
    route.thru?.disconnect()
    route.orbit.disconnect()
    if (controller.nodes[key] === route.orbit) delete controller.nodes[key]
    graph.routes.delete(key)
  }
  if (!graph.routes.size) graphs.delete(controller)
}

export function routePluginHap(webaudio, hap, time: number, cps: number, preserveAutomation = false) {
  const v = hap.value
  const inserts: Insert[] = v?.trackInserts ?? []
  const send = v?.trackSend
  if (!inserts.length && !send) return hap
  const controller = webaudio.getSuperdoughAudioController()
  const ctx = webaudio.getAudioContext()
  const track = hap.context?.track ?? 'main'
  const destination = v.orbit ?? webaudio.getDefaultValue?.('orbit') ?? 1
  const key = '128:' + JSON.stringify([track, destination, inserts.map(i => [i.processor, i.receive]), send?.bus])
  let graph = graphs.get(controller)
  if (!graph) {
    graph = {routes: new Map(), buses: new Map()}
    graphs.set(controller, graph)
  }
  const bus = (id: number) => {
    if (!graph.buses.has(id)) graph.buses.set(id, new GainNode(ctx))
    return graph.buses.get(id)
  }
  let r = graph.routes.get(key)
  if (!r) {
    const orbit = controller.getOrbit(key)
    const target = controller.getOrbit(destination)
    r = {track, processors: inserts.map(i => i.processor), orbit, nodes: [], meters: new Map(), taps: [], last: -1}
    let tail: AudioNode = orbit.output
    tail.disconnect()
    const counts = new Map<string, number>()
    for (const insert of inserts) {
      const which = counts.get(insert.processor) ?? 0
      counts.set(insert.processor, which + 1)
      const node = new AudioWorkletNode(ctx, insert.processor, {
        numberOfInputs: insert.receive ? 2 : 1, outputChannelCount: [2],
        processorOptions: {params: insert.params, at: Math.round(time * ctx.sampleRate), cps, live: ctx instanceof AudioContext},
      })
      const meters = r.meters, slotKey = insert.processor + ':' + which
      node.port.onmessage = e => { meters.set(slotKey, e.data); if (which === 0) meters.set(insert.processor, e.data) }
      if (insert.receive) {
        const side = bus(insert.receive)
        side.connect(node, 0, 1)
        r.taps.push([side, node])
      }
      r.nodes.push(node)
      tail = tail.connect(node)
    }
    if (send) {
      // Never route a receiver back to a sidechain (including indirect loops).
      if (!r.taps.length) tail.connect(bus(send.bus))
      r.thru = new GainNode(ctx, {gain: 0})
      tail = tail.connect(r.thru)
    }
    tail.connect(target.summingNode)
    graph.routes.set(key, r)
  }
  if (r.last !== time && (!preserveAutomation || r.last < 0)) {
    r.last = time
    const at = Math.round(time * ctx.sampleRate)
    r.nodes.forEach((node, i) => node.port.postMessage({at, cps, params: inserts[i].params}))
    r.thru?.gain.setValueAtTime(send.thru, time)
  }
  return hap.withValue(value => ({...value, orbit: key}))
}
