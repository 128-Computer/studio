// @title Example: packs, custom sounds, worklets, buses
// @bpm 140
// @bars 8
// @section 1 Test
setcpm(140/4)
await pack('afterhours')

// A custom DSP worklet: a wavefolder.
await worklet('fold', () => {
  registerProcessor('fold', class extends AudioWorkletProcessor {
    constructor() { super(); this.started = false; this.idle = 0 }
    process([i], [o]) {
      let loud = 0
      for (let c = 0; c < o.length; c++) {
        const a = i[c] ?? i[0]
        if (!a) continue
        for (let k = 0; k < a.length; k++) {
          const x = Number.isFinite(a[k]) ? a[k] : 0
          loud = Math.max(loud, Math.abs(x))
          o[c][k] = Math.sin(x * 4)
        }
      }
      if (i.length && loud > 1e-6) { this.started = true; this.idle = 0 }
      else this.idle++
      return this.idle < Math.ceil(sampleRate * (this.started ? .5 : 6) / 128)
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

// Pad on orbit 2: room reverb, ducked by the kick
pad: note("<[a3,c4,e4] [f3,a3,c4]>").s("supersaw").lpf(1800).gain(.25)
  .orbit(2).room(.5).roomsize(3).compressor(-18)
