// Session-only routes. Neither evaluating a song nor rendering it requests
// permissions, opens ports, connects a socket or dispatches external events.
import {isGuest} from '../guest.ts'
import {clearPublishes, installBroker} from './broker.ts'
import {installInputs} from './sensors.ts'
import {runtime as G} from './hot.ts'

let access: MIDIAccess, input: MIDIInput, output: MIDIOutput, socket: WebSocket
let status = '', key, warning
const cc = new Map<string, number>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(f => f())
export function subscribeRoutes(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
declare global {
  interface Window {
    midin: (name?: string | number) => Promise<(n: number, channel?: number) => any>
    midikeys: (name?: string | number) => Promise<(duration?: number) => any>
    midi: (...args: unknown[]) => (pat: any) => any
    osc: (pat?: any) => any
  }
}
const ports = (map: MIDIInputMap | MIDIOutputMap) => [...(map?.values() ?? [])].filter(p => p.state === 'connected')
export const routes = () => ({
  enabled: !!access, sysex: !!access?.sysexEnabled, inputs: ports(access?.inputs), outputs: ports(access?.outputs),
  input: input?.id ?? '', output: output?.id ?? '', status, osc: socket?.readyState,
})
const matches = (port: MIDIPort, target, list) => !!port && (target == null || target === port.name ||
  target === port.id || list[target] === port)

export async function enableMidi(sysex = false) {
  if (isGuest()) throw Error('Open 128.computer directly to connect devices.')
  const next = await navigator.requestMIDIAccess({sysex})
  if (access) disableMidi()
  access = next
  access.onstatechange = () => {
    if (input?.state === 'disconnected') selectInput('')
    if (output?.state === 'disconnected') selectOutput('')
    notify()
  }
  notify()
}

export function selectInput(id: string) {
  if (input) { input.onmidimessage = null; void input.close() }
  input = access.inputs.get(id)
  cc.clear()
  status = ''
  if (input) input.onmidimessage = event => {
    const [byte, n, v] = event.data
    const channel = (byte & 15) + 1
    if ((byte >> 4) === 11) {
      cc.set(String(n), v / 127)
      cc.set(channel + '/' + n, v / 127)
      status = 'CC ' + n + ' · ' + v
    } else if ((byte >> 4) === 9 && v) {
      status = 'Note ' + n + ' · velocity ' + v
      const {repl, strudel, webaudio} = G
      const scheduler = repl?.scheduler
      if (scheduler?.started) {
        // Query the actual mixed/looped pattern only for this key press.
        // A timeline or preload query must never replay a keyboard event.
        key = {note: n, velocity: v / 127, midichan: channel, midikey: true}
        try {
          const t = scheduler.now(), cps = scheduler.cps
          const haps = scheduler.pattern.queryArc(t, t + .00001, {_cps: cps})
          for (const h of haps) if (h.value?.midikey) strudel.getScheduleFunc()(h, webaudio.getAudioContext().currentTime + .015, cps)
        } catch (e) { warning(e) }
        finally { key = null }
      }
    } else return
    status += ' · channel ' + channel
    notify()
  }
  notify()
}

const channels = new Set<number>()
export function panic() {
  clearPublishes()
  if (output?.state === 'connected' && channels.size) {
    ;(output as MIDIOutput & {clear?(): void}).clear?.()
    for (const ch of channels) {
      output.send([176 + ch, 64, 0])
      output.send([176 + ch, 123, 0])
    }
  }
  channels.clear()
}
export function selectOutput(id: string) {
  panic()
  void output?.close()
  output = access.outputs.get(id)
  notify()
}
export function disableMidi() {
  access.onstatechange = null
  selectInput('')
  selectOutput('')
  access = null
  notify()
}

export function toggleOsc() {
  if (isGuest()) return
  if (socket) { socket.close(); return }
  const ws = socket = new WebSocket('ws://localhost:8080')
  ws.onopen = notify
  ws.onclose = () => { socket = null; notify() }
  ws.onerror = () => warning?.(Error('Start a Strudel OSC bridge on localhost:8080, then reconnect.'))
  notify()
}

const byte = v => Math.max(0, Math.min(127, Math.round(v)))
const mappings = new Map<string, Record<string, any>>()
export function resetMappings() { mappings.clear() }
function bytes(value): number[] {
  const data = (Array.isArray(value) ? value : String(value).split(':')).map(Number)
  if (!data.length || !data.every(n => Number.isInteger(n) && n >= 0 && n < 128)) throw Error('MIDI data bytes must be 0–127.')
  return data
}
const transport = new Map([['clock',248],['midiClock',248],['start',250],['continue',251],['stop',252]])
function advancedMessages(v, opts, ch, messages) {
  const send = (...data: number[]) => messages.push([data, 0])
  if (v.midibend != null) {
    const bend = Math.max(0, Math.min(16383, Math.round(8192 + v.midibend * 8192)))
    send(224 + ch, bend & 127, bend >> 7)
  }
  if (v.miditouch != null) send(208 + ch, byte(v.miditouch * 127))
  const cmd = v.midicmd
  if (transport.has(cmd)) send(transport.get(cmd))
  if (Array.isArray(cmd)) {
    if (cmd[0] === 'progNum') send(192 + ch, byte(cmd[1]))
    if (cmd[0] === 'cc') send(176 + ch, byte(cmd[1]), byte(cmd[2]))
  }
  const id = cmd?.[0] === 'sysex' ? cmd[1] : v.sysexid
  const data = cmd?.[0] === 'sysex' ? cmd[2] : v.sysexdata
  if (id != null && data != null) {
    const manufacturer = bytes(id)
    if (manufacturer.length !== (manufacturer[0] === 0 ? 3 : 1)) throw Error('Invalid SysEx manufacturer ID.')
    send(240, ...manufacturer, ...bytes(data), 247)
  }
  if (v.nrpnn != null && v.nrpv != null) {
    const n = bytes(v.nrpnn), value = bytes(v.nrpv)
    if (n.length > 2 || value.length > 2) throw Error('NRPN expects one or two bytes.')
    send(176 + ch, 99, n.length === 2 ? n[0] : 0)
    send(176 + ch, 98, n.at(-1))
    send(176 + ch, 6, value[0])
    if (value.length > 1) send(176 + ch, 38, value[1])
    send(176 + ch, 101, 127)
    send(176 + ch, 100, 127)
  }
  const map = mappings.get(v.midimap ?? opts.midimap ?? 'default')
  for (const [field, config] of Object.entries(map ?? {})) {
    if (v[field] == null) continue
    const {ccn, min = 0, max = 1, exp = 1} = typeof config === 'number' ? {ccn: config} : config
    const ratio = Math.min(1, Math.max(0, (Number(v[field]) - min) / (max - min)))
    if (Number.isFinite(ratio) && Number.isInteger(ccn)) send(176 + ch, byte(ccn), byte(127 * ratio ** exp))
  }
}

export function midiMessages(core, v, opts, duration: number) {
  const ch = Number(v.midichan ?? opts.midichannel ?? 1) - 1
  if (!Number.isInteger(ch) || ch < 0 || ch > 15) throw Error('MIDI channels run from 1 to 16.')
  const messages: [number[], number][] = []
  if (v.progNum != null) messages.push([[192 + ch, byte(v.progNum)], 0])
  if (v.ccn != null && v.ccv != null) messages.push([[176 + ch, byte(v.ccn), byte(v.ccv * 127)], 0])
  advancedMessages(v, opts, ch, messages)
  if (!opts.isController && (v.note != null || v.freq != null)) {
    const n = byte(v.freq ? core.freqToMidi(v.freq) : core.valueToMidi(v))
    messages.push([[144 + ch, n, byte((v.velocity ?? v.gain ?? .8) * 127)], 0],
      [[128 + ch, n, 0], Math.max(1, duration - 2)])
  }
  return messages
}

export function installRouting(core, wa, warn) {
  warning = warn
  installInputs(core)
  installBroker(core, wa, notify, warn)
  const setMap = (name, map) => mappings.set(name, Object.fromEntries(Object.entries(map)
    .map(([key, config]) => [core.getControlName(key) || key, config])))
  window['defaultmidimap'] = map => { setMap('default', map) }
  window['midimaps'] = async map => {
    if (typeof map === 'string') {
      const url = map.startsWith('github:') ? 'https://raw.githubusercontent.com/' + map.slice(7) + (map.slice(7).split('/').length === 2 ? '/main' : '') + '/midimap.json' : map
      const response = await fetch(url)
      if (!response.ok) throw Error('Could not load MIDI maps.')
      map = await response.json()
    }
    for (const [name, controls] of Object.entries(map)) setMap(name, controls)
  }
  // Both the documented two-argument form and the core array form.
  const proto = core.Pattern.prototype
  const original = proto.sysex
  proto.sysex = function (id, data) {
    return data === undefined ? original.call(this, id) : this.sysexid(id).sysexdata(data)
  }
  const selected = name => matches(input, name, ports(access?.inputs))
  window.midin = async name => (n, channel) => core.ref(() =>
    selected(name) ? cc.get((channel == null ? '' : channel + '/') + n) ?? 0 : 0)
  window.midikeys = async name => (duration = .125) => core.ref(() =>
    key && selected(name) ? core.pure(key).duration(duration) : core.silence)

  core.Pattern.prototype.midi = function (name, options: {midiport?: string | number, latencyMs?: number} = {}) {
    if (typeof name === 'object') { options = name; name = undefined }
    return this.onSchedule((hap, t, cps) => {
      try {
        hap.ensureObjectValue()
        const v = hap.value
        if (!matches(output, v.midiport ?? name ?? options.midiport, ports(access?.outputs))) {
          return warn('Select a matching MIDI output in Settings.')
        }
        const at = performance.now() + (t - wa.getAudioContext().currentTime) * 1000 + Number(options.latencyMs ?? 0)
        for (const [data, delay] of midiMessages(core, v, options, hap.duration * 1000 / cps)) {
          if (data[0] === 240 && !access.sysexEnabled) {
            warn('SysEx is off. Enable SysEx separately in Settings for trusted songs only.')
            continue
          }
          output.send(data, at + delay)
          if (data[0] < 240) channels.add(data[0] & 15)
        }
      } catch (e) { warn(e) }
    })
  }
  core.Pattern.prototype.osc = function () {
    return this.onSchedule((hap, t, cps) => {
      if (socket?.readyState !== WebSocket.OPEN) return warn('Connect the OSC bridge in Settings.')
      try {
        hap.ensureObjectValue()
        const v = hap.value
        const args = {...v, cps, cycle: +hap.whole.begin, delta: hap.duration / cps}
        if (v.note != null) args.midinote = core.valueToMidi(v)
        if (v.roomsize != null) args.size = v.roomsize
        if (v.unit === 'c' && v.speed != null) args.speed /= cps
        const timestamp = Date.now() + 1000 * (t - wa.getAudioContext().currentTime)
        socket.send(JSON.stringify({address: '/dirt/play', timestamp, args: Object.entries(args).flat()}))
      } catch (e) { warn(e) }
    })
  }
  window.midi = (...args) => core.isPattern(args[0]) ? (args[0] as any).midi() : pat => pat.midi(...args)
  window.osc = pattern => core.isPattern(pattern) ? pattern.osc() : pat => pat.osc()
  window.addEventListener('pagehide', panic)
}
