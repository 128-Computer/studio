// SPDX-License-Identifier: AGPL-3.0-or-later
// Strudel contributor documentation, AGPL-3.0-or-later. Read only installed
// modules so a static build needs neither network access nor an audio context.
import {readdir, readFile, realpath} from 'node:fs/promises'
import {join} from 'node:path'
import {discovery, motionNames, drawNames, type Reference} from '../strudelReference.ts'

const clean = (s: string) => s.trim().replaceAll('**', '').replace(/\s+/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
export async function strudelDocs() {
  const root = join(process.cwd(), 'node_modules/@strudel')
  const pattern = join(await realpath(join(root, 'core')), '../pattern')
  const docs: Reference = Object.create(null)
  const versions: Record<string, string> = {}
  for (const dir of [pattern, ...['core', 'mini', 'tonal', 'draw', 'webaudio', 'edo', 'mondo', 'xen', 'soundfonts', 'transpiler'].map(pkg => join(root, pkg))]) {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
    versions[pkg.name] = pkg.version
    if (['@strudel/soundfonts', '@strudel/transpiler'].includes(pkg.name)) continue
    for (const file of (await readdir(dir)).filter(f => f.endsWith('.mjs')).sort()) {
      const source = await readFile(join(dir, file), 'utf8')
      // Many public helpers (arrange, cat, jux) document the export directly.
      for (const [, block, exported] of source.matchAll(/\/\*\*([\s\S]*?)\*\/(?:\s*export\s+(?:async\s+)?(?:function|const)\s+([a-zA-Z]\w*))?/g)) {
        const doc = block.split('\n').map(line => line.replace(/^\s*\* ?/, '')).join('\n').trim()
        const name = doc.match(/@name\s+(\w+)/)?.[1] ?? (/@example|@global/.test(doc) ? exported : undefined)
        if (!name || /@(?:deprecated|private)|@tags.*internals/.test(doc)) continue
        const text = clean(doc.split('@')[0])
        if (!text) continue
        const tags = doc.match(/@tags +([^\n]+)/)?.[1].split(/[, ]+/).filter(Boolean) ?? []
        const aliases = doc.match(/@synonyms +([^\n]+)/)?.[1].split(/[, ]+/).filter(s => /^\w+$/.test(s)) ?? []
        const params = [...doc.matchAll(/@param +([^\n]+)/g)].map(m => clean(m[1]))
        const example = doc.match(/@example\s+([\s\S]*?)(?=\n\s*@|$)/)?.[1].trim()
        const entry = {name, description: text.slice(0, 700), aliases, tags, params, example: example && example.length <= 500 ? example : undefined}
        docs[name] = entry
        for (const alias of aliases) docs[alias] ??= {...entry, name: alias, aliases: [name, ...aliases.filter(n => n !== alias)]}
      }
    }
  }
  function add(name: string, description: string, example: string, params: string[], tag: string, liveOnly = false) {
    docs[name] = {name, description, example, params, tags: [tag], aliases: [], liveOnly}
  }
  add('midi', 'Send notes, CC and program changes on the selected output.', 'note("d3").midichan(2).midi()', ['port?', 'options? {midichannel, latencyMs, isController}'], 'midi', true)
  add('midin', 'Read normalized control changes on the selected input.', 'const cc = await midin()\nlead: note("a3").s("sawtooth").lpf(cc(1).range(300,4000))', ['port?', 'Returns cc(number, channel?)'], 'midi', true)
  add('midikeys', 'Play incoming keyboard notes with fixed duration in cycles.', 'const keys = await midikeys()\nlead: keys(.125).s("sine")', ['port?', 'Returns keys(duration = .125)'], 'midi', true)
  add('midichan', 'Set MIDI output channel from 1 to 16.', 'note("d3").midichan(2).midi()', ['channel (1–16)'], 'midi', true)
  add('ccv', 'Set normalized control value from 0 to 1.', 'ccn(74).ccv(.5).midi()', ['value (0–1)'], 'midi', true)
  add('osc', 'Send timestamped /dirt/play events via the connected Strudel bridge.', 's("bd*4").osc()', [], 'osc', true)
  add('initHydra', 'Start Hydra in Code and Visuals. detectAudio reads the master FFT via a.fft and feedStrudel maps the native drawing to s0.', 'await initHydra()\nosc(10,.2,.5).out()', ['options? {precision, detectAudio, feedStrudel}'], 'visualization', true)
  add('H', 'Read a Strudel pattern inside Hydra after initHydra().', 'await initHydra()\nosc(10).rotate(H(sine)).out()', ['pattern'], 'visualization', true)
  add('slider', 'Create an editable number in Code. Press W to show widgets.', 'note("a3").gain(slider(.3,0,1,.01))', ['value', 'min = 0', 'max = 1', 'step?'], 'editor')
  add('packBase', 'Resolve the installed audio base URL for a pack.', "packBase('room-takes')", ['id'], 'samples')
  add('pack', 'Load a sound pack for the current song.', "await pack('room-takes')", ['id', 'options? {prefix, local} · local names a development-only alternate pack'], 'samples')
  add('all', 'Apply a transformation to the stack of labelled tracks.', 'lead: note("a3")\nall(pianoroll)', ['transform'], 'pattern')
  add('each', 'Apply a transformation separately to each labelled track.', 'lead: note("a3")\neach(x => x.gain(.4))', ['transform'], 'pattern')
  for (const name of drawNames) {
    const entry = docs[name] ?? docs[name === 'tscope' ? 'scope' : name]
    add(name, entry?.description ?? 'Draw ' + name + ' in Code and Visuals.', 'note("d3 f3 a3").' + name + '()', entry?.params ?? ['options?'], 'visualization', true)
    add('_' + name, 'Inline ' + name + ' widget. Press W in Code.', 'note("d3 f3 a3")._' + name + '()', docs[name].params, 'visualization', true)
  }
  add('setcps', 'Set tempo in cycles per second.', 'setcps(.5)', ['cps'], 'temporal')
  add('master', 'Set the master chain for live audio and exports.', 'master({gain: .9})', ['options?'], 'mastering')
  add('struct', 'Trigger values using a rhythmic structure.', 'note("a3").struct("1 0 1 1")', ['pattern'], 'rhythm')
  add('mask', 'Keep events where the mask is active.', 's("hh*8").mask("1 0 1 1")', ['pattern'], 'rhythm')
  add('sequence', 'Fit patterns in sequence within one cycle.', 'sequence(s("bd"), s("sd"))', ['...patterns'], 'combiners')
  add('samples', 'Register sample files or a sample map in the song header.', "await samples({rim: packBase('room-takes') + 'rtFoot1.wav'})", ['map or URL', 'base?'], 'samples')
  add('worklet', 'Register a named audio processor for live audio and offline exports.', '', ['name', 'processor function or source'], 'synthesis')
  add('sound', 'Select a sound like s(name), or supply a Web Audio instrument callback to define one.', "sound('ping', (ctx,t,v) => { const node = new OscillatorNode(ctx,{frequency:v.freq}); node.start(t); node.stop(t+.1); return {node,end:t+.1} })", ['name', '(context, time, value) => {node, end}'], 'synthesis')
  add('piano', 'Use the Salamander piano.', 'note("c4 g4").piano()', [], 'samples')
  add('soundAlias', 'Give a registered sound another name for this song.', "soundAlias('sawtooth', 'lead')\ns('lead')", ['original', 'alias'], 'samples')
  add('control', 'Pair a controller number with a normalized value.', 'note("c3").control([74, sine]).midi()', ['[ccn, ccv]'], 'midi', true)
  add('midimaps', 'Define named control maps in this score.', "await midimaps({keys:{lpf:{ccn:74,min:200,max:8000}}})\nnote('c4').lpf(400).midimap('keys').midi()", ['maps or URL'], 'midi', true)
  add('defaultmidimap', 'Map Strudel controls to MIDI CC for this score.', "defaultmidimap({pan:10})\nnote('c4').pan(.6).midi()", ['mapping'], 'midi', true)
  add('midimap', 'Select a map defined with midimaps.', docs.midimaps.example, ['map name'], 'midi', true)
  add('sysex', 'Send manufacturer data only after the user grants separate SysEx permission and selects the output.', "note('c4').sysex(0x7d,[1,2]).midi()", ['id, data or [id, data]'], 'midi', true)
  add('enableMotion', 'Check motion access. Enable it in Settings first.', 'enableMotion()\nnote("a3").lpf(gravityY.range(200,2000))', [], 'motion', true)
  for (const [name, signal] of Object.entries(motionNames)) {
    add(name, signal + ' from device motion, normalized to 0–1. Returns zero when off.', 'note("a3").pan(' + name + ')', [], 'motion', true)
  }
  add('gamepad', 'Read a controller enabled in Settings. Try a, tglA, rb, left, x1, y2, x1_2 (bipolar) or btnSequence with a button sequence.', 'const gp = gamepad(0)\nnote("c3 e3").pan(gp.x1).mask(gp.a)', ['index = 0'], 'gamepad', true)
  add('mqtt', discovery.mqtt.setup, 's("bd sd").mqtt()', ['username?', 'leave password undefined', 'topic?', 'broker URL?', 'client ID?', 'delay seconds?', 'metadata = true'], 'mqtt', true)
  for (const name of ['topic','move','motor']) add(name, 'Set a field for the connected MQTT publisher.', name + "('pulse').mqtt()", ['value'], 'mqtt', true)
  add('tune', 'Map degrees to frequency ratios with a named tuning or list of frequencies.', 'i("0 2 4").tune("sanza").mul(220).freq()', ['scale'], 'tonal')
  add('edo', 'Build ratios for an equal division of the octave.', "edo('19edo')", ['name'], 'tonal')
  for (const name of ['mondo','mondi','mondolang']) add(name, discovery.notation.setup, name + (name === 'mondi' ? "('bd hh')" : '`s hh*8`'), ['source'], 'notation')
  const orc = 'await loadCsound`\ninstr Bell\na1 oscili p5, p4\nouts a1,a1\nendin\n`\nnote("c4 eb4").csound(\'Bell\')'
  for (const name of discovery.csound.calls) {
    const example = name === 'loadOrc' ? "await loadOrc('github:kunstmusik/csound-live-code/master/livecode.orc')\nnote('c4').csound('FM1')" :
      name === 'csoundm' ? orc.replace('p5, p4','p5/640, cpsmidinn(p4)').replace('.csound(', '.csoundm(') : orc.replace('loadCsound', name === 'csound' ? 'loadCsound' : name)
    add(name, discovery.csound.setup + (name === 'csoundm' ? ' p4 and p5 are MIDI key and velocity.' : ' p4 is frequency in Hz, p5 is amplitude.'), example, [name.startsWith('load') ? 'orchestra source or URL' : 'instrument'], 'csound')
  }
  for (const name of discovery.midi.calls) if (docs[name]) Object.assign(docs[name], {liveOnly: true, routed: true})
  return {versions, methods: docs}
}
