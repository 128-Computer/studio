// @title Example: packs, custom sounds, worklets, buses
// @bpm 140
// @bars 8
// @section 1 Test
setcpm(140/4)
await pack('afterhours')

// A custom DSP worklet: a wavefolder.
await worklet('fold', () => {
  registerProcessor('fold', class extends AudioWorkletProcessor {
    process([i], [o]) {
      for (let c = 0; c < o.length; c++) { const a = i[c] ?? i[0]; if (a) for (let k = 0; k < a.length; k++) o[c][k] = Math.sin(a[k] * 4) }
      return true
    }
  })
})

// A raw Web Audio instrument that runs an oscillator through the worklet.
sound('foldsaw', (ctx, t, v) => {
  const osc = new OscillatorNode(ctx, {type: 'sawtooth', frequency: v.freq})
  const fold = new AudioWorkletNode(ctx, 'fold')
  const env = new GainNode(ctx, {gain: 0})
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(.5, t + .01); env.gain.exponentialRampToValueAtTime(.001, t + .4)
  osc.connect(fold).connect(env)
  osc.start(t); osc.stop(t + .45)
  return {node: env, end: t + .45}
})

// Kick (ducks orbit 2 on every hit)
kick: s("ahFloor*4").gain(.9).duckorbit(2).duckdepth(.7).duckattack(.15)

// Folded lead
lead: note("<a2 c3 e3 g3>*4").s("foldsaw").lpf(3000).room(.2)

// Voice
voice: s("<ahDreams ~ ~ ~>").slow(2).gain(.6)

// Pad on orbit 2: convolution reverb through the 480L hall, ducked by the kick
pad: note("<[a3,c4,e4] [f3,a3,c4]>").s("supersaw").lpf(1800).gain(.25)
  .orbit(2).room(.5).ir("hall").compressor(-18)
