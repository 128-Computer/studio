// SPDX-License-Identifier: AGPL-3.0-or-later
'use client'
import type {PluginManifest} from './contracts'
import {runtime as G} from './audio/hot'
import {init} from './audio/engine'
import {deviceStatus} from './audio/sensors'
import {brokerStatus} from './audio/broker'
import {routes} from './audio/routing'
import {isGuest} from './guest'
import {getSoundIndex, loadManifest} from './extensions/sounds'
import {bundledPlugins} from './extensions/pluginCatalog'
import {getState as folderState} from './storage/folder'
import {isInstrument, pluginCall} from './extensions/pluginEdits'
import {renderWav} from './exportSong'
import {discovery, extraGlobals, xenCalls, getReference, methodName, search, type Entry, type ReferenceFile} from './strudelReference'

// A changed or withdrawn folder plugin stops being callable immediately.
// Pending manifests are visible as statuses only, never imported by a lookup.
export const availablePlugins = (): (PluginManifest & {folder?: string, state?: string})[] => [...bundledPlugins(), ...folderState().plugins.filter(m => m.state === 'allowed')]

export function pluginEntry(m: PluginManifest, name: string): Entry {
  return {name, kind: 'plugin', role: isInstrument(m, name) ? 'instrument' : 'effect',
    description: m.description ?? m.name, tags: m.tags ?? [], aliases: [],
    params: (m.params?.[name] ?? []).map(p => [p.name, p.description, p.default != null ? 'default ' + p.default : ''].filter(Boolean).join(' ')),
    example: pluginCall(m, name), uses: '// @uses ' + m.id}
}

const helpers = new Set([...extraGlobals, 'midin', 'midikeys', 'initHydra', 'H', 'all', 'each', 'slider', 'pack', 'packBase', 'samples', 'master', 'worklet', 'sound', 'setcpm', 'setcps'])
function entries({methods}: ReferenceFile) {
  const proto = G.strudel.Pattern.prototype
  const rows = new Map<string, Entry>()
  // Read descriptors to avoid triggering live-coding getters such as .d1.
  for (const name of new Set([...Object.keys(methods), ...G.nativeNames])) {
    if (!/^_?[a-zA-Z]\w*$/.test(name)) continue
    const chain = name !== 'edo' && xenCalls.includes(name) || G.nativeNames.has(name) && typeof Object.getOwnPropertyDescriptor(proto, name)?.value === 'function'
    const global = name === 'edo' || helpers.has(name) || G.nativeGlobals.has(name)
    const control = chain && G.strudel.isControlName(name)
    const entry = Object.hasOwn(methods, name) ? methods[name] : undefined
    if ((!chain && !global) || (!control && !entry)) continue
    const kind = name === 'sound' ? 'global' : control ? 'control' : chain ? 'pattern' : 'global'
    rows.set(name, {...(entry ?? {name, description: 'Strudel control', params: ['value or pattern'], aliases: [], tags: []}), kind})
  }
  for (const m of availablePlugins()) for (const name of m.provides?.functions ?? []) {
    if (rows.has(name)) continue
    rows.set(name, pluginEntry(m, name))
  }
  return rows
}

function instrumentRows() {
  const map = G.webaudio?.soundMap.get() ?? {}
  const plugins = new Map(availablePlugins().flatMap(m =>
    (m.provides?.sounds ?? []).map(name => [name.toLowerCase(), {name, m}] as const)))
  // Loading a plugin can add its sound to the synth map. Retain its dependency
  // in the generated call so the same preview works in an isolated renderer.
  const rows = getSoundIndex().filter(r => !plugins.has(r.key) || G.baseSounds?.[r.key] ||
    ['pack', 'folder', 'yours'].includes(r.group)).map(r => ({
    key: r.key, name: r.name, group: r.group, bank: r.bank, source: r.source, call: r.call,
    kind: r.kind, role: r.role, pitched: r.pitched, variants: r.variants, tags: r.tags, seconds: r.seconds,
    presets: r.presets,
    uses: r.pack ? '// @uses ' + r.pack : undefined, registered: Object.hasOwn(map, r.key),
    credit: r.credit, license: r.license, url: r.url,
  }))
  const seen = new Set(rows.map(r => r.key))
  for (const [key, {name, m}] of plugins) {
    if (seen.has(key)) continue
    rows.push({key, name, group: 'plugin', pitched: true, source: m.name, tags: m.tags, call: `note("c4").s("${name}")`,
      uses: '// @uses ' + m.id, registered: Object.hasOwn(map, key), license: m.license, credit: m.author})
  }
  return rows
}

