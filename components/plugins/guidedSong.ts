// SPDX-License-Identifier: GPL-3.0-or-later
// A short loop built in four steps. The step buttons edit the same pattern
// shown in the last lesson. A restricted note field keeps it safe to try.
export const melody = 'c5 ~ g4 ~ eb5 d5 ~ g4'
export const validMelody = (text: string) => /^(?:[a-g][#b]?[2-6]|~)(?: +(?:[a-g][#b]?[2-6]|~)){0,15}$/i.test(text.trim()) && /[a-g]/i.test(text)

export function guidedSong(step: number, kick: string, snare: string, voice: string, notes: string, effect: string) {
  const line = (hits: string, sound: string) => [...hits].map(x => x === '1' ? sound : '~').join(' ')
  const uses = ['afterhours', step >= 1 && voice === 'anima' && 'anima', step >= 2 && 'bigroom'].filter(Boolean).join(' ')
  const instrument = voice === 'anima' ? '.anima({decay: .8})' : '.s("triangle").decay(.2).sustain(0)'
  return [
    '// @title First light', '// @uses ' + uses, '// @bpm 112', '// @bars 8', 'setcpm(112/4)', '',
    'kick: s("' + line(kick, 'ahFloor') + '").gain(.65)', '',
    'snare: s("' + line(snare, 'ahSnap') + '").gain(.45)', '',
    ...(step >= 1 ? ['keys: note("' + notes + '")' + instrument + (step >= 2 ? effect : '') + '.gain(.32)', ''] : []),
  ].join('\n')
}
