export default async function setup({worklet, sound, effect, chain}) {
  chain('foldvoice', (v, p) => ({...v, bank: undefined, s: 'foldsaw', foldDepth: p.amount}))
  await worklet('fold-128', () => {
    registerProcessor('fold-128', class extends AudioWorkletProcessor {
      static get parameterDescriptors() { return [{name: 'drive', defaultValue: 4, minValue: 1, maxValue: 24}] }
      process([i], [o], {drive}) {
        for (let c = 0; c < o.length; c++) {
          const a = i[c] ?? i[0]
          if (!a) continue
          for (let k = 0; k < a.length; k++) {
            const d = drive.length > 1 ? drive[k] : drive[0]
            o[c][k] = Math.sin(a[k] * d) / Math.max(1, Math.sqrt(d / 4))
          }
        }
        return true
      }
    })
  })

  sound('foldsaw', (ctx, t, v) => {
    const osc = new OscillatorNode(ctx, {type: 'sawtooth', frequency: v.freq})
    const fold = new AudioWorkletNode(ctx, 'fold-128', {parameterData: {drive: 1 + 8 * (v.foldDepth ?? v.fold ?? .4)}})
    const env = new GainNode(ctx, {gain: 0})
    const end = t + Math.max(.1, v.duration ?? .4) + (v.release ?? .05)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(.5, t + .01)
    env.gain.exponentialRampToValueAtTime(.001, end)
    osc.connect(fold).connect(env)
    osc.start(t)
    osc.stop(end)
    return {node: env, end}
  })

  effect('fold', ({audioContext, fx}) => new AudioWorkletNode(audioContext, 'fold-128', {
    parameterData: {drive: 1 + 23 * Math.min(1, Math.max(0, Number(fx.fold) || 0))},
  }))
}