export function makeDiscovery(githubStatus: () => ReturnType<typeof import('./github/status').githubStatus>) {
  let reference: ReferenceFile, catalog: Map<string, Entry>, pending: Promise<void>, manifestLoaded = false
  let previousPlugins
  function refresh() {
    const current = folderState().plugins
    if (reference && previousPlugins !== current) {
      catalog = entries(reference)
      previousPlugins = current
    }
  }
  function capabilities() {
    refresh()
    const io = routes(), guest = isGuest()
    const counts: Record<string, number> = {}
    if (catalog) for (const row of instrumentRows()) counts[row.group] = (counts[row.group] ?? 0) + 1
    return structuredClone({...discovery, ready: !!catalog, versions: reference?.versions, methods: catalog?.size,
      instruments: counts, manifestLoaded, guest, github: githubStatus(),
      folderPlugins: folderState().plugins.map(({id, state}) => ({id, state})),
      inputs: {...discovery.inputs, ...deviceStatus(), motionSupported: !guest && !!window.DeviceMotionEvent, gamepadSupported: !guest && !!navigator.getGamepads},
      mqtt: {...discovery.mqtt, connected: brokerStatus().connected, connecting: brokerStatus().connecting, supported: !guest && !!window.WebSocket},
      midi: {...discovery.midi, sysex: io.sysex, supported: !guest && !!navigator.requestMIDIAccess, enabled: io.enabled, input: !!io.input, output: !!io.output},
      osc: {...discovery.osc, supported: !guest && !!window.WebSocket, connected: io.osc === 1},
      visuals: {...discovery.visuals, active: !!G.visuals},
    })
  }
  async function ready() {
    pending ??= Promise.all([init().then(() => G.sounds), getReference(), loadManifest()]).then(([, docs, manifest]) => {
      reference = docs
      refresh()
      manifestLoaded = !!manifest
    }).catch(e => { pending = undefined; throw e })
    await pending
    return capabilities()
  }
  function check() {
    refresh()
    if (!catalog) throw Error('Run await oneTwentyEight.ready() before searching 128 Computer.')
  }
  function methods(query = '') {
    check()
    return structuredClone(search([...catalog.values()], methodName(query), r => [r.kind, r.description, ...r.aliases, ...r.tags, r.role, r.uses]))
  }
  function describe(name: string) {
    check()
    return structuredClone(catalog.get(methodName(name)) ?? null)
  }
  function instruments(query = '') {
    check()
    return structuredClone(search<any>(instrumentRows(), query, r =>
      [r.key, r.group, r.source, r.role, r.kind, r.bank, r.uses, ...(r.tags ?? [])]))
  }
  async function preview(key: string, {note = 60, variant = 0} = {}) {
    await ready()
    const row = instrumentRows().find(r => r.key === key)
    if (!row || !/^[a-z0-9_-]+$/i.test(key)) throw Error('Use an exact key from oneTwentyEight.instruments().')
    if (!Number.isInteger(note) || note < 0 || note > 127 || !Number.isSafeInteger(variant) || variant < 0 ||
      (row.variants && variant >= row.variants)) throw Error('Choose MIDI note 0–127 and a valid zero-based variant.')
    if (G.songSounds?.includes(key) && !G.baseSounds?.[key] && !row.uses && !['folder', 'yours'].includes(row.group))
      throw Error('This sound is defined in the song. Use oneTwentyEight.audio("wav", {tracks: [...]}) to render its track.')
    const pattern = (row.pitched ? 'note(' + note + ').' : '') + 's("' + key + '").n(' + variant + ')'
    return renderWav([row.uses, '// @bars 1', 'setcpm(60)', 'preview: ' + pattern].filter(Boolean).join('\n'), {to: 1, tail: .5})
  }
  return {capabilities, githubStatus, ready, methods, describe, instruments, preview}
}
