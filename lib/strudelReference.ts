// SPDX-License-Identifier: AGPL-3.0-or-later
export const drawNames = ['pianoroll', 'punchcard', 'spiral', 'scope', 'tscope', 'fscope', 'pitchwheel', 'spectrum', 'wordfall']
export const motionNames: Record<string, string> = {}
for (const [prefix, alias] of [['acceleration','acc'],['gravity','grav'],['rotation','rot'],['orientation','ori'],['absoluteOrientation','absOri']]) {
  const angles = ['rotation','orientation','absoluteOrientation'].includes(prefix)
  for (const [i, axis] of ['X','Y','Z'].entries()) {
    const suffix = angles ? ['Beta','Gamma','Alpha'][i] : axis
    const signal = prefix + suffix
    for (const name of [signal, prefix + axis, alias + axis, alias + suffix[0], prefix + suffix[0]]) motionNames[name] = signal
  }
}
export const xenCalls = ['xen','tune','withBase','ftrans','fTrans','ftranspose','fTranspose','edo']
export const extraGlobals = ['enableMotion', 'gamepad', ...Object.keys(motionNames), 'midimaps', 'defaultmidimap',
  'mondo', 'mondi', 'mondolang', 'loadOrc', 'loadCsound', 'loadCSound', 'loadcsound', 'csound', 'csoundm']
export const discovery = {
  version: 1,
  browser: ['await oneTwentyEight.ready()', 'oneTwentyEight.capabilities()', 'oneTwentyEight.githubStatus()', 'oneTwentyEight.methods("filter")', 'oneTwentyEight.describe("lpf")',
    'oneTwentyEight.instruments("electric guitar")', 'oneTwentyEight.plugins()', 'await oneTwentyEight.pluginDemo("bigroom")', 'oneTwentyEight.effects()', 'await oneTwentyEight.analyze()', 'await oneTwentyEight.listen()', 'await oneTwentyEight.audio("wav")', 'await oneTwentyEight.preview("gm_electric_guitar_clean")', "await oneTwentyEight.docs('strudel')"],
  folder: ['capabilities', 'methods filter', 'describe lpf', 'instruments electric guitar', 'docs strudel', 'listen'],
  links: {reference: '/strudel-reference.json', summaries: '/strudel.json', sounds: '/sounds.json', calls: '/sounds.txt',
    plugins: '/plugins.json', guide: '/llms-full.txt', skills: '/SKILL.md'},
  audio: {offline: ['wav', 'mp3'], video: 'Share → Export video uses the same audio engine and its own visual selection.',
    external: 'MIDI, OSC and MQTT outputs are live only. Input CC defaults to zero offline. Keyboard events are not recorded.'},
  midi: {calls: ['midin', 'midikeys', 'midi', 'midichan', 'midiport', 'ccn', 'ccv', 'progNum', 'control', 'midimaps', 'defaultmidimap', 'midibend', 'midicmd', 'midimap', 'miditouch', 'nrpnn', 'nrpv', 'sysex', 'sysexdata', 'sysexid'],
    setup: 'Ask the user to enable MIDI in Settings and select ports. SysEx requires a separate permission for trusted songs. Channels 1–16, CC values 0–1.'},
  inputs: {gamepadControls: {
    buttons: ['a','b','x','y','lb','rb','lt','rt','back','start','l3','r3','up','down','left','right','home'],
    sticks: ['x1','x2','y1','y2','x1_2','x2_2','y1_2','y2_2'],
    sequences: ['btnSequence','btnSeq','btnseq'], example: "const gp = gamepad(0)\ns('hh*8').mask(gp.tglA).pan(gp.x1)",
  }, motionSignals: Object.keys(motionNames), calls: ['enableMotion','gamepad'], setup: 'Enable motion or gamepads in Settings for this tab. Songs cannot ask for access. Idle buttons and motion return 0. Sticks center at 0.5.'},
  mqtt: {calls: ['mqtt','topic','move','motor'], setup: 'Connect a WebSocket broker and one publish topic in Settings. Keep credentials out of songs. Live playback only.'},
  notation: {calls: [...xenCalls, 'mondo','mondi','mondolang'], setup: 'Use mondo or mondolang tagged templates. For tuning try i("0 2 4").xen("19edo").'},
  osc: {setup: 'Connect the local Strudel bridge in Settings.', bridge: 'ws://localhost:8080', address: '/dirt/play'},
  visuals: {methods: drawNames, inline: drawNames.map(n => '_' + n), hydra: ['initHydra', 'H'],
    setup: 'Code shows drawings. W toggles inline widgets. V opens Visuals, where Strudel projects the live canvas. Hydra needs WebGL. detectAudio reads the master output. feedStrudel maps drawings to s0.'},
  csound: {available: true, experimental: true, calls: ['loadOrc','loadCsound','loadCSound','loadcsound','csound','csoundm'],
    setup: 'Load orchestra code in the header. Csound 7.0.0 renders each note separately through the mixer. Requires WebAssembly, workers and network on first use.'},
}

export type Entry = {
  name: string, description: string, tags: string[], aliases: string[], params: string[],
  example?: string, liveOnly?: boolean, routed?: boolean, kind?: string, uses?: string, role?: 'instrument' | 'effect'
}
export type Reference = Record<string, Entry>

// Keep underscores and spaces interchangeable in searches. Prefer exact names
// over descriptions, including when the result is paged in a folder log.
export function search<T extends {name: string}>(rows: T[], query: string, fields: (row: T) => unknown[]) {
  const normalize = (s: string) => s.toLowerCase().replace(/[_-]+/g, ' ').trim()
  const q = normalize(query), words = q.split(/\s+/)
  if (!q) return rows.slice()
  const rank = (row: T) => row.name === query ? 0 : normalize(row.name) === q ? 1 : normalize(row.name).startsWith(q) ? 2 : 3
  return rows.filter(row => {
    const haystack = normalize([row.name, ...fields(row)].join(' '))
    return words.every(word => haystack.includes(word))
  }).sort((a,b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

export type ReferenceFile = {methods: Reference, versions: Record<string, string>}
let loading: Promise<ReferenceFile>
export function getReference() {
  return loading ??= fetch(discovery.links.reference).then(async response => {
    if (!response.ok) throw Error('Could not load Strudel reference')
    const data: ReferenceFile = await response.json()
    if (!data.methods?.lpf) throw Error('Invalid Strudel reference')
    return data
  }).catch(e => { loading = undefined; throw e })
}

export function methodName(input: string) {
  return input.trim().replace(/^\./, '').replace(/\(\)$/, '')
}

export const lookupCommands = ['capabilities', 'methods', 'instruments', 'describe', 'docs']
export async function lookup(api, cmd: string, query: string, offset = 0, limit = 12) {
  const status = await api.ready()
  if (cmd === 'capabilities') return status
  if (cmd === 'methods' || cmd === 'instruments') return pageOf(api[cmd](query), offset, limit)
  if (cmd === 'docs') {
    if (query === 'strudel' || !query) return {links: status.links, commands: status.folder, methods: status.methods}
    if (!query.startsWith('strudel:')) throw Error('Try docs strudel or docs strudel:lpf')
    query = query.slice(8)
  }
  const entry = api.describe(query)
  if (!entry) throw Error('Unknown method. Try methods with a keyword.')
  return entry
}

export function pageOf<T>(rows: T[], offset = 0, limit = 12) {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 25)
    throw Error('Use offset ≥ 0 and limit from 1 to 25.')
  return {total: rows.length, offset, next: offset + limit < rows.length ? offset + limit : null, items: rows.slice(offset, offset + limit)}
}
