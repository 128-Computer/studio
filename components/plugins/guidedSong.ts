// SPDX-License-Identifier: AGPL-3.0-or-later
import {declareUse} from '../../lib/extensions/pluginEdits.ts'

export const beat = 'kick: s("ahFloor ~ ~ ~ ahFloor ~ ~ ~")\n  .gain(.65)\nsnare: s("~ ~ ahSnap ~ ~ ~ ahSnap ~")\n  .gain(.45)'
export const voices = {anima: '.anima({decay: .8})', bell: '.s("triangle").decay(.2).sustain(0)'}
const melody = 'keys: note("[c4,eb4,g4] ~ g4 ~ eb5 d5 ~ g4")\n  ' + voices.anima + '.gain(.28)'

// Each lesson exposes the part it changes. The last one opens the whole file.
export function lesson(step: number, song: string, effect: string) {
  switch (step) {
    case 0: return {prefix: '// @title First light\n// @uses afterhours\n// @bpm 112\n// @bars 8\nsetcpm(112/4)\n\n', text: beat}
    case 1: return {prefix: declareUse(song, 'anima') + '\n\n', text: melody}
    case 2: return {prefix: declareUse(song.trimEnd(), 'bigroom') + '\n  ', text: effect}
    default: return {prefix: '', text: song}
  }
}

// Only show a pad row while the code still describes eight simple steps.
export function padRow(text: string, sound: 'ahFloor' | 'ahSnap') {
  const label = sound === 'ahFloor' ? 'kick' : 'snare'
  const row = text.match(new RegExp('^' + label + ':\\s*s\\("((?:' + sound + '|~)(?: +(?:' + sound + '|~)){7})"\\)', 'm'))
  if (!row) return null
  const start = row.index + row[0].indexOf('"') + 1
  const hits = row[1].split(/ +/)
  return {hits, toggle(index: number) {
    const next = hits.map((s, i) => i === index ? s === '~' ? sound : '~' : s).join(' ')
    return text.slice(0, start) + next + text.slice(start + row[1].length)
  }}
}
