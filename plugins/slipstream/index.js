// SPDX-License-Identifier: GPL-3.0-or-later
// Slipstream. Keep a voice in the middle when the outer pairs drift apart.
export default function setup({sound, chain, manifest}) {
  const defaults = Object.fromEntries(manifest.params.slipstream.map(p => [p.name, p.default]))
  const curves = new Map()
  const curve = grit => {
    const i = Math.round(grit * 32)
    if (!curves.has(i)) {
      const drive = 1 + i * .14
      curves.set(i, Float32Array.from({length: 2049}, (_, x) =>
        Math.tanh((x / 1024 - 1) * drive) / Math.sqrt(drive)))
    }
    return curves.get(i)
  }
  chain('slipstream', (v, p, cycle) => ({...v, s: 'slipsaw', slip: p, slipCycle: cycle}))
  sound('slipsaw', (ctx, t, v) => {
    const {colour, spread, bite, rise, hold, grit} = v.slip ?? defaults
    const d = Math.max(.018, v.duration ?? .24)
    const attack = Math.min(d * .65, .004 + rise ** 2 * .93)
    const tail = .055 + hold * .39 + rise * .42
    const end = t + d + tail
    const amp = new GainNode(ctx, {gain: 0})
    const env = amp.gain
    env.setValueAtTime(0, t)
    env.linearRampToValueAtTime(.84, t + attack)
    env.setTargetAtTime(.84 * (.13 + .87 * hold), t + attack, .045 + hold * .12)
    env.setValueAtTime(.84 * (1 - .87 * (1 - hold) * (1 - Math.exp(-(d - attack) / (.045 + hold * .12)))), t + d)
    env.exponentialRampToValueAtTime(.0001, end)
    const filter = new BiquadFilterNode(ctx, {type: 'lowpass', Q: 1 + 11 * bite})
    const f = Math.max(16, Math.min(16000, v.freq))
    const resting = Math.min(8000, f * (1.08 + colour * 1.65) + 50)
    const top = Math.min(14600, resting + (230 + 11900 * colour ** 2) * (.38 + .62 * (v.velocity ?? 1)))
    filter.frequency.setValueAtTime(resting, t)
    filter.frequency.exponentialRampToValueAtTime(top, t + attack)
    filter.frequency.setTargetAtTime(resting + (top - resting) * hold * .59, t + attack, .032 + hold * .16)
    filter.frequency.setTargetAtTime(resting, t + d, tail * .21)
    if (grit > .01) filter.connect(new WaveShaperNode(ctx, {curve: curve(grit), oversample: '2x'})).connect(amp)
    else filter.connect(amp)

    const sources = []
    // Offset each oscillator by part of a period. The offsets follow the score
    // when a render starts in the middle of a phrase. The pitch stays centred.
    const clock = v.slipCycle ?? 0
    for (const [detune, pan, level] of [[0, 0, .38], [-.31, -.49, .24], [.28, .48, .24], [-1, .92, .18], [.97, -.92, .18]]) {
      const cents = detune * (1 + 28 * spread ** 1.6)
      const osc = new OscillatorNode(ctx, {type: 'sawtooth', frequency: f})
      const offset = (.5 + .49 * Math.sin(5.3 * detune + clock * (1.4 + 7 * detune))) / f
      const start = t + Math.min(.004, offset)
      const pitch = osc.detune
      pitch.setValueAtTime(cents + (Number(v.scoop) || 0) * 100, start)
      pitch.linearRampToValueAtTime(cents, start + Math.min(.098, d * .42))
      pitch.linearRampToValueAtTime(cents + 2.6 * Math.sin(clock + pan * 3), end)
      osc.connect(new GainNode(ctx, {gain: level})).connect(new StereoPannerNode(ctx, {pan: pan * Math.sqrt(spread)})).connect(filter)
      osc.start(start)
      osc.stop(end)
      sources.push(osc)
    }
    return {node: amp, end, stop: at => sources.forEach(osc => osc.stop(Math.min(at, end)))}
  })
}
