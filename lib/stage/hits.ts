// SPDX-License-Identifier: AGPL-3.0-or-later
// Classify by sample name first (track names like "floor" or "silk" say
// little), then voices, then track name, then pitch.
const DRUMS: [string, RegExp][] = [
  ['crash', /crash|splash|china|^cr\b|^cr\d/i],
  ['ride', /ride|^rd\b|^rd\d|^cy\b|cymbal/i],
  ['open', /^oh\b|^oh\d|open.?hat|^rtAir|^ahOpen/i],
  ['hat', /hat|^hh|^ch\b|^ch\d|pedal|shake|shaker|cabasa|tamb|maraca|^rtFoot|^ahSilk|^ahSand|^ahBrush|^faBrush|^faTin|^faSilk/i],
  ['kick', /kick|^bd|^k\d|808bd|909bd|^rtStep|^ahFloor|^ahFelt|^faKick/i],
  ['clap', /clap|^cp\b|^cp\d|^ahSlap|^faHand|snap(?!py)/i],
  ['rim', /rim|^rs\b|^rs\d|side.?stick|cross.?stick|^rtStick|^ahRim|^faRim/i],
  ['snare', /snare|^sd\b|^sd\d|backbeat|smack|^rtBack|^rtWire|^rtSweep|^ahSnap/i],
  ['perc', /perc|conga|bongo|darbuk|darbouka|tom\b|^tom|^[lmh]t\b|^[lmh]t\d|cowbell|^cb\b|clave|block|^rtLow|^rtHigh|^ahPalm|^ahSkin|^ahLow|^faThud/i],
]
export const COARSE = {kick: 'kick', snare: 'snare', clap: 'snare', rim: 'snare', hat: 'hat', open: 'hat', ride: 'hat', crash: 'hat', perc: 'hat'}
const VOICES = /^ah(Waking|Paradise|Sweet|Bitter|Ago|Breath|Dreams|Cloud)|^fa(All|Always|Become|Glow|Hurt|Last|Lo|Long|Once|Real|S|Slow|Some|Takes|Time|Times|Ways)\b|vox|voice|vocal|choir|speech|^mc\b/i
const KINDS: [string, RegExp][] = [
  ['kick', /kick|^bd|^k\d|808bd|909bd/i],
  ['snare', /snare|clap|^sd|^cp|snap|smack|backbeat|rim/i],
  ['hat', /hat|^hh|^oh|ride|shaker|tamb|pedal|cymbal|crash|perc|conga|bongo/i],
  ['vox', /vox|voice|vocal|mc|rewind|whisper|speak|choir|call|mic|sing/i],
  ['bass', /bass|sub|reese|low|acid|303|nova|res\b|deep|under|weight|roll/i],
  ['lead', /lead|stab|chord|pad|piano|keys|beacon|hoover|siren|arp|pluck|string|mallet|flute|bell|harp|upright|reed|ivory|tine|bow|saw|square|glass|ash/i],
]
const NOTE = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11}
export function midiOf(v) {
  const n = v.note ?? (v.s && /^(sine|triangle|square|sawtooth|supersaw|piano)$/.test(v.s) ? v.n : undefined) ?? v.freq
  if (typeof n === 'number') return v.freq != null && v.note == null ? 69 + 12 * Math.log2(n / 440) : n
  const m = /^([a-g])([#sb]*)(-?\d+)?$/i.exec(String(n ?? ''))
  if (!m) return null
  return NOTE[m[1].toLowerCase()] + [...m[2]].reduce((a, c) => a + (c === 'b' ? -1 : 1), 0) + 12 * (+(m[3] ?? 3) + 1)
}
export const silentHap = (value: import('../contracts').Voice = {}) => value.gain === 0 || value.s === '-' || value.s === '~'

export function hitOf(track = '', value: import('../contracts').Voice = {}) {
  if (typeof value.drum === 'string' && Object.hasOwn(COARSE, value.drum)) return {kind: COARSE[value.drum], drum: value.drum}
  const sound = String(value.s ?? value.sound ?? '')
  const bank = String(value.bank ?? '')
  for (const [d, re] of DRUMS) if (re.test(sound)) return {kind: COARSE[d], drum: d}
  if (VOICES.test(sound)) return {kind: 'vox', drum: null}
  for (const [k, re] of KINDS) if (re.test(track)) {
    if (COARSE[k] || k === 'kick' || k === 'snare' || k === 'hat') {
      if (midiOf(value) == null || /drum|perc|tr\d|909|808|kit/i.test(bank + sound)) {
        for (const [d, re2] of DRUMS) if (re2.test(track)) return {kind: COARSE[d], drum: d}
        return {kind: k, drum: k}
      }
      continue
    }
    return {kind: k, drum: null}
  }
  for (const [d, re] of DRUMS) if (re.test(track)) return {kind: COARSE[d], drum: d}
  const midi = midiOf(value)
  if (midi != null) return {kind: midi < 48 ? 'bass' : 'lead', drum: null}
  for (const [k, re] of KINDS) if (re.test(sound)) return {kind: k, drum: COARSE[k] ? k : null}
  return {kind: 'other', drum: null}
}
