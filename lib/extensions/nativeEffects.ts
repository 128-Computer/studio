// SPDX-License-Identifier: AGPL-3.0-or-later
// Strudel's own effects, offered beside plugins in the dock. Each is plain
// Strudel code appended to a track, so the song still runs on strudel.cc.
// `call(meta)` returns the code; some depend on the song's length or tempo.


const FADE = 8

export type Effect = {
  id: string, group: string, name: string, description: string
  call(meta?: {bars: number}): string
}
export const NATIVE_EFFECTS: Effect[] = [
  {id: 'fade-in', group: 'Level', name: 'Fade in', description: `Rises from silence over the first ${FADE} bars.`,
    call: () => `.velocity(signal(t => Math.min(1, t / ${FADE})))`},
  {id: 'fade-out', group: 'Level', name: 'Fade out', description: `Falls to silence over the last ${FADE} bars of the song.`,
    call: m => `.velocity(signal(t => Math.max(0, Math.min(1, (${m?.bars || 64} - t) / ${FADE}))))`},
  {id: 'tremolo', group: 'Level', name: 'Tremolo', description: 'Volume wobble in time with the beat.',
    call: () => '.tremolosync(4).tremolodepth(.5)'},
  {id: 'duck', group: 'Level', name: 'Sidechain duck', description: 'Put on the kick: every hit ducks the tracks on orbit 2. Send pads or bass there with .orbit(2).',
    call: () => '.duckorbit(2).duckdepth(.8).duckattack(.16)'},
  {id: 'compressor', group: 'Level', name: 'Compressor', description: 'Evens out peaks. threshold:ratio:knee:attack:release.',
    call: () => '.compressor("-20:4:10:.005:.1")'},

  {id: 'lpf', group: 'Tone', name: 'Low-pass', description: 'Darker: cuts the highs above the cutoff, with a little resonance.',
    call: () => '.lpf(1200).lpq(4)'},
  {id: 'hpf', group: 'Tone', name: 'High-pass', description: 'Thinner: cuts the lows below the cutoff. Clears mud from pads and keys.',
    call: () => '.hpf(300)'},
  {id: 'sweep', group: 'Tone', name: 'Filter sweep', description: 'The cutoff rises and falls over 8 bars.',
    call: () => '.lpf(sine.range(300, 5000).slow(8)).lpq(6)'},
  {id: 'djf', group: 'Tone', name: 'DJ filter', description: 'One knob: below .5 is low-pass, above is high-pass.',
    call: () => '.djf(.3)'},
  {id: 'vowel', group: 'Tone', name: 'Vowel', description: 'A formant filter that makes sounds talk.',
    call: () => '.vowel("<a e i o>")'},

  {id: 'room', group: 'Space', name: 'Reverb', description: 'Room and size. Tracks on the same orbit share one reverb.',
    call: () => '.room(.4).size(.7)'},
  {id: 'delay', group: 'Space', name: 'Echo', description: 'A dotted-eighth echo with feedback.',
    call: () => '.delay(.35).delaytime(.1875).delayfeedback(.45)'},
  {id: 'pan', group: 'Space', name: 'Auto-pan', description: 'Drifts left and right over 4 bars.',
    call: () => '.pan(sine.slow(4))'},
  {id: 'jux', group: 'Space', name: 'Stereo split', description: 'Plays the pattern reversed in the right ear.',
    call: () => '.jux(rev)'},

  {id: 'distort', group: 'Grit', name: 'Distortion', description: 'Waveshaping drive.',
    call: () => '.distort(1.5)'},
  {id: 'crush', group: 'Grit', name: 'Bitcrush', description: 'Fewer bits: lower is harsher.',
    call: () => '.crush(6)'},
  {id: 'coarse', group: 'Grit', name: 'Downsample', description: 'Lo-fi aliasing.',
    call: () => '.coarse(6)'},
  {id: 'phaser', group: 'Grit', name: 'Phaser', description: 'A sweeping notch, rate in cycles.',
    call: () => '.phaser(2).phaserdepth(.6)'},

  {id: 'swing', group: 'Rhythm', name: 'Swing', description: 'Delays every other sixteenth.',
    call: () => '.swingBy(1/3, 4)'},
  {id: 'echoes', group: 'Rhythm', name: 'Off-beat copy', description: 'Adds a quieter copy of every hit an eighth later.',
    call: () => '.off(1/8, x => x.gain(.5))'},
  {id: 'thin', group: 'Rhythm', name: 'Thin out', description: 'Drops a random 30% of hits.',
    call: () => '.degradeBy(.3)'},
]

export const nativeEffect = (id: string) => NATIVE_EFFECTS.find(e => e.id === id)
