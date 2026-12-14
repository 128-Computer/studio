// SPDX-License-Identifier: AGPL-3.0-or-later
import type {PluginManifest} from '../contracts'
import {findCalls, writeParam} from './pluginParams.ts'
import {declareUse} from './pluginEdits.ts'
import {splitTracks} from '../song/parse.ts'

// One short, editable part per bundled plugin. The panel, guide and offline
// renderer use the same score. Keep each effect's input audible on its own.
const parts: Record<string, [string, string, string, string?]> = {
  anima: ['Glass keys', 'Turn Material and let the high notes ring.', 'note("c4 g4 eb5 ~ bb4 g4 ~ d5").anima({material: .4, decay: 2}).gain(.4)'],
  backline: ['Guitar riff', 'Turn Drive up, then compare the clean strings.', 'note("d2 ~ [d2 a2] d3 f2 ~ c3 a2").fretboard({mute: .34}).backline({drive: .65}).gain(.28)', 'fretboard'],
  bigroom: ['Bell echoes', 'Turn Echo up. Listen for the repeats in the gaps.', 'note("c5 ~ ~ g4 ~ ~ ~ ~").s("triangle").decay(.16).sustain(0).bigroom({space: .24, echo: .55}).gain(.36)'],
  crosswire: ['Singing synth', 'Move Morph to blend the voice with a synth.', 's("ahDreams").slow(2).crosswire({pitch: 98, focus: .8}).gain(.55)', 'afterhours'],
  'fold-synth': ['Folded bass', 'Raise the amount to give the low notes a buzz.', 'note("c2 c3 ~ g2 eb2 ~ bb2 g2").s("sine").fold(.33).gain(.28)'],
  fretboard: ['Picked strings', 'Turn up Palm mute to shorten each note.', 'note("<[d3 a3 f4 a3] [c3 g3 e4 g3]>").fretboard({pick: .68, ring: .7}).gain(.4)'],
  glacier: ['Frozen chord', 'Increase Stretch and listen to the attack soften.', 's("ahChord").slow(2).glacier({stretch: 5, window: .15}).gain(.45)', 'afterhours'],
  groove: ['Swing', 'Turn the wheel to push alternate hits later.', 'note("c5*16").s("triangle").clip(.2).shuffle(.65).gain(.22)'],
  lofi: ['Drum break', 'Lower Bits until the snare starts to crackle.', 's("ahFloor ahSilk ahSnap ahSilk ahFloor [ahFloor ahSilk] ahSnap ahSilk").lofi({bits: 5, rate: 5}).gain(.5)', 'afterhours'],
  organism: ['Moving pad', 'Move the pad and listen as the chord changes texture.', 'note("<[c3,g3,bb3] [eb3,g3,d4]>").organism({evolve: .45}).gain(.32)'],
  overtime: ['Half speed', 'Try reverse playback after the first bar fills the buffer.', 'note("c2 g2 bb2 eb3 d3 g2 c3 f2").s("sawtooth").lpf(800).overtime({length: 3, mode: 1, mix: .75}).gain(.27)'],
  rupture: ['Vocal chops', 'Choose a slice, then reverse it.', 's("ahDreams*4").rupture({slice: 4}).gain(.55)', 'afterhours'],
  sixty: ['Chorus chords', 'Switch between I and II to change the speed of the shimmer.', 'note("<[c3,e3,b3] [f2,a3,c4]>").s("sawtooth").lpf(1200).sixty({i: 1, mix: .65, hiss: 0}).gain(.2)'],
  slipstream: ['Slow swell', 'Raise Swell to ease into each chord.', 'note("<[c3,e3,g3] [a2,c3,e3]>").slipstream({rise: .45, spread: .8, hold: .75}).gain(.22)'],
  tape: ['Electric keys', 'Turn Wow up and listen for the pitch to drift.', 'note("<[c4,e4,g4] [a3,c4,e4]>").s("triangle").fm(1.5).fmh(2).decay(.6).sustain(.2).tape({drive: .2, wow: .55, age: .3}).gain(.24)'],
}

export type DemoOptions = {params?: Record<string, number>, bypass?: boolean}
export function pluginDemo(m: PluginManifest, {params = {}, bypass = false}: DemoOptions = {}) {
  if (!Object.hasOwn(parts, m.id)) return null
  const [title, hint, pattern, extra] = parts[m.id]
  const fn = m.provides?.functions?.find(f => findCalls(pattern, f).length)
  if (!fn || !m.params?.[fn]) return null
  const specs = m.params[fn]
  let line = pattern
  for (const [name, value] of Object.entries(params)) {
    const spec = specs.find(p => p.name === name)
    if (!spec || !Number.isFinite(value) || value < (spec.min ?? -Infinity) || value > (spec.max ?? Infinity)) throw Error('Invalid ' + m.id + ' parameter: ' + name)
    line = writeParam(line, name, specs, fn, value)
  }
  const effect = !m.instruments?.includes(fn)
  if (bypass && effect) line = line.replace('.' + fn + '(', '.' + fn + 'Off(')
  const code = ['// @title ' + title, '// @uses ' + [m.id, extra].filter(Boolean).join(' '), '// @bpm 112', '// @bars 2', 'setcpm(112/4)', '', '// ' + title, 'part: ' + line, ''].join('\n')
  const {at, close} = findCalls(line, bypass && effect ? fn + 'Off' : fn)[0]
  return {title, hint, fn, effect, code, call: line.slice(at, close + 1)}
}

// Add just the part, preserving the destination's tempo and existing tracks.
export function appendDemo(song: string, demo: string) {
  const ids = new Set(splitTracks(song).map(t => t.id))
  let id = 'part'
  for (let n = 2; ids.has(id); n++) id = 'part' + n
  for (const dep of demo.match(/^\/\/ @uses (.+)$/m)[1].split(' ')) song = declareUse(song, dep)
  const part = demo.slice(splitTracks(demo)[0].start).replace(/^part:/m, id + ':')
  return {id, code: song.trimEnd() + '\n\n' + part}
}
